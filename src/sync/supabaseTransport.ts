import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { MemberRole } from '../db/dexie';
import type { CloudTransportAdapter, PeerInfo, SyncPacket } from './types';

/**
 * Supabase Realtime Broadcast + Presence transport on private `room:${realtimeTopic}`.
 * Gracefully degrades to a no-op when Supabase is unconfigured or the browser is offline.
 */
export class SupabaseRoomTransport implements CloudTransportAdapter {
  private channel: RealtimeChannel | null = null;
  private connected = false;
  private packetHandlers = new Set<(packet: SyncPacket) => void>();
  private presenceHandlers = new Set<(peers: PeerInfo[]) => void>();
  private connectionHandlers = new Set<(connected: boolean) => void>();

  constructor(
    private readonly client: SupabaseClient | null,
    private readonly realtimeTopic: string,
    private readonly memberId: string,
    private readonly stageName: string,
    private readonly role: MemberRole,
  ) {}

  connect(): void {
    if (!this.client || !this.realtimeTopic || this.channel) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }

    const channel = this.client.channel(`room:${this.realtimeTopic}`, {
      config: {
        broadcast: { self: false },
        presence: { key: this.memberId },
      },
    });

    channel.on('broadcast', { event: 'sync_packet' }, (msg) => {
      const packet = (msg as { payload?: SyncPacket }).payload;
      if (!packet) return;
      for (const handler of this.packetHandlers) {
        handler(packet);
      }
    });

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<{
        memberId: string;
        stageName: string;
        role: MemberRole;
      }>();
      const peers: PeerInfo[] = [];
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry.memberId && entry.memberId !== this.memberId) {
            peers.push({
              id: entry.memberId,
              stageName: entry.stageName || 'Musician',
              role: entry.role || 'viewer',
              source: 'cloud',
            });
          }
        }
      }
      for (const handler of this.presenceHandlers) {
        handler(peers);
      }
    });

    channel.subscribe((status) => {
      const isUp = status === 'SUBSCRIBED';
      this.connected = isUp;
      for (const handler of this.connectionHandlers) {
        handler(isUp);
      }
      if (isUp) {
        void channel.track({
          memberId: this.memberId,
          stageName: this.stageName,
          role: this.role,
        });
      }
    });

    this.channel = channel;
  }

  isConnected(): boolean {
    return this.connected;
  }

  async send(packet: SyncPacket): Promise<void> {
    if (!this.channel || !this.connected) {
      return;
    }
    await this.channel.send({
      type: 'broadcast',
      event: 'sync_packet',
      payload: packet,
    });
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
    if (this.channel && this.client) {
      void this.client.removeChannel(this.channel);
    }
    this.channel = null;
    this.connected = false;
    for (const handler of this.connectionHandlers) {
      handler(false);
    }
  }
}
