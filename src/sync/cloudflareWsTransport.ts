import type { MemberRole } from '../db/dexie';
import { getWsBaseUrl, isCloudBackendConfigured } from '../lib/backend';
import type { CloudTransportAdapter, PeerInfo, SyncPacket } from './types';

/**
 * Cloudflare Durable Object WebSocket Broadcast + Presence transport (`/ws/:realtimeTopic`).
 * Gracefully degrades to a no-op when offline or running in offline-only mode.
 */
export class CloudflareRoomTransport implements CloudTransportAdapter {
  private ws: WebSocket | null = null;
  private connected = false;
  private intentionallyClosed = false;
  private retryCount = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;

  private packetHandlers = new Set<(packet: SyncPacket) => void>();
  private presenceHandlers = new Set<(peers: PeerInfo[]) => void>();
  private connectionHandlers = new Set<(connected: boolean) => void>();

  constructor(
    private readonly realtimeTopic: string,
    private readonly memberId: string,
    private readonly stageName: string,
    private readonly role: MemberRole,
    private readonly wsFactory: (url: string) => WebSocket = (url) => new WebSocket(url),
  ) {}

  connect(): void {
    if (!isCloudBackendConfigured || !this.realtimeTopic || this.ws) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    if (typeof WebSocket === 'undefined') {
      return;
    }

    this.intentionallyClosed = false;
    const base = getWsBaseUrl();
    const qs = new URLSearchParams({
      memberId: this.memberId,
      stageName: this.stageName,
      role: this.role,
    });
    const url = `${base}/ws/${encodeURIComponent(this.realtimeTopic)}?${qs.toString()}`;

    const socket = this.wsFactory(url);
    this.ws = socket;

    socket.onopen = () => {
      this.connected = true;
      this.retryCount = 0;
      this.emitConnection(true);
      this.startHeartbeat();
    };

    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          payload?: SyncPacket;
          peers?: PeerInfo[];
        };

        if (msg.type === 'sync_packet' && msg.payload) {
          for (const handler of this.packetHandlers) {
            handler(msg.payload);
          }
        } else if (msg.type === 'presence' && Array.isArray(msg.peers)) {
          const others = msg.peers.filter((p) => p.id && p.id !== this.memberId);
          for (const handler of this.presenceHandlers) {
            handler(others);
          }
        }
      } catch {
        // Ignore malformed WebSocket messages
      }
    };

    socket.onclose = () => {
      this.cleanupSocketState();
      if (!this.intentionallyClosed && typeof navigator !== 'undefined' && navigator.onLine) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // onclose handles cleanup and reconnect backoff
    };
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    if (typeof window === 'undefined') return;
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || typeof window === 'undefined') return;
    const delayMs = Math.min(15_000, 1000 * 2 ** Math.min(4, this.retryCount));
    this.retryCount += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delayMs);
  }

  private cleanupSocketState(): void {
    this.stopHeartbeat();
    this.ws = null;
    if (this.connected) {
      this.connected = false;
      this.emitConnection(false);
    }
  }

  private emitConnection(isUp: boolean): void {
    for (const handler of this.connectionHandlers) {
      handler(isUp);
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  send(packet: SyncPacket): void {
    if (!this.ws || !this.connected || this.ws.readyState !== 1) {
      return;
    }
    this.ws.send(
      JSON.stringify({
        type: 'sync_packet',
        payload: packet,
      }),
    );
  }

  onPacket(handler: (packet: SyncPacket) => void): () => void {
    this.packetHandlers.add(handler);
    return () => this.packetHandlers.delete(handler);
  }

  onPresenceChange(handler: (peers: PeerInfo[]) => void): () => void {
    this.presenceHandlers.add(handler);
    return () => this.presenceHandlers.delete(handler);
  }

  onConnectionChange(handler: (connected: boolean) => void): () => void {
    this.connectionHandlers.add(handler);
    return () => this.connectionHandlers.delete(handler);
  }

  close(): void {
    this.intentionallyClosed = true;
    if (this.reconnectTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client disconnect');
      } catch {
        // Ignore close error
      }
    }
    this.cleanupSocketState();
  }
}
