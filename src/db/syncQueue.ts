import type { MutationOperation, MutationQueueItem, SyncChordDB } from '../db/dexie';
import type { RpcClient } from '../lib/backend';

export interface EnqueueMutationInput {
  entityType: MutationQueueItem['entityType'];
  entityId: string;
  songbankId: string;
  operation: MutationOperation;
  payload: Record<string, unknown>;
}

export interface FlushResult {
  processed: number;
  succeeded: number;
  failed: number;
  skipped: number;
}

/**
 * Appends an offline mutation to the FIFO Dexie queue.
 */
export async function enqueueMutation(
  database: SyncChordDB,
  input: EnqueueMutationInput,
): Promise<number> {
  const item: MutationQueueItem = {
    entityType: input.entityType,
    entityId: input.entityId,
    songbankId: input.songbankId,
    operation: input.operation,
    payload: input.payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
  };
  return database.mutationQueue.add(item);
}

/**
 * Counts queued mutations globally or scoped to a single Songbank.
 */
export async function getPendingMutationCount(
  database: SyncChordDB,
  songbankId?: string,
): Promise<number> {
  if (songbankId) {
    return database.mutationQueue.where('songbankId').equals(songbankId).count();
  }
  return database.mutationQueue.count();
}

/**
 * Exponential backoff delay in milliseconds capped at 60 seconds.
 */
export function computeBackoffMs(retryCount: number): number {
  const safeCount = Math.max(0, Math.min(10, Math.floor(retryCount)));
  return Math.min(60_000, 1000 * 2 ** safeCount);
}

async function dispatchMutation(
  client: RpcClient,
  deviceId: string,
  item: MutationQueueItem,
): Promise<{ data?: unknown; error: { message: string } | null }> {
  const p = item.payload;

  switch (item.operation) {
    case 'CREATE_SONGBANK':
      return client.rpc('create_songbank', {
        p_id: item.entityId,
        p_name: p.name,
        p_md_code: p.mdMasterCode,
        p_collab_code: p.collabCode,
        p_view_code: p.viewCode,
        p_device_id: deviceId,
        p_stage_name: p.stageName,
        p_realtime_topic: p.realtimeTopic ?? null,
      });

    case 'UPSERT_SONG':
      return client.rpc('upsert_song', {
        p_songbank_id: item.songbankId,
        p_device_id: deviceId,
        p_song_id: item.entityId,
        p_title: p.title,
        p_artist: p.artist ?? '',
        p_version_label: p.versionLabel ?? '',
        p_original_key: p.originalKey ?? 'C',
        p_tempo_bpm: p.tempoBpm ?? 120,
        p_chordpro_content: p.chordproContent ?? '',
        p_expected_updated_at: p.baseUpdatedAt ?? null,
      });

    case 'DELETE_SONG':
      return client.rpc('delete_song', {
        p_songbank_id: item.songbankId,
        p_device_id: deviceId,
        p_song_id: item.entityId,
      });

    case 'UPSERT_SETLIST':
      return client.rpc('upsert_setlist', {
        p_songbank_id: item.songbankId,
        p_device_id: deviceId,
        p_setlist_id: item.entityId,
        p_name: p.name,
        p_gig_date: p.gigDate ?? null,
        p_items: p.items ?? [],
      });

    case 'DELETE_SETLIST':
      return client.rpc('delete_setlist', {
        p_songbank_id: item.songbankId,
        p_device_id: deviceId,
        p_setlist_id: item.entityId,
      });

    case 'CREATE_CHURCH':
      return client.rpc('create_church', {
        p_id: item.entityId,
        p_name: p.name,
        p_location: p.location ?? '',
        p_admin_code: p.adminCode,
        p_leader_code: p.leaderCode,
        p_member_code: p.memberCode,
        p_device_id: deviceId,
        p_stage_name: p.stageName,
      });

    case 'CREATE_CHURCH_SONGBANK':
      return client.rpc('create_church_songbank', {
        p_church_id: item.songbankId,
        p_id: item.entityId,
        p_name: p.name,
        p_md_code: p.mdMasterCode,
        p_collab_code: p.collabCode,
        p_view_code: p.viewCode,
        p_device_id: deviceId,
        p_stage_name: p.stageName,
        p_realtime_topic: p.realtimeTopic ?? null,
      });

    case 'UPSERT_CHURCH_SINGER':
      return client.rpc('upsert_church_singer', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_singer_id: item.entityId,
        p_name: p.name,
        p_vocal_tag: p.vocalTag ?? '',
      });

    case 'DELETE_CHURCH_SINGER':
      return client.rpc('delete_church_singer', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_singer_id: item.entityId,
      });

    case 'UPSERT_CHURCH_SONG':
      return client.rpc('upsert_church_song', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_song_id: item.entityId,
        p_title: p.title,
        p_artist: p.artist ?? '',
        p_version_label: p.versionLabel ?? '',
        p_default_key: p.defaultKey ?? 'C',
        p_tempo_bpm: p.tempoBpm ?? 120,
        p_chordpro_content: p.chordproContent ?? '',
        p_expected_updated_at: p.baseUpdatedAt ?? null,
      });

    case 'DELETE_CHURCH_SONG':
      return client.rpc('delete_church_song', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_song_id: item.entityId,
      });

    case 'UPSERT_SINGER_KEY':
      return client.rpc('upsert_singer_song_key', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_key_id: item.entityId,
        p_church_song_id: p.churchSongId,
        p_singer_id: p.singerId,
        p_preferred_key: p.preferredKey,
        p_capo_fret: p.capoFret ?? 0,
        p_notes: p.notes ?? '',
        p_last_sung_at: p.lastSungAt ?? null,
        p_times_sung: p.timesSung ?? 0,
      });

    case 'DELETE_SINGER_KEY':
      return client.rpc('delete_singer_song_key', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_key_id: item.entityId,
      });

    case 'LOG_SONG_SUNG':
      return client.rpc('log_church_song_sung', {
        p_church_id: item.songbankId,
        p_device_id: deviceId,
        p_key_id: item.entityId,
        p_sung_date: p.sungDate ?? null,
      });

    default:
      return { error: { message: `Unsupported mutation operation: ${String(item.operation)}` } };
  }
}

