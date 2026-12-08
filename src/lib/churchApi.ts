import {
  db,
  type ChurchRole,
  type LocalChurch,
  type LocalChurchMembership,
  type LocalChurchSinger,
  type LocalChurchSong,
  type LocalMembership,
  type LocalSingerSongKey,
  type LocalSong,
  type LocalSongbank,
  type SyncChordDB,
} from '../db/dexie';
import { enqueueMutation } from '../db/syncQueue';
import { refreshSongbankSnapshot, saveSongLocalFirst } from './api';
import { transposeChordProText } from './chordEngine';
import { getOrCreateDeviceId } from './deviceIdentity';
import {
  computeUpgradedChurchRole,
  computeUpgradedRole,
  generateChurchCodes,
  generateSongbankCodes,
  isValidChurchCodeFormat,
  mapChurchRoleToSongbankRole,
  normalizeRoomCode,
  permissionsForRole,
  redactChurchForRole,
  redactSongbankForRole,
  type ChurchCodeBundle,
  type SongbankCodeBundle,
} from './roomCodes';
import { getRpcClient, type RpcClient } from './backend';

interface ServerChurchRow {
  id: string;
  name: string;
  location?: string | null;
  admin_code?: string | null;
  leader_code?: string | null;
  member_code: string;
  created_at: string;
}

interface ServerChurchDeviceRow {
  church_id: string;
  member_id: string;
  stage_name: string;
  role: ChurchRole;
  last_seen: string;
}

interface ServerChurchSingerRow {
  id: string;
  church_id: string;
  name: string;
  vocal_tag?: string | null;
  created_at: string;
}

interface ServerChurchSongRow {
  id: string;
  church_id: string;
  title: string;
  artist?: string | null;
  version_label?: string | null;
  default_key: string;
  tempo_bpm: number;
  chordpro_content: string;
  added_by_name: string;
  updated_at: string;
}

interface ServerSingerKeyRow {
  id: string;
  church_id: string;
  church_song_id: string;
  singer_id: string;
  preferred_key: string;
  capo_fret: number;
  notes?: string | null;
  last_sung_at?: string | null;
  times_sung: number;
  updated_at: string;
}

interface ServerChurchSongbankRow {
  id: string;
  church_id?: string | null;
  name: string;
  md_master_code?: string | null;
  collab_code?: string | null;
  view_code: string;
  realtime_topic: string;
  is_public_repo?: boolean;
  created_at: string;
}

interface ServerSongbankDeviceRow {
  songbank_id: string;
  member_id: string;
  stage_name: string;
  role: 'md' | 'collaborator' | 'viewer';
  can_add_songs: boolean;
  can_edit_songs: boolean;
  can_transpose_live: boolean;
  last_seen: string;
}

