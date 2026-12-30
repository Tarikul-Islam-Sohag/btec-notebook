import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { DepartmentCode, ResourceItem } from '../types';
import { DEPT_ORDER, detectFileKind, formatCategoryLabel } from '../types';
import { recordRecentViewed } from '../lib/recentViewed';
import { openInAppPdf } from '../lib/openViewer';
import { openReportForResource } from '../lib/openReport';
import { formatPageBadge, resolvePageCount, subscribePageCountDetected } from '../lib/pdfPageCount';
import { Icon } from '../components/Icons';
import { SegmentedPillGroup } from '../components/SegmentedPillGroup';

interface QuestionbankPageProps {
  resources: ResourceItem[];
  searchQuery: string;
  loading: boolean;
  onAddFile: () => void;
}

const PAGE_SIZE = 40;

const DEPT_OPTIONS: readonly { value: 'ALL' | DepartmentCode; label: string }[] = [
  { value: 'ALL', label: 'All' },
  ...DEPT_ORDER.map((d) => ({ value: d, label: d })),
];

const LEVEL_OPTIONS: readonly { value: number; label: string; shortLabel: string }[] = [
  { value: 0, label: 'All Levels', shortLabel: 'All' },
  { value: 1, label: 'Level 1', shortLabel: 'L1' },
  { value: 2, label: 'Level 2', shortLabel: 'L2' },
  { value: 3, label: 'Level 3', shortLabel: 'L3' },
  { value: 4, label: 'Level 4', shortLabel: 'L4' },
];

const TYPE_OPTIONS: readonly {
  value: 'ALL' | 'Previous Questions' | 'Suggestions';
  label: string;
  shortLabel: string;
}[] = [
  { value: 'ALL', label: 'All Types', shortLabel: 'All' },
  { value: 'Previous Questions', label: 'Question & Solve', shortLabel: 'Questions' },
  { value: 'Suggestions', label: 'Suggestions', shortLabel: 'Suggestions' },
];

function normalizeQueryText(value?: string): string {
  return (value ?? '').toLowerCase().replace(/[-_\s]+/g, ' ').trim();
}

