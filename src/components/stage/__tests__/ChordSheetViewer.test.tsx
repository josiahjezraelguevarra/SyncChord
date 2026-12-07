import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ParsedSection } from '../../../lib/chordEngine';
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
});
