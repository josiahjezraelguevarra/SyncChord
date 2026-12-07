import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RawChordProEditor } from '../RawChordProEditor';

describe('RawChordProEditor', () => {
  it('switches mobile Write and Preview tabs cleanly and inserts section snippets', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <RawChordProEditor
        value=""
        originalKey="G"
        previewKey="G"
        onChange={onChange}
      />,
    );

    const writeTab = screen.getByRole('button', { name: /Write Chords/i });
    const previewTab = screen.getByRole('button', { name: /Live Preview/i });

    expect(writeTab).toHaveAttribute('aria-pressed', 'true');
    expect(previewTab).toHaveAttribute('aria-pressed', 'false');

    await user.click(previewTab);
    expect(writeTab).toHaveAttribute('aria-pressed', 'false');
    expect(previewTab).toHaveAttribute('aria-pressed', 'true');

    await user.click(writeTab);
    await user.click(screen.getByRole('button', { name: '+ Verse 1' }));
    expect(onChange).toHaveBeenCalledWith('{comment: Verse 1}\n');
  });

  it('auto-converts pasted GC chords and forwards detected metadata', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onMetadataDetected = vi.fn();

    const pasted = [
      'A Thousand Hallelujahs',
      'Victory Worship',
      '[D, 71 bpm, 4/4]',
      '',
      'Verse:',
      'G - D - Bm - D/F# (2x)',
    ].join('\n');

    render(
      <RawChordProEditor
        value={pasted}
        originalKey="D"
        previewKey="D"
        onChange={onChange}
        onMetadataDetected={onMetadataDetected}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Auto-Convert Pasted Chords/i }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toContain('{comment: Verse}');
    expect(onMetadataDetected).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'A Thousand Hallelujahs',
        artist: 'Victory Worship',
        key: 'D',
        tempoBpm: 71,
      }),
    );
  });
});
