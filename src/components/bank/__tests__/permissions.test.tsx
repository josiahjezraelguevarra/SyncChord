import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type LocalRosterMember, type LocalSongbank, type SyncChordDB } from '../../../db/dexie';
import { saveSetlistLocalFirst } from '../../../lib/api';
import { RosterModal } from '../RosterModal';
import { ShareCodesModal } from '../ShareCodesModal';

describe('Sprint 4 permissions, share codes, and setlists', () => {
  let testDb: SyncChordDB;

  const sampleBank: LocalSongbank = {
    id: 'bank-1',
    name: 'Sunday Band',
    mdMasterCode: 'MD-8492',
    collabCode: 'EDIT-3910',
    viewCode: 'JAM-1044',
    realtimeTopic: 'topic-1',
    isPublicRepo: false,
    createdAt: '2026-12-07T00:00:00.000Z',
    syncStatus: 'synced',
  };

  beforeEach(() => {
    testDb = createDatabase(`Sprint4Test_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('ShareCodesModal redacts by role and reveals only one QR/code at a time defaulting to Musician', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ShareCodesModal isOpen songbank={sampleBank} role="viewer" onClose={() => {}} />,
    );
    expect(screen.queryByRole('tab', { name: 'Collaborator' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'MD Master' })).not.toBeInTheDocument();
    expect(screen.queryByText('MD-8492')).not.toBeInTheDocument();
    expect(screen.queryByText('EDIT-3910')).not.toBeInTheDocument();
    expect(screen.getByText('JAM-1044')).toBeInTheDocument();

    rerender(
      <ShareCodesModal isOpen songbank={sampleBank} role="collaborator" onClose={() => {}} />,
    );
    // Defaults to Musician code first
    expect(screen.getByText('JAM-1044')).toBeInTheDocument();
    expect(screen.queryByText('EDIT-3910')).not.toBeInTheDocument();
    expect(screen.queryByText('MD-8492')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'MD Master' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Collaborator' }));
    expect(screen.getByText('EDIT-3910')).toBeInTheDocument();
    expect(screen.queryByText('JAM-1044')).not.toBeInTheDocument();

    rerender(<ShareCodesModal isOpen songbank={sampleBank} role="md" onClose={() => {}} />);
    await user.click(screen.getByRole('tab', { name: 'Musician' }));
    expect(screen.getByText('JAM-1044')).toBeInTheDocument();
    expect(screen.queryByText('EDIT-3910')).not.toBeInTheDocument();
    expect(screen.queryByText('MD-8492')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'MD Master' }));
    expect(screen.getByText('MD-8492')).toBeInTheDocument();
    expect(screen.queryByText('EDIT-3910')).not.toBeInTheDocument();
    expect(screen.queryByText('JAM-1044')).not.toBeInTheDocument();
  });

  it('RosterModal allows MD to toggle non-MD permissions and blocks non-MDs', async () => {
    const user = userEvent.setup();
    const roster: LocalRosterMember[] = [
      {
        id: 'bank-1:m-md',
        songbankId: 'bank-1',
        memberId: 'm-md',
        stageName: 'Josiah',
        role: 'md',
        canAddSongs: true,
        canEditSongs: true,
        canTransposeLive: true,
        lastSeen: '2026-12-07T00:00:00.000Z',
      },
      {
        id: 'bank-1:m-player',
        songbankId: 'bank-1',
        memberId: 'm-player',
        stageName: 'Sarah',
        role: 'viewer',
        canAddSongs: false,
        canEditSongs: false,
        canTransposeLive: false,
        lastSeen: '2026-12-07T00:00:00.000Z',
      },
    ];

    const onToggle = vi.fn();
    const { rerender } = render(
      <RosterModal
        isOpen
        myRole="viewer"
        myMemberId="m-player"
        roster={roster}
        onTogglePermission={onToggle}
        onRemoveMember={() => {}}
        onClose={() => {}}
      />,
    );

    const buttons = screen.getAllByRole('button', { name: /Add Songs:/ });
    expect(buttons[1]).toBeDisabled();
    await user.click(buttons[1]);
    expect(onToggle).not.toHaveBeenCalled();

    rerender(
      <RosterModal
        isOpen
        myRole="md"
        myMemberId="m-md"
        roster={roster}
        onTogglePermission={onToggle}
        onRemoveMember={() => {}}
        onClose={() => {}}
      />,
    );

    const mdViewButtons = screen.getAllByRole('button', { name: /Add Songs:/ });
    expect(mdViewButtons[0]).toBeDisabled(); // MD row itself cannot be toggled
    expect(mdViewButtons[1]).not.toBeDisabled();
    await user.click(mdViewButtons[1]);
    expect(onToggle).toHaveBeenCalledWith(roster[1], 'canAddSongs');
  });

  it('saveSetlistLocalFirst preserves ordered items and per-song key overrides in Dexie', async () => {
    const result = await saveSetlistLocalFirst({
      songbankId: 'bank-1',
      name: 'Christmas Eve',
      gigDate: '2026-12-24',
      items: [
        { position: 0, songId: 'song-1', overrideKey: 'A', notes: 'Pad intro' },
        { position: 1, songId: 'song-2', overrideKey: 'D' },
      ],
      database: testDb,
      client: null,
      deviceId: 'dev-1',
      isOnline: false,
    });

    expect(result.synced).toBe(false);
    const saved = await testDb.setlists.get(result.setlist.id);
    expect(saved?.items).toEqual([
      { position: 0, songId: 'song-1', overrideKey: 'A', notes: 'Pad intro' },
      { position: 1, songId: 'song-2', overrideKey: 'D', notes: undefined },
    ]);
    expect(await testDb.mutationQueue.count()).toBe(1);
  });
});
