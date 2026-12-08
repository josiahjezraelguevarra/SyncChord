import type { LocalSetlist, LocalSong, LocalSongbank, SyncChordDB } from '../db/dexie';
import { getOrCreateDeviceId } from '../lib/deviceIdentity';
import { ChunkReassembler, encodeDataToChunks } from './chunkTransfer';
import type {
  CloudTransportAdapter,
  DataRequestPacket,
  LiveRoomState,
  ManifestSummaryPacket,
  MeshTransportAdapter,
  PeerInfo,
  PeerPermissionsPacket,
  SyncPacket,
  SyncTransferProgress,
  TransportMode,
} from './types';

function createId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `pkt-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

/**
 * Bounded LRU cache of seen packetIds to prevent infinite loops across Bridge and Mesh hops.
 */
export class SeenPacketCache {
  private order: string[] = [];
  private set = new Set<string>();

  constructor(private readonly maxEntries = 500) {}

  has(packetId: string): boolean {
    return this.set.has(packetId);
  }

  add(packetId: string): void {
    if (this.set.has(packetId)) {
      this.order = this.order.filter((id) => id !== packetId);
      this.order.push(packetId);
      return;
    }

    this.set.add(packetId);
    this.order.push(packetId);
    while (this.order.length > this.maxEntries) {
      const oldest = this.order.shift();
      if (oldest !== undefined) {
        this.set.delete(oldest);
      }
    }
  }

  get size(): number {
    return this.set.size;
  }
}

export interface BridgeEngineOptions {
  songbankId: string;
  memberId: string;
  stageName: string;
  database: SyncChordDB;
  cloud: CloudTransportAdapter;
  mesh: MeshTransportAdapter;
  initialState?: LiveRoomState | null;
  onStateChange?: (state: LiveRoomState) => void;
  onPeersChange?: (peers: PeerInfo[], mode: TransportMode, isBridgeNode: boolean) => void;
  onHydrated?: () => void;
  onTransferProgress?: (progress: SyncTransferProgress) => void;
}

/**
 * Core Dual-Bridge orchestrator managing Cloud + WebRTC Mesh forwarding,
 * LRU packetId deduplication, LWW conflict resolution, and P2P song/setlist hydration.
 */
export class DualBridgeEngine {
  private readonly seen = new SeenPacketCache(500);
  private readonly reassembler = new ChunkReassembler();
  private readonly unsubs: Array<() => void> = [];
  private liveState: LiveRoomState | null;
  private cloudPeers: PeerInfo[] = [];
  private meshPeers: PeerInfo[] = [];
  private knownMeshPeerIds = new Set<string>();
  private pendingSongIds = new Set<string>();
  private pendingSetlistIds = new Set<string>();
  private transferProgress: SyncTransferProgress = {
    status: 'idle',
    songsReceived: 0,
    songsTotal: 0,
    setlistsReceived: 0,
    setlistsTotal: 0,
  };

  constructor(private readonly opts: BridgeEngineOptions) {
    this.liveState = opts.initialState ?? null;
    this.meshPeers = opts.mesh.getConnectedPeers();
    for (const peer of this.meshPeers) {
      this.knownMeshPeerIds.add(peer.id);
    }

    this.unsubs.push(
      opts.cloud.onPacket((packet) => {
        void this.handleIncomingPacket(packet, 'cloud');
      }),
    );

    this.unsubs.push(
      opts.mesh.onPacket((packet, fromPeerId) => {
        void this.handleIncomingPacket(packet, 'webrtc', fromPeerId);
      }),
    );

    this.unsubs.push(
      opts.cloud.onPresenceChange((peers) => {
        this.cloudPeers = peers;
        this.emitPeersAndMode();
      }),
    );

    if (opts.cloud.onConnectionChange) {
      this.unsubs.push(
        opts.cloud.onConnectionChange((connected) => {
          this.emitPeersAndMode();
          if (connected) {
            void this.requestStateFromCloud();
          }
        }),
      );
    }

    this.unsubs.push(
      opts.mesh.onPeersChange((peers) => {
        this.meshPeers = peers;
        for (const peer of peers) {
          if (!this.knownMeshPeerIds.has(peer.id)) {
            this.knownMeshPeerIds.add(peer.id);
            this.requestStateFromPeer(peer.id);
          }
        }
        const activeIds = new Set(peers.map((p) => p.id));
        for (const oldId of Array.from(this.knownMeshPeerIds)) {
          if (!activeIds.has(oldId)) {
            this.knownMeshPeerIds.delete(oldId);
          }
        }
        this.emitPeersAndMode();
      }),
    );
  }

  getLiveState(): LiveRoomState | null {
    return this.liveState;
  }

  getTransferProgress(): SyncTransferProgress {
    return this.transferProgress;
  }

  private emitTransferProgress(next: SyncTransferProgress): void {
    this.transferProgress = next;
    this.opts.onTransferProgress?.(next);
  }

  getStatus(): { peers: PeerInfo[]; mode: TransportMode; isBridgeNode: boolean } {
    const cloudUp = this.opts.cloud.isConnected();
    const meshUp = this.meshPeers.length > 0;
    const isBridgeNode = cloudUp && meshUp;
    const mode: TransportMode = isBridgeNode
      ? 'bridge'
      : cloudUp
        ? 'cloud'
        : meshUp
          ? 'mesh'
          : 'offline';

    return {
      peers: [...this.meshPeers, ...this.cloudPeers],
      mode,
      isBridgeNode,
    };
  }

  private emitPeersAndMode(): void {
    const { peers, mode, isBridgeNode } = this.getStatus();
    this.opts.onPeersChange?.(peers, mode, isBridgeNode);
  }

  async broadcastLiveState(
    patch: Partial<Pick<LiveRoomState, 'songId' | 'setlistId' | 'targetKey' | 'activeSectionId' | 'autoScrollSpeed'>>,
  ): Promise<LiveRoomState> {
    const nextState: LiveRoomState = {
      packetId: createId(),
      songbankId: this.opts.songbankId,
      songId: patch.songId ?? this.liveState?.songId ?? '',
      setlistId: patch.setlistId !== undefined ? patch.setlistId : this.liveState?.setlistId,
      targetKey: patch.targetKey ?? this.liveState?.targetKey ?? 'C',
      activeSectionId: patch.activeSectionId ?? this.liveState?.activeSectionId ?? '',
      autoScrollSpeed: patch.autoScrollSpeed ?? this.liveState?.autoScrollSpeed ?? 0,
      senderMemberId: this.opts.memberId,
      senderName: this.opts.stageName,
      timestamp: Date.now(),
    };

    this.liveState = nextState;
    this.opts.onStateChange?.(nextState);

    const packet: SyncPacket = {
      type: 'LIVE_STATE',
      packetId: nextState.packetId,
      songbankId: this.opts.songbankId,
      senderMemberId: this.opts.memberId,
      timestamp: nextState.timestamp,
      state: nextState,
    };

    this.seen.add(packet.packetId);
    this.opts.mesh.broadcast(packet);
    if (this.opts.cloud.isConnected()) {
      await this.opts.cloud.send(packet);
    }

    return nextState;
  }

  private async requestStateFromCloud(): Promise<void> {
    const packet: SyncPacket = {
      type: 'STATE_REQUEST',
      packetId: createId(),
      songbankId: this.opts.songbankId,
      senderMemberId: this.opts.memberId,
      timestamp: Date.now(),
    };
    this.seen.add(packet.packetId);
    await this.opts.cloud.send(packet);
  }

  private requestStateFromPeer(peerId: string): void {
    const packet: SyncPacket = {
      type: 'STATE_REQUEST',
      packetId: createId(),
      songbankId: this.opts.songbankId,
      senderMemberId: this.opts.memberId,
      timestamp: Date.now(),
    };
    this.seen.add(packet.packetId);
    this.opts.mesh.sendToPeer(peerId, packet);
  }

  async handleIncomingPacket(
    packet: SyncPacket,
    source: 'cloud' | 'webrtc',
    fromPeerId?: string,
  ): Promise<void> {
    if (!packet || !packet.packetId) {
      return;
    }

    if (this.seen.has(packet.packetId)) {
      return;
    }
    this.seen.add(packet.packetId);

    // Relay broadcastable packets across Bridge (Cloud <-> WebRTC) & Mesh (Peer <-> Peer)
    if (packet.type === 'LIVE_STATE' || packet.type === 'PEER_PERMISSIONS') {
      if (source === 'webrtc') {
        this.opts.mesh.broadcast(packet, fromPeerId);
        if (this.opts.cloud.isConnected()) {
          await this.opts.cloud.send(packet);
        }
      } else {
        this.opts.mesh.broadcast(packet);
      }
    }

    switch (packet.type) {
      case 'LIVE_STATE': {
        const currentTs = this.liveState?.timestamp ?? 0;
        if (packet.state.timestamp >= currentTs) {
          this.liveState = packet.state;
          this.opts.onStateChange?.(packet.state);
        }
        // If we don't have the active song locally yet, request it over P2P
        if (packet.state.songId) {
          const existing = await this.opts.database.songs.get(packet.state.songId);
          if (!existing) {
            await this.sendDataRequest([packet.state.songId], [], source, fromPeerId);
          }
        }
        break;
      }

      case 'STATE_REQUEST': {
        if (this.liveState) {
          const stateReply: SyncPacket = {
            type: 'LIVE_STATE',
            packetId: createId(),
            songbankId: this.opts.songbankId,
            senderMemberId: this.opts.memberId,
            timestamp: Date.now(),
            state: this.liveState,
          };
          this.seen.add(stateReply.packetId);
          await this.replyPacket(stateReply, source, fromPeerId);
        }
        const manifest = await this.buildManifestSummary();
        if (manifest) {
          this.seen.add(manifest.packetId);
          await this.replyPacket(manifest, source, fromPeerId);
        }
        break;
      }

      case 'MANIFEST_SUMMARY': {
        await this.ensureLocalSongbankFromManifest(packet);
        const [localSongs, localSetlists] = await Promise.all([
          this.opts.database.songs.where('songbankId').equals(packet.songbankId).toArray(),
          this.opts.database.setlists.where('songbankId').equals(packet.songbankId).toArray(),
        ]);

        const localSongMap = new Map(localSongs.map((s) => [s.id, s.updatedAt]));
        const localSetlistMap = new Map(localSetlists.map((s) => [s.id, s.updatedAt]));

        const neededSongIds = packet.songs
          .filter((entry) => {
            const localTs = localSongMap.get(entry.songId);
            return !localTs || entry.updatedAt > localTs;
          })
          .map((e) => e.songId);

        const neededSetlistIds = packet.setlists
          .filter((entry) => {
            const localTs = localSetlistMap.get(entry.setlistId);
            return !localTs || entry.updatedAt > localTs;
          })
          .map((e) => e.setlistId);

        if (neededSongIds.length > 0 || neededSetlistIds.length > 0) {
          this.pendingSongIds = new Set(neededSongIds);
          this.pendingSetlistIds = new Set(neededSetlistIds);
          const matchedPeer = this.meshPeers.find((p) => p.id === fromPeerId);
          this.emitTransferProgress({
            status: 'syncing',
            songsReceived: 0,
            songsTotal: neededSongIds.length,
            setlistsReceived: 0,
            setlistsTotal: neededSetlistIds.length,
            peerName: matchedPeer?.stageName,
          });
          await this.sendDataRequest(neededSongIds, neededSetlistIds, source, fromPeerId);
        } else {
          this.pendingSongIds.clear();
          this.pendingSetlistIds.clear();
          const matchedPeer = this.meshPeers.find((p) => p.id === fromPeerId);
          this.emitTransferProgress({
            status: 'complete',
            songsReceived: 0,
            songsTotal: 0,
            setlistsReceived: 0,
            setlistsTotal: 0,
            peerName: matchedPeer?.stageName,
            completedAt: Date.now(),
          });
        }
        break;
      }

      case 'DATA_REQUEST': {
        await this.handleDataRequest(packet, source, fromPeerId);
        break;
      }

      case 'DATA_CHUNK': {
        const completed = this.reassembler.ingest<LocalSong | LocalSetlist>(packet);
        if (completed) {
          await this.persistHydratedRecord(completed.entityType, completed.payload);
        }
        break;
      }

      case 'PEER_PERMISSIONS': {
        await this.applyPeerPermissions(packet);
        break;
      }
    }
  }

  private async replyPacket(
    packet: SyncPacket,
    source: 'cloud' | 'webrtc',
    fromPeerId?: string,
  ): Promise<void> {
    if (source === 'webrtc' && fromPeerId) {
      this.opts.mesh.sendToPeer(fromPeerId, packet);
    } else if (source === 'cloud' && this.opts.cloud.isConnected()) {
      await this.opts.cloud.send(packet);
    }
  }

  private async sendDataRequest(
    songIds: string[],
    setlistIds: string[],
    source: 'cloud' | 'webrtc',
    fromPeerId?: string,
  ): Promise<void> {
    const req: DataRequestPacket = {
      type: 'DATA_REQUEST',
      packetId: createId(),
      songbankId: this.opts.songbankId,
      senderMemberId: this.opts.memberId,
      timestamp: Date.now(),
      songIds,
      setlistIds,
    };
    this.seen.add(req.packetId);
    await this.replyPacket(req, source, fromPeerId);
  }

  private async buildManifestSummary(): Promise<ManifestSummaryPacket | null> {
    const [bank, songs, setlists] = await Promise.all([
      this.opts.database.songbanks.get(this.opts.songbankId),
      this.opts.database.songs.where('songbankId').equals(this.opts.songbankId).toArray(),
      this.opts.database.setlists.where('songbankId').equals(this.opts.songbankId).toArray(),
    ]);

    if (!bank) {
      return null;
    }

    return {
      type: 'MANIFEST_SUMMARY',
      packetId: createId(),
      songbankId: bank.id,
      senderMemberId: this.opts.memberId,
      timestamp: Date.now(),
      songbank: {
        id: bank.id,
        name: bank.name,
        viewCode: bank.viewCode,
        realtimeTopic: bank.realtimeTopic,
        createdAt: bank.createdAt,
      },
      songs: songs.map((s) => ({ songId: s.id, updatedAt: s.updatedAt })),
      setlists: setlists.map((sl) => ({ setlistId: sl.id, updatedAt: sl.updatedAt })),
    };
  }

  private async ensureLocalSongbankFromManifest(packet: ManifestSummaryPacket): Promise<void> {
    const existingBank = await this.opts.database.songbanks.get(packet.songbank.id);
    if (!existingBank) {
      const bank: LocalSongbank = {
        id: packet.songbank.id,
        name: packet.songbank.name,
        viewCode: packet.songbank.viewCode,
        realtimeTopic: packet.songbank.realtimeTopic,
        isPublicRepo: false,
        createdAt: packet.songbank.createdAt,
        syncStatus: 'synced',
      };
      await this.opts.database.songbanks.put(bank);
    }

    const existingMem = await this.opts.database.memberships.get(packet.songbank.id);
    if (!existingMem) {
      await this.opts.database.memberships.put({
        songbankId: packet.songbank.id,
        memberId: this.opts.memberId,
        deviceId: getOrCreateDeviceId(),
        stageName: this.opts.stageName,
        role: 'viewer',
        canAddSongs: false,
        canEditSongs: false,
        canTransposeLive: false,
        lastSeen: new Date().toISOString(),
      });
    }
    this.opts.onHydrated?.();
  }

  private async handleDataRequest(
    packet: DataRequestPacket,
    source: 'cloud' | 'webrtc',
    fromPeerId?: string,
  ): Promise<void> {
    for (const songId of packet.songIds) {
      const song = await this.opts.database.songs.get(songId);
      if (!song) continue;
      const chunks = encodeDataToChunks({
        transferId: createId(),
        songbankId: this.opts.songbankId,
        senderMemberId: this.opts.memberId,
        entityType: 'song',
        payload: song,
        createPacketId: createId,
      });
      for (const chunk of chunks) {
        this.seen.add(chunk.packetId);
        await this.replyPacket(chunk, source, fromPeerId);
      }
    }

    for (const setlistId of packet.setlistIds) {
      const setlist = await this.opts.database.setlists.get(setlistId);
      if (!setlist) continue;
      const chunks = encodeDataToChunks({
        transferId: createId(),
        songbankId: this.opts.songbankId,
        senderMemberId: this.opts.memberId,
        entityType: 'setlist',
        payload: setlist,
        createPacketId: createId,
      });
      for (const chunk of chunks) {
        this.seen.add(chunk.packetId);
        await this.replyPacket(chunk, source, fromPeerId);
      }
    }
  }

  private async persistHydratedRecord(
    entityType: 'song' | 'setlist',
    record: LocalSong | LocalSetlist,
  ): Promise<void> {
    if (entityType === 'song') {
      const incoming = record as LocalSong;
      const existing = await this.opts.database.songs.get(incoming.id);
      if (!existing || incoming.updatedAt > existing.updatedAt) {
        await this.opts.database.songs.put({ ...incoming, syncStatus: 'synced' });
        this.opts.onHydrated?.();
      }
      if (this.pendingSongIds.has(incoming.id)) {
        this.pendingSongIds.delete(incoming.id);
        this.advanceTransferProgress();
      }
      return;
    }

    const incomingSet = record as LocalSetlist;
    const existingSet = await this.opts.database.setlists.get(incomingSet.id);
    if (!existingSet || incomingSet.updatedAt > existingSet.updatedAt) {
      await this.opts.database.setlists.put({ ...incomingSet, syncStatus: 'synced' });
      this.opts.onHydrated?.();
    }
    if (this.pendingSetlistIds.has(incomingSet.id)) {
      this.pendingSetlistIds.delete(incomingSet.id);
      this.advanceTransferProgress();
    }
  }

  private advanceTransferProgress(): void {
    const songsRemaining = this.pendingSongIds.size;
    const setlistsRemaining = this.pendingSetlistIds.size;
    const songsReceived = Math.max(0, this.transferProgress.songsTotal - songsRemaining);
    const setlistsReceived = Math.max(0, this.transferProgress.setlistsTotal - setlistsRemaining);
    const isComplete = songsRemaining === 0 && setlistsRemaining === 0;

    this.emitTransferProgress({
      ...this.transferProgress,
      status: isComplete ? 'complete' : 'syncing',
      songsReceived,
      setlistsReceived,
      completedAt: isComplete ? Date.now() : undefined,
    });
  }

  private async applyPeerPermissions(packet: PeerPermissionsPacket): Promise<void> {
    const rosterKey = `${packet.songbankId}:${packet.targetMemberId}`;
    await this.opts.database.rosterCache.update(rosterKey, {
      canAddSongs: packet.canAddSongs,
      canEditSongs: packet.canEditSongs,
      canTransposeLive: packet.canTransposeLive,
    });

    const myMem = await this.opts.database.memberships.get(packet.songbankId);
    if (myMem && myMem.memberId === packet.targetMemberId) {
      await this.opts.database.memberships.update(packet.songbankId, {
        canAddSongs: packet.canAddSongs,
        canEditSongs: packet.canEditSongs,
        canTransposeLive: packet.canTransposeLive,
      });
      this.opts.onHydrated?.();
    }
  }

  destroy(): void {
    for (const unsub of this.unsubs) {
      unsub();
    }
    this.unsubs.length = 0;
    this.reassembler.pruneStale(0);
  }
}
