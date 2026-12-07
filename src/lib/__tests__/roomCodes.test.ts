import { describe, expect, it } from 'vitest';
import type { LocalChurch, LocalSongbank } from '../../db/dexie';
import {
  classifyRoomCode,
  computeUpgradedChurchRole,
  computeUpgradedRole,
  generateChurchCodes,
  generateSongbankCodes,
  isValidChurchCodeFormat,
  isValidRoomCodeFormat,
  mapChurchRoleToSongbankRole,
  normalizeRoomCode,
  redactChurchForRole,
  redactSongbankForRole,
} from '../roomCodes';

describe('roomCodes', () => {
  it('generates distinct MD/EDIT/JAM codes without ambiguous 0/O/1/I characters', () => {
    for (let i = 0; i < 20; i += 1) {
      const codes = generateSongbankCodes();
      expect(codes.mdMasterCode).toMatch(/^MD-[2-9A-HJ-NP-Z]{4}$/);
      expect(codes.collabCode).toMatch(/^EDIT-[2-9A-HJ-NP-Z]{4}$/);
      expect(codes.viewCode).toMatch(/^JAM-[2-9A-HJ-NP-Z]{4}$/);
      expect(codes.mdMasterCode.split('-')[1]).not.toMatch(/[0O1I]/);
      expect(codes.collabCode.split('-')[1]).not.toMatch(/[0O1I]/);
      expect(codes.viewCode.split('-')[1]).not.toMatch(/[0O1I]/);
    }
  });

  it('normalizes and validates room codes', () => {
    expect(normalizeRoomCode('  jam - 1044  ')).toBe('JAM-1044');
    expect(isValidRoomCodeFormat('md-8492')).toBe(true);
    expect(isValidRoomCodeFormat('EDIT-3910')).toBe(true);
    expect(isValidRoomCodeFormat('JAM-1044')).toBe(true);
    expect(isValidRoomCodeFormat('BAD-1044')).toBe(false);
    expect(isValidRoomCodeFormat('JAM-12')).toBe(false);
  });

  it('computes monotonic role upgrades and never downgrades', () => {
    expect(computeUpgradedRole('viewer', 'viewer')).toBe('viewer');
    expect(computeUpgradedRole('viewer', 'collaborator')).toBe('collaborator');
    expect(computeUpgradedRole('viewer', 'md')).toBe('md');
    expect(computeUpgradedRole('collaborator', 'viewer')).toBe('collaborator');
    expect(computeUpgradedRole('collaborator', 'md')).toBe('md');
    expect(computeUpgradedRole('md', 'viewer')).toBe('md');
    expect(computeUpgradedRole('md', 'collaborator')).toBe('md');
  });

  it('redacts privileged room codes strictly by role', () => {
    const bank: LocalSongbank = {
      id: 'b-1',
      name: 'Grace Band',
      mdMasterCode: 'MD-8492',
      collabCode: 'EDIT-3910',
      viewCode: 'JAM-1044',
      realtimeTopic: 'topic-1',
      isPublicRepo: false,
      createdAt: '2026-12-07T00:00:00.000Z',
      syncStatus: 'synced',
    };

    const viewerBank = redactSongbankForRole(bank, 'viewer');
    expect(viewerBank.mdMasterCode).toBeUndefined();
    expect(viewerBank.collabCode).toBeUndefined();
    expect(viewerBank.viewCode).toBe('JAM-1044');

    const collabBank = redactSongbankForRole(bank, 'collaborator');
    expect(collabBank.mdMasterCode).toBeUndefined();
    expect(collabBank.collabCode).toBe('EDIT-3910');
    expect(collabBank.viewCode).toBe('JAM-1044');

    const mdBank = redactSongbankForRole(bank, 'md');
    expect(mdBank.mdMasterCode).toBe('MD-8492');
    expect(mdBank.collabCode).toBe('EDIT-3910');
    expect(mdBank.viewCode).toBe('JAM-1044');
  });

  it('generates, classifies, redacts, and maps Organization codes cleanly (including legacy CH-)', () => {
    const churchCodes = generateChurchCodes();
    expect(churchCodes.adminCode).toMatch(/^ORG-[2-9A-HJ-NP-Z]{4}$/);
    expect(churchCodes.leaderCode).toMatch(/^LEAD-[2-9A-HJ-NP-Z]{4}$/);
    expect(churchCodes.memberCode).toMatch(/^TEAM-[2-9A-HJ-NP-Z]{4}$/);
    expect(isValidChurchCodeFormat(churchCodes.adminCode)).toBe(true);
    expect(isValidChurchCodeFormat('CH-4821')).toBe(true);
    expect(classifyRoomCode('CH-4821')).toBe('church');

    expect(classifyRoomCode(churchCodes.leaderCode)).toBe('church');
    expect(classifyRoomCode('JAM-1044')).toBe('songbank');
    expect(classifyRoomCode('XYZ-1044')).toBeNull();

    expect(computeUpgradedChurchRole('member', 'leader')).toBe('leader');
    expect(computeUpgradedChurchRole('admin', 'member')).toBe('admin');

    expect(mapChurchRoleToSongbankRole('admin')).toBe('md');
    expect(mapChurchRoleToSongbankRole('leader')).toBe('collaborator');
    expect(mapChurchRoleToSongbankRole('member')).toBe('viewer');

    const church: LocalChurch = {
      id: 'ch-1',
      name: 'Grace Fellowship',
      location: 'Manila',
      adminCode: churchCodes.adminCode,
      leaderCode: churchCodes.leaderCode,
      memberCode: churchCodes.memberCode,
      createdAt: '2026-12-08T00:00:00.000Z',
      syncStatus: 'synced',
    };

    const asMember = redactChurchForRole(church, 'member');
    expect(asMember.adminCode).toBeUndefined();
    expect(asMember.leaderCode).toBeUndefined();
    expect(asMember.memberCode).toBe(churchCodes.memberCode);

    const asLeader = redactChurchForRole(church, 'leader');
    expect(asLeader.adminCode).toBeUndefined();
    expect(asLeader.leaderCode).toBe(churchCodes.leaderCode);
  });
});
