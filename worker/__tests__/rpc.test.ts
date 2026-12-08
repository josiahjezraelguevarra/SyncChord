import { describe, expect, it } from 'vitest';
import { executeRpc } from '../rpc';
import { RpcHttpError } from '../types';

/**
 * Lightweight SQLite/D1 query-routing fake verifying RPC security invariants,
 * boolean conversion, role redaction, monotonic upgrades, and Church/Songbank flows.
 */
function createMockD1(): D1Database {
  const tables = {
    songbanks: [] as Array<Record<string, unknown>>,
    songbank_devices: [] as Array<Record<string, unknown>>,
    songs: [] as Array<Record<string, unknown>>,
    setlists: [] as Array<Record<string, unknown>>,
    setlist_items: [] as Array<Record<string, unknown>>,
    churches: [] as Array<Record<string, unknown>>,
    church_devices: [] as Array<Record<string, unknown>>,
    church_singers: [] as Array<Record<string, unknown>>,
    church_songs: [] as Array<Record<string, unknown>>,
    church_song_singer_keys: [] as Array<Record<string, unknown>>,
  };

  function makeStatement(sql: string, args: unknown[] = []) {
    const clean = sql.replace(/\s+/g, ' ').trim();

    return {
      bind(...nextArgs: unknown[]) {
        return makeStatement(sql, nextArgs);
      },
      async first<T>() {
        const res = await this.all<T>();
        return (res.results?.[0] ?? null) as T | null;
      },
      async run() {
        await this.all();
        return { success: true, meta: {} } as D1Result;
      },
      async all<T>() {
        // Songbanks
        if (clean.startsWith('SELECT * FROM songbanks WHERE id = ?')) {
          return { results: tables.songbanks.filter((r) => r.id === args[0]) as T[] };
        }
        if (clean.startsWith('SELECT * FROM songbanks WHERE upper(md_master_code)')) {
          const c = String(args[0]);
          return {
            results: tables.songbanks.filter(
              (r) =>
                String(r.md_master_code).toUpperCase() === c ||
                String(r.collab_code).toUpperCase() === c ||
                String(r.view_code).toUpperCase() === c,
            ) as T[],
          };
        }
        if (clean.startsWith('INSERT INTO songbanks')) {
          const hasChurchParam = clean.includes('VALUES (?, ?, ?,');
          const [id, churchOrName, ...rest] = args;
          if (hasChurchParam) {
            tables.songbanks.push({
              id,
              church_id: churchOrName,
              name: rest[0],
              md_master_code: rest[1],
              collab_code: rest[2],
              view_code: rest[3],
              realtime_topic: rest[4],
              is_public_repo: 0,
              created_at: rest[5],
            });
          } else {
            tables.songbanks.push({
              id,
              church_id: null,
              name: churchOrName,
              md_master_code: rest[0],
              collab_code: rest[1],
              view_code: rest[2],
              realtime_topic: rest[3],
              is_public_repo: 0,
              created_at: rest[4],
            });
          }
          return { results: [] as T[] };
        }

        // Songbank devices
        if (clean.startsWith('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ? AND role = ?')) {
          return {
            results: tables.songbank_devices.filter(
              (r) => r.songbank_id === args[0] && r.device_id === args[1] && r.role === args[2],
            ) as T[],
          };
        }
        if (clean.startsWith('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')) {
          return {
            results: tables.songbank_devices.filter(
              (r) => r.songbank_id === args[0] && r.device_id === args[1],
            ) as T[],
          };
        }
        if (clean.startsWith('SELECT * FROM songbank_devices WHERE songbank_id = ? ORDER BY')) {
          return {
            results: tables.songbank_devices.filter((r) => r.songbank_id === args[0]) as T[],
          };
        }
        if (clean.startsWith('INSERT INTO songbank_devices')) {
          const isMdLiteral = clean.includes("'md', 1, 1, 1");
          if (isMdLiteral) {
            tables.songbank_devices.push({
              songbank_id: args[0],
              device_id: args[1],
              member_id: args[2],
              stage_name: args[3],
              role: 'md',
              can_add_songs: 1,
              can_edit_songs: 1,
              can_transpose_live: 1,
              last_seen: args[4],
            });
          } else {
            tables.songbank_devices.push({
              songbank_id: args[0],
              device_id: args[1],
              member_id: args[2],
              stage_name: args[3],
              role: args[4],
              can_add_songs: args[5],
              can_edit_songs: args[6],
              can_transpose_live: args[7],
              last_seen: args[8],
            });
          }
          return { results: [] as T[] };
        }
        if (clean.startsWith('UPDATE songbank_devices SET stage_name = ?')) {
          for (const r of tables.songbank_devices) {
            if (r.songbank_id === args[6] && r.device_id === args[7]) {
              r.stage_name = args[0];
              r.role = args[1];
              r.can_add_songs = args[2];
              r.can_edit_songs = args[3];
              r.can_transpose_live = args[4];
              r.last_seen = args[5];
            }
          }
          return { results: [] as T[] };
        }
        if (clean.startsWith('UPDATE songbank_devices SET last_seen = ?')) {
          for (const r of tables.songbank_devices) {
            if (r.songbank_id === args[1] && r.device_id === args[2]) r.last_seen = args[0];
          }
          return { results: [] as T[] };
        }

        // Songs & Setlists (basic snapshot & upsert queries)
        if (clean.startsWith('SELECT * FROM songs WHERE songbank_id = ?')) {
          return {
            results: tables.songs.filter((r) => r.songbank_id === args[0]).map((r) => ({ ...r })) as T[],
          };
        }
        if (clean.startsWith('SELECT * FROM songs WHERE id = ?')) {
          return {
            results: tables.songs.filter((r) => r.id === args[0]).map((r) => ({ ...r })) as T[],
          };
        }
        if (clean.startsWith('INSERT INTO songs')) {
          tables.songs.push({
            id: args[0],
            songbank_id: args[1],
            added_by_name: args[2],
            title: args[3],
            artist: args[4],
            version_label: args[5],
            original_key: args[6],
            tempo_bpm: args[7],
            chordpro_content: args[8],
            updated_at: args[9],
          });
          return { results: [] as T[] };
        }
        if (clean.startsWith('UPDATE songs SET title = ?')) {
          for (const r of tables.songs) {
            if (r.id === args[7] && r.songbank_id === args[8]) {
              r.title = args[0];
              r.artist = args[1];
              r.version_label = args[2];
              r.original_key = args[3];
              r.tempo_bpm = args[4];
              r.chordpro_content = args[5];
              r.updated_at = args[6];
            }
          }
          return { results: [] as T[] };
        }
        if (clean.startsWith('SELECT * FROM setlists WHERE songbank_id = ?')) {
          return { results: tables.setlists.filter((r) => r.songbank_id === args[0]) as T[] };
        }

        // Church master songs
        if (clean.startsWith('SELECT * FROM church_songs WHERE id = ?')) {
          return {
            results: tables.church_songs.filter((r) => r.id === args[0]).map((r) => ({ ...r })) as T[],
          };
        }
        if (clean.startsWith('SELECT * FROM church_songs WHERE church_id = ?')) {
          return {
            results: tables.church_songs.filter((r) => r.church_id === args[0]).map((r) => ({ ...r })) as T[],
          };
        }
        if (clean.startsWith('INSERT INTO church_songs')) {
          tables.church_songs.push({
            id: args[0],
            church_id: args[1],
            title: args[2],
            artist: args[3],
            version_label: args[4],
            default_key: args[5],
            tempo_bpm: args[6],
            chordpro_content: args[7],
            added_by_name: args[8],
            updated_at: args[9],
          });
          return { results: [] as T[] };
        }
        if (clean.startsWith('UPDATE church_songs SET title = ?')) {
          for (const r of tables.church_songs) {
            if (r.id === args[7] && r.church_id === args[8]) {
              r.title = args[0];
              r.artist = args[1];
              r.version_label = args[2];
              r.default_key = args[3];
              r.tempo_bpm = args[4];
              r.chordpro_content = args[5];
              r.updated_at = args[6];
            }
          }
          return { results: [] as T[] };
        }

        // Churches
        if (clean.startsWith('SELECT * FROM churches WHERE id = ?')) {
          return { results: tables.churches.filter((r) => r.id === args[0]) as T[] };
        }
        if (clean.startsWith('INSERT INTO churches')) {
          tables.churches.push({
            id: args[0],
            name: args[1],
            location: args[2],
            admin_code: args[3],
            leader_code: args[4],
            member_code: args[5],
            created_at: args[6],
          });
          return { results: [] as T[] };
        }
        if (clean.startsWith('INSERT INTO church_devices')) {
          tables.church_devices.push({
            church_id: args[0],
            device_id: args[1],
            member_id: args[2],
            stage_name: args[3],
            role: 'admin',
            last_seen: args[4],
          });
          return { results: [] as T[] };
        }
        if (clean.startsWith('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ? AND role = ?')) {
          return {
            results: tables.church_devices.filter(
              (r) => r.church_id === args[0] && r.device_id === args[1] && r.role === args[2],
            ) as T[],
          };
        }
        if (clean.startsWith('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')) {
          return {
            results: tables.church_devices.filter(
              (r) => r.church_id === args[0] && r.device_id === args[1],
            ) as T[],
          };
        }

        return { results: [] as T[] };
      },
    };
  }

  return {
    prepare(sql: string) {
      return makeStatement(sql);
    },
    async batch(statements: D1PreparedStatement[]) {
      const out: D1Result[] = [];
      for (const s of statements) {
        out.push(await s.run());
      }
      return out;
    },
  } as unknown as D1Database;
}

