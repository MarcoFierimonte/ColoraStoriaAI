/** Returns true when the app is running inside an installed standalone PWA window. */
export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const matchesMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return matchesMedia || navigatorStandalone;
}

/**
 * Registers the production service worker after initial load and checks for
 * updates softly when the user returns to the app, avoiding disruptive reloads.
 */
export function registerPwaServiceWorker(): void {
  if (
    !import.meta.env.PROD ||
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return;
  }

  const register = () => {
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => undefined);
          }
        });
      })
      .catch((error) => {
        console.warn('[PWA] Service worker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
