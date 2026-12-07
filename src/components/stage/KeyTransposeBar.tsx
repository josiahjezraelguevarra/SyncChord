import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Lock,
  Moon,
  SlidersHorizontal,
  Sun,
  Unlock,
} from 'lucide-react';
import {
  ALL_KEYS,
  calculateCapo,
  isFlatKey,
  noteToSemitone,
  semitoneToNote,
} from '../../lib/chordEngine';
import type { AccidentalPref, StageDisplayMode, StageTheme } from '../../lib/deviceIdentity';
import { SelectField } from '../ui/SelectField';

const KEY_OPTIONS = ALL_KEYS.map((k) => ({ value: k, label: k }));

interface KeyTransposeBarProps {
  originalKey: string;
  liveTargetKey: string;
  canTransposeLive: boolean;
  localLocked: boolean;
  capoFret: number;
  accidentalPref: AccidentalPref;
  showNashville: boolean;
  displayMode?: StageDisplayMode;
  fontSize: number;
  columns: 1 | 2;
  theme: StageTheme;
  onLiveKeyChange: (nextKey: string) => void;
  onToggleLocalLock: () => void;
  onCapoChange: (fret: number) => void;
  onAccidentalPrefChange: (pref: AccidentalPref) => void;
  onToggleNashville: () => void;
  onDisplayModeChange?: (mode: StageDisplayMode) => void;
  onFontSizeChange: (size: number) => void;
  onToggleColumns: () => void;
  onToggleTheme: () => void;
}

