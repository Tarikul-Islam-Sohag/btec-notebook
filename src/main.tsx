import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Polyfill ES2025 Uint8Array.prototype.toHex for Chromium < 140 (e.g., Electron 35)
if (typeof (Uint8Array.prototype as { toHex?: () => string }).toHex !== 'function') {
  Object.defineProperty(Uint8Array.prototype, 'toHex', {
    value: function (this: Uint8Array) {
      let out = '';
      for (let i = 0; i < this.length; i++) {
        out += this[i].toString(16).padStart(2, '0');
      }
      return out;
    },
    configurable: true,
    writable: true,
  });
}

// Only register Service Worker on Web (never inside Electron desktop, so local proxies & bundles never stall)
const isElectron =
  Boolean(window.btecDesktop?.isDesktop) || /Electron/i.test(navigator.userAgent);
if ('serviceWorker' in navigator && import.meta.env.PROD && !isElectron) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore service worker registration errors
    });
  });
} else if ('serviceWorker' in navigator && isElectron) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => void r.unregister());
  }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
