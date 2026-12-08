import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type SyncChordDB } from '../../db/dexie';
import {
  decodeOfflineBundle,
  encodeOfflineBundle,
  exportFullBackupPayload,
  exportOrganizationBundlePayload,
  exportSongbankBundlePayload,
  importOfflineBundleBytes,
} from '../offlineBundle';

describe('offlineBundle (.syncchord export/import & code redaction)', () => {
  let hostDb: SyncChordDB;
  let joinerDb: SyncChordDB;

  beforeEach(() => {
    hostDb = createDatabase(`BundleHost_${Math.random().toString(36).slice(2)}`);
    joinerDb = createDatabase(`BundleJoiner_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await Promise.all([hostDb.delete(), joinerDb.delete()]);
  });

  it('exports Songbank bundle without MD/EDIT codes and imports safely as viewer', async () => {
    await hostDb.songbanks.put({
      id: 'bank-1',
      name: 'Sunday Live',
      mdMasterCode: 'MD-9999',
      collabCode: 'EDIT-8888',
      viewCode: 'JAM-7777',
      realtimeTopic: 'topic-1',
      isPublicRepo: false,
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await hostDb.songs.put({
      id: 'song-1',
      songbankId: 'bank-1',
      addedByName: 'MD',
      title: 'A Thousand Hallelujahs',
      artist: 'Victory Worship',
      versionLabel: 'Original',
      originalKey: 'D',
      tempoBpm: 71,
      chordproContent: '{comment: Verse}\n[D]Grace',
      updatedAt: '2026-12-08T01:00:00.000Z',
      syncStatus: 'synced',
    });
    await hostDb.setlists.put({
      id: 'set-1',
      songbankId: 'bank-1',
      name: 'AM Service',
      items: [{ position: 0, songId: 'song-1', overrideKey: 'E' }],
      updatedAt: '2026-12-08T01:00:00.000Z',
      syncStatus: 'synced',
    });

    const payload = await exportSongbankBundlePayload('bank-1', hostDb);
    expect(payload.songbank.mdMasterCode).toBeUndefined();
    expect(payload.songbank.collabCode).toBeUndefined();
    expect(payload.songbank.viewCode).toBe('JAM-7777');

    const encoded = encodeOfflineBundle(payload);
    const decoded = decodeOfflineBundle(encoded);
    expect(decoded.kind).toBe('songbank');

    const summary = await importOfflineBundleBytes(encoded, 'Sarah (Keys)', joinerDb, 'dev-sarah');
    expect(summary.targetRoute).toBe('/bank/bank-1');
    expect(summary.songsImported).toBe(1);
    expect(summary.setlistsImported).toBe(1);

    const importedBank = await joinerDb.songbanks.get('bank-1');
    const membership = await joinerDb.memberships.get('bank-1');
    const importedSong = await joinerDb.songs.get('song-1');

    expect(importedBank?.mdMasterCode).toBeUndefined();
    expect(importedBank?.collabCode).toBeUndefined();
    expect(membership?.role).toBe('viewer');
    expect(membership?.stageName).toBe('Sarah (Keys)');
    expect(importedSong?.title).toBe('A Thousand Hallelujahs');
  });

  it('exports Organization bundle without ORG/LEAD codes and imports singers, keys, and songs', async () => {
    await hostDb.churches.put({
      id: 'org-1',
      name: 'Grace Collective',
      location: 'Main Hall',
      adminCode: 'ORG-1111',
      leaderCode: 'LEAD-2222',
      memberCode: 'TEAM-3333',
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await hostDb.churchSingers.put({
      id: 'singer-1',
      churchId: 'org-1',
      name: 'Grace',
      vocalTag: 'Lead',
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await hostDb.churchSongs.put({
      id: 'cs-1',
      churchId: 'org-1',
      title: 'Holy Forever',
      artist: 'Chris Tomlin',
      defaultKey: 'G',
      tempoBpm: 72,
      chordproContent: '[G]Holy',
      addedByName: 'Leader',
      updatedAt: '2026-12-08T01:00:00.000Z',
      syncStatus: 'synced',
    });
    await hostDb.singerSongKeys.put({
      id: 'sk-1',
      churchId: 'org-1',
      churchSongId: 'cs-1',
      singerId: 'singer-1',
      preferredKey: 'Ab',
      capoFret: 1,
      notes: 'Capo 1',
      timesSung: 2,
      updatedAt: '2026-12-08T01:00:00.000Z',
      syncStatus: 'synced',
    });

    const payload = await exportOrganizationBundlePayload('org-1', hostDb);
    expect(payload.church.adminCode).toBeUndefined();
    expect(payload.church.leaderCode).toBeUndefined();
    expect(payload.church.memberCode).toBe('TEAM-3333');

    const encoded = encodeOfflineBundle(payload);
    const summary = await importOfflineBundleBytes(encoded, 'Bassist', joinerDb, 'dev-bass');
    expect(summary.targetRoute).toBe('/org/org-1');
    expect(summary.singersImported).toBe(1);
    expect(summary.songsImported).toBe(1);

    const orgMem = await joinerDb.churchMemberships.get('org-1');
    expect(orgMem?.role).toBe('member');
    expect((await joinerDb.singerSongKeys.get('sk-1'))?.preferredKey).toBe('Ab');
  });

  it('restores a full personal device backup cleanly', async () => {
    await hostDb.songbanks.put({
      id: 'bank-personal',
      name: 'My MD Bank',
      mdMasterCode: 'MD-5555',
      viewCode: 'JAM-6666',
      realtimeTopic: 't-personal',
      isPublicRepo: false,
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
    const backup = await exportFullBackupPayload(hostDb);
    const encoded = encodeOfflineBundle(backup);
    const summary = await importOfflineBundleBytes(encoded, 'Josiah', joinerDb, 'dev-1');
    expect(summary.kind).toBe('full_backup');
    expect((await joinerDb.songbanks.get('bank-personal'))?.mdMasterCode).toBe('MD-5555');
  });
});
