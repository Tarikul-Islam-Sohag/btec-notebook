import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  DepartmentCode,
  PdfReportAction,
  ResourceCategory,
  ResourceItem,
  Subject,
} from '../types';
import { DEPT_ORDER, RESOURCE_CATEGORIES, formatCategoryLabel } from '../types';
import type { ReportPdfTarget } from '../lib/openReport';
import { Icon } from './Icons';

interface ReportPdfModalProps {
  target: ReportPdfTarget;
  resources: ResourceItem[];
  subjects: Subject[];
  onClose: () => void;
  onSubmit: (payload: {
    resourceId: string;
    resourceTitle: string;
    resourceUrl: string;
    currentDepartment: DepartmentCode;
    currentLevel: number;
    currentTerm: number;
    currentSubjectCode: string;
    currentCategory: ResourceCategory;
    action: PdfReportAction;
    reason: string;
    suggestedTitle?: string;
    suggestedDepartment?: DepartmentCode;
    suggestedLevel?: number;
    suggestedTerm?: number;
    suggestedSubjectCode?: string;
    suggestedCategory?: ResourceCategory;
  }) => Promise<void>;
}

const ACTION_OPTIONS: { id: PdfReportAction; label: string; icon: string; desc: string }[] = [
  { id: 'move', label: 'Move / Subject', icon: 'drive_file_move', desc: 'Wrong dept, semester, subject, or category' },
  { id: 'rename', label: 'Change Name', icon: 'edit', desc: 'Fix wrong file name' },
  { id: 'remove', label: 'Remove PDF', icon: 'delete', desc: 'Duplicate, broken, or unrelated file' },
];

