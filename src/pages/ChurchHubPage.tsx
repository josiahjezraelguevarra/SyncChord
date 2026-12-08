import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  FolderPlus,
  GitBranch,
  Mic,
  Music,
  Plus,
  QrCode,
  Search,
  Send,
  Share2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ChurchShareCodesModal } from '../components/church/ChurchShareCodesModal';
import { SingerKeyModal } from '../components/church/SingerKeyModal';
import { ModalSheet } from '../components/ui/ModalSheet';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { SelectField } from '../components/ui/SelectField';
import {
  db,
  type LocalChurch,
  type LocalChurchMembership,
  type LocalChurchSinger,
  type LocalChurchSong,
  type LocalSingerSongKey,
  type LocalSongbank,
} from '../db/dexie';
import { calculateCapo } from '../lib/chordEngine';
import {
  createChurchSongbankLocalFirst,
  deleteChurchSingerLocalFirst,
  deleteChurchSongLocalFirst,
  logChurchSongSungLocalFirst,
  openChurchSongbankLocalFirst,
  pullChurchSongToSongbank,
  refreshChurchSnapshot,
  saveChurchSingerLocalFirst,
} from '../lib/churchApi';
import { getStageName } from '../lib/deviceIdentity';
import { createOrganizationBundleFile, shareOrDownloadBundleFile } from '../lib/offlineBundle';
import { formatVersionBadge, groupSongsByTitle } from '../lib/songGrouping';

type HubTab = 'songs' | 'singers' | 'songbanks';

