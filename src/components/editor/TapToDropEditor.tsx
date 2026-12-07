import { useMemo, useState } from 'react';
import { ClipboardPaste, Plus, Trash2, X } from 'lucide-react';
import {
  autoConvertToChordPro,
  classifySectionType,
  extractSongMetadataFromText,
  getSmartChordsForKey,
  type DetectedSongMetadata,
} from '../../lib/chordEngine';
import { getSectionColorStyle } from '../../lib/sectionColors';

interface TapToDropEditorProps {
  value: string;
  originalKey: string;
  onChange: (nextChordPro: string) => void;
  onMetadataDetected?: (meta: DetectedSongMetadata) => void;
}

interface WordSlot {
  slotIndex: number;
  chord: string;
  word: string;
}

interface EditableLine {
  lineIndex: number;
  kind: 'section' | 'blank' | 'lyric';
  sectionLabel?: string;
  slots: WordSlot[];
}

function parseLineSlots(rawLine: string): WordSlot[] {
  const slots: WordSlot[] = [];
  // Match optional leading [Chord] immediately followed by non-space text (or trailing spaces)
  const regex = /(?:\[([^\]]+)\])?([^\s[]+)|\[([^\]]+)\]/g;
  let match: RegExpExecArray | null = regex.exec(rawLine);
  let idx = 0;
  while (match !== null) {
    if (match[3]) {
      slots.push({ slotIndex: idx, chord: match[3], word: '' });
    } else {
      slots.push({ slotIndex: idx, chord: match[1] ?? '', word: match[2] ?? '' });
    }
    idx += 1;
    match = regex.exec(rawLine);
  }
  return slots;
}

function serializeLineSlots(slots: WordSlot[]): string {
  return slots
    .map((slot) => {
      const prefix = slot.chord ? `[${slot.chord}]` : '';
      return `${prefix}${slot.word}`;
    })
    .filter((token) => token.length > 0)
    .join(' ');
}

function parseEditableLines(content: string): EditableLine[] {
  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  return rawLines.map((line, lineIndex) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return { lineIndex, kind: 'blank', slots: [] };
    }
    const commentMatch = /^\{(?:comment|c):\s*([^}]+)\}$/i.exec(trimmed);
    if (commentMatch) {
      return {
        lineIndex,
        kind: 'section',
        sectionLabel: commentMatch[1].trim(),
        slots: [],
      };
    }
    if (/^\{[a-z_]+\s*:[^}]*\}$/i.test(trimmed)) {
      return { lineIndex, kind: 'blank', slots: [] };
    }
    return {
      lineIndex,
      kind: 'lyric',
      slots: parseLineSlots(line),
    };
  });
}

