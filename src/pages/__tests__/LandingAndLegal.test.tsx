import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CookieConsentBanner } from '../../components/public/CookieConsentBanner';
import { resetStorageConsent } from '../../lib/storageConsent';
import { CookiesPolicyPage } from '../CookiesPolicyPage';
import { LandingPage } from '../LandingPage';
import { PrivacyPolicyPage } from '../PrivacyPolicyPage';
import { TermsPage } from '../TermsPage';

const JARGON_PATTERN =
  /\b(Dexie|Workbox|Supabase|WebRTC|IndexedDB|localStorage|SECURITY DEFINER|RTCPeerConnection|ChordPro|PWA|DataChannel|Progressive Web App|Bridge Node|SC1)\b/i;

describe('Public Landing & Legal Pages', () => {
  it('renders LandingPage with Hero, About, How to Use, and interactive chord preview', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /Keep your whole band in the same key/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Built for real stages/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /From blank chart to synchronized stage/i }),
    ).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Launch Workspace/i })).toHaveAttribute('href', '/app');

    // Interactive preview starts in G with D/F#
    expect(screen.getByText('D/F#')).toBeInTheDocument();

    // Transpose preview to A -> D/F# becomes E/G#
    await user.click(screen.getByRole('button', { name: 'A' }));
    expect(screen.getByText('E/G#')).toBeInTheDocument();

    // Toggle Nashville -> E/G# becomes 5/7
    await user.click(screen.getByRole('button', { name: /Nashville \(1-4-5\)/i }));
    expect(screen.getByText('5/7')).toBeInTheDocument();
  });

  it('renders PrivacyPolicyPage, TermsPage, and CookiesPolicyPage with plain-language legal sections', () => {
    const { unmount: u1 } = render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Data Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Optional Cloud Sync/i })).toBeInTheDocument();
    u1();

    const { unmount: u2 } = render(
      <MemoryRouter>
        <TermsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Terms & Conditions' })).toBeInTheDocument();
    expect(screen.getByText(/Music Copyright Responsibility/i)).toBeInTheDocument();
    u2();

    render(
      <MemoryRouter>
        <CookiesPolicyPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('heading', { name: 'Cookies & Local Storage Policy' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Anonymous Device Identifier')).toBeInTheDocument();
    expect(screen.getByText('Offline Songbank Library')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Clear All Local Device Data/i }),
    ).toBeInTheDocument();
  });

  it('contains zero technical jargon or build/stack mentions on public-facing pages and banner', () => {
    resetStorageConsent();
    const pages = [
      <LandingPage key="landing" />,
      <PrivacyPolicyPage key="privacy" />,
      <TermsPage key="terms" />,
      <CookiesPolicyPage key="cookies" />,
      <CookieConsentBanner key="banner" />,
    ];

    for (const element of pages) {
      const { container, unmount } = render(<MemoryRouter>{element}</MemoryRouter>);
      const text = container.textContent ?? '';
      expect(text).not.toMatch(JARGON_PATTERN);
      unmount();
    }
  });
});
