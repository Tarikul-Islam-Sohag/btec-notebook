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
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) return fileMatch[1];
  const idMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) return idMatch[1];
  return null;
}

export function resolveEmbedUrl(url: string, customEmbedUrl?: string): string | null {
  if (customEmbedUrl) return customEmbedUrl;
  const driveId = extractDriveFileId(url);
  if (
    driveId &&
    typeof window !== 'undefined' &&
    (window.btecDesktop?.isDesktop ||
      (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)))
  ) {
    // Route Google Drive PDFs through Electron's local CORS-free proxy so pdfjs-dist renders them natively
    return `${window.location.origin}/proxy-drive-pdf?id=${encodeURIComponent(driveId)}`;
  }
  return toDrivePreviewUrl(url);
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
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<InAppPdfPayload>;
    if (custom.detail?.embedUrl) {
      handler(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
