import { deflate, inflate } from 'pako';
import {
  db,
  type LocalChurch,
  type LocalChurchMembership,
  type LocalChurchSinger,
  type LocalChurchSong,
  type LocalMembership,
  type LocalRosterMember,
  type LocalSetlist,
  type LocalSingerSongKey,
  type LocalSong,
  type LocalSongbank,
  type SyncChordDB,
} from '../db/dexie';
import { getOrCreateDeviceId } from './deviceIdentity';
import { permissionsForRole, redactChurchForRole, redactSongbankForRole } from './roomCodes';

export type OfflineBundleKind = 'songbank' | 'organization' | 'full_backup';

export interface SongbankBundlePayload {
  v: 1;
  kind: 'songbank';
  exportedAt: string;
  songbank: LocalSongbank;
  songs: LocalSong[];
  setlists: LocalSetlist[];
}

export interface OrganizationBundlePayload {
  v: 1;
  kind: 'organization';
  exportedAt: string;
  church: LocalChurch;
  singers: LocalChurchSinger[];
  churchSongs: LocalChurchSong[];
  singerSongKeys: LocalSingerSongKey[];
  linkedSongbanks: LocalSongbank[];
  linkedSongs: LocalSong[];
  linkedSetlists: LocalSetlist[];
}

export interface FullBackupBundlePayload {
  v: 1;
  kind: 'full_backup';
  exportedAt: string;
  songbanks: LocalSongbank[];
  memberships: LocalMembership[];
  rosterCache: LocalRosterMember[];
  songs: LocalSong[];
  setlists: LocalSetlist[];
  churches: LocalChurch[];
  churchMemberships: LocalChurchMembership[];
  churchSingers: LocalChurchSinger[];
  churchSongs: LocalChurchSong[];
  singerSongKeys: LocalSingerSongKey[];
}

export type OfflineBundlePayload =
  | SongbankBundlePayload
  | OrganizationBundlePayload
  | FullBackupBundlePayload;

export interface ImportBundleSummary {
  kind: OfflineBundleKind;
  name: string;
  songsImported: number;
  setlistsImported: number;
  singersImported: number;
  targetRoute: string;
}

