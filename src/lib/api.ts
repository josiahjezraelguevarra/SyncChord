import {
  db,
  type LocalMembership,
  type LocalRosterMember,
  type LocalSetlist,
  type LocalSong,
  type LocalSongbank,
  type MemberRole,
  type SetlistItem,
  type SyncChordDB,
} from '../db/dexie';
import { enqueueMutation } from '../db/syncQueue';
import { getOrCreateDeviceId } from './deviceIdentity';
import {
  computeUpgradedRole,
  generateSongbankCodes,
  isValidRoomCodeFormat,
  normalizeRoomCode,
  permissionsForRole,
  redactSongbankForRole,
  type SongbankCodeBundle,
} from './roomCodes';
import { getRpcClient, type RpcClient } from './backend';

interface ServerSongbankRow {
  id: string;
  name: string;
  md_master_code?: string | null;
  collab_code?: string | null;
  view_code: string;
  realtime_topic: string;
  is_public_repo?: boolean;
  created_at: string;
}

interface ServerDeviceRow {
  songbank_id: string;
  member_id: string;
  stage_name: string;
  role: MemberRole;
  can_add_songs: boolean;
  can_edit_songs: boolean;
  can_transpose_live: boolean;
  last_seen: string;
}

interface ServerSongRow {
  id: string;
  songbank_id: string;
  added_by_name: string;
  title: string;
  artist: string;
  version_label?: string | null;
  original_key: string;
  tempo_bpm: number;
  chordpro_content: string;
  updated_at: string;
}

interface ServerSetlistItemRow {
  position: number;
  song_id: string;
  override_key?: string | null;
  notes?: string | null;
}

interface ServerSetlistRow {
  id: string;
  songbank_id: string;
  name: string;
  gig_date?: string | null;
  updated_at: string;
  items?: ServerSetlistItemRow[];
}

interface SnapshotPayload {
  songbank: ServerSongbankRow;
  myDevice: ServerDeviceRow;
  roster: ServerDeviceRow[];
  songs: ServerSongRow[];
  setlists: ServerSetlistRow[];
}

