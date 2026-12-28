import { useMemo, useState } from 'react';
import type { LabReportItem, ResourceItem } from '../types';
import { Icon } from '../components/Icons';

interface AdminPageProps {
  pendingResources: ResourceItem[];
  pendingLabs: LabReportItem[];
  searchQuery: string;
  onApproveResource: (id: string) => Promise<void>;
  onDeleteResource: (id: string) => Promise<void>;
  onApproveLab: (id: string) => Promise<void>;
  onDeleteLab: (id: string) => Promise<void>;
}

export function AdminPage({
  pendingResources,
  pendingLabs,
  searchQuery,
  onApproveResource,
  onDeleteResource,
  onApproveLab,
  onDeleteLab,
}: AdminPageProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const q = searchQuery.trim().toLowerCase();

  const visibleResources = useMemo(() => {
    if (!q) return pendingResources;
    return pendingResources.filter((r) =>
      `${r.title} ${r.subjectCode} ${r.category} ${r.submittedBy} ${r.url}`.toLowerCase().includes(q)
    );
  }, [pendingResources, q]);

  const visibleLabs = useMemo(() => {
    if (!q) return pendingLabs;
    return pendingLabs.filter((l) =>
      `${l.title} ${l.subjectCode} ${l.url}`.toLowerCase().includes(q)
    );
  }, [pendingLabs, q]);

  const totalPending = visibleResources.length + visibleLabs.length;

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  function compactUrl(url: string): string {
    return url.replace(/^https:\/\//, '').slice(0, 38) + (url.length > 46 ? '...' : '');
  }

  return (
    <section aria-label="Pending Submissions Queue" className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-headline font-bold text-xl text-[#0F172A] dark:text-[#FFFFFF]">
          Pending Resource Queue
        </h2>
        <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-pastel-yellow text-on-pastel-yellow dark:bg-amber-950/70 dark:text-amber-200 tabular-nums">
          {totalPending} Pending
        </span>
      </div>

      {totalPending === 0 ? (
        <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-10 text-center flex flex-col items-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-success dark:text-emerald-300 flex items-center justify-center">
            <Icon name="task_alt" className="text-[28px]" filled />
          </div>
          <h3 className="font-headline font-semibold text-base text-[#0F172A] dark:text-[#FFFFFF]">
            All caught up
          </h3>
          <p className="text-xs text-[#475569] dark:text-[#A3A3A3]">
            No pending submissions waiting for review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {visibleResources.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <article
                key={item.id}
                className="h-full rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-5 flex flex-col justify-between gap-4"
              >
                <header className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-semibold text-primary dark:text-[#B4C5FF]">
                      {item.subjectCode} • {item.category}
                    </span>
                    <h3 className="font-headline font-semibold text-base text-[#0F172A] dark:text-[#FFFFFF] mt-1 leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-pastel-yellow text-on-pastel-yellow shrink-0">
                    pending
                  </span>
                </header>

                <div className="flex flex-col gap-1.5">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-primary dark:text-[#B4C5FF] underline truncate"
                  >
                    <Icon name="link" className="text-[15px] shrink-0" />
                    <span className="truncate">{compactUrl(item.url)}</span>
                  </a>
                  <p className="text-xs text-[#475569] dark:text-[#A3A3A3]">
                    Submitted by: {item.submittedBy}
                  </p>
                </div>

                <footer className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(item.id, () => onDeleteResource(item.id))}
                    className="px-4 py-1.5 rounded-xl bg-error-container text-error-on-container hover:bg-error hover:text-white font-label text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(item.id, () => onApproveResource(item.id))}
                    className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-label text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Approve
                  </button>
                </footer>
              </article>
            );
          })}

          {visibleLabs.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <article
                key={item.id}
                className="h-full rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-5 flex flex-col justify-between gap-4"
              >
                <header className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-semibold text-primary dark:text-[#B4C5FF]">
                      {item.subjectCode} • Lab Report
                    </span>
                    <h3 className="font-headline font-semibold text-base text-[#0F172A] dark:text-[#FFFFFF] mt-1 leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-pastel-yellow text-on-pastel-yellow shrink-0">
                    pending
                  </span>
                </header>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-primary dark:text-[#B4C5FF] underline truncate"
                >
                  <Icon name="link" className="text-[15px] shrink-0" />
                  <span className="truncate">{compactUrl(item.url)}</span>
                </a>

                <footer className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(item.id, () => onDeleteLab(item.id))}
                    className="px-4 py-1.5 rounded-xl bg-error-container text-error-on-container hover:bg-error hover:text-white font-label text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runAction(item.id, () => onApproveLab(item.id))}
                    className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-label text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Approve
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
