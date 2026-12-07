import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Code2, Hand, Save } from 'lucide-react';
import { RawChordProEditor } from '../components/editor/RawChordProEditor';
import { TapToDropEditor } from '../components/editor/TapToDropEditor';
import { db } from '../db/dexie';
import { saveSongLocalFirst } from '../lib/api';
import { ALL_KEYS } from '../lib/chordEngine';
import { getStageName } from '../lib/deviceIdentity';

type EditorMode = 'tap' | 'raw';

export function SongEditorPage() {
  const { songbankId, songId } = useParams<{ songbankId: string; songId?: string }>();
  const navigate = useNavigate();

  const [mode, setMode] = useState<EditorMode>('raw');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [originalKey, setOriginalKey] = useState('G');
  const [previewKey, setPreviewKey] = useState('G');
  const [tempoBpm, setTempoBpm] = useState(120);
  const [chordproContent, setChordproContent] = useState('');
  const [loading, setLoading] = useState(Boolean(songId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!songId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    db.songs
      .get(songId)
      .then((existing) => {
        if (cancelled) return;
        if (!existing) {
          setError('Song not found in local cache.');
        } else {
          setTitle(existing.title);
          setArtist(existing.artist);
          setOriginalKey(existing.originalKey || 'C');
          setPreviewKey(existing.originalKey || 'C');
          setTempoBpm(existing.tempoBpm || 120);
          setChordproContent(existing.chordproContent);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [songId]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!songbankId || saving) {
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await saveSongLocalFirst({
        songbankId,
        songId,
        title,
        artist,
        originalKey,
        tempoBpm,
        chordproContent,
        addedByName: getStageName() || 'Musician',
      });
      navigate(`/bank/${songbankId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save song.');
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 text-sm text-zinc-400">
        Loading song editor...
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <form onSubmit={handleSave} className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <Link
              to={`/bank/${songbankId ?? ''}`}
              className="rounded-xl bg-zinc-900 p-2 text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800"
              aria-label="Back to Songbank"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-50">
                {songId ? 'Edit Song' : 'Add New Song'}
              </h1>
              <p className="text-xs text-zinc-400">
                Saves immediately offline and syncs when connected.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-zinc-900 p-1 ring-1 ring-zinc-800">
              <button
                type="button"
                onClick={() => setMode('tap')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'tap' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                Tap-to-Drop
              </button>
              <button
                type="button"
                onClick={() => setMode('raw')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'raw' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Raw ChordPro
              </button>
            </div>

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Song'}
            </button>
          </div>
        </header>

        {error && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        {/* Metadata Bar */}
        <section className="grid gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label
              htmlFor="song-title"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Title
            </label>
            <input
              id="song-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Goodness of God"
              className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-50 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="song-artist"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Artist
            </label>
            <input
              id="song-artist"
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Bethel Music"
              className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-50 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="song-key"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Original Key
            </label>
            <select
              id="song-key"
              value={originalKey}
              onChange={(e) => {
                setOriginalKey(e.target.value);
                setPreviewKey(e.target.value);
              }}
              className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-semibold text-amber-300 focus:border-amber-400 focus:outline-none"
            >
              {ALL_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="song-bpm"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Tempo (BPM)
            </label>
            <input
              id="song-bpm"
              type="number"
              min={20}
              max={300}
              value={tempoBpm}
              onChange={(e) => setTempoBpm(Number(e.target.value) || 120)}
              className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-50 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </section>

        {mode === 'raw' && (
          <div className="flex items-center justify-end gap-2 text-xs text-zinc-400">
            <label htmlFor="preview-transpose-key">Preview Transposed Key:</label>
            <select
              id="preview-transpose-key"
              value={previewKey}
              onChange={(e) => setPreviewKey(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300"
            >
              {ALL_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'tap' ? (
          <TapToDropEditor
            value={chordproContent}
            originalKey={originalKey}
            onChange={setChordproContent}
          />
        ) : (
          <RawChordProEditor
            value={chordproContent}
            originalKey={originalKey}
            previewKey={previewKey}
            onChange={setChordproContent}
          />
        )}
      </form>
    </main>
  );
}
