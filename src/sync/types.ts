import type { LocalSetlist, LocalSong, MemberRole } from '../db/dexie';

export type TransportMode = 'bridge' | 'cloud' | 'mesh' | 'offline';

export interface SyncTransferProgress {
  status: 'idle' | 'syncing' | 'complete';
  songsReceived: number;
  songsTotal: number;
  setlistsReceived: number;
  setlistsTotal: number;
  peerName?: string;
  completedAt?: number;
}

export interface LiveRoomState {
  packetId: string;
  songbankId: string;
  songId: string;
  setlistId?: string;
  targetKey: string;
  activeSectionId: string;
  autoScrollSpeed: number;
  senderMemberId: string;
  senderName: string;
  timestamp: number;
}

export interface PeerInfo {
  id: string;
  stageName: string;
  role: MemberRole;
  source: 'cloud' | 'webrtc';
}

export interface ManifestSongEntry {
  songId: string;
  updatedAt: string;
}

export interface ManifestSetlistEntry {
  setlistId: string;
  updatedAt: string;
}

export interface RedactedSongbankSummary {
  id: string;
  name: string;
  viewCode: string;
  realtimeTopic: string;
  createdAt: string;
}

export interface LiveStatePacket {
  type: 'LIVE_STATE';
  packetId: string;
  songbankId: string;
  senderMemberId: string;
  timestamp: number;
  state: LiveRoomState;
}

export interface StateRequestPacket {
  type: 'STATE_REQUEST';
  packetId: string;
  songbankId: string;
  senderMemberId: string;
  timestamp: number;
}

export interface ManifestSummaryPacket {
  type: 'MANIFEST_SUMMARY';
  packetId: string;
  songbankId: string;
  senderMemberId: string;
  timestamp: number;
  songbank: RedactedSongbankSummary;
  songs: ManifestSongEntry[];
  setlists: ManifestSetlistEntry[];
}

export interface DataRequestPacket {
  type: 'DATA_REQUEST';
  packetId: string;
  songbankId: string;
  senderMemberId: string;
  timestamp: number;
  songIds: string[];
  setlistIds: string[];
}

export interface DataChunkPacket {
  type: 'DATA_CHUNK';
  packetId: string;
  songbankId: string;
  senderMemberId: string;
  timestamp: number;
  transferId: string;
  entityType: 'song' | 'setlist';
  chunkIndex: number;
  totalChunks: number;
  data: string;
}

export interface PeerPermissionsPacket {
  type: 'PEER_PERMISSIONS';
  packetId: string;
  songbankId: string;
  senderMemberId: string;
  timestamp: number;
  targetMemberId: string;
  canAddSongs: boolean;
  canEditSongs: boolean;
  canTransposeLive: boolean;
}

export type SyncPacket =
  | LiveStatePacket
  | StateRequestPacket
  | ManifestSummaryPacket
  | DataRequestPacket
  | DataChunkPacket
  | PeerPermissionsPacket;

export type HydratedDataPayload =
  | { entityType: 'song'; record: LocalSong }
  | { entityType: 'setlist'; record: LocalSetlist };

export interface CloudTransportAdapter {
  isConnected(): boolean;
  send(packet: SyncPacket): Promise<void> | void;
  onPacket(handler: (packet: SyncPacket) => void): () => void;
  onPresenceChange(handler: (peers: PeerInfo[]) => void): () => void;
  onConnectionChange?(handler: (connected: boolean) => void): () => void;
  close(): void;
}

export interface MeshTransportAdapter {
  getConnectedPeers(): PeerInfo[];
  broadcast(packet: SyncPacket, excludePeerId?: string): void;
  sendToPeer(peerId: string, packet: SyncPacket): void;
  onPacket(handler: (packet: SyncPacket, fromPeerId: string) => void): () => void;
  onPeersChange(handler: (peers: PeerInfo[]) => void): () => void;
  closeAll(): void;
}
