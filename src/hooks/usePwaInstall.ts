import { useCallback, useEffect, useState } from 'react';
import { isIosSafari, isStandaloneApp } from '../lib/storagePersistence';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPromptEvent: BeforeInstallPromptEvent | null = null;

export function resetDeferredInstallPromptForTests() {
  deferredPromptEvent = null;
}

export function usePwaInstall() {
  const [canPromptNative, setCanPromptNative] = useState(() => Boolean(deferredPromptEvent));
  const [isInstalled, setIsInstalled] = useState(() => isStandaloneApp());
  const [isIosGuideNeeded] = useState(() => !isStandaloneApp() && isIosSafari());

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPromptEvent = event as BeforeInstallPromptEvent;
      setCanPromptNative(true);
    };

    const handleAppInstalled = () => {
      deferredPromptEvent = null;
      setCanPromptNative(false);
      setIsInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPromptEvent) {
      return 'unavailable';
    }
    const promptEvent = deferredPromptEvent;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      deferredPromptEvent = null;
      setCanPromptNative(false);
      setIsInstalled(true);
    }
    return choice.outcome;
  }, []);

  return {
    canPromptNative,
    isIosGuideNeeded,
    isInstalled,
    promptInstall,
  };
}
