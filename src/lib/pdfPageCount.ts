import { DRIVE_PDF_PAGE_COUNTS } from './resourcePageCounts';

const STORAGE_KEY = 'btec_pdf_page_counts';
const EVENT_NAME = 'btec-pdf-pagecount-detected';

function extractDriveId(url: string): string | undefined {
  if (!url) return undefined;
  const m =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  return m ? m[1] : undefined;
}

function getPrecomputedPageCount(url: string): number | undefined {
  const id = extractDriveId(url);
  if (!id) return undefined;
  const val = DRIVE_PDF_PAGE_COUNTS[id];
  return typeof val === 'number' && val > 0 ? val : undefined;
}

export interface PageCountDetectedDetail {
  url: string;
  driveId?: string;
  pageCount: number;
}

function readMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getCachedPageCount(url: string): number | undefined {
  if (!url) return undefined;
  const map = readMap();
  const id = extractDriveId(url);
  const val = (id ? map[`id:${id}`] : undefined) ?? map[url];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.round(val) : undefined;
}

export function resolvePageCount(url: string, explicitCount?: number): number | undefined {
  if (typeof explicitCount === 'number' && Number.isFinite(explicitCount) && explicitCount > 0) {
    return Math.round(explicitCount);
  }
  return getCachedPageCount(url) ?? getPrecomputedPageCount(url);
}

export function saveCachedPageCount(url: string, pageCount: number): void {
  if (!url || !Number.isFinite(pageCount) || pageCount <= 0 || typeof window === 'undefined') {
    return;
  }
  const rounded = Math.round(pageCount);
  const id = extractDriveId(url);
  try {
    const map = readMap();
    if (map[url] === rounded && (!id || map[`id:${id}`] === rounded)) return;
    map[url] = rounded;
    if (id) map[`id:${id}`] = rounded;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(
    new CustomEvent<PageCountDetectedDetail>(EVENT_NAME, {
      detail: { url, driveId: id, pageCount: rounded },
    })
  );
}

export function subscribePageCountDetected(
  handler: (detail: PageCountDetectedDetail) => void
): () => void {
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<PageCountDetectedDetail>;
    if (custom.detail?.url && custom.detail.pageCount > 0) {
      handler(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

export function formatPageBadge(count?: number): string | null {
  if (!count || !Number.isFinite(count) || count <= 0) return null;
  const n = Math.round(count);
  return `${n}p`;
}

export function formatPageLabel(count?: number): string | null {
  if (!count || !Number.isFinite(count) || count <= 0) return null;
  const n = Math.round(count);
  return `${n} page${n === 1 ? '' : 's'}`;
}
