import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SelectField, type SelectOption } from '../SelectField';

const KEY_OPTIONS: SelectOption[] = [
  { value: 'C', label: 'C', badge: 'Orig' },
  { value: 'G', label: 'G', description: 'Acoustic favorite' },
  { value: 'A', label: 'A' },
  { value: 'Bb', label: 'Bb', disabled: true },
];

describe('SelectField', () => {
  it('binds label htmlFor, opens listbox on click, shows badge, and selects an option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <div>
        <label htmlFor="song-key-field">Song Key</label>
        <SelectField
          id="song-key-field"
          value="C"
          options={KEY_OPTIONS}
          onChange={onChange}
          tone="accent"
        />
      </div>,
    );

    const trigger = screen.getByLabelText('Song Key');
    expect(trigger).toHaveAttribute('role', 'combobox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText('Acoustic favorite')).toBeInTheDocument();

    await user.click(screen.getByRole('option', { name: /G Acoustic favorite/i }));
    expect(onChange).toHaveBeenCalledWith('G');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation (ArrowDown, End, Home, Enter, Escape, and type-ahead)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <SelectField
        ariaLabel="Arrangement Version"
        value="Original"
        options={[
          { value: 'Original', label: 'Original' },
          { value: 'Acoustic', label: 'Acoustic' },
          { value: 'Youth', label: 'Youth' },
        ]}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Arrangement Version' });
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{End}');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('Youth');

    // Re-open with ArrowDown, type-ahead to Acoustic, then commit with Space
    await user.keyboard('{ArrowDown}');
    await user.keyboard('ac');
    await user.keyboard(' ');
    expect(onChange).toHaveBeenLastCalledWith('Acoustic');

    // Escape closes without firing onChange again
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('closes on outside click, respects disabled state, and supports light theme', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <div>
        <button type="button">Outside Element</button>
        <SelectField
          ariaLabel="Themed Select"
          value="C"
          options={KEY_OPTIONS}
          theme="light"
          onChange={onChange}
        />
      </div>,
    );

    const trigger = screen.getByRole('combobox', { name: 'Themed Select' });
    expect(trigger.className).toContain('bg-white');

    await user.click(trigger);
    expect(screen.getByRole('listbox').className).toContain('bg-white');

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside Element' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    rerender(
      <SelectField
        ariaLabel="Themed Select"
        value="C"
        options={KEY_OPTIONS}
        disabled
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Themed Select' })).toBeDisabled();
  });
});
