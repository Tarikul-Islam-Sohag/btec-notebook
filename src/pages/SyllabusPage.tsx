import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { DepartmentCode, SyllabusItem } from '../types';
import { DEPT_ORDER } from '../types';
import { DEPT_PASTEL } from '../lib/pastels';
import { Icon } from '../components/Icons';
import { formatPageBadge, resolvePageCount, subscribePageCountDetected } from '../lib/pdfPageCount';

const PdfViewerModal = lazy(() =>
  import('../components/PdfViewerModal').then((m) => ({ default: m.PdfViewerModal })),
);
import { SYLLABUS_PAGE_COUNTS } from '../lib/syllabusPageCounts';
import { recordRecentViewed } from '../lib/recentViewed';
import { useBackHandler } from '../lib/backNav';

interface SyllabusPageProps {
  syllabus: SyllabusItem[];
  searchQuery: string;
  loading: boolean;
}

const DEPT_FULL_NAME: Record<DepartmentCode, string> = {
  AE: 'Apparel Engineering',
  WPE: 'Wet Processing Engineering',
  YE: 'Yarn Engineering',
  FE: 'Fabric Engineering',
};

function readInitialDept(): DepartmentCode {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('btec_last_dept') : null;
    if (saved && (DEPT_ORDER as readonly string[]).includes(saved)) {
      return saved as DepartmentCode;
    }
  } catch {
    // ignore storage access errors
  }
  return 'YE';
}

