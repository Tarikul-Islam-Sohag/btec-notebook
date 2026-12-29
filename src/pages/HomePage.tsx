import { useEffect, useMemo, useState } from 'react';
import type {
  AppTab,
  CommunityTab,
  Department,
  DepartmentCode,
  ResourceItem,
  Subject,
} from '../types';
import { DEPT_PASTEL } from '../lib/pastels';
import { clearRecentViewed, loadRecentViewed, type RecentViewedItem } from '../lib/recentViewed';
import { Icon } from '../components/Icons';
import { ResourceCard } from '../components/ResourceCard';

interface HomePageProps {
  departments: Department[];
  subjects: Subject[];
  resources: ResourceItem[];
  searchQuery: string;
  loading: boolean;
  onNavigate: (
    tab: AppTab,
    opts?: { communityTab?: CommunityTab; dept?: DepartmentCode; subject?: Subject }
  ) => void;
  onQuickAdd: () => void;
}

export function HomePage({
  departments,
  subjects,
  resources,
  searchQuery,
  loading,
  onNavigate,
  onQuickAdd,
}: HomePageProps) {
  const [recentViewed, setRecentViewed] = useState<RecentViewedItem[]>(() => loadRecentViewed());

  useEffect(() => {
    const sync = () => setRecentViewed(loadRecentViewed());
    window.addEventListener('btec-recent-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('btec-recent-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const trimmed = searchQuery.trim().toLowerCase();

  const resCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      map.set(r.subjectCode, (map.get(r.subjectCode) ?? 0) + 1);
    }
    return map;
  }, [resources]);

  const matchedSubjects = useMemo(() => {
    if (!trimmed) return [];
    return subjects
      .filter(
        (s) =>
          s.code.toLowerCase().includes(trimmed) ||
          s.name.toLowerCase().includes(trimmed) ||
          s.department.toLowerCase().includes(trimmed)
      )
      .slice(0, 6);
  }, [subjects, trimmed]);

  const matchedResources = useMemo(() => {
    if (!trimmed) return [];
    return resources.filter((r) =>
      `${r.title} ${r.subjectCode} ${r.department} ${r.category} ${r.description || ''}`
        .toLowerCase()
        .includes(trimmed)
    );
  }, [resources, trimmed]);

  return (
    <div className="flex flex-col gap-6">
      {!trimmed && (
        <>
          {/* Stitch v2 Quick Access 2x2 Pastel Grid */}
          <section aria-labelledby="quick-access-heading" className="flex flex-col gap-3">
            <h2
              id="quick-access-heading"
              className="font-headline font-bold text-lg text-[#1C1A24] dark:text-[#FFFFFF]"
            >
              Quick Access
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="h-full bg-card-lavender dark:bg-[#14111F] border border-transparent dark:border-[#2E244F] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-icon-purple text-white flex items-center justify-center shrink-0">
                    <Icon name="description" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Notes</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Lecture notes &amp; lab reports</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('syllabus')}
                className="h-full bg-card-sky dark:bg-[#0D1626] border border-transparent dark:border-[#1E3A5F] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-icon-blue text-white flex items-center justify-center shrink-0">
                    <Icon name="menu_book" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Syllabus</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Level 1–4, Term I–II</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('saved')}
                className="h-full bg-card-cream dark:bg-[#1C1709] border border-transparent dark:border-[#4A3410] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-icon-amber text-white flex items-center justify-center shrink-0">
                    <Icon name="push_pin" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Saved</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Pinned &amp; favourite PDFs</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('community', { communityTab: 'blood' })}
                className="h-full bg-card-rose dark:bg-[#1F0F14] border border-transparent dark:border-[#4C1D2A] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-icon-coral text-white flex items-center justify-center shrink-0">
                    <Icon name="bloodtype" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Blood</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Verified student donors</p>
                </div>
              </button>
            </div>
          </section>

          <section aria-labelledby="departments-heading" className="flex flex-col gap-3">
            <h2
              id="departments-heading"
              className="font-headline font-bold text-lg text-[#1C1A24] dark:text-[#FFFFFF]"
            >
              Choose Department
            </h2>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-32 rounded-card bg-[#F1F5F9] dark:bg-[#141414] animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
                {departments.map((dept) => {
                  const deptSubjs = subjects.filter((s) => s.department === dept.code);
                  const noteCount = Array.from(new Set(deptSubjs.map((s) => s.code))).reduce(
                    (sum, c) => sum + (resCountByCode.get(c) ?? 0),
                    0
                  );
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => onNavigate('notes', { dept: dept.code })}
                      className={`pastel-card-lift text-left h-full p-5 flex flex-col justify-between gap-4 ${DEPT_PASTEL[dept.code]}`}
                    >
                      <header className="flex items-center justify-between w-full">
                        <span className="font-mono text-sm font-bold">{dept.code}</span>
                        <Icon name="chevron_right" className="text-[18px] opacity-80" />
                      </header>
                      <div>
                        <h3 className="font-headline font-bold text-base leading-snug">
                          {dept.name}
                        </h3>
                        <p className="font-body text-xs mt-1 opacity-80 tabular-nums">
                          {noteCount} notes • {deptSubjs.length} courses
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recently Viewed */}
          <section aria-labelledby="recent-heading" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="recent-heading"
                className="font-headline font-bold text-xl text-[#0F172A] dark:text-[#FFFFFF]"
              >
                Recently Viewed
              </h2>
              {recentViewed.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearRecentViewed();
                    setRecentViewed([]);
                  }}
                  className="text-xs font-semibold text-[#64748B] dark:text-[#A3A3A3] hover:text-primary transition-colors"
                >
                  Clear
                </button>
              )}
            </div>

            {recentViewed.length === 0 ? (
              <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-8 text-center flex flex-col items-center gap-2">
                <Icon name="history" className="text-[30px] text-[#64748B] dark:text-[#A3A3A3]" />
                <p className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white">
                  No recently viewed files yet
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#A3A3A3]">
                  Open any note or syllabus PDF and it will appear here for quick access.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                {recentViewed.map((item, idx) => (
                  <ResourceCard
                    key={item.url}
                    title={item.title}
                    subjectCode={item.subjectCode}
                    platform={item.platform}
                    url={item.url}
                    uploadDate={item.viewedAt}
                    category={item.category}
                    colorIndex={idx}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {trimmed && (
        <>
          {matchedSubjects.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-white">
                Subjects
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {matchedSubjects.map((subj) => (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => onNavigate('notes', { subject: subj })}
                    className={`pastel-card-lift text-left p-4 flex items-center justify-between gap-3 ${DEPT_PASTEL[subj.department]}`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold block">
                        {subj.code} · {subj.department} L{subj.level}-T{subj.term}
                      </span>
                      <span className="font-headline font-semibold text-sm truncate block">
                        {subj.name}
                      </span>
                    </div>
                    <Icon name="chevron_right" className="text-[18px] shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-white">
              Files ({matchedResources.length})
            </h2>
            {matchedResources.length === 0 ? (
              <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-8 text-center">
                <p className="text-sm text-[#64748B] dark:text-[#A3A3A3]">
                  No matching notes found for &ldquo;{searchQuery}&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                {matchedResources.map((item, idx) => (
                  <ResourceCard
                    key={item.id}
                    title={item.title}
                    description={item.description}
                    subjectCode={item.subjectCode}
                    platform={item.platform}
                    url={item.url}
                    uploadDate={item.uploadDate}
                    category={item.category}
                    colorIndex={idx}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <button
        type="button"
        onClick={onQuickAdd}
        className="dashed-add-card p-6 flex items-center justify-center gap-2"
      >
        <Icon name="note_add" className="text-[22px] text-primary" />
        <span className="font-label text-sm font-semibold">Submit a Note or Link</span>
      </button>
    </div>
  );
}
