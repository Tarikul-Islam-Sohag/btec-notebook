import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  BloodDonor,
  BloodGroup,
  DepartmentCode,
  LabReportItem,
  PdfReportItem,
  ResourceCategory,
  ResourceItem,
  Subject,
  SyllabusItem,
  TrashItem,
} from '../types';
import {
  BLOOD_GROUPS,
  DEPT_ORDER,
  RESOURCE_CATEGORIES,
  detectPlatform,
  formatCategoryLabel,
  formatDisplayDate,
  isValidResourceUrl,
} from '../types';
import { Icon } from '../components/Icons';

type AdminSection = 'overview' | 'pending' | 'reports' | 'resources' | 'syllabus' | 'subjects' | 'donors' | 'trash';

interface AdminPageProps {
  departmentsCount: number;
  subjects: Subject[];
  resources: ResourceItem[];
  pendingResources: ResourceItem[];
  pendingLabs: LabReportItem[];
  pdfReports: PdfReportItem[];
  syllabus: SyllabusItem[];
  bloodDonors: BloodDonor[];
  trashItems: TrashItem[];
  searchQuery: string;
  onApproveResource: (id: string) => Promise<void>;
  onDeleteResource: (id: string) => Promise<void>;
  onApproveLab: (id: string) => Promise<void>;
  onDeleteLab: (id: string) => Promise<void>;
  onCreateResourceAdmin: (payload: {
    subject: Subject;
    title: string;
    url: string;
    category: ResourceCategory;
    description: string;
  }) => Promise<void>;
  onUpdateResourceAdmin: (
    item: ResourceItem,
    payload: {
      title: string;
      url: string;
      category: ResourceCategory;
      description: string;
      department: DepartmentCode;
      level: number;
      term: number;
      subjectCode: string;
      status: 'pending' | 'approved';
    }
  ) => Promise<void>;
  onCreateSyllabusAdmin: (payload: Omit<SyllabusItem, 'id' | 'updatedDate' | 'platform'>) => Promise<void>;
  onUpdateSyllabusAdmin: (
    id: string,
    payload: Omit<SyllabusItem, 'id' | 'updatedDate' | 'platform'>
  ) => Promise<void>;
  onDeleteSyllabusAdmin: (id: string) => Promise<void>;
  onCreateSubjectAdmin: (payload: Omit<Subject, 'id'>) => Promise<void>;
  onUpdateSubjectAdmin: (id: string, payload: Omit<Subject, 'id'>) => Promise<void>;
  onDeleteSubjectAdmin: (id: string) => Promise<void>;
  onCreateDonorAdmin: (payload: Omit<BloodDonor, 'id'>) => Promise<void>;
  onUpdateDonorAdmin: (id: string, payload: Omit<BloodDonor, 'id'>) => Promise<void>;
  onDeleteDonorAdmin: (id: string) => Promise<void>;
  onRestoreTrash: (item: TrashItem) => Promise<void>;
  onDeleteTrashForever: (id: string) => Promise<void>;
  onCleanExpiredTrash: () => Promise<void>;
  onApproveReport: (report: PdfReportItem) => Promise<void>;
  onRejectReport: (id: string) => Promise<void>;
}

const SECTION_TABS: { id: AdminSection; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'pending', label: 'Pending', icon: 'pending_actions' },
  { id: 'reports', label: 'Reports', icon: 'flag' },
  { id: 'resources', label: 'Resources', icon: 'folder_open' },
  { id: 'syllabus', label: 'Syllabus', icon: 'assignment' },
  { id: 'subjects', label: 'Subjects', icon: 'menu_book' },
  { id: 'donors', label: 'Donors', icon: 'bloodtype' },
  { id: 'trash', label: 'Trash', icon: 'delete' },
];