export function TapToDropEditor({
  value,
  originalKey,
  onChange,
  onMetadataDetected,
}: TapToDropEditorProps) {
  const [selectedTarget, setSelectedTarget] = useState<{
    lineIndex: number;
    slotIndex: number;
  } | null>(null);
  const [customChord, setCustomChord] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  const lines = useMemo(() => parseEditableLines(value), [value]);
  const palette = useMemo(() => getSmartChordsForKey(originalKey), [originalKey]);

  const activeSlot = useMemo(() => {
    if (!selectedTarget) return null;
    const line = lines[selectedTarget.lineIndex];
    if (!line || line.kind !== 'lyric') return null;
    return line.slots[selectedTarget.slotIndex] ?? null;
  }, [lines, selectedTarget]);

  function updateSlotChord(lineIndex: number, slotIndex: number, nextChord: string) {
    const rawLines = value.replace(/\r\n/g, '\n').split('\n');
    const parsedLine = lines[lineIndex];
    if (!parsedLine || parsedLine.kind !== 'lyric') {
      return;
    }

    const nextSlots = parsedLine.slots.map((slot) =>
      slot.slotIndex === slotIndex ? { ...slot, chord: nextChord.trim() } : slot,
    );
    rawLines[lineIndex] = serializeLineSlots(nextSlots);
    onChange(rawLines.join('\n'));
    setSelectedTarget(null);
    setCustomChord('');
  }

  function appendSection(label: string) {
    const prefix = value.trim().length > 0 ? `${value.trimEnd()}\n\n` : '';
    onChange(`${prefix}{comment: ${label}}\nType lyrics here`);
  }

  function handleApplyPaste() {
    if (!pasteDraft.trim()) {
      setShowPasteBox(false);
      return;
    }
    const meta = extractSongMetadataFromText(pasteDraft);
    const converted = autoConvertToChordPro(pasteDraft);
    onChange(value.trim() ? `${value.trimEnd()}\n\n${converted}` : converted);
    if (
      onMetadataDetected &&
      (meta.title || meta.artist || meta.key || meta.tempoBpm || meta.timeSignature)
    ) {
      onMetadataDetected(meta);
    }
    setPasteDraft('');
    setShowPasteBox(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-zinc-400">Insert Section:</span>
          {['Verse', 'Pre-Chorus', 'Chorus', 'Bridge'].map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => appendSection(label)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              <Plus className="h-3.5 w-3.5 text-amber-400" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowPasteBox((prev) => !prev)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
          Paste Lyrics / Chords
        </button>
      </div>

      {showPasteBox && (
        <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-zinc-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">
              Paste plain lyrics or Chords-Over-Lyrics (auto-converts to ChordPro)
            </span>
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <textarea
            rows={5}
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            placeholder={'[Verse 1]\nG              C\nAmazing grace how sweet the sound'}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-base text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none sm:text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyPaste}
              className="min-h-[40px] rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Convert &amp; Append
            </button>
          </div>
        </div>
      )}

      {/* Interactive Tap-to-Drop Canvas */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 sm:p-5">
        <p className="mb-3 text-xs text-zinc-400">
          Tap any word below to drop or edit a chord above it (Key of{' '}
          <span className="font-semibold text-amber-300">{originalKey}</span>).
        </p>

        {lines.length === 0 || (lines.length === 1 && lines[0].kind === 'blank') ? (
          <div className="rounded-xl border border-dashed border-zinc-800 py-8 text-center text-xs text-zinc-500">
            No lyrics yet. Click &ldquo;Paste Lyrics / Chords&rdquo; or insert a section above, or
            switch to Raw ChordPro mode.
          </div>
        ) : (
          <div className="space-y-3">
            {lines.map((line) => {
              if (line.kind === 'blank') {
                return <div key={line.lineIndex} className="h-2" />;
              }
              if (line.kind === 'section') {
                const sectionType = classifySectionType(line.sectionLabel ?? '');
                return (
                  <div
                    key={line.lineIndex}
                    className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      getSectionColorStyle(sectionType, false).badge
                    }`}
                  >
                    {line.sectionLabel}
                  </div>
                );
              }

              return (
                <div key={line.lineIndex} className="flex flex-wrap items-end gap-x-1.5 gap-y-2">
                  {line.slots.map((slot) => {
                    const isSelected =
                      selectedTarget?.lineIndex === line.lineIndex &&
                      selectedTarget?.slotIndex === slot.slotIndex;

                    return (
                      <button
                        key={slot.slotIndex}
                        type="button"
                        onClick={() => {
                          setSelectedTarget({
                            lineIndex: line.lineIndex,
                            slotIndex: slot.slotIndex,
                          });
                          setCustomChord(slot.chord);
                        }}
                        className={`group flex min-h-[44px] flex-col items-start rounded-lg px-2 py-1.5 text-left transition ${
                          isSelected
                            ? 'bg-amber-500/20 ring-2 ring-amber-400'
                            : 'hover:bg-zinc-800/80'
                        }`}
                      >
                        <span
                          className={`min-h-[18px] font-mono text-xs font-bold ${
                            slot.chord
                              ? 'text-amber-400'
                              : 'text-zinc-700 group-hover:text-zinc-400'
                          }`}
                        >
                          {slot.chord || '+'}
                        </span>
                        <span className="text-sm text-zinc-100">
                          {slot.word || '\u00A0'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky Key-Aware Chord Palette Drawer */}
      {selectedTarget && activeSlot && (
        <div className="safe-mb sticky bottom-3 z-30 max-h-[55dvh] overflow-y-auto overscroll-contain rounded-2xl border border-amber-500/40 bg-zinc-900/95 p-4 shadow-2xl shadow-black/70 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Assign Chord
              </span>
              <p className="text-xs text-zinc-400">
                Word:{' '}
                <span className="font-semibold text-zinc-100">
                  {activeSlot.word || '(instrumental beat)'}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {activeSlot.chord && (
                <button
                  type="button"
                  onClick={() =>
                    updateSlotChord(selectedTarget.lineIndex, selectedTarget.slotIndex, '')
                  }
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
              <button
                type="button"
                aria-label="Close chord picker"
                onClick={() => setSelectedTarget(null)}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 space-y-2.5">
            <div>
              <span className="text-[11px] font-medium uppercase text-zinc-400">
                Diatonic ({originalKey})
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {palette.diatonic.map((chord) => (
                  <button
                    key={chord}
                    type="button"
                    onClick={() =>
                      updateSlotChord(selectedTarget.lineIndex, selectedTarget.slotIndex, chord)
                    }
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold transition ${
                      activeSlot.chord === chord
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-800 text-amber-300 hover:bg-zinc-700'
                    }`}
                  >
                    {chord}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-[11px] font-medium uppercase text-zinc-400">
                Slash / Sus / Borrowed
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {palette.extras.map((chord) => (
                  <button
                    key={chord}
                    type="button"
                    onClick={() =>
                      updateSlotChord(selectedTarget.lineIndex, selectedTarget.slotIndex, chord)
                    }
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                      activeSlot.chord === chord
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-950 text-zinc-200 ring-1 ring-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {chord}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateSlotChord(selectedTarget.lineIndex, selectedTarget.slotIndex, customChord);
              }}
              className="flex gap-2 pt-1"
            >
              <input
                type="text"
                value={customChord}
                onChange={(e) => setCustomChord(e.target.value)}
                placeholder="Custom e.g. F#m7/A"
                className="min-h-[42px] flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-base text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none sm:text-xs"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Apply
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
