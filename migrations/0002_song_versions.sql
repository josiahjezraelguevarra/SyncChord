-- Add song versioning / arrangement labels to Songbank songs and Church master songs
ALTER TABLE songs ADD COLUMN version_label TEXT NOT NULL DEFAULT '';
ALTER TABLE church_songs ADD COLUMN version_label TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_songs_songbank_title_version
  ON songs (songbank_id, title, version_label);

CREATE INDEX IF NOT EXISTS idx_church_songs_title_version
  ON church_songs (church_id, title, version_label);
