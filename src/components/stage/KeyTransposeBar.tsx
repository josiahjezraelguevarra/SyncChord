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
  onColumnsChange?: (columns: 1 | 2) => void;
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
  onColumnsChange,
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

  function handleSelectColumns(nextCols: 1 | 2) {
    if (onColumnsChange) {
      onColumnsChange(nextCols);
      return;
    }
    if (nextCols !== columns) {
      onToggleColumns();
    }
  }

  return (
    <div
      className={`relative border-b px-3 py-2 sm:px-4 sm:py-2.5 ${
        isLight ? 'border-zinc-200 bg-zinc-50 text-zinc-900' : 'border-zinc-800 bg-zinc-900 text-zinc-100'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {/* Band Live Key Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start">
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
              Key
            </span>

            <div className="inline-flex items-center rounded-xl border border-zinc-700/60 bg-zinc-950/90 p-0.5 text-zinc-100">
              <button
                type="button"
                onClick={() => stepKey(-1)}
                disabled={!canBroadcastKey}
                aria-label="Transpose down"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[32px] sm:min-w-[32px]"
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
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[32px] sm:min-w-[32px]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {liveTargetKey !== originalKey && (
              <span className={`text-[11px] ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                (Orig: {originalKey})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {capoInfo && (
              <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ring-1 ${
                isLight
                  ? 'bg-amber-100 text-amber-800 ring-amber-300'
                  : 'bg-amber-500/15 text-amber-400 ring-amber-500/30'
              }`}>
                Capo {capoInfo.capoFret} — Play {capoInfo.playedKey}
              </span>
            )}

            {showNashville && (
              <span className={`rounded-lg px-2 py-1 text-xs font-bold ring-1 ${
                isLight
                  ? 'bg-sky-100 text-sky-800 ring-sky-300'
                  : 'bg-sky-500/15 text-sky-400 ring-sky-500/30'
              }`}>
                Nashville (1-4-5)
              </span>
            )}
          </div>
        </div>

        {/* Local Musician Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition sm:min-h-[30px] ${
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

          <div
            role="group"
            aria-label="Column layout"
            className={`inline-flex items-center rounded-xl p-0.5 ${
              isLight
                ? 'bg-zinc-200 ring-1 ring-zinc-300'
                : 'bg-zinc-800/90 ring-1 ring-zinc-700/70'
            }`}
          >
            <button
              type="button"
              aria-pressed={columns === 1}
              title="One column layout"
              onClick={() => handleSelectColumns(1)}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition sm:min-h-[30px] ${
                columns === 1
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : isLight
                    ? 'text-zinc-700 hover:text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
              }`}
            >
              1 Col
            </button>
            <button
              type="button"
              aria-pressed={columns === 2}
              title="Two column layout"
              onClick={() => handleSelectColumns(2)}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition sm:min-h-[30px] ${
                columns === 2
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : isLight
                    ? 'text-zinc-700 hover:text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              2 Col
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleLocalLock}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:min-h-[34px] ${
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
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:min-h-[34px] ${
              showOverrides || capoFret > 0 || showNashville || accidentalPref !== 'auto'
                ? isLight
                  ? 'border border-amber-500/60 bg-amber-100 text-amber-900'
                  : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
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
        <div
          className={`mx-auto mt-3 max-h-[55dvh] max-w-6xl overflow-y-auto overscroll-contain rounded-2xl border p-4 shadow-xl ${
            isLight
              ? 'border-zinc-300 bg-white text-zinc-900'
              : 'border-zinc-700/70 bg-zinc-950 text-zinc-100'
          }`}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Capo */}
            <div>
              <label
                htmlFor="local-capo-select"
                className={`text-[11px] font-semibold uppercase ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}
              >
                Personal Capo
              </label>
              <SelectField
                id="local-capo-select"
                value={String(capoFret)}
                options={capoOptions}
                size="sm"
                tone="accent"
                theme={theme}
                className="mt-1"
                menuMinWidth={190}
                onChange={(val) => onCapoChange(Number(val))}
              />
            </div>

            {/* Accidentals */}
            <div>
              <span className={`block text-[11px] font-semibold uppercase ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                Accidentals
              </span>
              <div
                className={`mt-1 inline-flex w-full rounded-lg p-0.5 ring-1 ${
                  isLight ? 'bg-zinc-100 ring-zinc-300' : 'bg-zinc-900 ring-zinc-800'
                }`}
              >
                {(['auto', 'sharps', 'flats'] as const).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => onAccidentalPrefChange(pref)}
                    className={`min-h-[38px] flex-1 rounded-md py-1 text-xs font-semibold capitalize ${
                      accidentalPref === pref
                        ? 'bg-amber-500 text-zinc-950'
                        : isLight
                          ? 'text-zinc-700'
                          : 'text-zinc-300'
                    }`}
                  >
                    {pref}
                  </button>
                ))}
              </div>
            </div>

            {/* Nashville */}
            <div>
              <span className={`block text-[11px] font-semibold uppercase ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                Notation
              </span>
              <div className="mt-1 flex gap-1.5">
                <button
                  type="button"
                  onClick={onToggleNashville}
                  className={`min-h-[40px] w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    showNashville
                      ? 'bg-sky-500 text-zinc-950'
                      : isLight
                        ? 'bg-zinc-100 text-zinc-800 ring-1 ring-zinc-300'
                        : 'bg-zinc-900 text-zinc-200 ring-1 ring-zinc-800'
                  }`}
                >
                  NNS (1-4-5)
                </button>
              </div>
            </div>

            {/* Font Size + Theme */}
            <div>
              <span className={`block text-[11px] font-semibold uppercase ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                Font &amp; Stage Theme
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onFontSizeChange(Math.max(14, fontSize - 2))}
                  className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold ring-1 ${
                    isLight ? 'bg-zinc-100 text-zinc-800 ring-zinc-300' : 'bg-zinc-900 ring-zinc-800'
                  }`}
                >
                  A-
                </button>
                <span className={`w-10 text-center font-mono text-xs ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}>
                  {fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() => onFontSizeChange(Math.min(32, fontSize + 2))}
                  className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold ring-1 ${
                    isLight ? 'bg-zinc-100 text-zinc-800 ring-zinc-300' : 'bg-zinc-900 ring-zinc-800'
                  }`}
                >
                  A+
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle stage theme"
                  className={`ml-auto inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ${
                    isLight ? 'bg-zinc-100 text-zinc-800 ring-zinc-300' : 'bg-zinc-900 ring-zinc-800'
                  }`}
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      Light
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-sky-600" />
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
