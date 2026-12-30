import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Icon } from './Icons';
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

type ReadingTheme = 'light' | 'night' | 'sepia';
type ViewMode = 'vertical' | 'horizontal';
type SidebarTab = 'thumbnails' | 'outline' | 'bookmarks' | 'notes';
type AnnotationTool = 'none' | 'highlight' | 'underline' | 'strikethrough';
type FitMode = 'width' | 'page';

interface StrokeAnnotation {
  id: string;
  page: number;
  tool: Exclude<AnnotationTool, 'none'>;
  color: string;
  /** Normalized 0..1 coordinates relative to page box */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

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

const HIGHLIGHT_COLORS = [
  { id: 'yellow', label: 'Amber', hex: '#FDE68A' },
  { id: 'mint', label: 'Mint', hex: '#A7F3D0' },
  { id: 'sky', label: 'Sky', hex: '#BAE6FD' },
  { id: 'rose', label: 'Rose', hex: '#FECDD3' },
];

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

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function themeFilter(theme: ReadingTheme): string {
  switch (theme) {
    case 'night':
      return 'invert(0.92) hue-rotate(180deg) contrast(0.92) brightness(0.92)';
    case 'sepia':
      return 'sepia(0.38) contrast(0.96) brightness(0.98)';
    default:
      return 'none';
  }
}

function themeCanvasBg(theme: ReadingTheme): string {
  switch (theme) {
    case 'night':
      return '#050505';
    case 'sepia':
      return '#F4ECE1';
    default:
      return '#F1F5F9';
  }
}

export function PdfViewerModal({ title, embedUrl, externalUrl, onClose }: PdfViewerModalProps) {
  const docId = externalUrl || embedUrl;
  const pageKey = useMemo(() => storageKey('page', docId), [docId]);
  const bookmarkKey = useMemo(() => storageKey('bookmarks', docId), [docId]);
  const noteKey = useMemo(() => storageKey('notes', docId), [docId]);
  const annotKey = useMemo(() => storageKey('annots', docId), [docId]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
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
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [useIframeFallback, setUseIframeFallback] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [resumedToast, setResumedToast] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1.1);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [rotation, setRotation] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('vertical');
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>('light');
  const [immersive, setImmersive] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('thumbnails');
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const pageTextCache = useRef<Map<number, string>>(new Map());

  // Annotations, bookmarks & notes
  const [bookmarks, setBookmarks] = useState<number[]>(() => readJson(bookmarkKey, []));
  const [pinned, setPinned] = useState<boolean>(() => isFilePinned(externalUrl || embedUrl));
  const [notes, setNotes] = useState<StickyNote[]>(() => readJson(noteKey, []));
  const [annotations, setAnnotations] = useState<StrokeAnnotation[]>(() => readJson(annotKey, []));
  const [annotBarOpen, setAnnotBarOpen] = useState(false);
  const [annotTool, setAnnotTool] = useState<AnnotationTool>('none');
  const [annotColor, setAnnotColor] = useState(HIGHLIGHT_COLORS[0].hex);

  // Sticky note composer
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  // Close internal PDF reader overlays on mobile Back before closing the reader itself
  const hasInternalOverlay =
    moreMenuOpen || noteModalOpen || searchOpen || annotBarOpen || sidebarOpen;
  useBackHandler(hasInternalOverlay, () => {
    if (moreMenuOpen) setMoreMenuOpen(false);
    else if (noteModalOpen) setNoteModalOpen(false);
    else if (searchOpen) setSearchOpen(false);
    else if (annotBarOpen) {
      setAnnotBarOpen(false);
      setAnnotTool('none');
    } else if (sidebarOpen) {
      setSidebarOpen(false);
    }
  });

  // Native text selection quick actions
  const [selectedText, setSelectedText] = useState('');

  // Track container width for Fit to Width / Fit to Page
  const [viewportSize, setViewportSize] = useState({ width: 800, height: 600 });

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
  }, [sidebarOpen, immersive, loading]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  // Load PDF document with progress
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadProgress(0);
    setUseIframeFallback(false);
    pageTextCache.current.clear();

