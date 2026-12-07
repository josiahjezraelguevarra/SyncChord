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

export interface ProgressionToken {
  kind: 'chord' | 'separator' | 'bar' | 'cue';
  text: string;
}

export interface DetectedSongMetadata {
  title?: string;
  artist?: string;
  key?: string;
  tempoBpm?: number;
  timeSignature?: string;
}

export interface ParsedLine {
  items: ChordLyricItem[];
  isChordOnly: boolean;
  progressionTokens?: ProgressionToken[];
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

const CHORD_TOKEN_REGEX =
  /^[A-G][#b]?(?:maj|min|m|dim|aug|sus|add|M)?\d*(?:(?:sus|add|dim|aug|maj|#|\+|b|-)\d*)*(?:\/[A-G][#b]?)?$/;

const KEY_TO_ALL_KEYS_MAP: Record<string, string> = {
  C: 'C',
  'B#': 'C',
  'C#': 'Db',
  Db: 'Db',
  D: 'D',
  'D#': 'Eb',
  Eb: 'Eb',
  E: 'E',
  Fb: 'E',
  F: 'F',
  'E#': 'F',
  'F#': 'Gb',
  Gb: 'Gb',
  G: 'G',
  'G#': 'Ab',
  Ab: 'Ab',
  A: 'A',
  'A#': 'Bb',
  Bb: 'Bb',
  B: 'B',
  Cb: 'B',
};

const METADATA_DIRECTIVE_KEYS = new Set([
  'title',
  't',
  'subtitle',
  'st',
  'artist',
  'a',
  'key',
  'tempo',
  'bpm',
  'time',
  'capo',
]);

const PROGRESSION_CUE_LABEL_REGEX =
  /^(?:riff|bass|keys?|piano|guitar|synth|lead|drums?|unison|octave|hits|stabs):$/i;

const PROGRESSION_CUE_LABEL_GLOBAL_REGEX =
  /\b(?:riff|bass|keys?|piano|guitar|synth|lead|drums?|unison|octave|hits|stabs)\s*:/gi;

const PIPE_CUE_REGEX =
  /^\|(break|stop|hold|ring\s*out|all\s*in|drums?\s*in|drum\s*roll|pause|mute|fade(?:\s*out)?|build|swell|cut)\|$/i;

const PIPE_CUE_GLOBAL_REGEX =
  /\|\s*(?:break|stop|hold|ring\s*out|all\s*in|drums?\s*in|drum\s*roll|pause|mute|fade(?:\s*out)?|build|swell|cut)\s*\|/gi;

const SECTION_HEADER_KEYWORD_REGEX =
  /^(intro|overture(?:\s*\d+)?|ot|verse(?:\s*\d+)?|pre-?\s*chorus(?:\s*\d+)?|post-?\s*chorus(?:\s*\d+)?|chorus(?:\s*\d+)?|refrain(?:\s*\d+)?|bridge(?:\s*\d+)?|tag(?:\s*\d+)?|outro(?:\s*\d+)?|interlude(?:\s*\d+)?|instrumental(?:\s*\d+)?|ending(?:\s*\d+)?|vamp(?:\s*\d+)?|turn\s*-?\s*around(?:\s*\d+)?|turn(?:\s*\d+)?|part(?:\s*\d+)?|medley|coda(?:\s*\d+)?|solo(?:\s*\d+)?|breakdown(?:\s*\d+)?|last(?:\s+(?:\d+|line|chorus|bridge|verse))?)(?:\s+(?:down|up|soft|quiet|build|all\s+in|half\s*time|double\s*time|acoustic|full))?(?:\s*\(([^)]{1,40})\))?(?:\s*:)?(?:\s*(?:\(([^)]{1,40})\)|(\d+x|x\d+)))?\s*$/i;

