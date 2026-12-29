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
          {/* Quick Access 2x3 Pastel Grid — Exact Screenshot Match */}
          <section aria-labelledby="quick-access-heading" className="flex flex-col gap-3">
            <h2
              id="quick-access-heading"
              className="font-headline font-bold text-lg text-[#1C1A24] dark:text-[#FFFFFF]"
            >
              Quick Access
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
              {/* 1. Notes */}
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

              {/* 2. Syllabus */}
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

              {/* 3. Pinned */}
              <button
                type="button"
                onClick={() => onNavigate('saved')}
                className="h-full bg-card-cream dark:bg-[#1C1709] border border-transparent dark:border-[#4A3410] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-icon-amber text-white flex items-center justify-center shrink-0">
                    <Icon name="bookmark" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Pinned</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Saved &amp; bookmarked files</p>
                </div>
              </button>

              {/* 4. Questionbank */}
              <button
                type="button"
                onClick={() => onNavigate('questionbank')}
                className="h-full bg-[#E7F8EE] dark:bg-[#0B1E14] border border-transparent dark:border-[#1B4A31] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-[#15803D] text-white flex items-center justify-center shrink-0">
                    <Icon name="quiz" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Questionbank</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Past exams &amp; solutions</p>
                </div>
              </button>

              {/* 5. Submit PDF */}
              <button
                type="button"
                onClick={onQuickAdd}
                className="h-full bg-[#EEF2FF] dark:bg-[#131426] border border-transparent dark:border-[#2A2D5C] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-11 h-11 rounded-full bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
                    <Icon name="upload_file" className="text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[15px] text-[#1C1A24] dark:text-white">Submit PDF</h3>
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Share notes &amp; reports</p>
                </div>
              </button>

              {/* 6. Blood */}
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
                  <p className="text-xs text-[#474556] dark:text-[#A3A3A3]">Donor directory &amp; contacts</p>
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

          {/* Recently Viewed — Clean Horizontal Row Cards */}
          <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="recent-heading"
                className="font-headline font-bold text-lg text-[#1C1A24] dark:text-[#FFFFFF]"
              >
                Recently Viewed
              </h2>
              <div className="flex items-center gap-3">
                {recentViewed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentViewed();
                      setRecentViewed([]);
                    }}
                    className="text-xs font-semibold text-[#64748B] dark:text-[#A3A3A3] hover:text-rose-500 transition-colors"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('notes')}
                  className="text-xs font-bold text-brand-purple dark:text-[#C6BFFF] hover:underline"
                >
                  View All
                </button>
              </div>
            </div>

            {recentViewed.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] p-6 text-center flex flex-col items-center gap-2">
                <Icon name="history" className="text-[28px] text-[#64748B] dark:text-[#A3A3A3]" />
                <p className="font-headline font-semibold text-sm text-[#1C1A24] dark:text-white">
                  No recently viewed files yet
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#A3A3A3]">
                  Open any note or syllabus PDF and it will appear here for quick access.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {recentViewed.map((item) => (
                  <a
                    key={item.url}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] hover:border-brand-purple/50 transition-colors shadow-sm"
                  >
                    <div className="w-12 h-12 rounded-xl bg-card-lavender dark:bg-brand-purple/20 text-brand-purple dark:text-[#C6BFFF] flex flex-col items-center justify-center shrink-0 font-mono font-bold text-[10px] leading-tight text-center px-1">
                      <span className="truncate max-w-full">{item.subjectCode || 'DOC'}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-title font-bold text-sm text-[#1C1A24] dark:text-white truncate">
                        {item.title}
                      </h3>
                      <p className="text-[11.5px] text-[#64748B] dark:text-[#9CA3AF] truncate">
                        {item.category || 'Academic Note'}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-badge-pdf-bg text-badge-pdf-text dark:bg-blue-950/70 dark:text-blue-300 font-mono text-[10px] font-bold shrink-0">
                      {item.platform === 'Telegram' ? 'TG' : 'PDF'}
                    </span>
                  </a>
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