    // Extract Google Drive ID from either embedUrl or externalUrl
    const driveMatch =
      embedUrl.match(/\/proxy-drive-pdf\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      (externalUrl || '').match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      (externalUrl || '').match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      embedUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    const driveId = driveMatch ? driveMatch[1] : null;
    const hasDesktopPdfIpc = typeof window !== 'undefined' && typeof window.btecDesktop?.fetchPdfBytes === 'function';

    // On Web (no desktop IPC / proxy), Google Drive preview links block direct CORS fetch in pdfjs
    if (/^https:\/\/(drive|docs)\.google\.com\//i.test(embedUrl) && !hasDesktopPdfIpc) {
      setPdfDoc(null);
      setNumPages(0);
      setUseIframeFallback(true);
      setLoading(false);
      return;
    }

    let activeTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    const abortCtrl = new AbortController();

    const loadPdf = async (): Promise<PDFDocumentProxy> => {
      // 1. Best path on Windows Desktop: fetch raw PDF bytes in Electron main process (zero CORS, handles Drive virus-scan forms)
      if (hasDesktopPdfIpc && (driveId || /^https?:\/\//i.test(embedUrl) || /^https?:\/\//i.test(externalUrl))) {
        if (!cancelled) setLoadProgress(20);
        const ipcTarget = driveId
          ? `https://drive.google.com/file/d/${driveId}/view`
          : embedUrl;
        try {
          const ipcRes = await window.btecDesktop!.fetchPdfBytes!({ url: ipcTarget });
          if (ipcRes?.ok && ipcRes.bytes && ipcRes.bytes.byteLength > 0) {
            if (!cancelled) setLoadProgress(100);
            const data = ipcRes.bytes instanceof Uint8Array ? ipcRes.bytes : new Uint8Array(ipcRes.bytes);
            activeTask = pdfjsLib.getDocument({ data });
            return activeTask.promise;
          }
          console.warn('Desktop IPC fetchPdfBytes failed, trying proxy fetch:', ipcRes?.error);
        } catch (ipcErr) {
          console.warn('Desktop IPC fetchPdfBytes threw, trying proxy fetch:', ipcErr);
        }
      }

      // 2. Local CORS-free proxy stream (even if embedUrl was a stale drive.google.com/.../preview link)
      const proxyFetchUrl = embedUrl.includes('/proxy-drive-pdf')
        ? embedUrl
        : driveId && hasDesktopPdfIpc
          ? `${window.location.origin}/proxy-drive-pdf?id=${encodeURIComponent(driveId)}`
          : null;
      if (proxyFetchUrl) {
        const res = await fetch(proxyFetchUrl, { signal: abortCtrl.signal });
        if (!res.ok) {
          throw new Error(`Proxy HTTP ${res.status}`);
        }
        const total = Number(res.headers.get('content-length') || 0);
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
              if (total > 0 && !cancelled) {
                setLoadProgress(Math.min(99, Math.round((received / total) * 100)));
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
        }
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
          if (progress.total && progress.total > 0 && !cancelled) {
            setLoadProgress(Math.min(100, Math.round((progress.loaded / progress.total) * 100)));
          }
        };
      }
      return activeTask.promise;
    };

    loadPdf()
      .then(async (doc) => {
        if (cancelled) {
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        saveCachedPageCount(docId, doc.numPages);

        // Restore last read page
        const saved = readJson<number>(pageKey, 1);
        const startPage = Math.max(1, Math.min(doc.numPages, saved || 1));
        setCurrentPage(startPage);
        setPageInput(String(startPage));
        if (startPage > 1) {
          setResumedToast(`Resumed from page ${startPage}`);
          window.setTimeout(() => setResumedToast(null), 2600);
        }

        // Load PDF Table of Contents / Outline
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
                    if (dest && dest[0]) {
                      pageNum = (await doc.getPageIndex(dest[0])) + 1;
                    }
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
          // Outline optional
        }

        setLoading(false);
        if (startPage > 1) {
          window.setTimeout(() => {
            pageRefs.current.get(startPage)?.scrollIntoView({ behavior: 'auto', block: 'start' });
          }, 120);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Built-in pdfjs reader failed, falling back to iframe:', err);
        setUseIframeFallback(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
      abortCtrl.abort();
      activeTask?.destroy().catch(() => undefined);
    };
  }, [embedUrl, externalUrl, pageKey]);

  // Persist state only after loading completes so page 1 never overwrites saved page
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
    writeJson(annotKey, annotations);
  }, [annotations, annotKey]);

