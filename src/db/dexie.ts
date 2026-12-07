import Dexie, { type Table } from 'dexie';

export type MemberRole = 'md' | 'collaborator' | 'viewer';
export type ChurchRole = 'admin' | 'leader' | 'member';

export interface LocalSongbank {
  id: string;
  churchId?: string;
  name: string;
  mdMasterCode?: string;
  collabCode?: string;
  viewCode: string;
  realtimeTopic: string;
  isPublicRepo: boolean;
  createdAt: string;
  syncStatus: 'synced' | 'pending_create' | 'pending_update';
}

export interface LocalMembership {
  songbankId: string;
  memberId: string;
  deviceId: string;
  stageName: string;
  role: MemberRole;
  canAddSongs: boolean;
  canEditSongs: boolean;
  canTransposeLive: boolean;
  lastSeen: string;
}

export interface LocalRosterMember {
  /** Composite key `${songbankId}:${memberId}` */
  id: string;
  songbankId: string;
  memberId: string;
  stageName: string;
  role: MemberRole;
  canAddSongs: boolean;
  canEditSongs: boolean;
  canTransposeLive: boolean;
  lastSeen: string;
}

export interface LocalSong {
  id: string;
  songbankId: string;
  addedByName: string;
  title: string;
  artist: string;
  versionLabel?: string;
  originalKey: string;
  tempoBpm: number;
  chordproContent: string;
  updatedAt: string;
  syncStatus: 'synced' | 'pending';
}

export interface SetlistItem {
  position: number;
  songId: string;
  overrideKey?: string;
  notes?: string;
}

export interface LocalSetlist {
  id: string;
  songbankId: string;
  name: string;
  gigDate?: string;
  items: SetlistItem[];
  updatedAt: string;
  syncStatus: 'synced' | 'pending';
}

export interface LocalChurch {
  id: string;
  name: string;
  location: string;
  adminCode?: string;
  leaderCode?: string;
  memberCode: string;
  createdAt: string;
  syncStatus: 'synced' | 'pending_create' | 'pending_update';
}

export interface LocalChurchMembership {
  churchId: string;
  memberId: string;
  deviceId: string;
  stageName: string;
  role: ChurchRole;
  lastSeen: string;
}

export interface LocalChurchSinger {
  id: string;
  churchId: string;
  name: string;
  vocalTag: string;
  createdAt: string;
  syncStatus: 'synced' | 'pending';
}

export interface LocalChurchSong {
  id: string;
  churchId: string;
  title: string;
  artist: string;
  versionLabel?: string;
  defaultKey: string;
  tempoBpm: number;
  chordproContent: string;
  addedByName: string;
  updatedAt: string;
  syncStatus: 'synced' | 'pending';
}

export interface LocalSingerSongKey {
  id: string;
  churchId: string;
  churchSongId: string;
  singerId: string;
  preferredKey: string;
  capoFret: number;
  notes: string;
  lastSungAt?: string;
  timesSung: number;
  updatedAt: string;
  syncStatus: 'synced' | 'pending';
}

export type MutationOperation =
  | 'CREATE_SONGBANK'
  | 'UPSERT_SONG'
  | 'DELETE_SONG'
  | 'UPSERT_SETLIST'
  | 'DELETE_SETLIST'
  | 'CREATE_CHURCH'
  | 'CREATE_CHURCH_SONGBANK'
  | 'UPSERT_CHURCH_SINGER'
  | 'DELETE_CHURCH_SINGER'
  | 'UPSERT_CHURCH_SONG'
  | 'DELETE_CHURCH_SONG'
  | 'UPSERT_SINGER_KEY'
  | 'DELETE_SINGER_KEY'
  | 'LOG_SONG_SUNG';

export interface MutationQueueItem {
  id?: number;
  entityType:
    | 'songbank'
    | 'song'
    | 'setlist'
    | 'church'
    | 'church_singer'
    | 'church_song'
    | 'singer_key';
  entityId: string;
  /** Scope ID: songbankId for Songbank mutations, or churchId for Church mutations */
  songbankId: string;
  operation: MutationOperation;
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

export class SyncChordDB extends Dexie {
  songbanks!: Table<LocalSongbank, string>;
  memberships!: Table<LocalMembership, string>;
  rosterCache!: Table<LocalRosterMember, string>;
  songs!: Table<LocalSong, string>;
  setlists!: Table<LocalSetlist, string>;
  mutationQueue!: Table<MutationQueueItem, number>;
  churches!: Table<LocalChurch, string>;
  churchMemberships!: Table<LocalChurchMembership, string>;
  churchSingers!: Table<LocalChurchSinger, string>;
  churchSongs!: Table<LocalChurchSong, string>;
  singerSongKeys!: Table<LocalSingerSongKey, string>;