export function SyllabusPage({ syllabus, searchQuery, loading }: SyllabusPageProps) {
  const [selectedDept, setSelectedDept] = useState<DepartmentCode>(readInitialDept);
  const [viewerItem, setViewerItem] = useState<SyllabusItem | null>(null);
  const [, bumpPageRev] = useState(0);

  useBackHandler(viewerItem !== null, () => setViewerItem(null));

  useEffect(() => {
    return subscribePageCountDetected(() => bumpPageRev((n) => n + 1));
  }, []);

  function pickDept(dept: DepartmentCode) {
    setSelectedDept(dept);
    try {
      window.localStorage.setItem('btec_last_dept', dept);
    } catch {
      // ignore storage quota errors
    }
  }

  const trimmed = searchQuery.trim().toLowerCase();

  const hasAnyForDept = useMemo(
    () => syllabus.some((s) => s.department === selectedDept),
    [syllabus, selectedDept]
  );

  const deptItems = useMemo(() => {
    return syllabus.filter((s) => {
      if (s.department !== selectedDept) return false;
      if (!trimmed) return true;
      const termRoman = s.term === 1 ? 'i' : 'ii';
      const hay = `${s.title ?? ''} ${s.subjectCode ?? ''} ${s.subjectName ?? ''} ${DEPT_FULL_NAME[s.department]} level ${s.level} term ${s.term} term ${termRoman} l${s.level}-t${s.term} l${s.level} t${s.term}`.toLowerCase();
      return hay.includes(trimmed);
    });
  }, [syllabus, selectedDept, trimmed]);

  const visibleLevels = useMemo(
    () => [1, 2, 3, 4].filter((lvl) => !trimmed || deptItems.some((s) => s.level === lvl)),
    [trimmed, deptItems]
  );

  return (
    <div className="flex flex-col gap-5 btec-fade-in">
      {/* Equal 4-segment Department Picker */}
      <div
        role="tablist"
        aria-label="Select department"
        className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#F1F5F9] dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] max-w-md btec-fade-up"
      >
        {DEPT_ORDER.map((dept) => {
          const active = selectedDept === dept;
          return (
            <button
              key={dept}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => pickDept(dept)}
              className={`min-h-[40px] py-2 rounded-xl font-label text-xs font-bold transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-[#475569] dark:text-[#A3A3A3] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {dept}
            </button>
          );
        })}
      </div>

      <div className="btec-fade-up">
        <h2 className="font-headline font-bold text-xl text-[#0F172A] dark:text-white">
          {DEPT_FULL_NAME[selectedDept]}
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] mt-0.5">
          Click any Term button below to read its syllabus PDF inside the app.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-32 rounded-card btec-skeleton border border-[#E2E8F0]/60 dark:border-[#262626]"
            />
          ))}
        </div>
      ) : deptItems.length === 0 ? (
        <div className="rounded-card bg-[#F8FAFC] dark:bg-[#111111] border border-[#CBD5E1] dark:border-[#262626] p-10 text-center flex flex-col items-center gap-2 btec-fade-up">
          <Icon name="menu_book" className="text-[28px] text-[#64748B] dark:text-[#A3A3A3]" />
          <p className="text-sm text-[#475569] dark:text-[#A3A3A3]">
            {trimmed && hasAnyForDept
              ? `No syllabus PDFs in ${selectedDept} match "${searchQuery.trim()}".`
              : `No syllabus PDFs added for ${selectedDept} yet.`}
          </p>
        </div>
      ) : (
        <section
          aria-label="Level and Term Syllabus PDFs"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {visibleLevels.map((level, idx) => {
            const t1 = deptItems.find((s) => s.level === level && s.term === 1);
            const t2 = deptItems.find((s) => s.level === level && s.term === 2);
            return (
              <div
                key={level}
                style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                className="rounded-card bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] p-4 flex flex-col gap-3 btec-stagger"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-primary/10 dark:bg-[#2563EB]/20 text-primary dark:text-[#60A5FA]">
                    L{level}
                  </span>
                  <h3 className="font-headline font-bold text-base text-[#0F172A] dark:text-white">
                    Level {level}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {([
                    [1, t1],
                    [2, t2],
                  ] as const).map(([term, item]) => {
                    const key = `${selectedDept}-L${level}-T${term}`;
                    const detectedPages = item
                      ? resolvePageCount(
                          item.url,
                          item.pageCount ?? SYLLABUS_PAGE_COUNTS[key]
                        )
                      : undefined;
                    const badge = formatPageBadge(detectedPages);
                    const termLabel = term === 1 ? 'I' : 'II';
                    return (
                      <button
                        key={term}
                        type="button"
                        disabled={!item}
                        aria-label={
                          item
                            ? `Open ${selectedDept} Level ${level} Term ${termLabel} Syllabus PDF`
                            : `${selectedDept} Level ${level} Term ${termLabel} Syllabus unavailable`
                        }
                        onClick={() => {
                          if (!item) return;
                          recordRecentViewed({
                            title: item.title,
                            subjectCode: item.subjectCode,
                            platform: 'Drive',
                            url: item.url,
                            embedUrl: `/download/syllabus/BTEC-Syllabus-${item.department}-L${item.level}-T${item.term}.pdf`,
                            category: 'Syllabus',
                            pageCount: detectedPages,
                          });
                          setViewerItem(item);
                        }}
                        className={`flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-3 rounded-xl font-label text-sm font-semibold btec-press disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          item
                            ? `${DEPT_PASTEL[selectedDept]} hover:opacity-90`
                            : 'bg-[#F1F5F9] dark:bg-[#1A1A1A] text-[#64748B] dark:text-[#737373]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Icon name="picture_as_pdf" className="text-[18px] shrink-0" />
                          <span>Term {termLabel}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {badge && (
                            <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-black/60 dark:border dark:border-white/10 tabular-nums">
                              {badge}
                            </span>
                          )}
                          <Icon name="chevron_right" className="text-[17px]" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {viewerItem && (
        <Suspense fallback={null}>
          <PdfViewerModal
            key={`${viewerItem.department}-L${viewerItem.level}-T${viewerItem.term}`}
            title={viewerItem.title}
            embedUrl={`/download/syllabus/BTEC-Syllabus-${viewerItem.department}-L${viewerItem.level}-T${viewerItem.term}.pdf`}
            externalUrl={viewerItem.url}
            onClose={() => setViewerItem(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
