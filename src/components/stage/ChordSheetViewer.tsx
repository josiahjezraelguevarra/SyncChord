import { useEffect, useRef, type RefObject } from 'react';
import type { ParsedSection } from '../../lib/chordEngine';
import type { StageDisplayMode, StageTheme } from '../../lib/deviceIdentity';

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
  const isLight = theme === 'light';

  useEffect(() => {
    if (!activeSectionId) return;
    const node = sectionRefs.current.get(activeSectionId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeSectionId]);

  if (sections.length === 0) {
    return (
      <div
        className={`flex flex-1 items-center justify-center p-8 text-sm ${
          isLight ? 'text-zinc-500' : 'text-zinc-400'
        }`}
      >
        This song has no ChordPro content yet.
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Clickable Section Jump Pills */}
      <nav
        aria-label="Song sections"
        className={`flex gap-1.5 overflow-x-auto border-b px-4 py-2.5 ${
          isLight ? 'border-zinc-200 bg-zinc-100/90' : 'border-zinc-800 bg-zinc-900/90'
        }`}
      >
        {sections.map((section) => {
          const isActive = section.id === activeSectionId;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSelectSection(section.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider transition ${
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
        className={`flex-1 overflow-y-auto px-4 py-5 sm:px-6 ${
          isLight ? 'bg-white text-zinc-950' : 'bg-zinc-950 text-zinc-50'
        }`}
      >
        <div
          className={`mx-auto max-w-6xl gap-6 ${
            columns === 2 ? 'columns-1 md:columns-2 md:gap-8' : 'space-y-6'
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
                className={`mb-6 break-inside-avoid rounded-2xl border p-4 transition ${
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

                {displayMode === 'lyrics' ? (
                  <div className="space-y-2.5">
                    {(() => {
                      const lyricLines = section.lines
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
                      const chordLines = section.lines
                        .map((line) => line.items.map((it) => it.chord.trim()).filter(Boolean))
                        .filter((chords) => chords.length > 0);
                      if (chordLines.length === 0) {
                        return (
                          <p className="text-xs italic text-zinc-500">
                            No chords in this section
                          </p>
                        );
                      }
                      return chordLines.map((chords, lineIdx) => (
                        <div key={lineIdx} className="flex flex-wrap items-center gap-2">
                          {chords.map((chord, chordIdx) => (
                            <span
                              key={chordIdx}
                              className={`rounded-lg px-2.5 py-0.5 font-mono text-[0.95em] font-extrabold ${
                                isLight
                                  ? 'bg-amber-100/80 text-amber-800'
                                  : 'bg-zinc-800/80 text-amber-400 ring-1 ring-zinc-700/70'
                              }`}
                            >
                              {chord}
                            </span>
                          ))}
                        </div>
                      ));
                    })()}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {section.lines.map((line, lineIdx) => (
                      <div
                        key={lineIdx}
                        className="flex flex-wrap items-end leading-snug"
                      >
                        {line.items.map((item, itemIdx) => (
                          <span key={itemIdx} className="inline-flex flex-col pr-1.5">
                            <span
                              className={`min-h-[1.2em] font-mono text-[0.88em] font-extrabold leading-tight ${
                                isLight ? 'text-amber-700' : 'text-amber-400'
                              }`}
                            >
                              {item.chord || '\u00A0'}
                            </span>
                            <span className="whitespace-pre font-medium">
                              {item.lyrics || (line.isChordOnly ? ' ' : '')}
                            </span>
                          </span>
                        ))}
                      </div>
                    ))}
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
