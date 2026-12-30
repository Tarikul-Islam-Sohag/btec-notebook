import { useEffect, useMemo, useState, type CSSProperties } from 'react';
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
import {
  clearRecentViewed,
  loadRecentViewed,
  recordRecentViewed,
  type RecentViewedItem,
} from '../lib/recentViewed';
import { canonicalPdfKey } from '../lib/pinnedFiles';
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

function normalizeQueryText(value?: string): string {
  return (value ?? '').toLowerCase().replace(/[-_\s]+/g, ' ').trim();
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
  const normalizedTrimmed = normalizeQueryText(searchQuery);

  const matchedSubjects = useMemo(() => {
    if (!trimmed) return [];
    return subjects
      .filter((s) => {
        const raw = `${s.code ?? ''} ${s.name ?? ''} ${s.department ?? ''} l${s.level}-t${s.term} level ${s.level}`.toLowerCase();
        return (
          raw.includes(trimmed) ||
          (normalizedTrimmed.length > 0 && normalizeQueryText(raw).includes(normalizedTrimmed))
        );
      })
      .slice(0, 6);
  }, [subjects, trimmed, normalizedTrimmed]);

  const matchedResources = useMemo(() => {
    if (!trimmed) return [];
    return resources
      .filter((r) => {
        const raw = `${r.title ?? ''} ${r.subjectCode ?? ''} ${r.department ?? ''} ${r.category ?? ''} ${formatCategoryLabel(r.category ?? '')} ${r.description ?? ''} l${r.level}-t${r.term} level ${r.level} term ${r.term}`.toLowerCase();
        return (
          raw.includes(trimmed) ||
          (normalizedTrimmed.length > 0 && normalizeQueryText(raw).includes(normalizedTrimmed))
        );
      })
      .sort((a, b) => (b.uploadDate ?? '').localeCompare(a.uploadDate ?? ''));
  }, [resources, trimmed, normalizedTrimmed]);

  return (
    <div className="flex flex-col gap-6 btec-fade-in">
      {!trimmed && (
        <>
          {/* Quick Access 2x3 Pastel Grid — Exact Screenshot Match */}
          <section aria-labelledby="quick-access-heading" className="flex flex-col gap-2.5 sm:gap-3">
            <h2
              id="quick-access-heading"
              className="font-headline font-bold text-base sm:text-lg text-[#0F172A] dark:text-[#FFFFFF] btec-fade-up"
            >
              Quick Access
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
              {/* 1. Notes */}
              <div className="btec-stagger h-full" style={{ '--i': 0 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => onNavigate('notes')}
                  className="w-full h-full bg-card-lavender dark:bg-[#0B162B] border border-transparent dark:border-[#2563EB]/40 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left btec-press hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              </div>

              {/* 2. Syllabus */}
              <div className="btec-stagger h-full" style={{ '--i': 1 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => onNavigate('syllabus')}
                  className="w-full h-full bg-card-sky dark:bg-[#0D1626] border border-transparent dark:border-[#2563EB]/40 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left btec-press hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              </div>

              {/* 3. Pinned */}
              <div className="btec-stagger h-full" style={{ '--i': 2 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => onNavigate('saved')}
                  className="w-full h-full bg-card-cream dark:bg-[#1C1709] border border-transparent dark:border-[#4A3410] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left btec-press hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              </div>

              {/* 4. Questionbank */}
              <div className="btec-stagger h-full" style={{ '--i': 3 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => onNavigate('questionbank')}
                  className="w-full h-full bg-[#E7F8EE] dark:bg-[#0B1E14] border border-transparent dark:border-[#1B4A31] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left btec-press hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              </div>

              {/* 5. Submit PDF */}
              <div className="btec-stagger h-full" style={{ '--i': 4 } as CSSProperties}>
                <button
                  type="button"
                  onClick={onQuickAdd}
                  className="w-full h-full bg-[#EFF6FF] dark:bg-[#0B162B] border border-transparent dark:border-[#2563EB]/40 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left btec-press hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              </div>

              {/* 6. Blood */}
              <div className="btec-stagger h-full" style={{ '--i': 5 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => onNavigate('community', { communityTab: 'blood' })}
                  className="w-full h-full bg-card-rose dark:bg-[#1F0F14] border border-transparent dark:border-[#4C1D2A] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between gap-3 sm:gap-4 text-left btec-press hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
            </div>
          </section>

          {/* Mobile Web Only — Direct Android App Download Card */}
          {!isRunningAsApp() && (
            <section className="lg:hidden btec-fade-up">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-[#071D17] dark:to-[#0A1A1A] border border-emerald-200/80 dark:border-emerald-900/60 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Icon name="android" className="text-[22px]" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-headline font-bold text-sm text-[#0F172A] dark:text-white leading-tight truncate">
                      Get the Android App
                    </h3>
                    <p className="text-[11px] text-[#475569] dark:text-[#9CA3AF] leading-snug">
                      Offline PDFs • ~15 MB • No ads
                    </p>
                  </div>
                </div>
                <a
                  href="/download/btec-notebook.apk"
                  download="BTEC-NOTEBOOK.apk"
                  aria-label="Download BTEC NOTEBOOK Android APK"
                  className="btec-cta-shine inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-xs font-bold shrink-0 shadow-md shadow-emerald-600/25 btec-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Icon name="download" className="text-[17px]" filled />
                  <span>Download</span>
                </a>
              </div>
            </section>
          )}

          {/* Recently Viewed — Clean Horizontal Row Cards */}
          <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 btec-fade-up">
              <h2
                id="recent-heading"
                className="font-headline font-bold text-lg text-[#0F172A] dark:text-[#FFFFFF]"
              >
                Recently Viewed
              </h2>
              <div className="flex items-center gap-1.5">
                {recentViewed.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear recently viewed files"
                    onClick={() => {
                      clearRecentViewed();
                      setRecentViewed([]);
                    }}
                    className="min-h-[36px] px-2.5 py-1.5 -my-1 rounded-lg inline-flex items-center text-xs font-semibold text-[#64748B] dark:text-[#A3A3A3] hover:text-rose-500 dark:hover:text-rose-400 transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('notes')}
                  className="min-h-[36px] px-2.5 py-1.5 -my-1 rounded-lg inline-flex items-center text-xs font-bold text-brand-purple dark:text-[#60A5FA] hover:underline btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  View All
                </button>
              </div>
            </div>

            {recentViewed.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] p-6 text-center flex flex-col items-center gap-2 btec-fade-up">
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
                {recentViewed.map((item, idx) => {
                  const detectedPages = resolvePageCount(item.url, item.pageCount);
                  const pageBadge = formatPageBadge(detectedPages);
                  return (
                    <div
                      key={canonicalPdfKey(item.url)}
                      style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                      className="flex items-center gap-2 p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] hover:border-primary/50 transition-colors shadow-sm btec-stagger"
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
                            embedUrl: item.embedUrl,
                            category: item.category,
                            pageCount: detectedPages,
                          });
                          if (openInAppPdf(item.title, item.url, item.embedUrl)) {
                            e.preventDefault();
                          }
                        }}
                        className="flex items-center gap-3 sm:gap-3.5 flex-1 min-w-0 btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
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
                          {pageBadge && (
                            <span className="px-2 py-1 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1] font-mono text-[10px] font-semibold tabular-nums">
                              {pageBadge}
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
                        aria-label={`Report ${item.title}`}
                        onClick={() =>
                          openReportPdf({
                            title: item.title,
                            url: item.url,
                            subjectCode: item.subjectCode || 'UNKNOWN',
                            category: (item.category as ResourceCategory) || 'Class Notes',
                          })
                        }
                        className="w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15 text-[#64748B] dark:text-[#A3A3A3] shrink-0 btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Icon name="flag" className="text-[16px]" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {trimmed && (
        <>
          {matchedSubjects.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-white btec-fade-up">
                Subjects ({matchedSubjects.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {matchedSubjects.map((subj, idx) => (
                  <div
                    key={subj.id}
                    className="btec-stagger h-full"
                    style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate('notes', { subject: subj })}
                      className={`w-full h-full pastel-card-lift btec-press text-left p-4 flex items-center justify-between gap-3 ${DEPT_PASTEL[subj.department]}`}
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
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-white btec-fade-up">
              Files ({matchedResources.length})
            </h2>
            {loading && matchedResources.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-32 rounded-card btec-skeleton border border-[#E2E8F0]/60 dark:border-[#262626]"
                  />
                ))}
              </div>
            ) : matchedResources.length === 0 ? (
              <div className="rounded-card bg-[#F8FAFC] dark:bg-[#111111] border border-[#CBD5E1] dark:border-[#262626] p-8 text-center btec-fade-up">
                <p className="text-sm text-[#64748B] dark:text-[#A3A3A3]">
                  No matching notes found for &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                {matchedResources.map((item, idx) => (
                  <div
                    key={item.id}
                    className="btec-stagger h-full"
                    style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                  >
                    <ResourceCard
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
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <button
        type="button"
        onClick={onQuickAdd}
        className="dashed-add-card btec-press p-6 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Icon name="note_add" className="text-[22px] text-primary dark:text-[#60A5FA]" />
        <span className="font-label text-sm font-semibold">Submit a Note or Link</span>
      </button>
    </div>
  );
}
