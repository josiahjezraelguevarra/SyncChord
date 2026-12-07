import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2, X } from 'lucide-react';
import type { LocalSetlist, LocalSong, SetlistItem } from '../../db/dexie';
import { saveSetlistLocalFirst } from '../../lib/api';
import { ALL_KEYS } from '../../lib/chordEngine';
import { SelectField } from '../ui/SelectField';

interface SetlistBuilderProps {
  isOpen: boolean;
  songbankId: string;
  songs: LocalSong[];
  editingSetlist?: LocalSetlist | null;
  onClose: () => void;
  onSaved: () => void;
}

export function SetlistBuilder({
  isOpen,
  songbankId,
  songs,
  editingSetlist,
  onClose,
  onSaved,
}: SetlistBuilderProps) {
  const [name, setName] = useState('');
  const [gigDate, setGigDate] = useState('');
  const [items, setItems] = useState<SetlistItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(editingSetlist?.name ?? '');
    setGigDate(editingSetlist?.gigDate ?? '');
    setItems(editingSetlist?.items ? [...editingSetlist.items] : []);
    setError(null);
  }, [isOpen, editingSetlist]);

  if (!isOpen) {
    return null;
  }

  const songMap = new Map(songs.map((s) => [s.id, s]));

  function addSongToSet(song: LocalSong) {
    setItems((prev) => [
      ...prev,
      {
        position: prev.length,
        songId: song.id,
        overrideKey: undefined,
        notes: '',
      },
    ]);
  }

  function moveItem(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setItems(copy.map((it, idx) => ({ ...it, position: idx })));
  }

  function removeItem(index: number) {
    setItems((prev) =>
      prev.filter((_, i) => i !== index).map((it, idx) => ({ ...it, position: idx })),
    );
  }

  function updateItem(index: number, patch: Partial<SetlistItem>) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await saveSetlistLocalFirst({
        songbankId,
        setlistId: editingSetlist?.id,
        name,
        gigDate: gigDate || undefined,
        items,
      });
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save setlist.');
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setlist-builder-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="setlist-builder-title" className="text-lg font-bold text-zinc-50">
              {editingSetlist ? 'Edit Setlist' : 'New Gig Setlist'}
            </h2>
            <p className="text-xs text-zinc-400">
              Arrange songs in order and optionally override keys for this gig.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="setlist-name"
                className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Setlist Name
              </label>
              <input
                id="setlist-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sunday 9AM Service"
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setlist-date"
                className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Gig Date (Optional)
              </label>
              <input
                id="setlist-date"
                type="date"
                value={gigDate}
                onChange={(e) => setGigDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-50 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Ordered Setlist Items */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Set Order ({items.length})
            </h3>
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-800 py-5 text-center text-xs text-zinc-500">
                Add songs from the bank list below.
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((item, idx) => {
                  const song = songMap.get(item.songId);
                  return (
                    <li
                      key={`${item.songId}-${idx}`}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3"
                    >
                      <span className="w-6 text-center font-mono text-xs font-bold text-amber-400">
                        {idx + 1}.
                      </span>
                      <div className="min-w-[140px] flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-zinc-100">
                            {song?.title ?? 'Missing Song'}
                          </span>
                          {song?.versionLabel && (
                            <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                              {song.versionLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Orig: {song?.originalKey ?? 'C'}
                        </div>
                      </div>

                      <SelectField
                        ariaLabel={`Key override for ${song?.title ?? 'song'}`}
                        value={item.overrideKey ?? ''}
                        size="sm"
                        tone="accent"
                        menuMinWidth={130}
                        className="w-32"
                        options={[
                          { value: '', label: `Orig (${song?.originalKey ?? 'C'})` },
                          ...ALL_KEYS.map((k) => ({ value: k, label: `Key: ${k}` })),
                        ]}
                        onChange={(val) =>
                          updateItem(idx, { overrideKey: val || undefined })
                        }
                      />

                      <input
                        type="text"
                        value={item.notes ?? ''}
                        onChange={(e) => updateItem(idx, { notes: e.target.value })}
                        placeholder="Cue / notes"
                        className="w-28 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 placeholder:text-zinc-600"
                      />

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move up"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === items.length - 1}
                          aria-label="Move down"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          aria-label="Remove from setlist"
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Available Songs Picker */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Add Songs from Bank
            </h3>
            {songs.length === 0 ? (
              <p className="text-xs text-zinc-500">Add songs to this Songbank first.</p>
            ) : (
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                {songs.map((song) => (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() => addSongToSet(song)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-amber-400/50 hover:text-amber-200"
                  >
                    <Plus className="h-3 w-3 text-amber-400" />
                    {song.title}
                    {song.versionLabel && (
                      <span className="rounded bg-violet-500/15 px-1 text-[10px] text-violet-300">
                        {song.versionLabel}
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-zinc-400">
                      ({song.originalKey})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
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
              disabled={saving || !name.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Setlist'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
