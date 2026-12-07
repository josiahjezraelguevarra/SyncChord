import type { DataChunkPacket } from './types';

export const CHUNK_SIZE = 12_000;

export interface ChunkEncodeInput {
  transferId: string;
  songbankId: string;
  senderMemberId: string;
  entityType: 'song' | 'setlist';
  payload: unknown;
  createPacketId: () => string;
  chunkSize?: number;
}

/**
 * Splits a JSON-serializable entity into <=12 KB DataChunkPackets for WebRTC DataChannels.
 */
export function encodeDataToChunks(input: ChunkEncodeInput): DataChunkPacket[] {
  const json = JSON.stringify(input.payload);
  const size = input.chunkSize ?? CHUNK_SIZE;
  const totalChunks = Math.max(1, Math.ceil(json.length / size));
  const now = Date.now();
  const packets: DataChunkPacket[] = [];

  for (let idx = 0; idx < totalChunks; idx += 1) {
    const start = idx * size;
    packets.push({
      type: 'DATA_CHUNK',
      packetId: input.createPacketId(),
      songbankId: input.songbankId,
      senderMemberId: input.senderMemberId,
      timestamp: now,
      transferId: input.transferId,
      entityType: input.entityType,
      chunkIndex: idx,
      totalChunks,
      data: json.slice(start, start + size),
    });
  }

  return packets;
}

interface PendingTransfer {
  entityType: 'song' | 'setlist';
  totalChunks: number;
  parts: Array<string | undefined>;
  receivedCount: number;
  createdAt: number;
}

/**
 * Reassembles chunked DataChannel payloads (handles out-of-order delivery cleanly).
 */
export class ChunkReassembler {
  private transfers = new Map<string, PendingTransfer>();

  ingest<T = unknown>(
    chunk: DataChunkPacket,
  ): { entityType: 'song' | 'setlist'; payload: T } | null {
    if (chunk.totalChunks <= 0 || chunk.chunkIndex < 0 || chunk.chunkIndex >= chunk.totalChunks) {
      return null;
    }

    let entry = this.transfers.get(chunk.transferId);
    if (!entry) {
      entry = {
        entityType: chunk.entityType,
        totalChunks: chunk.totalChunks,
        parts: new Array<string | undefined>(chunk.totalChunks),
        receivedCount: 0,
        createdAt: Date.now(),
      };
      this.transfers.set(chunk.transferId, entry);
    }

    if (entry.parts[chunk.chunkIndex] === undefined) {
      entry.parts[chunk.chunkIndex] = chunk.data;
      entry.receivedCount += 1;
    }

    if (entry.receivedCount < entry.totalChunks) {
      return null;
    }

    this.transfers.delete(chunk.transferId);
    const joined = entry.parts.join('');
    try {
      const payload = JSON.parse(joined) as T;
      return { entityType: entry.entityType, payload };
    } catch {
      return null;
    }
  }

  pruneStale(maxAgeMs = 60_000): void {
    const cutoff = Date.now() - maxAgeMs;
    for (const [id, entry] of this.transfers.entries()) {
      if (entry.createdAt < cutoff) {
        this.transfers.delete(id);
      }
    }
  }

  get activeTransferCount(): number {
    return this.transfers.size;
  }
}
