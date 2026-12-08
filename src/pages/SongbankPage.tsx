import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Download,
  Edit3,
  GitBranch,
  ListMusic,
  Music,
  Play,
  Plus,
  QrCode,
  Radio,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import { RosterModal } from '../components/bank/RosterModal';
import { SetlistBuilder } from '../components/bank/SetlistBuilder';
import { ShareCodesModal } from '../components/bank/ShareCodesModal';
import { PullFromChurchModal } from '../components/church/PullFromChurchModal';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import {
  db,
  type LocalChurch,
  type LocalMembership,
  type LocalRosterMember,
  type LocalSetlist,
  type LocalSong,
  type LocalSongbank,
} from '../db/dexie';
import {
  deleteSetlistLocalFirst,
  deleteSongLocalFirst,
  refreshSongbankSnapshot,
  removeRosterMember,
  updateMemberPermissions,
} from '../lib/api';
import { refreshChurchSnapshot, saveSongbankSongToChurchRepo } from '../lib/churchApi';
import { getStageName } from '../lib/deviceIdentity';
import { createSongbankBundleFile, shareOrDownloadBundleFile } from '../lib/offlineBundle';
import {
  formatVersionBadge,
  groupSongsByTitle,
  normalizeSongTitleKey,
  normalizeVersionLabel,
} from '../lib/songGrouping';

function makeOrgSongSignature(title: string, versionLabel?: string): string {
  return `${normalizeSongTitleKey(title)}::${normalizeVersionLabel(versionLabel).toLowerCase()}`;
}

type BankTab = 'songs' | 'setlists';

