/**
 * Helpers for requesting persistent browser storage and detecting standalone / iOS Safari mode.
 */

export async function isStoragePersisted(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) {
    return false;
  }
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return false;
  }
  try {
    if (navigator.storage.persisted && (await navigator.storage.persisted())) {
      return true;
    }
    if (navigator.storage.persist) {
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
  return matchStandalone || navStandalone;
}

export function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIosDevice) {
    return false;
  }
  // Exclude third-party iOS wrappers that cannot add to Home Screen natively (Chrome/Firefox/Edge on iOS)
  const isThirdParty = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return !isThirdParty;
}
