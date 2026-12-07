import { useEffect, useRef, type RefObject } from 'react';
import { Music2 } from 'lucide-react';
import type { ParsedSection, ProgressionToken } from '../../lib/chordEngine';
import type { StageDisplayMode, StageTheme } from '../../lib/deviceIdentity';

export function ProgressionRow({
  tokens,
  isLight = false,
  compact = false,
}: {
  tokens: ProgressionToken[];
  isLight?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-wrap items-center leading-snug ${compact ? 'gap-1' : 'gap-1.5'}`}>
      {tokens.map((tok, idx) => {
        if (tok.kind === 'chord') {
          return (
            <span
              key={idx}
              className={`rounded-lg py-0.5 font-mono text-[0.95em] font-extrabold ${
                compact ? 'px-2' : 'px-2.5'
              } ${
                isLight
                  ? 'bg-amber-100/80 text-amber-800'
                  : 'bg-zinc-800/80 text-amber-400 ring-1 ring-zinc-700/70'
              }`}
            >
              {tok.text}
            </span>
          );
        }
        if (tok.kind === 'bar') {
          return (
            <span
              key={idx}
              className={`px-0.5 font-mono text-base font-bold ${
                isLight ? 'text-amber-700/70' : 'text-amber-400/75'
              }`}
            >
              {tok.text}
            </span>
          );
        }
        if (tok.kind === 'cue') {
          return (
            <span
              key={idx}
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                isLight
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
              }`}
            >
              {tok.text}
            </span>
          );
        }
        return (
          <span
            key={idx}
            className={`px-0.5 font-mono text-sm ${
              isLight ? 'text-zinc-500' : 'text-zinc-400'
            }`}
          >
            {tok.text === '-' ? '–' : tok.text}
          </span>
        );
      })}
    </div>
  );
}

interface ChordSheetViewerProps {
  sections: ParsedSection[];
  activeSectionId: string;
  fontSize: number;
  columns: 1 | 2;
  theme: StageTheme;
  displayMode?: StageDisplayMode;
  onSelectSection: (sectionId: string) => void;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
}

