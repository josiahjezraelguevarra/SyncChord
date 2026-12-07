import type { ChurchRole, LocalChurch, LocalSongbank, MemberRole } from '../db/dexie';

const UNAMBIGUOUS_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const ROLE_RANK: Record<MemberRole, number> = {
  viewer: 0,
  collaborator: 1,
  md: 2,
};

const CHURCH_ROLE_RANK: Record<ChurchRole, number> = {
  member: 0,
  leader: 1,
  admin: 2,
};

export interface SongbankCodeBundle {
  mdMasterCode: string;
  collabCode: string;
  viewCode: string;
}

export interface ChurchCodeBundle {
  adminCode: string;
  leaderCode: string;
  memberCode: string;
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

/**
 * Generates three distinct, ambiguity-free Organization access codes (ORG-XXXX, LEAD-XXXX, TEAM-XXXX).
 */
export function generateChurchCodes(): ChurchCodeBundle {
  const adminSuffix = randomSegment(4);
  let leaderSuffix = randomSegment(4);
  while (leaderSuffix === adminSuffix) {
    leaderSuffix = randomSegment(4);
  }
  let memberSuffix = randomSegment(4);
  while (memberSuffix === adminSuffix || memberSuffix === leaderSuffix) {
    memberSuffix = randomSegment(4);
  }

  return {
    adminCode: `ORG-${adminSuffix}`,
    leaderCode: `LEAD-${leaderSuffix}`,
    memberCode: `TEAM-${memberSuffix}`,
  };
}

/**
 * Validates that a code matches SyncChord's Organization code format (ORG-/LEAD-/TEAM-, plus legacy CH-).
 */
export function isValidChurchCodeFormat(input: string): boolean {
  const normalized = normalizeRoomCode(input);
  return /^(ORG|CH|LEAD|TEAM)-[A-Z0-9]{4,8}$/.test(normalized);
}

/**
 * Classifies a room code as either a Church code or a Songbank code (or null if invalid).
 */
export function classifyRoomCode(input: string): 'church' | 'songbank' | null {
  if (isValidChurchCodeFormat(input)) {
    return 'church';
  }
  if (isValidRoomCodeFormat(input)) {
    return 'songbank';
  }
  return null;
}

/**
 * Monotonically upgrades Church roles (member -> leader -> admin) and never downgrades.
 */
export function computeUpgradedChurchRole(
  existing: ChurchRole,
  incoming: ChurchRole,
): ChurchRole {
  return CHURCH_ROLE_RANK[incoming] > CHURCH_ROLE_RANK[existing] ? incoming : existing;
}

/**
 * Strips privileged Church codes based on the caller's Church role.
 */
export function redactChurchForRole(church: LocalChurch, role: ChurchRole): LocalChurch {
  return {
    ...church,
    adminCode: role === 'admin' ? church.adminCode : undefined,
    leaderCode: role === 'admin' || role === 'leader' ? church.leaderCode : undefined,
  };
}

/**
 * Maps a Church role to the inherited Songbank role for Songbanks owned by that Church.
 */
export function mapChurchRoleToSongbankRole(role: ChurchRole): MemberRole {
  if (role === 'admin') return 'md';
  if (role === 'leader') return 'collaborator';
  return 'viewer';
}
