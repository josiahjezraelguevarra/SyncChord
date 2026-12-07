import { db, type SyncChordDB } from '../db/dexie';
import { resetDeviceIdentityMemoryCache } from './deviceIdentity';

const CONSENT_STORAGE_KEY = 'syncchord:storage_consent';
const STORAGE_PREFIX = 'syncchord:';

export interface StorageConsentState {
  acknowledged: boolean;
  acknowledgedAt: string | null;
  version: '1.0';
}

const DEFAULT_CONSENT: StorageConsentState = {
  acknowledged: false,
  acknowledgedAt: null,
  version: '1.0',
};

let memoryConsentFallback: StorageConsentState | null = null;

function readRawConsent(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(CONSENT_STORAGE_KEY);
    }
  } catch {
    // Fall back to in-memory state when localStorage is unavailable
  }
  return memoryConsentFallback ? JSON.stringify(memoryConsentFallback) : null;
}

function writeRawConsent(state: StorageConsentState): void {
  memoryConsentFallback = state;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Keep memory fallback
  }
}

/**
 * Reads whether the visitor has acknowledged SyncChord's local-storage & cookie notice.
 */
export function getStorageConsent(): StorageConsentState {
  const raw = readRawConsent();
  if (!raw) {
    return memoryConsentFallback ? { ...memoryConsentFallback } : { ...DEFAULT_CONSENT };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StorageConsentState>;
    return {
      acknowledged: Boolean(parsed.acknowledged),
      acknowledgedAt: typeof parsed.acknowledgedAt === 'string' ? parsed.acknowledgedAt : null,
      version: '1.0',
    };
  } catch {
    return { ...DEFAULT_CONSENT };
  }
}

/**
 * Records acknowledgement of SyncChord's functional local storage & zero-tracking notice.
 */
export function acknowledgeStorageConsent(): StorageConsentState {
  const next: StorageConsentState = {
    acknowledged: true,
    acknowledgedAt: new Date().toISOString(),
    version: '1.0',
  };
  writeRawConsent(next);
  return next;
}

/**
 * Clears consent state (useful for tests or resetting notice).
 */
export function resetStorageConsent(): void {
  memoryConsentFallback = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

/**
 * Clears all SyncChord local IndexedDB tables and syncchord:* localStorage keys on this device.
 * Keeps the Dexie database handle open so the app remains usable immediately after erasure.
 */
export async function clearAllLocalSyncChordData(database: SyncChordDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.songbanks,
      database.memberships,
      database.rosterCache,
      database.songs,
      database.setlists,
      database.mutationQueue,
    ],
    async () => {
      await database.songbanks.clear();
      await database.memberships.clear();
      await database.rosterCache.clear();
      await database.songs.clear();
      await database.setlists.clear();
      await database.mutationQueue.clear();
    },
  );

  resetDeviceIdentityMemoryCache();
  memoryConsentFallback = null;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(STORAGE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage removal errors
  }
}
