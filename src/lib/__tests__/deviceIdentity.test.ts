import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_STAGE_PREFERENCES,
  getOrCreateDeviceId,
  getStageName,
  getStagePreferences,
  resetDeviceIdentityMemoryCache,
  saveStagePreferences,
  setStageName,
} from '../deviceIdentity';

describe('deviceIdentity', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDeviceIdentityMemoryCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates and persists a valid UUID v4 deviceId across calls', () => {
    const first = getOrCreateDeviceId();
    const second = getOrCreateDeviceId();

    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(second).toBe(first);
  });

  it('trims and persists stageName', () => {
    expect(getStageName()).toBe('');
    const saved = setStageName('   Alex (Keys)   ');
    expect(saved).toBe('Alex (Keys)');
    expect(getStageName()).toBe('Alex (Keys)');
  });

  it('merges stage preferences cleanly while preserving defaults', () => {
    expect(getStagePreferences()).toEqual(DEFAULT_STAGE_PREFERENCES);

    const updated = saveStagePreferences({
      theme: 'light',
      fontSize: 24,
      showNashville: true,
    });

    expect(updated).toEqual({
      theme: 'light',
      fontSize: 24,
      columns: 1,
      accidentalPref: 'auto',
      showNashville: true,
      displayMode: 'both',
    });
    expect(getStagePreferences()).toEqual(updated);

    expect(saveStagePreferences({ displayMode: 'lyrics' }).displayMode).toBe('lyrics');
    expect(saveStagePreferences({ displayMode: 'chords' }).displayMode).toBe('chords');
  });

  it('survives localStorage errors by using in-memory fallback', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const id1 = getOrCreateDeviceId();
    const id2 = getOrCreateDeviceId();
    expect(id1).toBeTruthy();
    expect(id2).toBe(id1);

    setStageName('Sam (Bass)');
    expect(getStageName()).toBe('Sam (Bass)');

    const prefs = saveStagePreferences({ columns: 2, accidentalPref: 'flats' });
    expect(prefs.columns).toBe(2);
    expect(prefs.accidentalPref).toBe('flats');
  });
});