export function AdminPage({
  departmentsCount,
  subjects,
  resources,
  pendingResources,
  pendingLabs,
  pdfReports,
  syllabus,
  bloodDonors,
  trashItems,
  searchQuery,
  onApproveResource,
  onDeleteResource,
  onApproveLab,
  onDeleteLab,
  onCreateResourceAdmin,
  onUpdateResourceAdmin,
  onCreateSyllabusAdmin,
  onUpdateSyllabusAdmin,
  onDeleteSyllabusAdmin,
  onCreateSubjectAdmin,
  onUpdateSubjectAdmin,
  onDeleteSubjectAdmin,
  onCreateDonorAdmin,
  onUpdateDonorAdmin,
  onDeleteDonorAdmin,
  onRestoreTrash,
  onDeleteTrashForever,
  onCleanExpiredTrash,
  onApproveReport,
  onRejectReport,
}: AdminPageProps) {
  const [section, setSection] = useState<AdminSection>(
    pendingResources.length + pendingLabs.length > 0 ? 'pending' : 'overview'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterDept, setFilterDept] = useState<DepartmentCode | 'ALL'>('ALL');
  const [filterLevel, setFilterLevel] = useState<number | 0>(0);
  const [filterTerm, setFilterTerm] = useState<number | 0>(0);
  const [filterCategory, setFilterCategory] = useState<ResourceCategory | 'ALL'>('ALL');

  const [resourceModal, setResourceModal] = useState<{ open: boolean; editing: ResourceItem | null }>({
    open: false,
    editing: null,
  });
  const [syllabusModal, setSyllabusModal] = useState<{ open: boolean; editing: SyllabusItem | null }>({
    open: false,
    editing: null,
  });
  const [subjectModal, setSubjectModal] = useState<{ open: boolean; editing: Subject | null }>({
    open: false,
    editing: null,
  });
  const [donorModal, setDonorModal] = useState<{ open: boolean; editing: BloodDonor | null }>({
    open: false,
    editing: null,
  });

  const q = searchQuery.trim().toLowerCase();
  const totalPending = pendingResources.length + pendingLabs.length;

  const visiblePendingRes = useMemo(() => {
    if (!q) return pendingResources;
    return pendingResources.filter((r) =>
      `${r.title} ${r.subjectCode} ${r.category} ${r.submittedBy} ${r.url}`.toLowerCase().includes(q)
    );
  }, [pendingResources, q]);

  const visiblePendingLabs = useMemo(() => {
    if (!q) return pendingLabs;
    return pendingLabs.filter((l) =>
      `${l.title} ${l.subjectCode} ${l.url}`.toLowerCase().includes(q)
    );
  }, [pendingLabs, q]);

  const visibleResources = useMemo(() => {
    return resources
      .filter((r) => {
        if (filterDept !== 'ALL' && r.department !== filterDept) return false;
        if (filterLevel !== 0 && r.level !== filterLevel) return false;
        if (filterTerm !== 0 && r.term !== filterTerm) return false;
        if (filterCategory !== 'ALL' && r.category !== filterCategory) return false;
        if (!q) return true;
        return `${r.title} ${r.subjectCode} ${r.category} ${r.department} ${r.submittedBy} ${r.url}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => (b.uploadDate || '').localeCompare(a.uploadDate || ''));
  }, [resources, filterDept, filterLevel, filterTerm, filterCategory, q]);

  const visibleSyllabus = useMemo(() => {
    return syllabus
      .filter((s) => {
        if (filterDept !== 'ALL' && s.department !== filterDept) return false;
        if (filterLevel !== 0 && s.level !== filterLevel) return false;
        if (filterTerm !== 0 && s.term !== filterTerm) return false;
        if (!q) return true;
        return `${s.title} ${s.subjectCode} ${s.subjectName} ${s.department}`.toLowerCase().includes(q);
      })
      .sort((a, b) => `${a.department}-${a.level}-${a.term}`.localeCompare(`${b.department}-${b.level}-${b.term}`));
  }, [syllabus, filterDept, filterLevel, filterTerm, q]);

  const visibleSubjects = useMemo(() => {
    return subjects
      .filter((s) => {
        if (filterDept !== 'ALL' && s.department !== filterDept) return false;
        if (filterLevel !== 0 && s.level !== filterLevel) return false;
        if (filterTerm !== 0 && s.term !== filterTerm) return false;
        if (!q) return true;
        return `${s.code} ${s.name} ${s.department}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [subjects, filterDept, filterLevel, filterTerm, q]);

  const visibleDonors = useMemo(() => {
    return bloodDonors
      .filter((d) => {
        if (filterDept !== 'ALL' && d.department !== filterDept) return false;
        if (!q) return true;
        return `${d.name} ${d.bloodGroup} ${d.location} ${d.contactNumber} ${d.department}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name));
  }, [bloodDonors, filterDept, q]);

  const deptCounts = useMemo(() => {
    return DEPT_ORDER.map((code) => ({
      code,
      subjects: subjects.filter((s) => s.department === code).length,
      resources: resources.filter((r) => r.department === code).length,
      syllabus: syllabus.filter((s) => s.department === code).length,
    }));
  }, [subjects, resources, syllabus]);

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } catch (err) {
      console.error('Admin action failed:', err);
    } finally {
      setBusyId(null);
    }
  }

  function compactUrl(url: string): string {
    return url.replace(/^https:\/\//, '').slice(0, 42) + (url.length > 50 ? '...' : '');
  }

  function confirmDelete(label: string, id: string, fn: () => Promise<void>) {
    if (!window.confirm(`Move "${label}" to Trash? You can recover it within 30 days.`)) return;
    runAction(id, fn);
  }

  const showDeptFilters =
    section === 'resources' || section === 'syllabus' || section === 'subjects' || section === 'donors';
  const showLevelTermFilters = section === 'resources' || section === 'syllabus' || section === 'subjects';

  return (
    <section aria-label="Admin Panel" className="flex flex-col gap-5">
      {/* Admin Section Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {SECTION_TABS.map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-label text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                active
                  ? 'bg-primary text-white border-primary'
                  : 'bg-[#F8FAFC] dark:bg-[#141414] text-[#475569] dark:text-[#A3A3A3] border-[#CBD5E1] dark:border-[#262626] hover:border-primary/50'
              }`}
            >
              <Icon name={tab.icon} className="text-[16px]" filled={active} />
              <span>{tab.label}</span>
              {tab.id === 'pending' && totalPending > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-pastel-yellow text-on-pastel-yellow'
                  }`}
                >
                  {totalPending}
                </span>
              )}
              {tab.id === 'reports' && pdfReports.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200'
                  }`}
                >
                  {pdfReports.length}
                </span>
              )}
              {tab.id === 'trash' && trashItems.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200'
                  }`}
                >
                  {trashItems.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            <StatCard label="Pending" value={totalPending} icon="pending_actions" accent="amber" onClick={() => setSection('pending')} />
            <StatCard label="Reports" value={pdfReports.length} icon="flag" accent="rose" onClick={() => setSection('reports')} />
            <StatCard label="Resources" value={resources.length} icon="folder_open" accent="blue" onClick={() => setSection('resources')} />
            <StatCard label="Subjects" value={subjects.length} icon="menu_book" accent="indigo" onClick={() => setSection('subjects')} />
            <StatCard label="Syllabus" value={syllabus.length} icon="assignment" accent="emerald" onClick={() => setSection('syllabus')} />
            <StatCard label="Blood Donors" value={bloodDonors.length} icon="bloodtype" accent="slate" onClick={() => setSection('donors')} />
          </div>

          <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-5 flex flex-col gap-4">
            <h2 className="font-headline font-bold text-base text-[#0F172A] dark:text-[#FFFFFF]">
              Department Breakdown ({departmentsCount})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {deptCounts.map((d) => (
                <div
                  key={d.code}
                  className="rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-headline font-bold text-sm text-primary dark:text-[#B4C5FF]">
                      {d.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterDept(d.code);
                        setSection('resources');
                      }}
                      className="text-[11px] font-semibold text-[#475569] dark:text-[#A3A3A3] hover:text-primary"
                    >
                      Manage →
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#475569] dark:text-[#A3A3A3]">
                    <span>Subjects: <strong className="text-[#0F172A] dark:text-white">{d.subjects}</strong></span>
                    <span>Files: <strong className="text-[#0F172A] dark:text-white">{d.resources}</strong></span>
                  </div>
                  <div className="text-xs text-[#475569] dark:text-[#A3A3A3]">
                    Syllabus PDFs: <strong className="text-[#0F172A] dark:text-white">{d.syllabus}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-5 flex flex-col gap-3">
            <h2 className="font-headline font-bold text-base text-[#0F172A] dark:text-[#FFFFFF]">
              Quick Actions
            </h2>
            <div className="flex flex-wrap gap-2">
              <ActionChip icon="add_circle" label="Publish Resource" onClick={() => setResourceModal({ open: true, editing: null })} />
              <ActionChip icon="upload_file" label="Add Syllabus PDF" onClick={() => setSyllabusModal({ open: true, editing: null })} />
              <ActionChip icon="bookmark_add" label="Add Subject" onClick={() => setSubjectModal({ open: true, editing: null })} />
              <ActionChip icon="person_add" label="Add Blood Donor" onClick={() => setDonorModal({ open: true, editing: null })} />
            </div>
          </div>
        </div>
      )}

      {/* Shared Filters Bar */}
      {showDeptFilters && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Department"
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value as DepartmentCode | 'ALL')}
              className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Depts</option>
              {DEPT_ORDER.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            {showLevelTermFilters && (
              <>
                <select
                  aria-label="Filter by Level"
                  value={filterLevel}
                  onChange={(e) => setFilterLevel(Number(e.target.value))}
                  className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3 py-1.5 text-xs font-semibold"
                >
                  <option value={0}>All Levels</option>
                  {[1, 2, 3, 4].map((l) => (
                    <option key={l} value={l}>Level {l}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter by Term"
                  value={filterTerm}
                  onChange={(e) => setFilterTerm(Number(e.target.value))}
                  className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3 py-1.5 text-xs font-semibold"
                >
                  <option value={0}>All Terms</option>
                  <option value={1}>Term I</option>
                  <option value={2}>Term II</option>
                </select>
              </>
            )}
            {section === 'resources' && (
              <select
                aria-label="Filter by Category"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value as ResourceCategory | 'ALL')}
                className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">All Categories</option>
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{formatCategoryLabel(c)}</option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (section === 'resources') setResourceModal({ open: true, editing: null });
              if (section === 'syllabus') setSyllabusModal({ open: true, editing: null });
              if (section === 'subjects') setSubjectModal({ open: true, editing: null });
              if (section === 'donors') setDonorModal({ open: true, editing: null });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white font-label text-xs font-semibold transition-colors"
          >
            <Icon name="add" className="text-[17px]" />
            <span>
              {section === 'resources' && 'Add Resource'}
              {section === 'syllabus' && 'Add Syllabus'}
              {section === 'subjects' && 'Add Subject'}
              {section === 'donors' && 'Add Donor'}
            </span>
          </button>
        </div>
      )}

      {/* PENDING QUEUE */}
      {section === 'pending' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-[#FFFFFF]">
              Pending Approval Queue
            </h2>
            <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-pastel-yellow text-on-pastel-yellow dark:bg-amber-950/70 dark:text-amber-200 tabular-nums">
              {visiblePendingRes.length + visiblePendingLabs.length} Pending
            </span>
          </div>

          {visiblePendingRes.length + visiblePendingLabs.length === 0 ? (
            <EmptyBox icon="task_alt" title="All caught up" subtitle="No pending submissions waiting for review." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
              {visiblePendingRes.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <article
                    key={item.id}
                    className="h-full rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-5 flex flex-col justify-between gap-4"
                  >
                    <header className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-primary dark:text-[#B4C5FF]">
                          {item.subjectCode} • {formatCategoryLabel(item.category)}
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

              {visiblePendingLabs.map((item) => {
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
        </div>
      )}

      {/* PDF REPORTS */}
      {section === 'reports' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline font-bold text-lg text-[#0F172A] dark:text-[#FFFFFF]">
              PDF Reports &amp; Edit Requests
            </h2>
            <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 tabular-nums">
              {pdfReports.length} Pending
            </span>
          </div>

          {pdfReports.length === 0 ? (
            <EmptyBox icon="task_alt" title="No pending reports" subtitle="Students can report any PDF to remove, move, or rename it." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              {pdfReports
                .filter((rep) => {
                  if (!q) return true;
                  return `${rep.resourceTitle} ${rep.currentSubjectCode} ${rep.suggestedSubjectCode || ''} ${rep.suggestedTitle || ''} ${rep.reason || ''} ${rep.reportedBy}`
                    .toLowerCase()
                    .includes(q);
                })
                .map((rep) => {
                  const isBusy = busyId === rep.id;
                  const badgeStyle =
                    rep.action === 'remove'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200'
                      : rep.action === 'move'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200';
                  return (
                    <article
                      key={rep.id}
                      className="h-full rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-primary dark:text-[#B4C5FF]">
                            {rep.currentDepartment} L{rep.currentLevel}T{rep.currentTerm} • {rep.currentSubjectCode} • {rep.currentCategory}
                          </span>
                          <span className={`font-mono text-[10.5px] font-bold uppercase px-2.5 py-0.5 rounded-full shrink-0 ${badgeStyle}`}>
                            {rep.action}
                          </span>
                        </div>
                        <h3 className="font-headline font-semibold text-base text-[#0F172A] dark:text-white leading-snug">
                          {rep.resourceTitle}
                        </h3>

                        {rep.action === 'rename' && rep.suggestedTitle && (
                          <div className="rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#CBD5E1] dark:border-[#262626] p-2.5 text-xs">
                            <span className="text-[#64748B] block">Suggested new title:</span>
                            <strong className="text-emerald-700 dark:text-emerald-300">{rep.suggestedTitle}</strong>
                          </div>
                        )}

                        {rep.action === 'move' && (
                          <div className="rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#CBD5E1] dark:border-[#262626] p-2.5 text-xs">
                            <span className="text-[#64748B] block">Suggested new location:</span>
                            <strong className="text-sky-700 dark:text-sky-300 font-mono">
                              {rep.suggestedDepartment} L{rep.suggestedLevel}T{rep.suggestedTerm} • {rep.suggestedSubjectCode} • {rep.suggestedCategory}
                            </strong>
                          </div>
                        )}

                        {rep.action === 'remove' && (
                          <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-2.5 text-xs text-rose-700 dark:text-rose-200 font-medium">
                            Approving will move this PDF to the 30-day Trash bin.
                          </div>
                        )}

                        {rep.reason && (
                          <p className="text-xs text-[#475569] dark:text-[#A3A3A3]">
                            <strong>Reason:</strong> {rep.reason}
                          </p>
                        )}
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Reported by: {rep.reportedBy} • {formatDisplayDate(rep.createdAt)}
                        </p>
                      </div>

                      <footer className="flex items-center justify-end gap-2 pt-2 border-t border-[#CBD5E1]/60 dark:border-[#262626]">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runAction(rep.id, () => onRejectReport(rep.id))}
                          className="px-4 py-1.5 rounded-xl bg-[#E2E8F0] dark:bg-[#262626] text-[#0F172A] dark:text-white hover:bg-rose-600 hover:text-white font-label text-xs font-semibold transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runAction(rep.id, () => onApproveReport(rep))}
                          className={`px-4 py-1.5 rounded-xl text-white font-label text-xs font-semibold transition-colors disabled:opacity-50 ${
                            rep.action === 'remove'
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : 'bg-primary hover:bg-primary-hover'
                          }`}
                        >
                          {rep.action === 'remove' ? 'Approve & Remove' : 'Approve & Apply'}
                        </button>
                      </footer>
                    </article>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* RESOURCES CRUD */}
      {section === 'resources' && (
        <div className="flex flex-col gap-3">
          <div className="text-xs font-medium text-[#475569] dark:text-[#A3A3A3]">
            Showing <strong className="text-[#0F172A] dark:text-white">{visibleResources.length}</strong> of {resources.length} approved resources
          </div>
          {visibleResources.length === 0 ? (
            <EmptyBox icon="folder_off" title="No resources found" subtitle="Try changing filters or add a new resource." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {visibleResources.map((item) => (
                <article
                  key={item.id}
                  className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-primary dark:text-[#B4C5FF]">
                        {item.subjectCode} • {item.department} L{item.level}T{item.term}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-pastel-blue text-on-pastel-blue dark:bg-sky-950/70 dark:text-sky-200">
                        {item.platform}
                      </span>
                    </div>
                    <h3 className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white leading-snug">
                      {item.title}
                    </h3>
                    <span className="text-xs text-[#475569] dark:text-[#A3A3A3]">
                      {formatCategoryLabel(item.category)} • {formatDisplayDate(item.uploadDate)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#CBD5E1]/70 dark:border-[#262626]">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-primary dark:text-[#B4C5FF] hover:underline"
                    >
                      Open Link
                    </a>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setResourceModal({ open: true, editing: item })}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E2E8F0] dark:bg-[#262626] text-[#0F172A] dark:text-white hover:bg-primary hover:text-white transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => confirmDelete(item.title, item.id, () => onDeleteResource(item.id))}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-error-container text-error-on-container hover:bg-error hover:text-white transition-colors disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SYLLABUS CRUD */}
      {section === 'syllabus' && (
        <div className="flex flex-col gap-3">
          <div className="text-xs font-medium text-[#475569] dark:text-[#A3A3A3]">
            Showing <strong className="text-[#0F172A] dark:text-white">{visibleSyllabus.length}</strong> of {syllabus.length} syllabus PDFs
          </div>
          {visibleSyllabus.length === 0 ? (
            <EmptyBox icon="assignment" title="No syllabus PDFs found" subtitle="Add a syllabus entry or adjust filters." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {visibleSyllabus.map((item) => (
                <article
                  key={item.id}
                  className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-primary dark:text-[#B4C5FF]">
                      {item.department} • Level {item.level} Term {item.term}
                    </span>
                    <h3 className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white mt-0.5">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-[#A3A3A3] mt-0.5">
                      {item.subjectCode} — {item.subjectName}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#CBD5E1]/70 dark:border-[#262626]">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-primary dark:text-[#B4C5FF] hover:underline"
                    >
                      Open PDF
                    </a>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSyllabusModal({ open: true, editing: item })}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E2E8F0] dark:bg-[#262626] text-[#0F172A] dark:text-white hover:bg-primary hover:text-white transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => confirmDelete(item.title, item.id, () => onDeleteSyllabusAdmin(item.id))}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-error-container text-error-on-container hover:bg-error hover:text-white transition-colors disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBJECTS CRUD */}
      {section === 'subjects' && (
        <div className="flex flex-col gap-3">
          <div className="text-xs font-medium text-[#475569] dark:text-[#A3A3A3]">
            Showing <strong className="text-[#0F172A] dark:text-white">{visibleSubjects.length}</strong> of {subjects.length} subjects
          </div>
          {visibleSubjects.length === 0 ? (
            <EmptyBox icon="menu_book" title="No subjects found" subtitle="Add a new course or change filters." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {visibleSubjects.map((item) => {
                const fileCount = resources.filter(
                  (r) => r.subjectCode === item.code && r.department === item.department
                ).length;
                return (
                  <article
                    key={item.id}
                    className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-primary dark:text-[#B4C5FF]">
                          {item.code} • {item.department} L{item.level}T{item.term}
                        </span>
                        {item.isPractical && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-pastel-yellow text-on-pastel-yellow">
                            Lab
                          </span>
                        )}
                      </div>
                      <h3 className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white mt-1">
                        {item.name}
                      </h3>
                      <span className="text-xs text-[#475569] dark:text-[#A3A3A3]">
                        {fileCount} linked file{fileCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#CBD5E1]/70 dark:border-[#262626]">
                      <button
                        type="button"
                        onClick={() => setSubjectModal({ open: true, editing: item })}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E2E8F0] dark:bg-[#262626] text-[#0F172A] dark:text-white hover:bg-primary hover:text-white transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => confirmDelete(`${item.code} ${item.name}`, item.id, () => onDeleteSubjectAdmin(item.id))}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-error-container text-error-on-container hover:bg-error hover:text-white transition-colors disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BLOOD DONORS CRUD */}
      {section === 'donors' && (
        <div className="flex flex-col gap-3">
          <div className="text-xs font-medium text-[#475569] dark:text-[#A3A3A3]">
            Showing <strong className="text-[#0F172A] dark:text-white">{visibleDonors.length}</strong> of {bloodDonors.length} blood donors (public directory stays read-only)
          </div>
          {visibleDonors.length === 0 ? (
            <EmptyBox icon="bloodtype" title="No blood donors yet" subtitle="Add verified donors here to populate the directory." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {visibleDonors.map((d) => (
                <article
                  key={d.id}
                  className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white">
                        {d.name}
                      </h3>
                      <p className="text-xs text-[#475569] dark:text-[#A3A3A3] mt-0.5">
                        {d.department} Batch {d.batch} • {d.location}
                      </p>
                      <p className="font-mono text-xs text-[#0F172A] dark:text-[#E2E8F0] mt-1">
                        {d.contactNumber}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200">
                        {d.bloodGroup}
                      </span>
                      <span className={`text-[10px] font-semibold ${d.available ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#64748B]'}`}>
                        {d.available ? 'Available' : 'Unavailable'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#CBD5E1]/70 dark:border-[#262626]">
                    <button
                      type="button"
                      onClick={() => setDonorModal({ open: true, editing: d })}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E2E8F0] dark:bg-[#262626] text-[#0F172A] dark:text-white hover:bg-primary hover:text-white transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => confirmDelete(d.name, d.id, () => onDeleteDonorAdmin(d.id))}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-error-container text-error-on-container hover:bg-error hover:text-white transition-colors disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TRASH (30-Day Recovery) */}
      {section === 'trash' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline font-bold text-base text-[#0F172A] dark:text-white">
                Trash (30-Day Recovery)
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#A3A3A3]">
                Deleted resources, syllabus PDFs, subjects, lab reports & donors stay recoverable for 30 days.
              </p>
            </div>
            {trashItems.some((item) => new Date(item.expiresAt).getTime() <= Date.now()) && (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Permanently delete all expired Trash items (older than 30 days)?')) return;
                  runAction('__clean_expired__', onCleanExpiredTrash);
                }}
                disabled={busyId === '__clean_expired__'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-error text-white text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <Icon name="delete_sweep" className="text-[16px]" />
                <span>Clean Expired</span>
              </button>
            )}
          </div>

          {trashItems.length === 0 ? (
            <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-8 text-center">
              <Icon name="auto_delete" className="text-[36px] text-[#94A3B8] mx-auto mb-2" />
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">Trash is empty</p>
              <p className="text-xs text-[#64748B] dark:text-[#9CA3AF] mt-1">
                Deleted items will appear here for 30 days before permanent removal.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {trashItems
                .filter((item) => {
                  const q = searchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return `${item.title} ${item.subtitle} ${item.originalCollection} ${item.deletedBy}`
                    .toLowerCase()
                    .includes(q);
                })
                .map((item) => {
                  const msLeft = new Date(item.expiresAt).getTime() - Date.now();
                  const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
                  const isExpired = msLeft <= 0;
                  const typeLabel =
                    item.originalCollection === 'resources'
                      ? 'Resource'
                      : item.originalCollection === 'labReports'
                        ? 'Lab Report'
                        : item.originalCollection === 'syllabus'
                          ? 'Syllabus'
                          : item.originalCollection === 'subjects'
                            ? 'Subject'
                            : 'Donor';

                  return (
                    <article
                      key={item.id}
                      className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="px-2 py-0.5 rounded-full bg-[#E2E8F0] dark:bg-[#262626] text-[#0F172A] dark:text-[#E2E8F0] font-mono text-[10px] font-semibold">
                            {typeLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold ${
                              isExpired
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200'
                            }`}
                          >
                            {isExpired ? 'Expired (>30d)' : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
                          </span>
                        </div>
                        <h3 className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white truncate">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[#475569] dark:text-[#A3A3A3] mt-0.5 truncate">
                          {item.subtitle} • Deleted {formatDisplayDate(item.deletedAt)} by {item.deletedBy}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => runAction(item.id, () => onRestoreTrash(item))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
                        >
                          <Icon name="restore_from_trash" className="text-[15px]" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => {
                            if (!window.confirm(`Permanently delete "${item.title}"? This cannot be undone.`)) return;
                            runAction(item.id, () => onDeleteTrashForever(item.id));
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-error-container text-error-on-container hover:bg-error hover:text-white transition-colors disabled:opacity-50"
                        >
                          <Icon name="delete_forever" className="text-[15px]" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* MODALS */}
      {resourceModal.open && (
        <AdminResourceModal
          subjects={subjects}
          editing={resourceModal.editing}
          onClose={() => setResourceModal({ open: false, editing: null })}
          onCreate={onCreateResourceAdmin}
          onUpdate={onUpdateResourceAdmin}
        />
      )}
      {syllabusModal.open && (
        <AdminSyllabusModal
          editing={syllabusModal.editing}
          onClose={() => setSyllabusModal({ open: false, editing: null })}
          onSave={async (payload) => {
            if (syllabusModal.editing) {
              await onUpdateSyllabusAdmin(syllabusModal.editing.id, payload);
            } else {
              await onCreateSyllabusAdmin(payload);
            }
          }}
        />
      )}
      {subjectModal.open && (
        <AdminSubjectModal
          editing={subjectModal.editing}
          onClose={() => setSubjectModal({ open: false, editing: null })}
          onSave={async (payload) => {
            if (subjectModal.editing) {
              await onUpdateSubjectAdmin(subjectModal.editing.id, payload);
            } else {
              await onCreateSubjectAdmin(payload);
            }
          }}
        />
      )}
      {donorModal.open && (
        <AdminDonorModal
          editing={donorModal.editing}
          onClose={() => setDonorModal({ open: false, editing: null })}
          onSave={async (payload) => {
            if (donorModal.editing) {
              await onUpdateDonorAdmin(donorModal.editing.id, payload);
            } else {
              await onCreateDonorAdmin(payload);
            }
          }}
        />
      )}
    </section>
  );
}

function StatCard({
  label,
  value,
  icon,
  accent,
  onClick,
}: {
  label: string;
  value: number;
  icon: string;
  accent: 'amber' | 'blue' | 'indigo' | 'emerald' | 'rose' | 'slate';
  onClick?: () => void;
}) {
  const accentMap = {
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200',
    blue: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200',
    indigo: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200',
    emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200',
    rose: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200',
    slate: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  };
  const clickable = Boolean(onClick);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!clickable}
      className={`text-left rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-4 flex flex-col gap-2 transition-colors ${
        clickable ? 'hover:border-primary cursor-pointer' : 'cursor-default'
      }`}
    >
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${accentMap[accent]}`}>
        <Icon name={icon} className="text-[20px]" filled />
      </span>
      <span className="font-headline font-bold text-2xl text-[#0F172A] dark:text-white tabular-nums leading-none">
        {value}
      </span>
      <span className="text-xs font-medium text-[#475569] dark:text-[#A3A3A3]">{label}</span>
    </button>
  );
}

function ActionChip({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#0A0A0A] border border-[#CBD5E1] dark:border-[#262626] hover:border-primary text-xs font-semibold text-[#0F172A] dark:text-white transition-colors"
    >
      <Icon name={icon} className="text-[17px] text-primary dark:text-[#B4C5FF]" />
      <span>{label}</span>
    </button>
  );
}

function EmptyBox({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) {
  return (
    <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-10 text-center flex flex-col items-center gap-2">
      <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-success dark:text-emerald-300 flex items-center justify-center">
        <Icon name={icon} className="text-[28px]" filled />
      </div>
      <h3 className="font-headline font-semibold text-base text-[#0F172A] dark:text-[#FFFFFF]">
        {title}
      </h3>
      <p className="text-xs text-[#475569] dark:text-[#A3A3A3]">{subtitle}</p>
    </div>
  );
}

function ModalShell({
  title,
  onClose,
  busy,
  children,
}: {
  title: string;
  onClose: () => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/45 backdrop-blur-sm p-0 sm:p-4 btec-backdrop-in"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0A0A0A] rounded-t-3xl sm:rounded-card border border-[#CBD5E1] dark:border-[#262626] p-6 btec-modal-pop">
        <header className="flex items-center justify-between gap-3 mb-4">
          <h3 className="font-headline font-bold text-lg text-[#0F172A] dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#475569] dark:text-[#A3A3A3] hover:bg-[#F1F5F9] dark:hover:bg-[#262626] active:scale-95 transition-transform"
          >
            <Icon name="close" className="text-[19px]" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function AdminResourceModal({
  subjects,
  editing,
  onClose,
  onCreate,
  onUpdate,
}: {
  subjects: Subject[];
  editing: ResourceItem | null;
  onClose: () => void;
  onCreate: AdminPageProps['onCreateResourceAdmin'];
  onUpdate: AdminPageProps['onUpdateResourceAdmin'];
}) {
  const [dept, setDept] = useState<DepartmentCode>(editing?.department ?? 'AE');
  const [level, setLevel] = useState<number>(editing?.level ?? 1);
  const [term, setTerm] = useState<number>(editing?.term ?? 1);
  const [subjectCode, setSubjectCode] = useState(editing?.subjectCode ?? '');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [url, setUrl] = useState(editing?.url ?? '');
  const [category, setCategory] = useState<ResourceCategory>(editing?.category ?? 'Class Notes');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredSubjects = useMemo(
    () =>
      subjects
        .filter((s) => s.department === dept && s.level === level && s.term === term)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [subjects, dept, level, term]
  );

  const hasExactMatch = useMemo(
    () => Boolean(subjectCode && filteredSubjects.some((s) => s.code === subjectCode)),
    [filteredSubjects, subjectCode]
  );

  const selectedSubject = useMemo(() => {
    if (subjectCode) {
      const exact = filteredSubjects.find((s) => s.code === subjectCode);
      if (exact) return exact;
      if (editing && subjectCode === editing.subjectCode) return null;
    }
    return filteredSubjects[0] ?? null;
  }, [filteredSubjects, subjectCode, editing]);

  const effectiveSubjectCode =
    subjectCode && (hasExactMatch || (editing && subjectCode === editing.subjectCode))
      ? subjectCode
      : selectedSubject?.code ?? '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanTitle = title.trim();
    const cleanUrl = url.trim();
    if (!cleanTitle) return setError('Title is required.');
    if (!isValidResourceUrl(cleanUrl)) {
      return setError('URL must start with https://drive.google.com/ or https://docs.google.com/');
    }
    if (!editing && !selectedSubject) {
      return setError('Select a valid subject.');
    }
    if (editing && !effectiveSubjectCode) {
      return setError('Select a valid subject for this semester.');
    }
    setBusy(true);
    try {
      if (editing) {
        await onUpdate(editing, {
          title: cleanTitle,
          url: cleanUrl,
          category,
          description: description.trim().slice(0, 600),
          department: dept,
          level,
          term,
          subjectCode: effectiveSubjectCode,
          status: editing.status,
        });
      } else {
        await onCreate({
          subject: selectedSubject!,
          title: cleanTitle,
          url: cleanUrl,
          category,
          description: description.trim().slice(0, 600),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save resource.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell title={editing ? 'Edit Resource' : 'Publish Resource'} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <select value={dept} onChange={(e) => { setDept(e.target.value as DepartmentCode); setSubjectCode(''); }} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {DEPT_ORDER.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={level} onChange={(e) => { setLevel(Number(e.target.value)); setSubjectCode(''); }} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {[1, 2, 3, 4].map((l) => <option key={l} value={l}>Level {l}</option>)}
          </select>
          <select value={term} onChange={(e) => { setTerm(Number(e.target.value)); setSubjectCode(''); }} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            <option value={1}>Term I</option>
            <option value={2}>Term II</option>
          </select>
        </div>
        <select
          value={effectiveSubjectCode}
          onChange={(e) => setSubjectCode(e.target.value)}
          className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3 py-2 text-xs font-semibold"
        >
          {editing && editing.subjectCode && !filteredSubjects.some((s) => s.code === editing.subjectCode) && (
            <option value={editing.subjectCode}>{editing.subjectCode} (current)</option>
          )}
          {filteredSubjects.length === 0 && !editing && (
            <option value="">No subjects for this semester</option>
          )}
          {filteredSubjects.map((s) => (
            <option key={s.id} value={s.code}>{s.code} — {s.name}</option>
          ))}
        </select>
        <input type="text" required maxLength={200} placeholder="File Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <input type="url" required maxLength={1000} placeholder="https://drive.google.com/..." value={url} onChange={(e) => setUrl(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <select value={category} onChange={(e) => setCategory(e.target.value as ResourceCategory)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3 py-2 text-sm">
          {RESOURCE_CATEGORIES.map((c) => <option key={c} value={c}>{formatCategoryLabel(c)}</option>)}
        </select>
        <input type="text" maxLength={600} placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        {url.trim() && (
          <span className="text-[11px] font-mono text-[#475569] dark:text-[#A3A3A3]">
            Platform: <strong>{detectPlatform(url)}</strong>
          </span>
        )}
        {error && <div className="rounded-xl bg-error-container text-error-on-container px-3 py-2 text-xs font-medium">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#141414] text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-semibold disabled:opacity-60">
            {busy ? 'Saving...' : editing ? 'Save Changes' : 'Publish'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function AdminSyllabusModal({
  editing,
  onClose,
  onSave,
}: {
  editing: SyllabusItem | null;
  onClose: () => void;
  onSave: (payload: Omit<SyllabusItem, 'id' | 'updatedDate' | 'platform'>) => Promise<void>;
}) {
  const [department, setDepartment] = useState<DepartmentCode>(editing?.department ?? 'AE');
  const [level, setLevel] = useState<number>(editing?.level ?? 1);
  const [term, setTerm] = useState<number>(editing?.term ?? 1);
  const [subjectCode, setSubjectCode] = useState(editing?.subjectCode ?? '');
  const [subjectName, setSubjectName] = useState(editing?.subjectName ?? '');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [url, setUrl] = useState(editing?.url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !subjectCode.trim() || !subjectName.trim()) {
      return setError('All fields are required.');
    }
    if (!isValidResourceUrl(url.trim())) {
      return setError('URL must start with https://drive.google.com, docs.google.com, or t.me/');
    }
    setBusy(true);
    try {
      await onSave({
        department,
        level,
        term,
        subjectCode: subjectCode.trim().slice(0, 20),
        subjectName: subjectName.trim().slice(0, 200),
        title: title.trim().slice(0, 200),
        url: url.trim().slice(0, 1000),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save syllabus.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell title={editing ? 'Edit Syllabus' : 'Add Syllabus PDF'} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <select value={department} onChange={(e) => setDepartment(e.target.value as DepartmentCode)} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {DEPT_ORDER.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {[1, 2, 3, 4].map((l) => <option key={l} value={l}>Level {l}</option>)}
          </select>
          <select value={term} onChange={(e) => setTerm(Number(e.target.value))} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            <option value={1}>Term I</option>
            <option value={2}>Term II</option>
          </select>
        </div>
        <input type="text" required maxLength={20} placeholder="Code (e.g. AE-L1-T1)" value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <input type="text" required maxLength={200} placeholder="Subject / Semester Name" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <input type="text" required maxLength={200} placeholder="PDF Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <input type="url" required maxLength={1000} placeholder="https://drive.google.com/..." value={url} onChange={(e) => setUrl(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        {error && <div className="rounded-xl bg-error-container text-error-on-container px-3 py-2 text-xs font-medium">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#141414] text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-semibold disabled:opacity-60">
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function AdminSubjectModal({
  editing,
  onClose,
  onSave,
}: {
  editing: Subject | null;
  onClose: () => void;
  onSave: (payload: Omit<Subject, 'id'>) => Promise<void>;
}) {
  const [department, setDepartment] = useState<DepartmentCode>(editing?.department ?? 'AE');
  const [level, setLevel] = useState<number>(editing?.level ?? 1);
  const [term, setTerm] = useState<number>(editing?.term ?? 1);
  const [code, setCode] = useState(editing?.code ?? '');
  const [name, setName] = useState(editing?.name ?? '');
  const [isPractical, setIsPractical] = useState(editing?.isPractical ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!code.trim() || !name.trim()) return setError('Code and name are required.');
    setBusy(true);
    try {
      await onSave({
        department,
        level,
        term,
        code: code.trim().slice(0, 20),
        name: name.trim().slice(0, 200),
        isPractical,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save subject.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell title={editing ? 'Edit Subject' : 'Add Subject'} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <select value={department} onChange={(e) => setDepartment(e.target.value as DepartmentCode)} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {DEPT_ORDER.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {[1, 2, 3, 4].map((l) => <option key={l} value={l}>Level {l}</option>)}
          </select>
          <select value={term} onChange={(e) => setTerm(Number(e.target.value))} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            <option value={1}>Term I</option>
            <option value={2}>Term II</option>
          </select>
        </div>
        <input type="text" required maxLength={20} placeholder="Course Code (e.g. AE-301)" value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <input type="text" required maxLength={200} placeholder="Course Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] dark:text-white">
          <input type="checkbox" checked={isPractical} onChange={(e) => setIsPractical(e.target.checked)} className="rounded" />
          <span>Practical / Lab course</span>
        </label>
        {error && <div className="rounded-xl bg-error-container text-error-on-container px-3 py-2 text-xs font-medium">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#141414] text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-semibold disabled:opacity-60">
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function AdminDonorModal({
  editing,
  onClose,
  onSave,
}: {
  editing: BloodDonor | null;
  onClose: () => void;
  onSave: (payload: Omit<BloodDonor, 'id'>) => Promise<void>;
}) {
  const [name, setName] = useState(editing?.name ?? '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(editing?.bloodGroup ?? 'O+');
  const [contactNumber, setContactNumber] = useState(editing?.contactNumber ?? '');
  const [location, setLocation] = useState(editing?.location ?? '');
  const [department, setDepartment] = useState<DepartmentCode>(editing?.department ?? 'AE');
  const [batch, setBatch] = useState<number>(editing?.batch ?? 14);
  const [available, setAvailable] = useState<boolean>(editing?.available ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !location.trim()) return setError('Name and location are required.');
    if (!/^[+0-9 ()-]{6,30}$/.test(contactNumber.trim())) {
      return setError('Enter a valid phone number (6–30 digits/+/-/spaces).');
    }
    setBusy(true);
    try {
      await onSave({
        name: name.trim().slice(0, 120),
        bloodGroup,
        contactNumber: contactNumber.trim().slice(0, 30),
        location: location.trim().slice(0, 120),
        department,
        batch,
        available,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save donor.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell title={editing ? 'Edit Donor' : 'Add Blood Donor'} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input type="text" required maxLength={120} placeholder="Donor Full Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <div className="grid grid-cols-3 gap-2">
          <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value as BloodGroup)} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
          </select>
          <select value={department} onChange={(e) => setDepartment(e.target.value as DepartmentCode)} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {DEPT_ORDER.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={batch} onChange={(e) => setBatch(Number(e.target.value))} className="rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-2.5 py-2 text-xs font-semibold">
            {[12, 13, 14, 15, 16, 17].map((b) => <option key={b} value={b}>Batch {b}</option>)}
          </select>
        </div>
        <input type="tel" required maxLength={30} placeholder="Phone (e.g. +8801XXXXXXXXX)" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <input type="text" required maxLength={120} placeholder="Location (e.g. Barishal)" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-3.5 py-2.5 text-sm" />
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] dark:text-white">
          <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="rounded" />
          <span>Available to donate</span>
        </label>
        {error && <div className="rounded-xl bg-error-container text-error-on-container px-3 py-2 text-xs font-medium">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#141414] text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-semibold disabled:opacity-60">
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
