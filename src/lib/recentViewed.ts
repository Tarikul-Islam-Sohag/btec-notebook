import type { Platform } from '../types';
import { canonicalPdfKey } from './pinnedFiles';

export interface RecentViewedItem {
  title: string;
  subjectCode: string;
  platform: Platform;
  url: string;
  embedUrl?: string;
  category?: string;
  pageCount?: number;
  viewedAt: string;
}

const KEY = 'btec_recently_viewed';

export function loadRecentViewed(): RecentViewedItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: RecentViewedItem[] = [];
    for (const x of parsed) {
      if (!x || typeof x.url !== 'string') continue;
      const k = canonicalPdfKey(x.url);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(x);
      if (out.length >= 10) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function recordRecentViewed(item: Omit<RecentViewedItem, 'viewedAt'>): RecentViewedItem[] {
  try {
    const entry: RecentViewedItem = { ...item, viewedAt: new Date().toISOString() };
    const targetKey = canonicalPdfKey(item.url);
    const next = [entry, ...loadRecentViewed().filter((x) => canonicalPdfKey(x.url) !== targetKey)].slice(0, 10);
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('btec-recent-updated'));
    return next;
  } catch {
    return [];
  }
}

export function clearRecentViewed(): void {
  try {
    window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event('btec-recent-updated'));
  } catch {
    // ignore
  }
}
