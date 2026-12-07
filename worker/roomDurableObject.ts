import { DurableObject } from 'cloudflare:workers';
import type { WorkerEnv } from './types';

interface SocketAttachment {
  memberId: string;
  stageName: string;
  role: string;
}

/**
 * Per-Songbank real-time WebSocket coordinator using the Durable Objects WebSocket API.
 * Broadcasts SyncPackets and live room presence across connected band devices.
 */
export class RoomDurableObject extends DurableObject<WorkerEnv> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const url = new URL(request.url);
    const memberId = (url.searchParams.get('memberId') ?? '').trim() || crypto.randomUUID();
    const stageName = (url.searchParams.get('stageName') ?? '').trim() || 'Musician';
    const role = (url.searchParams.get('role') ?? '').trim() || 'viewer';

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ memberId, stageName, role } satisfies SocketAttachment);

    this.broadcastPresence();

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const rawText = typeof message === 'string' ? message : new TextDecoder().decode(message);

    try {
      const parsed = JSON.parse(rawText) as { type?: string };
      if (parsed.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        return;
      }

      if (parsed.type === 'sync_packet') {
        for (const peer of this.ctx.getWebSockets()) {
          if (peer !== ws) {
            try {
              peer.send(rawText);
            } catch {
              // Ignore closed socket
            }
          }
        }
      }
    } catch {
      // Ignore malformed WebSocket payloads
    }
  }

  async webSocketClose(
    ws: WebSocket,
    code: number,
    reason: string,
    _wasClean: boolean,
  ): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed
    }
    this.broadcastPresence(ws);
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // Already closed
    }
    this.broadcastPresence(ws);
  }

  private broadcastPresence(excludeSocket?: WebSocket): void {
    const peers: Array<{ id: string; stageName: string; role: string; source: 'cloud' }> = [];
    const seenMemberIds = new Set<string>();

    for (const socket of this.ctx.getWebSockets()) {
      if (socket === excludeSocket) continue;
      const meta = socket.deserializeAttachment() as SocketAttachment | null;
      if (!meta?.memberId || seenMemberIds.has(meta.memberId)) continue;
      seenMemberIds.add(meta.memberId);
      peers.push({
        id: meta.memberId,
        stageName: meta.stageName,
        role: meta.role,
        source: 'cloud',
      });
    }

    const payload = JSON.stringify({ type: 'presence', peers });
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === excludeSocket) continue;
      try {
        socket.send(payload);
      } catch {
        // Ignore dead socket
      }
    }
  }
}
