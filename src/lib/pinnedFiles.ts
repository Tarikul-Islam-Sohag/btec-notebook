import type { Platform } from '../types';

export interface PinnedFileItem {
  title: string;
  subjectCode: string;
  platform: Platform;
  url: string;
  embedUrl?: string;
  category?: string;
  pageCount?: number;
  pinnedAt: string;
}

const KEY = 'btec_pinned_pdfs';
const EVENT = 'btec-pinned-updated';

export function loadPinnedFiles(): PinnedFileItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.url === 'string') : [];
  } catch {
    return [];
  }
}

export function isFilePinned(url: string): boolean {
  return loadPinnedFiles().some((x) => x.url === url);
}

export function togglePinnedFile(item: Omit<PinnedFileItem, 'pinnedAt'>): {
  pinned: boolean;
  items: PinnedFileItem[];
} {
  const current = loadPinnedFiles();
  const exists = current.some((x) => x.url === item.url);
  const next = exists
    ? current.filter((x) => x.url !== item.url)
    : [{ ...item, pinnedAt: new Date().toISOString() }, ...current];
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore storage errors
  }
  return { pinned: !exists, items: next };
}

export function unpinFile(url: string): PinnedFileItem[] {
  const next = loadPinnedFiles().filter((x) => x.url !== url);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore
  }
  return next;
}

export function onPinnedUpdated(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}
