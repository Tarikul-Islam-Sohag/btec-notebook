import { toDrivePreviewUrl } from '../types';

export interface InAppPdfPayload {
  title: string;
  embedUrl: string;
  externalUrl: string;
}

const EVENT_NAME = 'btec-open-in-app-pdf';

export function extractDriveFileId(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fileMatch = trimmed.match(/(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) return fileMatch[1];
  const idMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) return idMatch[1];
  const contentMatch = trimmed.match(
    /drive\.usercontent\.google\.com\/download\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/
  );
  if (contentMatch) return contentMatch[1];
  const proxyMatch = trimmed.match(/\/proxy-drive-pdf\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/);
  if (proxyMatch) return proxyMatch[1];
  return null;
}

export function isDesktopApp(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(
      window.btecDesktop?.isDesktop ||
        (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent))
    )
  );
}

export function resolveEmbedUrl(url: string, customEmbedUrl?: string): string | null {
  if (customEmbedUrl && customEmbedUrl.startsWith('/download/')) {
    return customEmbedUrl;
  }

  const driveId =
    extractDriveFileId(url) || (customEmbedUrl ? extractDriveFileId(customEmbedUrl) : null);

  // Inside the Windows Electron desktop app, ALWAYS route Drive PDFs through local CORS-free proxy
  // (even if an older Saved/Recent item stored a stale drive.google.com/preview customEmbedUrl).
  if (driveId && isDesktopApp()) {
    return `${window.location.origin}/proxy-drive-pdf?id=${encodeURIComponent(driveId)}`;
  }

  if (customEmbedUrl) {
    if (customEmbedUrl.includes('/proxy-drive-pdf')) {
      return driveId
        ? `https://drive.google.com/file/d/${driveId}/preview`
        : toDrivePreviewUrl(url);
    }
    return customEmbedUrl;
  }
  return (
    toDrivePreviewUrl(url) ??
    (driveId ? `https://drive.google.com/file/d/${driveId}/preview` : null)
  );
}

export function openInAppPdf(title: string, url: string, customEmbedUrl?: string): boolean {
  const embedUrl = resolveEmbedUrl(url, customEmbedUrl);
  if (!embedUrl || typeof window === 'undefined') {
    return false;
  }
  window.dispatchEvent(
    new CustomEvent<InAppPdfPayload>(EVENT_NAME, {
      detail: { title, embedUrl, externalUrl: url },
    })
  );
  return true;
}

export function subscribeOpenInAppPdf(handler: (payload: InAppPdfPayload) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<InAppPdfPayload>;
    if (custom.detail?.embedUrl) {
      handler(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