async function markEntitySyncedIfClean(
  database: SyncChordDB,
  item: MutationQueueItem,
): Promise<void> {
  const remaining = await database.mutationQueue.where('entityId').equals(item.entityId).count();
  if (remaining > 0) {
    return;
  }

  if (item.entityType === 'songbank') {
    await database.songbanks.update(item.entityId, { syncStatus: 'synced' });
  } else if (item.entityType === 'song' && item.operation !== 'DELETE_SONG') {
    await database.songs.update(item.entityId, { syncStatus: 'synced' });
  } else if (item.entityType === 'setlist' && item.operation !== 'DELETE_SETLIST') {
    await database.setlists.update(item.entityId, { syncStatus: 'synced' });
  } else if (item.entityType === 'church') {
    await database.churches.update(item.entityId, { syncStatus: 'synced' });
  } else if (item.entityType === 'church_singer' && item.operation !== 'DELETE_CHURCH_SINGER') {
    await database.churchSingers.update(item.entityId, { syncStatus: 'synced' });
  } else if (item.entityType === 'church_song' && item.operation !== 'DELETE_CHURCH_SONG') {
    await database.churchSongs.update(item.entityId, { syncStatus: 'synced' });
  } else if (item.entityType === 'singer_key' && item.operation !== 'DELETE_SINGER_KEY') {
    await database.singerSongKeys.update(item.entityId, { syncStatus: 'synced' });
  }
}

/**
 * Flushes queued offline mutations in strict FIFO order to Supabase RPCs.
 * If CREATE_SONGBANK fails for a bank, dependent child mutations for that bank are skipped
 * until the Songbank is created remotely.
 */
