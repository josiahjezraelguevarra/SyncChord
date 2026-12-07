import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type SyncChordDB } from '../dexie';
import { computeBackoffMs, enqueueMutation, flushMutationQueue } from '../syncQueue';
import type { RpcClient } from '../../lib/supabase';

describe('syncQueue', () => {
  let testDb: SyncChordDB;

  beforeEach(() => {
    testDb = createDatabase(`SyncQueueTest_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('flushes CREATE_SONGBANK before UPSERT_SONG in FIFO order and marks entities synced', async () => {
    await testDb.songbanks.put({
      id: 'bank-1',
      name: 'Sunday Set',
      mdMasterCode: 'MD-8492',
      collabCode: 'EDIT-3910',
      viewCode: 'JAM-1044',
      realtimeTopic: 'topic-1',
      isPublicRepo: false,
      createdAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'pending_create',
    });

    await testDb.songs.put({
      id: 'song-1',
      songbankId: 'bank-1',
      addedByName: 'Alex',
      title: 'Great Are You Lord',
      artist: 'All Sons',
      originalKey: 'G',
      tempoBpm: 72,
      chordproContent: '[G]You give life',
      updatedAt: '2026-12-07T00:00:01.000Z',
      syncStatus: 'pending',
    });

    await enqueueMutation(testDb, {
      entityType: 'songbank',
      entityId: 'bank-1',
      songbankId: 'bank-1',
      operation: 'CREATE_SONGBANK',
      payload: {
        name: 'Sunday Set',
        mdMasterCode: 'MD-8492',
        collabCode: 'EDIT-3910',
        viewCode: 'JAM-1044',
        stageName: 'Alex',
        realtimeTopic: 'topic-1',
      },
    });

    await enqueueMutation(testDb, {
      entityType: 'song',
      entityId: 'song-1',
      songbankId: 'bank-1',
      operation: 'UPSERT_SONG',
      payload: {
        title: 'Great Are You Lord',
        artist: 'All Sons',
        originalKey: 'G',
        tempoBpm: 72,
        chordproContent: '[G]You give life',
      },
    });

    const callOrder: string[] = [];
    const client: RpcClient = {
      rpc: vi.fn(async (fn: string) => {
        callOrder.push(fn);
        return { data: {}, error: null };
      }),
    };

    const result = await flushMutationQueue(testDb, client, 'dev-1');
    expect(result).toEqual({ processed: 2, succeeded: 2, failed: 0, skipped: 0 });
    expect(callOrder).toEqual(['create_songbank', 'upsert_song']);
    expect(await testDb.mutationQueue.count()).toBe(0);
    expect((await testDb.songbanks.get('bank-1'))?.syncStatus).toBe('synced');
    expect((await testDb.songs.get('song-1'))?.syncStatus).toBe('synced');
  });

  it('skips dependent mutations when CREATE_SONGBANK fails, while flushing independent banks and recovering on retry', async () => {
    await testDb.songbanks.bulkPut([
      {
        id: 'bank-a',
        name: 'Bank A',
        mdMasterCode: 'MD-2222',
        collabCode: 'EDIT-2222',
        viewCode: 'JAM-2222',
        realtimeTopic: 't-a',
        isPublicRepo: false,
        createdAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'pending_create',
      },
      {
        id: 'bank-b',
        name: 'Bank B',
        viewCode: 'JAM-3333',
        realtimeTopic: 't-b',
        isPublicRepo: false,
        createdAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
    ]);

    await testDb.songs.put({
      id: 'song-b',
      songbankId: 'bank-b',
      addedByName: 'Alex',
      title: 'Song B',
      artist: '',
      originalKey: 'C',
      tempoBpm: 120,
      chordproContent: '[C]Hello',
      updatedAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'pending',
    });

    await enqueueMutation(testDb, {
      entityType: 'songbank',
      entityId: 'bank-a',
      songbankId: 'bank-a',
      operation: 'CREATE_SONGBANK',
      payload: {
        name: 'Bank A',
        mdMasterCode: 'MD-2222',
        collabCode: 'EDIT-2222',
        viewCode: 'JAM-2222',
        stageName: 'Alex',
      },
    });
    await enqueueMutation(testDb, {
      entityType: 'song',
      entityId: 'song-a',
      songbankId: 'bank-a',
      operation: 'UPSERT_SONG',
      payload: { title: 'Song A', chordproContent: '[G]A' },
    });
    await enqueueMutation(testDb, {
      entityType: 'song',
      entityId: 'song-b',
      songbankId: 'bank-b',
      operation: 'UPSERT_SONG',
      payload: { title: 'Song B', chordproContent: '[C]Hello' },
    });

    let failCreate = true;
    const client: RpcClient = {
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'create_songbank' && failCreate) {
          return { data: null, error: { message: 'Temporary outage' } };
        }
        return { data: {}, error: null };
      }),
    };

    const pass1 = await flushMutationQueue(testDb, client, 'dev-1');
    expect(pass1).toEqual({ processed: 2, succeeded: 1, failed: 1, skipped: 1 });

    const remaining = await testDb.mutationQueue.orderBy('id').toArray();
    expect(remaining).toHaveLength(2);
    expect(remaining[0].retryCount).toBe(1);
    expect(remaining[0].lastError).toBe('Temporary outage');
    expect(remaining[1].retryCount).toBe(0);
    expect((await testDb.songs.get('song-b'))?.syncStatus).toBe('synced');

    failCreate = false;
    const pass2 = await flushMutationQueue(testDb, client, 'dev-1');
    expect(pass2).toEqual({ processed: 2, succeeded: 2, failed: 0, skipped: 0 });
    expect(await testDb.mutationQueue.count()).toBe(0);
    expect((await testDb.songbanks.get('bank-a'))?.syncStatus).toBe('synced');
  });

  it('computes bounded exponential backoff', () => {
    expect(computeBackoffMs(0)).toBe(1000);
    expect(computeBackoffMs(1)).toBe(2000);
    expect(computeBackoffMs(10)).toBe(60000);
  });
});
