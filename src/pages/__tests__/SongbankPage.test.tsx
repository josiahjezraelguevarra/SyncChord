import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/dexie';
import { clearAllLocalSyncChordData } from '../../lib/storageConsent';
import { SongbankPage } from '../SongbankPage';

describe('SongbankPage Save to Org state', () => {
  const churchId = 'org-test-1';
  const songbankId = 'bank-org-1';

  beforeEach(async () => {
    await clearAllLocalSyncChordData(db);

    await db.churches.put({
      id: churchId,
      name: 'City Collective',
      location: 'Main Hall',
      adminCode: 'ORG-1111',
      leaderCode: 'LEAD-2222',
      memberCode: 'TEAM-3333',
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });

    await db.songbanks.put({
      id: songbankId,
      churchId,
      name: 'Sunday Morning Set',
      mdMasterCode: 'MD-8888',
      collabCode: 'EDIT-7777',
      viewCode: 'JAM-6666',
      realtimeTopic: 'topic-org-1',
      isPublicRepo: false,
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });

    await db.memberships.put({
      songbankId,
      memberId: 'mem-md',
      deviceId: 'dev-md',
      stageName: 'MD Josiah',
      role: 'md',
      canAddSongs: true,
      canEditSongs: true,
      canTransposeLive: true,
      lastSeen: '2026-12-08T00:00:00.000Z',
    });

    // Org already has "Goodness of God" (Original), NOT Acoustic
    await db.churchSongs.put({
      id: 'org-song-orig',
      churchId,
      title: 'Goodness of God',
      artist: 'Bethel',
      versionLabel: 'Original',
      defaultKey: 'G',
      tempoBpm: 63,
      chordproContent: '[G]All my life',
      addedByName: 'MD Josiah',
      updatedAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    });

    await db.songs.bulkPut([
      {
        id: 'bank-song-orig',
        songbankId,
        addedByName: 'MD Josiah',
        title: 'Goodness of God',
        artist: 'Bethel',
        versionLabel: 'Original',
        originalKey: 'G',
        tempoBpm: 63,
        chordproContent: '[G]All my life',
        updatedAt: '2026-12-08T00:00:00.000Z',
        syncStatus: 'synced',
      },
      {
        id: 'bank-song-acoustic',
        songbankId,
        addedByName: 'MD Josiah',
        title: 'Goodness of God',
        artist: 'Bethel',
        versionLabel: 'Acoustic',
        originalKey: 'A',
        tempoBpm: 60,
        chordproContent: '[A]All my life (Acoustic)',
        updatedAt: '2026-12-08T01:00:00.000Z',
        syncStatus: 'synced',
      },
    ]);
  });

  afterEach(async () => {
    await clearAllLocalSyncChordData(db);
  });

  it('disables Save to Org for versions already in the Organization and disables after saving new ones', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={[`/bank/${songbankId}`]}>
        <Routes>
          <Route path="/bank/:songbankId" element={<SongbankPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('2 versions')).toBeInTheDocument();
    });

    const savedButton = screen.getByRole('button', { name: /Saved in Org/i });
    const saveButton = screen.getByRole('button', { name: /Save to Org/i });

    expect(savedButton).toBeDisabled();
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    await waitFor(async () => {
      const orgSongs = await db.churchSongs.where('churchId').equals(churchId).toArray();
      expect(orgSongs).toHaveLength(2);
      expect(orgSongs.some((s) => s.versionLabel === 'Acoustic')).toBe(true);
    });

    await waitFor(() => {
      const savedButtons = screen.getAllByRole('button', { name: /Saved in Org/i });
      expect(savedButtons).toHaveLength(2);
      for (const btn of savedButtons) {
        expect(btn).toBeDisabled();
      }
    });
  });
});