export function SongbankPage() {
  const { songbankId } = useParams<{ songbankId: string }>();
  const navigate = useNavigate();

  const [songbank, setSongbank] = useState<LocalSongbank | null>(null);
  const [parentChurch, setParentChurch] = useState<LocalChurch | null>(null);
  const [membership, setMembership] = useState<LocalMembership | null>(null);
  const [roster, setRoster] = useState<LocalRosterMember[]>([]);
  const [songs, setSongs] = useState<LocalSong[]>([]);
  const [setlists, setSetlists] = useState<LocalSetlist[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<BankTab>('songs');
  const [searchQuery, setSearchQuery] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [showSetlistBuilder, setShowSetlistBuilder] = useState(false);
  const [showPullFromChurch, setShowPullFromChurch] = useState(false);
  const [orgSongSignatures, setOrgSongSignatures] = useState<Set<string>>(() => new Set());
  const [pushingSongId, setPushingSongId] = useState<string | null>(null);
  const [sharingBundle, setSharingBundle] = useState(false);
  const [editingSetlist, setEditingSetlist] = useState<LocalSetlist | null>(null);

  const loadBankData = useCallback(async () => {
    if (!songbankId) return;
    const [bank, mem, rosterRows, songRows, setlistRows] = await Promise.all([
      db.songbanks.get(songbankId),
      db.memberships.get(songbankId),
      db.rosterCache.where('songbankId').equals(songbankId).toArray(),
      db.songs.where('songbankId').equals(songbankId).sortBy('title'),
      db.setlists.where('songbankId').equals(songbankId).toArray(),
    ]);

    setSongbank(bank ?? null);
    if (bank?.churchId) {
      const [ch, orgSongs] = await Promise.all([
        db.churches.get(bank.churchId),
        db.churchSongs.where('churchId').equals(bank.churchId).toArray(),
      ]);
      setParentChurch(ch ?? null);
      setOrgSongSignatures(
        new Set(orgSongs.map((s) => makeOrgSongSignature(s.title, s.versionLabel))),
      );
    } else {
      setParentChurch(null);
      setOrgSongSignatures(new Set());
    }
    setMembership(mem ?? null);
    setRoster(rosterRows);
    setSongs(songRows);
    setSetlists(setlistRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setLoading(false);
  }, [songbankId]);

  useEffect(() => {
    void loadBankData();
    if (songbankId) {
      void refreshSongbankSnapshot(songbankId).then((res) => {
        if (res) {
          void loadBankData();
        }
      });
    }
  }, [songbankId, loadBankData]);

  const churchId = songbank?.churchId;
  useEffect(() => {
    if (!churchId) return;
    void refreshChurchSnapshot(churchId).then((res) => {
      if (res) {
        void loadBankData();
      }
    });
  }, [churchId, loadBankData]);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.originalKey.toLowerCase().includes(q) ||
        (s.versionLabel ?? '').toLowerCase().includes(q),
    );
  }, [songs, searchQuery]);

  const groupedSongs = useMemo(() => groupSongsByTitle(filteredSongs), [filteredSongs]);

  if (loading) {
    return <PageSkeleton variant="hub" label="Loading Songbank..." />;
  }

  if (!songbank) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 px-6">
        <h1 className="text-xl font-bold text-zinc-50">Songbank Not Cached Locally</h1>
        <p className="text-sm text-zinc-400">
          Return home to join with a room code or pair over Hotspot QR on stage.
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

  const role = membership?.role ?? 'viewer';
  const canAdd = role === 'md' || Boolean(membership?.canAddSongs);
  const canEdit = role === 'md' || Boolean(membership?.canEditSongs);

  async function handleDeleteSong(songId: string) {
    if (!songbankId) return;
    await deleteSongLocalFirst({ songbankId, songId });
    await loadBankData();
  }

  async function handleDeleteSetlist(setlistId: string) {
    if (!songbankId) return;
    await deleteSetlistLocalFirst({ songbankId, setlistId });
    await loadBankData();
  }

  async function handleTogglePermission(
    member: LocalRosterMember,
    field: 'canAddSongs' | 'canEditSongs' | 'canTransposeLive',
  ) {
    if (!songbankId) return;
    await updateMemberPermissions({
      songbankId,
      targetMemberId: member.memberId,
      canAddSongs: field === 'canAddSongs' ? !member.canAddSongs : member.canAddSongs,
      canEditSongs: field === 'canEditSongs' ? !member.canEditSongs : member.canEditSongs,
      canTransposeLive:
        field === 'canTransposeLive' ? !member.canTransposeLive : member.canTransposeLive,
    });
    await loadBankData();
  }

  async function handleRemoveMember(member: LocalRosterMember) {
    if (!songbankId) return;
    await removeRosterMember({
      songbankId,
      targetMemberId: member.memberId,
    });
    await loadBankData();
  }

  async function handlePushSongToChurch(song: LocalSong) {
    if (!songbank?.churchId || pushingSongId === song.id) return;
    if (orgSongSignatures.has(makeOrgSongSignature(song.title, song.versionLabel))) {
      return;
    }
    setPushingSongId(song.id);
    try {
      await saveSongbankSongToChurchRepo({
        churchId: songbank.churchId,
        song,
        addedByName: membership?.stageName || getStageName() || 'Leader',
      });
      await loadBankData();
    } finally {
      setPushingSongId(null);
    }
  }

  async function handleShareOfflineFile() {
    if (!songbank || sharingBundle) return;
    setSharingBundle(true);
    try {
      const file = await createSongbankBundleFile(songbank.id, db);
      await shareOrDownloadBundleFile(file, songbank.name);
    } finally {
      setSharingBundle(false);
    }
  }

  function renderSaveToOrgButton(song: LocalSong, compact: boolean) {
    if (!songbank?.churchId) return null;
    const alreadyInOrg = orgSongSignatures.has(
      makeOrgSongSignature(song.title, song.versionLabel),
    );
    const isPushing = pushingSongId === song.id;
    const pyClass = compact ? 'min-h-[34px] py-1' : 'min-h-[36px] py-1.5';

    return (
      <button
        type="button"
        disabled={alreadyInOrg || isPushing}
        onClick={() => void handlePushSongToChurch(song)}
        title={
          alreadyInOrg
            ? 'Already saved in Organization Master Repo'
            : 'Save song back to Organization Master Repo'
        }
        className={
          alreadyInOrg
            ? `inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 ${pyClass} text-[11px] font-semibold text-emerald-300/80 disabled:cursor-not-allowed disabled:opacity-75`
            : `inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2 ${pyClass} text-[11px] font-semibold text-sky-300 hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50`
        }
      >
        {alreadyInOrg ? (
          <>
            <Check className="h-3.5 w-3.5" />
            Saved in Org
          </>
        ) : (
          <>
            <UploadCloud className="h-3.5 w-3.5" />
            {isPushing ? 'Saving...' : 'Save to Org'}
          </>
        )}
      </button>
    );
  }

  return (
    <main className="safe-pt safe-pb mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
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
              <h1 className="truncate text-xl font-bold text-zinc-50">{songbank.name}</h1>
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                {role === 'md' ? 'MD' : role}
              </span>
              {songbank.churchId && (
                <Link
                  to={`/org/${songbank.churchId}`}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-zinc-700"
                >
                  <Building2 className="h-3 w-3" />
                  {parentChurch?.name ?? 'Organization Hub'}
                </Link>
              )}
            </div>
            <p className="mt-0.5 font-mono text-xs text-zinc-400">
              Code: {songbank.viewCode} &middot; {songs.length} songs &middot; {setlists.length}{' '}
              setlists
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
          >
            <QrCode className="h-4 w-4 text-amber-400" />
            Share Codes
          </button>

          <button
            type="button"
            onClick={() => setShowRosterModal(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
          >
            <Users className="h-4 w-4 text-sky-400" />
            Roster ({roster.length})
          </button>

          <button
            type="button"
            disabled={sharingBundle}
            onClick={() => void handleShareOfflineFile()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800 disabled:opacity-50"
          >
            <Share2 className="h-4 w-4 text-emerald-400" />
            {sharingBundle ? 'Preparing...' : 'Share Offline File'}
          </button>

          <Link
            to={`/bank/${songbank.id}/stage?pair=1`}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800 hover:bg-zinc-800"
          >
            <Radio className="h-4 w-4 text-amber-400" />
            Hotspot Sync
          </Link>

          <Link
            to={`/bank/${songbank.id}/stage`}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 sm:flex-none"
          >
            <Play className="h-4 w-4 fill-current" />
            Live Stage
          </Link>
        </div>
      </header>

      {/* Tabs + Primary Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-2 rounded-xl bg-zinc-900 p-1 ring-1 ring-zinc-800 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('songs')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:min-h-[34px] ${
              activeTab === 'songs' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Songs ({songs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('setlists')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:min-h-[34px] ${
              activeTab === 'setlists'
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            Setlists ({setlists.length})
          </button>
        </div>

        {activeTab === 'songs' && canAdd && (
          <div className="flex flex-wrap items-center gap-2">
            {songbank.churchId && (
              <button
                type="button"
                onClick={() => setShowPullFromChurch(true)}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 sm:flex-none"
              >
                <Download className="h-4 w-4" />
                Import from Organization
              </button>
            )}
            <Link
              to={`/bank/${songbank.id}/song/new`}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              Add Song
            </Link>
          </div>
        )}

        {activeTab === 'setlists' && (canAdd || canEdit) && (
          <button
            type="button"
            onClick={() => {
              setEditingSetlist(null);
              setShowSetlistBuilder(true);
            }}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            New Setlist
          </button>
        )}
      </div>

      {/* Songs Tab */}
      {activeTab === 'songs' && (
        <section className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs by title, artist, or key..."
              className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900/80 py-2.5 pl-10 pr-4 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none sm:text-sm"
            />
          </div>

          {filteredSongs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
              <p className="text-sm font-medium text-zinc-300">
                {songs.length === 0 ? 'No songs in this Songbank yet' : 'No matching songs'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {canAdd
                  ? 'Add your first ChordPro song or paste chords from Ultimate Guitar.'
                  : 'Songs added by the MD or collaborators will appear here.'}
              </p>
            </div>
          ) : (
              <ul className="space-y-2.5">
              {groupedSongs.map((group) => {
                if (group.versions.length === 1) {
                  const song = group.versions[0];
                  return (
                    <li
                      key={song.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 hover:border-zinc-700"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/bank/${songbank.id}/stage?songId=${song.id}`}
                            className="truncate text-base font-semibold text-zinc-50 hover:text-amber-300"
                          >
                            {song.title}
                          </Link>
                          {song.versionLabel && (
                            <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-300 ring-1 ring-violet-500/30">
                              <GitBranch className="h-3 w-3" />
                              {song.versionLabel}
                            </span>
                          )}
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                            {song.originalKey}
                          </span>
                          <span className="text-xs text-zinc-500">{song.tempoBpm} BPM</span>
                          {song.syncStatus === 'pending' && (
                            <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                              Pending Sync
                            </span>
                          )}
                        </div>
                        {song.artist && (
                          <p className="mt-0.5 text-xs text-zinc-400">{song.artist}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/bank/${songbank.id}/stage?songId=${song.id}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
                        >
                          <Play className="h-3.5 w-3.5 text-amber-400" />
                          Stage
                        </Link>
                        {canAdd && (
                          <Link
                            to={`/bank/${songbank.id}/song/new?fromVersionOf=${song.id}`}
                            title="Create an alternate version / arrangement"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-700"
                          >
                            <GitBranch className="h-3 w-3 text-amber-400" />+ Version
                          </Link>
                        )}
                        {canEdit && (
                          <>
                            {renderSaveToOrgButton(song, false)}
                            <Link
                              to={`/bank/${songbank.id}/song/${song.id}/edit`}
                              aria-label={`Edit ${song.title}`}
                              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                            >
                              <Edit3 className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSong(song.id)}
                              aria-label={`Delete ${song.title}`}
                              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                }

                const primarySong = group.versions[0];
                return (
                  <li
                    key={group.key}
                    className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-zinc-50">{group.title}</span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-300 ring-1 ring-violet-500/30">
                            <GitBranch className="h-3 w-3" />
                            {group.versions.length} versions
                          </span>
                        </div>
                        {primarySong.artist && (
                          <p className="mt-0.5 text-xs text-zinc-400">{primarySong.artist}</p>
                        )}
                      </div>
                      {canAdd && (
                        <Link
                          to={`/bank/${songbank.id}/song/new?fromVersionOf=${primarySong.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-700"
                        >
                          <GitBranch className="h-3 w-3 text-amber-400" />+ Version
                        </Link>
                      )}
                    </div>

                    <ul className="space-y-2 border-t border-zinc-800/80 pt-2.5">
                      {group.versions.map((song) => {
                        const badgeLabel = formatVersionBadge(song.versionLabel, 'Default');
                        return (
                          <li
                            key={song.id}
                            className="flex flex-col items-stretch gap-2.5 rounded-xl border border-zinc-800/90 bg-zinc-950/80 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/bank/${songbank.id}/stage?songId=${song.id}`}
                                className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-2 py-0.5 text-xs font-semibold text-violet-300 ring-1 ring-violet-500/30 hover:text-amber-300"
                              >
                                <GitBranch className="h-3 w-3" />
                                {badgeLabel}
                              </Link>
                              <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                                {song.originalKey}
                              </span>
                              <span className="text-xs text-zinc-500">{song.tempoBpm} BPM</span>
                              {song.syncStatus === 'pending' && (
                                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                                  Pending Sync
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                to={`/bank/${songbank.id}/stage?songId=${song.id}`}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
                              >
                                <Play className="h-3 w-3 text-amber-400" />
                                Stage
                              </Link>
                              {canEdit && (
                                <>
                                  {renderSaveToOrgButton(song, true)}
                                  <Link
                                    to={`/bank/${songbank.id}/song/${song.id}/edit`}
                                    aria-label={`Edit ${song.title} (${badgeLabel})`}
                                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteSong(song.id)}
                                    aria-label={`Delete ${song.title} (${badgeLabel})`}
                                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Setlists Tab */}
      {activeTab === 'setlists' && (
        <section className="space-y-3">
          {setlists.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 py-12 text-center">
              <p className="text-sm font-medium text-zinc-300">No gig setlists yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Build an ordered setlist with per-gig key overrides for smooth live transitions.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {setlists.map((sl) => (
                <li
                  key={sl.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-zinc-50">{sl.name}</h3>
                      {sl.gigDate && (
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                          <Calendar className="h-3.5 w-3.5" />
                          {sl.gigDate}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      {sl.items.length} song{sl.items.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/bank/${songbank.id}/stage?setlist=${sl.id}`)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Launch Live Set
                    </button>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSetlist(sl);
                            setShowSetlistBuilder(true);
                          }}
                          aria-label={`Edit ${sl.name}`}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSetlist(sl.id)}
                          aria-label={`Delete ${sl.name}`}
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ShareCodesModal
        isOpen={showShareModal}
        songbank={songbank}
        role={role}
        onClose={() => setShowShareModal(false)}
      />

      <RosterModal
        isOpen={showRosterModal}
        myRole={role}
        myMemberId={membership?.memberId}
        roster={roster}
        onTogglePermission={(member, field) => void handleTogglePermission(member, field)}
        onRemoveMember={(member) => void handleRemoveMember(member)}
        onClose={() => setShowRosterModal(false)}
      />

      <SetlistBuilder
        isOpen={showSetlistBuilder}
        songbankId={songbank.id}
        songs={songs}
        editingSetlist={editingSetlist}
        onClose={() => setShowSetlistBuilder(false)}
        onSaved={() => {
          setShowSetlistBuilder(false);
          void loadBankData();
        }}
      />

      {songbank.churchId && (
        <PullFromChurchModal
          isOpen={showPullFromChurch}
          churchId={songbank.churchId}
          targetSongbankId={songbank.id}
          onClose={() => setShowPullFromChurch(false)}
          onImported={() => {
            setShowPullFromChurch(false);
            void loadBankData();
          }}
        />
      )}
    </main>
  );
}