  constructor(name = 'SyncChordDB') {
    super(name);
    this.version(1).stores({
      songbanks: 'id, viewCode, syncStatus, createdAt',
      memberships: 'songbankId, memberId, role',
      rosterCache: 'id, songbankId, memberId',
      songs: 'id, songbankId, title, updatedAt, syncStatus',
      setlists: 'id, songbankId, updatedAt, syncStatus',
      mutationQueue: '++id, songbankId, entityId, operation, createdAt',
    });

    this.version(2).stores({
      songbanks: 'id, churchId, viewCode, syncStatus, createdAt',
      memberships: 'songbankId, memberId, role',
      rosterCache: 'id, songbankId, memberId',
      songs: 'id, songbankId, title, updatedAt, syncStatus',
      setlists: 'id, songbankId, updatedAt, syncStatus',
      mutationQueue: '++id, songbankId, entityId, operation, createdAt',
      churches: 'id, memberCode, syncStatus, createdAt',
      churchMemberships: 'churchId, memberId, role',
      churchSingers: 'id, churchId, name, syncStatus',
      churchSongs: 'id, churchId, title, updatedAt, syncStatus',
      singerSongKeys: 'id, churchId, churchSongId, singerId, lastSungAt, syncStatus',
    });

    this.version(3)
      .stores({
        songbanks: 'id, churchId, viewCode, syncStatus, createdAt',
        memberships: 'songbankId, memberId, role',
        rosterCache: 'id, songbankId, memberId',
        songs: 'id, songbankId, title, updatedAt, syncStatus',
        setlists: 'id, songbankId, updatedAt, syncStatus',
        mutationQueue: '++id, songbankId, entityId, operation, createdAt',
        churches: 'id, memberCode, syncStatus, createdAt',
        churchMemberships: 'churchId, memberId, role',
        churchSingers: 'id, churchId, name, syncStatus',
        churchSongs: 'id, churchId, title, updatedAt, syncStatus',
        singerSongKeys: 'id, churchId, churchSongId, singerId, lastSungAt, syncStatus',
      })
      .upgrade(async (tx) => {
        await tx
          .table('songs')
          .toCollection()
          .modify((song: { versionLabel?: string }) => {
            if (song.versionLabel === undefined) song.versionLabel = '';
          });
        await tx
          .table('churchSongs')
          .toCollection()
          .modify((song: { versionLabel?: string }) => {
            if (song.versionLabel === undefined) song.versionLabel = '';
          });
      });
  }
}

/**
 * Factory for creating isolated database instances (useful in unit tests).
 */
export function createDatabase(name = 'SyncChordDB'): SyncChordDB {
  return new SyncChordDB(name);
}

/**
 * Default singleton IndexedDB instance for SyncChord.
 */
export const db = createDatabase();

/**
 * Atomically removes a songbank and all associated local records inside a Dexie transaction.
 */
export async function purgeSongbankLocal(database: SyncChordDB, songbankId: string): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.songbanks,
      database.memberships,
      database.rosterCache,
      database.songs,
      database.setlists,
      database.mutationQueue,
    ],
    async () => {
      await database.songbanks.delete(songbankId);
      await database.memberships.delete(songbankId);
      await database.rosterCache.where('songbankId').equals(songbankId).delete();
      await database.songs.where('songbankId').equals(songbankId).delete();
      await database.setlists.where('songbankId').equals(songbankId).delete();
      await database.mutationQueue.where('songbankId').equals(songbankId).delete();
    },
  );
}

/**
 * Atomically removes a church, its singers, master songs, singer keys, and church queue entries.
 */
export async function purgeChurchLocal(database: SyncChordDB, churchId: string): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.churches,
      database.churchMemberships,
      database.churchSingers,
      database.churchSongs,
      database.singerSongKeys,
      database.mutationQueue,
    ],
    async () => {
      await database.churches.delete(churchId);
      await database.churchMemberships.delete(churchId);
      await database.churchSingers.where('churchId').equals(churchId).delete();
      await database.churchSongs.where('churchId').equals(churchId).delete();
      await database.singerSongKeys.where('churchId').equals(churchId).delete();
      await database.mutationQueue.where('songbankId').equals(churchId).delete();
    },
  );
}
