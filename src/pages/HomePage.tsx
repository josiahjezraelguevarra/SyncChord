import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudOff,
  FolderOpen,
  Music2,
  Plus,
  RefreshCw,
  Trash2,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { db, purgeSongbankLocal, type LocalMembership, type LocalSongbank } from '../db/dexie';
import { flushMutationQueue, getPendingMutationCount } from '../db/syncQueue';
import { joinSongbankByCode } from '../lib/api';
import { getOrCreateDeviceId, getStageName, setStageName } from '../lib/deviceIdentity';
import { normalizeRoomCode } from '../lib/roomCodes';
import { getRpcClient, isSupabaseConfigured } from '../lib/supabase';
import { CreateSongbankModal } from '../components/home/CreateSongbankModal';

interface CachedBankSummary {
  bank: LocalSongbank;
  membership?: LocalMembership;
  songCount: number;
  setlistCount: number;
}

const ROLE_LABELS: Record<'md' | 'collaborator' | 'viewer', string> = {
  md: 'MD',
  collaborator: 'Collaborator',
  viewer: 'Musician',
};

export function HomePage() {
  const navigate = useNavigate();
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [stageName, setStageNameState] = useState(() => getStageName());
  const [stageNameError, setStageNameError] = useState<string | null>(null);
  const stageNameInputRef = useRef<HTMLInputElement>(null);

  const [roomCode, setRoomCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [cachedBanks, setCachedBanks] = useState<CachedBankSummary[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncingNow, setSyncingNow] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const loadLocalCache = useCallback(async () => {
    const [banks, memberships, songs, setlists, pending] = await Promise.all([
      db.songbanks.orderBy('createdAt').reverse().toArray(),
      db.memberships.toArray(),
      db.songs.toArray(),
      db.setlists.toArray(),
      getPendingMutationCount(db),
    ]);

    const membershipMap = new Map(memberships.map((m) => [m.songbankId, m]));
    const songCountMap = new Map<string, number>();
    for (const song of songs) {
      songCountMap.set(song.songbankId, (songCountMap.get(song.songbankId) ?? 0) + 1);
    }
    const setlistCountMap = new Map<string, number>();
    for (const sl of setlists) {
      setlistCountMap.set(sl.songbankId, (setlistCountMap.get(sl.songbankId) ?? 0) + 1);
    }

    setCachedBanks(
      banks.map((bank) => ({
        bank,
        membership: membershipMap.get(bank.id),
        songCount: songCountMap.get(bank.id) ?? 0,
        setlistCount: setlistCountMap.get(bank.id) ?? 0,
      })),
    );
    setPendingCount(pending);
  }, []);

  useEffect(() => {
    void loadLocalCache();

    const handleOnline = () => {
      setIsOnline(true);
      void loadLocalCache();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadLocalCache]);

  function ensureStageName(): string | null {
    const saved = setStageName(stageName);
    setStageNameState(saved);
    if (!saved) {
      setStageNameError('Please enter your Stage Name so your band knows who you are.');
      stageNameInputRef.current?.focus();
      return null;
    }
    setStageNameError(null);
    return saved;
  }

  function handleStageNameChange(value: string) {
    setStageNameState(value);
    setStageName(value);
    if (value.trim()) {
      setStageNameError(null);
    }
  }

  async function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validStageName = ensureStageName();
    if (!validStageName) {
      return;
    }

    setJoinError(null);
    setJoining(true);
    try {
      const result = await joinSongbankByCode({
        code: roomCode,
        stageName: validStageName,
        isOnline,
      });
      await loadLocalCache();
      navigate(`/bank/${result.songbank.id}`);
    } catch (err: unknown) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setJoining(false);
    }
  }

  function handleOpenCreateModal() {
    if (!ensureStageName()) {
      return;
    }
    setIsCreateOpen(true);
  }

  async function handleManualSync() {
    const client = getRpcClient();
    if (!client || !isOnline || syncingNow) {
      return;
    }
    setSyncingNow(true);
    try {
      await flushMutationQueue(db, client, deviceId);
      await loadLocalCache();
    } finally {
      setSyncingNow(false);
    }
  }

  async function handleRemoveBank(songbankId: string) {
    await purgeSongbankLocal(db, songbankId);
    setConfirmRemoveId(null);
    await loadLocalCache();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-between px-4 py-6 sm:px-6 sm:py-8">
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/30">
              <Music2 className="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-50">SyncChord</h1>
              <p className="text-xs text-zinc-400">Zero-Login Stage Chord &amp; Lyric Sync</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={!isOnline || !isSupabaseConfigured || syncingNow}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/35 hover:bg-amber-500/25 disabled:cursor-default disabled:opacity-75"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                {pendingCount} Pending Sync
              </button>
            )}

            {!isOnline ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-500/30">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            ) : isSupabaseConfigured ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                <Wifi className="h-3.5 w-3.5" />
                Cloud Online
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30">
                <CloudOff className="h-3.5 w-3.5" />
                Local Offline Mode
              </span>
            )}
          </div>
        </header>

        {/* Stage Identity Card */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="stage-name-input"
              className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300"
            >
              <User className="h-4 w-4 text-amber-400" />
              Your Stage Name
            </label>
            <span className="rounded-md bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-zinc-400 ring-1 ring-zinc-800">
              Device: {deviceId.slice(0, 8)}
            </span>
          </div>

          <input
            ref={stageNameInputRef}
            id="stage-name-input"
            type="text"
            value={stageName}
            onChange={(e) => handleStageNameChange(e.target.value)}
            onBlur={() => setStageNameState(setStageName(stageName))}
            placeholder="e.g. Josiah (Keys), Sarah (Acoustic)"
            maxLength={40}
            className="mt-2.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
          />
          {stageNameError ? (
            <p className="mt-2 text-xs text-rose-300">{stageNameError}</p>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              Saved on this device only—no account or password needed.
            </p>
          )}
        </section>

        {/* Join or Create Actions */}
        <section className="grid gap-4 sm:grid-cols-2">
          <form
            onSubmit={handleJoinSubmit}
            className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5"
          >
            <div>
              <h2 className="text-base font-bold text-zinc-50">Join with Room Code</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Enter an MD, Collaborator, or Musician code shared by your leader.
              </p>

              <div className="mt-4">
                <label htmlFor="room-code-input" className="sr-only">
                  Room Code
                </label>
                <input
                  id="room-code-input"
                  type="text"
                  value={roomCode}
                  onChange={(e) => {
                    setRoomCode(normalizeRoomCode(e.target.value));
                    if (joinError) {
                      setJoinError(null);
                    }
                  }}
                  placeholder="JAM-1044"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-zinc-50 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
                />
              </div>

              {joinError && (
                <p className="mt-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {joinError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={joining || !roomCode.trim()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {joining ? 'Joining...' : 'Join Songbank'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="flex flex-col justify-between rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-zinc-900/80 to-zinc-900 p-5">
            <div>
              <h2 className="text-base font-bold text-zinc-50">Start a New Songbank</h2>
              <p className="mt-1 text-xs text-zinc-300">
                Create a shared song library and gig setlists for your band. Works online or 100%
                offline on stage.
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              Create Songbank
            </button>
          </div>
        </section>

        {/* Cached Offline Songbanks */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-300">
              <FolderOpen className="h-4 w-4 text-amber-400" />
              Cached Offline Songbanks ({cachedBanks.length})
            </h2>
          </div>

          {cachedBanks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/35 px-5 py-8 text-center">
              <p className="text-sm font-medium text-zinc-300">No cached Songbanks yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Create a Songbank above or join with a code. Everything you open stays cached for
                offline gigs.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {cachedBanks.map(({ bank, membership, songCount, setlistCount }) => {
                const role = membership?.role ?? 'viewer';
                const isSynced = bank.syncStatus === 'synced';
                const confirming = confirmRemoveId === bank.id;

                return (
                  <li
                    key={bank.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition hover:border-zinc-700"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/bank/${bank.id}`}
                          className="truncate text-base font-semibold text-zinc-50 hover:text-amber-300"
                        >
                          {bank.name}
                        </Link>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            role === 'md'
                              ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                              : role === 'collaborator'
                                ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                                : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {ROLE_LABELS[role]}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            isSynced
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : 'bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          {isSynced ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Synced
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              Offline Pending
                            </>
                          )}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                        <span className="font-mono text-zinc-300">{bank.viewCode}</span>
                        <span>&middot;</span>
                        <span>
                          {songCount} song{songCount === 1 ? '' : 's'}
                        </span>
                        <span>&middot;</span>
                        <span>
                          {setlistCount} setlist{setlistCount === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {confirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleRemoveBank(bank.id)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                          >
                            Confirm Remove
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-700"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(bank.id)}
                            aria-label={`Remove ${bank.name} from local cache`}
                            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <Link
                            to={`/bank/${bank.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
                          >
                            Open
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-4 text-xs text-zinc-500">
        <span>SyncChord v0.1.0 &middot; Offline-first PWA for live music teams</span>
        <nav aria-label="Footer links" className="flex flex-wrap items-center gap-3">
          <Link to="/" className="hover:text-amber-300">
            About
          </Link>
          <Link to="/privacy" className="hover:text-amber-300">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-amber-300">
            Terms
          </Link>
          <Link to="/cookies" className="hover:text-amber-300">
            Cookies
          </Link>
        </nav>
      </footer>

      <CreateSongbankModal
        isOpen={isCreateOpen}
        stageName={stageName}
        isOnline={isOnline}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(songbankId) => {
          setIsCreateOpen(false);
          void loadLocalCache().then(() => {
            navigate(`/bank/${songbankId}`);
          });
        }}
      />
    </main>
  );
}
