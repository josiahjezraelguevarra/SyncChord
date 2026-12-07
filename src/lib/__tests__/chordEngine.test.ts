import { describe, expect, it } from 'vitest';
import {
  ALL_KEYS,
  autoConvertToChordPro,
  calculateCapo,
  convertChordToNashville,
  getSmartChordsForKey,
  isFlatKey,
  parseChordProToSections,
  semitonesBetweenKeys,
  transposeChord,
} from '../chordEngine';

describe('chordEngine', () => {
  it('identifies flat keys accurately across major and minor keys', () => {
    expect(isFlatKey('F')).toBe(true);
    expect(isFlatKey('Bb')).toBe(true);
    expect(isFlatKey('Eb')).toBe(true);
    expect(isFlatKey('Dm')).toBe(true);
    expect(isFlatKey('G')).toBe(false);
    expect(isFlatKey('D')).toBe(false);
    expect(isFlatKey('E')).toBe(false);
  });

  it('transposes chords and slash chords across all 12 keys with key-aware enharmonic spelling', () => {
    expect(transposeChord('G', 2, false)).toBe('A');
    expect(transposeChord('G/B', 2, false)).toBe('A/C#');
    expect(transposeChord('G/B', 3, true)).toBe('Bb/D');
    expect(transposeChord('F#m7', -1, true)).toBe('Fm7');
    expect(transposeChord('Cadd9', 5, true)).toBe('Fadd9');

    for (const targetKey of ALL_KEYS) {
      const shift = semitonesBetweenKeys('C', targetKey);
      const transposed = transposeChord('C', shift, isFlatKey(targetKey));
      expect(transposed).toBe(targetKey);
    }
  });

  it('calculates Capo played key and semitone shift', () => {
    const capo1 = calculateCapo('Ab', 1);
    expect(capo1.playedKey).toBe('G');
    expect(capo1.semitoneShift).toBe(-1);

    const capo2 = calculateCapo('A', 2);
    expect(capo2.playedKey).toBe('G');
    expect(capo2.semitoneShift).toBe(-2);

    const capoMinor = calculateCapo('F#m', 2);
    expect(capoMinor.playedKey).toBe('Em');
  });

  it('converts chords to Nashville Number System including minors, slash chords, and borrowed b7', () => {
    expect(convertChordToNashville('G', 'G')).toBe('1');
    expect(convertChordToNashville('Am', 'G')).toBe('2m');
    expect(convertChordToNashville('C', 'G')).toBe('4');
    expect(convertChordToNashville('D/F#', 'G')).toBe('5/7');
    expect(convertChordToNashville('G/B', 'G')).toBe('1/3');
    expect(convertChordToNashville('F', 'G')).toBe('b7');
  });

  it('auto-converts pasted Chords-Over-Lyrics and section headers into ChordPro', () => {
    const pasted = [
      '[Verse 1]',
      'G              C        G',
      'Amazing grace how sweet the sound',
      '',
      'Chorus:',
      'D/F#    Em7     C',
      'I once was lost',
    ].join('\n');

    const chordPro = autoConvertToChordPro(pasted);
    expect(chordPro).toContain('{comment: Verse 1}');
    expect(chordPro).toContain('{comment: Chorus}');
    expect(chordPro).toContain('[G]Amazing grace');
    expect(chordPro).toContain('[D/F#]I once');
  });

  it('parses ChordPro into unique section slugs with transposition and Nashville mode', () => {
    const chart = [
      '{comment: Verse}',
      '[G]Lord I [D/F#]come to [Em]You',
      '{comment: Chorus}',
      '[C]You are [D]good',
      '{comment: Chorus}',
      '[C]Forever [G]more',
    ].join('\n');

    const transposed = parseChordProToSections(chart, {
      fromKey: 'G',
      toKey: 'A',
    });
    expect(transposed.map((s) => s.id)).toEqual(['verse', 'chorus', 'chorus-2']);
    expect(transposed[0].lines[0].items.map((i) => i.chord).filter(Boolean)).toEqual([
      'A',
      'E/G#',
      'F#m',
    ]);

    const nashville = parseChordProToSections(chart, {
      fromKey: 'G',
      toKey: 'G',
      showNashville: true,
    });
    expect(nashville[0].lines[0].items.map((i) => i.chord).filter(Boolean)).toEqual([
      '1',
      '5/7',
      '6m',
    ]);
  });

  it('generates smart diatonic and extra chords for a key', () => {
    const palette = getSmartChordsForKey('G');
    expect(palette.diatonic).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect(palette.extras).toContain('G/B');
    expect(palette.extras).toContain('D/F#');
  });
});