export function ChordSheetViewer({
  sections,
  activeSectionId,
  fontSize,
  columns,
  theme,
  displayMode = 'both',
  onSelectSection,
  scrollContainerRef,
}: ChordSheetViewerProps) {
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());
  const pillRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const isLight = theme === 'light';

  useEffect(() => {
    if (!activeSectionId) return;
    const node = sectionRefs.current.get(activeSectionId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const pill = pillRefs.current.get(activeSectionId);
    if (pill && typeof pill.scrollIntoView === 'function') {
      pill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeSectionId]);

  if (sections.length === 0) {
    return (
      <div
        className={`flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center ${
          isLight ? 'text-zinc-500' : 'text-zinc-400'
        }`}
      >
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
            isLight ? 'bg-zinc-100 text-zinc-400' : 'bg-zinc-900 text-zinc-500 ring-1 ring-zinc-800'
          }`}
        >
          <Music2 className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium">This song has no ChordPro content yet.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Clickable Section Jump Pills */}
      <nav
        aria-label="Song sections"
        className={`scrollbar-none flex snap-x snap-mandatory touch-pan-x gap-2 overflow-x-auto border-b px-3 py-2 sm:px-4 sm:py-2.5 ${
          isLight ? 'border-zinc-200 bg-zinc-100/90' : 'border-zinc-800 bg-zinc-900/90'
        }`}
      >
        {sections.map((section) => {
          const isActive = section.id === activeSectionId;
          return (
            <button
              key={section.id}
              ref={(el) => {
                if (el) {
                  pillRefs.current.set(section.id, el);
                } else {
                  pillRefs.current.delete(section.id);
                }
              }}
              type="button"
              onClick={() => onSelectSection(section.id)}
              className={`min-h-[36px] shrink-0 snap-start rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                isActive
                  ? 'bg-amber-500 text-zinc-950 shadow'
                  : isLight
                    ? 'bg-white text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-200'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {section.label}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Stage Chart */}
      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-y-auto overscroll-contain px-3 py-4 pb-16 sm:px-6 sm:py-5 ${
          isLight ? 'bg-white text-zinc-950' : 'bg-zinc-950 text-zinc-50'
        }`}
      >
        <div
          data-columns={columns}
          className={`mx-auto max-w-6xl ${
            columns === 2
              ? 'columns-2 gap-2.5 sm:gap-5 md:gap-8'
              : 'space-y-4 sm:space-y-6'
          }`}
          style={{ fontSize: `${fontSize}px` }}
        >
          {sections.map((section) => {
            const isActive = section.id === activeSectionId;
            return (
              <section
                key={section.id}
                ref={(el) => {
                  if (el) {
                    sectionRefs.current.set(section.id, el);
                  } else {
                    sectionRefs.current.delete(section.id);
                  }
                }}
                onClick={() => onSelectSection(section.id)}
                className={`min-w-0 break-inside-avoid overflow-hidden rounded-2xl border transition ${
                  columns === 2 ? 'mb-3 p-2.5 sm:mb-5 sm:p-4' : 'mb-4 p-4 sm:mb-6'
                } ${
                  isActive
                    ? isLight
                      ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-400/40'
                      : 'border-amber-500/60 bg-amber-500/5 ring-1 ring-amber-400/30'
                    : isLight
                      ? 'border-zinc-200 bg-zinc-50/60'
                      : 'border-zinc-800/80 bg-zinc-900/40'
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      isActive
                        ? 'bg-amber-500 text-zinc-950'
                        : isLight
                          ? 'bg-zinc-200 text-zinc-800'
                          : 'bg-zinc-800 text-amber-300'
                    }`}
                  >
                    {section.label}
                  </span>
                </div>

                {section.lines.length === 0 ? (
                  <p className="text-xs italic text-zinc-500">Repeat section</p>
                ) : displayMode === 'lyrics' ? (
                  <div className="space-y-2.5">
                    {(() => {
                      const lyricLines = section.lines
                        .filter((line) => !line.isChordOnly)
                        .map((line) => line.items.map((it) => it.lyrics).join(''))
                        .filter((text) => text.trim().length > 0);
                      if (lyricLines.length === 0) {
                        return <p className="text-xs italic text-zinc-500">Instrumental</p>;
                      }
                      return lyricLines.map((text, lineIdx) => (
                        <p key={lineIdx} className="whitespace-pre-wrap font-medium leading-relaxed">
                          {text}
                        </p>
                      ));
                    })()}
                  </div>
                ) : displayMode === 'chords' ? (
                  <div className="space-y-2.5">
                    {(() => {
                      const chordRows = section.lines
                        .map((line) => {
                          if (line.isChordOnly && line.progressionTokens?.length) {
                            return { type: 'tokens' as const, tokens: line.progressionTokens };
                          }
                          const chords = line.items.map((it) => it.chord.trim()).filter(Boolean);
                          if (chords.length === 0) return null;
                          return { type: 'chords' as const, chords };
                        })
                        .filter((row): row is NonNullable<typeof row> => row !== null);

                      if (chordRows.length === 0) {
                        return (
                          <p className="text-xs italic text-zinc-500">
                            No chords in this section
                          </p>
                        );
                      }
                      return chordRows.map((row, lineIdx) =>
                        row.type === 'tokens' ? (
                          <ProgressionRow
                            key={lineIdx}
                            tokens={row.tokens}
                            isLight={isLight}
                            compact={columns === 2}
                          />
                        ) : (
                          <div key={lineIdx} className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            {row.chords.map((chord, chordIdx) => (
                              <span
                                key={chordIdx}
                                className={`rounded-lg py-0.5 font-mono text-[0.95em] font-extrabold ${
                                  columns === 2 ? 'px-2' : 'px-2.5'
                                } ${
                                  isLight
                                    ? 'bg-amber-100/80 text-amber-800'
                                    : 'bg-zinc-800/80 text-amber-400 ring-1 ring-zinc-700/70'
                                }`}
                              >
                                {chord}
                              </span>
                            ))}
                          </div>
                        ),
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {section.lines.map((line, lineIdx) =>
                      line.isChordOnly && line.progressionTokens?.length ? (
                        <ProgressionRow
                          key={lineIdx}
                          tokens={line.progressionTokens}
                          isLight={isLight}
                          compact={columns === 2}
                        />
                      ) : (
                        <div
                          key={lineIdx}
                          className="flex flex-wrap items-end leading-snug"
                        >
                          {line.items.map((item, itemIdx) => (
                            <span key={itemIdx} className="inline-flex max-w-full flex-col pr-1.5">
                              <span
                                className={`min-h-[1.2em] font-mono text-[0.88em] font-extrabold leading-tight ${
                                  isLight ? 'text-amber-700' : 'text-amber-400'
                                }`}
                              >
                                {item.chord || '\u00A0'}
                              </span>
                              <span className="whitespace-pre-wrap break-words font-medium">
                                {item.lyrics || (line.isChordOnly ? ' ' : '')}
                              </span>
                            </span>
                          ))}
                        </div>
                      ),
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