export function ReportPdfModal({
  target,
  resources,
  subjects,
  onClose,
  onSubmit,
}: ReportPdfModalProps) {
  const matchedResource = useMemo(
    () =>
      (target.resourceId ? resources.find((r) => r.id === target.resourceId) : undefined) ??
      resources.find((r) => r.url === target.url),
    [resources, target]
  );

  const rawDept = matchedResource?.department ?? target.department;
  const curDept: DepartmentCode = rawDept && DEPT_ORDER.includes(rawDept) ? rawDept : 'AE';
  const curLevel = Math.min(4, Math.max(1, Number(matchedResource?.level ?? target.level ?? 1) || 1));
  const curTerm = (matchedResource?.term ?? target.term) === 2 ? 2 : 1;
  const curSubjectCode = (matchedResource?.subjectCode || target.subjectCode || 'UNKNOWN').trim() || 'UNKNOWN';
  const rawCategory = matchedResource?.category ?? target.category;
  const curCategory: ResourceCategory =
    rawCategory && (RESOURCE_CATEGORIES as string[]).includes(rawCategory)
      ? (rawCategory as ResourceCategory)
      : 'Class Notes';

  const [action, setAction] = useState<PdfReportAction>('move');
  const [suggestedTitle, setSuggestedTitle] = useState(target.title || matchedResource?.title || '');
  const [suggestedDept, setSuggestedDept] = useState<DepartmentCode>(curDept);
  const [suggestedLevel, setSuggestedLevel] = useState<number>(curLevel);
  const [suggestedTerm, setSuggestedTerm] = useState<number>(curTerm);
  const [suggestedSubjectCode, setSuggestedSubjectCode] = useState<string>(curSubjectCode);
  const [suggestedCategory, setSuggestedCategory] = useState<ResourceCategory>(curCategory);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingRef.current) {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const filteredSubjects = useMemo(
    () =>
      subjects
        .filter(
          (s) =>
            s.department === suggestedDept &&
            s.level === suggestedLevel &&
            s.term === suggestedTerm
        )
        .sort((a, b) => a.code.localeCompare(b.code)),
    [subjects, suggestedDept, suggestedLevel, suggestedTerm]
  );

  const effectiveSuggestedSubject =
    filteredSubjects.find((s) => s.code === suggestedSubjectCode)?.code ??
    filteredSubjects[0]?.code ??
    suggestedSubjectCode;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (submittingRef.current) return;
    if (action === 'rename' && suggestedTitle.trim().length < 2) {
      setError('Please enter a valid suggested title (at least 2 characters).');
      return;
    }
    if (action === 'move' && !effectiveSuggestedSubject.trim()) {
      setError('Please pick a valid destination subject.');
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    try {
      await onSubmit({
        resourceId: matchedResource?.id ?? target.resourceId ?? '',
        resourceTitle: (matchedResource?.title || target.title || 'PDF Document').trim().slice(0, 200) || 'PDF Document',
        resourceUrl: (matchedResource?.url || target.url || '').trim().slice(0, 1000),
        currentDepartment: curDept,
        currentLevel: curLevel,
        currentTerm: curTerm,
        currentSubjectCode: curSubjectCode.slice(0, 20),
        currentCategory: curCategory,
        action,
        reason: reason.trim().slice(0, 500),
        ...(action === 'rename' ? { suggestedTitle: suggestedTitle.trim().slice(0, 200) } : {}),
        ...(action === 'move'
          ? {
              suggestedDepartment: suggestedDept,
              suggestedLevel,
              suggestedTerm,
              suggestedSubjectCode: effectiveSuggestedSubject.trim().slice(0, 20),
              suggestedCategory,
            }
          : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report. Please try again.');
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4 btec-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-pdf-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0A0A0A] rounded-t-3xl sm:rounded-card border border-[#CBD5E1] dark:border-[#262626] p-6 btec-modal-pop">
        <header className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2
              id="report-pdf-title"
              className="font-headline font-bold text-lg text-[#0F172A] dark:text-white flex items-center gap-2"
            >
              <Icon name="flag" className="text-[20px] text-amber-500" filled />
              <span>Report PDF / Request Edit</span>
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#A3A3A3] mt-1">
              Changes take effect only after an Admin reviews and approves your report.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close report dialog"
            className="btec-press w-8 h-8 rounded-full flex items-center justify-center text-[#475569] dark:text-[#A3A3A3] hover:bg-[#F1F5F9] dark:hover:bg-[#262626] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Icon name="close" className="text-[19px]" />
          </button>
        </header>

        <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-3 mb-4">
          <span className="font-mono text-[11px] font-semibold text-primary dark:text-[#60A5FA] block">
            {curDept} L{curLevel}T{curTerm} • {curSubjectCode} • {formatCategoryLabel(curCategory)}
          </span>
          <p className="text-sm font-semibold text-[#0F172A] dark:text-white mt-0.5 line-clamp-2">
            {matchedResource?.title || target.title}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {/* Action Picker */}
          <div className="grid grid-cols-3 gap-2">
            {ACTION_OPTIONS.map((opt) => {
              const active = action === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAction(opt.id)}
                  className={`btec-press flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? opt.id === 'remove'
                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-700 dark:text-rose-200'
                        : 'bg-primary/10 border-primary text-primary dark:text-[#B4C5FF]'
                      : 'bg-[#F8FAFC] dark:bg-[#141414] border-[#CBD5E1] dark:border-[#262626] text-[#475569] dark:text-[#A3A3A3]'
                  }`}
                >
                  <Icon name={opt.icon} className="text-[19px]" filled={active} />
                  <span className="text-[11px] font-semibold leading-tight">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {action === 'move' && (
            <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626]">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-[#A3A3A3]">
                Move to correct location:
              </span>
              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Suggested Department"
                  value={suggestedDept}
                  onChange={(e) => {
                    setSuggestedDept(e.target.value as DepartmentCode);
                    setSuggestedSubjectCode('');
                  }}
                  className="rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2 py-1.5 text-xs font-semibold"
                >
                  {DEPT_ORDER.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  aria-label="Suggested Level"
                  value={suggestedLevel}
                  onChange={(e) => {
                    setSuggestedLevel(Number(e.target.value));
                    setSuggestedSubjectCode('');
                  }}
                  className="rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2 py-1.5 text-xs font-semibold"
                >
                  {[1, 2, 3, 4].map((l) => (
                    <option key={l} value={l}>Level {l}</option>
                  ))}
                </select>
                <select
                  aria-label="Suggested Term"
                  value={suggestedTerm}
                  onChange={(e) => {
                    setSuggestedTerm(Number(e.target.value));
                    setSuggestedSubjectCode('');
                  }}
                  className="rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2 py-1.5 text-xs font-semibold"
                >
                  <option value={1}>Term I</option>
                  <option value={2}>Term II</option>
                </select>
              </div>
              <select
                aria-label="Suggested Subject"
                value={effectiveSuggestedSubject}
                onChange={(e) => setSuggestedSubjectCode(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-2 text-xs font-semibold"
              >
                {filteredSubjects.length === 0 ? (
                  <option value={suggestedSubjectCode || curSubjectCode}>
                    {suggestedSubjectCode || curSubjectCode}
                  </option>
                ) : (
                  filteredSubjects.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))
                )}
              </select>
              <select
                aria-label="Suggested Category"
                value={suggestedCategory}
                onChange={(e) => setSuggestedCategory(e.target.value as ResourceCategory)}
                className="w-full rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-2 text-xs font-semibold"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{formatCategoryLabel(c)}</option>
                ))}
              </select>
            </div>
          )}

          {action === 'rename' && (
            <div>
              <label htmlFor="report-suggested-title" className="block text-xs font-semibold text-[#0F172A] dark:text-white mb-1">
                Suggested Name
              </label>
              <input
                id="report-suggested-title"
                type="text"
                required
                maxLength={200}
                value={suggestedTitle}
                onChange={(e) => setSuggestedTitle(e.target.value)}
                placeholder="Enter correct file title or topic"
                className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] px-3.5 py-2.5 text-sm outline-none focus:border-primary"
              />
            </div>
          )}

          <div>
            <label htmlFor="report-reason" className="block text-xs font-semibold text-[#0F172A] dark:text-white mb-1">
              Reason / Note <span className="font-normal text-[#64748B] dark:text-[#A3A3A3]">(optional)</span>
            </label>
            <textarea
              id="report-reason"
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                action === 'remove'
                  ? 'e.g., Duplicate file, broken link, wrong course...'
                  : action === 'move'
                    ? 'e.g., Uploaded under wrong subject/term...'
                    : 'e.g., Title has wrong lecture number or topic...'
              }
              className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] px-3.5 py-2 text-sm outline-none focus:border-primary resize-none"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-error-container text-error-on-container dark:bg-rose-950/70 dark:text-rose-200 dark:border dark:border-rose-800/60 px-3 py-2 text-xs font-medium flex items-start gap-2">
              <Icon name="error" className="text-[16px] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="btec-press px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] hover:bg-[#E2E8F0] dark:hover:bg-[#262626] text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`btec-press px-5 py-2 rounded-xl text-white text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                action === 'remove'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-primary hover:bg-primary-hover'
              }`}
            >
              {busy ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
