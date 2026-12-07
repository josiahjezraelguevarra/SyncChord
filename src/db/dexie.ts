import Dexie, { type Table } from 'dexie';

export type MemberRole = 'md' | 'collaborator' | 'viewer';

export interface LocalSongbank {
  id: string;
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

export type MutationOperation =
  | 'CREATE_SONGBANK'
  | 'UPSERT_SONG'
  | 'DELETE_SONG'
  | 'UPSERT_SETLIST'
  | 'DELETE_SETLIST';

export interface MutationQueueItem {
  id?: number;
  entityType: 'songbank' | 'song' | 'setlist';
  entityId: string;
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
