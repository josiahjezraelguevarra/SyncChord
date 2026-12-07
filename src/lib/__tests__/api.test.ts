import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type SyncChordDB } from '../../db/dexie';
import { createSongbankLocalFirst, joinSongbankByCode } from '../api';
import type { RpcClient } from '../supabase';

describe('api (local-first create & join)', () => {
  let testDb: SyncChordDB;

  beforeEach(() => {
    testDb = createDatabase(`ApiTest_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('creates a Songbank offline when client is null and enqueues CREATE_SONGBANK', async () => {
    const result = await createSongbankLocalFirst({
      name: 'Youth Night',
      stageName: 'Josiah',
      database: testDb,
      client: null,
      deviceId: 'dev-local',
      isOnline: false,
    });

    expect(result.synced).toBe(false);
    expect(result.songbank.syncStatus).toBe('pending_create');
    expect(result.membership.role).toBe('md');
    expect(await testDb.songbanks.count()).toBe(1);
    expect(await testDb.mutationQueue.count()).toBe(1);
  });

  it('creates a Songbank online via RPC and marks it synced without queuing', async () => {
    const client: RpcClient = {
      rpc: vi.fn(async (_fn, params) => ({
        data: {
          songbank: {
            id: params?.p_id,
            name: params?.p_name,
            md_master_code: params?.p_md_code,
            collab_code: params?.p_collab_code,
            view_code: params?.p_view_code,
            realtime_topic: params?.p_realtime_topic,
            is_public_repo: false,
            created_at: '2026-12-07T00:00:00.000Z',
          },
          device: {
            songbank_id: params?.p_id,
            member_id: 'server-member-1',
            stage_name: params?.p_stage_name,
            role: 'md',
            can_add_songs: true,
            can_edit_songs: true,
            can_transpose_live: true,
            last_seen: '2026-12-07T00:00:00.000Z',
          },
        },
        error: null,
      })),
    };

    const result = await createSongbankLocalFirst({
      name: 'Main Sanctuary',
      stageName: 'Josiah',
      database: testDb,
      client,
      deviceId: 'dev-online',
      isOnline: true,
    });

    expect(result.synced).toBe(true);
    expect(result.songbank.syncStatus).toBe('synced');
    expect(result.membership.memberId).toBe('server-member-1');
    expect(await testDb.mutationQueue.count()).toBe(0);
  });

  it('joins cached Songbank offline and monotonically upgrades viewer -> collaborator -> md', async () => {
    await testDb.songbanks.put({
      id: 'bank-cached',
      name: 'Cached Bank',
      mdMasterCode: 'MD-9999',
      collabCode: 'EDIT-5555',
      viewCode: 'JAM-2222',
      realtimeTopic: 'topic-cached',
      isPublicRepo: false,
      createdAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'synced',
    });

    const viewerJoin = await joinSongbankByCode({
      code: 'jam-2222',
      stageName: 'Sarah',
      database: testDb,
      client: null,
      deviceId: 'dev-sarah',
      isOnline: false,
    });
    expect(viewerJoin.source).toBe('local-cache');
    expect(viewerJoin.membership.role).toBe('viewer');
    expect(viewerJoin.songbank.mdMasterCode).toBeUndefined();
    expect(viewerJoin.songbank.collabCode).toBeUndefined();

    const collabUpgrade = await joinSongbankByCode({
      code: 'EDIT-5555',
      stageName: 'Sarah',
      database: testDb,
      client: null,
      deviceId: 'dev-sarah',
      isOnline: false,
    });
    expect(collabUpgrade.membership.role).toBe('collaborator');
    expect(collabUpgrade.membership.canEditSongs).toBe(true);
    expect(collabUpgrade.songbank.collabCode).toBe('EDIT-5555');
    expect(collabUpgrade.songbank.mdMasterCode).toBeUndefined();

    // Passing view code again must never downgrade
    const nonDowngrade = await joinSongbankByCode({
      code: 'JAM-2222',
      stageName: 'Sarah',
      database: testDb,
      client: null,
      deviceId: 'dev-sarah',
      isOnline: false,
    });
    expect(nonDowngrade.membership.role).toBe('collaborator');

    const mdUpgrade = await joinSongbankByCode({
      code: 'MD-9999',
      stageName: 'Sarah',
      database: testDb,
      client: null,
      deviceId: 'dev-sarah',
      isOnline: false,
    });
    expect(mdUpgrade.membership.role).toBe('md');
    expect(mdUpgrade.songbank.mdMasterCode).toBe('MD-9999');
  });
});
