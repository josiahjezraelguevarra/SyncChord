import type { MemberRole } from '../db/dexie';
import {
  compressSignalPayload,
  decompressSignalPayload,
  waitForIceGathering,
} from '../lib/sdpCompressor';
import type { MeshTransportAdapter, PeerInfo, SyncPacket } from './types';

interface PeerEntry {
  peerId: string;
  stageName: string;
  role: MemberRole;
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  connected: boolean;
}

export interface HostOfferSession {
  peerId: string;
  encodedOffer: string;
}

export interface JoinerAnswerSession {
  peerId: string;
  encodedAnswer: string;
  songbankId?: string;
}

/**
 * Serverless multi-peer WebRTC DataChannel mesh manager (`iceServers: []`).
 * Works offline over a standard mobile Wi-Fi hotspot with zero external router or STUN/TURN.
 */
export class WebRtcMeshTransport implements MeshTransportAdapter {
  private peers = new Map<string, PeerEntry>();
  private packetHandlers = new Set<(packet: SyncPacket, fromPeerId: string) => void>();
  private peersHandlers = new Set<(peers: PeerInfo[]) => void>();

  constructor(
    private readonly localSongbankId: string,
    private readonly localStageName: string,
    private readonly localRole: MemberRole,
  ) {}

  getConnectedPeers(): PeerInfo[] {
    const out: PeerInfo[] = [];
    for (const entry of this.peers.values()) {
      if (entry.connected) {
        out.push({
          id: entry.peerId,
          stageName: entry.stageName,
          role: entry.role,
          source: 'webrtc',
        });
      }
    }
    return out;
  }

  onPacket(handler: (packet: SyncPacket, fromPeerId: string) => void): () => void {
    this.packetHandlers.add(handler);
    return () => this.packetHandlers.delete(handler);
  }

  onPeersChange(handler: (peers: PeerInfo[]) => void): () => void {
    this.peersHandlers.add(handler);
    return () => this.peersHandlers.delete(handler);
  }

  private emitPeers(): void {
    const list = this.getConnectedPeers();
    for (const handler of this.peersHandlers) {
      handler(list);
    }
  }

  private wireDataChannel(entry: PeerEntry, channel: RTCDataChannel): void {
    entry.channel = channel;

    channel.onopen = () => {
      entry.connected = true;
      this.emitPeers();
    };

    channel.onclose = () => {
      entry.connected = false;
      this.peers.delete(entry.peerId);
      this.emitPeers();
    };

    channel.onerror = () => {
      entry.connected = false;
      this.emitPeers();
    };

    channel.onmessage = (event: MessageEvent<string>) => {
      try {
        const packet = JSON.parse(event.data) as SyncPacket;
        for (const handler of this.packetHandlers) {
          handler(packet, entry.peerId);
        }
      } catch {
        // Ignore malformed packet
      }
    };
  }

  /**
   * Step 1 (Host): Creates an Offer + DataChannel and returns compressed Offer token.
   */
  async createHostOffer(): Promise<HostOfferSession> {
    const peerId = `rtc-${Math.random().toString(36).slice(2, 10)}`;
    const pc = new RTCPeerConnection({ iceServers: [] });
    const entry: PeerEntry = {
      peerId,
      stageName: 'Band Member',
      role: 'viewer',
      pc,
      channel: null,
      connected: false,
    };

    const channel = pc.createDataChannel('syncchord', { ordered: true });
    this.wireDataChannel(entry, channel);
    this.peers.set(peerId, entry);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 2500);

    const sdp = pc.localDescription?.sdp ?? offer.sdp ?? '';
    const encodedOffer = compressSignalPayload({
      v: 1,
      type: 'offer',
      sdp,
      songbankId: this.localSongbankId,
      senderName: this.localStageName,
    });

    return { peerId, encodedOffer };
  }

  /**
   * Step 3 (Host): Applies the Joiner's scanned/pasted Answer token to open the DataChannel.
   */
  async acceptHostAnswer(peerId: string, rawAnswerInput: string): Promise<void> {
    const entry = this.peers.get(peerId);
    if (!entry) {
      throw new Error('Pending WebRTC offer session expired. Generate a new Offer QR.');
    }

    const decoded = decompressSignalPayload(rawAnswerInput);
    if (decoded.type !== 'answer') {
      throw new Error('Expected an Answer QR/token, but received an Offer.');
    }
    if (decoded.senderName) {
      entry.stageName = decoded.senderName;
    }

    await entry.pc.setRemoteDescription({ type: 'answer', sdp: decoded.sdp });
  }

  /**
   * Step 2 (Joiner): Accepts a Host's Offer token and generates a compressed Answer token.
   */
  async acceptOfferAndCreateAnswer(rawOfferInput: string): Promise<JoinerAnswerSession> {
    const decoded = decompressSignalPayload(rawOfferInput);
    if (decoded.type !== 'offer') {
      throw new Error('Expected an Offer QR/token, but received an Answer.');
    }

    const peerId = `rtc-${Math.random().toString(36).slice(2, 10)}`;
    const pc = new RTCPeerConnection({ iceServers: [] });
    const entry: PeerEntry = {
      peerId,
      stageName: decoded.senderName || 'Host Peer',
      role: this.localRole,
      pc,
      channel: null,
      connected: false,
    };

    pc.ondatachannel = (event) => {
      this.wireDataChannel(entry, event.channel);
    };

    this.peers.set(peerId, entry);
    await pc.setRemoteDescription({ type: 'offer', sdp: decoded.sdp });

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc, 2500);

    const sdp = pc.localDescription?.sdp ?? answer.sdp ?? '';
    const encodedAnswer = compressSignalPayload({
      v: 1,
      type: 'answer',
      sdp,
      songbankId: decoded.songbankId ?? this.localSongbankId,
      senderName: this.localStageName,
    });

    return {
      peerId,
      encodedAnswer,
      songbankId: decoded.songbankId,
    };
  }

  broadcast(packet: SyncPacket, excludePeerId?: string): void {
    const encoded = JSON.stringify(packet);
    for (const entry of this.peers.values()) {
      if (
        entry.peerId !== excludePeerId &&
        entry.channel &&
        entry.channel.readyState === 'open'
      ) {
        entry.channel.send(encoded);
      }
    }
  }

  sendToPeer(peerId: string, packet: SyncPacket): void {
    const entry = this.peers.get(peerId);
    if (entry?.channel && entry.channel.readyState === 'open') {
      entry.channel.send(JSON.stringify(packet));
    }
  }

  closeAll(): void {
    for (const entry of this.peers.values()) {
      try {
        entry.channel?.close();
        entry.pc.close();
      } catch {
        // Ignore close errors
      }
    }
    this.peers.clear();
    this.emitPeers();
  }
}
