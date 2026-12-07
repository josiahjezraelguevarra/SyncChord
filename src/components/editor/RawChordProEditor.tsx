import { useMemo, useState } from 'react';
import { Code2, Eye, Sparkles } from 'lucide-react';
import {
  autoConvertToChordPro,
  extractSongMetadataFromText,
  parseChordProToSections,
  type DetectedSongMetadata,
} from '../../lib/chordEngine';
import { getSectionColorStyle } from '../../lib/sectionColors';
import { ProgressionRow } from '../stage/ChordSheetViewer';

interface RawChordProEditorProps {
  value: string;
  originalKey: string;
  previewKey: string;
  onChange: (nextChordPro: string) => void;
  onMetadataDetected?: (meta: DetectedSongMetadata) => void;
}

export function RawChordProEditor({
  value,
  originalKey,
  previewKey,
  onChange,
  onMetadataDetected,
}: RawChordProEditorProps) {
  const [mobileTab, setMobileTab] = useState<'write' | 'preview'>('write');

  const sections = useMemo(
    () =>
      parseChordProToSections(value, {
        fromKey: originalKey,
        toKey: previewKey,
      }),
    [value, originalKey, previewKey],
  );

  function insertSectionSnippet(label: string) {
    const snippet = `{comment: ${label}}\n`;
    onChange(value.trim() ? `${value.trimEnd()}\n\n${snippet}` : snippet);
  }

  return (
    <div className="space-y-3">
      {/* Mobile Write / Preview Switcher */}
      <div
        role="tablist"
        aria-label="Editor view"
        className="grid grid-cols-2 rounded-xl bg-zinc-900 p-1 ring-1 ring-zinc-800 lg:hidden"
      >
        <button
          type="button"
          onClick={() => setMobileTab('write')}
          aria-pressed={mobileTab === 'write'}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
            mobileTab === 'write'
              ? 'bg-amber-500 text-zinc-950 shadow-sm'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Write Chords
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          aria-pressed={mobileTab === 'preview'}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
            mobileTab === 'preview'
              ? 'bg-amber-500 text-zinc-950 shadow-sm'
              : 'text-zinc-300 hover:text-white'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          Live Preview ({sections.length})
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`space-y-2.5 ${mobileTab === 'write' ? 'block' : 'hidden lg:block'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {['Verse 1', 'Chorus', 'Bridge'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => insertSectionSnippet(label)}
                  className="min-h-[36px] rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  + {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const meta = extractSongMetadataFromText(value);
                onChange(autoConvertToChordPro(value));
                if (
                  onMetadataDetected &&
                  (meta.title || meta.artist || meta.key || meta.tempoBpm || meta.timeSignature)
                ) {
                  onMetadataDetected(meta);
                }
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Auto-Convert Pasted Chords
            </button>
          </div>

          <textarea
            rows={16}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            placeholder={
              '{comment: Verse 1}\n[G]Amazing grace how [C]sweet the [G]sound\n\nOr paste Chords-Over-Lyrics and click "Auto-Convert Pasted Chords"!'
            }
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-base leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none sm:text-xs"
          />
        </div>

        {/* Live Split Preview */}
        <div
          className={`rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 ${
            mobileTab === 'preview' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Live Chart Preview
            </span>
            <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs text-amber-300">
              Key: {previewKey}
            </span>
          </div>

          {sections.length === 0 ? (
            <p className="py-12 text-center text-xs text-zinc-500">
              Start typing ChordPro or paste chords on the Write tab to preview rendered chords.
            </p>
          ) : (
            <div className="max-h-[60dvh] space-y-5 overflow-y-auto overscroll-contain pr-1 lg:max-h-[480px]">
              {sections.map((section) => (
                <div key={section.id} className="space-y-1.5">
                  <h3
                    className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      getSectionColorStyle(section.type, false).badge
                    }`}
                  >
                    {section.label}
                  </h3>
                  {section.lines.length === 0 ? (
                    <p className="text-xs italic text-zinc-500">Repeat section</p>
                  ) : (
                    <div className="space-y-1.5">
                      {section.lines.map((line, lineIdx) =>
                        line.isChordOnly && line.progressionTokens?.length ? (
                          <ProgressionRow key={lineIdx} tokens={line.progressionTokens} />
                        ) : (
                          <div key={lineIdx} className="flex flex-wrap items-end">
                            {line.items.map((item, itemIdx) => (
                              <span key={itemIdx} className="inline-flex flex-col pr-1">
                                <span className="min-h-[16px] font-mono text-xs font-bold text-amber-400">
                                  {item.chord || '\u00A0'}
                                </span>
                                <span className="whitespace-pre text-sm text-zinc-100">
                                  {item.lyrics || (line.isChordOnly ? ' ' : '')}
                                </span>
                              </span>
                            ))}
                          </div>
                        ),
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
