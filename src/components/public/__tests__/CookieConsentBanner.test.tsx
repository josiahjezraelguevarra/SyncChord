import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { getStorageConsent, resetStorageConsent } from '../../../lib/storageConsent';
import { CookieConsentBanner } from '../CookieConsentBanner';

describe('CookieConsentBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageConsent();
  });

  it('displays notice on first visit, persists acknowledgment on Got It, and stays hidden on remount', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <MemoryRouter>
        <CookieConsentBanner />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('region', { name: /Cookies and local storage notice/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Storage & Cookies Policy/i })).toHaveAttribute(
      'href',
      '/cookies',
    );

    await user.click(screen.getByRole('button', { name: /Got It/i }));

    expect(
      screen.queryByRole('region', { name: /Cookies and local storage notice/i }),
    ).not.toBeInTheDocument();
    expect(getStorageConsent().acknowledged).toBe(true);
    unmount();

    render(
      <MemoryRouter>
        <CookieConsentBanner />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole('region', { name: /Cookies and local storage notice/i }),
    ).not.toBeInTheDocument();
  });
});