  // Keep page input synced
  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        setChromeVisible(true);
      } else if (e.key === 'Escape') {
        if (moreMenuOpen) setMoreMenuOpen(false);
        else if (noteModalOpen) setNoteModalOpen(false);
        else if (immersive) {
          setImmersive(false);
          setChromeVisible(true);
          document.exitFullscreen?.().catch(() => undefined);
        } else {
          onClose();
        }
      } else if (viewMode === 'horizontal' && !searchOpen && !noteModalOpen) {
        if (e.key === 'ArrowRight') setCurrentPage((p) => Math.min(numPages, p + 1));
        if (e.key === 'ArrowLeft') setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [immersive, moreMenuOpen, noteModalOpen, numPages, onClose, searchOpen, viewMode]);

  // PC Ctrl + Mouse Wheel (and trackpad pinch) zoom in/out with cursor-centered scroll
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el || useIframeFallback || loading) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();

      // Normalize deltaY for both mouse wheel ticks and smooth trackpad pinch
      const delta = -Math.sign(e.deltaY) * Math.min(0.2, Math.max(0.08, Math.abs(e.deltaY) * 0.002));
      if (delta === 0) return;

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left + el.scrollLeft;
      const cursorY = e.clientY - rect.top + el.scrollTop;

      setZoom((prevZoom) => {
        const nextZoom = Math.max(0.6, Math.min(3.5, Number((prevZoom + delta).toFixed(2))));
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
  }, [useIframeFallback, loading]);

  // Track native text selection for Copy & quick Search
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection()?.toString().trim() ?? '';
      setSelectedText(sel.length > 0 && sel.length < 300 ? sel : '');
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(numPages || 1, Math.round(page)));
      setCurrentPage(clamped);
      if (viewMode === 'vertical') {
        window.requestAnimationFrame(() => {
          pageRefs.current.get(clamped)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    },
    [numPages, viewMode],
  );

  // Detect active page while scrolling vertically
  useEffect(() => {
    if (viewMode !== 'vertical' || numPages === 0) return;
    const root = scrollAreaRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage = currentPage;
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
        if (bestRatio > 0) setCurrentPage(bestPage);
      },
      { root, threshold: [0.25, 0.5, 0.75] },
    );
    pageRefs.current.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [viewMode, numPages, currentPage, loading]);

  // Search text across all pages
  const runSearch = useCallback(
    async (query: string) => {
      const q = query.trim().toLowerCase();
      if (!pdfDoc || !q) {
        setSearchMatches([]);
        setActiveMatchIdx(0);
        return;
      }
      setSearching(true);
      const matches: SearchMatch[] = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        let text = pageTextCache.current.get(p);
        if (text === undefined) {
          try {
            const page = await pdfDoc.getPage(p);
            const content = await page.getTextContent();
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
          const snippetStart = Math.max(0, idx - 24);
          const snippetEnd = Math.min(text.length, idx + q.length + 24);
          matches.push({
            page: p,
            snippet: text.slice(snippetStart, snippetEnd),
            indexInPage: idx,
          });
          start = idx + q.length;
          idx = lower.indexOf(q, start);
        }
      }
      setSearchMatches(matches);
      setActiveMatchIdx(0);
      setSearching(false);
      if (matches.length > 0) {
        goToPage(matches[0].page);
      }
    },
    [pdfDoc, goToPage],
  );

  const cycleMatch = (dir: 1 | -1) => {
    if (searchMatches.length === 0) return;
    const next = (activeMatchIdx + dir + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(next);
    goToPage(searchMatches[next].page);
  };

  // Centroid-locked pinch-to-zoom on touch screens
  const handleTouchStart = (e: React.TouchEvent) => {
    const scroller = scrollAreaRef.current;
    if (e.touches.length === 2 && scroller) {
      const rect = scroller.getBoundingClientRect();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
      pinchStartRef.current = {
        dist: Math.hypot(dx, dy),
        zoom,
        midX,
        midY,
        scrollLeft: scroller.scrollLeft,
        scrollTop: scroller.scrollTop,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const scroller = scrollAreaRef.current;
    if (e.touches.length === 2 && pinchStartRef.current && scroller) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const start = pinchStartRef.current;
      const nextZoom = Math.min(3.5, Math.max(0.6, Number((start.zoom * (dist / Math.max(1, start.dist))).toFixed(2))));
      const ratio = nextZoom / Math.max(0.1, start.zoom);
      setZoom(nextZoom);
      window.requestAnimationFrame(() => {
        scroller.scrollLeft = (start.scrollLeft + start.midX) * ratio - start.midX;
        scroller.scrollTop = (start.scrollTop + start.midY) * ratio - start.midY;
      });
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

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
    if (next) {
      containerRef.current?.requestFullscreen?.().catch(() => undefined);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    }
  };

  const handleDownload = async () => {
    setMoreMenuOpen(false);
    const fileName = `${title.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'document'}.pdf`;

    if (typeof window !== 'undefined' && window.btecDesktop?.downloadFile) {
      showToast('Choose where to save PDF...');
      const res = await window.btecDesktop.downloadFile({
        url: externalUrl || embedUrl,
        fileName,
      });
      if (res.ok) {
        showToast(`Saved ${res.fileName || fileName}`);
      } else if (!res.canceled) {
        showToast(res.error || 'Download failed.');
      }
      return;
    }

    const driveMatch =
      (externalUrl || embedUrl).match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      (externalUrl || embedUrl).match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    const downloadHref = driveMatch
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveMatch[1])}&export=download&confirm=t`
      : embedUrl;

    try {
      const a = document.createElement('a');
      a.href = downloadHref;
      a.download = fileName;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Downloading PDF for offline reading...');
    } catch {
      showToast('Could not start download.');
    }
  };

  const handlePrint = () => {
    setMoreMenuOpen(false);
    const w = window.open(embedUrl, '_blank', 'noopener,noreferrer');
    if (w) {
      w.addEventListener('load', () => w.print(), { once: true });
      showToast('Opening print preview...');
    } else {
      window.print();
    }
  };

  const handleShare = async () => {
    setMoreMenuOpen(false);
    const shareUrl = externalUrl || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title} — BTEC NOTEBOOK`, url: shareUrl });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copied to clipboard');
    } catch {
      showToast('Could not copy link');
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
    showToast(`Note saved to page ${currentPage}`);
  };

  const isBookmarked = bookmarks.includes(currentPage);
  const pageNotesCount = notes.filter((n) => n.page === currentPage).length;

  const isDarkSurface = readingTheme === 'night';
  const showToolbars = !immersive || chromeVisible;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 w-screen h-screen flex flex-col p-0 m-0 bg-black"
    >
      <div
        className={`flex-1 w-full h-full flex flex-col overflow-hidden rounded-none border-0 ${
          isDarkSurface ? 'bg-[#0A0A0A] text-white' : readingTheme === 'sepia' ? 'bg-[#F8F1E7] text-[#3B2F2F]' : 'bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-white'
        }`}
      >
        {/* Top Bar (Clean) */}
        {showToolbars && (
          <header className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#E2E8F0] dark:border-[#262626] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F1F5F9] dark:bg-[#1A1A1A] hover:bg-[#E2E8F0] dark:hover:bg-[#262626] transition-colors shrink-0"
              >
                <Icon name="arrow_back" className="text-[20px]" />
              </button>
              <div className="min-w-0">
                <h2 className="font-headline font-bold text-sm truncate">{title}</h2>
                {numPages > 0 && (
                  <p className="text-[11px] font-mono text-[#64748B] dark:text-[#A3A3A3]">
                    Page {currentPage} / {numPages} • {Math.round(zoom * 100)}%
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 relative">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                }}
                aria-label="Find in document"
                title="Find in document (Ctrl+F)"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                  searchOpen
                    ? 'bg-primary text-white'
                    : 'hover:bg-[#F1F5F9] dark:hover:bg-[#1A1A1A]'
                }`}
              >
                <Icon name="search" className="text-[20px]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const res = togglePinnedFile({
                    title,
                    subjectCode: 'PDF',
                    platform: 'Drive',
                    url: externalUrl || embedUrl,
                    embedUrl,
                    category: 'Pinned PDF',
                  });
                  setPinned(res.pinned);
                  showToast(res.pinned ? 'Pinned to Saved' : 'Removed from Saved');
                }}
                aria-label={pinned ? 'Unpin PDF' : 'Pin PDF'}
                title={pinned ? 'Unpin from Saved' : 'Pin to Saved'}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                  pinned
                    ? 'text-primary bg-primary/10'
                    : 'hover:bg-[#F1F5F9] dark:hover:bg-[#1A1A1A]'
                }`}
              >
                <Icon name="push_pin" filled={pinned} className="text-[19px]" />
              </button>

              <button
                type="button"
                onClick={toggleBookmark}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
                title="Bookmark current page"
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                  isBookmarked
                    ? 'text-amber-500 bg-amber-500/10'
                    : 'hover:bg-[#F1F5F9] dark:hover:bg-[#1A1A1A]'
                }`}
              >
                <Icon name={isBookmarked ? 'bookmark' : 'bookmark_border'} filled={isBookmarked} className="text-[20px]" />
              </button>

              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-label="More actions"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-[#F1F5F9] dark:hover:bg-[#1A1A1A] transition-colors"
              >
                <Icon name="more_vert" className="text-[20px]" />
              </button>

              {moreMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMoreMenuOpen(false)} />
                  <div className="absolute right-0 top-11 z-20 w-56 rounded-2xl bg-white dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#262626] shadow-xl py-1.5 text-sm">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F]"
                    >
                      <Icon name="download" className="text-[18px] text-primary" />
                      <span>Download for Offline</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F]"
                    >
                      <Icon name="print" className="text-[18px]" />
                      <span>Print PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShare}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F]"
                    >
                      <Icon name="share" className="text-[18px]" />
                      <span>Share link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        openReportPdf({
                          title,
                          url: externalUrl || embedUrl,
                          subjectCode: 'PDF',
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F] text-amber-600 dark:text-amber-400"
                    >
                      <Icon name="flag" className="text-[18px]" />
                      <span>Report PDF / Suggest Fix</span>
                    </button>
                    <div className="my-1 border-t border-[#E2E8F0] dark:border-[#262626]" />
                    <a
                      href={externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMoreMenuOpen(false)}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F] text-primary dark:text-blue-400"
                    >
                      <Icon name="open_in_new" className="text-[18px]" />
                      <span>Open in Google Drive</span>
                    </a>
                  </div>
                </>
              )}
            </div>
          </header>
        )}

        {/* Secondary Controls Toolbar */}
        {showToolbars && !useIframeFallback && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#262626] overflow-x-auto no-scrollbar shrink-0 bg-[#F8FAFC] dark:bg-[#0F0F0F]">
            {/* Sidebar toggle */}
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              title="Thumbnails, Outline & Bookmarks"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                sidebarOpen
                  ? 'bg-primary text-white'
                  : 'bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626]'
              }`}
            >
              <Icon name="dock_to_right" className="text-[16px]" />
              <span className="hidden md:inline">Panel</span>
            </button>

            <div className="w-px h-5 bg-[#E2E8F0] dark:bg-[#262626] mx-0.5 shrink-0" />

            {/* Zoom & Fit controls */}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0"
            >
              <Icon name="remove" className="text-[16px]" />
            </button>
            <span className="text-xs font-mono font-semibold w-11 text-center shrink-0">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0"
            >
              <Icon name="add" className="text-[16px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next: FitMode = fitMode === 'width' ? 'page' : 'width';
                setFitMode(next);
                setZoom(next === 'width' ? 1.0 : 0.82);
              }}
              title={fitMode === 'width' ? 'Switch to Fit Page' : 'Switch to Fit Width'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0"
            >
              <Icon name={fitMode === 'width' ? 'fit_screen' : 'aspect_ratio'} className="text-[16px]" />
              <span className="hidden lg:inline">{fitMode === 'width' ? 'Fit Width' : 'Fit Page'}</span>
            </button>

            <div className="w-px h-5 bg-[#E2E8F0] dark:bg-[#262626] mx-0.5 shrink-0" />

            {/* View mode: Vertical Scroll vs Horizontal Page Flip */}
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'vertical' ? 'horizontal' : 'vertical'))}
              title="Toggle vertical scroll / horizontal page flip"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0"
            >
              <Icon name={viewMode === 'vertical' ? 'view_agenda' : 'auto_stories'} className="text-[16px]" />
              <span className="hidden sm:inline">{viewMode === 'vertical' ? 'Scroll' : 'Flip'}</span>
            </button>

            {/* 90° Rotation */}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="Rotate 90°"
              aria-label="Rotate page 90 degrees"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0"
            >
              <Icon name="rotate_right" className="text-[17px]" />
            </button>

            {/* Reading Theme switcher */}
            <div className="inline-flex items-center rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] p-0.5 shrink-0">
              {(['light', 'sepia', 'night'] as ReadingTheme[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setReadingTheme(mode)}
                  title={`${mode[0].toUpperCase() + mode.slice(1)} reading theme`}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                    readingTheme === mode
                      ? 'bg-primary text-white'
                      : 'text-[#64748B] dark:text-[#A3A3A3]'
                  }`}
                >
                  {mode === 'night' ? 'Dark' : mode}
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-[#E2E8F0] dark:bg-[#262626] mx-0.5 shrink-0" />

            {/* Annotation Toolbar Toggle */}
            <button
              type="button"
              onClick={() => {
                setAnnotBarOpen((v) => !v);
                if (annotBarOpen) setAnnotTool('none');
              }}
              title="Annotate PDF"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                annotBarOpen
                  ? 'bg-amber-400/25 text-amber-800 dark:text-amber-300 border border-amber-400/50'
                  : 'bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626]'
              }`}
            >
              <Icon name="edit" className="text-[16px]" />
              <span className="hidden sm:inline">Annotate</span>
            </button>

            {/* Sticky Note button */}
            <button
              type="button"
              onClick={() => setNoteModalOpen(true)}
              title="Add sticky note to page"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0"
            >
              <Icon name="sticky_note_2" className="text-[16px] text-teal-600 dark:text-teal-400" />
              <span className="hidden sm:inline">Note{pageNotesCount > 0 ? ` (${pageNotesCount})` : ''}</span>
            </button>

            {/* Full Screen / Immersive toggle */}
            <button
              type="button"
              onClick={toggleImmersive}
              title={immersive ? 'Exit full screen' : 'Full screen immersive mode'}
              aria-label="Toggle full screen"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shrink-0 ml-auto"
            >
              <Icon name={immersive ? 'fullscreen_exit' : 'fullscreen'} className="text-[18px]" />
            </button>
          </div>
        )}

        {/* Collapsible Find in Document Bar */}
        {showToolbars && searchOpen && !useIframeFallback && (
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[#E2E8F0] dark:border-[#262626] bg-white dark:bg-[#0D0D0D] shrink-0">
            <Icon name="search" className="text-[18px] text-[#64748B]" />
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
              placeholder="Find text in PDF..."
              className="flex-1 min-w-0 bg-transparent text-sm outline-none"
            />
            <button
              type="button"
              onClick={() => void runSearch(searchQuery)}
              className="px-2.5 py-1 rounded-lg bg-primary text-white text-xs font-semibold shrink-0"
            >
              {searching ? '...' : 'Find'}
            </button>
            <span className="text-xs font-mono text-[#64748B] shrink-0">
              {searchMatches.length > 0 ? `${activeMatchIdx + 1}/${searchMatches.length}` : '0'}
            </span>
            <button
              type="button"
              onClick={() => cycleMatch(-1)}
              disabled={searchMatches.length === 0}
              aria-label="Previous match"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F] disabled:opacity-40"
            >
              <Icon name="keyboard_arrow_up" className="text-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => cycleMatch(1)}
              disabled={searchMatches.length === 0}
              aria-label="Next match"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F] disabled:opacity-40"
            >
              <Icon name="keyboard_arrow_down" className="text-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
                setSearchMatches([]);
              }}
              aria-label="Close search"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F]"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        )}

        {/* Collapsible Annotation Toolbar */}
        {showToolbars && annotBarOpen && !useIframeFallback && (
          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#262626] bg-amber-50/70 dark:bg-[#14120B] overflow-x-auto no-scrollbar shrink-0">
            <span className="text-[11px] font-semibold text-[#64748B] shrink-0">Draw on page:</span>
            {(
              [
                { id: 'highlight', label: 'Highlight', icon: 'ink_highlighter' },
                { id: 'underline', label: 'Underline', icon: 'format_underlined' },
                { id: 'strikethrough', label: 'Strike', icon: 'strikethrough_s' },
                { id: 'none', label: 'Select text', icon: 'ads_click' },
              ] as const
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => setAnnotTool(tool.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                  annotTool === tool.id
                    ? 'bg-primary text-white'
                    : 'bg-white dark:bg-[#1F1F1F] border border-[#E2E8F0] dark:border-[#2E2E2E]'
                }`}
              >
                <Icon name={tool.icon} className="text-[15px]" />
                <span>{tool.label}</span>
              </button>
            ))}

            <div className="flex items-center gap-1 ml-1 shrink-0">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setAnnotColor(c.hex)}
                  aria-label={c.label}
                  className={`w-5 h-5 rounded-full border-2 ${
                    annotColor === c.hex ? 'border-primary scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setAnnotations((prev) => prev.filter((a) => a.page !== currentPage));
                showToast(`Cleared annotations on page ${currentPage}`);
              }}
              className="ml-auto px-2.5 py-1 rounded-full text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 shrink-0"
            >
              Clear page
            </button>
          </div>
        )}

        {/* Native Text Selection quick actions pill */}
        {selectedText && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-primary/10 border-b border-primary/20 text-xs shrink-0">
            <span className="truncate font-medium">Selected: “{selectedText}”</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(selectedText);
                    showToast('Copied selected text');
                  } catch {
                    showToast('Copy failed');
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-primary text-white font-semibold"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery(selectedText);
                  setSearchOpen(true);
                  void runSearch(selectedText);
                }}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-[#1F1F1F] border border-[#E2E8F0] dark:border-[#333] font-semibold"
              >
                Search PDF
              </button>
            </div>
          </div>
        )}

        {/* Main Workspace: Collapsible Sidebar + PDF Canvas */}
        <div className="flex-1 flex min-h-0 relative">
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
              {/* Collapsible Drawer/Sidebar */}
              {sidebarOpen && showToolbars && (
                <aside className="w-64 sm:w-72 border-r border-[#E2E8F0] dark:border-[#262626] bg-white dark:bg-[#0D0D0D] flex flex-col shrink-0 z-20 absolute inset-y-0 left-0 md:static shadow-xl md:shadow-none">
                  <div className="grid grid-cols-4 border-b border-[#E2E8F0] dark:border-[#262626] text-[11px] font-semibold">
                    {(
                      [
                        { id: 'thumbnails', label: 'Pages' },
                        { id: 'outline', label: 'TOC' },
                        { id: 'bookmarks', label: 'Saved' },
                        { id: 'notes', label: 'Notes' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSidebarTab(tab.id)}
                        className={`py-2.5 transition-colors border-b-2 ${
                          sidebarTab === tab.id
                            ? 'border-primary text-primary'
                            : 'border-transparent text-[#64748B] dark:text-[#A3A3A3]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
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

                    {sidebarTab === 'outline' && (
                      outline.length === 0 ? (
                        <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] text-center py-6">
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
                        <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] text-center py-6">
                          No bookmarks yet. Tap the bookmark icon on any page to save it here.
                        </p>
                      ) : (
                        bookmarks.map((p) => (
                          <div
                            key={p}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#171717] border border-[#E2E8F0] dark:border-[#262626]"
                          >
                            <button
                              type="button"
                              onClick={() => goToPage(p)}
                              className="flex items-center gap-2 text-xs font-semibold flex-1 text-left"
                            >
                              <Icon name="bookmark" filled className="text-[16px] text-amber-500" />
                              <span>Page {p}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBookmarks((prev) => prev.filter((x) => x !== p))}
                              className="text-[#64748B] hover:text-rose-500"
                              aria-label="Remove bookmark"
                            >
                              <Icon name="delete" className="text-[16px]" />
                            </button>
                          </div>
                        ))
                      )
                    )}

                    {sidebarTab === 'notes' && (
                      notes.length === 0 ? (
                        <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] text-center py-6">
                          No sticky notes yet. Tap “Note” in the toolbar to attach one.
                        </p>
                      ) : (
                        notes.map((n) => (
                          <div
                            key={n.id}
                            className="p-2.5 rounded-xl bg-amber-50 dark:bg-[#1A180F] border border-amber-200 dark:border-amber-900/50 space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold">
                              <button
                                type="button"
                                onClick={() => goToPage(n.page)}
                                className="text-primary hover:underline"
                              >
                                Page {n.page} • {n.createdAt}
                              </button>
                              <button
                                type="button"
                                onClick={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
                                className="text-[#64748B] hover:text-rose-500"
                                aria-label="Delete note"
                              >
                                <Icon name="delete" className="text-[15px]" />
                              </button>
                            </div>
                            <p className="text-xs leading-relaxed whitespace-pre-wrap">{n.text}</p>
                          </div>
                        ))
                      )
                    )}
                  </div>
                </aside>
              )}

              {/* Scrollable PDF Viewport */}
              <div
                ref={scrollAreaRef}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onClick={(e) => {
                  if (immersive && e.target === scrollAreaRef.current) {
                    setChromeVisible((v) => !v);
                  }
                }}
                style={{ backgroundColor: themeCanvasBg(readingTheme) }}
                className="flex-1 overflow-auto p-3 sm:p-6 relative"
              >
                {loading && (
                  <div className="max-w-2xl mx-auto space-y-4 py-8">
                    <div className="h-2 rounded-full bg-[#E2E8F0] dark:bg-[#262626] overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-200"
                        style={{ width: `${Math.max(12, loadProgress)}%` }}
                      />
                    </div>
                    <p className="text-center text-xs font-mono text-[#64748B] dark:text-[#A3A3A3]">
                      Loading PDF{loadProgress > 0 ? ` (${loadProgress}%)` : '...'}
                    </p>
                    <div className="aspect-[3/4] w-full rounded-xl bg-white/70 dark:bg-[#141414] animate-pulse border border-[#E2E8F0] dark:border-[#262626]" />
                  </div>
                )}

                {!loading && pdfDoc && (
                  viewMode === 'vertical' ? (
                    <div className="flex flex-col items-center gap-4">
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
                            pageNumber={p}
                            zoom={zoom}
                            fitMode={fitMode}
                            rotation={rotation}
                            viewportWidth={viewportSize.width - 32}
                            viewportHeight={viewportSize.height - 32}
                            readingTheme={readingTheme}
                            searchQuery={searchOpen ? searchQuery : ''}
                            annotTool={annotTool}
                            annotColor={annotColor}
                            annotations={annotations.filter((a) => a.page === p)}
                            onAddAnnotation={(ann) => setAnnotations((prev) => [...prev, ann])}
                            onPageTap={() => {
                              if (immersive) setChromeVisible((v) => !v);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center min-h-full gap-3">
                      <div className="flex items-center justify-center gap-3 w-full">
                        <button
                          type="button"
                          onClick={() => goToPage(currentPage - 1)}
                          disabled={currentPage <= 1}
                          aria-label="Previous page"
                          className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shadow flex items-center justify-center disabled:opacity-30 shrink-0"
                        >
                          <Icon name="chevron_left" className="text-[22px]" />
                        </button>
                        <PdfPageCanvas
                          pdfDoc={pdfDoc}
                          pageNumber={currentPage}
                          zoom={zoom}
                          fitMode={fitMode}
                          rotation={rotation}
                          viewportWidth={viewportSize.width - 120}
                          viewportHeight={viewportSize.height - 48}
                          readingTheme={readingTheme}
                          searchQuery={searchOpen ? searchQuery : ''}
                          annotTool={annotTool}
                          annotColor={annotColor}
                          annotations={annotations.filter((a) => a.page === currentPage)}
                          onAddAnnotation={(ann) => setAnnotations((prev) => [...prev, ann])}
                          onPageTap={() => {
                            if (immersive) setChromeVisible((v) => !v);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => goToPage(currentPage + 1)}
                          disabled={currentPage >= numPages}
                          aria-label="Next page"
                          className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#1A1A1A] border border-[#E2E8F0] dark:border-[#262626] shadow flex items-center justify-center disabled:opacity-30 shrink-0"
                        >
                          <Icon name="chevron_right" className="text-[22px]" />
                        </button>
                      </div>
                    </div>
                  )
                )}

                {/* Resumed & action toast pills */}
                {(resumedToast || toast) && (
                  <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-primary text-white text-xs font-semibold shadow-lg pointer-events-none">
                    {toast || resumedToast}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Compact Go-to-Page Stepper Pill */}
        {showToolbars && !useIframeFallback && numPages > 0 && (
          <footer className="flex items-center justify-center px-3 py-1.5 border-t border-[#E2E8F0] dark:border-[#262626] bg-white dark:bg-[#0D0D0D] shrink-0">
            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/10">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Previous page"
                className="w-7 h-7 rounded-full hover:bg-primary/15 flex items-center justify-center disabled:opacity-30 shrink-0"
              >
                <Icon name="chevron_left" className="text-[18px]" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) goToPage(parsed);
                }}
                className="flex items-center gap-1 shrink-0 px-1"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed)) goToPage(parsed);
                    else setPageInput(String(currentPage));
                  }}
                  aria-label="Go to page"
                  className="w-10 px-1 py-0.5 text-center rounded-md bg-white dark:bg-[#1A1A1A] border border-primary/25 text-xs font-mono font-bold text-primary outline-none focus:border-primary"
                />
                <span className="text-xs font-mono font-semibold text-primary/80">/ {numPages}</span>
              </form>

              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                aria-label="Next page"
                className="w-7 h-7 rounded-full hover:bg-primary/15 flex items-center justify-center disabled:opacity-30 shrink-0"
              >
                <Icon name="chevron_right" className="text-[18px]" />
              </button>
            </div>
          </footer>
        )}

        {/* Sticky Note Modal */}
        {noteModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#262626] p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-headline font-bold text-sm">Sticky Note — Page {currentPage}</h3>
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>
              <textarea
                rows={4}
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a quick reminder or formula note..."
                className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#333] bg-[#F8FAFC] dark:bg-[#0A0A0A] p-3 text-sm outline-none focus:border-primary"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={addNote}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold"
                >
                  Save Note
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function OutlineList({ nodes, onSelect, depth = 0 }: { nodes: OutlineNode[]; onSelect: (page: number) => void; depth?: number }) {
  return (
    <div className="space-y-1">
      {nodes.map((node, idx) => (
        <div key={`${node.title}-${idx}`}>
          <button
            type="button"
            onClick={() => onSelect(node.page)}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className="w-full flex items-center justify-between gap-2 py-1.5 pr-2 rounded-lg text-left text-xs hover:bg-[#F1F5F9] dark:hover:bg-[#1F1F1F]"
          >
            <span className="truncate">{node.title}</span>
            <span className="font-mono text-[10px] text-[#64748B] shrink-0">{node.page}</span>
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

  useEffect(() => {
    let cancelled = false;
    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const vp = page.getViewport({ scale: 0.25 });
      const canvas = canvasRef.current;
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      page.render({ canvasContext: ctx, viewport: vp }).promise.catch(() => undefined);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`p-1 rounded-xl border-2 transition-all relative ${
        active ? 'border-primary bg-primary/5' : 'border-[#E2E8F0] dark:border-[#262626] hover:border-primary/50'
      }`}
    >
      <canvas ref={canvasRef} className="w-full h-auto rounded-lg bg-white block" />
      <div className="flex items-center justify-center gap-1 mt-1 text-[10px] font-mono font-semibold">
        <span>{pageNumber}</span>
        {bookmarked && <Icon name="bookmark" filled className="text-[11px] text-amber-500" />}
      </div>
    </button>
  );
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  fitMode: FitMode;
  rotation: number;
  viewportWidth: number;
  viewportHeight: number;
  readingTheme: ReadingTheme;
  searchQuery: string;
  annotTool: AnnotationTool;
  annotColor: string;
  annotations: StrokeAnnotation[];
  onAddAnnotation: (ann: StrokeAnnotation) => void;
  onPageTap: () => void;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  zoom,
  fitMode,
  rotation,
  viewportWidth,
  viewportHeight,
  readingTheme,
  searchQuery,
  annotTool,
  annotColor,
  annotations,
  onAddAnnotation,
  onPageTap,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 600, height: 800 });
  const [draft, setDraft] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    pdfDoc
      .getPage(pageNumber)
      .then(async (page: PDFPageProxy) => {
        if (cancelled || !canvasRef.current) return;
        const baseVp = page.getViewport({ scale: 1, rotation });
        const fitScale =
          fitMode === 'page'
            ? Math.min(Math.max(240, viewportWidth) / baseVp.width, Math.max(240, viewportHeight) / baseVp.height)
            : Math.max(240, Math.min(980, viewportWidth)) / baseVp.width;
        const scale = Math.max(0.4, fitScale * zoom);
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

        // Render selectable text layer with search highlighting
        if (!cancelled && textLayerRef.current) {
          const textLayer = textLayerRef.current;
          textLayer.innerHTML = '';
          const textContent = await page.getTextContent();
          const q = searchQuery.trim().toLowerCase();
          for (const item of textContent.items) {
            if (!('str' in item) || !item.str) continue;
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const span = document.createElement('span');
            span.textContent = item.str;
            const fontHeight = Math.hypot(tx[2], tx[3]);
            span.style.position = 'absolute';
            span.style.left = `${tx[4]}px`;
            span.style.top = `${tx[5] - fontHeight}px`;
            span.style.fontSize = `${Math.max(6, fontHeight)}px`;
            span.style.lineHeight = '1';
            span.style.whiteSpace = 'pre';
            span.style.color = 'transparent';
            span.style.cursor = annotTool === 'none' ? 'text' : 'crosshair';
            if (q && item.str.toLowerCase().includes(q)) {
              span.style.backgroundColor = 'rgba(250, 204, 21, 0.45)';
              span.style.borderRadius = '2px';
            }
            textLayer.appendChild(span);
          }
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom, fitMode, rotation, viewportWidth, viewportHeight, searchQuery, annotTool]);

  const toNorm = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  return (
    <div
      style={{ width: size.width, height: size.height }}
      className="relative bg-white rounded-lg shadow-md border border-[#E2E8F0] dark:border-[#262626] overflow-hidden shrink-0 select-text"
      onClick={onPageTap}
    >
      <canvas
        ref={canvasRef}
        style={{ filter: themeFilter(readingTheme) }}
        className="block w-full h-full"
      />

      {/* Native selectable text layer + search highlights */}
      <div
        ref={textLayerRef}
        className="absolute inset-0 overflow-hidden"
        style={{ pointerEvents: annotTool === 'none' ? 'auto' : 'none' }}
      />

      {/* Saved Annotations Overlay */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1 1" preserveAspectRatio="none">
        {annotations.map((ann) =>
          ann.tool === 'highlight' ? (
            <rect
              key={ann.id}
              x={Math.min(ann.x1, ann.x2)}
              y={Math.min(ann.y1, ann.y2)}
              width={Math.max(0.01, Math.abs(ann.x2 - ann.x1))}
              height={Math.max(0.018, Math.abs(ann.y2 - ann.y1))}
              fill={ann.color}
              fillOpacity={0.45}
            />
          ) : (
            <line
              key={ann.id}
              x1={ann.x1}
              y1={ann.tool === 'underline' ? Math.max(ann.y1, ann.y2) : (ann.y1 + ann.y2) / 2}
              x2={ann.x2}
              y2={ann.tool === 'underline' ? Math.max(ann.y1, ann.y2) : (ann.y1 + ann.y2) / 2}
              stroke={ann.tool === 'underline' ? '#2563EB' : '#E11D48'}
              strokeWidth={0.004}
              strokeLinecap="round"
            />
          ),
        )}
        {draft && annotTool === 'highlight' && (
          <rect
            x={Math.min(draft.x1, draft.x2)}
            y={Math.min(draft.y1, draft.y2)}
            width={Math.max(0.01, Math.abs(draft.x2 - draft.x1))}
            height={Math.max(0.018, Math.abs(draft.y2 - draft.y1))}
            fill={annotColor}
            fillOpacity={0.45}
          />
        )}
      </svg>

      {/* Interactive Annotation Capture Layer */}
      {annotTool !== 'none' && (
        <div
          className="absolute inset-0 cursor-crosshair touch-none"
          onPointerDown={(e) => {
            e.stopPropagation();
            const pt = toNorm(e);
            dragStartRef.current = pt;
            setDraft({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
          }}
          onPointerMove={(e) => {
            if (!dragStartRef.current) return;
            const pt = toNorm(e);
            setDraft({ x1: dragStartRef.current.x, y1: dragStartRef.current.y, x2: pt.x, y2: pt.y });
          }}
          onPointerUp={(e) => {
            if (!dragStartRef.current) return;
            const pt = toNorm(e);
            const start = dragStartRef.current;
            dragStartRef.current = null;
            setDraft(null);
            if (Math.hypot(pt.x - start.x, pt.y - start.y) > 0.015) {
              onAddAnnotation({
                id: `${Date.now()}-${Math.random()}`,
                page: pageNumber,
                tool: annotTool,
                color: annotColor,
                x1: start.x,
                y1: start.y,
                x2: pt.x,
                y2: pt.y,
              });
            }
          }}
        />
      )}
    </div>
  );
}
