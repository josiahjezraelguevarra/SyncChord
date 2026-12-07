import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Code2, GitBranch, Hand, Save } from 'lucide-react';
import { RawChordProEditor } from '../components/editor/RawChordProEditor';
import { TapToDropEditor } from '../components/editor/TapToDropEditor';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { SelectField } from '../components/ui/SelectField';
import { db } from '../db/dexie';
import { ALL_KEYS, type DetectedSongMetadata } from '../lib/chordEngine';
import { saveChurchSongLocalFirst } from '../lib/churchApi';
import { getStageName } from '../lib/deviceIdentity';
import { VERSION_PRESETS } from '../lib/songGrouping';

type EditorMode = 'tap' | 'raw';
const KEY_OPTIONS = ALL_KEYS.map((k) => ({ value: k, label: k }));

export function ChurchSongEditorPage() {
  const { churchId = '', songId } = useParams<{ churchId: string; songId?: string }>();
  const [searchParams] = useSearchParams();
  const fromVersionOf = searchParams.get('fromVersionOf') ?? '';
  const navigate = useNavigate();
  const versionInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<EditorMode>('raw');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [loadedVersionLabel, setLoadedVersionLabel] = useState('');
  const [sourceVersionInfo, setSourceVersionInfo] = useState<string | null>(null);
  const [defaultKey, setDefaultKey] = useState('G');
  const [previewKey, setPreviewKey] = useState('G');
  const [tempoBpm, setTempoBpm] = useState(120);
  const [chordproContent, setChordproContent] = useState('');
  const [loading, setLoading] = useState(Boolean(songId || fromVersionOf));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!songId && !fromVersionOf) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const targetId = songId || fromVersionOf;
    db.churchSongs
      .get(targetId)
      .then((existing) => {
        if (cancelled) return;
        if (!existing) {
          setError('Master song not found in local cache.');
        } else {
          setTitle(existing.title);
          setArtist(existing.artist);
          setDefaultKey(existing.defaultKey || 'C');
          setPreviewKey(existing.defaultKey || 'C');
          setTempoBpm(existing.tempoBpm || 120);
          setChordproContent(existing.chordproContent);
          if (songId) {
            const existingVersion = existing.versionLabel ?? '';
            setVersionLabel(existingVersion);
            setLoadedVersionLabel(existingVersion);
            setSourceVersionInfo(null);
          } else {
            setVersionLabel('');
            setLoadedVersionLabel('');
            setSourceVersionInfo(
              existing.versionLabel
                ? `${existing.title} (${existing.versionLabel})`
                : existing.title,
            );
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [songId, fromVersionOf]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!churchId || saving) return;
    setError(null);
    setSaving(true);
    try {
      await saveChurchSongLocalFirst({
        churchId,
        songId,
        title,
        artist,
        versionLabel,
        defaultKey,
        tempoBpm,
        chordproContent,
        addedByName: getStageName() || 'Leader',
      });
      navigate(`/org/${churchId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save master song.');
      setSaving(false);
    }
  }

  async function handleSaveAsNewVersion() {
    if (!churchId || saving) return;
    const cleanNext = versionLabel.trim();
    const cleanOrig = loadedVersionLabel.trim();
    if (!cleanNext || cleanNext.toLowerCase() === cleanOrig.toLowerCase()) {
      setError(
        'Enter a distinct Version / Arrangement name (e.g. Acoustic, Live, v2) to save as a new version.',
      );
      versionInputRef.current?.focus();
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await saveChurchSongLocalFirst({
        churchId,
        title,
        artist,
        versionLabel: cleanNext,
        defaultKey,
        tempoBpm,
        chordproContent,
        addedByName: getStageName() || 'Leader',
      });
      navigate(`/org/${churchId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save new master song version.');
      setSaving(false);
    }
  }

  if (loading) {
    return <PageSkeleton variant="editor" label="Loading Organization song editor..." />;
  }

  function handleMetadataDetected(meta: DetectedSongMetadata) {
    if (meta.title && !title.trim()) {
      setTitle(meta.title);
    }
    if (meta.artist && !artist.trim()) {
      setArtist(meta.artist);
    }
    if (meta.key && ALL_KEYS.includes(meta.key as (typeof ALL_KEYS)[number])) {
      setDefaultKey(meta.key);
      setPreviewKey(meta.key);
    }
    if (meta.tempoBpm) {
      setTempoBpm(meta.tempoBpm);
    }
  }

  return (
    <main className="safe-pb mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6">
      <form onSubmit={handleSave} className="space-y-5">
        <header className="safe-pt sticky top-0 z-20 -mx-4 flex flex-col gap-3 border-b border-zinc-800/90 bg-zinc-950/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:bg-transparent sm:px-0 sm:py-0 sm:pb-4 sm:backdrop-blur-none">
          <div className="flex items-center gap-3">
            <Link
              to={`/org/${churchId}`}
              className="inline-flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl bg-zinc-900 p-2 text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800"
              aria-label="Back to Organization Hub"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-zinc-50">
                {songId ? 'Edit Organization Master Song' : 'Add Organization Master Song'}
              </h1>
              <p className="truncate text-xs text-zinc-400">
                Centralized chart in your Organization repository—track singer keys on the hub.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="grid w-full grid-cols-2 rounded-xl bg-zinc-900 p-1 ring-1 ring-zinc-800 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => setMode('tap')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:min-h-[32px] ${
                  mode === 'tap' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                Tap-to-Drop
              </button>
              <button
                type="button"
                onClick={() => setMode('raw')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:min-h-[32px] ${
                  mode === 'raw' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Raw ChordPro
              </button>
            </div>

            {songId && (
              <button
                type="button"
                disabled={saving || !title.trim()}
                onClick={() => void handleSaveAsNewVersion()}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Save as New Version
              </button>
            )}

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 sm:flex-none"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Master Song'}
            </button>
          </div>
        </header>

        {sourceVersionInfo && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <GitBranch className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Creating a new arrangement/version based on{' '}
              <strong className="text-amber-100">{sourceVersionInfo}</strong>. Enter a version label
              below before saving.
            </span>
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        <section className="grid gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label
              htmlFor="church-song-title"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Title
            </label>
            <input
              id="church-song-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Goodness of God"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-50 focus:border-amber-400 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="church-song-artist"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Artist / Writer
            </label>
            <input
              id="church-song-artist"
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Bethel Music"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-50 focus:border-amber-400 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="church-song-key"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Default Key
            </label>
            <SelectField
              id="church-song-key"
              value={defaultKey}
              options={KEY_OPTIONS}
              tone="accent"
              className="mt-1"
              menuMinWidth={100}
              onChange={(val) => {
                setDefaultKey(val);
                setPreviewKey(val);
              }}
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="church-song-bpm"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Tempo (BPM)
            </label>
            <input
              id="church-song-bpm"
              type="number"
              min={20}
              max={300}
              value={tempoBpm}
              onChange={(e) => setTempoBpm(Number(e.target.value) || 120)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-50 focus:border-amber-400 focus:outline-none sm:text-sm"
            />
          </div>

          <div className="sm:col-span-12">
            <label
              htmlFor="church-song-version"
              className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
            >
              Version / Arrangement (Optional — e.g. Original, Acoustic, Youth Cut)
            </label>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                ref={versionInputRef}
                id="church-song-version"
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="e.g. Acoustic, Extended Bridge, Bilingual"
                className="min-h-[44px] w-full flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-50 focus:border-amber-400 focus:outline-none sm:min-w-[220px] sm:text-sm"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {VERSION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVersionLabel(preset)}
                    className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      versionLabel.trim().toLowerCase() === preset.toLowerCase()
                        ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
                        : 'bg-zinc-950 text-zinc-400 ring-1 ring-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {mode === 'raw' && (
          <div className="flex items-center justify-end gap-2 text-xs text-zinc-400">
            <label htmlFor="church-preview-key">Preview Transposed Key:</label>
            <SelectField
              id="church-preview-key"
              value={previewKey}
              options={KEY_OPTIONS}
              size="sm"
              tone="accent"
              menuMinWidth={96}
              className="w-24"
              onChange={setPreviewKey}
            />
          </div>
        )}

        {mode === 'tap' ? (
          <TapToDropEditor
            value={chordproContent}
            originalKey={defaultKey}
            onChange={setChordproContent}
            onMetadataDetected={handleMetadataDetected}
          />
        ) : (
          <RawChordProEditor
            value={chordproContent}
            originalKey={defaultKey}
            previewKey={previewKey}
            onChange={setChordproContent}
            onMetadataDetected={handleMetadataDetected}
          />
        )}
      </form>
    </main>
  );
}
