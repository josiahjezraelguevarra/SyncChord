import {
  ChordLyricsPair,
  ChordProFormatter,
  ChordProParser,
  ChordsOverWordsParser,
  Comment,
  Tag,
} from 'chordsheetjs';
import type { AccidentalPref } from './deviceIdentity';

export const ALL_KEYS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export const FLAT_NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const NOTE_TO_INDEX: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_KEY_NAMES = new Set([
  'F',
  'Bb',
  'Eb',
  'Ab',
  'Db',
  'Gb',
  'Cb',
  'Dm',
  'Gm',
  'Cm',
  'Fm',
  'Bbm',
  'Ebm',
  'Abm',
]);

// Nashville major scale semitone offsets relative to key root
const MAJOR_SEMITONE_TO_DEGREE: Record<number, string> = {
  0: '1',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: '#4',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7',
};

export interface ChordLyricItem {
  chord: string;
  lyrics: string;
}

export interface ParsedLine {
  items: ChordLyricItem[];
  isChordOnly: boolean;
}

export interface ParsedSection {
  id: string;
  label: string;
  type: 'intro' | 'verse' | 'chorus' | 'bridge' | 'pre-chorus' | 'tag' | 'outro' | 'section';
  lines: ParsedLine[];
}

export interface CapoResult {
  soundingKey: string;
  playedKey: string;
  capoFret: number;
  semitoneShift: number;
}

export interface ParseChordProOptions {
  fromKey?: string;
  toKey?: string;
  capoFret?: number;
  accidentalPref?: AccidentalPref;
  showNashville?: boolean;
}

function normalizePitchNote(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'C';
  }
  const letter = trimmed[0].toUpperCase();
  const accidental = trimmed[1] === '#' || trimmed[1] === 'b' ? trimmed[1] : '';
  return `${letter}${accidental}`;
}

export function noteToSemitone(note: string): number {
  const clean = normalizePitchNote(note.replace(/m(aj)?.*$/i, ''));
  return NOTE_TO_INDEX[clean] ?? 0;
}

/**
 * Returns true if the given musical key conventionally spells accidentals with flats.
 */
