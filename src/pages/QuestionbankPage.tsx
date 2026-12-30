import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { DepartmentCode, ResourceItem } from '../types';
import { DEPT_ORDER, detectFileKind, formatCategoryLabel } from '../types';
import { recordRecentViewed } from '../lib/recentViewed';
import { openInAppPdf } from '../lib/openViewer';
import { openReportForResource } from '../lib/openReport';
import { formatPageBadge, resolvePageCount, subscribePageCountDetected } from '../lib/pdfPageCount';
import { Icon } from '../components/Icons';

interface QuestionbankPageProps {
  resources: ResourceItem[];
  searchQuery: string;
  loading: boolean;
  onAddFile: () => void;
}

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
  const [, bumpPageRev] = useState(0);

  useEffect(() => {
    return subscribePageCountDetected(() => bumpPageRev((n) => n + 1));
  }, []);

  const items = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normQ = normalizeQueryText(searchQuery);
    return resources
      .filter((r) => r.category === 'Previous Questions' || r.category === 'Suggestions')
      .filter((r) => (deptFilter === 'ALL' ? true : r.department === deptFilter))
      .filter((r) => (levelFilter === 0 ? true : r.level === levelFilter))
      .filter((r) => (categoryFilter === 'ALL' ? true : r.category === categoryFilter))
      .filter((r) => {
        if (!q) return true;
        const termRoman = r.term === 1 ? 'i' : 'ii';
        const raw = `${r.title ?? ''} ${r.subjectCode ?? ''} ${r.department ?? ''} ${r.category ?? ''} ${formatCategoryLabel(r.category ?? '')} ${r.description ?? ''} l${r.level}-t${r.term} level ${r.level} term ${r.term} term ${termRoman}`.toLowerCase();
        return (
          raw.includes(q) ||
          (normQ.length > 0 && normalizeQueryText(raw).includes(normQ))
        );
      })
      .sort((a, b) => (b.uploadDate ?? '').localeCompare(a.uploadDate ?? ''));
  }, [resources, searchQuery, deptFilter, levelFilter, categoryFilter]);

  const hasActiveFilters =
    deptFilter !== 'ALL' || levelFilter !== 0 || categoryFilter !== 'ALL';

  return (
    <div className="flex flex-col gap-4 btec-fade-in">
      {/* Compact Filters */}
      <div className="flex flex-col gap-2.5 btec-fade-up">
        <div
          role="group"
          aria-label="Filter by department"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(['ALL', ...DEPT_ORDER] as const).map((d) => {
            const active = deptFilter === d;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={active}
                onClick={() => setDeptFilter(d)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-sm'
                    : 'bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] text-[#474556] dark:text-[#A3A3A3] hover:border-primary'
                }`}
              >
                {d === 'ALL' ? 'All Depts' : d}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <div role="group" aria-label="Filter by level" className="flex items-center gap-1.5 shrink-0">
            {([0, 1, 2, 3, 4] as const).map((lvl) => {
              const active = levelFilter === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLevelFilter(lvl)}
                  className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] text-[#64748B] dark:text-[#9CA3AF] hover:border-primary'
                  }`}
                >
                  {lvl === 0 ? 'All Levels' : `Level ${lvl}`}
                </button>
              );
            })}
          </div>
          <div className="w-px h-4 bg-[#E2E8F0] dark:bg-[#262626] mx-1 shrink-0" aria-hidden="true" />
          <div role="group" aria-label="Filter by question type" className="flex items-center gap-1.5 shrink-0">
            {(['ALL', 'Previous Questions', 'Suggestions'] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-card-lavender text-brand-purple dark:bg-[#2563EB]/25 dark:text-[#60A5FA]'
                      : 'bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] text-[#64748B] dark:text-[#9CA3AF] hover:border-primary'
                  }`}
                >
                  {cat === 'ALL' ? 'All Types' : cat === 'Previous Questions' ? 'Question & Solve' : 'Suggestions'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results List */}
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
          {items.map((item, idx) => {
            const detectedPages = resolvePageCount(item.url, item.pageCount);
            const pageBadge = formatPageBadge(detectedPages);
            const kindLabel =
              item.platform === 'Telegram'
                ? 'TG'
                : detectFileKind(item.description, item.title);
            return (
              <div
                key={item.id}
                style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                className="flex items-center gap-2 p-2.5 sm:p-3.5 rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] hover:border-brand-purple/50 transition-colors shadow-sm btec-stagger"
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
                    <h3 className="font-title font-bold text-sm text-[#0F172A] dark:text-white truncate">
                      {item.title}
                    </h3>
                    <p className="text-[11.5px] text-[#64748B] dark:text-[#9CA3AF] truncate">
                      {item.subjectCode} • {formatCategoryLabel(item.category)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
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
        </div>
      )}
    </div>
  );
}
