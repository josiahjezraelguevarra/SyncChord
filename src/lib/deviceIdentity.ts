export type StageTheme = 'dark' | 'light';
export type AccidentalPref = 'auto' | 'sharps' | 'flats';
export type StageDisplayMode = 'both' | 'lyrics' | 'chords';

export interface StagePreferences {
  theme: StageTheme;
  fontSize: number;
  columns: 1 | 2;
  accidentalPref: AccidentalPref;
  showNashville: boolean;
  displayMode: StageDisplayMode;
}

const STORAGE_KEYS = {
  deviceId: 'syncchord:device_id',
  stageName: 'syncchord:stage_name',
  preferences: 'syncchord:stage_prefs',
} as const;

export const DEFAULT_STAGE_PREFERENCES: StagePreferences = {
  theme: 'dark',
  fontSize: 18,
  columns: 1,
  accidentalPref: 'auto',
  showNashville: false,
  displayMode: 'both',
};

const memoryFallback = new Map<string, string>();

function readStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Fall back to in-memory storage when localStorage is blocked
  }
  return memoryFallback.get(key) ?? null;
}

function writeStorage(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep in-memory fallback when localStorage throws (e.g. private mode / quota)
  }
}

function generateUuidV4(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

/**
 * Returns the persistent client-generated device UUID, creating and storing one if missing.
 */
export function getOrCreateDeviceId(): string {
  const existing = readStorage(STORAGE_KEYS.deviceId);
  if (existing && existing.trim().length > 0) {
    return existing;
  }
  const fresh = generateUuidV4();
  writeStorage(STORAGE_KEYS.deviceId, fresh);
  return fresh;
}

/**
 * Retrieves the user's saved stage name (empty string if not set yet).
 */
export function getStageName(): string {
  return readStorage(STORAGE_KEYS.stageName) ?? '';
}

/**
 * Trims and persists the user's stage name.
 */
export function setStageName(name: string): string {
  const trimmed = name.trim();
  writeStorage(STORAGE_KEYS.stageName, trimmed);
  return trimmed;
}

function sanitizePreferences(raw: Partial<StagePreferences>): StagePreferences {
  const theme: StageTheme = raw.theme === 'light' ? 'light' : 'dark';
  const fontSize =
    typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize)
      ? Math.min(36, Math.max(12, Math.round(raw.fontSize)))
      : DEFAULT_STAGE_PREFERENCES.fontSize;
  const columns: 1 | 2 = raw.columns === 2 ? 2 : 1;
  const accidentalPref: AccidentalPref =
    raw.accidentalPref === 'sharps' || raw.accidentalPref === 'flats' ? raw.accidentalPref : 'auto';
  const showNashville = typeof raw.showNashville === 'boolean' ? raw.showNashville : false;
  const displayMode: StageDisplayMode =
    raw.displayMode === 'lyrics' || raw.displayMode === 'chords' ? raw.displayMode : 'both';

  return {
    theme,
    fontSize,
    columns,
    accidentalPref,
    showNashville,
    displayMode,
  };
}

/**
 * Returns the user's persisted stage display preferences merged with defaults.
 */
export function getStagePreferences(): StagePreferences {
  const raw = readStorage(STORAGE_KEYS.preferences);
  if (!raw) {
    return { ...DEFAULT_STAGE_PREFERENCES };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StagePreferences>;
    return sanitizePreferences({ ...DEFAULT_STAGE_PREFERENCES, ...parsed });
  } catch {
    return { ...DEFAULT_STAGE_PREFERENCES };
  }
}

/**
 * Merges a partial preference update into persisted stage preferences.
 */
export function saveStagePreferences(patch: Partial<StagePreferences>): StagePreferences {
  const current = getStagePreferences();
  const next = sanitizePreferences({ ...current, ...patch });
  writeStorage(STORAGE_KEYS.preferences, JSON.stringify(next));
  return next;
}

/**
 * Clears the in-memory storage fallback (for isolated unit tests).
 */
export function resetDeviceIdentityMemoryCache(): void {
  memoryFallback.clear();
}
