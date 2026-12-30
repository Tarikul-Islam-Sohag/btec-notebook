import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Icon } from '../components/Icons';
import { resolveEmbedUrl } from '../lib/openViewer';

const PdfViewerModal = lazy(() =>
  import('../components/PdfViewerModal').then((m) => ({ default: m.PdfViewerModal })),
);
import { formatPageBadge, resolvePageCount, subscribePageCountDetected } from '../lib/pdfPageCount';
import {
  canonicalPdfKey,
  loadPinnedFiles,
  onPinnedUpdated,
  unpinFile,
  type PinnedFileItem,
} from '../lib/pinnedFiles';
import { recordRecentViewed } from '../lib/recentViewed';
import { formatCategoryLabel, type ResourceCategory } from '../types';
import { openReportPdf } from '../lib/openReport';
import { useBackHandler } from '../lib/backNav';

interface SavedPageProps {
  searchQuery: string;
  onBrowseNotes: () => void;
}

function normalizeQueryText(value?: string): string {
  return (value ?? '').toLowerCase().replace(/[-_\s]+/g, ' ').trim();
}

export function SavedPage({ searchQuery, onBrowseNotes }: SavedPageProps) {
  const [items, setItems] = useState<PinnedFileItem[]>(() => loadPinnedFiles());
  const [viewer, setViewer] = useState<PinnedFileItem | null>(null);

  useBackHandler(viewer !== null, () => setViewer(null));

  useEffect(() => {
    const unsubPin = onPinnedUpdated(() => setItems(loadPinnedFiles()));
    const unsubPages = subscribePageCountDetected(({ url, driveId, pageCount }) => {
      const detectedKey = driveId ? `drive:${driveId}` : canonicalPdfKey(url);
      setItems((prev) =>
        prev.map((item) =>
          item.url === url ||
          item.embedUrl === url ||
          canonicalPdfKey(item.url) === detectedKey
            ? { ...item, pageCount }
            : item
        )
      );
    });
    return () => {
      unsubPin();
      unsubPages();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normQ = normalizeQueryText(searchQuery);
    if (!q) return items;
    return items.filter((item) => {
      const raw = `${item.title ?? ''} ${item.subjectCode ?? ''} ${item.category ?? ''} ${formatCategoryLabel(item.category ?? '')}`.toLowerCase();
      return (
        raw.includes(q) ||
        (normQ.length > 0 && normalizeQueryText(raw).includes(normQ))
      );
    });
  }, [items, searchQuery]);

  const handleOpen = (item: PinnedFileItem) => {
    const detectedPages = resolvePageCount(item.url, item.pageCount);
    recordRecentViewed({
      title: item.title,
      subjectCode: item.subjectCode,
      platform: item.platform,
      url: item.url,
      embedUrl: item.embedUrl,
      category: item.category,
      pageCount: detectedPages,
    });
    const resolved = resolveEmbedUrl(item.url, item.embedUrl);
    if (resolved) {
      setViewer({ ...item, embedUrl: resolved });
    } else {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-4 btec-fade-in">
      <div className="flex items-center justify-between gap-3 btec-fade-up">
        <div>
          <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-white">
            Pinned &amp; Saved
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#A3A3A3]">
            {items.length} favourite PDF{items.length === 1 ? '' : 's'} saved for quick access
          </p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="canvas-panel p-8 text-center space-y-3 btec-fade-up">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 dark:bg-[#2563EB]/20 text-primary dark:text-[#60A5FA] mx-auto flex items-center justify-center">
            <Icon name="push_pin" className="text-[26px]" />
          </div>
          <h3 className="font-headline font-bold text-base text-[#0F172A] dark:text-white">
            {searchQuery.trim() ? 'No matching pinned PDFs' : 'No pinned PDFs yet'}
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] max-w-sm mx-auto">
            {searchQuery.trim()
              ? 'Try searching with a different file name or subject code.'
              : 'Open any syllabus or PDF in the reader and tap the Pin icon to keep it handy here.'}
          </p>
          {!searchQuery.trim() && (
            <button
              type="button"
              onClick={onBrowseNotes}
              className="inline-flex items-center gap-2 min-h-[38px] px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Icon name="folder_open" className="text-[17px]" />
              <span>Browse Notes</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map((item, idx) => {
            const pageBadge = formatPageBadge(resolvePageCount(item.url, item.pageCount));
            return (
              <div
                key={canonicalPdfKey(item.url)}
                style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                className="canvas-panel p-4 flex flex-col justify-between gap-3 hover:border-primary/50 transition-colors btec-stagger"
              >
                <button
                  type="button"
                  onClick={() => handleOpen(item)}
                  className="text-left space-y-1.5 btec-press rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-primary/10 dark:bg-[#2563EB]/20 text-primary dark:text-[#60A5FA] font-mono text-[11px] font-bold">
                      {item.subjectCode || 'PDF'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {pageBadge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1] font-mono text-[10px] font-semibold tabular-nums">
                          {pageBadge}
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-[#64748B] dark:text-[#A3A3A3]">
                        {item.platform}
                      </span>
                    </div>
                  </div>
                  <h3 className="font-headline font-bold text-sm text-[#0F172A] dark:text-white line-clamp-2 break-words">
                    {item.title}
                  </h3>
                  {item.category && (
                    <p className="text-[11px] text-[#64748B] dark:text-[#A3A3A3]">
                      {formatCategoryLabel(item.category)}
                    </p>
                  )}
                </button>

                <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-[#262626]">
                  <button
                    type="button"
                    onClick={() => handleOpen(item)}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 -ml-2 rounded-lg text-xs font-semibold text-primary dark:text-[#60A5FA] hover:underline btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Icon name="picture_as_pdf" className="text-[16px]" />
                    <span>Open</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Report PDF"
                      aria-label={`Report ${item.title}`}
                      onClick={() =>
                        openReportPdf({
                          title: item.title,
                          url: item.url,
                          subjectCode: item.subjectCode || 'UNKNOWN',
                          category: (item.category as ResourceCategory) || 'Class Notes',
                        })
                      }
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#64748B] dark:text-[#A3A3A3] hover:bg-black/10 dark:hover:bg-white/15 btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Icon name="flag" className="text-[15px]" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Unpin ${item.title}`}
                      onClick={() => unpinFile(item.url)}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#64748B] dark:text-[#A3A3A3] hover:text-rose-500 dark:hover:text-rose-400 transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Icon name="push_pin" filled className="text-[15px]" />
                      <span>Unpin</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewer && viewer.embedUrl && (
        <Suspense fallback={null}>
          <PdfViewerModal
            key={viewer.url || viewer.embedUrl}
            title={viewer.title}
            embedUrl={viewer.embedUrl}
            externalUrl={viewer.url}
            onClose={() => setViewer(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