const STANDALONE_CUE_WORDS_REGEX =
  /^(?:(?:soft|warm|ambient|big|heavy|light)?\s*(?:pads?|kick|drums?|bass|keys?|piano|guitar|synth|band|all|unison|instrumental|free\s*worship|half\s*time|double\s*time|drum\s*roll|break|stop|hold|ring\s*out|build|swell|fade(?:\s*out)?|pause|mute|down|in|only|out|acappella|acapella)(?:\s+\d+\s*bars?)?|\d+\s*bars?)(?:\s+(?:in|out|only|down|up|\d+\s*bars?))*$/i;

function isDividerLine(line: string): boolean {
  return /^[-–—=_*~.…]{4,}$/.test(line.trim());
}

/**
 * Fixes common mobile/Messenger chord chart typos such as `😎` (`B|`) and `D/F#l` (`D/F#|`).
 */
function normalizeGcChordArtifacts(line: string): string {
  let out = line;
  if (out.includes('😎')) {
    const looksChordRelated =
      /[-–—|]/.test(out) ||
      out.split(/\s+/).some((tok) => isChordSymbol(tok.replace(/[|()]/g, '')));
    if (looksChordRelated) {
      let result = '';
      let pipeCount = 0;
      for (const ch of out) {
        if (ch === '|') {
          pipeCount += 1;
          result += ch;
        } else if (ch === '😎') {
          if (pipeCount % 2 === 1) {
            result += 'B|';
            pipeCount += 1;
          } else {
            result += 'B';
          }
        } else {
          result += ch;
        }
      }
      out = result;
    }
  }
  if (out.includes('|')) {
    out = out.replace(
      /([A-G][#b]?(?:maj|min|m|dim|aug|sus|add|M)?\d*\/[A-G][#b]?)l(?=\s|$|-)/g,
      '$1|',
    );
  }
  return out;
}

function isChordSymbol(token: string): boolean {
  const clean = token.trim();
  return CHORD_TOKEN_REGEX.test(clean) || /^N\.?C\.?$/i.test(clean);
}

function lineHasValidBracketedChords(line: string): boolean {
  const matches = line.matchAll(/\[([^\]]+)\]/g);
  for (const m of matches) {
    if (isChordSymbol(m[1])) {
      return true;
    }
  }
  return false;
}

function normalizeKeyToAllKeys(rawKey: string): string | undefined {
  const trimmed = rawKey.trim();
  const rangeMatch = /^([A-Ga-g][#b]?m?)\s*[-–—→/>]+\s*([A-Ga-g][#b]?m?)$/.exec(trimmed);
  const target = rangeMatch ? rangeMatch[1] : trimmed;
  const match = /^([A-Ga-g])([#b]?)(?:m|maj|min)?$/i.exec(target);
  if (!match) return undefined;
  const normalized = `${match[1].toUpperCase()}${match[2]}`;
  return KEY_TO_ALL_KEYS_MAP[normalized];
}

function isChordProDirectiveLine(line: string): boolean {
  return /^\{[a-z_]+(?:\s*:[^}]*)?\}$/i.test(line.trim());
}

/**
 * Parses a metadata header line such as "[D, 71 bpm, 4/4]", "[B, 142bpm, 6/8] B", or "Key: D | 71 bpm | 4/4".
 */
function parseMetadataLine(line: string): DetectedSongMetadata | null {
  const trimmed = line.trim();
  if (!trimmed || isChordProDirectiveLine(trimmed)) return null;

  let inner = '';
  let trailingKey: string | undefined;
  const bracketed = /^\[([^\]]+)\](?:\s+([A-Ga-g][#b]?m?))?$/.exec(trimmed);
  const parened = /^\(([^)]+)\)$/.exec(trimmed);
  if (bracketed) {
    inner = bracketed[1].trim();
    if (bracketed[2]) {
      trailingKey = normalizeKeyToAllKeys(bracketed[2]);
    }
  } else if (parened) {
    inner = parened[1].trim();
  } else if (/^(?:key|tempo|bpm|time)\s*:/i.test(trimmed)) {
    inner = trimmed;
  } else {
    return null;
  }

  const hasSeparatorOrMetric =
    inner.includes(',') ||
    inner.includes('|') ||
    /bpm\b/i.test(inner) ||
    /\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(inner);
  if (!hasSeparatorOrMetric) {
    return null;
  }

  const result: DetectedSongMetadata = {};
  const parts = inner
    .split(/[,|]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const bpmMatch = /^(?:tempo\s*:\s*|bpm\s*:\s*)?(\d{2,3})\s*(?:bpm)?$/i.exec(part);
    if (bpmMatch && (/bpm|tempo/i.test(part) || parts.length >= 2)) {
      const n = Number(bpmMatch[1]);
      if (n >= 20 && n <= 300) {
        result.tempoBpm = n;
        continue;
      }
    }

    const timeMatch = /^(?:time\s*:\s*)?(\d{1,2}\/\d{1,2})$/i.exec(part);
    if (timeMatch) {
      result.timeSignature = timeMatch[1];
      continue;
    }

    const keyPrefixMatch = /^key\s*:\s*(.+)$/i.exec(part);
    const keyCandidate = keyPrefixMatch ? keyPrefixMatch[1].trim() : part;
    const normalizedKey = normalizeKeyToAllKeys(keyCandidate);
    if (normalizedKey) {
      result.key = normalizedKey;
    }
  }

  if (trailingKey) {
    result.key = trailingKey;
  }

  if (
    result.key === undefined &&
    result.tempoBpm === undefined &&
    result.timeSignature === undefined
  ) {
    return null;
  }
  return result;
}

function extractSectionHeader(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || isChordProDirectiveLine(trimmed) || isDividerLine(trimmed)) {
    return null;
  }
  if (parseMetadataLine(trimmed)) {
    return null;
  }

  const bracketMatch = /^\[([^\]]+)\]\s*(?:\(([^)]{1,32})\)|(\d+x|x\d+))?\s*$/i.exec(trimmed);
  if (bracketMatch) {
    const inner = bracketMatch[1].trim();
    if (inner && !isChordSymbol(inner)) {
      const suffix = (bracketMatch[2] ?? bracketMatch[3] ?? '').trim();
      return suffix ? `${inner} (${suffix})` : inner;
    }
    return null;
  }

  const keywordMatch = SECTION_HEADER_KEYWORD_REGEX.exec(trimmed);
  if (keywordMatch) {
    const base = keywordMatch[1].trim();
    const fullPrefix = trimmed.replace(/\s*:\s*$/, '');
    const noteBeforeColon = keywordMatch[2]?.trim();
    const noteAfterColon = (keywordMatch[3] ?? keywordMatch[4] ?? '').trim();
    const modifierMatch =
      /^[A-Za-z0-9-\s]+?\s+(down|up|soft|quiet|build|all\s+in|half\s*time|double\s*time|acoustic|full)(?=\s*(?:\(|:|$))/i.exec(
        trimmed,
      );
    const labelBase = modifierMatch ? `${base} ${modifierMatch[1].trim()}` : base;
    const note = noteBeforeColon || noteAfterColon;
    void fullPrefix;
    return note ? `${labelBase} (${note})` : labelBase;
  }

  // Decorative medley transitions such as "- Joy To The World ~" or "….(Endless Praise)….."
  if (/^[-–—~•.…\s]/.test(trimmed) && !isLikelyChordLine(trimmed)) {
    const medleyParen = /^[-–—~•.…\s]+\(([^()]{2,50})\)[-–—~•.…\s]*$/.exec(trimmed);
    if (medleyParen && !/\d+x|x\d+/i.test(medleyParen[1])) {
      return medleyParen[1].trim();
    }
    const medleyDash = /^[-–—~•.…\s]+([A-Za-z][A-Za-z0-9\s'’!?&-]{1,48}?)\s*[~•.…-]+\s*$/.exec(
      trimmed,
    );
    if (medleyDash) {
      return medleyDash[1].trim();
    }
  }

  // Also accept generic "Label:" or "Label: (Note)" / "Label: 2x" line when short and not metadata
  const colonMatch =
    /^([A-Za-z][A-Za-z0-9\s-]{1,24}):(?:\s*(?:\(([^)]{1,40})\)|(\d+x|x\d+)))?\s*$/i.exec(
      trimmed,
    );
  if (colonMatch) {
    const base = colonMatch[1].trim();
    if (METADATA_DIRECTIVE_KEYS.has(base.toLowerCase())) {
      return null;
    }
    if (PROGRESSION_CUE_LABEL_REGEX.test(`${base}:`)) {
      return null;
    }
    const note = (colonMatch[2] ?? colonMatch[3] ?? '').trim();
    return note ? `${base} (${note})` : base;
  }

  return null;
}

function isMusicalCueParen(inner: string): boolean {
  const clean = inner.trim();
  if (!clean || clean.length > 36) return false;
  if (/^(?:\d+x|x\d+)$/i.test(clean)) return true;

  // Allow chords/separators inside parens like (G - A) or (D/F#)
  const subTokens = tokenizeOutsideProgression(clean);
  if (subTokens.length > 0 && subTokens.every((t) => t.kind !== 'unknown')) {
    return subTokens.some((t) => t.kind === 'chord');
  }

  // Short cue phrases like (Break), (Free Worship), (Build), (drum roll), (Tag 2x)
  const words = clean.split(/\s+/);
  return words.length <= 4 && /^[A-Za-z0-9\s/+#-]+$/.test(clean);
}

type RawProgressionPart = {
  kind: 'chord' | 'separator' | 'bar' | 'repeat' | 'label' | 'cue' | 'unknown';
  text: string;
};

function tokenizeOutsideProgression(segment: string): RawProgressionPart[] {
  const parts: RawProgressionPart[] = [];
  const scanner =
    /\|(?:break|stop|hold|ring\s*out|all\s*in|drums?\s*in|drum\s*roll|pause|mute|fade(?:\s*out)?|build|swell|cut)\||(?:riff|bass|keys?|piano|guitar|synth|lead|drums?|unison|octave|hits|stabs):|\||[-–—]+|•|·|→|->|,|[^\s|(),–—•·→-]+/gi;
  let m = scanner.exec(segment);
  while (m !== null) {
    const tok = m[0].trim();
    if (tok) {
      if (PIPE_CUE_REGEX.test(tok)) {
        parts.push({ kind: 'cue', text: tok });
      } else if (PROGRESSION_CUE_LABEL_REGEX.test(tok)) {
        parts.push({ kind: 'label', text: tok });
      } else if (/^\|+$/.test(tok)) {
        parts.push({ kind: 'bar', text: tok });
      } else if (/^(?:[-–—]+|•|·|→|->|,)$/.test(tok)) {
        parts.push({ kind: 'separator', text: tok });
      } else if (/^(?:\d+x|x\d+)$/i.test(tok)) {
        parts.push({ kind: 'repeat', text: tok });
      } else if (isChordSymbol(tok)) {
        parts.push({ kind: 'chord', text: tok });
      } else {
        parts.push({ kind: 'unknown', text: tok });
      }
    }
    m = scanner.exec(segment);
  }
  return parts;
}

function isLikelyChordLine(line: string): boolean {
  const normalized = normalizeGcChordArtifacts(line);
  const trimmed = normalized.trim();
  if (!trimmed || trimmed.includes('{') || trimmed.includes('[')) {
    return false;
  }
  if (isDividerLine(trimmed) || parseMetadataLine(trimmed)) {
    return false;
  }
  // Avoid recursion by checking bracket/keyword headers directly (outside dash-medley branch)
  if (/^\[([^\]]+)\]\s*(?:\(([^)]{1,32})\)|(\d+x|x\d+))?\s*$/i.test(trimmed)) {
    return false;
  }
  if (SECTION_HEADER_KEYWORD_REGEX.test(trimmed)) {
    return false;
  }

  const parenMatches = Array.from(trimmed.matchAll(/\(([^)]*)\)/g));
  for (const pm of parenMatches) {
    if (!isMusicalCueParen(pm[1])) {
      return false;
    }
  }

  const outside = trimmed.replace(/\([^)]*\)/g, ' ');
  const parts = tokenizeOutsideProgression(outside);
  if (parts.length === 0) {
    return false;
  }

  let chordCount = 0;
  for (const part of parts) {
    if (part.kind === 'unknown') {
      return false;
    }
    if (part.kind === 'chord') {
      chordCount += 1;
    }
  }
  return chordCount >= 1;
}

function isBandCueLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.includes('{') || trimmed.includes('[')) {
    return false;
  }
  if (PIPE_CUE_REGEX.test(trimmed)) {
    return true;
  }
  // Pure parenthetical + pipe-cue/repeat lines like "(drum roll) |break|"
  const strippedCues = trimmed
    .replace(/\([^)]{1,40}\)/g, '')
    .replace(PIPE_CUE_GLOBAL_REGEX, '')
    .replace(/\b(?:\d+x|x\d+)\b/gi, '')
    .trim();
  if (strippedCues.length === 0 && /(\([^)]+\)|\|[^|]+\|)/.test(trimmed)) {
    return true;
  }
  return STANDALONE_CUE_WORDS_REGEX.test(trimmed);
}

function hasProgressionSyntax(line: string): boolean {
  const trimmed = normalizeGcChordArtifacts(line).trim();
  if (/\|/.test(trimmed)) return true;
  if (/(?:^|\s)[-–—•·→]+(?:\s|$)|[A-G][#b]?m?[-–—][A-G]|[-–—]{2,}/i.test(trimmed)) return true;
  if (/\b(?:\d+x|x\d+)\b/i.test(trimmed)) return true;
  if (/\([^)]+\)/.test(trimmed)) return true;
  if (/\b(?:riff|bass|keys?|piano|guitar|synth|lead|drums?):/i.test(trimmed)) return true;
  return false;
}

function convertChordProgressionLineToChordPro(line: string): string {
  const trimmed = normalizeGcChordArtifacts(line).trim();
  if (!trimmed) return '';

  const scanner =
    /\(([^)]*)\)|\|(?:break|stop|hold|ring\s*out|all\s*in|drums?\s*in|drum\s*roll|pause|mute|fade(?:\s*out)?|build|swell|cut)\||(?:riff|bass|keys?|piano|guitar|synth|lead|drums?|unison|octave|hits|stabs):|\|+|[-–—]+|•|·|→|->|,|\s+|[^\s|(),–—•·→-]+/gi;
  const out: string[] = [];
  let m = scanner.exec(trimmed);
  while (m !== null) {
    const full = m[0];
    if (m[1] !== undefined) {
      const inner = m[1].trim();
      const subParts = tokenizeOutsideProgression(inner);
      if (
        subParts.length > 0 &&
        subParts.every((p) => p.kind !== 'unknown') &&
        subParts.some((p) => p.kind === 'chord')
      ) {
        const innerConverted = convertChordProgressionLineToChordPro(inner);
        out.push(`(${innerConverted})`);
      } else {
        out.push(`(${inner})`);
      }
    } else if (/^\s+$/.test(full)) {
      out.push(full);
    } else if (
      PIPE_CUE_REGEX.test(full) ||
      PROGRESSION_CUE_LABEL_REGEX.test(full) ||
      /^(?:\|+|\-+|[–—]+|•|·|→|->|,|\d+x|x\d+)$/i.test(full)
    ) {
      out.push(full);
    } else if (isChordSymbol(full)) {
      out.push(`[${full}]`);
    } else {
      out.push(full);
    }
    m = scanner.exec(trimmed);
  }
  return out.join('').trim();
}

