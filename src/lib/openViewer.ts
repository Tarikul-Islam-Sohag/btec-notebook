import { toDrivePreviewUrl } from '../types';

export interface InAppPdfPayload {
  title: string;
  embedUrl: string;
  externalUrl: string;
}

const EVENT_NAME = 'btec-open-in-app-pdf';

export function openInAppPdf(title: string, url: string, customEmbedUrl?: string): boolean {
  const embedUrl = customEmbedUrl || toDrivePreviewUrl(url);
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