export function KeyTransposeBar({
  originalKey,
  liveTargetKey,
  canTransposeLive,
  localLocked,
  capoFret,
  accidentalPref,
  showNashville,
  displayMode = 'both',
  fontSize,
  columns,
  theme,
  onLiveKeyChange,
  onToggleLocalLock,
  onCapoChange,
  onAccidentalPrefChange,
  onToggleNashville,
  onDisplayModeChange,
  onFontSizeChange,
  onToggleColumns,
  onToggleTheme,
}: KeyTransposeBarProps) {
  const [showOverrides, setShowOverrides] = useState(false);

  const canBroadcastKey = canTransposeLive && !localLocked;
  const capoInfo = capoFret > 0 ? calculateCapo(liveTargetKey, capoFret, accidentalPref) : null;
  const isLight = theme === 'light';

  const capoOptions = useMemo(
    () => [
      { value: '0', label: 'No Capo (0)' },
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((fret) => {
        const info = calculateCapo(liveTargetKey, fret, accidentalPref);
        return {
          value: String(fret),
          label: `Capo ${fret} (Play ${info.playedKey})`,
        };
      }),
    ],
    [liveTargetKey, accidentalPref],
  );

  function stepKey(delta: number) {
    if (!canBroadcastKey) return;
    const idx = noteToSemitone(liveTargetKey);
    const nextIdx = ((idx + delta) % 12 + 12) % 12;
    const preferFlats = isFlatKey(ALL_KEYS[nextIdx]);
    onLiveKeyChange(semitoneToNote(nextIdx, preferFlats));
  }

  return (
    <div
      className={`relative border-b px-4 py-2.5 ${
        isLight ? 'border-zinc-200 bg-zinc-50 text-zinc-900' : 'border-zinc-800 bg-zinc-900 text-zinc-100'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        {/* Band Live Key Stepper */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Key
          </span>

          <div className="inline-flex items-center rounded-xl border border-zinc-700/60 bg-zinc-950/80 p-0.5 text-zinc-100">
            <button
              type="button"
              onClick={() => stepKey(-1)}
              disabled={!canBroadcastKey}
              aria-label="Transpose down"
              className="rounded-lg p-1.5 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <SelectField
              ariaLabel="Live band key"
              value={liveTargetKey}
              options={KEY_OPTIONS}
              disabled={!canBroadcastKey}
              size="inline"
              tone="accent"
              theme="dark"
              menuMinWidth={96}
              className="w-16"
              onChange={onLiveKeyChange}
            />

            <button
              type="button"
              onClick={() => stepKey(1)}
              disabled={!canBroadcastKey}
              aria-label="Transpose up"
              className="rounded-lg p-1.5 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {liveTargetKey !== originalKey && (
            <span className="text-[11px] text-zinc-400">(Orig: {originalKey})</span>
          )}

          {capoInfo && (
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-400 ring-1 ring-amber-500/30">
              Capo {capoInfo.capoFret} — Play {capoInfo.playedKey}
            </span>
          )}

          {showNashville && (
            <span className="rounded-lg bg-sky-500/15 px-2 py-1 text-xs font-bold text-sky-400 ring-1 ring-sky-500/30">
              Nashville (1-4-5)
            </span>
          )}
        </div>

        {/* Local Musician Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Stage view mode"
            className={`inline-flex items-center rounded-xl p-0.5 ${
              isLight
                ? 'bg-zinc-200 ring-1 ring-zinc-300'
                : 'bg-zinc-800/90 ring-1 ring-zinc-700/70'
            }`}
          >
            {(
              [
                { value: 'both', label: 'Both', title: 'Show chords and lyrics' },
                { value: 'lyrics', label: 'Lyrics', title: 'Hide chords (Lyrics only)' },
                { value: 'chords', label: 'Chords', title: 'Hide lyrics (Chords only)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={displayMode === opt.value}
                title={opt.title}
                onClick={() => onDisplayModeChange?.(opt.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  displayMode === opt.value
                    ? 'bg-amber-500 text-zinc-950 shadow-sm'
                    : isLight
                      ? 'text-zinc-700 hover:text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleLocalLock}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              localLocked
                ? 'bg-amber-500 text-zinc-950'
                : isLight
                  ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            {localLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {localLocked ? 'View Locked' : 'Lock My View'}
          </button>

          <button
            type="button"
            onClick={() => setShowOverrides((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              showOverrides || capoFret > 0 || showNashville || accidentalPref !== 'auto'
                ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                : isLight
                  ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Local Override
          </button>
        </div>
      </div>

      {/* Musician Local Override Drawer */}
      {showOverrides && (
        <div className="mx-auto mt-3 max-w-6xl rounded-2xl border border-zinc-700/70 bg-zinc-950 p-4 text-zinc-100 shadow-xl">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Capo */}
            <div>
              <label htmlFor="local-capo-select" className="text-[11px] font-semibold uppercase text-zinc-400">
                Personal Capo
              </label>
              <SelectField
                id="local-capo-select"
                value={String(capoFret)}
                options={capoOptions}
                size="sm"
                tone="accent"
                theme="dark"
                className="mt-1"
                menuMinWidth={190}
                onChange={(val) => onCapoChange(Number(val))}
              />
            </div>

            {/* Accidentals */}
            <div>
              <span className="block text-[11px] font-semibold uppercase text-zinc-400">
                Accidentals
              </span>
              <div className="mt-1 inline-flex w-full rounded-lg bg-zinc-900 p-0.5 ring-1 ring-zinc-800">
                {(['auto', 'sharps', 'flats'] as const).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => onAccidentalPrefChange(pref)}
                    className={`flex-1 rounded-md py-1 text-xs font-semibold capitalize ${
                      accidentalPref === pref ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300'
                    }`}
                  >
                    {pref}
                  </button>
                ))}
              </div>
            </div>

            {/* Nashville + Columns + Theme */}
            <div>
              <span className="block text-[11px] font-semibold uppercase text-zinc-400">
                Notation &amp; Layout
              </span>
              <div className="mt-1 flex gap-1.5">
                <button
                  type="button"
                  onClick={onToggleNashville}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    showNashville
                      ? 'bg-sky-500 text-zinc-950'
                      : 'bg-zinc-900 text-zinc-200 ring-1 ring-zinc-800'
                  }`}
                >
                  NNS (1-4-5)
                </button>
                <button
                  type="button"
                  onClick={onToggleColumns}
                  aria-label="Toggle columns"
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 ring-1 ring-zinc-800"
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  {columns} Col
                </button>
              </div>
            </div>

            {/* Font Size + Theme */}
            <div>
              <span className="block text-[11px] font-semibold uppercase text-zinc-400">
                Font &amp; Stage Theme
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))}
                  className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-bold ring-1 ring-zinc-800"
                >
                  A-
                </button>
                <span className="w-10 text-center font-mono text-xs text-zinc-300">
                  {fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() => onFontSizeChange(Math.min(32, fontSize + 2))}
                  className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-bold ring-1 ring-zinc-800"
                >
                  A+
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle stage theme"
                  className="ml-auto inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold ring-1 ring-zinc-800"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      Light
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-sky-400" />
                      Dark
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
