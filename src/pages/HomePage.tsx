import { useEffect, useMemo, useState } from 'react';
import {
  formatCategoryLabel,
  type AppTab,
  type CommunityTab,
  type Department,
  type DepartmentCode,
  type ResourceCategory,
  type ResourceItem,
  type Subject,
} from '../types';
import { DEPT_PASTEL } from '../lib/pastels';
import { clearRecentViewed, loadRecentViewed, type RecentViewedItem } from '../lib/recentViewed';
import { openInAppPdf } from '../lib/openViewer';
import { openReportPdf } from '../lib/openReport';
import { isRunningAsApp } from '../lib/appEnv';
import { formatPageBadge, resolvePageCount, subscribePageCountDetected } from '../lib/pdfPageCount';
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
    const unsubPages = subscribePageCountDetected(() => sync());
    return () => {
      window.removeEventListener('btec-recent-updated', sync);
      window.removeEventListener('storage', sync);
      unsubPages();
    };
  }, []);

  const trimmed = searchQuery.trim().toLowerCase();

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
          <section aria-labelledby="quick-access-heading" className="flex flex-col gap-2.5 sm:gap-3">
            <h2
              id="quick-access-heading"
              className="font-headline font-bold text-base sm:text-lg text-[#0F172A] dark:text-[#FFFFFF]"
            >
              Quick Access
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
              {/* 1. Notes */}
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="h-full bg-card-lavender dark:bg-[#0B162B] border border-transparent dark:border-[#2563EB]/40 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-icon-purple text-white flex items-center justify-center shrink-0">
                    <Icon name="description" className="text-[20px] sm:text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[18px] sm:text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[14px] sm:text-[15px] text-[#0F172A] dark:text-white leading-snug">Notes</h3>
                  <p className="text-[11px] sm:text-xs text-[#474556] dark:text-[#A3A3A3] leading-snug mt-0.5">Lecture notes &amp; lab reports</p>
                </div>
              </button>

              {/* 2. Syllabus */}
              <button
                type="button"
                onClick={() => onNavigate('syllabus')}
                className="h-full bg-card-sky dark:bg-[#0D1626] border border-transparent dark:border-[#2563EB]/40 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-icon-blue text-white flex items-center justify-center shrink-0">
                    <Icon name="menu_book" className="text-[20px] sm:text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[18px] sm:text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[14px] sm:text-[15px] text-[#0F172A] dark:text-white leading-snug">Syllabus</h3>
                  <p className="text-[11px] sm:text-xs text-[#474556] dark:text-[#A3A3A3] leading-snug mt-0.5">Level 1–4, Term I–II</p>
                </div>
              </button>

              {/* 3. Pinned */}
              <button
                type="button"
                onClick={() => onNavigate('saved')}
                className="h-full bg-card-cream dark:bg-[#1C1709] border border-transparent dark:border-[#4A3410] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-icon-amber text-white flex items-center justify-center shrink-0">
                    <Icon name="bookmark" className="text-[20px] sm:text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[18px] sm:text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[14px] sm:text-[15px] text-[#0F172A] dark:text-white leading-snug">Pinned</h3>
                  <p className="text-[11px] sm:text-xs text-[#474556] dark:text-[#A3A3A3] leading-snug mt-0.5">Saved &amp; bookmarked files</p>
                </div>
              </button>

              {/* 4. Questionbank */}
              <button
                type="button"
                onClick={() => onNavigate('questionbank')}
                className="h-full bg-[#E7F8EE] dark:bg-[#0B1E14] border border-transparent dark:border-[#1B4A31] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#15803D] text-white flex items-center justify-center shrink-0">
                    <Icon name="quiz" className="text-[20px] sm:text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[18px] sm:text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[14px] sm:text-[15px] text-[#0F172A] dark:text-white leading-snug">Questionbank</h3>
                  <p className="text-[11px] sm:text-xs text-[#474556] dark:text-[#A3A3A3] leading-snug mt-0.5">Past exams &amp; solutions</p>
                </div>
              </button>

              {/* 5. Submit PDF */}
              <button
                type="button"
                onClick={onQuickAdd}
                className="h-full bg-[#EFF6FF] dark:bg-[#0B162B] border border-transparent dark:border-[#2563EB]/40 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                    <Icon name="upload_file" className="text-[20px] sm:text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[18px] sm:text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[14px] sm:text-[15px] text-[#0F172A] dark:text-white leading-snug">Submit PDF</h3>
                  <p className="text-[11px] sm:text-xs text-[#474556] dark:text-[#A3A3A3] leading-snug mt-0.5">Share notes &amp; reports</p>
                </div>
              </button>

              {/* 6. Blood */}
              <button
                type="button"
                onClick={() => onNavigate('community', { communityTab: 'blood' })}
                className="h-full bg-card-rose dark:bg-[#1F0F14] border border-transparent dark:border-[#4C1D2A] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left transition-transform duration-150 active:scale-[0.98] hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-icon-coral text-white flex items-center justify-center shrink-0">
                    <Icon name="bloodtype" className="text-[20px] sm:text-[22px]" />
                  </span>
                  <Icon name="chevron_right" className="text-[18px] sm:text-[20px] text-[#474556] dark:text-[#C8C4D9]" />
                </div>
                <div>
                  <h3 className="font-title font-bold text-[14px] sm:text-[15px] text-[#0F172A] dark:text-white leading-snug">Blood</h3>
                  <p className="text-[11px] sm:text-xs text-[#474556] dark:text-[#A3A3A3] leading-snug mt-0.5">Donor directory &amp; contacts</p>
                </div>
              </button>
            </div>
          </section>

          {/* Mobile Web Only — Direct Android App Download Card */}
          {!isRunningAsApp() && (
            <section className="lg:hidden">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-[#071D17] dark:to-[#0A1A1A] border border-emerald-200/80 dark:border-emerald-900/60 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Icon name="android" className="text-[22px]" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-headline font-bold text-sm text-[#0F172A] dark:text-white leading-tight truncate">
                      Get the Android App
                    </h3>
                    <p className="text-[11px] text-[#475569] dark:text-[#9CA3AF] truncate">
                      Offline PDF cache • ~15 MB • No ads
                    </p>
                  </div>
                </div>
                <a
                  href="/download/btec-notebook.apk"
                  download="BTEC-NOTEBOOK.apk"
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-xs font-semibold shrink-0 shadow-sm active:scale-[0.98] transition-all"
                >
                  <Icon name="download" className="text-[16px]" />
                  <span>APK</span>
                </a>
              </div>
            </section>
          )}

          {/* Recently Viewed — Clean Horizontal Row Cards */}
          <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="recent-heading"
                className="font-headline font-bold text-lg text-[#0F172A] dark:text-[#FFFFFF]"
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
                  className="text-xs font-bold text-brand-purple dark:text-[#60A5FA] hover:underline"
                >
                  View All
                </button>
              </div>
            </div>

            {recentViewed.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] p-6 text-center flex flex-col items-center gap-2">
                <Icon name="history" className="text-[28px] text-[#64748B] dark:text-[#A3A3A3]" />
                <p className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white">
                  No recently viewed files yet
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#A3A3A3]">
                  Open any note or syllabus PDF and it will appear here for quick access.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {recentViewed.map((item) => (
                  <div
                    key={item.url}
                    className="flex items-center gap-2 p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] hover:border-primary/50 transition-colors shadow-sm btec-fade-up"
                  >
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (openInAppPdf(item.title, item.url, item.embedUrl)) {
                          e.preventDefault();
                        }
                      }}
                      className="flex items-center gap-3.5 flex-1 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                    >
                      <div className="w-12 h-12 rounded-xl bg-card-lavender dark:bg-[#2563EB]/20 text-brand-purple dark:text-[#60A5FA] flex flex-col items-center justify-center shrink-0 font-mono font-bold text-[10px] leading-tight text-center px-1">
                        <span className="truncate max-w-full">{item.subjectCode || 'DOC'}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-title font-bold text-sm text-[#0F172A] dark:text-white truncate">
                          {item.title}
                        </h3>
                        <p className="text-[11.5px] text-[#64748B] dark:text-[#9CA3AF] truncate">
                          {formatCategoryLabel(item.category || 'Academic Note')}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {formatPageBadge(resolvePageCount(item.url, item.pageCount)) && (
                          <span className="px-2 py-1 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1] font-mono text-[10px] font-semibold">
                            {formatPageBadge(resolvePageCount(item.url, item.pageCount))}
                          </span>
                        )}
                        <span className="px-2.5 py-1 rounded-full bg-badge-pdf-bg text-badge-pdf-text dark:bg-blue-950/70 dark:text-blue-300 font-mono text-[10px] font-bold">
                          {item.platform === 'Telegram' ? 'TG' : 'PDF'}
                        </span>
                      </div>
                    </a>
                    <button
                      type="button"
                      title="Report PDF"
                      aria-label="Report PDF"
                      onClick={() =>
                        openReportPdf({
                          title: item.title,
                          url: item.url,
                          subjectCode: item.subjectCode || 'UNKNOWN',
                          category: (item.category as ResourceCategory) || 'Class Notes',
                        })
                      }
                      className="w-8 h-8 inline-flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15 text-[#64748B] dark:text-[#A3A3A3] shrink-0 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Icon name="flag" className="text-[16px]" />
                    </button>
                  </div>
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
            {loading && matchedResources.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-32 rounded-card bg-[#F1F5F9] dark:bg-[#141414] animate-pulse" />
                ))}
              </div>
            ) : matchedResources.length === 0 ? (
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
                    resourceId={item.id}
                    department={item.department}
                    level={item.level}
                    term={item.term}
                    title={item.title}
                    description={item.description}
                    subjectCode={item.subjectCode}
                    platform={item.platform}
                    url={item.url}
                    uploadDate={item.uploadDate}
                    category={item.category}
                    pageCount={item.pageCount}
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
