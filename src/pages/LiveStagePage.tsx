import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  ListMusic,
  Pause,
  Play,
  QrCode,
  Radio,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ChordSheetViewer } from '../components/stage/ChordSheetViewer';
import { KeyTransposeBar } from '../components/stage/KeyTransposeBar';
import { OfflineQrModal } from '../components/stage/OfflineQrModal';
import { SelectField } from '../components/ui/SelectField';
import {
  db,
  type LocalMembership,
  type LocalSetlist,
  type LocalSong,
  type LocalSongbank,
} from '../db/dexie';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { useWakeLock } from '../hooks/useWakeLock';
import { parseChordProToSections } from '../lib/chordEngine';
import {
  getOrCreateDeviceId,
  getStageName,
  getStagePreferences,
  saveStagePreferences,
  type StagePreferences,
} from '../lib/deviceIdentity';
import { findSiblingVersions, formatVersionBadge } from '../lib/songGrouping';
import { useDualBridgeSync } from '../sync/useDualBridgeSync';

export function LiveStagePage() {
  const { songbankId = '' } = useParams<{ songbankId: string }>();
  const [searchParams] = useSearchParams();
  const initialSongId = searchParams.get('songId') ?? '';
  const initialSetlistId = searchParams.get('setlist') ?? '';

  const [songbank, setSongbank] = useState<LocalSongbank | null>(null);
  const [membership, setMembership] = useState<LocalMembership | null>(null);
  const [songs, setSongs] = useState<LocalSong[]>([]);
  const [setlists, setSetlists] = useState<LocalSetlist[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeSongId, setActiveSongId] = useState(initialSongId);
  const [activeSetlistId, setActiveSetlistId] = useState(initialSetlistId);
  const [targetKey, setTargetKey] = useState('C');
  const [activeSectionId, setActiveSectionId] = useState('');
  const [autoScrollSpeed, setAutoScrollSpeed] = useState(0);

  const [localLocked, setLocalLocked] = useState(false);
  const [capoFret, setCapoFret] = useState(0);
  const [prefs, setPrefs] = useState<StagePreferences>(() => getStagePreferences());

  const [showQrModal, setShowQrModal] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const loadLocalData = useCallback(async () => {
    if (!songbankId) return;
    const [bank, mem, songRows, setlistRows] = await Promise.all([
      db.songbanks.get(songbankId),
      db.memberships.get(songbankId),
      db.songs.where('songbankId').equals(songbankId).sortBy('title'),
      db.setlists.where('songbankId').equals(songbankId).toArray(),
    ]);

    setSongbank(bank ?? null);
    setMembership(mem ?? null);
    setSongs(songRows);
    setSetlists(setlistRows);
    setLoading(false);

    if (!activeSongId && songRows.length > 0) {
      if (initialSetlistId) {
        const sl = setlistRows.find((s) => s.id === initialSetlistId);
        if (sl && sl.items.length > 0) {
          const firstItem = sl.items[0];
          const firstSong = songRows.find((s) => s.id === firstItem.songId);
          setActiveSongId(firstItem.songId);
          setTargetKey(firstItem.overrideKey || firstSong?.originalKey || 'C');
          return;
        }
      }
      setActiveSongId(songRows[0].id);
      setTargetKey(songRows[0].originalKey || 'C');
    } else if (activeSongId) {
      const current = songRows.find((s) => s.id === activeSongId);
      if (current && targetKey === 'C' && current.originalKey !== 'C') {
        setTargetKey(current.originalKey);
      }
    }
  }, [songbankId, activeSongId, initialSetlistId, targetKey]);

  const {
    liveState,
    broadcastLiveState,
    peers,
    transportMode,
    isBridgeNode,
    webrtcTransport,
    hydratedVersion,
  } = useDualBridgeSync({
    songbankId,
    realtimeTopic: songbank?.realtimeTopic ?? '',
    memberId: membership?.memberId ?? getOrCreateDeviceId(),
    stageName: membership?.stageName ?? (getStageName() || 'Musician'),
    role: membership?.role ?? 'viewer',
  });

  useEffect(() => {
    void loadLocalData();
  }, [loadLocalData, hydratedVersion]);

  // Apply remote LiveRoomState unless musician locked their local view
  useEffect(() => {
    if (!liveState || localLocked) return;
    if (liveState.songId) {
      setActiveSongId(liveState.songId);
    }
    if (liveState.setlistId !== undefined) {
      setActiveSetlistId(liveState.setlistId);
    }
    if (liveState.targetKey) {
      setTargetKey(liveState.targetKey);
    }
    if (liveState.activeSectionId !== undefined) {
      setActiveSectionId(liveState.activeSectionId);
    }
  }, [liveState, localLocked]);

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(prefs.theme);
  }, [prefs.theme]);

  const wakeLock = useWakeLock(true);
  useAutoScroll(
    scrollContainerRef,
    autoScrollSpeed,
    useCallback(() => setAutoScrollSpeed(0), []),
  );

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeSongId) ?? null,
    [songs, activeSongId],
  );

  const siblingVersions = useMemo(
    () => findSiblingVersions(songs, activeSong),
    [songs, activeSong],
  );

  const activeSetlist = useMemo(
    () => setlists.find((sl) => sl.id === activeSetlistId) ?? null,
    [setlists, activeSetlistId],
  );

  const setlistIndex = useMemo(() => {
    if (!activeSetlist || !activeSongId) return -1;
    return activeSetlist.items.findIndex((it) => it.songId === activeSongId);
  }, [activeSetlist, activeSongId]);

  const sections = useMemo(() => {
    if (!activeSong) return [];
    return parseChordProToSections(activeSong.chordproContent, {
      fromKey: activeSong.originalKey || 'C',
      toKey: targetKey,
      capoFret,
      accidentalPref: prefs.accidentalPref,
      showNashville: prefs.showNashville,
    });
  }, [activeSong, targetKey, capoFret, prefs.accidentalPref, prefs.showNashville]);

  const canTransposeLive =
    membership?.role === 'md' || Boolean(membership?.canTransposeLive);

  function updatePref<K extends keyof StagePreferences>(key: K, val: StagePreferences[K]) {
    const next = saveStagePreferences({ [key]: val });
    setPrefs(next);
  }

  function selectSong(song: LocalSong, overrideKey?: string, setlistId?: string) {
    const nextKey = overrideKey || song.originalKey || 'C';
    setActiveSongId(song.id);
    setTargetKey(nextKey);
    setActiveSectionId('');
    setShowDrawer(false);
    if (canTransposeLive && !localLocked) {
      void broadcastLiveState({
        songId: song.id,
        setlistId: setlistId ?? activeSetlistId,
        targetKey: nextKey,
        activeSectionId: '',
      });
    }
  }

  function stepSetlist(delta: -1 | 1) {
    if (!activeSetlist || setlistIndex < 0) return;
    const nextIdx = setlistIndex + delta;
    if (nextIdx < 0 || nextIdx >= activeSetlist.items.length) return;
    const item = activeSetlist.items[nextIdx];
    const song = songs.find((s) => s.id === item.songId);
    if (song) {
      selectSong(song, item.overrideKey, activeSetlist.id);
    }
  }

  function handleLiveKeyChange(nextKey: string) {
    setTargetKey(nextKey);
    if (canTransposeLive && !localLocked && activeSong) {
      void broadcastLiveState({
        songId: activeSong.id,
        setlistId: activeSetlistId,
        targetKey: nextKey,
        activeSectionId,
      });
    }
  }

  function handleSelectSection(sectionId: string) {
    setActiveSectionId(sectionId);
    if (canTransposeLive && !localLocked && activeSong) {
      void broadcastLiveState({
        songId: activeSong.id,
        setlistId: activeSetlistId,
        targetKey,
        activeSectionId: sectionId,
      });
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading Live Stage...
      </main>
    );
  }

  const isLight = prefs.theme === 'light';

  return (
    <div
      className={`flex h-dvh flex-col overflow-hidden ${
        isLight ? 'bg-white text-zinc-950' : 'bg-zinc-950 text-zinc-50'
      }`}
    >
      {/* Compact Stage Header */}
      <header
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
          isLight ? 'border-zinc-200 bg-zinc-100' : 'border-zinc-800 bg-zinc-900'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to={`/bank/${songbankId}`}
            className={`rounded-xl p-2 ${
              isLight ? 'bg-white text-zinc-800 ring-1 ring-zinc-300' : 'bg-zinc-800 text-zinc-200'
            }`}
            aria-label="Back to Songbank"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-bold leading-tight">
                {activeSong ? activeSong.title : songbank?.name || 'Live Stage'}
              </h1>
              {activeSong && siblingVersions.length === 1 && activeSong.versionLabel && (
                <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-300 ring-1 ring-violet-500/30">
                  <GitBranch className="h-3 w-3" />
                  {activeSong.versionLabel}
                </span>
              )}
              {activeSong && siblingVersions.length > 1 && (
                <SelectField
                  ariaLabel="Song version"
                  value={activeSong.id}
                  size="sm"
                  theme={prefs.theme}
                  menuMinWidth={190}
                  leadingIcon={<GitBranch className="h-3.5 w-3.5 text-amber-400" />}
                  options={siblingVersions.map((ver) => ({
                    value: ver.id,
                    label: formatVersionBadge(ver.versionLabel, 'Default'),
                    badge: ver.originalKey,
                  }))}
                  onChange={(chosenId) => {
                    const chosen = siblingVersions.find((v) => v.id === chosenId);
                    if (chosen) selectSong(chosen);
                  }}
                />
              )}
            </div>
            <p className="truncate text-[11px] text-zinc-400">
              {activeSong
                ? `${activeSong.artist || 'SyncChord'} • ${activeSong.tempoBpm} BPM`
                : 'Waiting for song selection or P2P sync'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activeSetlist && (
            <div className="inline-flex items-center rounded-xl border border-zinc-700/60 bg-zinc-950/80 p-0.5 text-zinc-100">
              <button
                type="button"
                onClick={() => stepSetlist(-1)}
                disabled={setlistIndex <= 0}
                aria-label="Previous setlist song"
                className="rounded-lg p-1.5 hover:bg-zinc-800 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs font-semibold">
                {setlistIndex >= 0 ? `${setlistIndex + 1}/${activeSetlist.items.length}` : 'Set'}
              </span>
              <button
                type="button"
                onClick={() => stepSetlist(1)}
                disabled={setlistIndex < 0 || setlistIndex >= activeSetlist.items.length - 1}
                aria-label="Next setlist song"
                className="rounded-lg p-1.5 hover:bg-zinc-800 disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Auto-Scroll Control */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-700/60 bg-zinc-950/80 px-2 py-1 text-zinc-100">
            <button
              type="button"
              onClick={() => setAutoScrollSpeed((s) => (s > 0 ? 0 : 2))}
              aria-label={autoScrollSpeed > 0 ? 'Pause auto-scroll' : 'Start auto-scroll'}
              className="rounded p-1 text-amber-400 hover:bg-zinc-800"
            >
              {autoScrollSpeed > 0 ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              aria-label="Auto-scroll speed"
              value={autoScrollSpeed}
              onChange={(e) => setAutoScrollSpeed(Number(e.target.value))}
              className="w-14 accent-amber-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowDrawer(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
          >
            <ListMusic className="h-3.5 w-3.5 text-amber-400" />
            Songs
          </button>

          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
          >
            <QrCode className="h-3.5 w-3.5" />
            Pair QR
          </button>

          {/* Transport Status Badge */}
          <span
            title={
              wakeLock.active ? 'Screen Wake Lock Active' : 'Screen Wake Lock Standby'
            }
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              isBridgeNode
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : transportMode === 'cloud'
                  ? 'bg-sky-500/15 text-sky-300'
                  : transportMode === 'mesh'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {transportMode === 'bridge' ? (
              <>
                <Radio className="h-3 w-3" />
                Bridge ({peers.length})
              </>
            ) : transportMode === 'cloud' ? (
              <>
                <Wifi className="h-3 w-3" />
                Cloud ({peers.length})
              </>
            ) : transportMode === 'mesh' ? (
              <>
                <Radio className="h-3 w-3" />
                Mesh ({peers.length})
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                Solo
              </>
            )}
            {wakeLock.active && <Sun className="ml-0.5 h-3 w-3 text-amber-300" />}
          </span>
        </div>
      </header>

      <KeyTransposeBar
        originalKey={activeSong?.originalKey || 'C'}
        liveTargetKey={targetKey}
        canTransposeLive={canTransposeLive}
        localLocked={localLocked}
        capoFret={capoFret}
        accidentalPref={prefs.accidentalPref}
        showNashville={prefs.showNashville}
        displayMode={prefs.displayMode}
        fontSize={prefs.fontSize}
        columns={prefs.columns}
        theme={prefs.theme}
        onLiveKeyChange={handleLiveKeyChange}
        onToggleLocalLock={() => setLocalLocked((l) => !l)}
        onCapoChange={setCapoFret}
        onAccidentalPrefChange={(pref) => updatePref('accidentalPref', pref)}
        onToggleNashville={() => updatePref('showNashville', !prefs.showNashville)}
        onDisplayModeChange={(mode) => updatePref('displayMode', mode)}
        onFontSizeChange={(size) => updatePref('fontSize', size)}
        onToggleColumns={() => updatePref('columns', prefs.columns === 1 ? 2 : 1)}
        onToggleTheme={() => updatePref('theme', prefs.theme === 'dark' ? 'light' : 'dark')}
      />

      <ChordSheetViewer
        sections={sections}
        activeSectionId={activeSectionId}
        fontSize={prefs.fontSize}
        columns={prefs.columns}
        theme={prefs.theme}
        displayMode={prefs.displayMode}
        onSelectSection={handleSelectSection}
        scrollContainerRef={scrollContainerRef}
      />

      {/* Quick Song / Setlist Drawer */}
      {showDrawer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDrawer(false);
          }}
        >
          <aside className="flex h-full w-full max-w-sm flex-col border-l border-zinc-800 bg-zinc-900 p-5 text-zinc-100">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-400">
                Stage Switcher
              </h2>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-5 overflow-y-auto">
              {setlists.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase text-zinc-400">Setlists</h3>
                  <div className="space-y-1.5">
                    {setlists.map((sl) => (
                      <button
                        key={sl.id}
                        type="button"
                        onClick={() => {
                          setActiveSetlistId(sl.id);
                          const first = sl.items[0];
                          const song = first ? songs.find((s) => s.id === first.songId) : null;
                          if (song) {
                            selectSong(song, first.overrideKey, sl.id);
                          }
                        }}
                        className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                          activeSetlistId === sl.id
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                        }`}
                      >
                        {sl.name} ({sl.items.length})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase text-zinc-400">
                  Songs ({songs.length})
                </h3>
                <div className="space-y-1.5">
                  {songs.map((song) => (
                    <button
                      key={song.id}
                      type="button"
                      onClick={() => selectSong(song)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                        activeSongId === song.id
                          ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                          : 'bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{song.title}</span>
                        {song.versionLabel && (
                          <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                            {song.versionLabel}
                          </span>
                        )}
                      </span>
                      <span className="ml-2 font-mono text-amber-400">{song.originalKey}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      <OfflineQrModal
        isOpen={showQrModal}
        transport={webrtcTransport}
        onClose={() => setShowQrModal(false)}
      />
    </div>
  );
}