describe('worker executeRpc (D1 SQLite)', () => {
  it('enforces role redaction, monotonic upgrades, and never leaks device_id in Songbank RPCs', async () => {
    const d1 = createMockD1();

    const created = (await executeRpc(d1, 'create_songbank', {
      p_id: 'bank-1',
      p_name: 'Sunday Band',
      p_md_code: 'MD-8492',
      p_collab_code: 'EDIT-3910',
      p_view_code: 'JAM-1044',
      p_device_id: 'secret-md-device',
      p_stage_name: 'MD Josiah',
    })) as { songbank: Record<string, unknown>; device: Record<string, unknown> };

    expect(created.songbank.md_master_code).toBe('MD-8492');
    expect(created.device.can_add_songs).toBe(true);
    expect(created.device.device_id).toBeUndefined();

    // Viewer joins -> md_master_code & collab_code must be null
    const viewerJoined = (await executeRpc(d1, 'join_songbank', {
      p_code: 'jam-1044',
      p_device_id: 'secret-viewer-device',
      p_stage_name: 'Sarah',
    })) as { songbank: Record<string, unknown>; device: Record<string, unknown> };

    expect(viewerJoined.device.role).toBe('viewer');
    expect(viewerJoined.device.can_add_songs).toBe(false);
    expect(viewerJoined.songbank.md_master_code).toBeNull();
    expect(viewerJoined.songbank.collab_code).toBeNull();

    // Upgrade viewer -> collaborator, then pass view code again (never downgrades)
    const upgraded = (await executeRpc(d1, 'join_songbank', {
      p_code: 'EDIT-3910',
      p_device_id: 'secret-viewer-device',
      p_stage_name: 'Sarah',
    })) as { songbank: Record<string, unknown>; device: Record<string, unknown> };
    expect(upgraded.device.role).toBe('collaborator');
    expect(upgraded.device.can_edit_songs).toBe(true);

    const nonDowngrade = (await executeRpc(d1, 'join_songbank', {
      p_code: 'JAM-1044',
      p_device_id: 'secret-viewer-device',
      p_stage_name: 'Sarah',
    })) as { device: Record<string, unknown> };
    expect(nonDowngrade.device.role).toBe('collaborator');

    // Snapshot roster never leaks raw device_id
    const snapshot = (await executeRpc(d1, 'get_songbank_snapshot', {
      p_songbank_id: 'bank-1',
      p_device_id: 'secret-viewer-device',
    })) as { roster: Array<Record<string, unknown>> };
    expect(snapshot.roster).toHaveLength(2);
    for (const member of snapshot.roster) {
      expect(member.member_id).toBeTruthy();
      expect(member.device_id).toBeUndefined();
    }
  });

  it('rejects unknown RPCs with 404 RpcHttpError and creates Churches cleanly', async () => {
    const d1 = createMockD1();

    await expect(executeRpc(d1, 'non_existent_rpc', {})).rejects.toThrow(RpcHttpError);

    const church = (await executeRpc(d1, 'create_church', {
      p_id: 'ch-1',
      p_name: 'Grace Church',
      p_location: 'Main Campus',
      p_admin_code: 'CH-1111',
      p_leader_code: 'LEAD-2222',
      p_member_code: 'TEAM-3333',
      p_device_id: 'dev-admin',
      p_stage_name: 'Pastor',
    })) as { church: Record<string, unknown>; device: Record<string, unknown> };

    expect(church.church.admin_code).toBe('CH-1111');
    expect(church.device.role).toBe('admin');
    expect(church.device.device_id).toBeUndefined();
  });

  it('stores and preserves distinct version_label arrangements for Songbank and Church songs', async () => {
    const d1 = createMockD1();

    await executeRpc(d1, 'create_songbank', {
      p_id: 'bank-v',
      p_name: 'Worship Bank',
      p_md_code: 'MD-1111',
      p_collab_code: 'EDIT-2222',
      p_view_code: 'JAM-3333',
      p_device_id: 'dev-md',
      p_stage_name: 'Josiah',
    });

    const bankV1 = (await executeRpc(d1, 'upsert_song', {
      p_songbank_id: 'bank-v',
      p_device_id: 'dev-md',
      p_song_id: 's-orig',
      p_title: 'Goodness of God',
      p_artist: 'Bethel',
      p_version_label: 'Original',
      p_original_key: 'G',
      p_tempo_bpm: 63,
      p_chordpro_content: '[G]All my life',
    })) as Record<string, unknown>;

    const bankV2 = (await executeRpc(d1, 'upsert_song', {
      p_songbank_id: 'bank-v',
      p_device_id: 'dev-md',
      p_song_id: 's-acoustic',
      p_title: 'Goodness of God',
      p_artist: 'Bethel',
      p_version_label: 'Acoustic',
      p_original_key: 'A',
      p_tempo_bpm: 60,
      p_chordpro_content: '[A]All my life (Acoustic)',
    })) as Record<string, unknown>;

    expect(bankV1.version_label).toBe('Original');
    expect(bankV2.version_label).toBe('Acoustic');

    const snapshot = (await executeRpc(d1, 'get_songbank_snapshot', {
      p_songbank_id: 'bank-v',
      p_device_id: 'dev-md',
    })) as { songs: Array<Record<string, unknown>> };
    expect(snapshot.songs).toHaveLength(2);

    await executeRpc(d1, 'create_church', {
      p_id: 'ch-v',
      p_name: 'Grace Church',
      p_location: 'Main',
      p_admin_code: 'CH-4444',
      p_leader_code: 'LEAD-5555',
      p_member_code: 'TEAM-6666',
      p_device_id: 'dev-admin',
      p_stage_name: 'Leader',
    });

    const chV1 = (await executeRpc(d1, 'upsert_church_song', {
      p_church_id: 'ch-v',
      p_device_id: 'dev-admin',
      p_song_id: 'cs-orig',
      p_title: 'Way Maker',
      p_artist: 'Sinach',
      p_version_label: 'Original',
      p_default_key: 'E',
      p_tempo_bpm: 68,
      p_chordpro_content: '[E]Way maker',
    })) as Record<string, unknown>;

    const chV2 = (await executeRpc(d1, 'upsert_church_song', {
      p_church_id: 'ch-v',
      p_device_id: 'dev-admin',
      p_song_id: 'cs-youth',
      p_title: 'Way Maker',
      p_artist: 'Sinach',
      p_version_label: 'Youth',
      p_default_key: 'F#',
      p_tempo_bpm: 74,
      p_chordpro_content: '[F#]Way maker (Youth tag)',
    })) as Record<string, unknown>;

    expect(chV1.version_label).toBe('Original');
    expect(chV2.version_label).toBe('Youth');
  });

  it('auto-forks an offline conflict copy instead of overwriting newer cloud song edits', async () => {
    const d1 = createMockD1();

    await executeRpc(d1, 'create_songbank', {
      p_id: 'bank-c',
      p_name: 'Conflict Test',
      p_md_code: 'MD-1010',
      p_collab_code: 'EDIT-2020',
      p_view_code: 'JAM-3030',
      p_device_id: 'dev-md',
      p_stage_name: 'Josiah',
    });

    await executeRpc(d1, 'join_songbank', {
      p_code: 'EDIT-2020',
      p_device_id: 'dev-sarah',
      p_stage_name: 'Sarah',
    });

    // Initial online save
    const initial = (await executeRpc(d1, 'upsert_song', {
      p_songbank_id: 'bank-c',
      p_device_id: 'dev-md',
      p_song_id: 'song-conflict',
      p_title: 'Praise',
      p_artist: 'Elevation',
      p_version_label: 'Original',
      p_original_key: 'A',
      p_tempo_bpm: 127,
      p_chordpro_content: '[A]Let everything',
    })) as { updated_at: string };
    const initialUpdatedAt = initial.updated_at;

    // MD saves a newer edit online while Sarah is offline (force newer timestamp cleanly)
    await new Promise((r) => setTimeout(r, 10));
    await executeRpc(d1, 'upsert_song', {
      p_songbank_id: 'bank-c',
      p_device_id: 'dev-md',
      p_song_id: 'song-conflict',
      p_title: 'Praise',
      p_artist: 'Elevation',
      p_version_label: 'Original',
      p_original_key: 'B',
      p_tempo_bpm: 127,
      p_chordpro_content: '[B]Let everything that has breath',
      p_expected_updated_at: initialUpdatedAt,
    });

    // Sarah comes online and flushes her stale offline edit using initialUpdatedAt -> auto-forks!
    const forked = (await executeRpc(d1, 'upsert_song', {
      p_songbank_id: 'bank-c',
      p_device_id: 'dev-sarah',
      p_song_id: 'song-conflict',
      p_title: 'Praise',
      p_artist: 'Elevation',
      p_version_label: 'Original',
      p_original_key: 'A',
      p_tempo_bpm: 127,
      p_chordpro_content: '[A]Sarah offline acoustic bridge',
      p_expected_updated_at: initialUpdatedAt,
    })) as { id: string; conflict_forked?: boolean; version_label: string; existing_song?: { original_key: string } };

    expect(forked.conflict_forked).toBe(true);
    expect(forked.id).not.toBe('song-conflict');
    expect(forked.version_label).toBe('Original (Offline - Sarah)');
    expect(forked.existing_song?.original_key).toBe('B');

    const snapshot = (await executeRpc(d1, 'get_songbank_snapshot', {
      p_songbank_id: 'bank-c',
      p_device_id: 'dev-md',
    })) as { songs: Array<Record<string, unknown>> };
    expect(snapshot.songs).toHaveLength(2);
  });
});