export function QuestionbankPage({
  resources,
  searchQuery,
  loading,
  onAddFile,
}: QuestionbankPageProps) {
  const [deptFilter, setDeptFilter] = useState<'ALL' | DepartmentCode>('ALL');
  const [levelFilter, setLevelFilter] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Previous Questions' | 'Suggestions'>('ALL');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [, bumpPageRev] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribePageCountDetected(() => bumpPageRev((n) => n + 1));
  }, []);

  // Pre-filter and sort questionbank items once per resources change (avoids re-sorting 800+ items on every filter tap)
  const baseItems = useMemo(() => {
    return resources
      .filter((r) => r.category === 'Previous Questions' || r.category === 'Suggestions')
      .sort((a, b) => (b.uploadDate ?? '').localeCompare(a.uploadDate ?? ''));
  }, [resources]);

  const items = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normQ = normalizeQueryText(searchQuery);
    return baseItems.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false;
      if (levelFilter !== 0 && r.level !== levelFilter) return false;
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (!q) return true;
      const termRoman = r.term === 1 ? 'i' : 'ii';
      const raw = `${r.title ?? ''} ${r.subjectCode ?? ''} ${r.department ?? ''} ${r.category ?? ''} ${formatCategoryLabel(r.category ?? '')} ${r.description ?? ''} l${r.level}-t${r.term} level ${r.level} term ${r.term} term ${termRoman}`.toLowerCase();
      return (
        raw.includes(q) ||
        (normQ.length > 0 && normalizeQueryText(raw).includes(normQ))
      );
    });
  }, [baseItems, searchQuery, deptFilter, levelFilter, categoryFilter]);

  // Reset rendered batch size when filters/search change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, deptFilter, levelFilter, categoryFilter]);

  // Auto-load next batch as user scrolls near the bottom
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || visibleCount >= items.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, items.length));
        }
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visibleCount, items.length]);

  const visibleItems = useMemo(() => items.slice(0, visibleCount), [items, visibleCount]);
  const remaining = items.length - visibleItems.length;

  const hasActiveFilters =
    deptFilter !== 'ALL' || levelFilter !== 0 || categoryFilter !== 'ALL';

  return (
    <div className="flex flex-col gap-4 btec-fade-in">
      {/* Sleek Notes-style Filter Pill Bar with 60fps sliding blue capsule */}
      <div className="flex flex-col gap-2">
        <nav
          aria-label="Questionbank filter options"
          className="flex flex-col gap-2 w-full sm:inline-flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5 sm:p-1.5 sm:rounded-full sm:bg-white sm:dark:bg-[#0A0A0A] sm:border sm:border-[#E2E8F0] sm:dark:border-[#262626] sm:shadow-sm sm:w-fit max-w-full btec-fade-up"
        >
          <SegmentedPillGroup
            ariaLabel="Filter by department"
            options={DEPT_OPTIONS}
            selected={deptFilter}
            onSelect={setDeptFilter}
            fullWidthMobile
          />

          <SegmentedPillGroup
            ariaLabel="Filter by level"
            options={LEVEL_OPTIONS}
            selected={levelFilter}
            onSelect={setLevelFilter}
            fullWidthMobile
          />

          <SegmentedPillGroup
            ariaLabel="Filter by question type"
            options={TYPE_OPTIONS}
            selected={categoryFilter}
            onSelect={setCategoryFilter}
            fullWidthMobile
          />
        </nav>

        {!loading && items.length > 0 && (
          <p className="text-xs font-medium text-[#64748B] dark:text-[#A3A3A3] px-0.5">
            {items.length} question paper{items.length === 1 ? '' : 's'}
            {deptFilter !== 'ALL' ? ` • ${deptFilter}` : ''}
            {levelFilter !== 0 ? ` • Level ${levelFilter}` : ''}
          </p>
        )}
      </div>

      {/* Results List (incrementally rendered for instant <16ms tab switch) */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-20 rounded-2xl btec-skeleton border border-[#E2E8F0]/60 dark:border-[#262626]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="canvas-panel p-8 text-center space-y-3 btec-fade-up">
          <div className="w-12 h-12 rounded-2xl bg-[#E7F8EE] dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-300 mx-auto flex items-center justify-center">
            <Icon name="quiz" className="text-[26px]" />
          </div>
          <h3 className="font-headline font-bold text-base text-[#0F172A] dark:text-white">
            No question papers found
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] max-w-sm mx-auto">
            Try switching the Department or Level filter, or share a past exam PDF with everyone.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setDeptFilter('ALL');
                  setLevelFilter(0);
                  setCategoryFilter('ALL');
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#1A1A1A] text-[#0F172A] dark:text-white text-xs font-semibold hover:bg-[#E2E8F0] dark:hover:bg-[#262626] transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span>Reset Filters</span>
              </button>
            )}
            <button
              type="button"
              onClick={onAddFile}
              className="inline-flex items-center gap-2 min-h-[38px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white text-xs font-semibold shadow-sm btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Icon name="upload_file" className="text-[17px]" />
              <span>Submit PDF</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {visibleItems.map((item, idx) => {
            const detectedPages = resolvePageCount(item.url, item.pageCount);
            const pageBadge = formatPageBadge(detectedPages);
            const kindLabel =
              item.platform === 'Telegram'
                ? 'TG'
                : detectFileKind(item.description, item.title);
            return (
              <div
                key={item.id}
                style={idx < 10 ? ({ '--i': Math.min(idx, 8) } as CSSProperties) : undefined}
                className={`flex items-center gap-2 p-2.5 sm:p-3.5 rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] hover:border-brand-purple/50 transition-colors shadow-sm ${
                  idx < 10 ? 'btec-stagger' : ''
                }`}
              >
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    recordRecentViewed({
                      title: item.title,
                      subjectCode: item.subjectCode,
                      platform: item.platform,
                      url: item.url,
                      category: item.category,
                      pageCount: detectedPages,
                    });
                    if (openInAppPdf(item.title, item.url)) {
                      e.preventDefault();
                    }
                  }}
                  className="flex items-center gap-3 sm:gap-3.5 flex-1 min-w-0 btec-press rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#E7F8EE] dark:bg-emerald-950/60 text-[#15803D] dark:text-emerald-300 flex flex-col items-center justify-center shrink-0 font-mono font-bold text-[10px] leading-tight">
                    <span>{item.department}</span>
                    <span className="opacity-80">L{item.level}-T{item.term}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-title font-bold text-[13.5px] sm:text-sm text-[#0F172A] dark:text-white line-clamp-2 sm:truncate leading-snug">
                      {item.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <p className="text-[11px] sm:text-[11.5px] text-[#64748B] dark:text-[#9CA3AF] truncate">
                        {item.subjectCode} • {formatCategoryLabel(item.category)}
                      </p>
                      <span className="inline-flex sm:hidden items-center gap-1 shrink-0">
                        {pageBadge && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1] font-mono text-[9.5px] font-semibold tabular-nums">
                            {pageBadge}
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded-full bg-badge-pdf-bg text-badge-pdf-text dark:bg-blue-950/70 dark:text-blue-300 font-mono text-[9.5px] font-bold">
                          {kindLabel}
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    {pageBadge && (
                      <span className="px-2 py-1 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1] font-mono text-[10px] font-semibold tabular-nums">
                        {pageBadge}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-badge-pdf-bg text-badge-pdf-text dark:bg-blue-950/70 dark:text-blue-300 font-mono text-[10px] font-bold">
                      {kindLabel}
                    </span>
                  </div>
                </a>
                <button
                  type="button"
                  title="Report PDF"
                  aria-label={`Report ${item.title}`}
                  onClick={() => openReportForResource(item)}
                  className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15 text-[#64748B] dark:text-[#A3A3A3] shrink-0 btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Icon name="flag" className="text-[16px]" />
                </button>
              </div>
            );
          })}

          {remaining > 0 && (
            <div ref={sentinelRef} className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, items.length))}
                className="min-h-[38px] px-5 py-2 rounded-full bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] text-xs font-semibold text-[#0F172A] dark:text-white hover:border-primary transition-colors btec-press"
              >
                Load more ({remaining} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
