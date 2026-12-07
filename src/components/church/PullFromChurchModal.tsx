import { useEffect, useMemo, useState } from 'react';
import { Download, GitBranch, Search, X } from 'lucide-react';
import { SelectField } from '../ui/SelectField';
import {
  db,
  type LocalChurchSinger,
  type LocalChurchSong,
  type LocalSingerSongKey,
} from '../../db/dexie';
import { pullChurchSongToSongbank, refreshChurchSnapshot } from '../../lib/churchApi';
import { getStageName } from '../../lib/deviceIdentity';

interface PullFromChurchModalProps {
  isOpen: boolean;
  churchId: string;
  targetSongbankId: string;
  onClose: () => void;
  onImported: () => void;
}

export function PullFromChurchModal({
  isOpen,
  churchId,
  targetSongbankId,
  onClose,
  onImported,
}: PullFromChurchModalProps) {
  const [songs, setSongs] = useState<LocalChurchSong[]>([]);
  const [singers, setSingers] = useState<LocalChurchSinger[]>([]);
  const [keys, setKeys] = useState<LocalSingerSongKey[]>([]);
  const [selectedKeyBySong, setSelectedKeyBySong] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [busySongId, setBusySongId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !churchId) return;

    const load = async () => {
      const [sRows, sgRows, kRows] = await Promise.all([
        db.churchSongs.where('churchId').equals(churchId).sortBy('title'),
        db.churchSingers.where('churchId').equals(churchId).toArray(),
        db.singerSongKeys.where('churchId').equals(churchId).toArray(),
      ]);
      setSongs(sRows);
      setSingers(sgRows);
      setKeys(kRows);
    };

    void load();
    void refreshChurchSnapshot(churchId).then((res) => {
      if (res) void load();
    });
  }, [isOpen, churchId]);

  const singerMap = useMemo(() => new Map(singers.map((s) => [s.id, s])), [singers]);

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.defaultKey.toLowerCase().includes(q) ||
        (s.versionLabel ?? '').toLowerCase().includes(q),
    );
  }, [songs, search]);

  if (!isOpen) return null;

  async function handleImport(song: LocalChurchSong) {
    setBusySongId(song.id);
    try {
      await pullChurchSongToSongbank({
        churchId,
        churchSongId: song.id,
        targetSongbankId,
        singerKeyId: selectedKeyBySong[song.id] || undefined,
        addedByName: getStageName() || 'Leader',
      });
      onImported();
    } finally {
      setBusySongId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pull-church-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pull-church-title" className="text-lg font-bold text-zinc-50">
              Import from Organization Repo
            </h2>
            <p className="text-xs text-zinc-400">
              Choose a master song and optionally pick a singer&apos;s key to pre-transpose it on
              import.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Organization master songs..."
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100"
          />
        </div>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {filteredSongs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-800 py-10 text-center text-xs text-zinc-500">
              No master songs in this Organization yet.
            </p>
          ) : (
            filteredSongs.map((song) => {
              const songKeys = keys.filter((k) => k.churchSongId === song.id);
              const selectedKeyId = selectedKeyBySong[song.id] ?? '';

              return (
                <div
                  key={song.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-zinc-100">
                        {song.title}
                      </span>
                      {song.versionLabel && (
                        <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                          <GitBranch className="h-3 w-3" />
                          {song.versionLabel}
                        </span>
                      )}
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                        {song.defaultKey}
                      </span>
                    </div>
                    {song.artist && <p className="text-xs text-zinc-500">{song.artist}</p>}
                  </div>

                  <div className="flex items-center gap-2">
                    <SelectField
                      ariaLabel={`Select singer key for ${song.title}`}
                      value={selectedKeyId}
                      size="sm"
                      menuMinWidth={190}
                      className="min-w-[160px]"
                      options={[
                        { value: '', label: `Default (${song.defaultKey})` },
                        ...songKeys.map((k) => {
                          const singer = singerMap.get(k.singerId);
                          return {
                            value: k.id,
                            label: `${singer?.name ?? 'Singer'} (${k.preferredKey})`,
                          };
                        }),
                      ]}
                      onChange={(val) =>
                        setSelectedKeyBySong((prev) => ({
                          ...prev,
                          [song.id]: val,
                        }))
                      }
                    />

                    <button
                      type="button"
                      disabled={busySongId === song.id}
                      onClick={() => void handleImport(song)}
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {busySongId === song.id ? 'Importing...' : 'Import'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