const BUNDLE_PREFIX = 'SCB1:';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function slugifyFilename(name: string, fallback: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function createId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export function encodeOfflineBundle(payload: OfflineBundlePayload): string {
  const json = JSON.stringify(payload);
  const compressed = deflate(json);
  return `${BUNDLE_PREFIX}${bytesToBase64(compressed)}`;
}

export function decodeOfflineBundle(rawInput: string | Uint8Array): OfflineBundlePayload {
  const rawText =
    typeof rawInput === 'string'
      ? rawInput.trim()
      : new TextDecoder().decode(rawInput).trim();

  if (!rawText.startsWith(BUNDLE_PREFIX)) {
    throw new Error('Invalid .syncchord file format.');
  }

  const encoded = rawText.slice(BUNDLE_PREFIX.length).trim();
  const bytes = base64ToBytes(encoded);
  const json = inflate(bytes, { toText: true });
  const parsed = JSON.parse(json) as OfflineBundlePayload;

  if (
    !parsed ||
    parsed.v !== 1 ||
    (parsed.kind !== 'songbank' &&
      parsed.kind !== 'organization' &&
      parsed.kind !== 'full_backup')
  ) {
    throw new Error('Unsupported or corrupted .syncchord bundle.');
  }

  return parsed;
}

/**
 * Exports a redacted Songbank bundle (Musician View Code only; never includes MD or EDIT codes).
 */
export async function exportSongbankBundlePayload(
  songbankId: string,
  database: SyncChordDB = db,
): Promise<SongbankBundlePayload> {
  const [bank, songs, setlists] = await Promise.all([
    database.songbanks.get(songbankId),
    database.songs.where('songbankId').equals(songbankId).toArray(),
    database.setlists.where('songbankId').equals(songbankId).toArray(),
  ]);

  if (!bank) {
    throw new Error('Songbank not found locally.');
  }

  const safeBank = redactSongbankForRole(bank, 'viewer');

  return {
    v: 1,
    kind: 'songbank',
    exportedAt: new Date().toISOString(),
    songbank: { ...safeBank, syncStatus: 'synced' },
    songs: songs.map((s) => ({ ...s, syncStatus: 'synced' })),
    setlists: setlists.map((sl) => ({ ...sl, syncStatus: 'synced' })),
  };
}

/**
 * Exports a redacted Organization bundle (Team Member Code only; never includes ORG Admin or LEAD codes).
 */
export async function exportOrganizationBundlePayload(
  churchId: string,
  database: SyncChordDB = db,
): Promise<OrganizationBundlePayload> {
  const [church, singers, churchSongs, singerSongKeys, linkedBanksRaw] = await Promise.all([
    database.churches.get(churchId),
    database.churchSingers.where('churchId').equals(churchId).toArray(),
    database.churchSongs.where('churchId').equals(churchId).toArray(),
    database.singerSongKeys.where('churchId').equals(churchId).toArray(),
    database.songbanks.where('churchId').equals(churchId).toArray(),
  ]);

  if (!church) {
    throw new Error('Organization not found locally.');
  }

  const safeChurch = redactChurchForRole(church, 'member');
  const linkedBankIds = linkedBanksRaw.map((b) => b.id);
  const linkedSongs: LocalSong[] = [];
  const linkedSetlists: LocalSetlist[] = [];

  for (const bId of linkedBankIds) {
    const [bSongs, bSetlists] = await Promise.all([
      database.songs.where('songbankId').equals(bId).toArray(),
      database.setlists.where('songbankId').equals(bId).toArray(),
    ]);
    linkedSongs.push(...bSongs.map((s) => ({ ...s, syncStatus: 'synced' as const })));
    linkedSetlists.push(...bSetlists.map((sl) => ({ ...sl, syncStatus: 'synced' as const })));
  }

  return {
    v: 1,
    kind: 'organization',
    exportedAt: new Date().toISOString(),
    church: { ...safeChurch, syncStatus: 'synced' },
    singers: singers.map((sg) => ({ ...sg, syncStatus: 'synced' })),
    churchSongs: churchSongs.map((cs) => ({ ...cs, syncStatus: 'synced' })),
    singerSongKeys: singerSongKeys.map((sk) => ({ ...sk, syncStatus: 'synced' })),
    linkedSongbanks: linkedBanksRaw.map((b) => ({
      ...redactSongbankForRole(b, 'viewer'),
      syncStatus: 'synced',
    })),
    linkedSongs,
    linkedSetlists,
  };
}

/**
 * Exports a complete personal device backup across all cached workspaces.
 */
export async function exportFullBackupPayload(
  database: SyncChordDB = db,
): Promise<FullBackupBundlePayload> {
  const [
    songbanks,
    memberships,
    rosterCache,
    songs,
    setlists,
    churches,
    churchMemberships,
    churchSingers,
    churchSongs,
    singerSongKeys,
  ] = await Promise.all([
    database.songbanks.toArray(),
    database.memberships.toArray(),
    database.rosterCache.toArray(),
    database.songs.toArray(),
    database.setlists.toArray(),
    database.churches.toArray(),
    database.churchMemberships.toArray(),
    database.churchSingers.toArray(),
    database.churchSongs.toArray(),
    database.singerSongKeys.toArray(),
  ]);

  return {
    v: 1,
    kind: 'full_backup',
    exportedAt: new Date().toISOString(),
    songbanks,
    memberships,
    rosterCache,
    songs,
    setlists,
    churches,
    churchMemberships,
    churchSingers,
    churchSongs,
    singerSongKeys,
  };
}

export async function createSongbankBundleFile(
  songbankId: string,
  database: SyncChordDB = db,
): Promise<File> {
  const payload = await exportSongbankBundlePayload(songbankId, database);
  const encoded = encodeOfflineBundle(payload);
  const filename = `${slugifyFilename(payload.songbank.name, 'songbank')}.syncchord`;
  return new File([encoded], filename, { type: 'application/octet-stream' });
}

export async function createOrganizationBundleFile(
  churchId: string,
  database: SyncChordDB = db,
): Promise<File> {
  const payload = await exportOrganizationBundlePayload(churchId, database);
  const encoded = encodeOfflineBundle(payload);
  const filename = `${slugifyFilename(payload.church.name, 'organization')}-org.syncchord`;
  return new File([encoded], filename, { type: 'application/octet-stream' });
}

export async function createFullBackupFile(database: SyncChordDB = db): Promise<File> {
  const payload = await exportFullBackupPayload(database);
  const encoded = encodeOfflineBundle(payload);
  const dateTag = new Date().toISOString().slice(0, 10);
  return new File([encoded], `syncchord-backup-${dateTag}.syncchord`, {
    type: 'application/octet-stream',
  });
}

/**
 * Triggers native mobile Share Sheet (AirDrop / Quick Share) when supported,
 * or falls back cleanly to downloading the `.syncchord` file.
 */
export async function shareOrDownloadBundleFile(
  file: File,
  title: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title,
          text: `Open in SyncChord to load ${title} offline.`,
        });
        return 'shared';
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to direct file download if share is unsupported or blocked
    }
  }

  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

