import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Icon } from './Icons';
import { DownloadIconAnim, type DownloadAnimState } from './DownloadIconAnim';
import { isFilePinned, togglePinnedFile } from '../lib/pinnedFiles';
import { saveCachedPageCount } from '../lib/pdfPageCount';
import { openReportPdf } from '../lib/openReport';
import { useBackHandler } from '../lib/backNav';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerModalProps {
  title: string;
  embedUrl: string;
  externalUrl: string;
  onClose: () => void;
}

type ReadingTheme = 'light' | 'sepia' | 'night';
type ViewMode = 'single' | 'continuous' | 'dual';
type SidebarTab = 'toc' | 'bookmarks' | 'thumbnails' | 'notes' | 'search' | 'info';
type ToolMode =
  | 'hand'
  | 'select'
  | 'snapshot'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'draw'
  | 'text';
type FitMode = 'width' | 'page';
type MenuId = 'file' | 'edit' | 'view' | 'annotate' | 'tools' | 'help' | 'zoom' | 'settings' | null;

type PdfAnnotation =
  | {
      id: string;
      kind: 'highlight' | 'underline' | 'strikethrough';
      page: number;
      color: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      points?: { x: number; y: number }[];
      strokeWidth?: number;
    }
  | {
      id: string;
      kind: 'draw';
      page: number;
      color: string;
      points: { x: number; y: number }[];
    }
  | {
      id: string;
      kind: 'text';
      page: number;
      color: string;
      x: number;
      y: number;
      text: string;
    }
  | {
      id: string;
      kind: 'signature';
      page: number;
      x: number;
      y: number;
      w: number;
      h: number;
      dataUrl: string;
    };

interface StickyNote {
  id: string;
  page: number;
  text: string;
  createdAt: string;
}

interface OutlineNode {
  title: string;
  page: number;
  items: OutlineNode[];
}

interface SearchMatch {
  page: number;
  snippet: string;
  indexInPage: number;
}

// Exact 5 highlight & 5 draw swatches matching the Glassmorphic Annotation Toolbar
const HIGHLIGHT_SWATCHES = [
  { id: 'red', label: 'Red', hex: '#EF4444' },
  { id: 'yellow', label: 'Yellow', hex: '#FACC15' },
  { id: 'crimson', label: 'Dark Red', hex: '#991B1B' },
  { id: 'green', label: 'Green', hex: '#22C55E' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4' },
] as const;

const DRAW_SWATCHES = [
  { id: 'black', label: 'Black', hex: '#0F172A' },
  { id: 'blue', label: 'Blue', hex: '#2563EB' },
  { id: 'red', label: 'Red', hex: '#EF4444' },
  { id: 'green', label: 'Green', hex: '#16A34A' },
  { id: 'purple', label: 'Purple', hex: '#9333EA' },
] as const;

const HIGHLIGHT_THICKNESSES = [
  { id: 'thin', label: 'Thin', width: 0.013, dotPx: 6 },
  { id: 'medium', label: 'Medium', width: 0.022, dotPx: 9 },
  { id: 'thick', label: 'Thick', width: 0.034, dotPx: 12 },
  { id: 'xl', label: 'Extra Thick', width: 0.048, dotPx: 15 },
] as const;

/** Exact two-page rotate icon matching Mobile & Desktop PDF Reader spec */
function RotatePageSvg({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 block"
    >
      <path d="M6.2 16H4.5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1H11a1 1 0 0 1 1 1v3.2" />
      <path d="M11 11.5H8.5a1 1 0 0 0-1 1V19.5a1 1 0 0 0 1 1H19a1 1 0 0 0 1-1V15" />
      <path d="M11.5 9.2a6 6 0 0 1 5.8 4.3" opacity="0.65" />
      <path d="M17.3 10.2v3.3H14" opacity="0.65" />
    </svg>
  );
}

/** Build a smooth quadratic-Bezier SVG path from normalized points (Photoshop-like smooth brush). */
function buildSmoothSvgPath(points: readonly { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) * 0.5;
    const midY = (points[i].y + points[i + 1].y) * 0.5;
    d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/** 65% Photoshop-style brush stabilizer with gentle horizontal line assist for straight text highlighting. */
function stabilizeBrushPoint(
  prev: { x: number; y: number },
  raw: { x: number; y: number },
  isHighlight: boolean,
): { x: number; y: number } {
  const dx = raw.x - prev.x;
  const dy = raw.y - prev.y;
  const smoothX = prev.x * 0.65 + raw.x * 0.35;
  const yFactor = isHighlight && Math.abs(dx) > Math.abs(dy) * 1.5 ? 0.82 : 0.65;
  const smoothY = prev.y * yFactor + raw.y * (1 - yFactor);
  return { x: smoothX, y: smoothY };
}

const ZOOM_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.5];

const BTEC_DOC_LOGO_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 534.55 641.72"><path fill="#d1d1d1" d="M409.34 178.24c-28.64-.38-51.34-22.44-53.05-50.55l.05-127.41 178 177.98-125-.02Z"/><path fill="#fff" d="M409.02 213.77c-25.13 0-47.78-10.89-64.7-28.96-14.34-16.11-23.43-36.06-23.46-58.08L320.69 0 90.88.02C59.27.02 30.77 15.16 13.89 41.77 5.52 54.96.01 69.96.01 86.16v468.22c0 46.5 41.15 87.11 88.4 87.14l355.48.2c48.68.03 90.48-38.88 90.51-88.58l.15-339.29-125.53-.08ZM123.4 249.61l126.82-.05c9.47 0 16.29 7.93 16.95 16.53.6 7.9-5.35 18.84-15.52 18.85l-127.85.2c-9.8.01-16.69-9.06-16.86-17.59-.18-8.79 6.58-17.94 16.46-17.94ZM338.41 481.89c-.55 9.69-7.89 17.18-18.57 17.18l-196.05-.11c-9.81 0-16.69-9.03-16.8-17.63-.11-8.67 6.54-17.9 16.44-17.9h198.58c10.75-.01 17.5 9.79 16.4 18.46ZM410.96 392.1H123.82c-9.78 0-16.71-9.26-16.85-17.67-.15-8.7 6.59-17.94 16.49-17.95l284.09-.16c11-.01 19.02 6.23 19.92 16.7.72 8.43-6.17 19.08-16.51 19.08Z"/></svg>',
  );

