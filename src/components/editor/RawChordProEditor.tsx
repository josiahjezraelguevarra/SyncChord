import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import {
  autoConvertToChordPro,
  extractSongMetadataFromText,
  parseChordProToSections,
  type DetectedSongMetadata,
} from '../../lib/chordEngine';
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
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {['Verse 1', 'Chorus', 'Bridge'].map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => insertSectionSnippet(label)}
                className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Convert Pasted Chords
          </button>
        </div>

        <textarea
          rows={18}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          placeholder={
            '{comment: Verse 1}\n[G]Amazing grace how [C]sweet the [G]sound\n\nOr paste Chords-Over-Lyrics and click "Auto-Convert Pasted Chords"!'
          }
          className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
        />
      </div>

      {/* Live Split Preview */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Live Chart Preview
          </span>
          <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs text-amber-300">
            Key: {previewKey}
          </span>
        </div>

        {sections.length === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">
            Start typing ChordPro or paste chords on the left to preview rendered chords.
          </p>
        ) : (
          <div className="max-h-[430px] space-y-5 overflow-y-auto pr-1">
            {sections.map((section) => (
              <div key={section.id} className="space-y-1.5">
                <h3 className="inline-block rounded bg-amber-500/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-300">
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
  );
}
