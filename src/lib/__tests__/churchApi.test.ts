import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type SyncChordDB } from '../../db/dexie';
import { flushMutationQueue } from '../../db/syncQueue';
import {
  createChurchLocalFirst,
  createChurchSongbankLocalFirst,
  joinChurchByCode,
  logChurchSongSungLocalFirst,
  openChurchSongbankLocalFirst,
  pullChurchSongToSongbank,
  saveChurchSongLocalFirst,
  saveSingerSongKeyLocalFirst,
  saveSongbankSongToChurchRepo,
} from '../churchApi';
import type { RpcClient } from '../backend';

describe('churchApi (Church Repo, Singer Keys & Songbank Pull/Push)', () => {
  let testDb: SyncChordDB;

  beforeEach(() => {
    testDb = createDatabase(`ChurchApiTest_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('creates a Church offline, records singer keys with auto-deduped singers, logs sung history, and flushes FIFO queue', async () => {
    const { church } = await createChurchLocalFirst({
      name: 'Grace Community Church',
      location: 'Quezon City',
      stageName: 'Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });
    expect(church.syncStatus).toBe('pending_create');

    const { song: masterSong } = await saveChurchSongLocalFirst({
      churchId: church.id,
      title: 'Goodness of God',
      artist: 'Bethel',
      defaultKey: 'G',
      tempoBpm: 63,
      chordproContent: '{comment: Chorus}\n[G]All my life You have [C]been [D]faithful',
      addedByName: 'Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });

    const firstKey = await saveSingerSongKeyLocalFirst({
      churchId: church.id,
      churchSongId: masterSong.id,
      singerName: 'Grace',
      vocalTag: 'Lead',
      preferredKey: 'Ab',
      capoFret: 1,
      notes: 'Acoustic capo 1 plays G',
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });

    // Adding another song key for "grace" (case-insensitive) reuses the same Singer record
    const { song: song2 } = await saveChurchSongLocalFirst({
      churchId: church.id,
      title: 'Way Maker',
      artist: 'Sinach',
      defaultKey: 'E',
      tempoBpm: 68,
      chordproContent: '[E]Way maker',
      addedByName: 'Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });

    const secondKey = await saveSingerSongKeyLocalFirst({
      churchId: church.id,
      churchSongId: song2.id,
      singerName: 'grace',
      preferredKey: 'F',
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });

    expect(secondKey.singer.id).toBe(firstKey.singer.id);
    expect(await testDb.churchSingers.where('churchId').equals(church.id).count()).toBe(1);

    const logged = await logChurchSongSungLocalFirst({
      churchId: church.id,
      keyId: firstKey.singerKey.id,
      sungDate: '2026-12-08',
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });
    expect(logged.singerKey.timesSung).toBe(1);
    expect(logged.singerKey.lastSungAt).toBe('2026-12-08');

    const rpcCalls: string[] = [];
    const client: RpcClient = {
      rpc: vi.fn(async (fn: string) => {
        rpcCalls.push(fn);
        return { data: {}, error: null };
      }),
    };

    const flushResult = await flushMutationQueue(testDb, client, 'dev-1');
    expect(flushResult.failed).toBe(0);
    expect(rpcCalls[0]).toBe('create_church');
    expect(rpcCalls).toContain('upsert_church_song');
    expect(rpcCalls).toContain('upsert_church_singer');
    expect(rpcCalls).toContain('upsert_singer_song_key');
    expect(rpcCalls).toContain('log_church_song_sung');
    expect(await testDb.mutationQueue.count()).toBe(0);
    expect((await testDb.churches.get(church.id))?.syncStatus).toBe('synced');
  });

  it('inherits Songbank access from Church role and pulls/pushes songs with Singer key transposition', async () => {
    const { church } = await createChurchLocalFirst({
      name: 'New Life Band',
      stageName: 'Leader Sam',
      database: testDb,
      client: null,
      deviceId: 'dev-leader',
      isOnline: false,
    });

    const { songbank } = await createChurchSongbankLocalFirst({
      churchId: church.id,
      name: 'Sunday Morning Set',
      stageName: 'Leader Sam',
      database: testDb,
      client: null,
      deviceId: 'dev-leader',
      isOnline: false,
    });
    expect(songbank.churchId).toBe(church.id);

    // Join church as member and open the church Songbank without needing a Songbank room code
    await testDb.churchMemberships.delete(church.id);
    await testDb.memberships.delete(songbank.id);

    await joinChurchByCode({
      code: church.memberCode,
      stageName: 'Bass Player',
      database: testDb,
      client: null,
      deviceId: 'dev-bass',
      isOnline: false,
    });

    const opened = await openChurchSongbankLocalFirst({
      churchId: church.id,
      songbankId: songbank.id,
      stageName: 'Bass Player',
      database: testDb,
      client: null,
      deviceId: 'dev-bass',
      isOnline: false,
    });
    expect(opened.membership.role).toBe('viewer');
    expect(opened.songbank.mdMasterCode).toBeUndefined();

    const { song: master } = await saveChurchSongLocalFirst({
      churchId: church.id,
      title: '10,000 Reasons',
      artist: 'Matt Redman',
      defaultKey: 'G',
      tempoBpm: 73,
      chordproContent: '{comment: Chorus}\n[C]Bless the [G]Lord O my [D]soul [Em]',
      addedByName: 'Leader Sam',
      database: testDb,
      client: null,
      deviceId: 'dev-leader',
      isOnline: false,
    });

    const { singerKey } = await saveSingerSongKeyLocalFirst({
      churchId: church.id,
      churchSongId: master.id,
      singerName: 'Mark',
      preferredKey: 'A',
      database: testDb,
      client: null,
      deviceId: 'dev-leader',
      isOnline: false,
    });

    const pulled = await pullChurchSongToSongbank({
      churchId: church.id,
      churchSongId: master.id,
      targetSongbankId: songbank.id,
      singerKeyId: singerKey.id,
      addedByName: 'Leader Sam',
      database: testDb,
      client: null,
      deviceId: 'dev-leader',
      isOnline: false,
    });
    expect(pulled.song.originalKey).toBe('A');
    expect(pulled.song.chordproContent).toContain('[D]Bless the [A]Lord O my [E]soul [F#m]');

    // Edit/save a new Songbank song back to the Church Master Repo
    const customBankSong = {
      ...pulled.song,
      id: 'bank-song-new',
      title: 'Build My Life',
      originalKey: 'D',
      chordproContent: '[D]Worthy of [G]every song',
    };
    const pushed = await saveSongbankSongToChurchRepo({
      churchId: church.id,
      song: customBankSong,
      addedByName: 'Leader Sam',
      database: testDb,
      client: null,
      deviceId: 'dev-leader',
      isOnline: false,
    });
    expect(pushed.song.title).toBe('Build My Life');
    expect(pushed.song.defaultKey).toBe('D');
  });

  it('keeps multiple versions of the same Church song separate during pull and push-back', async () => {
    const { church } = await createChurchLocalFirst({
      name: 'Grace Church Versions',
      stageName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });

    const { songbank } = await createChurchSongbankLocalFirst({
      churchId: church.id,
      name: 'Sunday Versions Set',
      stageName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });

    const { song: origSong } = await saveChurchSongLocalFirst({
      churchId: church.id,
      title: 'Goodness of God',
      artist: 'Bethel',
      versionLabel: 'Original',
      defaultKey: 'G',
      tempoBpm: 63,
      chordproContent: '[G]All my life You have been faithful',
      addedByName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });

    const { song: acousticSong } = await saveChurchSongLocalFirst({
      churchId: church.id,
      title: 'Goodness of God',
      artist: 'Bethel',
      versionLabel: 'Acoustic',
      defaultKey: 'G',
      tempoBpm: 60,
      chordproContent: '[G]All my life (Acoustic Strip)',
      addedByName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });

    const { singerKey } = await saveSingerSongKeyLocalFirst({
      churchId: church.id,
      churchSongId: acousticSong.id,
      singerName: 'Grace',
      preferredKey: 'A',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });

    const pulled = await pullChurchSongToSongbank({
      churchId: church.id,
      churchSongId: acousticSong.id,
      targetSongbankId: songbank.id,
      singerKeyId: singerKey.id,
      addedByName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });

    expect(pulled.song.versionLabel).toBe('Acoustic');
    expect(pulled.song.originalKey).toBe('A');
    expect(pulled.song.chordproContent).toContain('[A]All my life (Acoustic Strip)');

    // Push updated Acoustic back to Church Repo -> updates Acoustic without touching Original
    const updatedAcoustic = {
      ...pulled.song,
      chordproContent: '[A]All my life (Acoustic Revised)',
    };
    const pushedAcoustic = await saveSongbankSongToChurchRepo({
      churchId: church.id,
      song: updatedAcoustic,
      addedByName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });
    expect(pushedAcoustic.song.id).toBe(acousticSong.id);
    expect((await testDb.churchSongs.get(origSong.id))?.chordproContent).toBe(
      '[G]All my life You have been faithful',
    );

    // Push a brand-new "Youth Live" version -> creates a 3rd master record
    const pushedYouth = await saveSongbankSongToChurchRepo({
      churchId: church.id,
      song: {
        ...pulled.song,
        id: 'bank-youth-live',
        versionLabel: 'Youth Live',
        chordproContent: '[A]All my life (Youth Live)',
      },
      addedByName: 'MD Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-v',
      isOnline: false,
    });
    expect(pushedYouth.song.id).not.toBe(origSong.id);
    expect(pushedYouth.song.id).not.toBe(acousticSong.id);
    expect(pushedYouth.song.versionLabel).toBe('Youth Live');
    expect(await testDb.churchSongs.where('churchId').equals(church.id).count()).toBe(3);
  });
});
