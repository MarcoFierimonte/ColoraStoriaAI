import { useCallback, useEffect, useRef, useState } from 'react';
import { isRunningStandalone } from './pwaLifecycle';

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type NavigatorWithInstall = Navigator & {
  install?: () => Promise<void>;
};

export interface PwaInstallState {
  canInstall: boolean;
  isInstalling: boolean;
  statusMessage: string | null;
  triggerInstall: () => Promise<void>;
}

const supportsWebInstall =
  typeof Navigator !== 'undefined' &&
  typeof (Navigator.prototype as unknown as { install?: unknown }).install ===
    'function';

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

/**
 * Exposes progressive app installation via Web Install API (`navigator.install()`)
 * with single-use `beforeinstallprompt` fallback, staying hidden where unsupported.
 */
export function usePwaInstall(): PwaInstallState {
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    isRunningStandalone()
  );
  const [hasDeferredPrompt, setHasDeferredPrompt] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const installingRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const handleDisplayModeChange = () => {
      setIsStandalone(isRunningStandalone());
    };

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPromptRef.current = event as BeforeInstallPromptEvent;
      setHasDeferredPrompt(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setHasDeferredPrompt(false);
      setIsInstalled(true);
      setStatusMessage('App installata sulla schermata Home.');
    };

    mediaQuery?.addEventListener('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery?.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (installingRef.current) return;
    installingRef.current = true;
    setIsInstalling(true);

    try {
      if (supportsWebInstall) {
        await (navigator as NavigatorWithInstall).install?.();
        setStatusMessage('App installata o aperta.');
        setIsInstalled(true);
      } else if (deferredPromptRef.current) {
        const promptEvent = deferredPromptRef.current;
        deferredPromptRef.current = null;
        setHasDeferredPrompt(false);

        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          setStatusMessage('App installata sulla schermata Home.');
          setIsInstalled(true);
        } else {
          setStatusMessage('Installazione annullata.');
        }
      }
    } catch (error) {
      if (isAbortError(error)) {
        setStatusMessage('Installazione annullata.');
      } else {
        setStatusMessage('Impossibile avviare l’installazione.');
        console.error('[PWA] Install error:', error);
      }
    } finally {
      installingRef.current = false;
      setIsInstalling(false);
    }
  }, []);

  const canInstall =
    !isStandalone && !isInstalled && (supportsWebInstall || hasDeferredPrompt);

  return {
    canInstall,
    isInstalling,
    statusMessage,
    triggerInstall,
  };
}
