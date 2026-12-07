import { useMemo, useState } from 'react';
import { Radio } from 'lucide-react';
import { calculateCapo, parseChordProToSections } from '../../lib/chordEngine';
import { getSectionColorStyle } from '../../lib/sectionColors';

const SAMPLE_CHART = [
  '{comment: Chorus}',
  '[G]Grace like a [D/F#]river, [Em7]flowing so [C2]free',
  '[G]Every [D]voice singing [C2]out in [G]harmony',
].join('\n');

const DEMO_KEYS = ['G', 'A', 'Bb', 'C'] as const;

export function InteractiveHeroPreview() {
  const [targetKey, setTargetKey] = useState<(typeof DEMO_KEYS)[number]>('G');
  const [capoTwo, setCapoTwo] = useState(false);
  const [showNashville, setShowNashville] = useState(false);

  const capoFret = capoTwo ? 2 : 0;
  const capoInfo = useMemo(
    () => (capoFret > 0 ? calculateCapo(targetKey, capoFret) : null),
    [targetKey, capoFret],
  );

  const sections = useMemo(
    () =>
      parseChordProToSections(SAMPLE_CHART, {
        fromKey: 'G',
        toKey: targetKey,
        capoFret,
        showNashville,
      }),
    [targetKey, capoFret, showNashville],
  );

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 shadow-2xl ring-1 ring-white/5 sm:p-5">
      {/* Mock Live Stage Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Interactive Live Preview
          </span>
          <p className="text-xs text-zinc-400">Try transposing, Capo 2, or Nashville numbers</p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
          <Radio className="h-3 w-3" />
          4 Bandmates Synced
        </span>
      </div>

      {/* Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-zinc-950 p-1 ring-1 ring-zinc-800">
          {DEMO_KEYS.map((keyName) => (
            <button
              key={keyName}
              type="button"
              onClick={() => setTargetKey(keyName)}
              aria-pressed={targetKey === keyName}
              className={`min-h-[40px] min-w-[40px] rounded-lg px-2.5 font-mono text-xs font-bold transition ${
                targetKey === keyName
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {keyName}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setCapoTwo((prev) => !prev)}
          aria-pressed={capoTwo}
          className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition ${
            capoTwo
              ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50'
              : 'bg-zinc-950 text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800'
          }`}
        >
          {capoInfo ? `Capo 2 — Play ${capoInfo.playedKey}` : 'Capo 2'}
        </button>

        <button
          type="button"
          onClick={() => setShowNashville((prev) => !prev)}
          aria-pressed={showNashville}
          className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition ${
            showNashville
              ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50'
              : 'bg-zinc-950 text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800'
          }`}
        >
          Nashville (1-4-5)
        </button>
      </div>

      {/* Rendered Chord Chart */}
      <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
        {sections.map((section) => (
          <div key={section.id} className="space-y-3">
            <span
              className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                getSectionColorStyle(section.type, false).badgeActive
              }`}
            >
              {section.label}
            </span>
            <div className="space-y-2.5">
              {section.lines.map((line, lineIdx) => (
                <div key={lineIdx} className="flex flex-wrap items-end">
                  {line.items.map((item, itemIdx) => (
                    <span key={itemIdx} className="inline-flex flex-col pr-1.5">
                      <span className="min-h-[18px] font-mono text-xs font-extrabold text-amber-400">
                        {item.chord || '\u00A0'}
                      </span>
                      <span className="whitespace-pre text-sm font-medium text-zinc-100">
                        {item.lyrics}
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