function detectLeadingMetadataBlock(rawLines: string[]): {
  metadata: DetectedSongMetadata;
  bodyStartIndex: number;
} {
  const metadata: DetectedSongMetadata = {};
  const nonEmptyTop: Array<{ index: number; line: string }> = [];

  const cleanTitleCandidate = (raw: string) => raw.replace(/^[•\-–—*]\s*/, '').trim();

  for (let idx = 0; idx < rawLines.length && nonEmptyTop.length < 5; idx += 1) {
    const trimmed = rawLines[idx].trim();
    if (!trimmed) continue;

    // Also inspect existing ChordPro metadata directives
    const dirMatch = /^\{([a-z_]+)\s*:\s*([^}]+)\}$/i.exec(trimmed);
    if (dirMatch) {
      const keyName = dirMatch[1].toLowerCase();
      const val = dirMatch[2].trim();
      if ((keyName === 'title' || keyName === 't') && !metadata.title) metadata.title = val;
      if ((keyName === 'artist' || keyName === 'a') && !metadata.artist) metadata.artist = val;
      if (keyName === 'key' && !metadata.key) metadata.key = normalizeKeyToAllKeys(val) ?? val;
      if ((keyName === 'tempo' || keyName === 'bpm') && !metadata.tempoBpm) {
        const n = Number(val);
        if (Number.isFinite(n) && n >= 20 && n <= 300) metadata.tempoBpm = Math.round(n);
      }
      if (keyName === 'time' && !metadata.timeSignature) metadata.timeSignature = val;
      continue;
    }

    if (
      extractSectionHeader(trimmed) ||
      isLikelyChordLine(trimmed) ||
      lineHasValidBracketedChords(trimmed)
    ) {
      if (
        nonEmptyTop.length === 1 &&
        /^•\s+/.test(nonEmptyTop[0].line) &&
        !metadata.title
      ) {
        metadata.title = cleanTitleCandidate(nonEmptyTop[0].line);
        return { metadata, bodyStartIndex: nonEmptyTop[0].index + 1 };
      }
      break;
    }

    const parsedMeta = parseMetadataLine(trimmed);
    if (parsedMeta) {
      if (parsedMeta.key) metadata.key = parsedMeta.key;
      if (parsedMeta.tempoBpm) metadata.tempoBpm = parsedMeta.tempoBpm;
      if (parsedMeta.timeSignature) metadata.timeSignature = parsedMeta.timeSignature;

      if (nonEmptyTop.length >= 1 && !metadata.title) {
        metadata.title = cleanTitleCandidate(nonEmptyTop[0].line);
      }
      if (nonEmptyTop.length >= 2 && !metadata.artist) {
        metadata.artist = cleanTitleCandidate(nonEmptyTop[1].line);
      }
      return { metadata, bodyStartIndex: idx + 1 };
    }

    nonEmptyTop.push({ index: idx, line: trimmed });
  }

  return { metadata, bodyStartIndex: 0 };
}

