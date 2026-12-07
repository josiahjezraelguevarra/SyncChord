import { describe, expect, it, vi } from 'vitest';
import { CloudflareRoomTransport } from '../cloudflareWsTransport';
import type { PeerInfo, SyncPacket } from '../types';

class MockWebSocket {
  readyState = 0;
  sent: string[] = [];
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  close = vi.fn(() => {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  });

  constructor(public readonly url: string) {}

  send(data: string): void {
    this.sent.push(data);
  }

  triggerOpen(): void {
    this.readyState = 1;
    this.onopen?.({} as Event);
  }

  triggerMessage(data: unknown): void {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}

describe('CloudflareRoomTransport', () => {
  it('connects to /ws/:topic, filters self from presence, sends & receives sync_packet, and closes cleanly', () => {
    let createdSocket: MockWebSocket | null = null;
    const transport = new CloudflareRoomTransport(
      'topic-abc',
      'mem-1',
      'MD Josiah',
      'md',
      (url) => {
        createdSocket = new MockWebSocket(url);
        return createdSocket as unknown as WebSocket;
      },
    );

    const seenPackets: SyncPacket[] = [];
    const seenPeers: PeerInfo[][] = [];
    const connStates: boolean[] = [];

    transport.onPacket((p) => seenPackets.push(p));
    transport.onPresenceChange((peers) => seenPeers.push(peers));
    transport.onConnectionChange((up) => connStates.push(up));

    transport.connect();
    expect(createdSocket).not.toBeNull();
    expect(createdSocket!.url).toContain('/ws/topic-abc');
    expect(createdSocket!.url).toContain('memberId=mem-1');

    createdSocket!.triggerOpen();
    expect(transport.isConnected()).toBe(true);
    expect(connStates).toEqual([true]);

    createdSocket!.triggerMessage({
      type: 'presence',
      peers: [
        { id: 'mem-1', stageName: 'MD Josiah', role: 'md', source: 'cloud' },
        { id: 'mem-2', stageName: 'Grace', role: 'viewer', source: 'cloud' },
      ],
    });
    expect(seenPeers[0]).toEqual([
      { id: 'mem-2', stageName: 'Grace', role: 'viewer', source: 'cloud' },
    ]);

    const pkt: SyncPacket = {
      type: 'LIVE_STATE',
      packetId: 'pkt-1',
      songbankId: 'bank-1',
      senderMemberId: 'mem-1',
      timestamp: 1000,
      state: {
        packetId: 'pkt-1',
        songbankId: 'bank-1',
        songId: 'song-1',
        targetKey: 'A',
        activeSectionId: 'chorus',
        autoScrollSpeed: 0,
        senderMemberId: 'mem-1',
        senderName: 'MD Josiah',
        timestamp: 1000,
      },
    };
    transport.send(pkt);
    expect(JSON.parse(createdSocket!.sent[0])).toEqual({
      type: 'sync_packet',
      payload: pkt,
    });

    createdSocket!.triggerMessage({ type: 'sync_packet', payload: pkt });
    expect(seenPackets).toEqual([pkt]);

    transport.close();
    expect(transport.isConnected()).toBe(false);
    expect(connStates).toEqual([true, false]);
  });
});
