import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { DepartmentCode, ResourceCategory, Subject } from '../types';
import { DEPT_ORDER, RESOURCE_CATEGORIES, detectPlatform, formatCategoryLabel, isValidResourceUrl } from '../types';
import { Icon } from './Icons';

interface AddResourceModalProps {
  subjects: Subject[];
  initialSubject?: Subject | null;
  defaultCategory: ResourceCategory;
  onClose: () => void;
  onSubmit: (payload: {
    subject: Subject;
    title: string;
    url: string;
    category: ResourceCategory;
    description: string;
  }) => Promise<void>;
}

export function AddResourceModal({
  subjects,
  initialSubject,
  defaultCategory,
  onClose,
  onSubmit,
}: AddResourceModalProps) {
  const [dept, setDept] = useState<DepartmentCode>(initialSubject?.department ?? 'AE');
  const [level, setLevel] = useState<number>(initialSubject?.level ?? 1);
  const [term, setTerm] = useState<number>(initialSubject?.term ?? 1);
  const [subjectId, setSubjectId] = useState<string>(initialSubject?.id ?? '');

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<ResourceCategory>(defaultCategory);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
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

  const filteredSubjects = useMemo(() => {
    return subjects
      .filter((s) => s.department === dept && s.level === level && s.term === term)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [subjects, dept, level, term]);

  const activeSubject = useMemo(() => {
    if (initialSubject) return initialSubject;
    return filteredSubjects.find((s) => s.id === subjectId) ?? filteredSubjects[0] ?? null;
  }, [initialSubject, filteredSubjects, subjectId]);

  const detectedPlatform = url.trim() ? detectPlatform(url) : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (!activeSubject) {
      setError('Please select a subject first.');
      return;
    }

    const cleanTitle = title.trim();
    const cleanUrl = url.trim();

    if (cleanTitle.length < 2) {
      setError('Please enter a valid file name (at least 2 characters).');
      return;
    }
    if (!isValidResourceUrl(cleanUrl)) {
      setError('Please enter a valid https://drive.google.com or https://docs.google.com link.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        subject: activeSubject,
        title: cleanTitle,
        url: cleanUrl,
        category,
        description: description.trim().slice(0, 600),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit link. Please try again.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4 btec-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-resource-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-[#0A0A0A] rounded-t-3xl sm:rounded-card border border-[#CBD5E1] dark:border-[#262626] p-6 btec-modal-pop">
        <header className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2
              id="add-resource-title"
              className="font-headline font-bold text-lg text-[#0F172A] dark:text-[#FFFFFF]"
            >
              Add Academic Resource
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#A3A3A3] mt-1">
              Submitted links appear publicly after Admin approval.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="btec-press w-8 h-8 rounded-full flex items-center justify-center text-[#475569] dark:text-[#A3A3A3] hover:bg-[#F1F5F9] dark:hover:bg-[#262626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Icon name="close" className="text-[19px]" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {initialSubject ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626]">
              <span className="font-mono text-xs font-semibold text-primary dark:text-[#B4C5FF] block">
                {initialSubject.code} · {initialSubject.department} Level-{initialSubject.level} Term-{initialSubject.term}
              </span>
              <span className="text-sm font-medium text-[#0F172A] dark:text-[#FFFFFF]">
                {initialSubject.name}
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626]">
              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Department"
                  value={dept}
                  onChange={(e) => {
                    setDept(e.target.value as DepartmentCode);
                    setSubjectId('');
                  }}
                  className="rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
                >
                  {DEPT_ORDER.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  aria-label="Level"
                  value={level}
                  onChange={(e) => {
                    setLevel(Number(e.target.value));
                    setSubjectId('');
                  }}
                  className="rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
                >
                  {[1, 2, 3, 4].map((l) => (
                    <option key={l} value={l}>Level {l}</option>
                  ))}
                </select>
                <select
                  aria-label="Term"
                  value={term}
                  onChange={(e) => {
                    setTerm(Number(e.target.value));
                    setSubjectId('');
                  }}
                  className="rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
                >
                  <option value={1}>Term I</option>
                  <option value={2}>Term II</option>
                </select>
              </div>
              <select
                aria-label="Subject"
                value={activeSubject?.id ?? ''}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] dark:border-[#262626] bg-white dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-2 text-xs font-medium"
              >
                {filteredSubjects.length === 0 ? (
                  <option value="">No subjects available</option>
                ) : (
                  filteredSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="modal-file-name" className="block font-label text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF] mb-1">
              File Name
            </label>
            <input
              id="modal-file-name"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., WPE-301 Dyeing Lecture 05"
              className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] px-3.5 py-2.5 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="modal-file-link" className="font-label text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF]">
                Google Drive URL
              </label>
              {detectedPlatform && (
                <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-pastel-blue text-on-pastel-blue dark:bg-sky-900/50 dark:text-sky-200">
                  Google Drive
                </span>
              )}
            </div>
            <input
              id="modal-file-link"
              type="url"
              required
              maxLength={1000}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] px-3.5 py-2.5 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="modal-category" className="block font-label text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF] mb-1">
                Category
              </label>
              <select
                id="modal-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ResourceCategory)}
                className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] px-3 py-2 text-sm focus:border-primary outline-none"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{formatCategoryLabel(c)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="modal-desc" className="block font-label text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF] mb-1">
                Short Note <span className="font-normal text-[#64748B] dark:text-[#A3A3A3]">(optional)</span>
              </label>
              <input
                id="modal-desc"
                type="text"
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Topic or batch"
                className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] px-3 py-2 text-sm focus:border-primary outline-none"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-error-container text-error-on-container dark:bg-rose-950/70 dark:text-rose-200 dark:border dark:border-rose-800/60 px-3 py-2 text-xs font-medium flex items-start gap-2">
              <Icon name="error" className="text-[16px] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <footer className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btec-press px-4 py-2 rounded-xl bg-[#F1F5F9] dark:bg-[#141414] text-[#0F172A] dark:text-[#FFFFFF] font-label text-sm font-semibold hover:bg-[#E2E8F0] dark:hover:bg-[#262626] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btec-press px-5 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white font-label text-sm font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