export async function flushMutationQueue(
  database: SyncChordDB,
  client: RpcClient | null,
  deviceId: string,
): Promise<FlushResult> {
  if (!client) {
    return { processed: 0, succeeded: 0, failed: 0, skipped: 0 };
  }

  const items = await database.mutationQueue.orderBy('id').toArray();
  const blockedBankIds = new Set<string>();

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;

  for (const item of items) {
    if (blockedBankIds.has(item.songbankId)) {
      skipped += 1;
      continue;
    }

    processed += 1;
    try {
      const { data, error } = await dispatchMutation(client, deviceId, item);
      if (error) {
        failed += 1;
        if (item.operation === 'CREATE_SONGBANK' || item.operation === 'CREATE_CHURCH') {
          blockedBankIds.add(item.songbankId);
        }
        if (item.id !== undefined) {
          await database.mutationQueue.update(item.id, {
            retryCount: item.retryCount + 1,
            lastError: error.message,
          });
        }
        continue;
      }

      if (data && typeof data === 'object' && (data as { conflict_forked?: boolean }).conflict_forked) {
        const resObj = data as Record<string, unknown> & { existing_song?: Record<string, unknown> };
        if (item.operation === 'UPSERT_SONG' && typeof resObj.id === 'string') {
          await database.songs.put({
            id: resObj.id,
            songbankId: String(resObj.songbank_id ?? item.songbankId),
            addedByName: String(resObj.added_by_name ?? 'Musician'),
            title: String(resObj.title ?? ''),
            artist: String(resObj.artist ?? ''),
            versionLabel: String(resObj.version_label ?? ''),
            originalKey: String(resObj.original_key ?? 'C'),
            tempoBpm: Number(resObj.tempo_bpm ?? 120),
            chordproContent: String(resObj.chordpro_content ?? ''),
            updatedAt: String(resObj.updated_at ?? new Date().toISOString()),
            syncStatus: 'synced',
          });
          if (resObj.existing_song && typeof resObj.existing_song.id === 'string') {
            const ex = resObj.existing_song;
            await database.songs.put({
              id: resObj.existing_song.id,
              songbankId: String(ex.songbank_id ?? item.songbankId),
              addedByName: String(ex.added_by_name ?? 'Musician'),
              title: String(ex.title ?? ''),
              artist: String(ex.artist ?? ''),
              versionLabel: String(ex.version_label ?? ''),
              originalKey: String(ex.original_key ?? 'C'),
              tempoBpm: Number(ex.tempo_bpm ?? 120),
              chordproContent: String(ex.chordpro_content ?? ''),
              updatedAt: String(ex.updated_at ?? new Date().toISOString()),
              syncStatus: 'synced',
            });
          }
        } else if (item.operation === 'UPSERT_CHURCH_SONG' && typeof resObj.id === 'string') {
          await database.churchSongs.put({
            id: resObj.id,
            churchId: String(resObj.church_id ?? item.songbankId),
            addedByName: String(resObj.added_by_name ?? 'Leader'),
            title: String(resObj.title ?? ''),
            artist: String(resObj.artist ?? ''),
            versionLabel: String(resObj.version_label ?? ''),
            defaultKey: String(resObj.default_key ?? 'C'),
            tempoBpm: Number(resObj.tempo_bpm ?? 120),
            chordproContent: String(resObj.chordpro_content ?? ''),
            updatedAt: String(resObj.updated_at ?? new Date().toISOString()),
            syncStatus: 'synced',
          });
          if (resObj.existing_song && typeof resObj.existing_song.id === 'string') {
            const ex = resObj.existing_song;
            await database.churchSongs.put({
              id: resObj.existing_song.id,
              churchId: String(ex.church_id ?? item.songbankId),
              addedByName: String(ex.added_by_name ?? 'Leader'),
              title: String(ex.title ?? ''),
              artist: String(ex.artist ?? ''),
              versionLabel: String(ex.version_label ?? ''),
              defaultKey: String(ex.default_key ?? 'C'),
              tempoBpm: Number(ex.tempo_bpm ?? 120),
              chordproContent: String(ex.chordpro_content ?? ''),
              updatedAt: String(ex.updated_at ?? new Date().toISOString()),
              syncStatus: 'synced',
            });
          }
        }
      }

      if (item.id !== undefined) {
        await database.mutationQueue.delete(item.id);
      }
      await markEntitySyncedIfClean(database, item);
      succeeded += 1;
    } catch (err: unknown) {
      failed += 1;
      if (item.operation === 'CREATE_SONGBANK' || item.operation === 'CREATE_CHURCH') {
        blockedBankIds.add(item.songbankId);
      }
      const message = err instanceof Error ? err.message : 'Network error during sync';
      if (item.id !== undefined) {
        await database.mutationQueue.update(item.id, {
          retryCount: item.retryCount + 1,
          lastError: message,
        });
      }
    }
  }

  return { processed, succeeded, failed, skipped };
}

/**
 * Registers an online listener that flushes pending mutations on reconnect (and immediately if online).
 */
export function startSyncQueueAutoFlush(
  database: SyncChordDB,
  client: RpcClient | null,
  getDeviceId: () => string,
  onFlushComplete?: (result: FlushResult) => void,
): () => void {
  if (!client || typeof window === 'undefined') {
    return () => {};
  }

  let flushing = false;

  const triggerFlush = () => {
    if (flushing || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }
    flushing = true;
    void flushMutationQueue(database, client, getDeviceId())
      .then((result) => {
        onFlushComplete?.(result);
      })
      .finally(() => {
        flushing = false;
      });
  };

  window.addEventListener('online', triggerFlush);
  triggerFlush();

  return () => {
    window.removeEventListener('online', triggerFlush);
  };
}
