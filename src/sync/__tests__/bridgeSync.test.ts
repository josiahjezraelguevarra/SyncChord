import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type SyncChordDB } from '../../db/dexie';
import { DualBridgeEngine } from '../bridgeCore';
import type { CloudTransportAdapter, MeshTransportAdapter, PeerInfo, SyncPacket } from '../types';

class FakeCloudTransport implements CloudTransportAdapter {
  connected = false;
  sentPackets: SyncPacket[] = [];
  private packetHandlers = new Set<(p: SyncPacket) => void>();
  private presenceHandlers = new Set<(peers: PeerInfo[]) => void>();
  private connHandlers = new Set<(c: boolean) => void>();

  isConnected(): boolean {
    return this.connected;
  }

  send(packet: SyncPacket): void {
    this.sentPackets.push(packet);
  }

  emitIncoming(packet: SyncPacket): void {
    for (const h of this.packetHandlers) h(packet);
  }

  onPacket(handler: (p: SyncPacket) => void): () => void {
    this.packetHandlers.add(handler);
    return () => this.packetHandlers.delete(handler);
  }

  onPresenceChange(handler: (peers: PeerInfo[]) => void): () => void {
    this.presenceHandlers.add(handler);
    return () => this.presenceHandlers.delete(handler);
  }

  onConnectionChange(handler: (c: boolean) => void): () => void {
    this.connHandlers.add(handler);
    return () => this.connHandlers.delete(handler);
  }

  close(): void {
    this.connected = false;
  }
}

class FakeMeshTransport implements MeshTransportAdapter {
  peers: PeerInfo[] = [];
  broadcasts: Array<{ packet: SyncPacket; excludePeerId?: string }> = [];
  directSends: Array<{ peerId: string; packet: SyncPacket }> = [];
  private packetHandlers = new Set<(p: SyncPacket, fromPeerId: string) => void>();
  private peersHandlers = new Set<(peers: PeerInfo[]) => void>();

  getConnectedPeers(): PeerInfo[] {
    return this.peers;
  }

  broadcast(packet: SyncPacket, excludePeerId?: string): void {
    this.broadcasts.push({ packet, excludePeerId });
  }

  sendToPeer(peerId: string, packet: SyncPacket): void {
    this.directSends.push({ peerId, packet });
  }

  emitIncoming(packet: SyncPacket, fromPeerId: string): void {
    for (const h of this.packetHandlers) h(packet, fromPeerId);
  }

  setPeers(next: PeerInfo[]): void {
    this.peers = next;
    for (const h of this.peersHandlers) h(next);
  }

  onPacket(handler: (p: SyncPacket, fromPeerId: string) => void): () => void {
    this.packetHandlers.add(handler);
    return () => this.packetHandlers.delete(handler);
  }

  onPeersChange(handler: (peers: PeerInfo[]) => void): () => void {
    this.peersHandlers.add(handler);
    return () => this.peersHandlers.delete(handler);
  }

  closeAll(): void {
    this.peers = [];
  }
}

