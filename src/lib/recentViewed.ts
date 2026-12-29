import type { Platform } from '../types';

export interface RecentViewedItem {
  title: string;
  subjectCode: string;
  platform: Platform;
  url: string;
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
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.url === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function recordRecentViewed(item: Omit<RecentViewedItem, 'viewedAt'>): RecentViewedItem[] {
  try {
    const entry: RecentViewedItem = { ...item, viewedAt: new Date().toISOString() };
    const next = [entry, ...loadRecentViewed().filter((x) => x.url !== item.url)].slice(0, 10);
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
