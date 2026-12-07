import { describe, expect, it } from 'vitest';
import {
  ALL_KEYS,
  autoConvertToChordPro,
  calculateCapo,
  convertChordToNashville,
  extractSongMetadataFromText,
  getSmartChordsForKey,
  isFlatKey,
  parseChordProToSections,
  semitonesBetweenKeys,
  transposeChord,
  transposeChordProText,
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

  it('extracts metadata, converts, parses, and transposes GC-style progression charts accurately', () => {
    const gcChart = [
      'A Thousand Hallelujahs ',
      '   Victory Worship ',
      '   [D, 71 bpm, 4/4]',
      '',
      'Intro:',
      'G - D - Bm - D/F# (2x)',
      '',
      'Verse:',
      'G - D - Bm - D/F# (2x)',
      'G - A ',
      '',
      'Chorus 1:',
      'G - A - Bm (2x)',
      'G - A - Bm - |D/F#|',
      'G - A',
      '',
      'Interlude:',
      'G - D - Bm - D/F#',
      '',
      '[Verse]',
      '',
      'Chorus 2:',
      'G - A - Bm (2x)',
      'G - A - Bm - |D/F#|',
      'G - A - D',
      'G - A - Bm (2x)',
      'G - A - Bm - |D/F#|',
      'G - A',
      '',
      'Instrumental: (Free Worship)',
      'G - A - Bm - A (2x)',
      '',
      'Bridge:',
      'G - A - Bm - A',
      '',
      'Chorus 3:',
      'D (2x)',
      'G - A - Bm - |D/F#|',
      'G - A - D (Break)',
      'G - A - Bm (2x)',
      'G - A - Bm - |D/F#|',
      '',
      'Last 3',
      'G - A - Bm (2x)',
      'G - A - D',
    ].join('\n');

    const meta = extractSongMetadataFromText(gcChart);
    expect(meta).toEqual({
      title: 'A Thousand Hallelujahs',
      artist: 'Victory Worship',
      key: 'D',
      tempoBpm: 71,
      timeSignature: '4/4',
    });

    const converted = autoConvertToChordPro(gcChart);
    expect(converted).toContain('{title: A Thousand Hallelujahs}');
    expect(converted).toContain('{tempo: 71}');
    expect(converted).toContain('[G] - [D] - [Bm] - [D/F#] (2x)');
    expect(converted).toContain('[G] - [A] - [Bm] - |[D/F#]|');
    expect(converted).toContain('{comment: Instrumental (Free Worship)}');
    expect(converted).toContain('[G] - [A] - [D] (Break)');
    expect(converted).toContain('{comment: Last 3}');

    // Parse raw unconverted GC text directly and transpose D -> E
    const sections = parseChordProToSections(gcChart, { fromKey: 'D', toKey: 'E' });
    expect(sections.map((s) => s.label)).toEqual([
      'Intro',
      'Verse',
      'Chorus 1',
      'Interlude',
      'Verse',
      'Chorus 2',
      'Instrumental (Free Worship)',
      'Bridge',
      'Chorus 3',
      'Last 3',
    ]);

    // Every progression line must be classified as chord-only with transposed progressionTokens
    expect(sections[0].lines[0].isChordOnly).toBe(true);
    expect(sections[0].lines[0].progressionTokens).toEqual([
      { kind: 'chord', text: 'A' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'E' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'C#m' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'E/G#' },
      { kind: 'cue', text: '(2x)' },
    ]);

    // Roadmap empty [Verse] is preserved
    expect(sections[4].label).toBe('Verse');
    expect(sections[4].lines).toHaveLength(0);

    // Bar markers and (Break) cue preserved on Chorus 3
    expect(sections[8].lines[1].progressionTokens).toEqual([
      { kind: 'chord', text: 'A' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'B' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'C#m' },
      { kind: 'separator', text: '-' },
      { kind: 'bar', text: '|' },
      { kind: 'chord', text: 'E/G#' },
      { kind: 'bar', text: '|' },
    ]);
    expect(sections[8].lines[2].progressionTokens).toEqual([
      { kind: 'chord', text: 'A' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'B' },
      { kind: 'separator', text: '-' },
      { kind: 'chord', text: 'E' },
      { kind: 'cue', text: '(Break)' },
    ]);

    // Mixed chart keeps progression lines chord-only and sung lyrics as lyrics
    const mixed = [
      'Intro:',
      'G - D/F# - Em7 (2x)',
      '',
      'Verse:',
      'G            C',
      'Who else commands all the hosts of heaven',
    ].join('\n');
    const mixedSections = parseChordProToSections(mixed, { fromKey: 'G', toKey: 'G' });
    expect(mixedSections[0].lines[0].isChordOnly).toBe(true);
    expect(mixedSections[1].lines[0].isChordOnly).toBe(false);

    // transposeChordProText also handles raw GC format seamlessly
    const transposedText = transposeChordProText('Intro:\nG - D - Bm - D/F# (2x)', 'D', 'E');
    expect(transposedText).toContain('[A] - [E] - [C#m] - [E/G#] (2x)');
  });
});