/**
 * Extracts optional Title, Artist, Key, Tempo BPM, and Time Signature from a pasted chord chart.
 */
export function extractSongMetadataFromText(rawText: string): DetectedSongMetadata {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return {};
  return detectLeadingMetadataBlock(normalized.split('\n')).metadata;
}

function mergeChordsOverLyricsLine(chordLine: string, lyricLine: string): string {
  const matches: Array<{ index: number; chord: string }> = [];
  const tokenRegex = /\S+/g;
  let m: RegExpExecArray | null = tokenRegex.exec(chordLine);
  while (m !== null) {
    const cleaned = m[0].replace(/[()|]/g, '');
    if (cleaned && isChordSymbol(cleaned)) {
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
 * Converts pasted Chords-Over-Lyrics, GC-style chord progressions, or semi-structured chord sheets
 * into normalized ChordPro syntax.
 */
export function autoConvertToChordPro(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '';
  }

  const lines = normalized.split('\n');
  const { metadata, bodyStartIndex } = detectLeadingMetadataBlock(lines);
  const outLines: string[] = [];

  if (bodyStartIndex > 0) {
    if (metadata.title) outLines.push(`{title: ${metadata.title}}`);
    if (metadata.artist) outLines.push(`{artist: ${metadata.artist}}`);
    if (metadata.key) outLines.push(`{key: ${metadata.key}}`);
    if (metadata.tempoBpm) outLines.push(`{tempo: ${metadata.tempoBpm}}`);
    if (metadata.timeSignature) outLines.push(`{time: ${metadata.timeSignature}}`);
    outLines.push('');
  }

  let i = bodyStartIndex;
  while (i < lines.length) {
    const current = lines[i];
    const trimmed = current.trim();

    if (!trimmed) {
      outLines.push('');
      i += 1;
      continue;
    }

    if (isDividerLine(trimmed)) {
      i += 1;
      continue;
    }

    if (isChordProDirectiveLine(trimmed)) {
      outLines.push(trimmed);
      i += 1;
      continue;
    }

    if (lineHasValidBracketedChords(current)) {
      outLines.push(current);
      i += 1;
      continue;
    }

    const standaloneMeta = parseMetadataLine(trimmed);
    if (standaloneMeta) {
      if (standaloneMeta.key) outLines.push(`{key: ${standaloneMeta.key}}`);
      if (standaloneMeta.tempoBpm) outLines.push(`{tempo: ${standaloneMeta.tempoBpm}}`);
      if (standaloneMeta.timeSignature) outLines.push(`{time: ${standaloneMeta.timeSignature}}`);
      i += 1;
      continue;
    }

    const header = extractSectionHeader(current);
    if (header) {
      outLines.push(`{comment: ${header}}`);
      i += 1;
      continue;
    }

    if (isLikelyChordLine(current)) {
      const next = i + 1 < lines.length ? lines[i + 1] : '';
      const nextTrimmed = next.trim();
      const canMergeOverLyrics =
        !hasProgressionSyntax(current) &&
        nextTrimmed.length > 0 &&
        !isChordProDirectiveLine(nextTrimmed) &&
        !lineHasValidBracketedChords(next) &&
        !extractSectionHeader(next) &&
        !parseMetadataLine(next) &&
        !isLikelyChordLine(next);

      if (canMergeOverLyrics) {
        outLines.push(mergeChordsOverLyricsLine(current, next));
        i += 2;
        continue;
      }

      outLines.push(convertChordProgressionLineToChordPro(current));
      i += 1;
      continue;
    }

    outLines.push(current);
    i += 1;
  }

  const converted = outLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (converted) {
    return converted;
  }

  try {
    const parsed = new ChordsOverWordsParser().parse(normalized);
    return new ChordProFormatter().format(parsed).trim();
  } catch {
    return normalized;
  }
}

export function classifySectionType(label: string): ParsedSection['type'] {
  const lower = label.toLowerCase();
  if (lower.includes('pre-chorus') || lower.includes('pre chorus')) return 'pre-chorus';
  if (lower.includes('chorus')) return 'chorus';
  if (lower.includes('verse')) return 'verse';
  if (lower.includes('bridge')) return 'bridge';
  if (lower.includes('intro') || lower.includes('overture') || /\bot\b/.test(lower)) return 'intro';
  if (lower.includes('outro') || lower.includes('ending') || lower.includes('coda')) return 'outro';
  if (lower.includes('tag') || lower.includes('vamp') || /\blast\b/.test(lower)) return 'tag';
  return 'section';
}

function isProgressionAnnotationText(text: string, lineHasChords: boolean): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (!lineHasChords) return false;

  const stripped = trimmed
    .replace(/\([^()]{1,36}\)/g, '')
    .replace(PIPE_CUE_GLOBAL_REGEX, '')
    .replace(PROGRESSION_CUE_LABEL_GLOBAL_REGEX, '')
    .replace(/\b(?:\d+x|x\d+)\b/gi, '')
    .replace(/[|()\-–—/,•·→>\s]/g, '');
  return stripped.length === 0;
}

function buildProgressionTokens(items: ChordLyricItem[]): ProgressionToken[] {
  const tokens: ProgressionToken[] = [];
  const textScanner =
    /\([^)]{1,40}\)|\|(?:break|stop|hold|ring\s*out|all\s*in|drums?\s*in|drum\s*roll|pause|mute|fade(?:\s*out)?|build|swell|cut)\||(?:riff|bass|keys?|piano|guitar|synth|lead|drums?|unison|octave|hits|stabs):|\|+|[-–—•·→>]+|\b(?:\d+x|x\d+)\b/gi;

  for (const item of items) {
    if (item.chord) {
      tokens.push({ kind: 'chord', text: item.chord });
    }
    if (item.lyrics) {
      let m = textScanner.exec(item.lyrics);
      while (m !== null) {
        const tok = m[0].trim();
        if (
          tok.startsWith('(') ||
          /^(?:\d+x|x\d+)$/i.test(tok) ||
          PIPE_CUE_REGEX.test(tok) ||
          PROGRESSION_CUE_LABEL_REGEX.test(tok)
        ) {
          tokens.push({ kind: 'cue', text: tok });
        } else if (/^\|+$/.test(tok)) {
          tokens.push({ kind: 'bar', text: tok });
        } else if (/^[-–—•·→>]+$/.test(tok)) {
          tokens.push({ kind: 'separator', text: tok });
        }
        m = textScanner.exec(item.lyrics);
      }
      textScanner.lastIndex = 0;
    }
  }
  return tokens;
}

