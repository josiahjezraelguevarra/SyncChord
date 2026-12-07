import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { KeyTransposeBar } from '../KeyTransposeBar';

describe('KeyTransposeBar', () => {
  it('isolates local overrides (Capo, NNS, Lock View) from broadcasting live key changes', async () => {
    const user = userEvent.setup();
    const onLiveKeyChange = vi.fn();
    const onCapoChange = vi.fn();
    const onToggleNashville = vi.fn();
    const onToggleLocalLock = vi.fn();
    const onDisplayModeChange = vi.fn();
    const onColumnsChange = vi.fn();

    render(
      <KeyTransposeBar
        originalKey="G"
        liveTargetKey="A"
        canTransposeLive
        localLocked={false}
        capoFret={0}
        accidentalPref="auto"
        showNashville={false}
        displayMode="both"
        fontSize={18}
        columns={1}
        theme="dark"
        onLiveKeyChange={onLiveKeyChange}
        onToggleLocalLock={onToggleLocalLock}
        onCapoChange={onCapoChange}
        onAccidentalPrefChange={() => {}}
        onToggleNashville={onToggleNashville}
        onDisplayModeChange={onDisplayModeChange}
        onFontSizeChange={() => {}}
        onColumnsChange={onColumnsChange}
        onToggleColumns={() => {}}
        onToggleTheme={() => {}}
      />,
    );

    // Toggle Lyrics Only / Chords Only without emitting live key change
    await user.click(screen.getByRole('button', { name: 'Lyrics' }));
    await user.click(screen.getByRole('button', { name: 'Chords' }));
    expect(onDisplayModeChange).toHaveBeenNthCalledWith(1, 'lyrics');
    expect(onDisplayModeChange).toHaveBeenNthCalledWith(2, 'chords');

    // Toggle 1 Col / 2 Col directly on the main bar without emitting live key change
    const oneColBtn = screen.getByRole('button', { name: '1 Col' });
    const twoColBtn = screen.getByRole('button', { name: '2 Col' });
    expect(oneColBtn).toHaveAttribute('aria-pressed', 'true');
    expect(twoColBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(twoColBtn);
    await user.click(oneColBtn);
    expect(onColumnsChange).toHaveBeenNthCalledWith(1, 2);
    expect(onColumnsChange).toHaveBeenNthCalledWith(2, 1);
    expect(onLiveKeyChange).not.toHaveBeenCalled();

    // Open Local Override drawer
    await user.click(screen.getByRole('button', { name: /Local Override/i }));
    await user.click(screen.getByLabelText(/Personal Capo/i));
    await user.click(screen.getByRole('option', { name: /Capo 2/i }));
    await user.click(screen.getByRole('button', { name: /NNS \(1-4-5\)/i }));
    await user.click(screen.getByRole('button', { name: /Lock My View/i }));

    expect(onCapoChange).toHaveBeenCalledWith(2);
    expect(onToggleNashville).toHaveBeenCalledTimes(1);
    expect(onToggleLocalLock).toHaveBeenCalledTimes(1);
    expect(onLiveKeyChange).not.toHaveBeenCalled();

    // Authorized live transpose up DOES emit onLiveKeyChange
    await user.click(screen.getByRole('button', { name: /Transpose up/i }));
    expect(onLiveKeyChange).toHaveBeenCalledWith('Bb');
  });

  it('disables live key controls when localLocked is true', () => {
    render(
      <KeyTransposeBar
        originalKey="G"
        liveTargetKey="A"
        canTransposeLive
        localLocked
        capoFret={2}
        accidentalPref="auto"
        showNashville={false}
        fontSize={18}
        columns={1}
        theme="dark"
        onLiveKeyChange={() => {}}
        onToggleLocalLock={() => {}}
        onCapoChange={() => {}}
        onAccidentalPrefChange={() => {}}
        onToggleNashville={() => {}}
        onFontSizeChange={() => {}}
        onToggleColumns={() => {}}
        onToggleTheme={() => {}}
      />,
    );

    expect(screen.getByText('Capo 2 — Play G')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Transpose up/i })).toBeDisabled();
    expect(screen.getByLabelText(/Live band key/i)).toBeDisabled();
  });
});