function generateUuid(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mapServerSongbank(
  row: ServerSongbankRow,
  syncStatus: LocalSongbank['syncStatus'],
): LocalSongbank {
  return {
    id: row.id,
    name: row.name,
    mdMasterCode: row.md_master_code ?? undefined,
    collabCode: row.collab_code ?? undefined,
    viewCode: row.view_code,
    realtimeTopic: row.realtime_topic,
    isPublicRepo: Boolean(row.is_public_repo),
    createdAt: row.created_at,
    syncStatus,
  };
}

function mapServerMembership(row: ServerDeviceRow, deviceId: string): LocalMembership {
  return {
    songbankId: row.songbank_id,
    memberId: row.member_id,
    deviceId,
    stageName: row.stage_name,
    role: row.role,
    canAddSongs: row.can_add_songs,
    canEditSongs: row.can_edit_songs,
    canTransposeLive: row.can_transpose_live,
    lastSeen: row.last_seen,
  };
}

function mapServerRosterMember(row: ServerDeviceRow): LocalRosterMember {
  return {
    id: `${row.songbank_id}:${row.member_id}`,
    songbankId: row.songbank_id,
    memberId: row.member_id,
    stageName: row.stage_name,
    role: row.role,
    canAddSongs: row.can_add_songs,
    canEditSongs: row.can_edit_songs,
    canTransposeLive: row.can_transpose_live,
    lastSeen: row.last_seen,
  };
}

function mapServerSong(row: ServerSongRow): LocalSong {
  return {
    id: row.id,
    songbankId: row.songbank_id,
    addedByName: row.added_by_name,
    title: row.title,
    artist: row.artist ?? '',
    versionLabel: (row.version_label ?? '').trim(),
    originalKey: row.original_key || 'C',
    tempoBpm: row.tempo_bpm || 120,
    chordproContent: row.chordpro_content ?? '',
    updatedAt: row.updated_at,
    syncStatus: 'synced',
  };
}

function mapServerSetlist(row: ServerSetlistRow): LocalSetlist {
  const items: SetlistItem[] = (row.items ?? []).map((item) => ({
    position: item.position,
    songId: item.song_id,
    overrideKey: item.override_key ?? undefined,
    notes: item.notes ?? undefined,
  }));

  return {
    id: row.id,
    songbankId: row.songbank_id,
    name: row.name,
    gigDate: row.gig_date ?? undefined,
    items,
    updatedAt: row.updated_at,
    syncStatus: 'synced',
  };
}

function isBrowserOnline(override?: boolean): boolean {
  if (typeof override === 'boolean') {
    return override;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

export interface CreateSongbankOptions {
  name: string;
  stageName: string;
  codes?: SongbankCodeBundle;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}

export interface CreateSongbankResult {
  songbank: LocalSongbank;
  membership: LocalMembership;
  synced: boolean;
}

/**
 * Creates a Songbank locally first in Dexie (always works offline) and syncs to Supabase
 * immediately if online & configured, or queues CREATE_SONGBANK for later flush.
 */
export async function createSongbankLocalFirst(
  options: CreateSongbankOptions,
): Promise<CreateSongbankResult> {
  const cleanName = options.name.trim();
  const cleanStageName = options.stageName.trim();
  if (!cleanName) {
    throw new Error('Songbank name is required.');
  }
  if (!cleanStageName) {
    throw new Error('Please enter your Stage Name first.');
  }

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const codes = options.codes ?? generateSongbankCodes();
  const now = new Date().toISOString();

  const bankId = generateUuid();
  const realtimeTopic = generateUuid();
  const localMemberId = generateUuid();

  let localBank: LocalSongbank = {
    id: bankId,
    name: cleanName,
    mdMasterCode: codes.mdMasterCode,
    collabCode: codes.collabCode,
    viewCode: codes.viewCode,
    realtimeTopic,
    isPublicRepo: false,
    createdAt: now,
    syncStatus: 'pending_create',
  };

  let localMembership: LocalMembership = {
    songbankId: bankId,
    memberId: localMemberId,
    deviceId,
    stageName: cleanStageName,
    role: 'md',
    canAddSongs: true,
    canEditSongs: true,
    canTransposeLive: true,
    lastSeen: now,
  };

  await database.transaction(
    'rw',
    [database.songbanks, database.memberships, database.rosterCache],
    async () => {
      await database.songbanks.put(localBank);
      await database.memberships.put(localMembership);
      await database.rosterCache.put({
        id: `${bankId}:${localMemberId}`,
        songbankId: bankId,
        memberId: localMemberId,
        stageName: cleanStageName,
        role: 'md',
        canAddSongs: true,
        canEditSongs: true,
        canTransposeLive: true,
        lastSeen: now,
      });
    },
  );

  if (online && client) {
    try {
      const { data, error } = await client.rpc('create_songbank', {
        p_id: bankId,
        p_name: cleanName,
        p_md_code: codes.mdMasterCode,
        p_collab_code: codes.collabCode,
        p_view_code: codes.viewCode,
        p_device_id: deviceId,
        p_stage_name: cleanStageName,
        p_realtime_topic: realtimeTopic,
      });

      if (!error && data && typeof data === 'object') {
        const result = data as { songbank: ServerSongbankRow; device: ServerDeviceRow };
        localBank = mapServerSongbank(result.songbank, 'synced');
        localMembership = mapServerMembership(result.device, deviceId);

        await database.transaction(
          'rw',
          [database.songbanks, database.memberships, database.rosterCache],
          async () => {
            await database.songbanks.put(localBank);
            await database.memberships.put(localMembership);
            await database.rosterCache.where('songbankId').equals(bankId).delete();
            await database.rosterCache.put(mapServerRosterMember(result.device));
          },
        );

        return { songbank: localBank, membership: localMembership, synced: true };
      }
    } catch {
      // Fall through to queue CREATE_SONGBANK for offline/transient failures
    }
  }

  await enqueueMutation(database, {
    entityType: 'songbank',
    entityId: bankId,
    songbankId: bankId,
    operation: 'CREATE_SONGBANK',
    payload: {
      name: cleanName,
      mdMasterCode: codes.mdMasterCode,
      collabCode: codes.collabCode,
      viewCode: codes.viewCode,
      stageName: cleanStageName,
      realtimeTopic,
    },
  });

  return { songbank: localBank, membership: localMembership, synced: false };
}

export interface JoinSongbankOptions {
  code: string;
  stageName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}

export interface JoinSongbankResult {
  songbank: LocalSongbank;
  membership: LocalMembership;
  source: 'cloud' | 'local-cache';
}

async function applySnapshotToDexie(
  database: SyncChordDB,
  snapshot: SnapshotPayload,
  deviceId: string,
): Promise<{ songbank: LocalSongbank; membership: LocalMembership }> {
  const bank = mapServerSongbank(snapshot.songbank, 'synced');
  const membership = mapServerMembership(snapshot.myDevice, deviceId);
  const roster = snapshot.roster.map(mapServerRosterMember);
  const serverSongs = snapshot.songs.map(mapServerSong);
  const serverSetlists = snapshot.setlists.map(mapServerSetlist);

  await database.transaction(
    'rw',
    [database.songbanks, database.memberships, database.rosterCache, database.songs, database.setlists],
    async () => {
      await database.songbanks.put(bank);
      await database.memberships.put(membership);

      await database.rosterCache.where('songbankId').equals(bank.id).delete();
      if (roster.length > 0) {
        await database.rosterCache.bulkPut(roster);
      }

      const existingSongs = await database.songs.where('songbankId').equals(bank.id).toArray();
      const pendingSongIds = new Set(
        existingSongs.filter((s) => s.syncStatus === 'pending').map((s) => s.id),
      );
      const songsToWrite = serverSongs.filter((s) => !pendingSongIds.has(s.id));
      if (songsToWrite.length > 0) {
        await database.songs.bulkPut(songsToWrite);
      }

      const existingSetlists = await database.setlists.where('songbankId').equals(bank.id).toArray();
      const pendingSetlistIds = new Set(
        existingSetlists.filter((s) => s.syncStatus === 'pending').map((s) => s.id),
      );
      const setlistsToWrite = serverSetlists.filter((s) => !pendingSetlistIds.has(s.id));
      if (setlistsToWrite.length > 0) {
        await database.setlists.bulkPut(setlistsToWrite);
      }
    },
  );

  return { songbank: bank, membership };
}

/**
 * Joins a Songbank using a room code (MD-XXXX, EDIT-XXXX, or JAM-XXXX).
 * Online: calls join_songbank + get_songbank_snapshot and caches everything into Dexie.
 * Offline/local-only: matches locally cached Songbanks and applies monotonic role upgrades.
 */
export async function joinSongbankByCode(
  options: JoinSongbankOptions,
): Promise<JoinSongbankResult> {
  const cleanCode = normalizeRoomCode(options.code);
  const cleanStageName = options.stageName.trim();

  if (!cleanStageName) {
    throw new Error('Please enter your Stage Name first.');
  }
  if (!isValidRoomCodeFormat(cleanCode)) {
    throw new Error('Enter a valid room code (e.g. MD-8492, EDIT-3910, or JAM-1044).');
  }

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  if (online && client) {
    const {
      data: joinData,
      error: joinError,
      isNetworkError,
    } = await client.rpc('join_songbank', {
      p_code: cleanCode,
      p_device_id: deviceId,
      p_stage_name: cleanStageName,
    });

    if (joinError) {
      if (!isNetworkError) {
        throw new Error(joinError.message || 'Unable to join Songbank.');
      }
      // Flaky venue Wi-Fi fallback: continue to local cache lookup below
    } else {
      const joined = joinData as { songbank: ServerSongbankRow; device: ServerDeviceRow };
      const { data: snapshotData, error: snapshotError } = await client.rpc(
        'get_songbank_snapshot',
        {
          p_songbank_id: joined.songbank.id,
          p_device_id: deviceId,
        },
      );

      if (!snapshotError && snapshotData && typeof snapshotData === 'object') {
        const hydrated = await applySnapshotToDexie(
          database,
          snapshotData as SnapshotPayload,
          deviceId,
        );
        return {
          songbank: hydrated.songbank,
          membership: hydrated.membership,
          source: 'cloud',
        };
      }

      const bank = mapServerSongbank(joined.songbank, 'synced');
      const membership = mapServerMembership(joined.device, deviceId);
      await database.songbanks.put(bank);
      await database.memberships.put(membership);
      return { songbank: bank, membership, source: 'cloud' };
    }
  }

  const cachedBanks = await database.songbanks.toArray();
  const matched = cachedBanks.find(
    (b) =>
      normalizeRoomCode(b.mdMasterCode ?? '') === cleanCode ||
      normalizeRoomCode(b.collabCode ?? '') === cleanCode ||
      normalizeRoomCode(b.viewCode) === cleanCode,
  );

  if (!matched) {
    throw new Error(
      online
        ? 'Cloud sync is not configured yet and this code is not in your local cache.'
        : 'Offline: this Songbank is not cached yet. Connect to the internet once or pair via Stage Hotspot QR.',
    );
  }

  const incomingRole: MemberRole =
    normalizeRoomCode(matched.mdMasterCode ?? '') === cleanCode
      ? 'md'
      : normalizeRoomCode(matched.collabCode ?? '') === cleanCode
        ? 'collaborator'
        : 'viewer';

  const existingMembership = await database.memberships.get(matched.id);
  const nextRole = existingMembership
    ? computeUpgradedRole(existingMembership.role, incomingRole)
    : incomingRole;
  const rolePerms = permissionsForRole(nextRole);
  const now = new Date().toISOString();

  const updatedMembership: LocalMembership = {
    songbankId: matched.id,
    memberId: existingMembership?.memberId ?? generateUuid(),
    deviceId,
    stageName: cleanStageName,
    role: nextRole,
    canAddSongs:
      nextRole === 'md'
        ? true
        : existingMembership && existingMembership.role === nextRole
          ? existingMembership.canAddSongs
          : rolePerms.canAddSongs,
    canEditSongs:
      nextRole === 'md'
        ? true
        : existingMembership && existingMembership.role === nextRole
          ? existingMembership.canEditSongs
          : rolePerms.canEditSongs,
    canTransposeLive:
      nextRole === 'md'
        ? true
        : existingMembership && existingMembership.role === nextRole
          ? existingMembership.canTransposeLive
          : rolePerms.canTransposeLive,
    lastSeen: now,
  };

  await database.memberships.put(updatedMembership);
  return {
    songbank: redactSongbankForRole(matched, nextRole),
    membership: updatedMembership,
    source: 'local-cache',
  };
}

/**
 * Pulls the latest membership-verified snapshot for a cached Songbank from Supabase into Dexie.
 */
export async function refreshSongbankSnapshot(
  songbankId: string,
  options: { database?: SyncChordDB; client?: RpcClient | null; deviceId?: string } = {},
): Promise<{ songbank: LocalSongbank; membership: LocalMembership } | null> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();

  if (!client || !isBrowserOnline()) {
    return null;
  }

  const { data, error } = await client.rpc('get_songbank_snapshot', {
    p_songbank_id: songbankId,
    p_device_id: deviceId,
  });

  if (error || !data || typeof data !== 'object') {
    return null;
  }

  return applySnapshotToDexie(database, data as SnapshotPayload, deviceId);
}

export interface SaveSongOptions {
  songbankId: string;
  songId?: string;
  title: string;
  artist: string;
  versionLabel?: string;
  originalKey: string;
  tempoBpm: number;
  chordproContent: string;
  addedByName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}

/**
 * Saves or updates a song immediately in Dexie and syncs to Supabase if online (else queues UPSERT_SONG).
 */
export async function saveSongLocalFirst(
  options: SaveSongOptions,
): Promise<{ song: LocalSong; synced: boolean }> {
  const cleanTitle = options.title.trim();
  if (!cleanTitle) {
    throw new Error('Song title is required.');
  }

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const songId = options.songId ?? generateUuid();
  const now = new Date().toISOString();
  const safeBpm = Math.max(20, Math.min(300, Math.round(options.tempoBpm || 120)));

  const cleanVersionLabel = (options.versionLabel ?? '').trim();
  const previousSong = options.songId ? await database.songs.get(songId) : undefined;
  const baseUpdatedAt = previousSong?.updatedAt;

  let song: LocalSong = {
    id: songId,
    songbankId: options.songbankId,
    addedByName: options.addedByName.trim() || 'Musician',
    title: cleanTitle,
    artist: options.artist.trim(),
    versionLabel: cleanVersionLabel,
    originalKey: options.originalKey.trim() || 'C',
    tempoBpm: safeBpm,
    chordproContent: options.chordproContent,
    updatedAt: now,
    syncStatus: 'pending',
  };

  await database.songs.put(song);

  if (online && client) {
    try {
      const { data, error } = await client.rpc('upsert_song', {
        p_songbank_id: options.songbankId,
        p_device_id: deviceId,
        p_song_id: songId,
        p_title: song.title,
        p_artist: song.artist,
        p_version_label: song.versionLabel ?? '',
        p_original_key: song.originalKey,
        p_tempo_bpm: song.tempoBpm,
        p_chordpro_content: song.chordproContent,
        p_expected_updated_at: baseUpdatedAt ?? null,
      });

      if (!error && data && typeof data === 'object') {
        const resObj = data as ServerSongRow & {
          conflict_forked?: boolean;
          existing_song?: ServerSongRow;
        };
        song = mapServerSong(resObj);
        if (resObj.conflict_forked && resObj.existing_song) {
          await database.songs.bulkPut([mapServerSong(resObj.existing_song), song]);
        } else {
          await database.songs.put(song);
        }
        return { song, synced: true };
      }
    } catch {
      // Queue for offline sync below
    }
  }

  await enqueueMutation(database, {
    entityType: 'song',
    entityId: songId,
    songbankId: options.songbankId,
    operation: 'UPSERT_SONG',
    payload: {
      title: song.title,
      artist: song.artist,
      versionLabel: song.versionLabel ?? '',
      originalKey: song.originalKey,
      tempoBpm: song.tempoBpm,
      chordproContent: song.chordproContent,
      baseUpdatedAt,
    },
  });

  return { song, synced: false };
}

export interface DeleteSongOptions {
  songbankId: string;
  songId: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}

/**
 * Deletes a song from Dexie (and removes references from local setlists), then calls delete_song RPC or queues it.
 */
export async function deleteSongLocalFirst(
  options: DeleteSongOptions,
): Promise<{ synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  await database.transaction('rw', [database.songs, database.setlists], async () => {
    await database.songs.delete(options.songId);
    const setlists = await database.setlists.where('songbankId').equals(options.songbankId).toArray();
    for (const sl of setlists) {
      const filtered = sl.items
        .filter((it) => it.songId !== options.songId)
        .map((it, idx) => ({ ...it, position: idx }));
      if (filtered.length !== sl.items.length) {
        await database.setlists.update(sl.id, {
          items: filtered,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  });

  if (online && client) {
    try {
      const { error } = await client.rpc('delete_song', {
        p_songbank_id: options.songbankId,
        p_device_id: deviceId,
        p_song_id: options.songId,
      });
      if (!error) {
        return { synced: true };
      }
    } catch {
      // Fall through to queue
    }
  }

  await enqueueMutation(database, {
    entityType: 'song',
    entityId: options.songId,
    songbankId: options.songbankId,
    operation: 'DELETE_SONG',
    payload: {},
  });

  return { synced: false };
}

export interface SaveSetlistOptions {
  songbankId: string;
  setlistId?: string;
  name: string;
  gigDate?: string;
  items: SetlistItem[];
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}

/**
 * Saves or updates an ordered gig Setlist in Dexie and syncs to Supabase if online (else queues UPSERT_SETLIST).
 */
export async function saveSetlistLocalFirst(
  options: SaveSetlistOptions,
): Promise<{ setlist: LocalSetlist; synced: boolean }> {
  const cleanName = options.name.trim();
  if (!cleanName) {
    throw new Error('Setlist name is required.');
  }

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const setlistId = options.setlistId ?? generateUuid();
  const now = new Date().toISOString();

  const normalizedItems: SetlistItem[] = options.items.map((item, idx) => ({
    position: idx,
    songId: item.songId,
    overrideKey: item.overrideKey?.trim() || undefined,
    notes: item.notes?.trim() || undefined,
  }));

  let setlist: LocalSetlist = {
    id: setlistId,
    songbankId: options.songbankId,
    name: cleanName,
    gigDate: options.gigDate?.trim() || undefined,
    items: normalizedItems,
    updatedAt: now,
    syncStatus: 'pending',
  };

  await database.setlists.put(setlist);

  const rpcItems = normalizedItems.map((it) => ({
    position: it.position,
    song_id: it.songId,
    override_key: it.overrideKey ?? null,
    notes: it.notes ?? null,
  }));

  if (online && client) {
    try {
      const { data, error } = await client.rpc('upsert_setlist', {
        p_songbank_id: options.songbankId,
        p_device_id: deviceId,
        p_setlist_id: setlistId,
        p_name: setlist.name,
        p_gig_date: setlist.gigDate ?? null,
        p_items: rpcItems,
      });
      if (!error && data && typeof data === 'object') {
        setlist = mapServerSetlist(data as ServerSetlistRow);
        await database.setlists.put(setlist);
        return { setlist, synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'setlist',
    entityId: setlistId,
    songbankId: options.songbankId,
    operation: 'UPSERT_SETLIST',
    payload: {
      name: setlist.name,
      gigDate: setlist.gigDate ?? null,
      items: rpcItems,
    },
  });

  return { setlist, synced: false };
}

/**
 * Deletes a Setlist from Dexie and syncs/queues deletion.
 */
export async function deleteSetlistLocalFirst(options: {
  songbankId: string;
  setlistId: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  await database.setlists.delete(options.setlistId);

  if (online && client) {
    try {
      const { error } = await client.rpc('delete_setlist', {
        p_songbank_id: options.songbankId,
        p_device_id: deviceId,
        p_setlist_id: options.setlistId,
      });
      if (!error) {
        return { synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'setlist',
    entityId: options.setlistId,
    songbankId: options.songbankId,
    operation: 'DELETE_SETLIST',
    payload: {},
  });

  return { synced: false };
}

/**
 * Updates granular permissions for a target member (MD only) in Dexie rosterCache + Supabase RPC.
 */
export async function updateMemberPermissions(options: {
  songbankId: string;
  targetMemberId: string;
  canAddSongs: boolean;
  canEditSongs: boolean;
  canTransposeLive: boolean;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<LocalRosterMember | null> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  const key = `${options.songbankId}:${options.targetMemberId}`;
  await database.rosterCache.update(key, {
    canAddSongs: options.canAddSongs,
    canEditSongs: options.canEditSongs,
    canTransposeLive: options.canTransposeLive,
  });

  if (online && client) {
    const { data, error } = await client.rpc('update_device_permissions', {
      p_songbank_id: options.songbankId,
      p_md_device_id: deviceId,
      p_target_member_id: options.targetMemberId,
      p_can_add: options.canAddSongs,
      p_can_edit: options.canEditSongs,
      p_can_transpose: options.canTransposeLive,
    });
    if (!error && data && typeof data === 'object') {
      const updated = mapServerRosterMember(data as ServerDeviceRow);
      await database.rosterCache.put(updated);
      return updated;
    }
  }

  return (await database.rosterCache.get(key)) ?? null;
}

/**
 * Removes a member device from the Songbank roster (MD only).
 */
export async function removeRosterMember(options: {
  songbankId: string;
  targetMemberId: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<void> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  await database.rosterCache.delete(`${options.songbankId}:${options.targetMemberId}`);

  if (online && client) {
    await client.rpc('remove_device', {
      p_songbank_id: options.songbankId,
      p_md_device_id: deviceId,
      p_target_member_id: options.targetMemberId,
    });
  }
}