function buildBandCueTokens(lineText: string): ProgressionToken[] {
  const trimmed = lineText.trim();
  const tokens: ProgressionToken[] = [];
  const cueScanner =
    /\([^)]{1,40}\)|\|(?:break|stop|hold|ring\s*out|all\s*in|drums?\s*in|drum\s*roll|pause|mute|fade(?:\s*out)?|build|swell|cut)\|/gi;
  let match = cueScanner.exec(trimmed);
  while (match !== null) {
    tokens.push({ kind: 'cue', text: match[0].trim() });
    match = cueScanner.exec(trimmed);
  }
  if (tokens.length > 0) {
    return tokens;
  }
  return [{ kind: 'cue', text: trimmed }];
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

  const normalizedContent = autoConvertToChordPro(trimmed);
  if (!normalizedContent) {
    return [];
  }

  const song = new ChordProParser().parse(normalizedContent);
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

      const hasChords = items.some((it) => it.chord.length > 0);
      const hasRawLyrics = items.some((it) => it.lyrics.trim().length > 0);
      if (!hasRawLyrics && !hasChords) {
        continue;
      }

      const joinedLyrics = items.map((it) => it.lyrics).join('');
      if (!hasChords && isBandCueLine(joinedLyrics)) {
        ensureSection().lines.push({
          items,
          isChordOnly: true,
          progressionTokens: buildBandCueTokens(joinedLyrics),
        });
        continue;
      }

      const hasSungLyrics = items.some((it) => !isProgressionAnnotationText(it.lyrics, hasChords));
      const isChordOnly = hasChords && !hasSungLyrics;

      ensureSection().lines.push({
        items,
        isChordOnly,
        progressionTokens: isChordOnly ? buildProgressionTokens(items) : undefined,
      });
    }
  }

  return sections;
}

/**
 * Transposes every inline `[Chord]` tag inside a ChordPro (or GC-formatted) chart from `fromKey`
 * to `toKey`, leaving directives like `{comment: ...}` untouched.
 */
export function transposeChordProText(
  content: string,
  fromKey: string,
  toKey: string,
  accidentalPref: AccidentalPref = 'auto',
): string {
  const shift = semitonesBetweenKeys(fromKey, toKey);
  const prepared = autoConvertToChordPro(content);
  if (shift === 0 && accidentalPref === 'auto') {
    return prepared;
  }
  const preferFlats = resolvePreferFlats(toKey, accidentalPref);
  return prepared.replace(/\[([^\]]+)\]/g, (_full, inner: string) => {
    const trimmed = inner.trim();
    if (!isChordSymbol(trimmed)) {
      return `[${inner}]`;
    }
    return `[${transposeChord(trimmed, shift, preferFlats)}]`;
  });
}
