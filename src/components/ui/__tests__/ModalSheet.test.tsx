import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ModalSheet } from '../ModalSheet';

describe('ModalSheet', () => {
  it('renders nothing when closed', () => {
    render(
      <ModalSheet isOpen={false} onClose={() => {}} title="Hidden Sheet">
        <p>Body</p>
      </ModalSheet>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders dialog, supports close button, Escape key, and backdrop click', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <ModalSheet isOpen onClose={onClose} title="Edit Song" subtitle="Stage options">
        <p>Inside content</p>
      </ModalSheet>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Edit Song' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Inside content')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
