import { describe, expect, it } from 'vitest';
import { ChunkReassembler, encodeDataToChunks } from '../chunkTransfer';

describe('chunkTransfer', () => {
  it('splits payloads into bounded chunks and reassembles out-of-order delivery cleanly', () => {
    const largeSong = {
      id: 'song-big',
      title: 'Long Medley',
      chordproContent: '[G]Praise '.repeat(400),
    };

    let counter = 0;
    const chunks = encodeDataToChunks({
      transferId: 'tx-1',
      songbankId: 'bank-1',
      senderMemberId: 'mem-1',
      entityType: 'song',
      payload: largeSong,
      createPacketId: () => `pkt-${(counter += 1)}`,
      chunkSize: 500,
    });

    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(c.data.length).toBeLessThanOrEqual(500);
    }

    const reassembler = new ChunkReassembler();
    // Deliver chunks in reverse order
    let result = null;
    for (let i = chunks.length - 1; i >= 0; i -= 1) {
      result = reassembler.ingest<typeof largeSong>(chunks[i]);
    }

    expect(result).not.toBeNull();
    expect(result?.entityType).toBe('song');
    expect(result?.payload).toEqual(largeSong);
    expect(reassembler.activeTransferCount).toBe(0);
  });
});