export function isFlatKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) {
    return false;
  }
  const match = /^([A-Ga-g])([#b]?)(m?)/.exec(trimmed);
  if (!match) {
    return false;
  }
  const normalized = `${match[1].toUpperCase()}${match[2]}${match[3].toLowerCase()}`;
  return FLAT_KEY_NAMES.has(normalized);
}

/**
 * Formats a semitone index (0-11) as a note name using sharp or flat spelling.
 */
export function semitoneToNote(semitone: number, preferFlats: boolean): string {
  const idx = ((semitone % 12) + 12) % 12;
  return preferFlats ? FLAT_NOTES[idx] : SHARP_NOTES[idx];
}

/**
 * Computes signed/positive semitone distance from `fromKey` up to `toKey` (0..11).
 */
export function semitonesBetweenKeys(fromKey: string, toKey: string): number {
  const fromIdx = noteToSemitone(fromKey);
  const toIdx = noteToSemitone(toKey);
  return ((toIdx - fromIdx) % 12 + 12) % 12;
}

/**
 * Resolves whether flats should be used given target key + explicit accidental preference.
 */
export function resolvePreferFlats(
  targetKey: string,
  accidentalPref: AccidentalPref = 'auto',
): boolean {
  if (accidentalPref === 'flats') {
    return true;
  }
  if (accidentalPref === 'sharps') {
    return false;
  }
  return isFlatKey(targetKey);
}

/**
 * Transposes a single chord symbol (including suffixes and slash bass notes) by `semitones`.
 */
export function transposeChord(chord: string, semitones: number, preferFlats: boolean): string {
  const trimmed = chord.trim();
  if (!trimmed) {
    return '';
  }

  const slashParts = trimmed.split('/');
  if (slashParts.length === 2) {
    const main = transposeSingleChordPart(slashParts[0], semitones, preferFlats);
    const bassMatch = /^([A-Ga-g])([#b]?)$/.exec(slashParts[1].trim());
    if (bassMatch) {
      const bassNote = `${bassMatch[1].toUpperCase()}${bassMatch[2]}`;
      const bassIdx = NOTE_TO_INDEX[bassNote];
      if (bassIdx !== undefined) {
        return `${main}/${semitoneToNote(bassIdx + semitones, preferFlats)}`;
      }
    }
    return `${main}/${slashParts[1]}`;
  }

  return transposeSingleChordPart(trimmed, semitones, preferFlats);
}

function transposeSingleChordPart(part: string, semitones: number, preferFlats: boolean): string {
  const match = /^([A-Ga-g])([#b]?)(.*)$/.exec(part.trim());
  if (!match) {
    return part;
  }
  const root = `${match[1].toUpperCase()}${match[2]}`;
  const suffix = match[3] ?? '';
  const rootIdx = NOTE_TO_INDEX[root];
  if (rootIdx === undefined) {
    return part;
  }
  const nextRoot = semitoneToNote(rootIdx + semitones, preferFlats);
  return `${nextRoot}${suffix}`;
}

/**
 * Calculates Capo played key and semitone shift (-capoFret) for a sounding key.
 */
export function calculateCapo(
  soundingKey: string,
  capoFret: number,
  accidentalPref: AccidentalPref = 'auto',
): CapoResult {
  const clampedCapo = Math.max(0, Math.min(11, Math.round(capoFret)));
  const isMinor = /^[A-Ga-g][#b]?m(?!aj)/i.test(soundingKey.trim());
  const soundingIdx = noteToSemitone(soundingKey);
  const playedIdx = ((soundingIdx - clampedCapo) % 12 + 12) % 12;

  // Prefer natural/guitar-friendly spelling on capo unless user forces sharps/flats
  const preferFlats =
    accidentalPref === 'flats'
      ? true
      : accidentalPref === 'sharps'
        ? false
        : FLAT_KEY_NAMES.has(`${FLAT_NOTES[playedIdx]}${isMinor ? 'm' : ''}`);

  const playedRoot = semitoneToNote(playedIdx, preferFlats);
  const playedKey = `${playedRoot}${isMinor ? 'm' : ''}`;

  return {
    soundingKey,
    playedKey,
    capoFret: clampedCapo,
    semitoneShift: -clampedCapo,
  };
}

/**
 * Converts a chord symbol into Nashville Number System relative to `key`.
 */
export function convertChordToNashville(chord: string, key: string): string {
  const trimmed = chord.trim();
  if (!trimmed) {
    return '';
  }

  const keyIdx = noteToSemitone(key);
  const slashParts = trimmed.split('/');

  const formatPart = (part: string, isBass: boolean): string => {
    const match = /^([A-Ga-g])([#b]?)(.*)$/.exec(part.trim());
    if (!match) {
      return part;
    }
    const root = `${match[1].toUpperCase()}${match[2]}`;
    const suffix = match[3] ?? '';
    const idx = NOTE_TO_INDEX[root];
    if (idx === undefined) {
      return part;
    }
    const interval = ((idx - keyIdx) % 12 + 12) % 12;
    const degree = MAJOR_SEMITONE_TO_DEGREE[interval] ?? '1';
    return isBass ? degree : `${degree}${suffix}`;
  };

  if (slashParts.length === 2) {
    return `${formatPart(slashParts[0], false)}/${formatPart(slashParts[1], true)}`;
  }
  return formatPart(trimmed, false);
}

/**
 * Returns diatonic and common extra chords for a key to power the Tap-to-Drop palette.
 */
export function getSmartChordsForKey(key: string): { diatonic: string[]; extras: string[] } {
  const preferFlats = isFlatKey(key);
  const rootIdx = noteToSemitone(key);
  const n = (offset: number) => semitoneToNote(rootIdx + offset, preferFlats);

  const diatonic = [
    n(0),
    `${n(2)}m`,
    `${n(4)}m`,
    n(5),
    n(7),
    `${n(9)}m`,
    `${n(11)}dim`,
  ];

  const extras = [
    `${n(0)}/${n(4)}`,
    `${n(7)}/${n(11)}`,
    `${n(5)}2`,
    `${n(7)}sus4`,
    n(10), // bVII
    `${n(5)}m`, // iv minor
    `${n(9)}m7`,
    `${n(0)}maj7`,
  ];

  return { diatonic, extras };
}

const SECTION_HEADER_PATTERNS: RegExp[] = [
  /^\[([^\]]+)\]\s*$/,
  /^(intro|verse(?:\s*\d+)?|pre-?chorus(?:\s*\d+)?|chorus(?:\s*\d+)?|bridge(?:\s*\d+)?|tag|outro|interlude|instrumental|ending|vamp|turnaround)\s*:?\s*$/i,
];

function extractSectionHeader(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  for (const pattern of SECTION_HEADER_PATTERNS) {
    const match = pattern.exec(trimmed);
    if (match) {
      return match[1].trim();
    }
  }

  // Also accept generic "Label:" line when short and has no chord brackets
  const colonMatch = /^([A-Za-z][A-Za-z0-9\s-]{1,24}):\s*$/.exec(trimmed);
  if (colonMatch) {
    return colonMatch[1].trim();
  }

  return null;
}

const CHORD_TOKEN_REGEX =
  /^[A-G][#b]?(?:maj|min|m|dim|aug|sus|add|M)?\d*(?:(?:sus|add|dim|aug|maj|#|\+|b|-)\d*)*(?:\/[A-G][#b]?)?$/;

function isLikelyChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.includes('[')) {
    return false;
  }
  const tokens = trimmed
    .split(/\s+/)
    .map((t) => t.replace(/[|()]/g, ''))
    .filter(Boolean);
  if (tokens.length === 0) {
    return false;
  }
  const chordHits = tokens.filter((t) => CHORD_TOKEN_REGEX.test(t));
  return chordHits.length === tokens.length;
}

function mergeChordsOverLyricsLine(chordLine: string, lyricLine: string): string {
  const matches: Array<{ index: number; chord: string }> = [];
  const tokenRegex = /\S+/g;
  let m: RegExpExecArray | null = tokenRegex.exec(chordLine);
  while (m !== null) {
    const cleaned = m[0].replace(/[()]/g, '');
    if (cleaned && CHORD_TOKEN_REGEX.test(cleaned)) {
      matches.push({ index: m.index, chord: cleaned });
    }
    m = tokenRegex.exec(chordLine);
  }

  if (matches.length === 0) {
    return lyricLine;
  }

  // Pad lyric line if chords extend beyond its length
  const maxIdx = matches[matches.length - 1].index;
  let result = lyricLine.length < maxIdx ? lyricLine.padEnd(maxIdx, ' ') : lyricLine;

  // Insert from right to left so indices stay valid
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const { index, chord } = matches[i];
    const pos = Math.min(index, result.length);
    result = `${result.slice(0, pos)}[${chord}]${result.slice(pos)}`;
  }

  return result.trimEnd();
}

/**
 * Converts pasted Chords-Over-Lyrics (e.g. Ultimate Guitar / WorshipTogether) or semi-structured
 * chord sheets into normalized ChordPro syntax.
 */
export function autoConvertToChordPro(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '';
  }

  // If already primarily ChordPro (contains inline [Chord] tags or {directives}), normalize section headers only
  const hasInlineChords = /\[[A-G][#b]?[^\]]*\]/.test(normalized);
  const hasDirectives = /\{[a-z_]+:[^}]+\}/i.test(normalized);

  const lines = normalized.split('\n');
  if (hasInlineChords || hasDirectives) {
    return lines
      .map((line) => {
        const header = extractSectionHeader(line);
        if (header) {
          return `{comment: ${header}}`;
        }
        return line;
      })
      .join('\n');
  }

  // Convert Chords-Over-Lyrics line-by-line (also cross-checked with ChordSheetJS ChordsOverWordsParser fallback)
  const outLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const current = lines[i];
    const header = extractSectionHeader(current);
    if (header) {
      outLines.push(`{comment: ${header}}`);
      i += 1;
      continue;
    }

    if (isLikelyChordLine(current)) {
      const next = i + 1 < lines.length ? lines[i + 1] : '';
      const nextIsSection = Boolean(extractSectionHeader(next));
      if (next && next.trim().length > 0 && !isLikelyChordLine(next) && !nextIsSection) {
        outLines.push(mergeChordsOverLyricsLine(current, next));
        i += 2;
        continue;
      }

      // Instrumental chord-only line
      const inlineChords = current
        .trim()
        .split(/\s+/)
        .map((tok) => {
          const clean = tok.replace(/[()]/g, '');
          return CHORD_TOKEN_REGEX.test(clean) ? `[${clean}]` : tok;
        })
        .join(' ');
      outLines.push(inlineChords);
      i += 1;
      continue;
    }

    outLines.push(current);
    i += 1;
  }

  const converted = outLines.join('\n').trim();
  if (converted) {
    return converted;
  }

  // Fallback to ChordSheetJS ChordsOverWordsParser + ChordProFormatter
  try {
    const parsed = new ChordsOverWordsParser().parse(normalized);
    return new ChordProFormatter().format(parsed).trim();
  } catch {
    return normalized;
  }
}

function classifySectionType(label: string): ParsedSection['type'] {
  const lower = label.toLowerCase();
  if (lower.includes('pre-chorus') || lower.includes('pre chorus')) return 'pre-chorus';
  if (lower.includes('chorus')) return 'chorus';
  if (lower.includes('verse')) return 'verse';
  if (lower.includes('bridge')) return 'bridge';
  if (lower.includes('intro')) return 'intro';
  if (lower.includes('outro') || lower.includes('ending')) return 'outro';
  if (lower.includes('tag') || lower.includes('vamp')) return 'tag';
  return 'section';
}

function slugifyLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

function formatChordForDisplay(chord: string, options: ParseChordProOptions): string {
  const trimmed = chord.trim();
  if (!trimmed) {
    return '';
  }

  const fromKey = options.fromKey ?? 'C';
  const toKey = options.toKey ?? fromKey;
  const capoFret = options.capoFret ?? 0;
  const accidentalPref = options.accidentalPref ?? 'auto';

  const keyShift = semitonesBetweenKeys(fromKey, toKey);
  const capoInfo = capoFret > 0 ? calculateCapo(toKey, capoFret, accidentalPref) : null;
  const totalShift = keyShift + (capoInfo ? capoInfo.semitoneShift : 0);

  const effectiveTargetKey = capoInfo ? capoInfo.playedKey : toKey;
  const preferFlats = resolvePreferFlats(effectiveTargetKey, accidentalPref);

  const transposed =
    totalShift === 0 && accidentalPref === 'auto'
      ? trimmed
      : transposeChord(trimmed, totalShift, preferFlats);

  if (options.showNashville) {
    return convertChordToNashville(transposed, effectiveTargetKey);
  }
  return transposed;
}

/**
 * Parses ChordPro text via ChordSheetJS into structured sections with unique IDs,
 * applying key transposition, Capo shift, enharmonic spelling, and optional Nashville numbers.
 */
export function parseChordProToSections(
  content: string,
  options: ParseChordProOptions = {},
): ParsedSection[] {
  const trimmed = content.trim();
  if (!trimmed) {
    return [];
  }

  const song = new ChordProParser().parse(trimmed);
  const sections: ParsedSection[] = [];
  const usedSlugs = new Map<string, number>();

  const makeUniqueId = (label: string): string => {
    const base = slugifyLabel(label);
    const count = (usedSlugs.get(base) ?? 0) + 1;
    usedSlugs.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  };

  let currentSection: ParsedSection | null = null;

  const ensureSection = (label = 'Chart') => {
    if (!currentSection) {
      currentSection = {
        id: makeUniqueId(label),
        label,
        type: classifySectionType(label),
        lines: [],
      };
      sections.push(currentSection);
    }
    return currentSection;
  };

  for (const paragraph of song.paragraphs) {
    for (const line of paragraph.lines) {
      // Check for section comment / label tag on this line
      let sectionComment: string | null = null;
      const items: ChordLyricItem[] = [];

      for (const item of line.items) {
        if (item instanceof Comment) {
          sectionComment = item.content.trim();
        } else if (item instanceof Tag) {
          if (item.name === 'comment' || item.name === 'c' || item.name === 'soc') {
            if (item.value) {
              sectionComment = item.value.trim();
            } else if (item.name === 'soc') {
              sectionComment = 'Chorus';
            }
          }
        } else if (item instanceof ChordLyricsPair) {
          const formattedChord = item.chords
            ? formatChordForDisplay(item.chords, options)
            : '';
          items.push({
            chord: formattedChord,
            lyrics: item.lyrics ?? '',
          });
        }
      }

      if (sectionComment) {
        currentSection = {
          id: makeUniqueId(sectionComment),
          label: sectionComment,
          type: classifySectionType(sectionComment),
          lines: [],
        };
        sections.push(currentSection);
        continue;
      }

      if (items.length === 0) {
        continue;
      }

      const hasLyrics = items.some((it) => it.lyrics.trim().length > 0);
      const hasChords = items.some((it) => it.chord.length > 0);
      if (!hasLyrics && !hasChords) {
        continue;
      }

      ensureSection().lines.push({
        items,
        isChordOnly: !hasLyrics && hasChords,
      });
    }
  }

  return sections.filter((s) => s.lines.length > 0 || sections.length === 1);
}

/**
 * Transposes every inline `[Chord]` tag inside a raw ChordPro string from `fromKey` to `toKey`,
 * leaving directives like `{comment: ...}` untouched.
 */
export function transposeChordProText(
  content: string,
  fromKey: string,
  toKey: string,
  accidentalPref: AccidentalPref = 'auto',
): string {
  const shift = semitonesBetweenKeys(fromKey, toKey);
  if (shift === 0 && accidentalPref === 'auto') {
    return content;
  }
  const preferFlats = resolvePreferFlats(toKey, accidentalPref);
  return content.replace(/\[([^\]]+)\]/g, (_full, inner: string) => {
    const trimmed = inner.trim();
    if (!CHORD_TOKEN_REGEX.test(trimmed)) {
      return `[${inner}]`;
    }
    return `[${transposeChord(trimmed, shift, preferFlats)}]`;
  });
}
