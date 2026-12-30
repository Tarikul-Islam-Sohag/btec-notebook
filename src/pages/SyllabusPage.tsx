import { useMemo, useState } from 'react';
import type { DepartmentCode, SyllabusItem } from '../types';
import { DEPT_ORDER } from '../types';
import { DEPT_PASTEL } from '../lib/pastels';
import { Icon } from '../components/Icons';
import { PdfViewerModal } from '../components/PdfViewerModal';
import { formatPageBadge, resolvePageCount } from '../lib/pdfPageCount';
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

export function SyllabusPage({ syllabus, searchQuery, loading }: SyllabusPageProps) {
  const [selectedDept, setSelectedDept] = useState<DepartmentCode>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('btec_last_dept') : null;
    return saved && (DEPT_ORDER as readonly string[]).includes(saved) ? (saved as DepartmentCode) : 'YE';
  });
  const [viewerItem, setViewerItem] = useState<SyllabusItem | null>(null);

  useBackHandler(viewerItem !== null, () => setViewerItem(null));

  function pickDept(dept: DepartmentCode) {
    setSelectedDept(dept);
    try {
      window.localStorage.setItem('btec_last_dept', dept);
    } catch {
      // ignore storage quota errors
    }
  }

  const deptItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return syllabus.filter(
      (s) =>
        s.department === selectedDept &&
        (!q ||
          `${s.title} ${s.subjectCode} ${s.subjectName} level ${s.level} term ${s.term}`
            .toLowerCase()
            .includes(q))
    );
  }, [syllabus, selectedDept, searchQuery]);

  return (
    <div className="flex flex-col gap-5">
      {/* Equal 4-segment Department Picker */}
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#F1F5F9] dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] max-w-md">
        {DEPT_ORDER.map((dept) => {
          const active = selectedDept === dept;
          return (
            <button
              key={dept}
              type="button"
              onClick={() => pickDept(dept)}
              className={`py-2 rounded-xl font-label text-xs font-bold transition-colors ${
                active
                  ? 'bg-primary text-white'
                  : 'text-[#475569] dark:text-[#A3A3A3] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {dept}
            </button>
          );
        })}
      </div>

      <div>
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
            <div key={n} className="h-32 rounded-card bg-[#F1F5F9] dark:bg-[#141414] animate-pulse" />
          ))}
        </div>
      ) : deptItems.length === 0 ? (
        <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-10 text-center">
          <p className="text-sm text-[#475569] dark:text-[#A3A3A3]">
            No syllabus PDFs added for {selectedDept} yet.
          </p>
        </div>
      ) : (
        <section
          aria-label="Level and Term Syllabus PDFs"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {[1, 2, 3, 4].map((level) => {
            const t1 = deptItems.find((s) => s.level === level && s.term === 1);
            const t2 = deptItems.find((s) => s.level === level && s.term === 2);
            return (
              <div
                key={level}
                className="rounded-card bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] p-4 flex flex-col gap-3"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-primary/10 text-primary dark:text-blue-400">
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
                  ] as const).map(([term, item]) => (
                    <button
                      key={term}
                      type="button"
                      disabled={!item}
                      onClick={() => {
                        if (!item) return;
                        recordRecentViewed({
                          title: item.title,
                          subjectCode: item.subjectCode,
                          platform: 'Drive',
                          url: item.url,
                          embedUrl: `/download/syllabus/BTEC-Syllabus-${item.department}-L${item.level}-T${item.term}.pdf`,
                          category: 'Syllabus',
                          pageCount: resolvePageCount(
                            item.url,
                            item.pageCount ?? SYLLABUS_PAGE_COUNTS[`${selectedDept}-L${level}-T${term}`]
                          ),
                        });
                        setViewerItem(item);
                      }}
                      className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl font-label text-sm font-semibold transition-transform duration-150 active:scale-[0.98] disabled:opacity-40 ${
                        item ? DEPT_PASTEL[selectedDept] : 'bg-[#F1F5F9] dark:bg-[#1A1A1A]'
                      } hover:opacity-90`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Icon name="picture_as_pdf" className="text-[18px] shrink-0" />
                        <span>Term {term === 1 ? 'I' : 'II'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        {(() => {
                          if (!item) return null;
                          const key = `${selectedDept}-L${level}-T${term}`;
                          const badge = formatPageBadge(
                            resolvePageCount(item.url, item.pageCount ?? SYLLABUS_PAGE_COUNTS[key])
                          );
                          return badge ? (
                            <span className="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-black/50">
                              {badge}
                            </span>
                          ) : null;
                        })()}
                        <Icon name="chevron_right" className="text-[17px]" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {viewerItem && (
        <PdfViewerModal
          key={`${viewerItem.department}-L${viewerItem.level}-T${viewerItem.term}`}
          title={viewerItem.title}
          embedUrl={`/download/syllabus/BTEC-Syllabus-${viewerItem.department}-L${viewerItem.level}-T${viewerItem.term}.pdf`}
          externalUrl={viewerItem.url}
          onClose={() => setViewerItem(null)}
        />
      )}
    </div>
  );
}
