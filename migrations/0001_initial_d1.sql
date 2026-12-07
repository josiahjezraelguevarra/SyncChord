-- SyncChord All-Cloudflare D1 (SQLite) Schema
-- Covers Churches, Centralized Master Songs, Singer Keys, Songbanks, Setlists & Device Permissions

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS churches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  admin_code TEXT NOT NULL UNIQUE,
  leader_code TEXT NOT NULL UNIQUE,
  member_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS church_devices (
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  member_id TEXT NOT NULL UNIQUE,
  stage_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'leader', 'member')),
  last_seen TEXT NOT NULL,
  PRIMARY KEY (church_id, device_id)
);

CREATE TABLE IF NOT EXISTS church_singers (
  id TEXT PRIMARY KEY,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  vocal_tag TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_church_singers_unique_name
  ON church_singers (church_id, lower(trim(name)));

CREATE TABLE IF NOT EXISTS church_songs (
  id TEXT PRIMARY KEY,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  default_key TEXT NOT NULL DEFAULT 'C',
  tempo_bpm INTEGER NOT NULL DEFAULT 120 CHECK (tempo_bpm BETWEEN 20 AND 300),
  chordpro_content TEXT NOT NULL DEFAULT '',
  added_by_name TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_church_songs_title
  ON church_songs (church_id, title);

CREATE TABLE IF NOT EXISTS church_song_singer_keys (
  id TEXT PRIMARY KEY,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  church_song_id TEXT NOT NULL REFERENCES church_songs(id) ON DELETE CASCADE,
  singer_id TEXT NOT NULL REFERENCES church_singers(id) ON DELETE CASCADE,
  preferred_key TEXT NOT NULL,
  capo_fret INTEGER NOT NULL DEFAULT 0 CHECK (capo_fret BETWEEN 0 AND 11),
  notes TEXT NOT NULL DEFAULT '',
  last_sung_at TEXT,
  times_sung INTEGER NOT NULL DEFAULT 0 CHECK (times_sung >= 0),
  updated_at TEXT NOT NULL,
  UNIQUE (church_song_id, singer_id)
);

CREATE INDEX IF NOT EXISTS idx_singer_keys_church_song
  ON church_song_singer_keys (church_id, church_song_id);

CREATE INDEX IF NOT EXISTS idx_singer_keys_singer
  ON church_song_singer_keys (church_id, singer_id);

CREATE TABLE IF NOT EXISTS songbanks (
  id TEXT PRIMARY KEY,
  church_id TEXT REFERENCES churches(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  md_master_code TEXT NOT NULL UNIQUE,
  collab_code TEXT NOT NULL UNIQUE,
  view_code TEXT NOT NULL UNIQUE,
  realtime_topic TEXT NOT NULL UNIQUE,
  is_public_repo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_songbanks_church
  ON songbanks (church_id);

CREATE TABLE IF NOT EXISTS songbank_devices (
  songbank_id TEXT NOT NULL REFERENCES songbanks(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  member_id TEXT NOT NULL UNIQUE,
  stage_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('md', 'collaborator', 'viewer')),
  can_add_songs INTEGER NOT NULL DEFAULT 0,
  can_edit_songs INTEGER NOT NULL DEFAULT 0,
  can_transpose_live INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL,
  PRIMARY KEY (songbank_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_songbank_devices_songbank
  ON songbank_devices (songbank_id);

CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  songbank_id TEXT NOT NULL REFERENCES songbanks(id) ON DELETE CASCADE,
  added_by_name TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  original_key TEXT NOT NULL DEFAULT 'C',
  tempo_bpm INTEGER NOT NULL DEFAULT 120 CHECK (tempo_bpm BETWEEN 20 AND 300),
  chordpro_content TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_songs_songbank_title
  ON songs (songbank_id, title);

CREATE TABLE IF NOT EXISTS setlists (
  id TEXT PRIMARY KEY,
  songbank_id TEXT NOT NULL REFERENCES songbanks(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  gig_date TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_setlists_songbank_updated
  ON setlists (songbank_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS setlist_items (
  setlist_id TEXT NOT NULL REFERENCES setlists(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  override_key TEXT,
  notes TEXT,
  PRIMARY KEY (setlist_id, position)
);