function storageKey(prefix: string, id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return `btec_pdf_${prefix}_${Math.abs(hash)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function migrateAnnotations(raw: unknown): PdfAnnotation[] {
  if (!Array.isArray(raw)) return [];
  const out: PdfAnnotation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.kind === 'string') {
      out.push(item as PdfAnnotation);
    } else if (
      (obj.tool === 'highlight' || obj.tool === 'underline' || obj.tool === 'strikethrough') &&
      typeof obj.page === 'number'
    ) {
      out.push({
        id: String(obj.id || `${Date.now()}-${Math.random()}`),
        kind: obj.tool,
        page: obj.page,
        color: String(obj.color || '#FFFF00'),
        x1: Number(obj.x1 || 0),
        y1: Number(obj.y1 || 0),
        x2: Number(obj.x2 || 0),
        y2: Number(obj.y2 || 0),
      });
    }
  }
  return out;
}

function themeFilter(theme: ReadingTheme): string {
  switch (theme) {
    case 'night':
      return 'invert(0.92) hue-rotate(180deg) contrast(0.93) brightness(0.92)';
    case 'sepia':
      return 'sepia(0.36) contrast(0.97) brightness(0.98)';
    default:
      return 'none';
  }
}

function workspaceBg(theme: ReadingTheme): string {
  switch (theme) {
    case 'night':
      return '#13121B';
    case 'sepia':
      return '#F1E8DA';
    default:
      return '#F4F5F7';
  }
}

export function PdfViewerModal({ title, embedUrl, externalUrl, onClose }: PdfViewerModalProps) {
  const docId = externalUrl || embedUrl;
  const pageKey = useMemo(() => storageKey('page', docId), [docId]);
  const bookmarkKey = useMemo(() => storageKey('bookmarks', docId), [docId]);
  const noteKey = useMemo(() => storageKey('notes', docId), [docId]);
  const annotKey = useMemo(() => storageKey('annots', docId), [docId]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLElement | null>(null);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const panStartRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    midX: number;
    midY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageAspect, setPageAspect] = useState(1.414);
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [saveAnimState, setSaveAnimState] = useState<DownloadAnimState>('idle');
  const downloadedBytesRef = useRef<Uint8Array | null>(null);
  const saveAnimTimersRef = useRef<number[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [useIframeFallback, setUseIframeFallback] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [toast, setToast] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1.0);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [rotation, setRotation] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>(() =>
    document.documentElement.classList.contains('dark') ? 'night' : 'light',
  );
  const [immersive, setImmersive] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [activeMenu, setActiveMenu] = useState<MenuId>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('thumbnails');
  const [outline, setOutline] = useState<OutlineNode[]>([]);

  // Active tool & swatch
  const [tool, setTool] = useState<ToolMode>('hand');
  const [activeColor, setActiveColor] = useState<string>('#FACC15');
  const [highlightThickness, setHighlightThickness] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('btec_pdf_hl_width'));
      return Number.isFinite(saved) && saved >= 0.01 && saved <= 0.06 ? saved : 0.022;
    } catch {
      return 0.022;
    }
  });
  const [drawColor, setDrawColor] = useState<string>('#0F172A');
  const [openColorDrawer, setOpenColorDrawer] = useState<'highlight' | 'draw' | null>(null);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const pageTextCache = useRef<Map<number, string>>(new Map());
  const searchSeqRef = useRef(0);
  const lastSearchedQueryRef = useRef('');
  const prevViewModeRef = useRef<ViewMode>('continuous');

  // Persistent bookmarks, pin, notes, annotations with atomic Undo/Redo (StrictMode-safe)
  const [bookmarks, setBookmarks] = useState<number[]>(() => readJson(bookmarkKey, []));
  const [pinned, setPinned] = useState<boolean>(() => isFilePinned(docId));
  const [notes, setNotes] = useState<StickyNote[]>(() => readJson(noteKey, []));
  const [annotHistory, setAnnotHistory] = useState<{
    items: PdfAnnotation[];
    past: PdfAnnotation[][];
    future: PdfAnnotation[][];
  }>(() => ({
    items: migrateAnnotations(readJson<unknown>(annotKey, [])),
    past: [],
    future: [],
  }));
  const annotations = annotHistory.items;
  const undoStack = annotHistory.past;
  const redoStack = annotHistory.future;

  // Modals
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [signModalOpen, setSignModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [textDraft, setTextDraft] = useState<{ page: number; x: number; y: number; value: string } | null>(null);

  // Scrubber & pan state
  const [scrubbing, setScrubbing] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  // Windows-native right-click context menu (zero lag — no selectionchange re-renders!)
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; text: string; page: number } | null>(null);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const isRightPanRef = useRef(false);
  const rightDragMovedRef = useRef(false);
  const suppressCtxMenuRef = useRef(false);

  // Viewport tracking for crisp responsive Fit-Width / Fit-Page
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 680 });

  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({ width: el.clientWidth, height: el.clientHeight });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sidebarOpen, immersive, loading, useIframeFallback, loadError]);

  // Individual Back handlers so pressing Back pops only the topmost internal overlay
  useBackHandler(sidebarOpen, () => setSidebarOpen(false));
  useBackHandler(searchOpen, () => setSearchOpen(false));
  useBackHandler(shortcutsOpen, () => setShortcutsOpen(false));
  useBackHandler(noteModalOpen, () => setNoteModalOpen(false));
  useBackHandler(signModalOpen, () => setSignModalOpen(false));
  useBackHandler(textDraft !== null, () => setTextDraft(null));
  useBackHandler(activeMenu !== null, () => setActiveMenu(null));
  useBackHandler(ctxMenu !== null, () => setCtxMenu(null));

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Focus reader on mount (so Space/Enter scroll PDF instead of clicking background cards) & clean up static resources on unmount
  useEffect(() => {
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    containerRef.current?.focus({ preventScroll: true });
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => undefined);
      }
      try {
        pdfjsLib.TextLayer.cleanup();
      } catch {
        // ignore static cleanup failure
      }
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  // Reset per-document state cleanly when switching PDF props while mounted
  useEffect(() => {
    searchSeqRef.current++;
    lastSearchedQueryRef.current = '';
    setBookmarks(readJson(bookmarkKey, []));
    setPinned(isFilePinned(docId));
    setNotes(readJson(noteKey, []));
    setAnnotHistory({
      items: migrateAnnotations(readJson<unknown>(annotKey, [])),
      past: [],
      future: [],
    });
    setOutline([]);
    setSearchMatches([]);
  }, [docId, bookmarkKey, noteKey, annotKey]);

  const commitAnnotation = useCallback((ann: PdfAnnotation) => {
    setAnnotHistory((h) => ({
      items: [...h.items, ann],
      past: [...h.past.slice(-29), h.items],
      future: [],
    }));
  }, []);

  const deleteAnnotation = useCallback(
    (id: string) => {
      setAnnotHistory((h) => {
        const next = h.items.filter((a) => a.id !== id);
        if (next.length === h.items.length) return h;
        return { items: next, past: [...h.past.slice(-29), h.items], future: [] };
      });
      showToast('Removed marking');
    },
    [showToast],
  );

  const handleUndo = useCallback(() => {
    setAnnotHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        items: previous,
        past: h.past.slice(0, -1),
        future: [...h.future.slice(-29), h.items],
      };
    });
    showToast('Undone');
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setAnnotHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[h.future.length - 1];
      return {
        items: next,
        past: [...h.past.slice(-29), h.items],
        future: h.future.slice(0, -1),
      };
    });
    showToast('Redone');
  }, [showToast]);

  const clearPageAnnotations = useCallback(() => {
    setAnnotHistory((h) => {
      const next = h.items.filter((a) => a.page !== currentPage);
      if (next.length === h.items.length) return h;
      return { items: next, past: [...h.past.slice(-29), h.items], future: [] };
    });
    showToast(`Cleared annotations on page ${currentPage}`);
  }, [currentPage, showToast]);

  // Load PDF document via Electron IPC (CORS-free) -> proxy -> direct
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setLoadProgress(0);
    setLoadedBytes(0);
    setTotalBytes(0);
    downloadedBytesRef.current = null;
    setUseIframeFallback(false);
    setPdfDoc(null);
    setNumPages(0);
    pageTextCache.current.clear();

    const driveMatch =
      embedUrl.match(/\/proxy-drive-pdf\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/) ||
      (externalUrl || '').match(/(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      (externalUrl || '').match(
        /(?:drive\.google\.com\/(?:open|uc)|drive\.usercontent\.google\.com\/download)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/,
      ) ||
      embedUrl.match(/(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    const driveId = driveMatch ? driveMatch[1] : null;
    const hasDesktopPdfIpc =
      typeof window !== 'undefined' && typeof window.btecDesktop?.fetchPdfBytes === 'function';

    if (/^https:\/\/(drive|docs)\.google\.com\//i.test(embedUrl) && !hasDesktopPdfIpc) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setLoadError('You appear to be offline. Connect to the internet and tap Retry.');
      } else {
        setUseIframeFallback(true);
      }
      setLoading(false);
      return;
    }

    let activeTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    let loadedDoc: PDFDocumentProxy | null = null;
    let resumeTimer: number | null = null;
    const abortCtrl = new AbortController();

    const loadPdf = async (): Promise<PDFDocumentProxy> => {
      const isLocalBundledPdf = embedUrl.startsWith('/download/');
      if (
        !isLocalBundledPdf &&
        hasDesktopPdfIpc &&
        (driveId || /^https?:\/\//i.test(embedUrl) || /^https?:\/\//i.test(externalUrl))
      ) {
        if (!cancelled) setLoadProgress(15);
        const ipcTarget = driveId ? `https://drive.google.com/file/d/${driveId}/view` : embedUrl;
        const ipcCreep = window.setInterval(() => {
          if (!cancelled) {
            setLoadProgress((p) => (p < 85 ? Math.min(85, p + Math.max(2, Math.round((88 - p) * 0.14))) : p));
          }
        }, 280);
        try {
          const ipcRes = await window.btecDesktop!.fetchPdfBytes!({ url: ipcTarget });
          window.clearInterval(ipcCreep);
          if (cancelled) throw new Error('Cancelled');
          if (ipcRes?.ok && ipcRes.bytes && ipcRes.bytes.byteLength > 0) {
            const data =
              ipcRes.bytes instanceof Uint8Array ? ipcRes.bytes : new Uint8Array(ipcRes.bytes);
            downloadedBytesRef.current = data.slice();
            setLoadedBytes(data.byteLength);
            setTotalBytes(data.byteLength);
            setLoadProgress(100);
            activeTask = pdfjsLib.getDocument({ data });
            return activeTask.promise;
          }
          console.warn('Desktop IPC fetchPdfBytes failed, trying proxy fetch:', ipcRes?.error);
        } catch (ipcErr) {
          window.clearInterval(ipcCreep);
          if (cancelled) throw ipcErr;
          console.warn('Desktop IPC fetchPdfBytes threw, trying proxy fetch:', ipcErr);
        }
      }

      const proxyFetchUrl = embedUrl.includes('/proxy-drive-pdf')
        ? embedUrl
        : driveId && hasDesktopPdfIpc
          ? `${window.location.origin}/proxy-drive-pdf?id=${encodeURIComponent(driveId)}`
          : null;
      if (proxyFetchUrl) {
        const res = await fetch(proxyFetchUrl, { signal: abortCtrl.signal });
        if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
        const total = Number(res.headers.get('content-length') || 0);
        if (!cancelled && total > 0) setTotalBytes(total);
        const reader = res.body?.getReader();
        let bytes: Uint8Array;
        if (reader) {
          const chunks: Uint8Array[] = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              if (!cancelled) {
                setLoadedBytes(received);
                if (total > 0) {
                  setLoadProgress(Math.min(99, Math.round((received / total) * 100)));
                }
              }
            }
          }
          bytes = new Uint8Array(received);
          let offset = 0;
          for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.byteLength;
          }
        } else {
          bytes = new Uint8Array(await res.arrayBuffer());
          if (!cancelled) setLoadedBytes(bytes.byteLength);
        }
        downloadedBytesRef.current = bytes.slice();
        if (!cancelled) setLoadProgress(100);
        activeTask = pdfjsLib.getDocument({ data: bytes });
      } else {
        activeTask = pdfjsLib.getDocument({
          url: embedUrl,
          withCredentials: false,
          disableRange: true,
          disableStream: true,
        });
        activeTask.onProgress = (progress: { loaded: number; total?: number }) => {
          if (cancelled) return;
          setLoadedBytes(progress.loaded);
          if (progress.total && progress.total > 0) {
            setTotalBytes(progress.total);
            setLoadProgress(Math.min(100, Math.round((progress.loaded / progress.total) * 100)));
          }
        };
      }
      return activeTask.promise;
    };

    loadPdf()
      .then(async (doc) => {
        if (cancelled) {
          void doc.destroy().catch(() => undefined);
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        saveCachedPageCount(docId, doc.numPages);

        // Compute page 1 aspect ratio for smooth placeholder sizing
        try {
          const p1 = await doc.getPage(1);
          const vp1 = p1.getViewport({ scale: 1 });
          if (vp1.width > 0 && !cancelled) {
            setPageAspect(vp1.height / vp1.width);
          }
        } catch {
          // keep default A4 aspect
        }

        const saved = readJson<number>(pageKey, 1);
        const startPage = Math.max(1, Math.min(doc.numPages, saved || 1));
        setCurrentPage(startPage);
        setPageInput(String(startPage));
        if (startPage > 1) {
          showToast(`Resumed from page ${startPage}`);
        }

        try {
          const rawOutline = await doc.getOutline();
          if (rawOutline && rawOutline.length > 0 && !cancelled) {
            const resolveOutline = async (items: typeof rawOutline): Promise<OutlineNode[]> => {
              const out: OutlineNode[] = [];
              for (const item of items) {
                let pageNum = 1;
                try {
                  if (typeof item.dest === 'string') {
                    const dest = await doc.getDestination(item.dest);
                    if (dest && dest[0]) pageNum = (await doc.getPageIndex(dest[0])) + 1;
                  } else if (Array.isArray(item.dest) && item.dest[0]) {
                    pageNum = (await doc.getPageIndex(item.dest[0])) + 1;
                  }
                } catch {
                  pageNum = 1;
                }
                const children = item.items?.length ? await resolveOutline(item.items) : [];
                out.push({ title: item.title || 'Untitled section', page: pageNum, items: children });
              }
              return out;
            };
            const parsed = await resolveOutline(rawOutline);
            if (!cancelled) setOutline(parsed);
          }
        } catch {
          // optional outline
        }

        if (cancelled) return;
        setLoading(false);
        if (startPage > 1) {
          resumeTimer = window.setTimeout(() => {
            if (!cancelled) {
              pageRefs.current.get(startPage)?.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }, 120);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Built-in pdfjs reader failed:', err);
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!isOffline && (driveId || /^https:\/\/(drive|docs)\.google\.com\//i.test(embedUrl))) {
          setUseIframeFallback(true);
        } else {
          setLoadError(
            isOffline
              ? 'You appear to be offline. Connect to the internet and tap Retry.'
              : 'Unable to load this PDF right now. Please tap Retry or open it in Google Drive.',
          );
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      abortCtrl.abort();
      activeTask?.destroy().catch(() => undefined);
      loadedDoc?.destroy().catch(() => undefined);
    };
  }, [embedUrl, externalUrl, docId, pageKey, showToast]);

  // Persistence (warn on localStorage quota overflow)
  useEffect(() => {
    if (!loading && numPages > 0) writeJson(pageKey, currentPage);
  }, [currentPage, numPages, loading, pageKey]);
  useEffect(() => {
    writeJson(bookmarkKey, bookmarks);
  }, [bookmarks, bookmarkKey]);
  useEffect(() => {
    writeJson(noteKey, notes);
  }, [notes, noteKey]);
  useEffect(() => {
    const ok = writeJson(annotKey, annotations);
    if (!ok && annotations.length > 0) {
      showToast('Storage full — remove old signatures/markings to keep saving');
    }
  }, [annotations, annotKey, showToast]);
  useEffect(() => setPageInput(String(currentPage)), [currentPage]);

  // Keep immersive state synced when user exits fullscreen via browser/OS Esc
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && immersive) {
        setImmersive(false);
        setChromeVisible(true);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [immersive]);

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(numPages || 1, Math.round(page)));
      setCurrentPage(clamped);
      if (viewMode === 'continuous') {
        window.requestAnimationFrame(() => {
          pageRefs.current.get(clamped)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    },
    [numPages, viewMode],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const isEditableEl = (el: EventTarget | Element | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Never intercept shortcuts behind an active higher-z modal like Report PDF
      if (document.querySelector('[aria-label="Report PDF Issue"]')) return;

      const inInput = isEditableEl(e.target) || isEditableEl(document.activeElement);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (!useIframeFallback && !loadError) {
          e.preventDefault();
          setSearchOpen(true);
          setChromeVisible(true);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        if (ctxMenu !== null) setCtxMenu(null);
        else if (activeMenu !== null) setActiveMenu(null);
        else if (textDraft !== null) setTextDraft(null);
        else if (signModalOpen) setSignModalOpen(false);
        else if (noteModalOpen) setNoteModalOpen(false);
        else if (shortcutsOpen) setShortcutsOpen(false);
        else if (searchOpen) setSearchOpen(false);
        else if (sidebarOpen) setSidebarOpen(false);
        else if (immersive) {
          setImmersive(false);
          setChromeVisible(true);
          document.exitFullscreen?.().catch(() => undefined);
        } else {
          onClose();
        }
      } else if (!inInput && viewMode !== 'continuous' && numPages > 0) {
        const step = viewMode === 'dual' ? 2 : 1;
        if (e.key === 'ArrowRight') goToPage(currentPage + step);
        if (e.key === 'ArrowLeft') goToPage(currentPage - step);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeMenu,
    ctxMenu,
    currentPage,
    goToPage,
    handleRedo,
    handleUndo,
    immersive,
    loadError,
    noteModalOpen,
    numPages,
    onClose,
    searchOpen,
    shortcutsOpen,
    sidebarOpen,
    signModalOpen,
    textDraft,
    useIframeFallback,
    viewMode,
  ]);

  // Smooth Ctrl + Mouse Wheel cursor-centered zoom (50%–350%)
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el || useIframeFallback || loading || loadError) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      const delta = -Math.sign(e.deltaY) * Math.min(0.2, Math.max(0.01, Math.abs(e.deltaY) * 0.0025));
      if (delta === 0) return;
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left + el.scrollLeft;
      const cursorY = e.clientY - rect.top + el.scrollTop;
      setZoom((prevZoom) => {
        const nextZoom = Math.max(0.5, Math.min(3.5, Number((prevZoom + delta).toFixed(2))));
        if (nextZoom === prevZoom) return prevZoom;
        const scale = nextZoom / prevZoom;
        window.requestAnimationFrame(() => {
          el.scrollLeft = cursorX * scale - (e.clientX - rect.left);
          el.scrollTop = cursorY * scale - (e.clientY - rect.top);
        });
        return nextZoom;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [useIframeFallback, loading, loadError]);

  // Preserve current page scroll offset when returning from Single/Dual view back to Continuous
  useEffect(() => {
    const wasNonContinuous = prevViewModeRef.current !== 'continuous';
    prevViewModeRef.current = viewMode;
    if (wasNonContinuous && viewMode === 'continuous' && !loading && numPages > 0) {
      const targetPage = currentPageRef.current;
      window.requestAnimationFrame(() => {
        pageRefs.current.get(targetPage)?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
  }, [viewMode, loading, numPages]);

  // Track active page while scrolling continuously (stable observer — no re-subscribe on every page!)
  useEffect(() => {
    if (viewMode !== 'continuous' || numPages === 0 || loading || scrubbing) return;
    const root = scrollAreaRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage = currentPageRef.current;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const p = Number((entry.target as HTMLElement).dataset.page);
            if (!Number.isNaN(p)) {
              bestRatio = entry.intersectionRatio;
              bestPage = p;
            }
          }
        }
        if (bestRatio > 0 && bestPage !== currentPageRef.current) {
          setCurrentPage(bestPage);
        }
      },
      { root, threshold: [0.15, 0.4, 0.65] },
    );
    pageRefs.current.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [viewMode, numPages, loading, scrubbing]);

  // Search across PDF text (cancellable on query change / document switch)
  const runSearch = useCallback(
    async (query: string) => {
      const seq = ++searchSeqRef.current;
      const q = query.trim().toLowerCase();
      if (!pdfDoc || !q) {
        lastSearchedQueryRef.current = '';
        setSearching(false);
        setSearchMatches([]);
        setActiveMatchIdx(0);
        return;
      }
      setSearching(true);
      const matches: SearchMatch[] = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        if (searchSeqRef.current !== seq) return;
        let text = pageTextCache.current.get(p);
        if (text === undefined) {
          try {
            const page = await pdfDoc.getPage(p);
            if (searchSeqRef.current !== seq) return;
            const content = await page.getTextContent();
            if (searchSeqRef.current !== seq) return;
            text = content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .replace(/\s+/g, ' ');
            pageTextCache.current.set(p, text);
          } catch {
            text = '';
          }
        }
        const lower = text.toLowerCase();
        let start = 0;
        let idx = lower.indexOf(q, start);
        while (idx !== -1 && matches.length < 200) {
          const s = Math.max(0, idx - 26);
          const e = Math.min(text.length, idx + q.length + 26);
          matches.push({ page: p, snippet: text.slice(s, e), indexInPage: idx });
          start = idx + q.length;
          idx = lower.indexOf(q, start);
        }
      }
      if (searchSeqRef.current !== seq) return;
      lastSearchedQueryRef.current = q;
      setSearchMatches(matches);
      setActiveMatchIdx(0);
      setSearching(false);
      if (matches.length > 0) goToPage(matches[0].page);
      else showToast('No matches found');
    },
    [pdfDoc, goToPage, showToast],
  );

  const cycleMatch = (dir: 1 | -1) => {
    if (searchMatches.length === 0) return;
    const next = (activeMatchIdx + dir + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(next);
    goToPage(searchMatches[next].page);
  };

  // Hand tool left-drag AND universal right-button drag-to-pan (works even while zoomed in Select mode)
  const handleCanvasMouseDown = (e: ReactMouseEvent<HTMLElement>) => {
    if (!scrollAreaRef.current) return;
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest('button, input, textarea, a')) return;

    const isRightButton = e.button === 2;
    const isLeftHandPan = e.button === 0 && tool === 'hand';
    if (!isRightButton && !isLeftHandPan) return;

    // Crucial: prevent browser native drag/text-select so left-drag moves smoothly in all 4 directions
    e.preventDefault();
    setCtxMenu(null);

    if (isRightButton) {
      isRightPanRef.current = true;
      rightDragMovedRef.current = false;
    } else {
      isRightPanRef.current = false;
    }

    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      left: scrollAreaRef.current.scrollLeft,
      top: scrollAreaRef.current.scrollTop,
    };
    setIsPanning(true);
  };

  // Left double-click toggles Select text tool <-> Hand tool
  const handleCanvasDoubleClick = (e: ReactMouseEvent<HTMLElement>) => {
    if (loading || loadError) return;
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest('button, input, textarea, a, aside, [data-annot-box]')) return;
    if (tool === 'select' && targetEl.closest('.textLayer span, .pdf-text-layer span')) return;
    if (tool === 'select' && (window.getSelection()?.toString().trim().length ?? 0) > 0) return;
    if (tool !== 'select' && tool !== 'hand') return;
    window.getSelection()?.removeAllRanges();
    setTool((prev) => {
      const next = prev === 'select' ? 'hand' : 'select';
      showToast(next === 'hand' ? 'Hand tool active' : 'Select tool active');
      return next;
    });
  };

  useEffect(() => {
    if (!isPanning) return;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    const endPan = (fromMouseUp: boolean) => {
      if (fromMouseUp && isRightPanRef.current && rightDragMovedRef.current) {
        suppressCtxMenuRef.current = true;
        window.setTimeout(() => {
          suppressCtxMenuRef.current = false;
        }, 0);
      }
      panStartRef.current = null;
      isRightPanRef.current = false;
      setIsPanning(false);
    };
    const onUp = () => endPan(true);
    const onBlur = () => endPan(false);
    const onMove = (e: MouseEvent) => {
      if (!panStartRef.current || !scrollAreaRef.current) return;
      if (e.buttons === 0) {
        endPan(false);
        return;
      }
      e.preventDefault();
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      if (isRightPanRef.current && !rightDragMovedRef.current && Math.hypot(dx, dy) > 5) {
        rightDragMovedRef.current = true;
      }
      scrollAreaRef.current.scrollLeft = panStartRef.current.left - dx;
      scrollAreaRef.current.scrollTop = panStartRef.current.top - dy;
    };
    window.addEventListener('mousemove', onMove, { passive: false });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isPanning]);

  // Two-finger touch pinch-to-zoom (non-passive so browser viewport zoom never fights in-app PDF zoom)
  useEffect(() => {
    const scroller = scrollAreaRef.current;
    if (!scroller || useIframeFallback || loading || loadError) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const rect = scroller.getBoundingClientRect();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartRef.current = {
          dist: Math.hypot(dx, dy),
          zoom: zoomRef.current,
          midX: (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left,
          midY: (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top,
          scrollLeft: scroller.scrollLeft,
          scrollTop: scroller.scrollTop,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartRef.current) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const start = pinchStartRef.current;
        const nextZoom = Math.min(
          3.5,
          Math.max(0.5, Number((start.zoom * (Math.hypot(dx, dy) / Math.max(1, start.dist))).toFixed(2))),
        );
        const ratio = nextZoom / Math.max(0.1, start.zoom);
        setZoom(nextZoom);
        window.requestAnimationFrame(() => {
          scroller.scrollLeft = (start.scrollLeft + start.midX) * ratio - start.midX;
          scroller.scrollTop = (start.scrollTop + start.midY) * ratio - start.midY;
        });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartRef.current = null;
      }
    };

    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', onTouchEnd);
    scroller.addEventListener('touchcancel', onTouchEnd);
    return () => {
      pinchStartRef.current = null;
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [useIframeFallback, loading, loadError]);

  // Vertical page scrubber drag (mouse, touch & pen via Pointer Events)
  const jumpByScrubberY = useCallback(
    (clientY: number) => {
      const track = scrubberTrackRef.current;
      if (!track || numPages <= 1) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const target = Math.round(1 + ratio * (numPages - 1));
      setCurrentPage(target);
      if (viewMode === 'continuous') {
        pageRefs.current.get(target)?.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    },
    [numPages, viewMode],
  );

  useEffect(() => {
    if (!scrubbing) return;
    const onMove = (e: PointerEvent) => jumpByScrubberY(e.clientY);
    const onUp = () => setScrubbing(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [scrubbing, jumpByScrubberY]);

  // Actions
  const toggleBookmark = () => {
    setBookmarks((prev) => {
      const exists = prev.includes(currentPage);
      showToast(exists ? `Removed bookmark on page ${currentPage}` : `Bookmarked page ${currentPage}`);
      return exists ? prev.filter((p) => p !== currentPage) : [...prev, currentPage].sort((a, b) => a - b);
    });
  };

  const toggleImmersive = () => {
    const next = !immersive;
    setImmersive(next);
    setChromeVisible(!next);
    if (next) containerRef.current?.requestFullscreen?.().catch(() => undefined);
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
  };

  const toggleSidebarTab = (tab: SidebarTab) => {
    if (sidebarOpen && sidebarTab === tab) {
      setSidebarOpen(false);
    } else {
      setSidebarTab(tab);
      setSidebarOpen(true);
    }
  };

  useEffect(() => {
    return () => {
      saveAnimTimersRef.current.forEach((id) => window.clearTimeout(id));
      saveAnimTimersRef.current = [];
    };
  }, []);

  const triggerSaveFeedback = () => {
    saveAnimTimersRef.current.forEach((id) => window.clearTimeout(id));
    setSaveAnimState('downloading');
    const t1 = window.setTimeout(() => setSaveAnimState('done'), 700);
    const t2 = window.setTimeout(() => setSaveAnimState('idle'), 2800);
    saveAnimTimersRef.current = [t1, t2];
  };

  const handleDownload = async () => {
    setActiveMenu(null);
    const fileName = `${title.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'document'}.pdf`;
    const isLocalBundledPdf = embedUrl.startsWith('/download/');
    if (typeof window !== 'undefined' && window.btecDesktop?.downloadFile) {
      setSaveAnimState('downloading');
      showToast('Choose where to save PDF...');
      const res = await window.btecDesktop.downloadFile({
        url: isLocalBundledPdf ? embedUrl : docId,
        fileName,
      });
      if (res.ok) {
        triggerSaveFeedback();
        showToast(`Saved ${res.fileName || fileName}`);
      } else {
        setSaveAnimState('idle');
        if (!res.canceled) showToast(res.error || 'Download failed.');
      }
      return;
    }

    // If PDF bytes are already downloaded in memory, save directly to device without re-downloading!
    const cachedBytes = downloadedBytesRef.current;
    if (cachedBytes && cachedBytes.byteLength > 0) {
      try {
        const blob = new Blob([cachedBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
        triggerSaveFeedback();
        showToast(`Saved ${fileName} to device`);
        return;
      } catch {
        // fall through to URL download
      }
    }

    const driveMatch =
      !isLocalBundledPdf &&
      (docId.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) || docId.match(/[?&]id=([a-zA-Z0-9_-]{10,})/));
    const downloadHref = driveMatch
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveMatch[1])}&export=download&confirm=t`
      : embedUrl;
    const a = document.createElement('a');
    a.href = downloadHref;
    a.download = fileName;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    triggerSaveFeedback();
    showToast('Saving PDF to device...');
  };

  const handlePrint = () => {
    setActiveMenu(null);
    const w = window.open(embedUrl, '_blank');
    if (w) {
      try {
        w.addEventListener(
          'load',
          () => {
            try {
              w.print();
            } catch {
              window.print();
            }
          },
          { once: true }
        );
      } catch {
        // Cross-origin Drive tab blocks event listener; user can print directly from opened tab.
      }
      showToast('Opening print preview...');
    } else {
      window.print();
    }
  };

  const handleShare = async () => {
    setActiveMenu(null);
    const shareUrl = externalUrl || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title} — BTEC NOTEBOOK`, url: shareUrl });
        return;
      } catch {
        // cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copied to clipboard');
    } catch {
      showToast('Could not copy link');
    }
  };

  const handleOpenExternal = () => {
    setActiveMenu(null);
    if (window.btecDesktop?.openExternalUrl) {
      void window.btecDesktop.openExternalUrl(externalUrl);
    } else {
      window.open(externalUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const addNote = () => {
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    setNotes((prev) => [
      {
        id: `${Date.now()}`,
        page: currentPage,
        text: trimmed,
        createdAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      },
      ...prev,
    ]);
    setNoteDraft('');
    setNoteModalOpen(false);
    showToast(`Comment saved to page ${currentPage}`);
  };

  const saveTextAnnotation = () => {
    if (!textDraft) return;
    const trimmed = textDraft.value.trim();
    if (trimmed) {
      commitAnnotation({
        id: `${Date.now()}-${Math.random()}`,
        kind: 'text',
        page: textDraft.page,
        color: activeColor === '#FFFF00' ? '#2563EB' : activeColor,
        x: textDraft.x,
        y: textDraft.y,
        text: trimmed,
      });
      showToast('Text added to page');
    }
    setTextDraft(null);
  };

  const isNight = readingTheme === 'night';
  const isSepia = readingTheme === 'sepia';
  const isBookmarked = bookmarks.includes(currentPage);
  const showToolbars = !immersive || chromeVisible;

  const shortTitle = title.length > 26 ? `${title.slice(0, 26)}...` : title;
  const scrubberPct = numPages > 1 ? Math.round(((currentPage - 1) / (numPages - 1)) * 88) : 0;

  // Dual page spread helper: [1], [2, 3], [4, 5], ...
  const dualPages = useMemo(() => {
    if (numPages <= 0) return [];
    if (currentPage === 1) return [1];
    const left = currentPage % 2 === 0 ? currentPage : currentPage - 1;
    return left + 1 <= numPages ? [left, left + 1] : [left];
  }, [currentPage, numPages]);

  const shellTone = isNight
    ? 'bg-[#13121B] text-[#E4E1EE]'
    : isSepia
      ? 'bg-[#F1E8DA] text-[#3B2F2F]'
      : 'bg-[#F4F5F7] text-[#1B1B24]';
  const chromeTone = isNight
    ? 'bg-[#1B1B24] border-[#35343E] text-[#E4E1EE]'
    : isSepia
      ? 'bg-[#FAF4E8] border-[#DFD2BE] text-[#3B2F2F]'
      : 'bg-[#F8F9FA] border-[#E5E7EB] text-[#1B1B24]';
  const barTone = isNight
    ? 'bg-[#1F1F28] border-[#35343E] text-[#E4E1EE]'
    : isSepia
      ? 'bg-[#FDF8EF] border-[#DFD2BE] text-[#3B2F2F]'
      : 'bg-white border-[#E5E7EB] text-[#1B1B24]';
  const mutedText = isNight ? 'text-[#C7C4D8]' : isSepia ? 'text-[#6B5A48]' : 'text-[#4B5563]';
  const subtleHover = isNight
    ? 'hover:bg-[#2A2933] hover:text-white'
    : isSepia
      ? 'hover:bg-[#EFE4D2]'
      : 'hover:bg-[#F1F3F5] hover:text-[#1B1B24]';
  const activeTint = isNight
    ? 'bg-[#2563EB]/30 text-[#E0E7FF]'
    : 'bg-[#EFF6FF] text-[#2563EB]';
  const dividerBg = isNight ? 'bg-[#35343E]' : isSepia ? 'bg-[#DFD2BE]' : 'bg-[#E5E7EB]';
  const menuPanelTone = isNight
    ? 'bg-[#1F1F28] border-[#464555] text-[#E4E1EE]'
    : 'bg-white border-[#E5E7EB] text-[#1B1B24]';

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-50 w-screen h-screen flex flex-col p-0 m-0 select-none overflow-hidden font-body antialiased ${shellTone}`}
    >
      {/* Click-outside backdrop for dropdown menus */}
      {activeMenu && (
        <div className="fixed inset-0 z-30" onClick={() => setActiveMenu(null)} />
      )}

      {/* 1. Top Window Header Bar */}
      {showToolbars && (
        <header
          className={`flex items-center justify-between gap-2 px-3 py-1.5 border-b shrink-0 relative z-40 ${chromeTone}`}
        >
          {/* Left: Back + Brand Icon + Name + Desktop Menu Bar */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              title="Back to BTEC NOTEBOOK (Esc)"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors duration-100 ${mutedText} ${subtleHover}`}
            >
              <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
            </button>

            <div className={`h-4 w-px ${dividerBg}`} aria-hidden="true" />

            <div className="flex items-center gap-2 shrink-0">
              <div className="w-7 h-7 rounded-md bg-[#2563EB] text-white flex items-center justify-center shadow-sm p-1">
                <img src={BTEC_DOC_LOGO_DATA_URI} alt="" className="w-4 h-4 object-contain" />
              </div>
              <span className="font-headline font-semibold text-[13px] tracking-tight hidden sm:inline">
                BTEC PDF Reader
              </span>
            </div>

            <nav aria-label="Reader menu" className="hidden lg:flex items-center gap-0.5 ml-1 relative">
              {(['file', 'edit', 'view', 'annotate', 'tools', 'help'] as const).map((id) => (
                <div key={id} className="relative">
                  <button
                    type="button"
                    onClick={() => setActiveMenu((m) => (m === id ? null : id))}
                    className={`px-2 py-1 rounded-md text-[12px] font-medium capitalize transition-colors duration-100 ${
                      activeMenu === id ? activeTint : `${mutedText} ${subtleHover}`
                    }`}
                  >
                    {id}
                  </button>
                  {activeMenu === id && (
                    <div
                      className={`absolute left-0 top-9 z-50 w-52 rounded-lg border shadow-xl py-1 text-[12.5px] ${menuPanelTone}`}
                    >
                      {id === 'file' && (
                        <>
                          <MenuBtn icon="download" label="Download Offline" onClick={handleDownload} hover={subtleHover} />
                          <MenuBtn icon="print" label="Print PDF" onClick={handlePrint} hover={subtleHover} />
                          <MenuBtn icon="share" label="Share Link" onClick={handleShare} hover={subtleHover} />
                          <MenuBtn icon="open_in_new" label="Open in Google Drive" onClick={handleOpenExternal} hover={subtleHover} />
                          <div className={`my-1 h-px ${dividerBg}`} />
                          <MenuBtn icon="close" label="Close Document" onClick={() => { setActiveMenu(null); onClose(); }} hover={subtleHover} />
                        </>
                      )}
                      {id === 'edit' && (
                        <>
                          <MenuBtn icon="undo" label="Undo (Ctrl+Z)" disabled={undoStack.length === 0} onClick={() => { setActiveMenu(null); handleUndo(); }} hover={subtleHover} />
                          <MenuBtn icon="redo" label="Redo (Ctrl+Y)" disabled={redoStack.length === 0} onClick={() => { setActiveMenu(null); handleRedo(); }} hover={subtleHover} />
                          <MenuBtn icon="find_in_page" label="Find Text (Ctrl+F)" onClick={() => { setActiveMenu(null); setSearchOpen(true); }} hover={subtleHover} />
                          <div className={`my-1 h-px ${dividerBg}`} />
                          <MenuBtn icon="delete" label="Clear Page Markings" danger onClick={() => { setActiveMenu(null); clearPageAnnotations(); }} hover={subtleHover} />
                        </>
                      )}
                      {id === 'view' && (
                        <>
                          <MenuBtn icon="article" label="Single Page" active={viewMode === 'single'} onClick={() => { setActiveMenu(null); setViewMode('single'); }} hover={subtleHover} />
                          <MenuBtn icon="view_agenda" label="Continuous Scroll" active={viewMode === 'continuous'} onClick={() => { setActiveMenu(null); setViewMode('continuous'); }} hover={subtleHover} />
                          <MenuBtn icon="chrome_reader_mode" label="Dual Page Spread" active={viewMode === 'dual'} onClick={() => { setActiveMenu(null); setViewMode('dual'); }} hover={subtleHover} />
                          <div className={`my-1 h-px ${dividerBg}`} />
                          <MenuBtn icon="fit_screen" label="Fit Width" active={fitMode === 'width'} onClick={() => { setActiveMenu(null); setFitMode('width'); setZoom(1.0); }} hover={subtleHover} />
                          <MenuBtn icon="aspect_ratio" label="Fit Page" active={fitMode === 'page'} onClick={() => { setActiveMenu(null); setFitMode('page'); setZoom(0.92); }} hover={subtleHover} />
                          <MenuBtn icon="rotate_right" label="Rotate 90°" onClick={() => { setActiveMenu(null); setRotation((r) => (r + 90) % 360); }} hover={subtleHover} />
                          <div className={`my-1 h-px ${dividerBg}`} />
                          <MenuBtn icon="light_mode" label="Light Theme" active={readingTheme === 'light'} onClick={() => { setActiveMenu(null); setReadingTheme('light'); }} hover={subtleHover} />
                          <MenuBtn icon="auto_stories" label="Sepia Theme" active={readingTheme === 'sepia'} onClick={() => { setActiveMenu(null); setReadingTheme('sepia'); }} hover={subtleHover} />
                          <MenuBtn icon="dark_mode" label="Dark Theme" active={readingTheme === 'night'} onClick={() => { setActiveMenu(null); setReadingTheme('night'); }} hover={subtleHover} />
                          <div className={`my-1 h-px ${dividerBg}`} />
                          <MenuBtn icon="fullscreen" label="Toggle Fullscreen" onClick={() => { setActiveMenu(null); toggleImmersive(); }} hover={subtleHover} />
                        </>
                      )}
                      {id === 'annotate' && (
                        <>
                          <MenuBtn icon="pan_tool" label="Hand (Pan)" active={tool === 'hand'} onClick={() => { setActiveMenu(null); setTool('hand'); }} hover={subtleHover} />
                          <MenuBtn icon="text_select_start" label="Select Text" active={tool === 'select'} onClick={() => { setActiveMenu(null); setTool('select'); }} hover={subtleHover} />
                          <MenuBtn icon="screenshot_region" label="Snapshot Area" active={tool === 'snapshot'} onClick={() => { setActiveMenu(null); setTool('snapshot'); }} hover={subtleHover} />
                          <div className={`my-1 h-px ${dividerBg}`} />
                          <MenuBtn icon="ink_highlighter" label="Highlight" active={tool === 'highlight'} onClick={() => { setActiveMenu(null); setTool('highlight'); }} hover={subtleHover} />
                          <MenuBtn icon="format_underlined" label="Underline" active={tool === 'underline'} onClick={() => { setActiveMenu(null); setTool('underline'); }} hover={subtleHover} />
                          <MenuBtn icon="strikethrough_s" label="Strikethrough" active={tool === 'strikethrough'} onClick={() => { setActiveMenu(null); setTool('strikethrough'); }} hover={subtleHover} />
                          <MenuBtn icon="draw" label="Freehand Draw" active={tool === 'draw'} onClick={() => { setActiveMenu(null); setTool('draw'); }} hover={subtleHover} />
                          <MenuBtn icon="title" label="Add Text" active={tool === 'text'} onClick={() => { setActiveMenu(null); setTool('text'); }} hover={subtleHover} />
                          <MenuBtn icon="comment" label="Add Comment" onClick={() => { setActiveMenu(null); setNoteModalOpen(true); }} hover={subtleHover} />
                          <MenuBtn icon="signature" label="Fill & Sign" onClick={() => { setActiveMenu(null); setSignModalOpen(true); }} hover={subtleHover} />
                        </>
                      )}
                      {id === 'tools' && (
                        <>
                          <MenuBtn
                            icon="push_pin"
                            label={pinned ? 'Unpin PDF' : 'Pin to Saved'}
                            onClick={() => {
                              setActiveMenu(null);
                              const res = togglePinnedFile({
                                title,
                                subjectCode: 'PDF',
                                platform: 'Drive',
                                url: docId,
                                embedUrl,
                                category: 'Pinned PDF',
                              });
                              setPinned(res.pinned);
                              showToast(res.pinned ? 'Pinned to Saved' : 'Removed from Saved');
                            }}
                            hover={subtleHover}
                          />
                          <MenuBtn icon="bookmark" label={isBookmarked ? 'Remove Bookmark' : 'Bookmark Page'} onClick={() => { setActiveMenu(null); toggleBookmark(); }} hover={subtleHover} />
                          <MenuBtn icon="flag" label="Report PDF / Suggest Fix" onClick={() => { setActiveMenu(null); openReportPdf({ title, url: docId, subjectCode: 'PDF' }); }} hover={subtleHover} />
                          <MenuBtn icon="info" label="Document Info" onClick={() => { setActiveMenu(null); toggleSidebarTab('info'); }} hover={subtleHover} />
                        </>
                      )}
                      {id === 'help' && (
                        <>
                          <MenuBtn icon="keyboard" label="Keyboard Shortcuts" onClick={() => { setActiveMenu(null); setShortcutsOpen(true); }} hover={subtleHover} />
                          <MenuBtn icon="flag" label="Report Issue with PDF" onClick={() => { setActiveMenu(null); openReportPdf({ title, url: docId, subjectCode: 'PDF' }); }} hover={subtleHover} />
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </nav>
          </div>

          {/* Center: Document Tab Bar + Search Pill */}
          <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
            <div
              role="tablist"
              aria-label="Open documents"
              className={`hidden md:inline-flex items-center gap-1 p-1 rounded-lg ${
                isNight ? 'bg-[#2A2933]' : isSepia ? 'bg-[#EAE0CE]' : 'bg-[#F1F3F5]'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected="false"
                onClick={onClose}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors duration-100 ${mutedText} ${subtleHover}`}
              >
                <Icon name="home" className="text-[14px]" />
                <span>Start</span>
              </button>
              <div
                role="tab"
                aria-selected="true"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium shadow-sm border max-w-[190px] xl:max-w-[250px] ${
                  isNight
                    ? 'bg-[#1B1B24] border-[#464555] text-white'
                    : 'bg-white border-[#E5E7EB] text-[#1B1B24]'
                }`}
              >
                <Icon name="description" className="text-[14px] text-[#2563EB] shrink-0" />
                <span className="truncate">{shortTitle} (PDF)</span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close document tab"
                  className="text-[#6B7280] hover:text-[#1B1B24] dark:hover:text-white shrink-0"
                >
                  <Icon name="close" className="text-[13px]" />
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearchOpen(true);
                void runSearch(searchQuery);
              }}
              className={`flex items-center w-32 sm:w-36 xl:w-52 h-8 px-3 rounded-full border transition-colors duration-100 focus-within:border-[#2563EB] ${
                isNight
                  ? 'bg-[#13121B] border-[#464555] text-[#E4E1EE]'
                  : 'bg-white border-[#E5E7EB] text-[#1B1B24]'
              }`}
            >
              <Icon name="search" className="text-[14px] text-[#6B7280] mr-2 shrink-0" />
              <input
                type="search"
                aria-label="Search PDF"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (!useIframeFallback) setSearchOpen(true);
                }}
                placeholder="Search"
                className="w-full bg-transparent border-none p-0 text-[12.5px] outline-none placeholder:text-[#6B7280]"
              />
            </form>
          </div>

          {/* Right: Rotate, Save to Device, Pin, Bookmark, Settings/Theme Popover, Close */}
          <div className="flex items-center gap-1 shrink-0 relative">
            {!useIframeFallback && (
              <button
                type="button"
                onClick={() => {
                  const next = (rotation + 90) % 360;
                  setRotation(next);
                  showToast(next === 0 ? 'Rotation reset (0°)' : `Rotated ${next}°`);
                }}
                title={`Rotate PDF 90° (${rotation}°)`}
                aria-label="Rotate PDF 90 degrees"
                className={`inline-flex items-center justify-center gap-1 h-8 px-2 rounded-full transition-colors duration-100 btec-press ${
                  rotation !== 0 ? activeTint : `${mutedText} ${subtleHover}`
                }`}
              >
                <RotatePageSvg size={17} />
                {rotation !== 0 && (
                  <span className="font-mono text-[10.5px] font-bold">{rotation}°</span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              title="Save PDF to device"
              aria-label="Save PDF to device"
              className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-semibold shadow-sm transition-colors duration-150 btec-press"
            >
              <DownloadIconAnim state={saveAnimState} size={15} />
              <span className="hidden sm:inline">
                {saveAnimState === 'done' ? 'Saved' : saveAnimState === 'downloading' ? 'Saving...' : 'Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const res = togglePinnedFile({
                  title,
                  subjectCode: 'PDF',
                  platform: 'Drive',
                  url: docId,
                  embedUrl,
                  category: 'Pinned PDF',
                });
                setPinned(res.pinned);
                showToast(res.pinned ? 'Pinned to Saved' : 'Removed from Saved');
              }}
              title={pinned ? 'Unpin from Saved' : 'Pin to Saved'}
              aria-label="Pin PDF"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-100 ${
                pinned ? activeTint : `${mutedText} ${subtleHover}`
              }`}
            >
              <Icon name="push_pin" filled={pinned} className="text-[17px]" />
            </button>

            <button
              type="button"
              onClick={toggleBookmark}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark current page'}
              aria-label="Bookmark page"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-100 ${
                isBookmarked ? 'text-amber-500 bg-amber-500/10' : `${mutedText} ${subtleHover}`
              }`}
            >
              <Icon name={isBookmarked ? 'bookmark' : 'bookmark_border'} filled={isBookmarked} className="text-[18px]" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setActiveMenu((m) => (m === 'settings' ? null : 'settings'))}
                title="Reading theme & actions"
                aria-label="Settings"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors duration-100 ${
                  activeMenu === 'settings' ? activeTint : `${mutedText} ${subtleHover}`
                }`}
              >
                <Icon name="settings" className="text-[18px]" />
              </button>
              {activeMenu === 'settings' && (
                <div className={`absolute right-0 top-9 z-50 w-56 rounded-xl border shadow-xl p-2 space-y-2 text-[12px] btec-scale-in ${menuPanelTone}`}>
                  <div>
                    <p className={`px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wide ${mutedText}`}>
                      Reading Theme
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['light', 'sepia', 'night'] as ReadingTheme[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setReadingTheme(m)}
                          className={`py-1.5 rounded-md font-semibold capitalize transition-colors ${
                            readingTheme === m ? 'bg-[#2563EB] text-white' : subtleHover
                          }`}
                        >
                          {m === 'night' ? 'Dark' : m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={`h-px ${dividerBg}`} />
                  <MenuBtn icon="download" label="Download Offline" onClick={handleDownload} hover={subtleHover} />
                  <MenuBtn icon="share" label="Share Link" onClick={handleShare} hover={subtleHover} />
                  <MenuBtn
                    icon="flag"
                    label="Report PDF / Fix"
                    onClick={() => {
                      setActiveMenu(null);
                      openReportPdf({ title, url: docId, subjectCode: 'PDF' });
                    }}
                    hover={subtleHover}
                  />
                  <MenuBtn icon="open_in_new" label="Open in Google Drive" onClick={handleOpenExternal} hover={subtleHover} />
                </div>
              )}
            </div>

            <div className={`h-4 w-px mx-0.5 ${dividerBg}`} aria-hidden="true" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader"
              title="Close PDF Reader"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors duration-100 hover:bg-[#FFDAD6] hover:text-[#93000A] ${mutedText}`}
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        </header>
      )}

      {/* 2. Glassmorphic Annotation Toolbar (matching user spec) */}
      {showToolbars && !useIframeFallback && (
        <div className={`px-2.5 py-1.5 border-b shrink-0 relative z-30 ${
          isNight ? 'bg-[#0B0B10] border-[#26262E]' : isSepia ? 'bg-[#EFE5D5] border-[#DFD2BE]' : 'bg-[#F1F5F9]/85 border-[#E2E8F0]'
        }`}>
          <div
            role="toolbar"
            aria-label="Document annotation toolbar"
            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-2xl border backdrop-blur-md overflow-x-auto no-scrollbar select-none ${
              isNight
                ? 'bg-[#15151E]/90 border-[#2D2D3A] shadow-[0_8px_24px_-4px_rgba(0,0,0,0.45)]'
                : isSepia
                  ? 'bg-[#FBF6EC]/90 border-[#DFD2BE] shadow-[0_6px_18px_-4px_rgba(59,47,47,0.08)]'
                  : 'bg-white/90 border-[#E2E8F0] shadow-[0_8px_24px_-4px_rgba(15,23,42,0.08),0_2px_6px_rgba(15,23,42,0.04)]'
            }`}
          >
            {/* Left selection tray: Hand, Select Text, Snapshot */}
            <div
              className={`inline-flex items-center gap-1 p-[3px] rounded-[11px] border shrink-0 ${
                isNight ? 'bg-[#1D1D28] border-[#2D2D3A]' : isSepia ? 'bg-[#F3E9D8] border-[#E5D8C5]' : 'bg-[#F8FAFC] border-[#F1F5F9]'
              }`}
            >
              {(
                [
                  { id: 'hand', icon: 'pan_tool', label: 'Hand' },
                  { id: 'select', icon: 'text_select_start', label: 'Select Text' },
                  { id: 'snapshot', icon: 'screenshot_region', label: 'Snapshot' },
                ] as const
              ).map((item) => {
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setTool(item.id);
                      setOpenColorDrawer(null);
                    }}
                    className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-[8px] text-[12.5px] leading-none tracking-[-0.01em] whitespace-nowrap btec-press transition-colors duration-150 ${
                      active
                        ? 'bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-semibold shadow-[0_2px_8px_-1px_rgba(37,99,235,0.35)]'
                        : `${mutedText} font-medium ${subtleHover}`
                    }`}
                  >
                    <Icon name={item.icon} className="text-[15px]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className={`w-px h-[22px] shrink-0 ${dividerBg}`} aria-hidden="true" />

            {/* Middle annotation tools with expandable Highlight & Draw color pills */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Compound Highlight Color Pill */}
              <div
                className={`inline-flex items-center h-[36px] p-[3px] rounded-[11px] border transition-[padding,border-color] duration-200 ${
                  openColorDrawer === 'highlight' ? 'pr-2.5' : ''
                } ${
                  isNight ? 'bg-[#1D1D28] border-[#2D2D3A]' : isSepia ? 'bg-[#F3E9D8] border-[#DFD2BE]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={tool === 'highlight'}
                  aria-expanded={openColorDrawer === 'highlight'}
                  onClick={() => {
                    if (tool === 'highlight') {
                      setOpenColorDrawer((d) => (d === 'highlight' ? null : 'highlight'));
                    } else {
                      setTool('highlight');
                      setOpenColorDrawer('highlight');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 h-[28px] px-2.5 rounded-[8px] text-[12.5px] leading-none whitespace-nowrap btec-press transition-colors duration-150 ${
                    tool === 'highlight'
                      ? 'bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-semibold shadow-[0_2px_8px_-1px_rgba(37,99,235,0.35)]'
                      : `${mutedText} font-medium ${subtleHover}`
                  }`}
                >
                  <Icon name="ink_highlighter" className="text-[15px]" />
                  <span
                    className="w-[11px] h-[11px] rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: activeColor }}
                  />
                  <span>Highlight</span>
                </button>
                <div
                  className={`inline-flex items-center gap-1.5 overflow-hidden transition-[max-width,margin,opacity] duration-200 ${
                    openColorDrawer === 'highlight' ? 'max-w-[290px] ml-1.5 opacity-100' : 'max-w-0 ml-0 opacity-0 pointer-events-none'
                  }`}
                >
                  <span className={`w-px h-4 shrink-0 ${dividerBg}`} aria-hidden="true" />
                  <div className="inline-flex items-center gap-1.5 px-0.5" role="radiogroup" aria-label="Highlight color">
                    {HIGHLIGHT_SWATCHES.map((sw) => {
                      const selected = activeColor === sw.hex;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => {
                            setActiveColor(sw.hex);
                            setTool('highlight');
                          }}
                          title={sw.label}
                          aria-label={`${sw.label} highlight`}
                          aria-checked={selected}
                          role="radio"
                          className={`w-[15px] h-[15px] rounded-full border border-black/15 transition-transform duration-150 hover:scale-115 ${
                            selected ? 'ring-2 ring-[#2563EB] ring-offset-1 scale-110' : ''
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                  <span className={`w-px h-4 shrink-0 ${dividerBg}`} aria-hidden="true" />
                  <div className="inline-flex items-center gap-1 px-0.5" role="radiogroup" aria-label="Highlight thickness">
                    {HIGHLIGHT_THICKNESSES.map((th) => {
                      const selected = Math.abs(highlightThickness - th.width) < 0.002;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => {
                            setHighlightThickness(th.width);
                            setTool('highlight');
                            try {
                              localStorage.setItem('btec_pdf_hl_width', String(th.width));
                            } catch {
                              // ignore
                            }
                          }}
                          title={`Brush thickness: ${th.label}`}
                          aria-label={`${th.label} highlight thickness`}
                          aria-checked={selected}
                          role="radio"
                          className={`w-[22px] h-[22px] rounded-full inline-flex items-center justify-center transition-colors duration-150 ${
                            selected
                              ? 'bg-[#2563EB]/15 ring-1.5 ring-[#2563EB]'
                              : subtleHover
                          }`}
                        >
                          <span
                            className="rounded-full border border-black/20 block"
                            style={{
                              width: `${th.dotPx}px`,
                              height: `${th.dotPx}px`,
                              backgroundColor: activeColor,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={tool === 'text'}
                onClick={() => {
                  setTool('text');
                  setOpenColorDrawer(null);
                }}
                className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-[8px] text-[12.5px] leading-none whitespace-nowrap btec-press transition-colors duration-150 ${
                  tool === 'text'
                    ? 'bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-semibold shadow-[0_2px_8px_-1px_rgba(37,99,235,0.35)]'
                    : `${mutedText} font-medium ${subtleHover}`
                }`}
              >
                <Icon name="title" className="text-[15.5px]" />
                <span>Add Text</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenColorDrawer(null);
                  setNoteModalOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-[8px] text-[12.5px] leading-none whitespace-nowrap btec-press transition-colors duration-150 ${mutedText} font-medium ${subtleHover}`}
              >
                <Icon name="comment" className="text-[15px]" />
                <span>Comment</span>
              </button>

              {/* Compound Draw Color Pill */}
              <div
                className={`inline-flex items-center h-[36px] p-[3px] rounded-[11px] border transition-[padding,border-color] duration-200 ${
                  openColorDrawer === 'draw' ? 'pr-2.5' : ''
                } ${
                  isNight ? 'bg-[#1D1D28] border-[#2D2D3A]' : isSepia ? 'bg-[#F3E9D8] border-[#DFD2BE]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={tool === 'draw'}
                  aria-expanded={openColorDrawer === 'draw'}
                  onClick={() => {
                    if (tool === 'draw') {
                      setOpenColorDrawer((d) => (d === 'draw' ? null : 'draw'));
                    } else {
                      setTool('draw');
                      setOpenColorDrawer('draw');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 h-[28px] px-2.5 rounded-[8px] text-[12.5px] leading-none whitespace-nowrap btec-press transition-colors duration-150 ${
                    tool === 'draw'
                      ? 'bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white font-semibold shadow-[0_2px_8px_-1px_rgba(37,99,235,0.35)]'
                      : `${mutedText} font-medium ${subtleHover}`
                  }`}
                >
                  <Icon name="draw" className="text-[15px]" />
                  <span
                    className="w-[11px] h-[11px] rounded-full border border-black/20 shrink-0"
                    style={{ backgroundColor: drawColor }}
                  />
                  <span>Draw</span>
                </button>
                <div
                  className={`inline-flex items-center gap-1.5 overflow-hidden transition-[max-width,margin,opacity] duration-200 ${
                    openColorDrawer === 'draw' ? 'max-w-[150px] ml-1.5 opacity-100' : 'max-w-0 ml-0 opacity-0 pointer-events-none'
                  }`}
                >
                  <span className={`w-px h-4 shrink-0 ${dividerBg}`} aria-hidden="true" />
                  <div className="inline-flex items-center gap-1.5 px-0.5" role="radiogroup" aria-label="Draw color">
                    {DRAW_SWATCHES.map((sw) => {
                      const selected = drawColor === sw.hex;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => {
                            setDrawColor(sw.hex);
                            setTool('draw');
                          }}
                          title={sw.label}
                          aria-label={`${sw.label} pen`}
                          aria-checked={selected}
                          role="radio"
                          className={`w-[15px] h-[15px] rounded-full border border-black/15 transition-transform duration-150 hover:scale-115 ${
                            selected ? 'ring-2 ring-[#2563EB] ring-offset-1 scale-110' : ''
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpenColorDrawer(null);
                  setSignModalOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-[8px] text-[12.5px] leading-none whitespace-nowrap btec-press transition-colors duration-150 ${mutedText} font-medium ${subtleHover}`}
              >
                <Icon name="signature" className="text-[15px]" />
                <span>Fill &amp; Sign</span>
              </button>
            </div>

            <div className={`w-px h-[22px] shrink-0 ${dividerBg}`} aria-hidden="true" />

            {/* Right Group: Undo/Redo, Zoom pill, Page Fit, Rotate, Search, Print */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className={`w-[30px] h-[30px] rounded-[8px] inline-flex items-center justify-center disabled:opacity-35 transition-colors duration-150 btec-press ${mutedText} ${subtleHover}`}
              >
                <Icon name="undo" className="text-[16px]" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Redo (Ctrl+Y)"
                aria-label="Redo"
                className={`w-[30px] h-[30px] rounded-[8px] inline-flex items-center justify-center disabled:opacity-35 transition-colors duration-150 btec-press ${mutedText} ${subtleHover}`}
              >
                <Icon name="redo" className="text-[16px]" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setActiveMenu((m) => (m === 'zoom' ? null : 'zoom'))}
                  className={`inline-flex items-center gap-1 h-[30px] px-2.5 rounded-[8px] border text-[12.5px] font-semibold tabular-nums transition-colors duration-150 btec-press ${
                    isNight ? 'bg-[#1D1D28] border-[#2D2D3A] text-white' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]'
                  } ${subtleHover}`}
                >
                  <span>{zoomPercent}%</span>
                  <Icon name="expand_more" className="text-[14px] opacity-60" />
                </button>
                {activeMenu === 'zoom' && (
                  <div className={`absolute right-0 top-9 z-50 w-28 rounded-xl border shadow-xl py-1 text-[12px] font-mono btec-scale-in ${menuPanelTone}`}>
                    {ZOOM_PRESETS.map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => {
                          setZoom(z);
                          setActiveMenu(null);
                        }}
                        className={`w-full px-3 py-1.5 text-left tabular-nums ${
                          Math.round(z * 100) === zoomPercent ? activeTint : subtleHover
                        }`}
                      >
                        {Math.round(z * 100)}%
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const next: FitMode = fitMode === 'width' ? 'page' : 'width';
                  setFitMode(next);
                  setZoom(next === 'width' ? 1.0 : 0.92);
                  showToast(next === 'width' ? 'Fit to Width' : 'Fit to Page');
                }}
                title={fitMode === 'width' ? 'Fit to Page' : 'Fit to Width'}
                aria-label="Fit to page"
                className={`w-[30px] h-[30px] rounded-[8px] inline-flex items-center justify-center transition-colors duration-150 btec-press ${mutedText} ${subtleHover}`}
              >
                <Icon name={fitMode === 'width' ? 'fit_screen' : 'aspect_ratio'} className="text-[16px]" />
              </button>

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate 90°"
                aria-label="Rotate page"
                className={`w-[30px] h-[30px] rounded-[8px] inline-flex items-center justify-center transition-colors duration-150 btec-press ${
                  rotation !== 0 ? activeTint : `${mutedText} ${subtleHover}`
                }`}
              >
                <RotatePageSvg size={16} />
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                title="Search in document (Ctrl+F)"
                aria-label="Search in document"
                className={`w-[30px] h-[30px] rounded-[8px] inline-flex items-center justify-center transition-colors duration-150 btec-press ${
                  searchOpen ? activeTint : `${mutedText} ${subtleHover}`
                }`}
              >
                <Icon name="find_in_page" className="text-[16px]" />
              </button>
              <button
                type="button"
                onClick={handlePrint}
                title="Print document"
                aria-label="Print"
                className={`w-[30px] h-[30px] rounded-[8px] inline-flex items-center justify-center transition-colors duration-150 btec-press ${mutedText} ${subtleHover}`}
              >
                <Icon name="print" className="text-[16px]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Find Bar */}
      {showToolbars && searchOpen && !useIframeFallback && (
        <div className={`flex items-center gap-2 px-3 py-1.5 border-b shrink-0 z-20 ${barTone}`}>
          <Icon name="search" className="text-[16px] text-[#6B7280]" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (searchMatches.length > 0 && e.shiftKey) cycleMatch(-1);
                else if (searchMatches.length > 0) cycleMatch(1);
                else void runSearch(searchQuery);
              }
            }}
            placeholder="Find text in document..."
            className="flex-1 min-w-0 bg-transparent text-[13px] outline-none"
          />
          <button
            type="button"
            onClick={() => void runSearch(searchQuery)}
            className="px-3 py-1 rounded-md bg-[#2563EB] hover:bg-[#2563EB] text-white text-[12px] font-semibold"
          >
            {searching ? '...' : 'Find'}
          </button>
          <span className="text-[12px] font-mono tabular-nums text-[#6B7280]">
            {searchMatches.length > 0 ? `${activeMatchIdx + 1}/${searchMatches.length}` : '0'}
          </span>
          <button
            type="button"
            onClick={() => cycleMatch(-1)}
            disabled={searchMatches.length === 0}
            aria-label="Previous match"
            className={`w-7 h-7 rounded-md inline-flex items-center justify-center disabled:opacity-35 ${subtleHover}`}
          >
            <Icon name="keyboard_arrow_up" className="text-[16px]" />
          </button>
          <button
            type="button"
            onClick={() => cycleMatch(1)}
            disabled={searchMatches.length === 0}
            aria-label="Next match"
            className={`w-7 h-7 rounded-md inline-flex items-center justify-center disabled:opacity-35 ${subtleHover}`}
          >
            <Icon name="keyboard_arrow_down" className="text-[16px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery('');
              setSearchMatches([]);
            }}
            aria-label="Close find"
            className={`w-7 h-7 rounded-md inline-flex items-center justify-center ${subtleHover}`}
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        </div>
      )}

      {/* Right-click Windows-native Context Menu (Copy, Select All, Find, Highlight) */}
      {ctxMenu && (
        <>
          <div
            className="fixed inset-0 z-50"
            onClick={() => setCtxMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxMenu(null);
            }}
          />
          <div
            style={{
              left: Math.min(ctxMenu.x, Math.max(8, window.innerWidth - 210)),
              top: Math.min(ctxMenu.y, Math.max(8, window.innerHeight - 180)),
            }}
            className={`fixed z-50 w-52 rounded-lg border shadow-xl py-1 text-[12.5px] ${menuPanelTone}`}
          >
            <MenuBtn
              icon="content_copy"
              label={ctxMenu.text ? 'Copy (Ctrl+C)' : 'Copy (Select text first)'}
              disabled={!ctxMenu.text}
              onClick={async () => {
                const txt = ctxMenu.text;
                setCtxMenu(null);
                try {
                  await navigator.clipboard.writeText(txt);
                  showToast('Copied to clipboard');
                } catch {
                  showToast('Copy failed');
                }
              }}
              hover={subtleHover}
            />
            <MenuBtn
              icon="find_in_page"
              label="Find in PDF"
              disabled={!ctxMenu.text}
              onClick={() => {
                const txt = ctxMenu.text.slice(0, 120);
                setCtxMenu(null);
                setSearchQuery(txt);
                setSearchOpen(true);
                void runSearch(txt);
              }}
              hover={subtleHover}
            />
            <div className={`my-1 h-px ${dividerBg}`} />
            <MenuBtn
              icon="select_all"
              label={`Select Text Tool`}
              onClick={() => {
                setCtxMenu(null);
                setTool('select');
              }}
              hover={subtleHover}
            />
            <MenuBtn
              icon="ink_highlighter"
              label="Highlight Tool"
              onClick={() => {
                setCtxMenu(null);
                setTool('highlight');
              }}
              hover={subtleHover}
            />
          </div>
        </>
      )}

      {/* Active Tool Helper Pill (Snapshot / Add Text / Draw) */}
      {(tool === 'snapshot' || tool === 'text' || tool === 'draw') && showToolbars && !useIframeFallback && (
        <div className="flex items-center justify-center gap-2 px-3 py-1 bg-[#2563EB] text-white text-[11.5px] font-medium shrink-0">
          <span>
            {tool === 'snapshot'
              ? 'Drag a rectangle over any PDF region to copy & save PNG snapshot.'
              : tool === 'text'
                ? 'Click anywhere on a PDF page to place a text annotation.'
                : 'Drag across any page to draw freehand. Use Ctrl+Z to undo.'}
          </span>
          <button
            type="button"
            onClick={() => setTool('hand')}
            className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-[11px] font-semibold"
          >
            Done
          </button>
        </div>
      )}

      {/* 3. Main Body: Left Icon Rail + Optional Drawer + Central Canvas + Right Vertical Scrubber */}
      <div className="flex-1 flex items-stretch min-h-0 relative">
        {useIframeFallback ? (
          <iframe
            src={(() => {
              if (embedUrl.includes('/proxy-drive-pdf')) {
                const m = embedUrl.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
                if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
              }
              return embedUrl;
            })()}
            title={title}
            className="w-full h-full bg-white border-0"
          />
        ) : (
          <>
            {/* Left Ultra-Slim Icon Rail (w-12 matching Stitch) */}
            {showToolbars && (
              <aside
                aria-label="Document panels"
                className={`w-12 shrink-0 border-r flex flex-col items-center py-3 gap-2 z-20 ${barTone}`}
              >
                <RailBtn active={sidebarOpen && sidebarTab === 'toc'} icon="toc" label="Table of Contents" onClick={() => toggleSidebarTab('toc')} activeTint={activeTint} muted={mutedText} hover={subtleHover} />
                <RailBtn active={sidebarOpen && sidebarTab === 'bookmarks'} icon="bookmark" label="Bookmarks" onClick={() => toggleSidebarTab('bookmarks')} activeTint={activeTint} muted={mutedText} hover={subtleHover} />
                <RailBtn active={sidebarOpen && sidebarTab === 'thumbnails'} icon="auto_awesome_motion" label="Pages & Thumbnails" onClick={() => toggleSidebarTab('thumbnails')} activeTint={activeTint} muted={mutedText} hover={subtleHover} />
                <RailBtn active={sidebarOpen && sidebarTab === 'notes'} icon="chat_bubble_outline" label="Comments & Notes" badge={notes.length} onClick={() => toggleSidebarTab('notes')} activeTint={activeTint} muted={mutedText} hover={subtleHover} />
                <RailBtn
                  active={false}
                  icon="flag"
                  label="Report PDF / Suggest Fix"
                  onClick={() => openReportPdf({ title, url: docId, subjectCode: 'PDF' })}
                  activeTint={activeTint}
                  muted="text-amber-600 dark:text-amber-400"
                  hover={subtleHover}
                />

                <div className={`w-6 h-px my-1 ${dividerBg}`} aria-hidden="true" />

                <RailBtn active={sidebarOpen && sidebarTab === 'search'} icon="search" label="Search Results" onClick={() => { setSearchOpen(true); toggleSidebarTab('search'); }} activeTint={activeTint} muted={mutedText} hover={subtleHover} />
                <RailBtn active={sidebarOpen && sidebarTab === 'info'} icon="info" label="Document Info" onClick={() => toggleSidebarTab('info')} activeTint={activeTint} muted={mutedText} hover={subtleHover} />
              </aside>
            )}

            {/* Collapsible Side Drawer */}
            {sidebarOpen && showToolbars && (
              <aside
                className={`w-64 sm:w-72 border-r flex flex-col shrink-0 z-20 absolute inset-y-0 left-12 md:static shadow-xl md:shadow-none ${barTone}`}
              >
                <div className={`flex items-center justify-between px-3 py-2.5 border-b text-[12px] font-semibold ${dividerBg ? '' : ''} ${isNight ? 'border-[#35343E]' : 'border-[#E5E7EB]'}`}>
                  <span className="capitalize">
                    {sidebarTab === 'toc'
                      ? 'Table of Contents'
                      : sidebarTab === 'thumbnails'
                        ? `Pages (${numPages})`
                        : sidebarTab === 'bookmarks'
                          ? `Bookmarks (${bookmarks.length})`
                          : sidebarTab === 'notes'
                            ? `Comments (${notes.length})`
                            : sidebarTab === 'search'
                              ? `Matches (${searchMatches.length})`
                              : 'Document Info'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Collapse panel"
                    className={`w-6 h-6 rounded inline-flex items-center justify-center ${subtleHover}`}
                  >
                    <Icon name="close" className="text-[15px]" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {sidebarTab === 'thumbnails' && pdfDoc && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {Array.from({ length: numPages }, (_, i) => i + 1).map((p) => (
                        <PdfThumbnail
                          key={p}
                          pdfDoc={pdfDoc}
                          pageNumber={p}
                          active={currentPage === p}
                          bookmarked={bookmarks.includes(p)}
                          onSelect={() => {
                            goToPage(p);
                            if (window.innerWidth < 768) setSidebarOpen(false);
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {sidebarTab === 'toc' && (
                    outline.length === 0 ? (
                      <p className={`text-[12px] text-center py-6 ${mutedText}`}>
                        No embedded Table of Contents in this PDF.
                      </p>
                    ) : (
                      <OutlineList
                        nodes={outline}
                        onSelect={(p) => {
                          goToPage(p);
                          if (window.innerWidth < 768) setSidebarOpen(false);
                        }}
                      />
                    )
                  )}

                  {sidebarTab === 'bookmarks' && (
                    bookmarks.length === 0 ? (
                      <p className={`text-[12px] text-center py-6 ${mutedText}`}>
                        No bookmarks yet. Click the bookmark icon on any page.
                      </p>
                    ) : (
                      bookmarks.map((p) => (
                        <div
                          key={p}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${
                            isNight ? 'bg-[#1B1B24] border-[#35343E]' : 'bg-[#F8F9FA] border-[#E5E7EB]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => goToPage(p)}
                            className="flex items-center gap-2 text-[12px] font-semibold flex-1 text-left"
                          >
                            <Icon name="bookmark" filled className="text-[16px] text-amber-500" />
                            <span>Page {p}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookmarks((prev) => prev.filter((x) => x !== p))}
                            className="text-[#6B7280] hover:text-rose-500"
                            aria-label="Remove bookmark"
                          >
                            <Icon name="delete" className="text-[15px]" />
                          </button>
                        </div>
                      ))
                    )
                  )}

                  {sidebarTab === 'notes' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setNoteModalOpen(true)}
                        className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#2563EB] text-white text-[12px] font-semibold"
                      >
                        + Add Comment on Page {currentPage}
                      </button>
                      {notes.length === 0 ? (
                        <p className={`text-[12px] text-center py-4 ${mutedText}`}>
                          No comments attached yet.
                        </p>
                      ) : (
                        notes.map((n) => (
                          <div
                            key={n.id}
                            className="p-2.5 rounded-lg bg-amber-50 dark:bg-[#231F14] border border-amber-200 dark:border-amber-900/50 space-y-1 text-[#1B1B24] dark:text-[#E4E1EE]"
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold">
                              <button
                                type="button"
                                onClick={() => goToPage(n.page)}
                                className="text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                              >
                                Page {n.page} • {n.createdAt}
                              </button>
                              <button
                                type="button"
                                onClick={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
                                className="text-[#6B7280] hover:text-rose-500"
                                aria-label="Delete note"
                              >
                                <Icon name="delete" className="text-[14px]" />
                              </button>
                            </div>
                            <p className="text-[12px] leading-relaxed whitespace-pre-wrap">{n.text}</p>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {sidebarTab === 'search' && (
                    searchMatches.length === 0 ? (
                      <p className={`text-[12px] text-center py-6 ${mutedText}`}>
                        Use the search bar above to find text across all {numPages} pages.
                      </p>
                    ) : (
                      searchMatches.map((m, idx) => (
                        <button
                          key={`${m.page}-${m.indexInPage}-${idx}`}
                          type="button"
                          onClick={() => {
                            setActiveMatchIdx(idx);
                            goToPage(m.page);
                          }}
                          className={`w-full text-left p-2 rounded-lg border text-[11.5px] transition-colors ${
                            idx === activeMatchIdx
                              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1B1B24]'
                              : isNight
                                ? 'border-[#35343E] bg-[#1B1B24]'
                                : 'border-[#E5E7EB] bg-[#F8F9FA]'
                          }`}
                        >
                          <span className="font-mono font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                            Page {m.page}
                          </span>
                          <p className="line-clamp-2 mt-0.5 opacity-85">…{m.snippet}…</p>
                        </button>
                      ))
                    )
                  )}

                  {sidebarTab === 'info' && (
                    <div className="space-y-2.5 text-[12px]">
                      <InfoRow label="Title" value={title} muted={mutedText} />
                      <InfoRow label="Total Pages" value={`${numPages}`} muted={mutedText} />
                      <InfoRow label="Current Progress" value={`${numPages > 0 ? Math.round((currentPage / numPages) * 100) : 0}% (Page ${currentPage})`} muted={mutedText} />
                      <InfoRow label="Rotation" value={`${rotation}°`} muted={mutedText} />
                      <InfoRow label="Bookmarks" value={`${bookmarks.length}`} muted={mutedText} />
                      <InfoRow label="Markings" value={`${annotations.length}`} muted={mutedText} />
                      <InfoRow label="Comments" value={`${notes.length}`} muted={mutedText} />
                      <div className="pt-2 space-y-1.5">
                        <button
                          type="button"
                          onClick={handleDownload}
                          className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#2563EB] text-white font-semibold"
                        >
                          Download PDF
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenExternal}
                          className={`w-full py-2 rounded-lg border font-semibold ${isNight ? 'border-[#464555]' : 'border-[#E5E7EB]'} ${subtleHover}`}
                        >
                          Open in Google Drive
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            )}

            {/* Central PDF Document Workspace */}
            <main
              ref={scrollAreaRef}
              onMouseDown={handleCanvasMouseDown}
              onDoubleClick={handleCanvasDoubleClick}
              onContextMenu={(e) => {
                if (suppressCtxMenuRef.current) {
                  e.preventDefault();
                  suppressCtxMenuRef.current = false;
                }
              }}
              onClick={(e) => {
                if (immersive && e.target === scrollAreaRef.current) setChromeVisible((v) => !v);
              }}
              style={{
                backgroundColor: workspaceBg(readingTheme),
                cursor: tool === 'hand' ? (isPanning ? 'grabbing' : 'grab') : undefined,
              }}
              className="flex-1 overflow-y-scroll overflow-x-auto relative px-4 sm:px-6 pt-5 pb-20 pdf-scrollbar"
            >
              {loading && (
                <div className="max-w-lg mx-auto py-12 px-2 btec-fade-up">
                  <div className={`rounded-2xl border p-6 shadow-sm space-y-4 ${
                    readingTheme === 'night'
                      ? 'bg-[#1B1A24] border-[#35343E]'
                      : readingTheme === 'sepia'
                        ? 'bg-[#FAF3E6] border-[#DFD2BA]'
                        : 'bg-white border-[#E2E8F0]'
                  }`}>
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                        <DownloadIconAnim state="downloading" size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-headline font-bold text-sm truncate">
                          {loadProgress >= 99 ? 'Preparing PDF pages...' : 'Downloading PDF from Drive...'}
                        </p>
                        <p className={`text-[11.5px] font-mono mt-0.5 ${mutedText}`}>
                          {loadProgress > 0
                            ? `${loadProgress}%${
                                totalBytes > 0
                                  ? ` • ${(loadedBytes / (1024 * 1024)).toFixed(1)} / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB`
                                  : ''
                              }`
                            : loadedBytes > 0
                              ? `${(loadedBytes / (1024 * 1024)).toFixed(1)} MB downloaded...`
                              : 'Connecting to Google Drive...'}
                        </p>
                      </div>
                      {loadProgress > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] font-mono text-xs font-bold tabular-nums shrink-0">
                          {loadProgress}%
                        </span>
                      )}
                    </div>

                    <div className="h-2 rounded-full bg-[#E2E8F0] dark:bg-[#2A2933] overflow-hidden relative">
                      {loadProgress > 0 ? (
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] transition-[width] duration-200 ease-out"
                          style={{ width: `${Math.max(8, loadProgress)}%` }}
                        />
                      ) : (
                        <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#60A5FA] btec-progress-indeterminate" />
                      )}
                    </div>
                  </div>
                  <div className="mt-5 aspect-[3/4] w-full rounded-xl bg-white/70 dark:bg-[#1B1B24] btec-skeleton border border-[#E5E7EB] dark:border-[#35343E]" />
                </div>
              )}

              {!loading && pdfDoc && viewMode === 'continuous' && (
                <div className="flex flex-col items-center gap-5 min-h-full w-fit min-w-full mx-auto">
                  {Array.from({ length: numPages }, (_, i) => i + 1).map((p) => (
                    <div
                      key={p}
                      data-page={p}
                      ref={(node) => {
                        if (node) pageRefs.current.set(p, node);
                        else pageRefs.current.delete(p);
                      }}
                    >
                      <PdfPageCanvas
                        pdfDoc={pdfDoc}
                        scrollRoot={scrollAreaRef.current}
                        pageNumber={p}
                        pageAspect={pageAspect}
                        zoom={zoom}
                        fitMode={fitMode}
                        rotation={rotation}
                        viewportWidth={viewportSize.width - 48}
                        viewportHeight={viewportSize.height - 88}
                        readingTheme={readingTheme}
                        searchQuery={searchOpen ? searchQuery : ''}
                        tool={tool}
                        activeColor={tool === 'draw' ? drawColor : activeColor}
              highlightThickness={highlightThickness}
                        annotations={annotations.filter((a) => a.page === p)}
                        onAddAnnotation={commitAnnotation}
                        onDeleteAnnotation={deleteAnnotation}
                        onContextMenuOpen={(x, y, text) => {
                          if (suppressCtxMenuRef.current) {
                            suppressCtxMenuRef.current = false;
                            return;
                          }
                          setCtxMenu({ x, y, text, page: p });
                        }}
                        onRequestText={(x, y) => setTextDraft({ page: p, x, y, value: '' })}
                        onSnapshotToast={showToast}
                        onPageTap={() => {
                          if (immersive) setChromeVisible((v) => !v);
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {!loading && pdfDoc && viewMode !== 'continuous' && (
                <div className="flex items-center justify-center min-h-full gap-4 w-fit min-w-full mx-auto">
                  <button
                    type="button"
                    onClick={() => goToPage(currentPage - (viewMode === 'dual' ? 2 : 1))}
                    disabled={currentPage <= 1}
                    aria-label="Previous page"
                    className={`w-10 h-10 rounded-full border shadow-sm flex items-center justify-center disabled:opacity-30 shrink-0 ${barTone}`}
                  >
                    <Icon name="chevron_left" className="text-[22px]" />
                  </button>

                  <div className="flex items-start justify-center gap-4">
                    {(viewMode === 'dual' ? dualPages : [currentPage]).map((p) => (
                      <PdfPageCanvas
                        key={p}
                        pdfDoc={pdfDoc}
                        scrollRoot={null}
                        pageNumber={p}
                        pageAspect={pageAspect}
                        zoom={zoom}
                        fitMode={fitMode}
                        rotation={rotation}
                        viewportWidth={
                          viewMode === 'dual' && dualPages.length === 2
                            ? (viewportSize.width - 160) / 2
                            : viewportSize.width - 130
                        }
                        viewportHeight={viewportSize.height - 88}
                        readingTheme={readingTheme}
                        searchQuery={searchOpen ? searchQuery : ''}
                        tool={tool}
                        activeColor={tool === 'draw' ? drawColor : activeColor}
              highlightThickness={highlightThickness}
                        annotations={annotations.filter((a) => a.page === p)}
                        onAddAnnotation={commitAnnotation}
                        onDeleteAnnotation={deleteAnnotation}
                        onContextMenuOpen={(x, y, text) => {
                          if (suppressCtxMenuRef.current) {
                            suppressCtxMenuRef.current = false;
                            return;
                          }
                          setCtxMenu({ x, y, text, page: p });
                        }}
                        onRequestText={(x, y) => setTextDraft({ page: p, x, y, value: '' })}
                        onSnapshotToast={showToast}
                        onPageTap={() => {
                          if (immersive) setChromeVisible((v) => !v);
                        }}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => goToPage(currentPage + (viewMode === 'dual' ? 2 : 1))}
                    disabled={currentPage >= numPages || (viewMode === 'dual' && dualPages.includes(numPages))}
                    aria-label="Next page"
                    className={`w-10 h-10 rounded-full border shadow-sm flex items-center justify-center disabled:opacity-30 shrink-0 ${barTone}`}
                  >
                    <Icon name="chevron_right" className="text-[22px]" />
                  </button>
                </div>
              )}
            </main>

            {/* Right-Side Vertical Page Scrubber & Scrollbar Rail (matching Stitch) */}
            {showToolbars && numPages > 0 && (
              <aside
                aria-label="Page scrubber"
                className={`w-7 shrink-0 border-l flex flex-col items-center justify-between py-2 gap-1 z-20 ${chromeTone}`}
              >
                <button
                  type="button"
                  onClick={() => goToPage(currentPage - 1)}
                  aria-label="Previous page"
                  className={`w-5 h-5 rounded inline-flex items-center justify-center ${mutedText} ${subtleHover}`}
                >
                  <Icon name="keyboard_arrow_up" className="text-[14px]" />
                </button>
                <div
                  ref={scrubberTrackRef}
                  role="slider"
                  aria-label="Document scroll position"
                  aria-valuemin={1}
                  aria-valuemax={numPages}
                  aria-valuenow={currentPage}
                  tabIndex={0}
                  onMouseDown={(e) => {
                    setScrubbing(true);
                    jumpByScrubberY(e.clientY);
                  }}
                  className={`flex-1 w-1.5 rounded-full relative cursor-pointer my-1 ${
                    isNight ? 'bg-[#35343E]' : 'bg-[#E2E5E9]'
                  }`}
                >
                  <div
                    className="w-1.5 h-12 rounded-full bg-[#6B7280] hover:bg-[#2563EB] transition-colors absolute left-0"
                    style={{ top: `${scrubberPct}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => goToPage(currentPage + 1)}
                  aria-label="Next page"
                  className={`w-5 h-5 rounded inline-flex items-center justify-center ${mutedText} ${subtleHover}`}
                >
                  <Icon name="keyboard_arrow_down" className="text-[14px]" />
                </button>
              </aside>
            )}

            {/* 4. Floating Sticky Bottom Pill Pair (matching Stitch) */}
            {showToolbars && numPages > 0 && (
              <div
                className={`pointer-events-none fixed bottom-3 z-30 flex items-center justify-between px-4 sm:px-6 ${
                  sidebarOpen ? 'left-12 md:left-[336px] right-7' : 'left-12 right-7'
                }`}
              >
                {/* Bottom-left: Page Navigation Pill */}
                <div className={`pointer-events-auto inline-flex items-center gap-1 px-2 py-1 rounded-full border shadow-md backdrop-blur-md ${isNight ? 'bg-[#1F1F28]/95 border-[#35343E] text-[#E4E1EE]' : isSepia ? 'bg-[#FDF8EF]/95 border-[#DFD2BE] text-[#3B2F2F]' : 'bg-white/95 border-[#E5E7EB] text-[#1B1B24]'}`}>
                  <button
                    type="button"
                    onClick={() => goToPage(currentPage - (viewMode === 'dual' ? 2 : 1))}
                    disabled={currentPage <= 1}
                    aria-label="Previous page"
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center disabled:opacity-30 ${mutedText} ${subtleHover}`}
                  >
                    <Icon name="chevron_left" className="text-[16px]" />
                  </button>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const p = parseInt(pageInput, 10);
                      if (!Number.isNaN(p)) goToPage(p);
                    }}
                    className="flex items-center gap-1 px-1"
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Current page"
                      value={pageInput}
                      onChange={(e) => setPageInput(e.target.value)}
                      onBlur={() => {
                        const p = parseInt(pageInput, 10);
                        if (!Number.isNaN(p)) goToPage(p);
                        else setPageInput(String(currentPage));
                      }}
                      className={`w-9 text-center rounded bg-transparent border border-transparent focus:border-[#2563EB] font-mono text-[12px] font-medium tabular-nums outline-none`}
                    />
                    <span className={`font-mono text-[12px] tabular-nums ${mutedText}`}>
                      / {numPages}
                    </span>
                  </form>
                  <button
                    type="button"
                    onClick={() => goToPage(currentPage + (viewMode === 'dual' ? 2 : 1))}
                    disabled={currentPage >= numPages}
                    aria-label="Next page"
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center disabled:opacity-30 ${mutedText} ${subtleHover}`}
                  >
                    <Icon name="chevron_right" className="text-[16px]" />
                  </button>
                </div>

                {/* Bottom-right: View Mode Icons + Zoom Slider + Fullscreen */}
                <div className={`pointer-events-auto inline-flex items-center gap-2 px-3 py-1 rounded-full border shadow-md backdrop-blur-md ${isNight ? 'bg-[#1F1F28]/95 border-[#35343E] text-[#E4E1EE]' : isSepia ? 'bg-[#FDF8EF]/95 border-[#DFD2BE] text-[#3B2F2F]' : 'bg-white/95 border-[#E5E7EB] text-[#1B1B24]'}`}>
                  <div className="flex items-center gap-0.5" role="group" aria-label="View mode">
                    {(
                      [
                        { id: 'single', icon: 'article', label: 'Single page view' },
                        { id: 'continuous', icon: 'view_agenda', label: 'Continuous scroll view' },
                        { id: 'dual', icon: 'chrome_reader_mode', label: 'Dual page view' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setViewMode(m.id)}
                        title={m.label}
                        aria-label={m.label}
                        aria-pressed={viewMode === m.id}
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors duration-100 ${
                          viewMode === m.id ? activeTint : `${mutedText} ${subtleHover}`
                        }`}
                      >
                        <Icon name={m.icon} className="text-[15px]" />
                      </button>
                    ))}
                  </div>

                  <div className={`h-4 w-px hidden sm:block ${dividerBg}`} aria-hidden="true" />

                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                      aria-label="Zoom out"
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center ${mutedText} ${subtleHover}`}
                    >
                      <Icon name="remove" className="text-[15px]" />
                    </button>
                    <input
                      type="range"
                      min={50}
                      max={350}
                      step={5}
                      value={Math.min(350, Math.max(50, zoomPercent))}
                      onChange={(e) => setZoom(Number(e.target.value) / 100)}
                      aria-label="Zoom percentage"
                      className="w-20 h-1 bg-[#E2E5E9] dark:bg-[#35343E] rounded-full appearance-none cursor-pointer accent-[#2563EB]"
                    />
                    <span className="font-mono text-[11.5px] tabular-nums w-10 text-center">
                      {zoomPercent}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.1).toFixed(2))))}
                      aria-label="Zoom in"
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center ${mutedText} ${subtleHover}`}
                    >
                      <Icon name="add" className="text-[15px]" />
                    </button>
                  </div>

                  <div className={`h-4 w-px ${dividerBg}`} aria-hidden="true" />

                  <button
                    type="button"
                    onClick={toggleImmersive}
                    title={immersive ? 'Exit full screen' : 'Full screen'}
                    aria-label="Toggle full screen"
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center ${mutedText} ${subtleHover}`}
                  >
                    <Icon name={immersive ? 'fullscreen_exit' : 'fullscreen'} className="text-[16px]" />
                  </button>
                </div>
              </div>
            )}

            {/* Toast Pill */}
            {toast && (
              <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full bg-[#2563EB] text-white text-[12px] font-semibold shadow-lg pointer-events-none">
                {toast}
              </div>
            )}

            {/* Floating exit button when immersive toolbar is hidden */}
            {immersive && !chromeVisible && (
              <button
                type="button"
                onClick={() => setChromeVisible(true)}
                className="fixed top-3 right-3 z-50 px-3 py-1.5 rounded-full bg-black/65 text-white text-[12px] font-semibold backdrop-blur-sm"
              >
                Show Toolbar
              </button>
            )}
          </>
        )}
      </div>

      {/* Add Text Box Modal */}
      {textDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className={`w-full max-w-sm rounded-xl border p-4 space-y-3 shadow-2xl ${menuPanelTone}`}>
            <h3 className="font-headline font-semibold text-sm">Add Text — Page {textDraft.page}</h3>
            <textarea
              rows={3}
              autoFocus
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              placeholder="Type text to stamp onto this page..."
              className="w-full rounded-lg border border-[#D1D5DB] dark:border-[#464555] bg-transparent p-2.5 text-sm outline-none focus:border-[#2563EB]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTextDraft(null)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${subtleHover}`}>
                Cancel
              </button>
              <button type="button" onClick={saveTextAnnotation} className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">
                Add Text
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comment / Sticky Note Modal */}
      {noteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className={`w-full max-w-sm rounded-xl border p-4 space-y-3 shadow-2xl ${menuPanelTone}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-semibold text-sm">Comment — Page {currentPage}</h3>
              <button type="button" onClick={() => setNoteModalOpen(false)} className={`w-7 h-7 rounded inline-flex items-center justify-center ${subtleHover}`}>
                <Icon name="close" className="text-[16px]" />
              </button>
            </div>
            <textarea
              rows={4}
              autoFocus
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write a formula reminder, question, or summary..."
              className="w-full rounded-lg border border-[#D1D5DB] dark:border-[#464555] bg-transparent p-2.5 text-sm outline-none focus:border-[#2563EB]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNoteModalOpen(false)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${subtleHover}`}>
                Cancel
              </button>
              <button type="button" onClick={addNote} className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">
                Save Comment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fill & Sign Modal */}
      {signModalOpen && (
        <SignaturePadModal
          tone={menuPanelTone}
          hover={subtleHover}
          onClose={() => setSignModalOpen(false)}
          onInsert={(dataUrl) => {
            commitAnnotation({
              id: `${Date.now()}-sig`,
              kind: 'signature',
              page: currentPage,
              x: 0.3,
              y: 0.72,
              w: 0.28,
              h: 0.1,
              dataUrl,
            });
            setSignModalOpen(false);
            showToast(`Signature placed on page ${currentPage}`);
          }}
        />
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setShortcutsOpen(false)}>
          <div className={`w-full max-w-sm rounded-xl border p-4 space-y-2.5 shadow-2xl ${menuPanelTone}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-headline font-semibold text-sm">Keyboard Shortcuts</h3>
              <button type="button" onClick={() => setShortcutsOpen(false)} className={`w-7 h-7 rounded inline-flex items-center justify-center ${subtleHover}`}>
                <Icon name="close" className="text-[16px]" />
              </button>
            </div>
            <div className="space-y-1.5 text-[12px]">
              <ShortcutRow k="Ctrl + Wheel" v="Smooth zoom in / out" />
              <ShortcutRow k="Ctrl + F" v="Find text in document" />
              <ShortcutRow k="Ctrl + Z / Y" v="Undo / Redo annotation" />
              <ShortcutRow k="← / →" v="Prev / Next page (Single & Dual)" />
              <ShortcutRow k="Esc" v="Close overlay or exit reader" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RailBtn({
  active,
  icon,
  label,
  badge,
  onClick,
  activeTint,
  muted,
  hover,
}: {
  active: boolean;
  icon: string;
  label: string;
  badge?: number;
  onClick: () => void;
  activeTint: string;
  muted: string;
  hover: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`relative inline-flex items-center justify-center w-9 h-9 rounded-md transition-colors duration-100 ${
        active ? activeTint : `${muted} ${hover}`
      }`}
    >
      <Icon name={icon} className="text-[18px]" />
      {badge && badge > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-3.5 px-1 rounded-full bg-[#2563EB] text-white text-[9px] font-bold flex items-center justify-center">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : null}
    </button>
  );
}

function MenuBtn({
  icon,
  label,
  onClick,
  hover,
  active,
  disabled,
  danger,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  hover: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-left disabled:opacity-35 transition-colors duration-100 ${
        danger ? 'text-rose-600 dark:text-rose-400' : ''
      } ${hover}`}
    >
      <Icon name={icon} className={`text-[15px] ${active ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'opacity-75'}`} />
      <span className={`flex-1 truncate ${active ? 'font-semibold text-[#2563EB] dark:text-[#60A5FA]' : ''}`}>
        {label}
      </span>
      {active && <Icon name="check" className="text-[14px] text-[#2563EB] dark:text-[#60A5FA]" />}
    </button>
  );
}

function InfoRow({ label, value, muted }: { label: string; value: string; muted: string }) {
  return (
    <div>
      <p className={`text-[10.5px] font-semibold uppercase tracking-wide ${muted}`}>{label}</p>
      <p className="font-medium break-words mt-0.5">{value}</p>
    </div>
  );
}

function ShortcutRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <kbd className="px-2 py-0.5 rounded bg-[#F1F3F5] dark:bg-[#2A2933] border border-[#E5E7EB] dark:border-[#464555] font-mono text-[11px]">
        {k}
      </kbd>
      <span className="opacity-85 text-right">{v}</span>
    </div>
  );
}

function SignaturePadModal({
  tone,
  hover,
  onClose,
  onInsert,
}: {
  tone: string;
  hover: string;
  onClose: () => void;
  onInsert: (dataUrl: string) => void;
}) {
  const padRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  const getPt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (e.currentTarget.width / Math.max(1, r.width)),
      y: (e.clientY - r.top) * (e.currentTarget.height / Math.max(1, r.height)),
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div className={`w-full max-w-md rounded-xl border p-4 space-y-3 shadow-2xl ${tone}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-headline font-semibold text-sm">Fill &amp; Sign — Draw Signature</h3>
          <button type="button" onClick={onClose} className={`w-7 h-7 rounded inline-flex items-center justify-center ${hover}`}>
            <Icon name="close" className="text-[16px]" />
          </button>
        </div>
        <canvas
          ref={padRef}
          width={420}
          height={150}
          className="w-full h-36 bg-white rounded-lg border border-dashed border-[#CBD5E1] touch-none cursor-crosshair"
          onPointerDown={(e) => {
            const ctx = padRef.current?.getContext('2d');
            if (!ctx) return;
            const pt = getPt(e);
            drawingRef.current = true;
            ctx.strokeStyle = '#1B1B24';
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y);
          }}
          onPointerMove={(e) => {
            if (!drawingRef.current) return;
            const ctx = padRef.current?.getContext('2d');
            if (!ctx) return;
            const pt = getPt(e);
            ctx.lineTo(pt.x, pt.y);
            ctx.stroke();
            if (!hasInk) setHasInk(true);
          }}
          onPointerUp={() => {
            drawingRef.current = false;
          }}
          onPointerLeave={() => {
            drawingRef.current = false;
          }}
        />
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              const c = padRef.current;
              c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
              setHasInk(false);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${hover}`}
          >
            Clear
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${hover}`}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasInk}
              onClick={() => {
                if (padRef.current) onInsert(padRef.current.toDataURL('image/png'));
              }}
              className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold disabled:opacity-40"
            >
              Insert Signature
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function OutlineList({
  nodes,
  onSelect,
  depth = 0,
}: {
  nodes: OutlineNode[];
  onSelect: (page: number) => void;
  depth?: number;
}) {
  return (
    <div className="space-y-0.5">
      {nodes.map((node, idx) => (
        <div key={`${node.title}-${idx}`}>
          <button
            type="button"
            onClick={() => onSelect(node.page)}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className="w-full flex items-center justify-between gap-2 py-1.5 pr-2 rounded-md text-left text-[12px] hover:bg-[#F1F3F5] dark:hover:bg-[#2A2933]"
          >
            <span className="truncate">{node.title}</span>
            <span className="font-mono text-[10.5px] opacity-60 shrink-0 tabular-nums">{node.page}</span>
          </button>
          {node.items.length > 0 && <OutlineList nodes={node.items} onSelect={onSelect} depth={depth + 1} />}
        </div>
      ))}
    </div>
  );
}

function PdfThumbnail({
  pdfDoc,
  pageNumber,
  active,
  bookmarked,
  onSelect,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  bookmarked: boolean;
  onSelect: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holderRef = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(pageNumber <= 12);

  useEffect(() => {
    if (visible || !holderRef.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px 0px' },
    );
    io.observe(holderRef.current);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const vp = page.getViewport({ scale: 0.24 });
        const canvas = canvasRef.current;
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        page.render({ canvasContext: ctx, viewport: vp }).promise.catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, visible]);

  return (
    <button
      ref={holderRef}
      type="button"
      onClick={onSelect}
      className={`p-1 rounded-lg border-2 transition-all relative ${
        active
          ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#2563EB]/25'
          : 'border-[#E5E7EB] dark:border-[#35343E] hover:border-[#2563EB]/50'
      }`}
    >
      <canvas ref={canvasRef} className="w-full h-auto min-h-[100px] rounded bg-white block" />
      <div className="flex items-center justify-center gap-1 mt-1 text-[10.5px] font-mono font-medium tabular-nums">
        <span>{pageNumber}</span>
        {bookmarked && <Icon name="bookmark" filled className="text-[11px] text-amber-500" />}
      </div>
    </button>
  );
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  scrollRoot: HTMLElement | null;
  pageNumber: number;
  pageAspect: number;
  zoom: number;
  fitMode: FitMode;
  rotation: number;
  viewportWidth: number;
  viewportHeight: number;
  readingTheme: ReadingTheme;
  searchQuery: string;
  tool: ToolMode;
  activeColor: string;
  highlightThickness: number;
  annotations: PdfAnnotation[];
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onDeleteAnnotation?: (id: string) => void;
  onContextMenuOpen?: (x: number, y: number, selectedText: string) => void;
  onRequestText: (x: number, y: number) => void;
  onSnapshotToast: (msg: string) => void;
  onPageTap: () => void;
}

function PdfPageCanvas({
  pdfDoc,
  scrollRoot,
  pageNumber,
  pageAspect,
  zoom,
  fitMode,
  rotation,
  viewportWidth,
  viewportHeight,
  readingTheme,
  searchQuery,
  tool,
  activeColor,
  highlightThickness,
  annotations,
  onAddAnnotation,
  onDeleteAnnotation,
  onContextMenuOpen,
  onRequestText,
  onSnapshotToast,
  onPageTap,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const drawPointsRef = useRef<{ x: number; y: number }[]>([]);

  const estWidth = Math.max(260, Math.min(920, viewportWidth)) * zoom;
  const estHeight = Math.round(estWidth * (rotation % 180 === 0 ? pageAspect : 1 / Math.max(0.4, pageAspect)));
  const [size, setSize] = useState({ width: Math.round(estWidth), height: estHeight });
  const [inView, setInView] = useState(pageNumber <= 4 || scrollRoot === null);
  const [draftBox, setDraftBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [draftPoints, setDraftPoints] = useState<{ x: number; y: number }[] | null>(null);

  // Lazy-render pages near viewport for buttery 60fps smooth scrolling on huge PDFs
  useEffect(() => {
    if (scrollRoot === null) {
      setInView(true);
      return;
    }
    if (!wrapperRef.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(entries.some((e) => e.isIntersecting));
      },
      { root: scrollRoot, rootMargin: '900px 0px' },
    );
    io.observe(wrapperRef.current);
    return () => io.disconnect();
  }, [scrollRoot]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    let textLayerTask: pdfjsLib.TextLayer | null = null;

    pdfDoc
      .getPage(pageNumber)
      .then(async (page: PDFPageProxy) => {
        if (cancelled || !canvasRef.current) return;
        const baseVp = page.getViewport({ scale: 1, rotation });
        const fitScale =
          fitMode === 'page'
            ? Math.min(
                Math.max(240, viewportWidth) / baseVp.width,
                Math.max(240, viewportHeight) / baseVp.height,
              )
            : Math.max(240, Math.min(920, viewportWidth)) / baseVp.width;
        const scale = Math.max(0.35, fitScale * zoom);
        const viewport = page.getViewport({ scale, rotation });

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setSize({ width: Math.floor(viewport.width), height: Math.floor(viewport.height) });

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;

        if (!cancelled && textLayerRef.current) {
          const textLayer = textLayerRef.current;
          textLayer.innerHTML = '';
          textLayer.style.setProperty('--scale-factor', String(viewport.scale));
          textLayer.style.setProperty('--total-scale-factor', String(viewport.scale));
          const textContent = await page.getTextContent();
          if (cancelled) return;

          textLayerTask = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textLayer,
            viewport,
          });
          await textLayerTask.render();
          if (cancelled) return;

          const q = searchQuery.trim().toLowerCase();
          if (q) {
            const spans = textLayer.querySelectorAll('span');
            spans.forEach((span) => {
              if (span.textContent && span.textContent.toLowerCase().includes(q)) {
                span.style.backgroundColor = 'rgba(255, 235, 59, 0.55)';
                span.style.borderRadius = '2px';
              }
            });
          }
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayerTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom, fitMode, rotation, viewportWidth, viewportHeight, inView]);

  // Highlight search matches in-place without re-rendering PDF canvas/TextLayer
  useEffect(() => {
    const textLayer = textLayerRef.current;
    if (!textLayer) return;
    const q = searchQuery.trim().toLowerCase();
    const spans = textLayer.querySelectorAll('span');
    spans.forEach((span) => {
      if (q && span.textContent && span.textContent.toLowerCase().includes(q)) {
        span.style.backgroundColor = 'rgba(255, 235, 59, 0.55)';
        span.style.borderRadius = '2px';
      } else {
        span.style.backgroundColor = '';
        span.style.borderRadius = '';
      }
    });
  }, [searchQuery, size.width, size.height]);

  const toNorm = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const captureSnapshot = async (x1: number, y1: number, x2: number, y2: number) => {
    const src = canvasRef.current;
    if (!src || src.width === 0 || src.height === 0) return;
    const lx = Math.max(0, Math.min(src.width - 1, Math.min(x1, x2) * src.width));
    const ly = Math.max(0, Math.min(src.height - 1, Math.min(y1, y2) * src.height));
    const sw = Math.max(10, Math.min(src.width - lx, Math.abs(x2 - x1) * src.width));
    const sh = Math.max(10, Math.min(src.height - ly, Math.abs(y2 - y1) * src.height));
    const out = document.createElement('canvas');
    out.width = Math.round(sw);
    out.height = Math.round(sh);
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(src, lx, ly, sw, sh, 0, 0, out.width, out.height);

    out.toBlob(async (blob) => {
      if (!blob) return;
      try {
        if (navigator.clipboard && 'ClipboardItem' in window) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          onSnapshotToast('Snapshot copied to clipboard');
          return;
        }
      } catch {
        // fallback to download
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `page-${pageNumber}-snapshot.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onSnapshotToast('Snapshot saved as PNG');
    }, 'image/png');
  };

  const isOverlayTool =
    tool === 'highlight' ||
    tool === 'underline' ||
    tool === 'strikethrough' ||
    tool === 'draw' ||
    tool === 'snapshot' ||
    tool === 'text';

  return (
    <div
      ref={wrapperRef}
      style={{ width: size.width, height: size.height }}
      className={`relative bg-white rounded-[4px] shadow-md border overflow-hidden shrink-0 ${
        readingTheme === 'night' ? 'border-[#35343E]' : 'border-[#E5E7EB]'
      } ${tool === 'select' ? 'select-text' : 'select-none'}`}
      onClick={onPageTap}
      onContextMenu={(e) => {
        e.preventDefault();
        const sel = window.getSelection()?.toString().trim() ?? '';
        onContextMenuOpen?.(e.clientX, e.clientY, sel);
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ filter: themeFilter(readingTheme) }}
        className="block w-full h-full"
      />

      {/* Text Selection & Search Highlights */}
      <div
        ref={textLayerRef}
        className="textLayer pdf-text-layer"
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          color: 'transparent',
          lineHeight: 1,
          pointerEvents: tool === 'select' ? 'auto' : 'none',
        }}
      />

      {/* Saved Annotations Overlay */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1 1" preserveAspectRatio="none">
        {annotations.map((ann) => {
          if (ann.kind === 'highlight') {
            if (ann.points && ann.points.length > 1) {
              return (
                <path
                  key={ann.id}
                  d={buildSmoothSvgPath(ann.points)}
                  fill="none"
                  stroke={ann.color}
                  strokeWidth={ann.strokeWidth ?? 0.022}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.42}
                  style={{ mixBlendMode: 'multiply' }}
                />
              );
            }
            return (
              <rect
                key={ann.id}
                x={Math.min(ann.x1, ann.x2)}
                y={Math.min(ann.y1, ann.y2)}
                width={Math.max(0.01, Math.abs(ann.x2 - ann.x1))}
                height={Math.max(0.016, Math.abs(ann.y2 - ann.y1))}
                fill={ann.color}
                fillOpacity={0.38}
              />
            );
          }
          if (ann.kind === 'underline' || ann.kind === 'strikethrough') {
            return (
              <line
                key={ann.id}
                x1={ann.x1}
                y1={ann.kind === 'underline' ? Math.max(ann.y1, ann.y2) : (ann.y1 + ann.y2) / 2}
                x2={ann.x2}
                y2={ann.kind === 'underline' ? Math.max(ann.y1, ann.y2) : (ann.y1 + ann.y2) / 2}
                stroke={ann.kind === 'underline' ? '#2563EB' : '#A31616'}
                strokeWidth={0.004}
                strokeLinecap="round"
              />
            );
          }
          if (ann.kind === 'draw' && ann.points.length > 1) {
            return (
              <path
                key={ann.id}
                d={buildSmoothSvgPath(ann.points)}
                fill="none"
                stroke={ann.color}
                strokeWidth={0.004}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          }
          return null;
        })}

        {draftPoints && draftPoints.length > 1 && tool === 'highlight' && (
          <path
            d={buildSmoothSvgPath(draftPoints)}
            fill="none"
            stroke={activeColor}
            strokeWidth={highlightThickness}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={0.42}
            style={{ mixBlendMode: 'multiply' }}
          />
        )}
        {draftBox && tool === 'snapshot' && (
          <rect
            x={Math.min(draftBox.x1, draftBox.x2)}
            y={Math.min(draftBox.y1, draftBox.y2)}
            width={Math.abs(draftBox.x2 - draftBox.x1)}
            height={Math.abs(draftBox.y2 - draftBox.y1)}
            fill="#2563EB"
            fillOpacity={0.14}
            stroke="#2563EB"
            strokeWidth={0.003}
            strokeDasharray="0.01 0.006"
          />
        )}
        {draftPoints && draftPoints.length > 1 && tool === 'draw' && (
          <path
            d={buildSmoothSvgPath(draftPoints)}
            fill="none"
            stroke={activeColor}
            strokeWidth={0.004}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {/* Placed Text Boxes & Signatures (hover delete button + readable in Night mode) */}
      {annotations.map((ann) => {
        if (ann.kind === 'text') {
          return (
            <div
              key={ann.id}
              data-annot-box="true"
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                color: ann.color,
              }}
              className="group absolute z-[3] max-w-[60%] text-[13px] font-semibold leading-snug bg-white/90 px-2 py-0.5 rounded shadow-sm border border-[#E5E7EB] pr-5"
            >
              <span>{ann.text}</span>
              {onDeleteAnnotation && (
                <button
                  type="button"
                  title="Delete text"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  }}
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] font-bold opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center justify-center shadow"
                >
                  ×
                </button>
              )}
            </div>
          );
        }
        if (ann.kind === 'signature') {
          return (
            <div
              key={ann.id}
              data-annot-box="true"
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${ann.w * 100}%`,
                height: `${ann.h * 100}%`,
              }}
              className="group absolute z-[3] bg-white/85 rounded p-0.5 border border-transparent hover:border-[#2563EB]/50"
            >
              <img
                src={ann.dataUrl}
                alt="Signature"
                className="w-full h-full object-contain pointer-events-none"
              />
              {onDeleteAnnotation && (
                <button
                  type="button"
                  title="Delete signature"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  }}
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] font-bold opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center shadow"
                >
                  ×
                </button>
              )}
            </div>
          );
        }
        return null;
      })}

      {/* Interactive Tool Capture Overlay */}
      {isOverlayTool && (
        <div
          className="absolute inset-0 cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            const pt = toNorm(e);
            if (tool === 'text') {
              onRequestText(pt.x, pt.y);
              return;
            }
            if (tool === 'draw' || tool === 'highlight') {
              drawPointsRef.current = [pt];
              setDraftPoints([pt]);
              return;
            }
            dragStartRef.current = pt;
            setDraftBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
          }}
          onPointerMove={(e) => {
            if (e.buttons !== 1 && e.pointerType === 'mouse') {
              if (drawPointsRef.current.length > 0) {
                drawPointsRef.current = [];
                setDraftPoints(null);
              }
              if (dragStartRef.current) {
                dragStartRef.current = null;
                setDraftBox(null);
              }
              return;
            }
            const pt = toNorm(e);
            if ((tool === 'draw' || tool === 'highlight') && drawPointsRef.current.length > 0) {
              const prev = drawPointsRef.current[drawPointsRef.current.length - 1];
              const nextPt = stabilizeBrushPoint(prev, pt, tool === 'highlight');
              if (Math.hypot(nextPt.x - prev.x, nextPt.y - prev.y) >= 0.003) {
                drawPointsRef.current.push(nextPt);
                setDraftPoints([...drawPointsRef.current]);
              }
              return;
            }
            if (!dragStartRef.current) return;
            setDraftBox({
              x1: dragStartRef.current.x,
              y1: dragStartRef.current.y,
              x2: pt.x,
              y2: pt.y,
            });
          }}
          onPointerUp={(e) => {
            try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
            const pt = toNorm(e);
            if ((tool === 'draw' || tool === 'highlight') && drawPointsRef.current.length > 0) {
              const pts = [...drawPointsRef.current];
              drawPointsRef.current = [];
              setDraftPoints(null);
              if (pts.length > 1) {
                if (tool === 'highlight') {
                  onAddAnnotation({
                    id: `${Date.now()}-${Math.random()}`,
                    kind: 'highlight',
                    page: pageNumber,
                    color: activeColor,
                    x1: pts[0].x,
                    y1: pts[0].y,
                    x2: pts[pts.length - 1].x,
                    y2: pts[pts.length - 1].y,
                    points: pts,
                    strokeWidth: highlightThickness,
                  });
                } else {
                  onAddAnnotation({
                    id: `${Date.now()}-${Math.random()}`,
                    kind: 'draw',
                    page: pageNumber,
                    color: activeColor,
                    points: pts,
                  });
                }
              }
              return;
            }
            if (!dragStartRef.current) return;
            const start = dragStartRef.current;
            dragStartRef.current = null;
            setDraftBox(null);
            if (Math.hypot(pt.x - start.x, pt.y - start.y) <= 0.015) return;
            if (tool === 'snapshot') {
              void captureSnapshot(start.x, start.y, pt.x, pt.y);
              return;
            }
            if (tool === 'highlight' || tool === 'underline' || tool === 'strikethrough') {
              onAddAnnotation({
                id: `${Date.now()}-${Math.random()}`,
                kind: tool,
                page: pageNumber,
                color: activeColor,
                x1: start.x,
                y1: start.y,
                x2: pt.x,
                y2: pt.y,
              });
            }
          }}
          onPointerCancel={() => {
            drawPointsRef.current = [];
            dragStartRef.current = null;
            setDraftPoints(null);
            setDraftBox(null);
          }}
        />
      )}
    </div>
  );
}
