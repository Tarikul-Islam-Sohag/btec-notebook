/**
 * Returns true when running inside the installed Windows Electron (.exe) app
 * or as an installed standalone PWA (Chrome/Edge "Install App").
 * Used to hide "Download Apps" buttons inside installed apps.
 */
export function isRunningAsApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.btecDesktop?.isDesktop) return true;
  if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) return true;
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  } catch {
    // ignore matchMedia errors
  }
  return false;
}