async function mergeSongsNonDestructive(database: SyncChordDB, incoming: LocalSong[]): Promise<number> {
  let count = 0;
  for (const song of incoming) {
    const existing = await database.songs.get(song.id);
    if (!existing || song.updatedAt > existing.updatedAt) {
      await database.songs.put({ ...song, syncStatus: 'synced' });
      count += 1;
    }
  }
  return count;
}

async function mergeSetlistsNonDestructive(
  database: SyncChordDB,
  incoming: LocalSetlist[],
): Promise<number> {
  let count = 0;
  for (const sl of incoming) {
    const existing = await database.setlists.get(sl.id);
    if (!existing || sl.updatedAt > existing.updatedAt) {
      await database.setlists.put({ ...sl, syncStatus: 'synced' });
      count += 1;
    }
  }
  return count;
}

async function ensureViewerMembership(
  database: SyncChordDB,
  songbankId: string,
  stageName: string,
  deviceId: string,
): Promise<void> {
  const existing = await database.memberships.get(songbankId);
  if (existing) return;
  const perms = permissionsForRole('viewer');
  await database.memberships.put({
    songbankId,
    memberId: createId(),
    deviceId,
    stageName: stageName.trim() || 'Musician',
    role: 'viewer',
    canAddSongs: perms.canAddSongs,
    canEditSongs: perms.canEditSongs,
    canTransposeLive: perms.canTransposeLive,
    lastSeen: new Date().toISOString(),
  });
}

