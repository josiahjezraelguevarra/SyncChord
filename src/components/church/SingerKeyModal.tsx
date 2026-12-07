import { useEffect, useId, useState } from 'react';
import { Mic, Save, Trash2, X } from 'lucide-react';
import type { LocalChurchSinger, LocalChurchSong, LocalSingerSongKey } from '../../db/dexie';
import { ALL_KEYS, calculateCapo } from '../../lib/chordEngine';
import {
  deleteSingerSongKeyLocalFirst,
  saveSingerSongKeyLocalFirst,
} from '../../lib/churchApi';

interface SingerKeyModalProps {
  isOpen: boolean;
  churchId: string;
  song: LocalChurchSong | null;
  singers: LocalChurchSinger[];
  editingKey?: LocalSingerSongKey | null;
  onClose: () => void;
  onSaved: () => void;
}

export function SingerKeyModal({
  isOpen,
  churchId,
  song,
  singers,
  editingKey,
  onClose,
  onSaved,
}: SingerKeyModalProps) {
  const datalistId = useId();
  const [singerName, setSingerName] = useState('');
  const [vocalTag, setVocalTag] = useState('');
  const [preferredKey, setPreferredKey] = useState('G');
  const [capoFret, setCapoFret] = useState(0);
  const [notes, setNotes] = useState('');
  const [lastSungAt, setLastSungAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !song) return;
    if (editingKey) {
      const singer = singers.find((s) => s.id === editingKey.singerId);
      setSingerName(singer?.name ?? '');
      setVocalTag(singer?.vocalTag ?? '');
      setPreferredKey(editingKey.preferredKey);
      setCapoFret(editingKey.capoFret);
      setNotes(editingKey.notes);
      setLastSungAt(editingKey.lastSungAt ?? '');
    } else {
      setSingerName('');
      setVocalTag('');
      setPreferredKey(song.defaultKey || 'C');
      setCapoFret(0);
      setNotes('');
      setLastSungAt('');
    }
    setError(null);
  }, [isOpen, song, editingKey, singers]);

  if (!isOpen || !song) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!song || saving) return;
    setError(null);
    setSaving(true);
    try {
      await saveSingerSongKeyLocalFirst({
        churchId,
        churchSongId: song.id,
        singerName,
        vocalTag,
        keyId: editingKey?.id,
        preferredKey,
        capoFret,
        notes,
        lastSungAt: lastSungAt || undefined,
      });
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save singer key.');
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingKey || saving) return;
    setSaving(true);
    try {
      await deleteSingerSongKeyLocalFirst({ churchId, keyId: editingKey.id });
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="singer-key-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mic className="h-5 w-5 text-amber-400" />
            <div>
              <h2 id="singer-key-modal-title" className="text-lg font-bold text-zinc-50">
                {editingKey ? 'Edit Singer Key' : 'Add Singer Key'}
              </h2>
              <p className="text-xs text-zinc-400">
                {song.title} (Default: {song.defaultKey})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close singer key modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="singer-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
            >
              Singer Name (picks existing or creates new)
            </label>
            <input
              id="singer-name-input"
              list={datalistId}
              type="text"
              required
              value={singerName}
              onChange={(e) => {
                const val = e.target.value;
                setSingerName(val);
                const match = singers.find(
                  (s) => s.name.toLowerCase() === val.trim().toLowerCase(),
                );
                if (match?.vocalTag) setVocalTag(match.vocalTag);
              }}
              placeholder="e.g. Grace, Mark"
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-amber-400 focus:outline-none"
            />
            <datalist id={datalistId}>
              {singers.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
            {singers.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {singers.slice(0, 8).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSingerName(s.name);
                      setVocalTag(s.vocalTag);
                    }}
                    className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-zinc-700"
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="singer-key-select"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
              >
                Preferred Key
              </label>
              <select
                id="singer-key-select"
                value={preferredKey}
                onChange={(e) => setPreferredKey(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-bold text-amber-300"
              >
                {ALL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="singer-capo-select"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Capo (Optional)
              </label>
              <select
                id="singer-capo-select"
                value={capoFret}
                onChange={(e) => setCapoFret(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
              >
                <option value={0}>No Capo</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((fret) => {
                  const info = calculateCapo(preferredKey, fret);
                  return (
                    <option key={fret} value={fret}>
                      Capo {fret} (Play {info.playedKey})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="singer-vocal-tag"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Vocal Role (Optional)
              </label>
              <input
                id="singer-vocal-tag"
                type="text"
                value={vocalTag}
                onChange={(e) => setVocalTag(e.target.value)}
                placeholder="e.g. Lead, Alto"
                className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-50"
              />
            </div>

            <div>
              <label
                htmlFor="singer-last-sung"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Last Sung Date
              </label>
              <input
                id="singer-last-sung"
                type="date"
                value={lastSungAt}
                onChange={(e) => setLastSungAt(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="singer-notes-input"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              Vocal / Arrangement Notes
            </label>
            <input
              id="singer-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Soft piano intro, modulates +1 on final chorus"
              className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {editingKey ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !singerName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Key'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
