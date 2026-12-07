import type { MutationOperation, MutationQueueItem, SyncChordDB } from '../db/dexie';
import type { RpcClient } from '../lib/supabase';

export interface EnqueueMutationInput {
  entityType: 'songbank' | 'song' | 'setlist';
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
): Promise<{ error: { message: string } | null }> {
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
        p_original_key: p.originalKey ?? 'C',
        p_tempo_bpm: p.tempoBpm ?? 120,
        p_chordpro_content: p.chordproContent ?? '',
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
      const { error } = await dispatchMutation(client, deviceId, item);
      if (error) {
        failed += 1;
        if (item.operation === 'CREATE_SONGBANK') {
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

      if (item.id !== undefined) {
        await database.mutationQueue.delete(item.id);
      }
      await markEntitySyncedIfClean(database, item);
      succeeded += 1;
    } catch (err: unknown) {
      failed += 1;
      if (item.operation === 'CREATE_SONGBANK') {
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
