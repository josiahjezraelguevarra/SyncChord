import { RpcHttpError } from './types';

type MemberRole = 'md' | 'collaborator' | 'viewer';
type ChurchRole = 'admin' | 'leader' | 'member';

interface SongbankRow {
  id: string;
  church_id: string | null;
  name: string;
  md_master_code: string;
  collab_code: string;
  view_code: string;
  realtime_topic: string;
  is_public_repo: number;
  created_at: string;
}

interface SongbankDeviceRow {
  songbank_id: string;
  device_id: string;
  member_id: string;
  stage_name: string;
  role: MemberRole;
  can_add_songs: number;
  can_edit_songs: number;
  can_transpose_live: number;
  last_seen: string;
}

interface SongRow {
  id: string;
  songbank_id: string;
  added_by_name: string;
  title: string;
  artist: string;
  version_label: string;
  original_key: string;
  tempo_bpm: number;
  chordpro_content: string;
  updated_at: string;
}

interface SetlistRow {
  id: string;
  songbank_id: string;
  name: string;
  gig_date: string | null;
  updated_at: string;
}

interface SetlistItemRow {
  setlist_id: string;
  position: number;
  song_id: string;
  override_key: string | null;
  notes: string | null;
}

interface ChurchRow {
  id: string;
  name: string;
  location: string;
  admin_code: string;
  leader_code: string;
  member_code: string;
  created_at: string;
}

interface ChurchDeviceRow {
  church_id: string;
  device_id: string;
  member_id: string;
  stage_name: string;
  role: ChurchRole;
  last_seen: string;
}

interface ChurchSingerRow {
  id: string;
  church_id: string;
  name: string;
  vocal_tag: string;
  created_at: string;
}

interface ChurchSongRow {
  id: string;
  church_id: string;
  title: string;
  artist: string;
  version_label: string;
  default_key: string;
  tempo_bpm: number;
  chordpro_content: string;
  added_by_name: string;
  updated_at: string;
}

interface SingerKeyRow {
  id: string;
  church_id: string;
  church_song_id: string;
  singer_id: string;
  preferred_key: string;
  capo_fret: number;
  notes: string;
  last_sung_at: string | null;
  times_sung: number;
  updated_at: string;
}

const ROLE_RANK: Record<MemberRole, number> = { viewer: 0, collaborator: 1, md: 2 };
const CHURCH_ROLE_RANK: Record<ChurchRole, number> = { member: 0, leader: 1, admin: 2 };

function str(val: unknown): string {
  return typeof val === 'string' ? val : val == null ? '' : String(val);
}