export async function importOfflineBundleBytes(
  rawInput: string | Uint8Array,
  stageName: string,
  database: SyncChordDB = db,
  deviceId: string = getOrCreateDeviceId(),
): Promise<ImportBundleSummary> {
  const bundle = decodeOfflineBundle(rawInput);

  if (bundle.kind === 'songbank') {
    const safeBank = redactSongbankForRole(bundle.songbank, 'viewer');
    let songsImported = 0;
    let setlistsImported = 0;

    await database.transaction(
      'rw',
      [database.songbanks, database.memberships, database.songs, database.setlists],
      async () => {
        const existingBank = await database.songbanks.get(safeBank.id);
        if (!existingBank) {
          await database.songbanks.put({ ...safeBank, syncStatus: 'synced' });
        }
        await ensureViewerMembership(database, safeBank.id, stageName, deviceId);
        songsImported = await mergeSongsNonDestructive(database, bundle.songs);
        setlistsImported = await mergeSetlistsNonDestructive(database, bundle.setlists);
      },
    );

    return {
      kind: 'songbank',
      name: safeBank.name,
      songsImported,
      setlistsImported,
      singersImported: 0,
      targetRoute: `/bank/${safeBank.id}`,
    };
  }

  if (bundle.kind === 'organization') {
    const safeChurch = redactChurchForRole(bundle.church, 'member');
    let songsImported = 0;
    let setlistsImported = 0;
    let singersImported = 0;

    await database.transaction(
      'rw',
      [
        database.churches,
        database.churchMemberships,
        database.churchSingers,
        database.churchSongs,
        database.singerSongKeys,
        database.songbanks,
        database.memberships,
        database.songs,
        database.setlists,
      ],
      async () => {
        const existingChurch = await database.churches.get(safeChurch.id);
        if (!existingChurch) {
          await database.churches.put({ ...safeChurch, syncStatus: 'synced' });
        }

        const existingChurchMem = await database.churchMemberships.get(safeChurch.id);
        if (!existingChurchMem) {
          await database.churchMemberships.put({
            churchId: safeChurch.id,
            memberId: createId(),
            deviceId,
            stageName: stageName.trim() || 'Musician',
            role: 'member',
            lastSeen: new Date().toISOString(),
          });
        }

        for (const singer of bundle.singers) {
          const existingSinger = await database.churchSingers.get(singer.id);
          if (!existingSinger) {
            await database.churchSingers.put({ ...singer, syncStatus: 'synced' });
            singersImported += 1;
          }
        }

        for (const song of bundle.churchSongs) {
          const existingSong = await database.churchSongs.get(song.id);
          if (!existingSong || song.updatedAt > existingSong.updatedAt) {
            await database.churchSongs.put({ ...song, syncStatus: 'synced' });
            songsImported += 1;
          }
        }

        for (const sk of bundle.singerSongKeys) {
          const existingKey = await database.singerSongKeys.get(sk.id);
          if (!existingKey || sk.updatedAt > existingKey.updatedAt) {
            await database.singerSongKeys.put({ ...sk, syncStatus: 'synced' });
          }
        }

        for (const bank of bundle.linkedSongbanks) {
          const existingBank = await database.songbanks.get(bank.id);
          if (!existingBank) {
            await database.songbanks.put({
              ...redactSongbankForRole(bank, 'viewer'),
              syncStatus: 'synced',
            });
          }
          await ensureViewerMembership(database, bank.id, stageName, deviceId);
        }

        songsImported += await mergeSongsNonDestructive(database, bundle.linkedSongs);
        setlistsImported += await mergeSetlistsNonDestructive(database, bundle.linkedSetlists);
      },
    );

    return {
      kind: 'organization',
      name: safeChurch.name,
      songsImported,
      setlistsImported,
      singersImported,
      targetRoute: `/org/${safeChurch.id}`,
    };
  }

  // full_backup
  let songsImported = 0;
  let setlistsImported = 0;
  let singersImported = 0;

  await database.transaction(
    'rw',
    [
      database.songbanks,
      database.memberships,
      database.rosterCache,
      database.songs,
      database.setlists,
      database.churches,
      database.churchMemberships,
      database.churchSingers,
      database.churchSongs,
      database.singerSongKeys,
    ],
    async () => {
      if (bundle.songbanks.length > 0) await database.songbanks.bulkPut(bundle.songbanks);
      if (bundle.memberships.length > 0) await database.memberships.bulkPut(bundle.memberships);
      if (bundle.rosterCache.length > 0) await database.rosterCache.bulkPut(bundle.rosterCache);
      songsImported += await mergeSongsNonDestructive(database, bundle.songs);
      setlistsImported += await mergeSetlistsNonDestructive(database, bundle.setlists);

      if (bundle.churches.length > 0) await database.churches.bulkPut(bundle.churches);
      if (bundle.churchMemberships.length > 0) {
        await database.churchMemberships.bulkPut(bundle.churchMemberships);
      }
      if (bundle.churchSingers.length > 0) {
        await database.churchSingers.bulkPut(bundle.churchSingers);
        singersImported = bundle.churchSingers.length;
      }
      for (const cs of bundle.churchSongs) {
        const existing = await database.churchSongs.get(cs.id);
        if (!existing || cs.updatedAt > existing.updatedAt) {
          await database.churchSongs.put(cs);
          songsImported += 1;
        }
      }
      for (const sk of bundle.singerSongKeys) {
        const existing = await database.singerSongKeys.get(sk.id);
        if (!existing || sk.updatedAt > existing.updatedAt) {
          await database.singerSongKeys.put(sk);
        }
      }
    },
  );

  return {
    kind: 'full_backup',
    name: 'Full Device Backup',
    songsImported,
    setlistsImported,
    singersImported,
    targetRoute: '/app',
  };
}

export async function importOfflineBundleFromFile(
  file: File,
  stageName: string,
  database: SyncChordDB = db,
): Promise<ImportBundleSummary> {
  const rawText =
    typeof file.text === 'function'
      ? await file.text()
      : new TextDecoder().decode(await file.arrayBuffer());
  return importOfflineBundleBytes(rawText, stageName, database);
}