interface ChurchSnapshotPayload {
  church: ServerChurchRow;
  myDevice: ServerChurchDeviceRow;
  singers: ServerChurchSingerRow[];
  songs: ServerChurchSongRow[];
  singerKeys: ServerSingerKeyRow[];
  songbanks: ServerChurchSongbankRow[];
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

function isBrowserOnline(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

function todayDateIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function mapServerChurch(
  row: ServerChurchRow,
  syncStatus: LocalChurch['syncStatus'],
): LocalChurch {
  return {
    id: row.id,
    name: row.name,
    location: row.location ?? '',
    adminCode: row.admin_code ?? undefined,
    leaderCode: row.leader_code ?? undefined,
    memberCode: row.member_code,
    createdAt: row.created_at,
    syncStatus,
  };
}

function mapServerChurchMembership(
  row: ServerChurchDeviceRow,
  deviceId: string,
): LocalChurchMembership {
  return {
    churchId: row.church_id,
    memberId: row.member_id,
    deviceId,
    stageName: row.stage_name,
    role: row.role,
    lastSeen: row.last_seen,
  };
}

function mapServerSinger(row: ServerChurchSingerRow): LocalChurchSinger {
  return {
    id: row.id,
    churchId: row.church_id,
    name: row.name,
    vocalTag: row.vocal_tag ?? '',
    createdAt: row.created_at,
    syncStatus: 'synced',
  };
}

function mapServerChurchSong(row: ServerChurchSongRow): LocalChurchSong {
  return {
    id: row.id,
    churchId: row.church_id,
    title: row.title,
    artist: row.artist ?? '',
    versionLabel: (row.version_label ?? '').trim(),
    defaultKey: row.default_key || 'C',
    tempoBpm: row.tempo_bpm || 120,
    chordproContent: row.chordpro_content ?? '',
    addedByName: row.added_by_name,
    updatedAt: row.updated_at,
    syncStatus: 'synced',
  };
}

function mapServerSingerKey(row: ServerSingerKeyRow): LocalSingerSongKey {
  return {
    id: row.id,
    churchId: row.church_id,
    churchSongId: row.church_song_id,
    singerId: row.singer_id,
    preferredKey: row.preferred_key,
    capoFret: row.capo_fret ?? 0,
    notes: row.notes ?? '',
    lastSungAt: row.last_sung_at ?? undefined,
    timesSung: row.times_sung ?? 0,
    updatedAt: row.updated_at,
    syncStatus: 'synced',
  };
}

async function applyChurchSnapshotToDexie(
  database: SyncChordDB,
  snapshot: ChurchSnapshotPayload,
  deviceId: string,
): Promise<{ church: LocalChurch; membership: LocalChurchMembership }> {
  const church = mapServerChurch(snapshot.church, 'synced');
  const membership = mapServerChurchMembership(snapshot.myDevice, deviceId);
  const serverSingers = snapshot.singers.map(mapServerSinger);
  const serverSongs = snapshot.songs.map(mapServerChurchSong);
  const serverKeys = snapshot.singerKeys.map(mapServerSingerKey);

  await database.transaction(
    'rw',
    [
      database.churches,
      database.churchMemberships,
      database.churchSingers,
      database.churchSongs,
      database.singerSongKeys,
      database.songbanks,
    ],
    async () => {
      await database.churches.put(church);
      await database.churchMemberships.put(membership);

      const pendingSingers = new Set(
        (await database.churchSingers.where('churchId').equals(church.id).toArray())
          .filter((s) => s.syncStatus === 'pending')
          .map((s) => s.id),
      );
      const singersToWrite = serverSingers.filter((s) => !pendingSingers.has(s.id));
      if (singersToWrite.length > 0) await database.churchSingers.bulkPut(singersToWrite);

      const pendingSongs = new Set(
        (await database.churchSongs.where('churchId').equals(church.id).toArray())
          .filter((s) => s.syncStatus === 'pending')
          .map((s) => s.id),
      );
      const songsToWrite = serverSongs.filter((s) => !pendingSongs.has(s.id));
      if (songsToWrite.length > 0) await database.churchSongs.bulkPut(songsToWrite);

      const pendingKeys = new Set(
        (await database.singerSongKeys.where('churchId').equals(church.id).toArray())
          .filter((k) => k.syncStatus === 'pending')
          .map((k) => k.id),
      );
      const keysToWrite = serverKeys.filter((k) => !pendingKeys.has(k.id));
      if (keysToWrite.length > 0) await database.singerSongKeys.bulkPut(keysToWrite);

      for (const sb of snapshot.songbanks) {
        const existingBank = await database.songbanks.get(sb.id);
        if (!existingBank || existingBank.syncStatus === 'synced') {
          await database.songbanks.put({
            id: sb.id,
            churchId: sb.church_id ?? church.id,
            name: sb.name,
            mdMasterCode: sb.md_master_code ?? undefined,
            collabCode: sb.collab_code ?? undefined,
            viewCode: sb.view_code,
            realtimeTopic: sb.realtime_topic,
            isPublicRepo: Boolean(sb.is_public_repo),
            createdAt: sb.created_at,
            syncStatus: 'synced',
          });
        }
      }
    },
  );

  return { church, membership };
}

export async function createChurchLocalFirst(options: {
  name: string;
  location?: string;
  stageName: string;
  codes?: ChurchCodeBundle;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ church: LocalChurch; membership: LocalChurchMembership; synced: boolean }> {
  const cleanName = options.name.trim();
  const cleanStageName = options.stageName.trim();
  if (!cleanName) throw new Error('Organization name is required.');
  if (!cleanStageName) throw new Error('Please enter your Stage Name first.');

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const codes = options.codes ?? generateChurchCodes();
  const now = new Date().toISOString();
  const churchId = generateUuid();
  const localMemberId = generateUuid();

  let church: LocalChurch = {
    id: churchId,
    name: cleanName,
    location: options.location?.trim() ?? '',
    adminCode: codes.adminCode,
    leaderCode: codes.leaderCode,
    memberCode: codes.memberCode,
    createdAt: now,
    syncStatus: 'pending_create',
  };

  let membership: LocalChurchMembership = {
    churchId,
    memberId: localMemberId,
    deviceId,
    stageName: cleanStageName,
    role: 'admin',
    lastSeen: now,
  };

  await database.transaction('rw', [database.churches, database.churchMemberships], async () => {
    await database.churches.put(church);
    await database.churchMemberships.put(membership);
  });

  if (online && client) {
    try {
      const { data, error } = await client.rpc('create_church', {
        p_id: churchId,
        p_name: church.name,
        p_location: church.location,
        p_admin_code: codes.adminCode,
        p_leader_code: codes.leaderCode,
        p_member_code: codes.memberCode,
        p_device_id: deviceId,
        p_stage_name: cleanStageName,
      });

      if (!error && data && typeof data === 'object') {
        const res = data as { church: ServerChurchRow; device: ServerChurchDeviceRow };
        church = mapServerChurch(res.church, 'synced');
        membership = mapServerChurchMembership(res.device, deviceId);
        await database.churches.put(church);
        await database.churchMemberships.put(membership);
        return { church, membership, synced: true };
      }
    } catch {
      // Fall through to queue
    }
  }

  await enqueueMutation(database, {
    entityType: 'church',
    entityId: churchId,
    songbankId: churchId,
    operation: 'CREATE_CHURCH',
    payload: {
      name: church.name,
      location: church.location,
      adminCode: codes.adminCode,
      leaderCode: codes.leaderCode,
      memberCode: codes.memberCode,
      stageName: cleanStageName,
    },
  });

  return { church, membership, synced: false };
}

export async function joinChurchByCode(options: {
  code: string;
  stageName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{
  church: LocalChurch;
  membership: LocalChurchMembership;
  source: 'cloud' | 'local-cache';
}> {
  const cleanCode = normalizeRoomCode(options.code);
  const cleanStageName = options.stageName.trim();
  if (!cleanStageName) throw new Error('Please enter your Stage Name first.');
  if (!isValidChurchCodeFormat(cleanCode)) {
    throw new Error('Enter a valid Organization code (e.g. ORG-4821, LEAD-3109, or TEAM-7742).');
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
    } = await client.rpc('join_church', {
      p_code: cleanCode,
      p_device_id: deviceId,
      p_stage_name: cleanStageName,
    });
    if (joinError) {
      if (!isNetworkError) {
        throw new Error(joinError.message || 'Unable to join Organization.');
      }
      // Flaky venue Wi-Fi fallback: continue to local cache lookup below
    } else {
      const joined = joinData as { church: ServerChurchRow; device: ServerChurchDeviceRow };
      const { data: snapData, error: snapError } = await client.rpc('get_church_snapshot', {
        p_church_id: joined.church.id,
        p_device_id: deviceId,
      });

      if (!snapError && snapData && typeof snapData === 'object') {
        const hydrated = await applyChurchSnapshotToDexie(
          database,
          snapData as ChurchSnapshotPayload,
          deviceId,
        );
        return { ...hydrated, source: 'cloud' };
      }

      const church = mapServerChurch(joined.church, 'synced');
      const membership = mapServerChurchMembership(joined.device, deviceId);
      await database.churches.put(church);
      await database.churchMemberships.put(membership);
      return { church, membership, source: 'cloud' };
    }
  }

  const cachedChurches = await database.churches.toArray();
  const matched = cachedChurches.find(
    (c) =>
      normalizeRoomCode(c.adminCode ?? '') === cleanCode ||
      normalizeRoomCode(c.leaderCode ?? '') === cleanCode ||
      normalizeRoomCode(c.memberCode) === cleanCode,
  );

  if (!matched) {
    throw new Error(
      online
        ? 'Cloud sync is not configured yet and this Organization code is not in your local cache.'
        : 'Offline: this Organization is not cached yet. Connect to the internet once to download it.',
    );
  }

  const incomingRole: ChurchRole =
    normalizeRoomCode(matched.adminCode ?? '') === cleanCode
      ? 'admin'
      : normalizeRoomCode(matched.leaderCode ?? '') === cleanCode
        ? 'leader'
        : 'member';

  const existingMem = await database.churchMemberships.get(matched.id);
  const nextRole = existingMem
    ? computeUpgradedChurchRole(existingMem.role, incomingRole)
    : incomingRole;
  const membership: LocalChurchMembership = {
    churchId: matched.id,
    memberId: existingMem?.memberId ?? generateUuid(),
    deviceId,
    stageName: cleanStageName,
    role: nextRole,
    lastSeen: new Date().toISOString(),
  };

  await database.churchMemberships.put(membership);
  return {
    church: redactChurchForRole(matched, nextRole),
    membership,
    source: 'local-cache',
  };
}

export async function refreshChurchSnapshot(
  churchId: string,
  options: { database?: SyncChordDB; client?: RpcClient | null; deviceId?: string } = {},
): Promise<{ church: LocalChurch; membership: LocalChurchMembership } | null> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();

  if (!client || !isBrowserOnline()) return null;

  const { data, error } = await client.rpc('get_church_snapshot', {
    p_church_id: churchId,
    p_device_id: deviceId,
  });

  if (error || !data || typeof data !== 'object') return null;
  return applyChurchSnapshotToDexie(database, data as ChurchSnapshotPayload, deviceId);
}

export async function createChurchSongbankLocalFirst(options: {
  churchId: string;
  name: string;
  stageName: string;
  codes?: SongbankCodeBundle;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ songbank: LocalSongbank; membership: LocalMembership; synced: boolean }> {
  const cleanName = options.name.trim();
  const cleanStageName = options.stageName.trim() || 'Leader';
  if (!cleanName) throw new Error('Songbank name is required.');

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const codes = options.codes ?? generateSongbankCodes();
  const now = new Date().toISOString();

  const bankId = generateUuid();
  const realtimeTopic = generateUuid();
  const localMemberId = generateUuid();

  let bank: LocalSongbank = {
    id: bankId,
    churchId: options.churchId,
    name: cleanName,
    mdMasterCode: codes.mdMasterCode,
    collabCode: codes.collabCode,
    viewCode: codes.viewCode,
    realtimeTopic,
    isPublicRepo: false,
    createdAt: now,
    syncStatus: 'pending_create',
  };

  let membership: LocalMembership = {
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
      await database.songbanks.put(bank);
      await database.memberships.put(membership);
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
      const { data, error } = await client.rpc('create_church_songbank', {
        p_church_id: options.churchId,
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
        const res = data as {
          songbank: ServerChurchSongbankRow;
          device: ServerSongbankDeviceRow;
        };
        bank = {
          id: res.songbank.id,
          churchId: res.songbank.church_id ?? options.churchId,
          name: res.songbank.name,
          mdMasterCode: res.songbank.md_master_code ?? undefined,
          collabCode: res.songbank.collab_code ?? undefined,
          viewCode: res.songbank.view_code,
          realtimeTopic: res.songbank.realtime_topic,
          isPublicRepo: Boolean(res.songbank.is_public_repo),
          createdAt: res.songbank.created_at,
          syncStatus: 'synced',
        };
        membership = {
          songbankId: res.device.songbank_id,
          memberId: res.device.member_id,
          deviceId,
          stageName: res.device.stage_name,
          role: res.device.role,
          canAddSongs: res.device.can_add_songs,
          canEditSongs: res.device.can_edit_songs,
          canTransposeLive: res.device.can_transpose_live,
          lastSeen: res.device.last_seen,
        };
        await database.songbanks.put(bank);
        await database.memberships.put(membership);
        return { songbank: bank, membership, synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'songbank',
    entityId: bankId,
    songbankId: options.churchId,
    operation: 'CREATE_CHURCH_SONGBANK',
    payload: {
      name: cleanName,
      mdMasterCode: codes.mdMasterCode,
      collabCode: codes.collabCode,
      viewCode: codes.viewCode,
      stageName: cleanStageName,
      realtimeTopic,
    },
  });

  return { songbank: bank, membership, synced: false };
}

/**
 * Opens a Church-linked Songbank by inheriting access from the user's Church membership
 * without requiring an extra Songbank room code.
 */
export async function openChurchSongbankLocalFirst(options: {
  churchId: string;
  songbankId: string;
  stageName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ songbank: LocalSongbank; membership: LocalMembership }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const cleanStageName = options.stageName.trim() || 'Musician';

  if (online && client) {
    try {
      const { data, error } = await client.rpc('open_church_songbank', {
        p_church_id: options.churchId,
        p_songbank_id: options.songbankId,
        p_device_id: deviceId,
        p_stage_name: cleanStageName,
      });

      if (!error && data && typeof data === 'object') {
        const res = data as {
          songbank: ServerChurchSongbankRow;
          device: ServerSongbankDeviceRow;
        };
        const bank: LocalSongbank = {
          id: res.songbank.id,
          churchId: res.songbank.church_id ?? options.churchId,
          name: res.songbank.name,
          mdMasterCode: res.songbank.md_master_code ?? undefined,
          collabCode: res.songbank.collab_code ?? undefined,
          viewCode: res.songbank.view_code,
          realtimeTopic: res.songbank.realtime_topic,
          isPublicRepo: Boolean(res.songbank.is_public_repo),
          createdAt: res.songbank.created_at,
          syncStatus: 'synced',
        };
        const mem: LocalMembership = {
          songbankId: res.device.songbank_id,
          memberId: res.device.member_id,
          deviceId,
          stageName: res.device.stage_name,
          role: res.device.role,
          canAddSongs: res.device.can_add_songs,
          canEditSongs: res.device.can_edit_songs,
          canTransposeLive: res.device.can_transpose_live,
          lastSeen: res.device.last_seen,
        };
        await database.songbanks.put(bank);
        await database.memberships.put(mem);
        await refreshSongbankSnapshot(options.songbankId, { database, client, deviceId });
        return { songbank: bank, membership: mem };
      }
    } catch {
      // Fallback to local inheritance below
    }
  }

  const [bank, churchMem, existingBankMem] = await Promise.all([
    database.songbanks.get(options.songbankId),
    database.churchMemberships.get(options.churchId),
    database.memberships.get(options.songbankId),
  ]);

  if (!bank) throw new Error('Songbank not found locally.');
  if (!churchMem && !existingBankMem) {
    throw new Error('You must join this Organization first to open its Songbanks.');
  }

  const mappedRole = churchMem
    ? mapChurchRoleToSongbankRole(churchMem.role)
    : existingBankMem!.role;
  const nextRole = existingBankMem
    ? computeUpgradedRole(existingBankMem.role, mappedRole)
    : mappedRole;
  const perms = permissionsForRole(nextRole);

  const membership: LocalMembership = {
    songbankId: bank.id,
    memberId: existingBankMem?.memberId ?? churchMem?.memberId ?? generateUuid(),
    deviceId,
    stageName: cleanStageName,
    role: nextRole,
    canAddSongs:
      nextRole === 'md'
        ? true
        : existingBankMem && existingBankMem.role === nextRole
          ? existingBankMem.canAddSongs
          : perms.canAddSongs,
    canEditSongs:
      nextRole === 'md'
        ? true
        : existingBankMem && existingBankMem.role === nextRole
          ? existingBankMem.canEditSongs
          : perms.canEditSongs,
    canTransposeLive:
      nextRole === 'md'
        ? true
        : existingBankMem && existingBankMem.role === nextRole
          ? existingBankMem.canTransposeLive
          : perms.canTransposeLive,
    lastSeen: new Date().toISOString(),
  };

  await database.memberships.put(membership);
  return { songbank: redactSongbankForRole(bank, nextRole), membership };
}

export async function saveChurchSingerLocalFirst(options: {
  churchId: string;
  singerId?: string;
  name: string;
  vocalTag?: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ singer: LocalChurchSinger; synced: boolean }> {
  const cleanName = options.name.trim();
  if (!cleanName) throw new Error('Singer name is required.');

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const cleanTag = options.vocalTag?.trim() ?? '';

  // Deduplicate singer by case-insensitive name within the same Church
  const existingSingers = await database.churchSingers
    .where('churchId')
    .equals(options.churchId)
    .toArray();
  const matchedByName = existingSingers.find(
    (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase(),
  );

  const singerId = options.singerId ?? matchedByName?.id ?? generateUuid();
  let singer: LocalChurchSinger = {
    id: singerId,
    churchId: options.churchId,
    name: cleanName,
    vocalTag: cleanTag || matchedByName?.vocalTag || '',
    createdAt: matchedByName?.createdAt ?? new Date().toISOString(),
    syncStatus: 'pending',
  };

  await database.churchSingers.put(singer);

  if (online && client) {
    try {
      const { data, error } = await client.rpc('upsert_church_singer', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_singer_id: singerId,
        p_name: singer.name,
        p_vocal_tag: singer.vocalTag,
      });
      if (!error && data && typeof data === 'object') {
        singer = mapServerSinger(data as ServerChurchSingerRow);
        await database.churchSingers.put(singer);
        return { singer, synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'church_singer',
    entityId: singerId,
    songbankId: options.churchId,
    operation: 'UPSERT_CHURCH_SINGER',
    payload: {
      name: singer.name,
      vocalTag: singer.vocalTag,
    },
  });

  return { singer, synced: false };
}

export async function deleteChurchSingerLocalFirst(options: {
  churchId: string;
  singerId: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  await database.transaction(
    'rw',
    [database.churchSingers, database.singerSongKeys],
    async () => {
      await database.churchSingers.delete(options.singerId);
      await database.singerSongKeys.where('singerId').equals(options.singerId).delete();
    },
  );

  if (online && client) {
    try {
      const { error } = await client.rpc('delete_church_singer', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_singer_id: options.singerId,
      });
      if (!error) return { synced: true };
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'church_singer',
    entityId: options.singerId,
    songbankId: options.churchId,
    operation: 'DELETE_CHURCH_SINGER',
    payload: {},
  });

  return { synced: false };
}

export async function saveChurchSongLocalFirst(options: {
  churchId: string;
  songId?: string;
  title: string;
  artist: string;
  versionLabel?: string;
  defaultKey: string;
  tempoBpm: number;
  chordproContent: string;
  addedByName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ song: LocalChurchSong; synced: boolean }> {
  const cleanTitle = options.title.trim();
  if (!cleanTitle) throw new Error('Song title is required.');

  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const songId = options.songId ?? generateUuid();
  const safeBpm = Math.max(20, Math.min(300, Math.round(options.tempoBpm || 120)));
  const cleanVersionLabel = (options.versionLabel ?? '').trim();
  const previousSong = options.songId ? await database.churchSongs.get(songId) : undefined;
  const baseUpdatedAt = previousSong?.updatedAt;

  let song: LocalChurchSong = {
    id: songId,
    churchId: options.churchId,
    title: cleanTitle,
    artist: options.artist.trim(),
    versionLabel: cleanVersionLabel,
    defaultKey: options.defaultKey.trim() || 'C',
    tempoBpm: safeBpm,
    chordproContent: options.chordproContent,
    addedByName: options.addedByName.trim() || 'Leader',
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };

  await database.churchSongs.put(song);

  if (online && client) {
    try {
      const { data, error } = await client.rpc('upsert_church_song', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_song_id: songId,
        p_title: song.title,
        p_artist: song.artist,
        p_version_label: song.versionLabel ?? '',
        p_default_key: song.defaultKey,
        p_tempo_bpm: song.tempoBpm,
        p_chordpro_content: song.chordproContent,
        p_expected_updated_at: baseUpdatedAt ?? null,
      });
      if (!error && data && typeof data === 'object') {
        const resObj = data as ServerChurchSongRow & {
          conflict_forked?: boolean;
          existing_song?: ServerChurchSongRow;
        };
        song = mapServerChurchSong(resObj);
        if (resObj.conflict_forked && resObj.existing_song) {
          await database.churchSongs.bulkPut([mapServerChurchSong(resObj.existing_song), song]);
        } else {
          await database.churchSongs.put(song);
        }
        return { song, synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'church_song',
    entityId: songId,
    songbankId: options.churchId,
    operation: 'UPSERT_CHURCH_SONG',
    payload: {
      title: song.title,
      artist: song.artist,
      versionLabel: song.versionLabel ?? '',
      defaultKey: song.defaultKey,
      tempoBpm: song.tempoBpm,
      chordproContent: song.chordproContent,
      baseUpdatedAt,
    },
  });

  return { song, synced: false };
}

export async function deleteChurchSongLocalFirst(options: {
  churchId: string;
  songId: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  await database.transaction(
    'rw',
    [database.churchSongs, database.singerSongKeys],
    async () => {
      await database.churchSongs.delete(options.songId);
      await database.singerSongKeys.where('churchSongId').equals(options.songId).delete();
    },
  );

  if (online && client) {
    try {
      const { error } = await client.rpc('delete_church_song', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_song_id: options.songId,
      });
      if (!error) return { synced: true };
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'church_song',
    entityId: options.songId,
    songbankId: options.churchId,
    operation: 'DELETE_CHURCH_SONG',
    payload: {},
  });

  return { synced: false };
}

/**
 * Saves a singer's preferred key for a Church master song, auto-creating/reusing the Singer record.
 */
export async function saveSingerSongKeyLocalFirst(options: {
  churchId: string;
  churchSongId: string;
  singerName: string;
  vocalTag?: string;
  singerId?: string;
  keyId?: string;
  preferredKey: string;
  capoFret?: number;
  notes?: string;
  lastSungAt?: string;
  timesSung?: number;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ singer: LocalChurchSinger; singerKey: LocalSingerSongKey; synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  const { singer } = await saveChurchSingerLocalFirst({
    churchId: options.churchId,
    singerId: options.singerId,
    name: options.singerName,
    vocalTag: options.vocalTag,
    database,
    client,
    deviceId,
    isOnline: online,
  });

  const existingKeys = await database.singerSongKeys
    .where('churchSongId')
    .equals(options.churchSongId)
    .toArray();
  const existingForSinger = existingKeys.find((k) => k.singerId === singer.id);
  const keyId = options.keyId ?? existingForSinger?.id ?? generateUuid();
  const safeCapo = Math.max(0, Math.min(11, Math.round(options.capoFret ?? 0)));

  let singerKey: LocalSingerSongKey = {
    id: keyId,
    churchId: options.churchId,
    churchSongId: options.churchSongId,
    singerId: singer.id,
    preferredKey: options.preferredKey.trim() || 'C',
    capoFret: safeCapo,
    notes: options.notes?.trim() ?? '',
    lastSungAt: options.lastSungAt?.trim() || existingForSinger?.lastSungAt,
    timesSung: options.timesSung ?? existingForSinger?.timesSung ?? 0,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };

  await database.singerSongKeys.put(singerKey);

  if (online && client) {
    try {
      const { data, error } = await client.rpc('upsert_singer_song_key', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_key_id: keyId,
        p_church_song_id: options.churchSongId,
        p_singer_id: singer.id,
        p_preferred_key: singerKey.preferredKey,
        p_capo_fret: singerKey.capoFret,
        p_notes: singerKey.notes,
        p_last_sung_at: singerKey.lastSungAt ?? null,
        p_times_sung: singerKey.timesSung,
      });
      if (!error && data && typeof data === 'object') {
        singerKey = mapServerSingerKey(data as ServerSingerKeyRow);
        await database.singerSongKeys.put(singerKey);
        return { singer, singerKey, synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'singer_key',
    entityId: keyId,
    songbankId: options.churchId,
    operation: 'UPSERT_SINGER_KEY',
    payload: {
      churchSongId: options.churchSongId,
      singerId: singer.id,
      preferredKey: singerKey.preferredKey,
      capoFret: singerKey.capoFret,
      notes: singerKey.notes,
      lastSungAt: singerKey.lastSungAt ?? null,
      timesSung: singerKey.timesSung,
    },
  });

  return { singer, singerKey, synced: false };
}

export async function deleteSingerSongKeyLocalFirst(options: {
  churchId: string;
  keyId: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);

  await database.singerSongKeys.delete(options.keyId);

  if (online && client) {
    try {
      const { error } = await client.rpc('delete_singer_song_key', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_key_id: options.keyId,
      });
      if (!error) return { synced: true };
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'singer_key',
    entityId: options.keyId,
    songbankId: options.churchId,
    operation: 'DELETE_SINGER_KEY',
    payload: {},
  });

  return { synced: false };
}

export async function logChurchSongSungLocalFirst(options: {
  churchId: string;
  keyId: string;
  sungDate?: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ singerKey: LocalSingerSongKey; synced: boolean }> {
  const database = options.database ?? db;
  const client = options.client !== undefined ? options.client : getRpcClient();
  const deviceId = options.deviceId ?? getOrCreateDeviceId();
  const online = isBrowserOnline(options.isOnline);
  const sungDate = options.sungDate?.trim() || todayDateIso();

  const existing = await database.singerSongKeys.get(options.keyId);
  if (!existing) throw new Error('Singer key entry not found.');

  let updated: LocalSingerSongKey = {
    ...existing,
    timesSung: existing.timesSung + 1,
    lastSungAt: sungDate,
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
  await database.singerSongKeys.put(updated);

  if (online && client) {
    try {
      const { data, error } = await client.rpc('log_church_song_sung', {
        p_church_id: options.churchId,
        p_device_id: deviceId,
        p_key_id: options.keyId,
        p_sung_date: sungDate,
      });
      if (!error && data && typeof data === 'object') {
        updated = mapServerSingerKey(data as ServerSingerKeyRow);
        await database.singerSongKeys.put(updated);
        return { singerKey: updated, synced: true };
      }
    } catch {
      // Queue below
    }
  }

  await enqueueMutation(database, {
    entityType: 'singer_key',
    entityId: options.keyId,
    songbankId: options.churchId,
    operation: 'LOG_SONG_SUNG',
    payload: {
      sungDate,
    },
  });

  return { singerKey: updated, synced: false };
}

/**
 * Pulls a Church Master Song into a Songbank, optionally pre-transposing the chart into a chosen Singer's key.
 */
export async function pullChurchSongToSongbank(options: {
  churchId: string;
  churchSongId: string;
  targetSongbankId: string;
  singerKeyId?: string;
  addedByName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ song: LocalSong; synced: boolean }> {
  const database = options.database ?? db;
  const master = await database.churchSongs.get(options.churchSongId);
  if (!master || master.churchId !== options.churchId) {
    throw new Error('Master song not found in this Organization.');
  }

  let targetKey = master.defaultKey;
  if (options.singerKeyId) {
    const singerKey = await database.singerSongKeys.get(options.singerKeyId);
    if (singerKey && singerKey.churchSongId === master.id) {
      targetKey = singerKey.preferredKey;
    }
  }

  const transposedContent = transposeChordProText(
    master.chordproContent,
    master.defaultKey,
    targetKey,
  );

  return saveSongLocalFirst({
    songbankId: options.targetSongbankId,
    title: master.title,
    artist: master.artist,
    versionLabel: master.versionLabel ?? '',
    originalKey: targetKey,
    tempoBpm: master.tempoBpm,
    chordproContent: transposedContent,
    addedByName: options.addedByName,
    database,
    client: options.client,
    deviceId: options.deviceId,
    isOnline: options.isOnline,
  });
}

/**
 * Saves or updates a Songbank song back into its parent Church's Master Song Repo.
 */
export async function saveSongbankSongToChurchRepo(options: {
  churchId: string;
  song: LocalSong;
  addedByName: string;
  database?: SyncChordDB;
  client?: RpcClient | null;
  deviceId?: string;
  isOnline?: boolean;
}): Promise<{ song: LocalChurchSong; synced: boolean }> {
  const database = options.database ?? db;
  const existingSongs = await database.churchSongs
    .where('churchId')
    .equals(options.churchId)
    .toArray();
  const targetTitle = options.song.title.trim().toLowerCase();
  const targetVersion = (options.song.versionLabel ?? '').trim().toLowerCase();
  const matched = existingSongs.find(
    (s) =>
      s.title.trim().toLowerCase() === targetTitle &&
      (s.versionLabel ?? '').trim().toLowerCase() === targetVersion,
  );

  return saveChurchSongLocalFirst({
    churchId: options.churchId,
    songId: matched?.id,
    title: options.song.title,
    artist: options.song.artist,
    versionLabel: options.song.versionLabel ?? '',
    defaultKey: options.song.originalKey,
    tempoBpm: options.song.tempoBpm,
    chordproContent: options.song.chordproContent,
    addedByName: options.addedByName,
    database,
    client: options.client,
    deviceId: options.deviceId,
    isOnline: options.isOnline,
  });
}