function optStr(val: unknown): string | null {
  if (val == null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function normalizeCode(val: unknown): string {
  return str(val).trim().toUpperCase().replace(/\s+/g, '');
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function nowIso(): string {
  return new Date().toISOString();
}

function buildConflictVersionLabel(currentLabel: string, stageName: string): string {
  const cleanStage = stageName.trim() || 'Bandmate';
  const suffix = `Offline - ${cleanStage}`;
  const cleanBase = currentLabel.trim();
  const combined = cleanBase ? `${cleanBase} (${suffix})` : suffix;
  return combined.slice(0, 60);
}

function sanitizeSongbankForRole(bank: SongbankRow, role: MemberRole) {
  return {
    id: bank.id,
    church_id: bank.church_id,
    name: bank.name,
    md_master_code: role === 'md' ? bank.md_master_code : null,
    collab_code: role === 'md' || role === 'collaborator' ? bank.collab_code : null,
    view_code: bank.view_code,
    realtime_topic: bank.realtime_topic,
    is_public_repo: Boolean(bank.is_public_repo),
    created_at: bank.created_at,
  };
}

function sanitizeSongbankDevice(dev: SongbankDeviceRow) {
  return {
    songbank_id: dev.songbank_id,
    member_id: dev.member_id,
    stage_name: dev.stage_name,
    role: dev.role,
    can_add_songs: Boolean(dev.can_add_songs),
    can_edit_songs: Boolean(dev.can_edit_songs),
    can_transpose_live: Boolean(dev.can_transpose_live),
    last_seen: dev.last_seen,
  };
}

function sanitizeChurchForRole(church: ChurchRow, role: ChurchRole) {
  return {
    id: church.id,
    name: church.name,
    location: church.location,
    admin_code: role === 'admin' ? church.admin_code : null,
    leader_code: role === 'admin' || role === 'leader' ? church.leader_code : null,
    member_code: church.member_code,
    created_at: church.created_at,
  };
}

function sanitizeChurchDevice(dev: ChurchDeviceRow) {
  return {
    church_id: dev.church_id,
    member_id: dev.member_id,
    stage_name: dev.stage_name,
    role: dev.role,
    last_seen: dev.last_seen,
  };
}

function mapChurchRoleToSongbankRole(role: ChurchRole): MemberRole {
  if (role === 'admin') return 'md';
  if (role === 'leader') return 'collaborator';
  return 'viewer';
}

/**
 * Executes a SyncChord RPC against Cloudflare D1 with identical contract & security invariants
 * to the PostgreSQL SECURITY DEFINER RPC layer.
 */
export async function executeRpc(
  db: D1Database,
  fn: string,
  params: Record<string, unknown> = {},
): Promise<unknown> {
  switch (fn) {
    // =========================================================================
    // SONGBANK RPCS
    // =========================================================================
    case 'create_songbank': {
      const bankId = optStr(params.p_id) ?? crypto.randomUUID();
      const name = str(params.p_name).trim();
      const stageName = str(params.p_stage_name).trim();
      const deviceId = str(params.p_device_id).trim();
      const mdCode = normalizeCode(params.p_md_code);
      const collabCode = normalizeCode(params.p_collab_code);
      const viewCode = normalizeCode(params.p_view_code);
      const topic = optStr(params.p_realtime_topic) ?? crypto.randomUUID();
      const now = nowIso();

      if (!name) throw new RpcHttpError('Songbank name is required');
      if (!stageName) throw new RpcHttpError('Stage name is required');
      if (!deviceId) throw new RpcHttpError('Device ID is required');

      const existing = await db
        .prepare('SELECT * FROM songbanks WHERE id = ?')
        .bind(bankId)
        .first<SongbankRow>();

      if (existing) {
        const existingDev = await db
          .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ? AND role = ?')
          .bind(bankId, deviceId, 'md')
          .first<SongbankDeviceRow>();
        if (!existingDev) {
          throw new RpcHttpError('Songbank ID already exists', 409);
        }
        return {
          songbank: sanitizeSongbankForRole(existing, 'md'),
          device: sanitizeSongbankDevice(existingDev),
        };
      }

      const memberId = crypto.randomUUID();
      await db.batch([
        db
          .prepare(
            `INSERT INTO songbanks (id, church_id, name, md_master_code, collab_code, view_code, realtime_topic, is_public_repo, created_at)
             VALUES (?, NULL, ?, ?, ?, ?, ?, 0, ?)`,
          )
          .bind(bankId, name, mdCode, collabCode, viewCode, topic, now),
        db
          .prepare(
            `INSERT INTO songbank_devices (songbank_id, device_id, member_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live, last_seen)
             VALUES (?, ?, ?, ?, 'md', 1, 1, 1, ?)`,
          )
          .bind(bankId, deviceId, memberId, stageName, now),
      ]);

      const bank = await db.prepare('SELECT * FROM songbanks WHERE id = ?').bind(bankId).first<SongbankRow>();
      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(bankId, deviceId)
        .first<SongbankDeviceRow>();

      return {
        songbank: sanitizeSongbankForRole(bank!, 'md'),
        device: sanitizeSongbankDevice(dev!),
      };
    }

    case 'join_songbank': {
      const code = normalizeCode(params.p_code);
      const deviceId = str(params.p_device_id).trim();
      const stageName = str(params.p_stage_name).trim();
      const now = nowIso();

      if (!code) throw new RpcHttpError('Room code is required');
      if (!stageName) throw new RpcHttpError('Stage name is required');
      if (!deviceId) throw new RpcHttpError('Device ID is required');

      const bank = await db
        .prepare(
          `SELECT * FROM songbanks
           WHERE upper(md_master_code) = ? OR upper(collab_code) = ? OR upper(view_code) = ?`,
        )
        .bind(code, code, code)
        .first<SongbankRow>();

      if (!bank) throw new RpcHttpError('Invalid room code', 404);

      let incomingRole: MemberRole = 'viewer';
      if (bank.md_master_code.toUpperCase() === code) {
        incomingRole = 'md';
      } else if (bank.collab_code.toUpperCase() === code) {
        incomingRole = 'collaborator';
      }

      const existingDev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(bank.id, deviceId)
        .first<SongbankDeviceRow>();

      let finalRole = incomingRole;
      let canAdd = incomingRole === 'md' || incomingRole === 'collaborator' ? 1 : 0;
      let canEdit = incomingRole === 'md' || incomingRole === 'collaborator' ? 1 : 0;
      let canTranspose = incomingRole === 'md' || incomingRole === 'collaborator' ? 1 : 0;

      if (existingDev) {
        finalRole =
          ROLE_RANK[incomingRole] > ROLE_RANK[existingDev.role] ? incomingRole : existingDev.role;
        if (incomingRole === 'md') {
          canAdd = 1;
          canEdit = 1;
          canTranspose = 1;
        } else if (existingDev.role === 'viewer' && incomingRole === 'collaborator') {
          canAdd = 1;
          canEdit = 1;
          canTranspose = 1;
        } else {
          canAdd = existingDev.can_add_songs;
          canEdit = existingDev.can_edit_songs;
          canTranspose = existingDev.can_transpose_live;
        }

        await db
          .prepare(
            `UPDATE songbank_devices
             SET stage_name = ?, role = ?, can_add_songs = ?, can_edit_songs = ?, can_transpose_live = ?, last_seen = ?
             WHERE songbank_id = ? AND device_id = ?`,
          )
          .bind(stageName, finalRole, canAdd, canEdit, canTranspose, now, bank.id, deviceId)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO songbank_devices (songbank_id, device_id, member_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live, last_seen)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(bank.id, deviceId, crypto.randomUUID(), stageName, finalRole, canAdd, canEdit, canTranspose, now)
          .run();
      }

      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(bank.id, deviceId)
        .first<SongbankDeviceRow>();

      return {
        songbank: sanitizeSongbankForRole(bank, dev!.role),
        device: sanitizeSongbankDevice(dev!),
      };
    }

    case 'get_songbank_snapshot': {
      const songbankId = str(params.p_songbank_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const now = nowIso();

      const myDev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(songbankId, deviceId)
        .first<SongbankDeviceRow>();
      if (!myDev) throw new RpcHttpError('Device not registered in Songbank', 403);

      await db
        .prepare('UPDATE songbank_devices SET last_seen = ? WHERE songbank_id = ? AND device_id = ?')
        .bind(now, songbankId, deviceId)
        .run();
      myDev.last_seen = now;

      const bank = await db
        .prepare('SELECT * FROM songbanks WHERE id = ?')
        .bind(songbankId)
        .first<SongbankRow>();
      if (!bank) throw new RpcHttpError('Songbank not found', 404);

      const rosterRes = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? ORDER BY role ASC, stage_name ASC')
        .bind(songbankId)
        .all<SongbankDeviceRow>();

      const songsRes = await db
        .prepare('SELECT * FROM songs WHERE songbank_id = ? ORDER BY title ASC, version_label ASC, updated_at DESC')
        .bind(songbankId)
        .all<SongRow>();

      const setlistsRes = await db
        .prepare('SELECT * FROM setlists WHERE songbank_id = ? ORDER BY updated_at DESC')
        .bind(songbankId)
        .all<SetlistRow>();

      const setlists = await Promise.all(
        (setlistsRes.results ?? []).map(async (sl) => {
          const itemsRes = await db
            .prepare('SELECT * FROM setlist_items WHERE setlist_id = ? ORDER BY position ASC')
            .bind(sl.id)
            .all<SetlistItemRow>();
          return {
            id: sl.id,
            songbank_id: sl.songbank_id,
            name: sl.name,
            gig_date: sl.gig_date,
            updated_at: sl.updated_at,
            items: (itemsRes.results ?? []).map((it) => ({
              position: it.position,
              song_id: it.song_id,
              override_key: it.override_key,
              notes: it.notes,
            })),
          };
        }),
      );

      return {
        songbank: sanitizeSongbankForRole(bank, myDev.role),
        myDevice: sanitizeSongbankDevice(myDev),
        roster: (rosterRes.results ?? []).map(sanitizeSongbankDevice),
        songs: songsRes.results ?? [],
        setlists,
      };
    }

    case 'upsert_song': {
      const songbankId = str(params.p_songbank_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const songId = optStr(params.p_song_id) ?? crypto.randomUUID();
      const title = str(params.p_title).trim();
      const artist = str(params.p_artist);
      const versionLabel = str(params.p_version_label).trim();
      const originalKey = optStr(params.p_original_key) ?? 'C';
      const tempoBpm = clampInt(params.p_tempo_bpm, 120, 20, 300);
      const content = str(params.p_chordpro_content);
      const expectedUpdatedAt = optStr(params.p_expected_updated_at);
      const now = nowIso();

      if (!title) throw new RpcHttpError('Song title is required');

      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(songbankId, deviceId)
        .first<SongbankDeviceRow>();
      if (!dev) throw new RpcHttpError('Device not registered in Songbank', 403);

      const existing = await db.prepare('SELECT * FROM songs WHERE id = ?').bind(songId).first<SongRow>();
      if (existing) {
        if (existing.songbank_id !== songbankId) {
          throw new RpcHttpError('Song does not belong to this Songbank', 403);
        }
        if (dev.role !== 'md' && !dev.can_edit_songs) {
          throw new RpcHttpError('Permission denied: cannot edit songs', 403);
        }

        const hasConflict =
          Boolean(expectedUpdatedAt) &&
          existing.updated_at > expectedUpdatedAt! &&
          (existing.chordpro_content !== content ||
            existing.original_key !== originalKey ||
            existing.title !== title);

        if (hasConflict) {
          const forkedId = crypto.randomUUID();
          const forkedLabel = buildConflictVersionLabel(versionLabel, dev.stage_name);
          await db
            .prepare(
              `INSERT INTO songs (id, songbank_id, added_by_name, title, artist, version_label, original_key, tempo_bpm, chordpro_content, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              forkedId,
              songbankId,
              dev.stage_name,
              title,
              artist,
              forkedLabel,
              originalKey,
              tempoBpm,
              content,
              now,
            )
            .run();

          const forked = await db.prepare('SELECT * FROM songs WHERE id = ?').bind(forkedId).first<SongRow>();
          return {
            ...(forked ?? {}),
            conflict_forked: true,
            existing_song: existing,
          };
        }

        await db
          .prepare(
            `UPDATE songs SET title = ?, artist = ?, version_label = ?, original_key = ?, tempo_bpm = ?, chordpro_content = ?, updated_at = ?
             WHERE id = ? AND songbank_id = ?`,
          )
          .bind(title, artist, versionLabel, originalKey, tempoBpm, content, now, songId, songbankId)
          .run();
      } else {
        if (dev.role !== 'md' && !dev.can_add_songs) {
          throw new RpcHttpError('Permission denied: cannot add songs', 403);
        }
        await db
          .prepare(
            `INSERT INTO songs (id, songbank_id, added_by_name, title, artist, version_label, original_key, tempo_bpm, chordpro_content, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(songId, songbankId, dev.stage_name, title, artist, versionLabel, originalKey, tempoBpm, content, now)
          .run();
      }

      return db.prepare('SELECT * FROM songs WHERE id = ?').bind(songId).first<SongRow>();
    }

    case 'delete_song': {
      const songbankId = str(params.p_songbank_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const songId = str(params.p_song_id).trim();

      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(songbankId, deviceId)
        .first<SongbankDeviceRow>();
      if (!dev) throw new RpcHttpError('Device not registered in Songbank', 403);
      if (dev.role !== 'md' && !dev.can_edit_songs) {
        throw new RpcHttpError('Permission denied: cannot delete songs', 403);
      }

      await db.batch([
        db.prepare('DELETE FROM setlist_items WHERE song_id = ?').bind(songId),
        db.prepare('DELETE FROM songs WHERE id = ? AND songbank_id = ?').bind(songId, songbankId),
      ]);
      return null;
    }

    case 'upsert_setlist': {
      const songbankId = str(params.p_songbank_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const setlistId = optStr(params.p_setlist_id) ?? crypto.randomUUID();
      const name = str(params.p_name).trim();
      const gigDate = optStr(params.p_gig_date);
      const items = Array.isArray(params.p_items) ? (params.p_items as Array<Record<string, unknown>>) : [];
      const now = nowIso();

      if (!name) throw new RpcHttpError('Setlist name is required');

      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(songbankId, deviceId)
        .first<SongbankDeviceRow>();
      if (!dev) throw new RpcHttpError('Device not registered in Songbank', 403);

      const existing = await db
        .prepare('SELECT * FROM setlists WHERE id = ?')
        .bind(setlistId)
        .first<SetlistRow>();

      if (existing) {
        if (existing.songbank_id !== songbankId) {
          throw new RpcHttpError('Setlist does not belong to this Songbank', 403);
        }
        if (dev.role !== 'md' && !dev.can_edit_songs) {
          throw new RpcHttpError('Permission denied: cannot edit setlists', 403);
        }
      } else if (dev.role !== 'md' && !dev.can_add_songs && !dev.can_edit_songs) {
        throw new RpcHttpError('Permission denied: cannot create setlists', 403);
      }

      for (const item of items) {
        const songId = str(item.song_id).trim();
        const foundSong = await db
          .prepare('SELECT id FROM songs WHERE id = ? AND songbank_id = ?')
          .bind(songId, songbankId)
          .first<{ id: string }>();
        if (!foundSong) {
          throw new RpcHttpError('Setlist references a song not in this Songbank', 400);
        }
      }

      const stmts: D1PreparedStatement[] = [
        existing
          ? db
              .prepare('UPDATE setlists SET name = ?, gig_date = ?, updated_at = ? WHERE id = ?')
              .bind(name, gigDate, now, setlistId)
          : db
              .prepare('INSERT INTO setlists (id, songbank_id, name, gig_date, updated_at) VALUES (?, ?, ?, ?, ?)')
              .bind(setlistId, songbankId, name, gigDate, now),
        db.prepare('DELETE FROM setlist_items WHERE setlist_id = ?').bind(setlistId),
      ];

      items.forEach((item, idx) => {
        stmts.push(
          db
            .prepare(
              'INSERT INTO setlist_items (setlist_id, position, song_id, override_key, notes) VALUES (?, ?, ?, ?, ?)',
            )
            .bind(
              setlistId,
              clampInt(item.position, idx, 0, 10000),
              str(item.song_id).trim(),
              optStr(item.override_key),
              optStr(item.notes),
            ),
        );
      });

      await db.batch(stmts);

      const saved = await db.prepare('SELECT * FROM setlists WHERE id = ?').bind(setlistId).first<SetlistRow>();
      const savedItems = await db
        .prepare('SELECT * FROM setlist_items WHERE setlist_id = ? ORDER BY position ASC')
        .bind(setlistId)
        .all<SetlistItemRow>();

      return {
        id: saved!.id,
        songbank_id: saved!.songbank_id,
        name: saved!.name,
        gig_date: saved!.gig_date,
        updated_at: saved!.updated_at,
        items: (savedItems.results ?? []).map((it) => ({
          position: it.position,
          song_id: it.song_id,
          override_key: it.override_key,
          notes: it.notes,
        })),
      };
    }

    case 'delete_setlist': {
      const songbankId = str(params.p_songbank_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const setlistId = str(params.p_setlist_id).trim();

      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(songbankId, deviceId)
        .first<SongbankDeviceRow>();
      if (!dev) throw new RpcHttpError('Device not registered in Songbank', 403);
      if (dev.role !== 'md' && !dev.can_edit_songs) {
        throw new RpcHttpError('Permission denied: cannot delete setlists', 403);
      }

      await db.batch([
        db.prepare('DELETE FROM setlist_items WHERE setlist_id = ?').bind(setlistId),
        db.prepare('DELETE FROM setlists WHERE id = ? AND songbank_id = ?').bind(setlistId, songbankId),
      ]);
      return null;
    }

    case 'update_device_permissions': {
      const songbankId = str(params.p_songbank_id).trim();
      const mdDeviceId = str(params.p_md_device_id).trim();
      const targetMemberId = str(params.p_target_member_id).trim();

      const mdDev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ? AND role = ?')
        .bind(songbankId, mdDeviceId, 'md')
        .first<SongbankDeviceRow>();
      if (!mdDev) throw new RpcHttpError('Only the Music Director can modify permissions', 403);

      const target = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND member_id = ?')
        .bind(songbankId, targetMemberId)
        .first<SongbankDeviceRow>();
      if (!target) throw new RpcHttpError('Target member not found', 404);
      if (target.role === 'md') throw new RpcHttpError('Cannot modify Music Director permissions', 403);

      const canAdd = params.p_can_add ? 1 : 0;
      const canEdit = params.p_can_edit ? 1 : 0;
      const canTranspose = params.p_can_transpose ? 1 : 0;

      await db
        .prepare(
          `UPDATE songbank_devices
           SET can_add_songs = ?, can_edit_songs = ?, can_transpose_live = ?
           WHERE songbank_id = ? AND member_id = ?`,
        )
        .bind(canAdd, canEdit, canTranspose, songbankId, targetMemberId)
        .run();

      const updated = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND member_id = ?')
        .bind(songbankId, targetMemberId)
        .first<SongbankDeviceRow>();
      return sanitizeSongbankDevice(updated!);
    }

    case 'remove_device': {
      const songbankId = str(params.p_songbank_id).trim();
      const mdDeviceId = str(params.p_md_device_id).trim();
      const targetMemberId = str(params.p_target_member_id).trim();

      const mdDev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ? AND role = ?')
        .bind(songbankId, mdDeviceId, 'md')
        .first<SongbankDeviceRow>();
      if (!mdDev) throw new RpcHttpError('Only the Music Director can remove devices', 403);

      const target = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND member_id = ?')
        .bind(songbankId, targetMemberId)
        .first<SongbankDeviceRow>();
      if (!target) return null;
      if (target.role === 'md') throw new RpcHttpError('Cannot remove a Music Director device', 403);

      await db
        .prepare('DELETE FROM songbank_devices WHERE songbank_id = ? AND member_id = ?')
        .bind(songbankId, targetMemberId)
        .run();
      return null;
    }

    // =========================================================================
    // CHURCH REPOSITORY RPCS
    // =========================================================================
    case 'create_church': {
      const churchId = optStr(params.p_id) ?? crypto.randomUUID();
      const name = str(params.p_name).trim();
      const location = str(params.p_location).trim();
      const adminCode = normalizeCode(params.p_admin_code);
      const leaderCode = normalizeCode(params.p_leader_code);
      const memberCode = normalizeCode(params.p_member_code);
      const deviceId = str(params.p_device_id).trim();
      const stageName = str(params.p_stage_name).trim();
      const now = nowIso();

      if (!name) throw new RpcHttpError('Organization name is required');
      if (!stageName) throw new RpcHttpError('Stage name is required');
      if (!deviceId) throw new RpcHttpError('Device ID is required');

      const existing = await db.prepare('SELECT * FROM churches WHERE id = ?').bind(churchId).first<ChurchRow>();
      if (existing) {
        const existingDev = await db
          .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ? AND role = ?')
          .bind(churchId, deviceId, 'admin')
          .first<ChurchDeviceRow>();
        if (!existingDev) throw new RpcHttpError('Organization ID already exists', 409);
        return {
          church: sanitizeChurchForRole(existing, 'admin'),
          device: sanitizeChurchDevice(existingDev),
        };
      }

      await db.batch([
        db
          .prepare(
            `INSERT INTO churches (id, name, location, admin_code, leader_code, member_code, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(churchId, name, location, adminCode, leaderCode, memberCode, now),
        db
          .prepare(
            `INSERT INTO church_devices (church_id, device_id, member_id, stage_name, role, last_seen)
             VALUES (?, ?, ?, ?, 'admin', ?)`,
          )
          .bind(churchId, deviceId, crypto.randomUUID(), stageName, now),
      ]);

      const church = await db.prepare('SELECT * FROM churches WHERE id = ?').bind(churchId).first<ChurchRow>();
      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      return {
        church: sanitizeChurchForRole(church!, 'admin'),
        device: sanitizeChurchDevice(dev!),
      };
    }

    case 'join_church': {
      const code = normalizeCode(params.p_code);
      const deviceId = str(params.p_device_id).trim();
      const stageName = str(params.p_stage_name).trim();
      const now = nowIso();

      if (!code) throw new RpcHttpError('Organization code is required');
      if (!stageName) throw new RpcHttpError('Stage name is required');
      if (!deviceId) throw new RpcHttpError('Device ID is required');

      const church = await db
        .prepare(
          `SELECT * FROM churches
           WHERE upper(admin_code) = ? OR upper(leader_code) = ? OR upper(member_code) = ?`,
        )
        .bind(code, code, code)
        .first<ChurchRow>();
      if (!church) throw new RpcHttpError('Invalid organization code', 404);

      let incomingRole: ChurchRole = 'member';
      if (church.admin_code.toUpperCase() === code) incomingRole = 'admin';
      else if (church.leader_code.toUpperCase() === code) incomingRole = 'leader';

      const existingDev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(church.id, deviceId)
        .first<ChurchDeviceRow>();

      let finalRole = incomingRole;
      if (existingDev) {
        finalRole =
          CHURCH_ROLE_RANK[incomingRole] > CHURCH_ROLE_RANK[existingDev.role]
            ? incomingRole
            : existingDev.role;
        await db
          .prepare('UPDATE church_devices SET stage_name = ?, role = ?, last_seen = ? WHERE church_id = ? AND device_id = ?')
          .bind(stageName, finalRole, now, church.id, deviceId)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO church_devices (church_id, device_id, member_id, stage_name, role, last_seen)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(church.id, deviceId, crypto.randomUUID(), stageName, finalRole, now)
          .run();
      }

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(church.id, deviceId)
        .first<ChurchDeviceRow>();

      return {
        church: sanitizeChurchForRole(church, dev!.role),
        device: sanitizeChurchDevice(dev!),
      };
    }

    case 'get_church_snapshot': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const now = nowIso();

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev) throw new RpcHttpError('Device not registered in Organization', 403);

      await db
        .prepare('UPDATE church_devices SET last_seen = ? WHERE church_id = ? AND device_id = ?')
        .bind(now, churchId, deviceId)
        .run();
      dev.last_seen = now;

      const church = await db.prepare('SELECT * FROM churches WHERE id = ?').bind(churchId).first<ChurchRow>();
      if (!church) throw new RpcHttpError('Organization not found', 404);

      const mappedRole = mapChurchRoleToSongbankRole(dev.role);
      const [singers, songs, keys, banks] = await Promise.all([
        db.prepare('SELECT * FROM church_singers WHERE church_id = ? ORDER BY name ASC').bind(churchId).all<ChurchSingerRow>(),
        db.prepare('SELECT * FROM church_songs WHERE church_id = ? ORDER BY title ASC, version_label ASC, updated_at DESC').bind(churchId).all<ChurchSongRow>(),
        db.prepare('SELECT * FROM church_song_singer_keys WHERE church_id = ? ORDER BY updated_at DESC').bind(churchId).all<SingerKeyRow>(),
        db.prepare('SELECT * FROM songbanks WHERE church_id = ? ORDER BY created_at DESC').bind(churchId).all<SongbankRow>(),
      ]);

      return {
        church: sanitizeChurchForRole(church, dev.role),
        myDevice: sanitizeChurchDevice(dev),
        singers: singers.results ?? [],
        songs: songs.results ?? [],
        singerKeys: keys.results ?? [],
        songbanks: (banks.results ?? []).map((b) => sanitizeSongbankForRole(b, mappedRole)),
      };
    }

    case 'create_church_songbank': {
      const churchId = str(params.p_church_id).trim();
      const bankId = optStr(params.p_id) ?? crypto.randomUUID();
      const name = str(params.p_name).trim();
      const mdCode = normalizeCode(params.p_md_code);
      const collabCode = normalizeCode(params.p_collab_code);
      const viewCode = normalizeCode(params.p_view_code);
      const deviceId = str(params.p_device_id).trim();
      const stageName = str(params.p_stage_name).trim();
      const topic = optStr(params.p_realtime_topic) ?? crypto.randomUUID();
      const now = nowIso();

      const churchDev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!churchDev || (churchDev.role !== 'admin' && churchDev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: only Organization Admins or Leaders can create Organization Songbanks', 403);
      }
      if (!name) throw new RpcHttpError('Songbank name is required');

      const existing = await db.prepare('SELECT * FROM songbanks WHERE id = ?').bind(bankId).first<SongbankRow>();
      if (existing) {
        const existingDev = await db
          .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
          .bind(bankId, deviceId)
          .first<SongbankDeviceRow>();
        return {
          songbank: sanitizeSongbankForRole(existing, existingDev?.role ?? 'md'),
          device: existingDev ? sanitizeSongbankDevice(existingDev) : null,
        };
      }

      const finalStage = stageName || churchDev.stage_name;
      await db.batch([
        db
          .prepare(
            `INSERT INTO songbanks (id, church_id, name, md_master_code, collab_code, view_code, realtime_topic, is_public_repo, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
          )
          .bind(bankId, churchId, name, mdCode, collabCode, viewCode, topic, now),
        db
          .prepare(
            `INSERT INTO songbank_devices (songbank_id, device_id, member_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live, last_seen)
             VALUES (?, ?, ?, ?, 'md', 1, 1, 1, ?)`,
          )
          .bind(bankId, deviceId, crypto.randomUUID(), finalStage, now),
      ]);

      const bank = await db.prepare('SELECT * FROM songbanks WHERE id = ?').bind(bankId).first<SongbankRow>();
      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(bankId, deviceId)
        .first<SongbankDeviceRow>();
      return {
        songbank: sanitizeSongbankForRole(bank!, 'md'),
        device: sanitizeSongbankDevice(dev!),
      };
    }

    case 'open_church_songbank': {
      const churchId = str(params.p_church_id).trim();
      const songbankId = str(params.p_songbank_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const stageName = str(params.p_stage_name).trim();
      const now = nowIso();

      const churchDev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!churchDev) throw new RpcHttpError('Device is not registered in this Organization', 403);

      const bank = await db
        .prepare('SELECT * FROM songbanks WHERE id = ? AND church_id = ?')
        .bind(songbankId, churchId)
        .first<SongbankRow>();
      if (!bank) throw new RpcHttpError('Songbank does not belong to this Organization', 404);

      const mappedRole = mapChurchRoleToSongbankRole(churchDev.role);
      const canEditMapped = mappedRole === 'md' || mappedRole === 'collaborator' ? 1 : 0;
      const finalStage = stageName || churchDev.stage_name;

      const existingDev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(bank.id, deviceId)
        .first<SongbankDeviceRow>();

      if (existingDev) {
        const finalRole =
          ROLE_RANK[mappedRole] > ROLE_RANK[existingDev.role] ? mappedRole : existingDev.role;
        const canAdd =
          mappedRole === 'md' || (existingDev.role === 'viewer' && mappedRole === 'collaborator')
            ? 1
            : existingDev.can_add_songs;
        const canEdit =
          mappedRole === 'md' || (existingDev.role === 'viewer' && mappedRole === 'collaborator')
            ? 1
            : existingDev.can_edit_songs;
        const canTranspose =
          mappedRole === 'md' || (existingDev.role === 'viewer' && mappedRole === 'collaborator')
            ? 1
            : existingDev.can_transpose_live;

        await db
          .prepare(
            `UPDATE songbank_devices
             SET stage_name = ?, role = ?, can_add_songs = ?, can_edit_songs = ?, can_transpose_live = ?, last_seen = ?
             WHERE songbank_id = ? AND device_id = ?`,
          )
          .bind(finalStage, finalRole, canAdd, canEdit, canTranspose, now, bank.id, deviceId)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO songbank_devices (songbank_id, device_id, member_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live, last_seen)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            bank.id,
            deviceId,
            crypto.randomUUID(),
            finalStage,
            mappedRole,
            canEditMapped,
            canEditMapped,
            canEditMapped,
            now,
          )
          .run();
      }

      const dev = await db
        .prepare('SELECT * FROM songbank_devices WHERE songbank_id = ? AND device_id = ?')
        .bind(bank.id, deviceId)
        .first<SongbankDeviceRow>();

      return {
        songbank: sanitizeSongbankForRole(bank, dev!.role),
        device: sanitizeSongbankDevice(dev!),
      };
    }

    case 'upsert_church_singer': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const singerId = optStr(params.p_singer_id) ?? crypto.randomUUID();
      const name = str(params.p_name).trim();
      const vocalTag = str(params.p_vocal_tag).trim();
      const now = nowIso();

      if (!name) throw new RpcHttpError('Singer name is required');

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot manage singers', 403);
      }

      const byName = await db
        .prepare('SELECT * FROM church_singers WHERE church_id = ? AND lower(trim(name)) = lower(?)')
        .bind(churchId, name)
        .first<ChurchSingerRow>();

      if (byName) {
        await db
          .prepare('UPDATE church_singers SET name = ?, vocal_tag = ? WHERE id = ?')
          .bind(name, vocalTag || byName.vocal_tag, byName.id)
          .run();
        return db.prepare('SELECT * FROM church_singers WHERE id = ?').bind(byName.id).first<ChurchSingerRow>();
      }

      const byId = await db.prepare('SELECT * FROM church_singers WHERE id = ?').bind(singerId).first<ChurchSingerRow>();
      if (byId) {
        await db
          .prepare('UPDATE church_singers SET name = ?, vocal_tag = ? WHERE id = ?')
          .bind(name, vocalTag, singerId)
          .run();
      } else {
        await db
          .prepare('INSERT INTO church_singers (id, church_id, name, vocal_tag, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(singerId, churchId, name, vocalTag, now)
          .run();
      }
      return db.prepare('SELECT * FROM church_singers WHERE id = ?').bind(singerId).first<ChurchSingerRow>();
    }

    case 'delete_church_singer': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const singerId = str(params.p_singer_id).trim();

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot delete singers', 403);
      }

      await db.batch([
        db.prepare('DELETE FROM church_song_singer_keys WHERE singer_id = ? AND church_id = ?').bind(singerId, churchId),
        db.prepare('DELETE FROM church_singers WHERE id = ? AND church_id = ?').bind(singerId, churchId),
      ]);
      return null;
    }

    case 'upsert_church_song': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const songId = optStr(params.p_song_id) ?? crypto.randomUUID();
      const title = str(params.p_title).trim();
      const artist = str(params.p_artist);
      const versionLabel = str(params.p_version_label).trim();
      const defaultKey = optStr(params.p_default_key) ?? 'C';
      const tempoBpm = clampInt(params.p_tempo_bpm, 120, 20, 300);
      const content = str(params.p_chordpro_content);
      const expectedUpdatedAt = optStr(params.p_expected_updated_at);
      const now = nowIso();

      if (!title) throw new RpcHttpError('Song title is required');

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot edit organization songs', 403);
      }

      const existing = await db.prepare('SELECT * FROM church_songs WHERE id = ?').bind(songId).first<ChurchSongRow>();
      if (existing) {
        if (existing.church_id !== churchId) throw new RpcHttpError('Song does not belong to this Organization', 403);

        const hasConflict =
          Boolean(expectedUpdatedAt) &&
          existing.updated_at > expectedUpdatedAt! &&
          (existing.chordpro_content !== content ||
            existing.default_key !== defaultKey ||
            existing.title !== title);

        if (hasConflict) {
          const forkedId = crypto.randomUUID();
          const forkedLabel = buildConflictVersionLabel(versionLabel, dev.stage_name);
          await db
            .prepare(
              `INSERT INTO church_songs (id, church_id, title, artist, version_label, default_key, tempo_bpm, chordpro_content, added_by_name, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              forkedId,
              churchId,
              title,
              artist,
              forkedLabel,
              defaultKey,
              tempoBpm,
              content,
              dev.stage_name,
              now,
            )
            .run();

          const forked = await db
            .prepare('SELECT * FROM church_songs WHERE id = ?')
            .bind(forkedId)
            .first<ChurchSongRow>();
          return {
            ...(forked ?? {}),
            conflict_forked: true,
            existing_song: existing,
          };
        }

        await db
          .prepare(
            `UPDATE church_songs SET title = ?, artist = ?, version_label = ?, default_key = ?, tempo_bpm = ?, chordpro_content = ?, updated_at = ?
             WHERE id = ? AND church_id = ?`,
          )
          .bind(title, artist, versionLabel, defaultKey, tempoBpm, content, now, songId, churchId)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO church_songs (id, church_id, title, artist, version_label, default_key, tempo_bpm, chordpro_content, added_by_name, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(songId, churchId, title, artist, versionLabel, defaultKey, tempoBpm, content, dev.stage_name, now)
          .run();
      }
      return db.prepare('SELECT * FROM church_songs WHERE id = ?').bind(songId).first<ChurchSongRow>();
    }

    case 'delete_church_song': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const songId = str(params.p_song_id).trim();

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot delete organization songs', 403);
      }

      await db.batch([
        db.prepare('DELETE FROM church_song_singer_keys WHERE church_song_id = ? AND church_id = ?').bind(songId, churchId),
        db.prepare('DELETE FROM church_songs WHERE id = ? AND church_id = ?').bind(songId, churchId),
      ]);
      return null;
    }

    case 'upsert_singer_song_key': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const keyId = optStr(params.p_key_id) ?? crypto.randomUUID();
      const churchSongId = str(params.p_church_song_id).trim();
      const singerId = str(params.p_singer_id).trim();
      const preferredKey = optStr(params.p_preferred_key) ?? 'C';
      const capoFret = clampInt(params.p_capo_fret, 0, 0, 11);
      const notes = str(params.p_notes);
      const lastSungAt = optStr(params.p_last_sung_at);
      const timesSung = clampInt(params.p_times_sung, 0, 0, 100000);
      const now = nowIso();

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot edit singer keys', 403);
      }

      const songExists = await db
        .prepare('SELECT id FROM church_songs WHERE id = ? AND church_id = ?')
        .bind(churchSongId, churchId)
        .first<{ id: string }>();
      if (!songExists) throw new RpcHttpError('Song does not belong to this Organization', 400);

      const singerExists = await db
        .prepare('SELECT id FROM church_singers WHERE id = ? AND church_id = ?')
        .bind(singerId, churchId)
        .first<{ id: string }>();
      if (!singerExists) throw new RpcHttpError('Singer does not belong to this Organization', 400);

      const existing = await db
        .prepare('SELECT * FROM church_song_singer_keys WHERE church_song_id = ? AND singer_id = ?')
        .bind(churchSongId, singerId)
        .first<SingerKeyRow>();

      const targetId = existing?.id ?? keyId;
      if (existing) {
        await db
          .prepare(
            `UPDATE church_song_singer_keys
             SET preferred_key = ?, capo_fret = ?, notes = ?, last_sung_at = COALESCE(?, last_sung_at), times_sung = MAX(times_sung, ?), updated_at = ?
             WHERE id = ?`,
          )
          .bind(preferredKey, capoFret, notes, lastSungAt, timesSung, now, targetId)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO church_song_singer_keys (id, church_id, church_song_id, singer_id, preferred_key, capo_fret, notes, last_sung_at, times_sung, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(targetId, churchId, churchSongId, singerId, preferredKey, capoFret, notes, lastSungAt, timesSung, now)
          .run();
      }

      return db.prepare('SELECT * FROM church_song_singer_keys WHERE id = ?').bind(targetId).first<SingerKeyRow>();
    }

    case 'delete_singer_song_key': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const keyId = str(params.p_key_id).trim();

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot delete singer key', 403);
      }

      await db
        .prepare('DELETE FROM church_song_singer_keys WHERE id = ? AND church_id = ?')
        .bind(keyId, churchId)
        .run();
      return null;
    }

    case 'log_church_song_sung': {
      const churchId = str(params.p_church_id).trim();
      const deviceId = str(params.p_device_id).trim();
      const keyId = str(params.p_key_id).trim();
      const sungDate = optStr(params.p_sung_date) ?? nowIso().slice(0, 10);
      const now = nowIso();

      const dev = await db
        .prepare('SELECT * FROM church_devices WHERE church_id = ? AND device_id = ?')
        .bind(churchId, deviceId)
        .first<ChurchDeviceRow>();
      if (!dev || (dev.role !== 'admin' && dev.role !== 'leader')) {
        throw new RpcHttpError('Permission denied: cannot log song history', 403);
      }

      const existing = await db
        .prepare('SELECT * FROM church_song_singer_keys WHERE id = ? AND church_id = ?')
        .bind(keyId, churchId)
        .first<SingerKeyRow>();
      if (!existing) throw new RpcHttpError('Singer key record not found', 404);

      await db
        .prepare(
          'UPDATE church_song_singer_keys SET times_sung = times_sung + 1, last_sung_at = ?, updated_at = ? WHERE id = ?',
        )
        .bind(sungDate, now, keyId)
        .run();

      return db.prepare('SELECT * FROM church_song_singer_keys WHERE id = ?').bind(keyId).first<SingerKeyRow>();
    }

    default:
      throw new RpcHttpError(`Unknown RPC: ${fn}`, 404);
  }
}
