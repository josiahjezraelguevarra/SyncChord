import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CookiesPolicyPage } from '../CookiesPolicyPage';
import { LandingPage } from '../LandingPage';
import { PrivacyPolicyPage } from '../PrivacyPolicyPage';
import { TermsPage } from '../TermsPage';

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

  it('renders PrivacyPolicyPage, TermsPage, and CookiesPolicyPage with expected legal sections', () => {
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
    expect(screen.getByText('syncchord:device_id')).toBeInTheDocument();
    expect(screen.getByText('SyncChordDB')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Clear All Local Device Data/i }),
    ).toBeInTheDocument();
  });
});