describe('DualBridgeEngine (Cloud <-> WebRTC Bridge, Mesh Dedup & P2P Hydration)', () => {
  let dbA: SyncChordDB;
  let dbB: SyncChordDB;
  let dbC: SyncChordDB;

  beforeEach(() => {
    dbA = createDatabase(`BridgeA_${Math.random().toString(36).slice(2)}`);
    dbB = createDatabase(`BridgeB_${Math.random().toString(36).slice(2)}`);
    dbC = createDatabase(`BridgeC_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await Promise.all([dbA.delete(), dbB.delete(), dbC.delete()]);
  });

  it('relays packets across 3-node Offline MD -> Bridge Node -> Cloud Member without infinite loops', async () => {
    const cloudA = new FakeCloudTransport();
    const meshA = new FakeMeshTransport();
    const cloudB = new FakeCloudTransport();
    cloudB.connected = true;
    const meshB = new FakeMeshTransport();
    meshB.peers = [{ id: 'peer-a', stageName: 'MD', role: 'md', source: 'webrtc' }];
    const cloudC = new FakeCloudTransport();
    cloudC.connected = true;
    const meshC = new FakeMeshTransport();

    const engineA = new DualBridgeEngine({
      songbankId: 'bank-1',
      memberId: 'm-a',
      stageName: 'MD A',
      database: dbA,
      cloud: cloudA,
      mesh: meshA,
    });
    const engineB = new DualBridgeEngine({
      songbankId: 'bank-1',
      memberId: 'm-b',
      stageName: 'Bridge B',
      database: dbB,
      cloud: cloudB,
      mesh: meshB,
    });
    const engineC = new DualBridgeEngine({
      songbankId: 'bank-1',
      memberId: 'm-c',
      stageName: 'Online C',
      database: dbC,
      cloud: cloudC,
      mesh: meshC,
    });

    expect(engineB.getStatus().isBridgeNode).toBe(true);
    expect(engineB.getStatus().mode).toBe('bridge');

    const emittedState = await engineA.broadcastLiveState({
      songId: 'song-1',
      targetKey: 'A',
      activeSectionId: 'chorus',
      autoScrollSpeed: 0,
    });

    // Simulate A -> B over WebRTC
    const pktFromA = meshA.broadcasts[0].packet;
    await engineB.handleIncomingPacket(pktFromA, 'webrtc', 'peer-a');

    // Bridge B forwarded to Cloud and excluded peer-a on mesh
    expect(cloudB.sentPackets).toHaveLength(1);
    expect(meshB.broadcasts[0].excludePeerId).toBe('peer-a');

    // Simulate Cloud -> C and looped Cloud echo back to B
    await engineC.handleIncomingPacket(cloudB.sentPackets[0], 'cloud');
    await engineB.handleIncomingPacket(cloudB.sentPackets[0], 'cloud');

    // Bridge B ignores duplicate packetId so zero extra forwards occur
    expect(cloudB.sentPackets).toHaveLength(1);
    expect(meshB.broadcasts).toHaveLength(1);
    expect(engineC.getLiveState()?.targetKey).toBe('A');
    expect(engineC.getLiveState()?.packetId).toBe(emittedState.packetId);

    engineA.destroy();
    engineB.destroy();
    engineC.destroy();
  });

  it('hydrates missing Songbank metadata and uncached Song over P2P chunks into Dexie', async () => {
    await dbA.songbanks.put({
      id: 'bank-1',
      name: 'Offline Gig',
      viewCode: 'JAM-4242',
      realtimeTopic: 'topic-1',
      isPublicRepo: false,
      createdAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await dbA.songs.put({
      id: 'song-99',
      songbankId: 'bank-1',
      addedByName: 'MD A',
      title: 'Holy Forever',
      artist: 'Chris Tomlin',
      originalKey: 'Db',
      tempoBpm: 72,
      chordproContent: '{comment: Chorus}\n[Db]Your name is the [Gb]highest',
      updatedAt: '2026-12-07T01:00:00.000Z',
      syncStatus: 'synced',
    });

    const cloudA = new FakeCloudTransport();
    const meshA = new FakeMeshTransport();
    const cloudB = new FakeCloudTransport();
    const meshB = new FakeMeshTransport();

    const engineA = new DualBridgeEngine({
      songbankId: 'bank-1',
      memberId: 'm-a',
      stageName: 'MD A',
      database: dbA,
      cloud: cloudA,
      mesh: meshA,
    });
    const engineB = new DualBridgeEngine({
      songbankId: 'bank-1',
      memberId: 'm-b',
      stageName: 'Joiner B',
      database: dbB,
      cloud: cloudB,
      mesh: meshB,
    });

    const progressUpdates: Array<{ status: string; songsReceived: number; songsTotal: number }> = [];
    const engineBWithProgress = engineB;
    engineBWithProgress.destroy();

    const trackedB = new DualBridgeEngine({
      songbankId: 'bank-1',
      memberId: 'm-b',
      stageName: 'Joiner B',
      database: dbB,
      cloud: cloudB,
      mesh: meshB,
      onTransferProgress: (p) =>
        progressUpdates.push({
          status: p.status,
          songsReceived: p.songsReceived,
          songsTotal: p.songsTotal,
        }),
    });

    // B connects to A -> B sends STATE_REQUEST
    meshB.setPeers([{ id: 'peer-a', stageName: 'MD A', role: 'md', source: 'webrtc' }]);
    const reqFromB = meshB.directSends.find((d) => d.packet.type === 'STATE_REQUEST');
    expect(reqFromB).toBeDefined();

    // A receives STATE_REQUEST -> sends MANIFEST_SUMMARY back to B
    await engineA.handleIncomingPacket(reqFromB!.packet, 'webrtc', 'peer-b');
    const manifestFromA = meshA.directSends.find((d) => d.packet.type === 'MANIFEST_SUMMARY');
    expect(manifestFromA).toBeDefined();

    // B receives MANIFEST_SUMMARY -> creates Songbank locally and sends DATA_REQUEST for song-99
    await trackedB.handleIncomingPacket(manifestFromA!.packet, 'webrtc', 'peer-a');
    expect((await dbB.songbanks.get('bank-1'))?.name).toBe('Offline Gig');
    expect(progressUpdates[0]).toEqual({ status: 'syncing', songsReceived: 0, songsTotal: 1 });
    const dataReq = meshB.directSends.find((d) => d.packet.type === 'DATA_REQUEST');
    expect(dataReq).toBeDefined();

    // A handles DATA_REQUEST -> sends DATA_CHUNK(s) to B
    await engineA.handleIncomingPacket(dataReq!.packet, 'webrtc', 'peer-b');
    const chunks = meshA.directSends
      .filter((d) => d.packet.type === 'DATA_CHUNK')
      .map((d) => d.packet);
    expect(chunks.length).toBeGreaterThan(0);

    for (const chunk of chunks) {
      await trackedB.handleIncomingPacket(chunk, 'webrtc', 'peer-a');
    }

    const hydratedSong = await dbB.songs.get('song-99');
    expect(hydratedSong?.title).toBe('Holy Forever');
    expect(hydratedSong?.originalKey).toBe('Db');
    expect(progressUpdates[progressUpdates.length - 1]).toEqual({
      status: 'complete',
      songsReceived: 1,
      songsTotal: 1,
    });

    engineA.destroy();
    trackedB.destroy();
  });
});
