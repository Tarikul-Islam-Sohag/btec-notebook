import type { Platform } from '../types';
import { extractDriveFileId } from './openViewer';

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

export function canonicalPdfKey(url: string): string {
  const driveId = extractDriveFileId(url);
  return driveId ? `drive:${driveId}` : url.trim();
}

export function loadPinnedFiles(): PinnedFileItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: PinnedFileItem[] = [];
    for (const x of parsed) {
      if (!x || typeof x.url !== 'string') continue;
      const k = canonicalPdfKey(x.url);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(x);
    }
    return out;
  } catch {
    return [];
  }
}

export function isFilePinned(url: string): boolean {
  const targetKey = canonicalPdfKey(url);
  return loadPinnedFiles().some((x) => canonicalPdfKey(x.url) === targetKey);
}

export function togglePinnedFile(item: Omit<PinnedFileItem, 'pinnedAt'>): {
  pinned: boolean;
  items: PinnedFileItem[];
} {
  const current = loadPinnedFiles();
  const targetKey = canonicalPdfKey(item.url);
  const exists = current.some((x) => canonicalPdfKey(x.url) === targetKey);
  const next = exists
    ? current.filter((x) => canonicalPdfKey(x.url) !== targetKey)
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
  const targetKey = canonicalPdfKey(url);
  const next = loadPinnedFiles().filter((x) => canonicalPdfKey(x.url) !== targetKey);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore
  }
  return next;
}

export function onPinnedUpdated(callback: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) callback();
  };
  window.addEventListener(EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}
