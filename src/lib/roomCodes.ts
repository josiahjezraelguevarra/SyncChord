import type { LocalSongbank, MemberRole } from '../db/dexie';

const UNAMBIGUOUS_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const ROLE_RANK: Record<MemberRole, number> = {
  viewer: 0,
  collaborator: 1,
  md: 2,
};

export interface SongbankCodeBundle {
  mdMasterCode: string;
  collabCode: string;
  viewCode: string;
}

function randomSegment(length = 4): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += UNAMBIGUOUS_ALPHABET[bytes[i] % UNAMBIGUOUS_ALPHABET.length];
  }
  return out;
}

/**
 * Generates three distinct, ambiguity-free Songbank access codes.
 */
export function generateSongbankCodes(): SongbankCodeBundle {
  const mdSuffix = randomSegment(4);
  let collabSuffix = randomSegment(4);
  while (collabSuffix === mdSuffix) {
    collabSuffix = randomSegment(4);
  }
  let viewSuffix = randomSegment(4);
  while (viewSuffix === mdSuffix || viewSuffix === collabSuffix) {
    viewSuffix = randomSegment(4);
  }

  return {
    mdMasterCode: `MD-${mdSuffix}`,
    collabCode: `EDIT-${collabSuffix}`,
    viewCode: `JAM-${viewSuffix}`,
  };
}

/**
 * Trims, uppercases, and strips whitespace inside a room code.
 */
export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Validates that a room code matches SyncChord's prefix + code format.
 */
export function isValidRoomCodeFormat(input: string): boolean {
  const normalized = normalizeRoomCode(input);
  return /^(MD|EDIT|JAM)-[A-Z0-9]{4,8}$/.test(normalized);
}

/**
 * Monotonically upgrades roles (viewer -> collaborator -> md) and never downgrades.
 */
export function computeUpgradedRole(existing: MemberRole, incoming: MemberRole): MemberRole {
  return ROLE_RANK[incoming] > ROLE_RANK[existing] ? incoming : existing;
}

/**
 * Default granular permissions granted for a given role.
 */
export function permissionsForRole(role: MemberRole): {
  canAddSongs: boolean;
  canEditSongs: boolean;
  canTransposeLive: boolean;
} {
  if (role === 'md' || role === 'collaborator') {
    return {
      canAddSongs: true,
      canEditSongs: true,
      canTransposeLive: true,
    };
  }
  return {
    canAddSongs: false,
    canEditSongs: false,
    canTransposeLive: false,
  };
}

/**
 * Strips privileged room codes from a LocalSongbank based on the caller's role.
 */
export function redactSongbankForRole(bank: LocalSongbank, role: MemberRole): LocalSongbank {
  return {
    ...bank,
    mdMasterCode: role === 'md' ? bank.mdMasterCode : undefined,
    collabCode: role === 'md' || role === 'collaborator' ? bank.collabCode : undefined,
  };
}
