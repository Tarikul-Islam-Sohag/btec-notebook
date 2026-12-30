/**
 * Returns true when running inside the installed Windows Electron (.exe) app,
 * Android TWA, or an installed standalone PWA (Chrome/Edge/iOS "Add to Home Screen").
 * Used to hide "Download Apps" buttons inside installed apps.
 */
export function isRunningAsApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.btecDesktop?.isDesktop) return true;
  if (typeof navigator !== 'undefined') {
    if (/Electron/i.test(navigator.userAgent)) return true;
    if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  }
  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
    return true;
  }
  try {
    if (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: window-controls-overlay)').matches
    ) {
      return true;
    }
  } catch {
    // ignore matchMedia errors
  }
  return false;
}
