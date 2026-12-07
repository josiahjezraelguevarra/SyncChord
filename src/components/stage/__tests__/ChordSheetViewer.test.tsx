import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseChordProToSections, type ParsedSection } from '../../../lib/chordEngine';
import { ChordSheetViewer } from '../ChordSheetViewer';

const SAMPLE_SECTIONS: ParsedSection[] = [
  {
    id: 'intro-0',
    label: 'Intro',
    type: 'intro',
    lines: [
      {
        isChordOnly: true,
        items: [
          { chord: 'G', lyrics: '' },
          { chord: 'D/F#', lyrics: '' },
          { chord: 'Em7', lyrics: '' },
          { chord: 'C', lyrics: '' },
        ],
      },
    ],
  },
  {
    id: 'verse-1',
    label: 'Verse 1',
    type: 'verse',
    lines: [
      {
        isChordOnly: false,
        items: [
          { chord: 'G', lyrics: 'Amazing ' },
          { chord: 'C', lyrics: 'grace how sweet' },
        ],
      },
    ],
  },
  {
    id: 'tag-2',
    label: 'Acapella Tag',
    type: 'tag',
    lines: [
      {
        isChordOnly: false,
        items: [{ chord: '', lyrics: 'Praise the Lord forevermore' }],
      },
    ],
  },
];

describe('ChordSheetViewer displayMode', () => {
  it('renders both chords and lyrics by default', () => {
    render(
      <ChordSheetViewer
        sections={SAMPLE_SECTIONS}
        activeSectionId="verse-1"
        fontSize={18}
        columns={1}
        theme="dark"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    expect(screen.getByText('D/F#')).toBeInTheDocument();
    expect(screen.getByText(/Amazing/i)).toBeInTheDocument();
    expect(screen.getByText(/Praise the Lord forevermore/i)).toBeInTheDocument();
  });

  it('hides chords in lyrics-only mode, joins split lyric text, and labels chord-only sections Instrumental', () => {
    render(
      <ChordSheetViewer
        sections={SAMPLE_SECTIONS}
        activeSectionId="verse-1"
        fontSize={18}
        columns={1}
        theme="dark"
        displayMode="lyrics"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    expect(screen.queryByText('D/F#')).not.toBeInTheDocument();
    expect(screen.queryByText('Em7')).not.toBeInTheDocument();
    expect(screen.getByText('Instrumental')).toBeInTheDocument();
    expect(screen.getByText('Amazing grace how sweet')).toBeInTheDocument();
    expect(screen.getByText('Praise the Lord forevermore')).toBeInTheDocument();
  });

  it('hides lyrics in chords-only mode and labels lyric-only sections', () => {
    render(
      <ChordSheetViewer
        sections={SAMPLE_SECTIONS}
        activeSectionId="verse-1"
        fontSize={18}
        columns={1}
        theme="light"
        displayMode="chords"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    expect(screen.getByText('D/F#')).toBeInTheDocument();
    expect(screen.getByText('Em7')).toBeInTheDocument();
    expect(screen.queryByText(/Amazing/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Praise the Lord forevermore/i)).not.toBeInTheDocument();
    expect(screen.getByText('No chords in this section')).toBeInTheDocument();
  });

  it('distinguishes GC chord progressions from sung lyrics across lyrics and chords modes', () => {
    const rawMixedChart = [
      'Intro:',
      'G - A - Bm - |D/F#| (2x)',
      '',
      '[Verse]',
      '',
      'Chorus:',
      '[G]All honor and [D]praise',
    ].join('\n');

    const sections = parseChordProToSections(rawMixedChart, { fromKey: 'D', toKey: 'E' });

    const { rerender } = render(
      <ChordSheetViewer
        sections={sections}
        activeSectionId="intro"
        fontSize={18}
        columns={1}
        theme="dark"
        displayMode="lyrics"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    // Lyrics mode hides progression chords, dashes, bars, and (2x), labeling Intro as Instrumental and [Verse] as Repeat section
    expect(screen.getByText('Instrumental')).toBeInTheDocument();
    expect(screen.getByText('Repeat section')).toBeInTheDocument();
    expect(screen.getByText('All honor and praise')).toBeInTheDocument();
    expect(screen.queryByText('(2x)')).not.toBeInTheDocument();
    expect(screen.queryByText('E/G#')).not.toBeInTheDocument();

    rerender(
      <ChordSheetViewer
        sections={sections}
        activeSectionId="intro"
        fontSize={18}
        columns={1}
        theme="dark"
        displayMode="chords"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    // Chords mode displays transposed progression tokens including (2x) and hides lyrics
    expect(screen.getByText('E/G#')).toBeInTheDocument();
    expect(screen.getByText('(2x)')).toBeInTheDocument();
    expect(screen.queryByText('All honor and praise')).not.toBeInTheDocument();
  });

  it('switches cleanly between 1-column and 2-column chart layouts', () => {
    const { container, rerender } = render(
      <ChordSheetViewer
        sections={SAMPLE_SECTIONS}
        activeSectionId="verse-1"
        fontSize={18}
        columns={1}
        theme="dark"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    const grid1 = container.querySelector('[data-columns="1"]');
    expect(grid1).toBeInTheDocument();
    expect(grid1?.className).not.toContain('columns-2');

    rerender(
      <ChordSheetViewer
        sections={SAMPLE_SECTIONS}
        activeSectionId="verse-1"
        fontSize={18}
        columns={2}
        theme="dark"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    const grid2 = container.querySelector('[data-columns="2"]');
    expect(grid2).toBeInTheDocument();
    expect(grid2?.className).toContain('columns-2');
  });

  it('colors Verse, Chorus, Bridge, and Intro section labels distinctly from amber chords', () => {
    const multiSectionChart = [
      '{comment: Intro}',
      '[G]  [C]',
      '{comment: Verse 1}',
      '[G]Amazing grace',
      '{comment: Chorus}',
      '[C]How sweet the sound',
      '{comment: Bridge}',
      '[D]Forevermore',
    ].join('\n');

    const sections = parseChordProToSections(multiSectionChart);
    const { container } = render(
      <ChordSheetViewer
        sections={sections}
        activeSectionId="chorus-2"
        fontSize={18}
        columns={1}
        theme="dark"
        onSelectSection={() => {}}
        scrollContainerRef={createRef<HTMLDivElement>()}
      />,
    );

    const introBadge = container.querySelector('[data-section-type="intro"]');
    const verseBadge = container.querySelector('[data-section-type="verse"]');
    const chorusBadge = container.querySelector('[data-section-type="chorus"]');
    const bridgeBadge = container.querySelector('[data-section-type="bridge"]');

    expect(introBadge?.className).toContain('emerald');
    expect(verseBadge?.className).toContain('sky');
    expect(chorusBadge?.className).toContain('rose');
    expect(bridgeBadge?.className).toContain('violet');

    for (const badge of [introBadge, verseBadge, chorusBadge, bridgeBadge]) {
      expect(badge?.className).not.toContain('amber');
    }
  });
});
