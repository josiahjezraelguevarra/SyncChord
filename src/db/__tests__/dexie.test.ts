import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, purgeSongbankLocal, type SyncChordDB } from '../dexie';

describe('SyncChordDB (Dexie)', () => {
  let testDb: SyncChordDB;

  beforeEach(() => {
    testDb = createDatabase(`SyncChordTest_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('stores and retrieves songbanks, memberships, rosterCache, songs, setlists, and FIFO mutationQueue', async () => {
    const bankId = 'bank-1';
    await testDb.songbanks.put({
      id: bankId,
      name: 'Sunday Set',
      mdMasterCode: 'MD-8492',
      collabCode: 'EDIT-3910',
      viewCode: 'JAM-1044',
      realtimeTopic: 'topic-1',
      isPublicRepo: false,
      createdAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'pending_create',
    });

    await testDb.memberships.put({
      songbankId: bankId,
      memberId: 'mem-1',
      deviceId: 'dev-1',
      stageName: 'Lead MD',
      role: 'md',
      canAddSongs: true,
      canEditSongs: true,
      canTransposeLive: true,
      lastSeen: '2026-12-07T00:00:00.000Z',
    });

    await testDb.rosterCache.put({
      id: `${bankId}:mem-1`,
      songbankId: bankId,
      memberId: 'mem-1',
      stageName: 'Lead MD',
      role: 'md',
      canAddSongs: true,
      canEditSongs: true,
      canTransposeLive: true,
      lastSeen: '2026-12-07T00:00:00.000Z',
    });

    await testDb.songs.put({
      id: 'song-1',
      songbankId: bankId,
      addedByName: 'Lead MD',
      title: 'Amazing Grace',
      artist: 'Traditional',
      originalKey: 'G',
      tempoBpm: 72,
      chordproContent: '{title: Amazing Grace}\n[G]Amazing [C]grace',
      updatedAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'pending',
    });

    await testDb.setlists.put({
      id: 'set-1',
      songbankId: bankId,
      name: 'Evening Service',
      gigDate: '2026-12-13',
      items: [
        { position: 0, songId: 'song-1', overrideKey: 'A', notes: 'Acoustic intro' },
      ],
      updatedAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'pending',
    });

    await testDb.mutationQueue.add({
      entityType: 'songbank',
      entityId: bankId,
      songbankId: bankId,
      operation: 'CREATE_SONGBANK',
      payload: { name: 'Sunday Set' },
      createdAt: '2026-12-07T00:00:01.000Z',
      retryCount: 0,
    });

    await testDb.mutationQueue.add({
      entityType: 'song',
      entityId: 'song-1',
      songbankId: bankId,
      operation: 'UPSERT_SONG',
      payload: { title: 'Amazing Grace' },
      createdAt: '2026-12-07T00:00:02.000Z',
      retryCount: 0,
    });

    const bank = await testDb.songbanks.get(bankId);
    const setlist = await testDb.setlists.get('set-1');
    const queue = await testDb.mutationQueue.orderBy('id').toArray();

    expect(bank?.name).toBe('Sunday Set');
    expect(setlist?.items[0]).toEqual({
      position: 0,
      songId: 'song-1',
      overrideKey: 'A',
      notes: 'Acoustic intro',
    });
    expect(queue.map((q) => q.operation)).toEqual(['CREATE_SONGBANK', 'UPSERT_SONG']);
  });

  it('purgeSongbankLocal atomically deletes one songbank and its children while leaving others intact', async () => {
    await testDb.songbanks.bulkPut([
      {
        id: 'bank-a',
        name: 'Bank A',
        viewCode: 'JAM-1111',
        realtimeTopic: 'topic-a',
        isPublicRepo: false,
        createdAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
      {
        id: 'bank-b',
        name: 'Bank B',
        viewCode: 'JAM-2222',
        realtimeTopic: 'topic-b',
        isPublicRepo: false,
        createdAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
    ]);

    await testDb.memberships.bulkPut([
      {
        songbankId: 'bank-a',
        memberId: 'm-a',
        deviceId: 'd-1',
        stageName: 'User',
        role: 'md',
        canAddSongs: true,
        canEditSongs: true,
        canTransposeLive: true,
        lastSeen: '2026-12-07T00:00:00.000Z',
      },
      {
        songbankId: 'bank-b',
        memberId: 'm-b',
        deviceId: 'd-1',
        stageName: 'User',
        role: 'viewer',
        canAddSongs: false,
        canEditSongs: false,
        canTransposeLive: false,
        lastSeen: '2026-12-07T00:00:00.000Z',
      },
    ]);

    await testDb.rosterCache.bulkPut([
      {
        id: 'bank-a:m-a',
        songbankId: 'bank-a',
        memberId: 'm-a',
        stageName: 'User',
        role: 'md',
        canAddSongs: true,
        canEditSongs: true,
        canTransposeLive: true,
        lastSeen: '2026-12-07T00:00:00.000Z',
      },
      {
        id: 'bank-b:m-b',
        songbankId: 'bank-b',
        memberId: 'm-b',
        stageName: 'User',
        role: 'viewer',
        canAddSongs: false,
        canEditSongs: false,
        canTransposeLive: false,
        lastSeen: '2026-12-07T00:00:00.000Z',
      },
    ]);

    await testDb.songs.bulkPut([
      {
        id: 'song-a',
        songbankId: 'bank-a',
        addedByName: 'User',
        title: 'Song A',
        artist: '',
        originalKey: 'C',
        tempoBpm: 100,
        chordproContent: '[C]Test',
        updatedAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
      {
        id: 'song-b',
        songbankId: 'bank-b',
        addedByName: 'User',
        title: 'Song B',
        artist: '',
        originalKey: 'D',
        tempoBpm: 110,
        chordproContent: '[D]Test',
        updatedAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
    ]);

    await testDb.setlists.bulkPut([
      {
        id: 'set-a',
        songbankId: 'bank-a',
        name: 'Set A',
        items: [],
        updatedAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
      {
        id: 'set-b',
        songbankId: 'bank-b',
        name: 'Set B',
        items: [],
        updatedAt: '2026-12-07T00:00:00.000Z',
        syncStatus: 'synced',
      },
    ]);

    await testDb.mutationQueue.bulkAdd([
      {
        entityType: 'song',
        entityId: 'song-a',
        songbankId: 'bank-a',
        operation: 'UPSERT_SONG',
        payload: {},
        createdAt: '2026-12-07T00:00:00.000Z',
        retryCount: 0,
      },
      {
        entityType: 'song',
        entityId: 'song-b',
        songbankId: 'bank-b',
        operation: 'UPSERT_SONG',
        payload: {},
        createdAt: '2026-12-07T00:00:00.000Z',
        retryCount: 0,
      },
    ]);

    await purgeSongbankLocal(testDb, 'bank-a');

    expect(await testDb.songbanks.count()).toBe(1);
    expect(await testDb.songbanks.get('bank-b')).toBeDefined();
    expect(await testDb.memberships.count()).toBe(1);
    expect(await testDb.rosterCache.count()).toBe(1);
    expect(await testDb.songs.count()).toBe(1);
    expect(await testDb.setlists.count()).toBe(1);
    expect(await testDb.mutationQueue.count()).toBe(1);
  });
});
