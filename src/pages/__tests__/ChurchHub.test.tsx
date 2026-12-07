import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChurchShareCodesModal } from '../../components/church/ChurchShareCodesModal';
import { db, type LocalChurch } from '../../db/dexie';
import { clearAllLocalSyncChordData } from '../../lib/storageConsent';
import { ChurchHubPage } from '../ChurchHubPage';

describe('ChurchHubPage & ChurchShareCodesModal', () => {
  const sampleChurch: LocalChurch = {
    id: 'ch-test-1',
    name: 'Cornerstone Worship',
    location: 'Main Campus',
    adminCode: 'CH-8492',
    leaderCode: 'LEAD-3910',
    memberCode: 'TEAM-1044',
    createdAt: '2026-12-08T00:00:00.000Z',
    syncStatus: 'synced',
  };

  beforeEach(async () => {
    await clearAllLocalSyncChordData(db);

    await db.churches.put(sampleChurch);
    await db.churchMemberships.put({
      churchId: sampleChurch.id,
      memberId: 'mem-admin',
      deviceId: 'dev-admin',
      stageName: 'MD Josiah',
      role: 'admin',
      lastSeen: '2026-12-08T00:00:00.000Z',
    });
    await db.churchSingers.put({
      id: 'singer-grace',
      churchId: sampleChurch.id,
      name: 'Grace',
      vocalTag: 'Lead',
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await db.churchSongs.put({
      id: 'csong-1',
      churchId: sampleChurch.id,
      title: 'Holy Forever',
      artist: 'Chris Tomlin',
      defaultKey: 'G',
      tempoBpm: 72,
      chordproContent: '{comment: Chorus}\n[G]Your name is the [C]highest',
      addedByName: 'MD Josiah',
      updatedAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
    await db.singerSongKeys.put({
      id: 'skey-1',
      churchId: sampleChurch.id,
      churchSongId: 'csong-1',
      singerId: 'singer-grace',
      preferredKey: 'Ab',
      capoFret: 1,
      notes: 'Acoustic capo 1',
      timesSung: 3,
      lastSungAt: '2026-12-01',
      updatedAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });
  });

  afterEach(async () => {
    await clearAllLocalSyncChordData(db);
  });

  it('displays Master Songs with Singer Key pills, logs +1 Sung, and filters Singer repertoire', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={[`/church/${sampleChurch.id}`]}>
        <Routes>
          <Route path="/church/:churchId" element={<ChurchHubPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Cornerstone Worship')).toBeInTheDocument();
    });

    expect(screen.getByText('Holy Forever')).toBeInTheDocument();
    expect(screen.getByText('Grace')).toBeInTheDocument();
    expect(screen.getByText('Ab')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+1 Sung/i }));
    await waitFor(async () => {
      const updated = await db.singerSongKeys.get('skey-1');
      expect(updated?.timesSung).toBe(4);
    });

    await user.click(screen.getByRole('button', { name: /Singers \(1\)/i }));
    expect(screen.getByText(/Grace's Repertoire/i)).toBeInTheDocument();
    expect(screen.getByText(/Key: Ab/i)).toBeInTheDocument();
    expect(screen.getByText(/Acoustic capo 1/i)).toBeInTheDocument();
  });

  it('ChurchShareCodesModal redacts by role and reveals only one code at a time defaulting to Team', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ChurchShareCodesModal isOpen church={sampleChurch} role="member" onClose={() => {}} />,
    );
    expect(screen.queryByRole('tab', { name: 'Leader' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Admin' })).not.toBeInTheDocument();
    expect(screen.queryByText('CH-8492')).not.toBeInTheDocument();
    expect(screen.queryByText('LEAD-3910')).not.toBeInTheDocument();
    expect(screen.getByText('TEAM-1044')).toBeInTheDocument();

    rerender(
      <ChurchShareCodesModal isOpen church={sampleChurch} role="leader" onClose={() => {}} />,
    );
    expect(screen.getByText('TEAM-1044')).toBeInTheDocument();
    expect(screen.queryByText('LEAD-3910')).not.toBeInTheDocument();
    expect(screen.queryByText('CH-8492')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Admin' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Leader' }));
    expect(screen.getByText('LEAD-3910')).toBeInTheDocument();
    expect(screen.queryByText('TEAM-1044')).not.toBeInTheDocument();

    rerender(
      <ChurchShareCodesModal isOpen church={sampleChurch} role="admin" onClose={() => {}} />,
    );
    await user.click(screen.getByRole('tab', { name: 'Team' }));
    expect(screen.getByText('TEAM-1044')).toBeInTheDocument();
    expect(screen.queryByText('LEAD-3910')).not.toBeInTheDocument();
    expect(screen.queryByText('CH-8492')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Admin' }));
    expect(screen.getByText('CH-8492')).toBeInTheDocument();
    expect(screen.queryByText('LEAD-3910')).not.toBeInTheDocument();
    expect(screen.queryByText('TEAM-1044')).not.toBeInTheDocument();
  });

  it('groups multiple song versions under one title card and filters using SelectField', async () => {
    const user = userEvent.setup();

    await db.churchSongs.put({
      id: 'csong-2',
      churchId: sampleChurch.id,
      title: 'Holy Forever',
      artist: 'Chris Tomlin',
      versionLabel: 'Acoustic',
      defaultKey: 'A',
      tempoBpm: 68,
      chordproContent: '[A]Your name is the [D]highest',
      addedByName: 'MD Josiah',
      updatedAt: '2026-12-08T01:00:00.000Z',
      syncStatus: 'synced',
    });

    await db.churchSongs.update('csong-1', { versionLabel: 'Original' });

    render(
      <MemoryRouter initialEntries={[`/church/${sampleChurch.id}`]}>
        <Routes>
          <Route path="/church/:churchId" element={<ChurchHubPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('2 versions')).toBeInTheDocument();
    });

    expect(screen.getByText('Original')).toBeInTheDocument();
    expect(screen.getByText('Acoustic')).toBeInTheDocument();

    // Filter by singer Grace using the styled SelectField -> only Original has Grace's key
    await user.click(screen.getByRole('combobox', { name: /Filter by singer/i }));
    await user.click(screen.getByRole('option', { name: /Singer: Grace/i }));

    expect(screen.getByText('Original')).toBeInTheDocument();
    expect(screen.queryByText('2 versions')).not.toBeInTheDocument();
  });
});