export function ChurchHubPage() {
  const { churchId = '' } = useParams<{ churchId: string }>();
  const navigate = useNavigate();

  const [church, setChurch] = useState<LocalChurch | null>(null);
  const [membership, setMembership] = useState<LocalChurchMembership | null>(null);
  const [singers, setSingers] = useState<LocalChurchSinger[]>([]);
  const [songs, setSongs] = useState<LocalChurchSong[]>([]);
  const [singerKeys, setSingerKeys] = useState<LocalSingerSongKey[]>([]);
  const [songbanks, setSongbanks] = useState<LocalSongbank[]>([]);
  const [songCountByBank, setSongCountByBank] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<HubTab>('songs');
  const [searchQuery, setSearchQuery] = useState('');
  const [singerFilterId, setSingerFilterId] = useState('');
  const [selectedSingerId, setSelectedSingerId] = useState<string>('');

  const [showShareModal, setShowShareModal] = useState(false);
  const [keyModalSong, setKeyModalSong] = useState<LocalChurchSong | null>(null);
  const [editingKey, setEditingKey] = useState<LocalSingerSongKey | null>(null);

  // Quick Add Singer state (Singers tab)
  const [newSingerName, setNewSingerName] = useState('');
  const [newSingerTag, setNewSingerTag] = useState('');

  // Quick Create Church Songbank state (Songbanks tab)
  const [newBankName, setNewBankName] = useState('');
  const [creatingBank, setCreatingBank] = useState(false);

  // Send to Songbank target picker
  const [sendTarget, setSendTarget] = useState<{
    song: LocalChurchSong;
    singerKeyId?: string;
    label: string;
  } | null>(null);
  const [selectedDestBankId, setSelectedDestBankId] = useState('');
  const [sharingBundle, setSharingBundle] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const repertoireRef = useRef<HTMLDivElement | null>(null);

  const loadChurchData = useCallback(async () => {
    if (!churchId) return;
    const [ch, mem, singerRows, songRows, keyRows, bankRows, allBankSongs] = await Promise.all([
      db.churches.get(churchId),
      db.churchMemberships.get(churchId),
      db.churchSingers.where('churchId').equals(churchId).sortBy('name'),
      db.churchSongs.where('churchId').equals(churchId).sortBy('title'),
      db.singerSongKeys.where('churchId').equals(churchId).toArray(),
      db.songbanks.where('churchId').equals(churchId).toArray(),
      db.songs.toArray(),
    ]);

    setChurch(ch ?? null);
    setMembership(mem ?? null);
    setSingers(singerRows);
    setSongs(songRows);
    setSingerKeys(keyRows);
    const sortedBanks = bankRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setSongbanks(sortedBanks);
    if (sortedBanks.length > 0 && !selectedDestBankId) {
      setSelectedDestBankId(sortedBanks[0].id);
    }

    const counts: Record<string, number> = {};
    for (const s of allBankSongs) {
      counts[s.songbankId] = (counts[s.songbankId] ?? 0) + 1;
    }
    setSongCountByBank(counts);

    if (!selectedSingerId && singerRows.length > 0) {
      setSelectedSingerId(singerRows[0].id);
    }
    setLoading(false);
  }, [churchId, selectedDestBankId, selectedSingerId]);

  useEffect(() => {
    void loadChurchData();
    if (churchId) {
      void refreshChurchSnapshot(churchId).then((res) => {
        if (res) void loadChurchData();
      });
    }
  }, [churchId, loadChurchData]);

  const singerMap = useMemo(() => new Map(singers.map((s) => [s.id, s])), [singers]);
  const songMap = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);

  const keysBySong = useMemo(() => {
    const map = new Map<string, LocalSingerSongKey[]>();
    for (const k of singerKeys) {
      const list = map.get(k.churchSongId) ?? [];
      list.push(k);
      map.set(k.churchSongId, list);
    }
    return map;
  }, [singerKeys]);

  const keysBySinger = useMemo(() => {
    const map = new Map<string, LocalSingerSongKey[]>();
    for (const k of singerKeys) {
      const list = map.get(k.singerId) ?? [];
      list.push(k);
      map.set(k.singerId, list);
    }
    return map;
  }, [singerKeys]);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return songs.filter((song) => {
      const songKeys = keysBySong.get(song.id) ?? [];
      if (singerFilterId && !songKeys.some((k) => k.singerId === singerFilterId)) {
        return false;
      }
      if (!q) return true;
      const singerNamesMatch = songKeys.some((k) =>
        (singerMap.get(k.singerId)?.name ?? '').toLowerCase().includes(q),
      );
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.defaultKey.toLowerCase().includes(q) ||
        (song.versionLabel ?? '').toLowerCase().includes(q) ||
        singerNamesMatch
      );
    });
  }, [songs, searchQuery, singerFilterId, keysBySong, singerMap]);

  const groupedSongs = useMemo(() => groupSongsByTitle(filteredSongs), [filteredSongs]);

  const singerFilterOptions = useMemo(
    () => [
      { value: '', label: 'All Singers' },
      ...singers.map((s) => ({
        value: s.id,
        label: `Singer: ${s.name}`,
        badge: s.vocalTag || undefined,
      })),
    ],
    [singers],
  );

  const songbankDestOptions = useMemo(
    () =>
      songbanks.map((b) => ({
        value: b.id,
        label: b.name,
        badge: b.viewCode,
      })),
    [songbanks],
  );

  function showToast(msg: string) {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2800);
  }

  if (loading) {
    return <PageSkeleton variant="hub" label="Loading Organization Song Repository..." />;
  }

  if (!church) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 px-6">
        <h1 className="text-xl font-bold text-zinc-50">Organization Not Cached Locally</h1>
        <p className="text-sm text-zinc-400">
          Return to your Workspace to join with an Organization code (ORG-, LEAD-, or TEAM-).
        </p>
        <Link
          to="/app"
          className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950"
        >
          Back to Workspace
        </Link>
      </main>
    );
  }

  const role = membership?.role ?? 'member';
  const canEdit = role === 'admin' || role === 'leader';

  async function handleLogSung(keyId: string) {
    await logChurchSongSungLocalFirst({ churchId, keyId });
    await loadChurchData();
    showToast('Logged sung today!');
  }

  async function handleDeleteSong(songId: string) {
    await deleteChurchSongLocalFirst({ churchId, songId });
    await loadChurchData();
  }

  async function handleAddSinger(e: React.FormEvent) {
    e.preventDefault();
    if (!newSingerName.trim()) return;
    const res = await saveChurchSingerLocalFirst({
      churchId,
      name: newSingerName,
      vocalTag: newSingerTag,
    });
    setNewSingerName('');
    setNewSingerTag('');
    setSelectedSingerId(res.singer.id);
    await loadChurchData();
  }

  async function handleDeleteSinger(singerId: string) {
    await deleteChurchSingerLocalFirst({ churchId, singerId });
    if (selectedSingerId === singerId) setSelectedSingerId('');
    await loadChurchData();
  }

  async function handleCreateChurchSongbank(e: React.FormEvent) {
    e.preventDefault();
    if (!newBankName.trim() || creatingBank) return;
    setCreatingBank(true);
    try {
      const res = await createChurchSongbankLocalFirst({
        churchId,
        name: newBankName,
        stageName: membership?.stageName || getStageName() || 'Leader',
      });
      setNewBankName('');
      await loadChurchData();
      navigate(`/bank/${res.songbank.id}`);
    } finally {
      setCreatingBank(false);
    }
  }

  async function handleOpenChurchSongbank(songbankId: string) {
    await openChurchSongbankLocalFirst({
      churchId,
      songbankId,
      stageName: membership?.stageName || getStageName() || 'Musician',
    });
    navigate(`/bank/${songbankId}`);
  }

  async function handleConfirmSendToSongbank(e: React.FormEvent) {
    e.preventDefault();
    if (!sendTarget || !selectedDestBankId) return;
    await pullChurchSongToSongbank({
      churchId,
      churchSongId: sendTarget.song.id,
      targetSongbankId: selectedDestBankId,
      singerKeyId: sendTarget.singerKeyId,
      addedByName: membership?.stageName || getStageName() || 'Leader',
    });
    const destName = songbanks.find((b) => b.id === selectedDestBankId)?.name ?? 'Songbank';
    setSendTarget(null);
    await loadChurchData();
    showToast(`Sent "${sendTarget.song.title}" (${sendTarget.label}) to ${destName}`);
  }

  async function handleShareOfflineOrgFile() {
    if (!church || sharingBundle) return;
    setSharingBundle(true);
    try {
      const file = await createOrganizationBundleFile(church.id, db);
      const outcome = await shareOrDownloadBundleFile(file, church.name);
      if (outcome === 'shared') {
        showToast('Shared offline Organization file!');
      } else if (outcome === 'downloaded') {
        showToast('Downloaded offline Organization file (.syncchord)');
      }
    } finally {
      setSharingBundle(false);
    }
  }

  const activeSinger = singers.find((s) => s.id === selectedSingerId) ?? null;
  const activeSingerKeys = activeSinger ? keysBySinger.get(activeSinger.id) ?? [] : [];

  return (
    <main className="safe-pt safe-pb mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/app"
            className="inline-flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl bg-zinc-900 p-2 text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800"
            aria-label="Back to Workspace"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Building2 className="h-5 w-5 shrink-0 text-amber-400" />
              <h1 className="truncate text-xl font-bold text-zinc-50">{church.name}</h1>
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                {role}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              {church.location ? `${church.location} · ` : ''}
              {songs.length} master song{songs.length === 1 ? '' : 's'} &middot; {singers.length}{' '}
              singer{singers.length === 1 ? '' : 's'} &middot; {songbanks.length} songbank
              {songbanks.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={sharingBundle}
            onClick={() => void handleShareOfflineOrgFile()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800 disabled:opacity-50"
          >
            <Share2 className="h-4 w-4 text-emerald-400" />
            {sharingBundle ? 'Preparing...' : 'Share Offline File'}
          </button>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
          >
            <QrCode className="h-4 w-4 text-amber-400" />
            Share Access Codes
          </button>
        </div>
      </header>

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="safe-mb animate-sc-sheet fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-2 rounded-2xl border border-emerald-500/40 bg-zinc-900/95 px-4 py-3 text-xs font-semibold text-emerald-200 shadow-2xl backdrop-blur-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-3 rounded-xl bg-zinc-900 p-1 ring-1 ring-zinc-800 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('songs')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition sm:min-h-[34px] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
              activeTab === 'songs' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Music className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Master Songs ({songs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('singers')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition sm:min-h-[34px] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
              activeTab === 'singers'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Mic className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Singers ({singers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('songbanks')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition sm:min-h-[34px] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
              activeTab === 'songbanks'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <FolderPlus className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Songbanks ({songbanks.length})</span>
          </button>
        </div>

        {activeTab === 'songs' && canEdit && (
          <Link
            to={`/org/${church.id}/song/new`}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            Add Master Song
          </Link>
        )}
      </div>

      {/* TAB 1: MASTER SONGS + SINGER KEYS */}
      {activeTab === 'songs' && (
        <section className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by song title, artist, key, or singer..."
                className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900/80 py-2.5 pl-10 pr-4 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none sm:text-sm"
              />
            </div>

            <SelectField
              ariaLabel="Filter by singer"
              value={singerFilterId}
              options={singerFilterOptions}
              onChange={setSingerFilterId}
            />
          </div>

          {filteredSongs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
              <p className="text-sm font-medium text-zinc-300">
                {songs.length === 0 ? 'No master songs yet' : 'No matching songs'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Add songs once here and record every singer&apos;s preferred key.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {groupedSongs.map((group) => {
                const isMulti = group.versions.length > 1;
                const primarySong = group.versions[0];

                const renderVersionBody = (song: LocalChurchSong, nested: boolean) => {
                  const sKeys = keysBySong.get(song.id) ?? [];
                  const totalSung = sKeys.reduce((sum, k) => sum + k.timesSung, 0);
                  const versionText = formatVersionBadge(song.versionLabel, 'Default');
                  const versionLabelTag = song.versionLabel
                    ? `${song.versionLabel} (${song.defaultKey})`
                    : `Default (${song.defaultKey})`;

                  return (
                    <div
                      key={song.id}
                      className={
                        nested
                          ? 'space-y-2.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-3.5'
                          : 'space-y-3'
                      }
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            {nested ? (
                              <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-2 py-0.5 text-xs font-semibold text-violet-300 ring-1 ring-violet-500/30">
                                <GitBranch className="h-3 w-3" />
                                {versionText}
                              </span>
                            ) : (
                              <>
                                <h2 className="text-base font-bold text-zinc-50">{song.title}</h2>
                                {song.versionLabel && (
                                  <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-300 ring-1 ring-violet-500/30">
                                    <GitBranch className="h-3 w-3" />
                                    {song.versionLabel}
                                  </span>
                                )}
                              </>
                            )}
                            <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                              Default: {song.defaultKey}
                            </span>
                            <span className="text-xs text-zinc-500">{song.tempoBpm} BPM</span>
                            {totalSung > 0 && (
                              <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                                Sung {totalSung}&times;
                              </span>
                            )}
                          </div>
                          {!nested && song.artist && (
                            <p className="mt-0.5 text-xs text-zinc-400">{song.artist}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKey(null);
                                setKeyModalSong(song);
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-zinc-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Singer Key
                            </button>
                          )}

                          {!nested && canEdit && (
                            <Link
                              to={`/org/${church.id}/song/new?fromVersionOf=${song.id}`}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                            >
                              <GitBranch className="h-3.5 w-3.5 text-amber-400" />
                              + Version
                            </Link>
                          )}

                          {songbanks.length > 0 && canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                setSendTarget({
                                  song,
                                  label: versionLabelTag,
                                })
                              }
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
                            >
                              <Send className="h-3.5 w-3.5 text-sky-400" />
                              Send to Songbank
                            </button>
                          )}

                          {canEdit && (
                            <>
                              <Link
                                to={`/org/${church.id}/song/${song.id}/edit`}
                                aria-label={`Edit ${song.title}${nested ? ` (${versionText})` : ''}`}
                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                              >
                                <Edit3 className="h-4 w-4" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleDeleteSong(song.id)}
                                aria-label={`Delete ${song.title}${nested ? ` (${versionText})` : ''}`}
                                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Singer Key Pills */}
                      <div className="flex flex-wrap gap-2">
                        {sKeys.length === 0 ? (
                          <span className="text-xs text-zinc-500">
                            No singer keys recorded yet.
                          </span>
                        ) : (
                          sKeys.map((k) => {
                            const singer = singerMap.get(k.singerId);
                            const capoText =
                              k.capoFret > 0
                                ? ` · Capo ${k.capoFret} (${calculateCapo(k.preferredKey, k.capoFret).playedKey})`
                                : '';
                            return (
                              <div
                                key={k.id}
                                title={k.notes || undefined}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs"
                              >
                                <button
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() => {
                                    if (!canEdit) return;
                                    setEditingKey(k);
                                    setKeyModalSong(song);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-left hover:text-amber-300 disabled:cursor-default"
                                >
                                  <span className="font-semibold text-zinc-100">
                                    {singer?.name ?? 'Singer'}
                                  </span>
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono font-bold text-amber-300">
                                    {k.preferredKey}
                                  </span>
                                  {capoText && (
                                    <span className="text-[11px] text-zinc-400">{capoText}</span>
                                  )}
                                </button>

                                {k.timesSung > 0 && (
                                  <span className="text-[11px] text-zinc-400">
                                    {k.timesSung}&times;
                                  </span>
                                )}

                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => void handleLogSung(k.id)}
                                    title="Log sung today"
                                    className="min-h-[28px] rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                                  >
                                    +1 Sung
                                  </button>
                                )}

                                {songbanks.length > 0 && canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSendTarget({
                                        song,
                                        singerKeyId: k.id,
                                        label: `${singer?.name ?? 'Singer'} — ${k.preferredKey}`,
                                      })
                                    }
                                    title="Send to Songbank in this singer's key"
                                    aria-label={`Send ${song.title} in ${singer?.name ?? 'singer'}'s key to Songbank`}
                                    className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded p-1 text-sky-400 hover:bg-zinc-800"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                };

                if (!isMulti) {
                  return (
                    <li
                      key={primarySong.id}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                    >
                      {renderVersionBody(primarySong, false)}
                    </li>
                  );
                }

                return (
                  <li
                    key={group.key}
                    className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-zinc-50">{group.title}</h2>
                          <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-300 ring-1 ring-violet-500/30">
                            <GitBranch className="h-3 w-3" />
                            {group.versions.length} versions
                          </span>
                        </div>
                        {primarySong.artist && (
                          <p className="mt-0.5 text-xs text-zinc-400">{primarySong.artist}</p>
                        )}
                      </div>
                      {canEdit && (
                        <Link
                          to={`/org/${church.id}/song/new?fromVersionOf=${primarySong.id}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                        >
                          <GitBranch className="h-3.5 w-3.5 text-amber-400" />
                          + Version
                        </Link>
                      )}
                    </div>

                    <div className="space-y-2.5 border-t border-zinc-800/80 pt-3">
                      {group.versions.map((song) => renderVersionBody(song, true))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* TAB 2: SINGERS DIRECTORY & REPERTOIRE */}
      {activeTab === 'singers' && (
        <section className="grid gap-5 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            {canEdit && (
              <form
                onSubmit={handleAddSinger}
                className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
              >
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                  <UserPlus className="h-4 w-4" />
                  Add Singer
                </h2>
                <input
                  type="text"
                  required
                  value={newSingerName}
                  onChange={(e) => setNewSingerName(e.target.value)}
                  placeholder="Singer name (e.g. Grace)"
                  className="min-h-[44px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 sm:text-sm"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSingerTag}
                    onChange={(e) => setNewSingerTag(e.target.value)}
                    placeholder="Vocal tag (Lead, Alto)"
                    className="min-h-[42px] flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 sm:text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            <ul className="space-y-2">
              {singers.length === 0 ? (
                <li className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                  No singers yet. Add one above or add a Singer Key on any song.
                </li>
              ) : (
                singers.map((singer) => {
                  const count = (keysBySinger.get(singer.id) ?? []).length;
                  const active = singer.id === activeSinger?.id;
                  return (
                    <li
                      key={singer.id}
                      className={`flex items-center justify-between rounded-xl border p-3 transition ${
                        active
                          ? 'border-amber-500/50 bg-amber-500/10'
                          : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSingerId(singer.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 768) {
                            window.setTimeout(() => {
                              repertoireRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'nearest',
                              });
                            }, 50);
                          }
                        }}
                        className="min-h-[44px] min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-zinc-100">
                            {singer.name}
                          </span>
                          {singer.vocalTag && (
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                              {singer.vocalTag}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400">
                          {count} song{count === 1 ? '' : 's'}
                        </p>
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteSinger(singer.id)}
                          aria-label={`Delete singer ${singer.name}`}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {/* Singer Repertoire Details */}
          <div
            ref={repertoireRef}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 md:col-span-7"
          >
            {!activeSinger ? (
              <p className="py-12 text-center text-xs text-zinc-500">
                Select a singer to inspect their keys, capos, and vocal notes.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-zinc-800 pb-3">
                  <h2 className="text-lg font-bold text-zinc-50">
                    {activeSinger.name}&apos;s Repertoire
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {activeSinger.vocalTag ? `${activeSinger.vocalTag} · ` : ''}
                    {activeSingerKeys.length} song{activeSingerKeys.length === 1 ? '' : 's'}
                  </p>
                </div>

                {activeSingerKeys.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    No keys recorded for {activeSinger.name} yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {activeSingerKeys.map((k) => {
                      const song = songMap.get(k.churchSongId);
                      if (!song) return null;
                      return (
                        <li
                          key={k.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-zinc-100">{song.title}</span>
                              {song.versionLabel && (
                                <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                                  {song.versionLabel}
                                </span>
                              )}
                              <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                                Key: {k.preferredKey}
                              </span>
                              {k.capoFret > 0 && (
                                <span className="text-xs text-zinc-400">
                                  Capo {k.capoFret} (Play{' '}
                                  {calculateCapo(k.preferredKey, k.capoFret).playedKey})
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                              <span>Sung {k.timesSung}&times;</span>
                              {k.lastSungAt && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  Last: {k.lastSungAt}
                                </span>
                              )}
                              {k.notes && <span className="text-zinc-300">&ldquo;{k.notes}&rdquo;</span>}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => void handleLogSung(k.id)}
                                className="min-h-[36px] rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                              >
                                +1 Sung
                              </button>
                            )}
                            {songbanks.length > 0 && canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSendTarget({
                                    song,
                                    singerKeyId: k.id,
                                    label: `${activeSinger.name} — ${k.preferredKey}`,
                                  })
                                }
                                className="min-h-[36px] rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-zinc-700"
                              >
                                Send to Bank
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: CHURCH SONGBANKS */}
      {activeTab === 'songbanks' && (
        <section className="space-y-4">
          {canEdit && (
            <form
              onSubmit={handleCreateChurchSongbank}
              className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:flex-row sm:flex-wrap"
            >
              <input
                type="text"
                required
                value={newBankName}
                onChange={(e) => setNewBankName(e.target.value)}
                placeholder="New Organization Songbank name (e.g. Sunday Set, Acoustic Night)"
                className="min-h-[44px] flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-base text-zinc-100 sm:min-w-[220px] sm:text-sm"
              />
              <button
                type="submit"
                disabled={creatingBank || !newBankName.trim()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {creatingBank ? 'Creating...' : 'New Songbank'}
              </button>
            </form>
          )}

          {songbanks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
              <p className="text-sm font-medium text-zinc-300">No Organization Songbanks yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Create a Songbank for an upcoming gig or service—team members inherit access
                automatically.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {songbanks.map((bank) => (
                <li
                  key={bank.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                >
                  <div>
                    <h3 className="text-base font-bold text-zinc-50">{bank.name}</h3>
                    <p className="mt-0.5 font-mono text-xs text-zinc-400">
                      {bank.viewCode} &middot; {songCountByBank[bank.id] ?? 0} songs
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleOpenChurchSongbank(bank.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-white"
                  >
                    Open Songbank
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Send to Songbank Destination Picker Modal */}
      <ModalSheet
        isOpen={Boolean(sendTarget)}
        onClose={() => setSendTarget(null)}
        title="Send Song to Songbank"
        subtitle={
          sendTarget ? (
            <>
              Importing <strong className="text-zinc-100">{sendTarget.song.title}</strong>
              {sendTarget.song.versionLabel && (
                <span className="ml-1.5 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                  {sendTarget.song.versionLabel}
                </span>
              )}{' '}
              in <span className="font-semibold text-amber-300">{sendTarget.label}</span>
            </>
          ) : undefined
        }
        icon={<Send className="h-5 w-5 text-sky-400" />}
        maxWidth="sm"
      >
        <form onSubmit={handleConfirmSendToSongbank} className="space-y-4">
          <div>
            <label htmlFor="dest-songbank-select" className="text-xs font-semibold text-zinc-300">
              Destination Songbank
            </label>
            <SelectField
              id="dest-songbank-select"
              value={selectedDestBankId}
              options={songbankDestOptions}
              className="mt-1.5"
              onChange={setSelectedDestBankId}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSendTarget(null)}
              className="min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
            >
              Send Song
            </button>
          </div>
        </form>
      </ModalSheet>

      <ChurchShareCodesModal
        isOpen={showShareModal}
        church={church}
        role={role}
        onClose={() => setShowShareModal(false)}
      />

      <SingerKeyModal
        isOpen={Boolean(keyModalSong)}
        churchId={church.id}
        song={keyModalSong}
        singers={singers}
        editingKey={editingKey}
        onClose={() => {
          setKeyModalSong(null);
          setEditingKey(null);
        }}
        onSaved={() => {
          setKeyModalSong(null);
          setEditingKey(null);
          void loadChurchData();
        }}
      />
    </main>
  );
}
