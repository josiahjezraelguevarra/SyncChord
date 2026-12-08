import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetDeferredInstallPromptForTests,
  type BeforeInstallPromptEvent,
} from '../../../hooks/usePwaInstall';
import { InstallAppPrompt } from '../InstallAppPrompt';

describe('InstallAppPrompt', () => {
  beforeEach(() => {
    resetDeferredInstallPromptForTests();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0',
      configurable: true,
    });
    Object.defineProperty(navigator, 'platform', {
      value: 'Win32',
      configurable: true,
    });
  });

  it('triggers native prompt when beforeinstallprompt fires', async () => {
    const user = userEvent.setup();
    const promptFn = vi.fn().mockResolvedValue(undefined);

    render(<InstallAppPrompt />);
    expect(screen.queryByRole('button', { name: /Install App/i })).not.toBeInTheDocument();

    const event = new Event('beforeinstallprompt') as BeforeInstallPromptEvent;
    event.preventDefault = vi.fn();
    event.prompt = promptFn;
    event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    act(() => {
      window.dispatchEvent(event);
    });

    const btn = screen.getByRole('button', { name: /Install App/i });
    await user.click(btn);
    expect(promptFn).toHaveBeenCalledTimes(1);
  });

  it('opens iPhone/iPad guided Add to Home Screen modal on iOS Safari', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      configurable: true,
    });

    render(<InstallAppPrompt />);
    const btn = screen.getByRole('button', { name: /Install App/i });
    await user.click(btn);

    expect(
      screen.getByRole('dialog', { name: /Install SyncChord on iPhone \/ iPad/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Choose Add to Home Screen/i)).toBeInTheDocument();
  });
});
