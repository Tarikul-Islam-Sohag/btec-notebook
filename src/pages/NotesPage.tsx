import { useEffect, useMemo, useState } from 'react';
import { DEPT_ORDER, RESOURCE_CATEGORIES, formatCategoryLabel, type DepartmentCode, type ResourceCategory, type ResourceItem, type Subject } from '../types';
import { DEPT_PASTEL } from '../lib/pastels';
import { Icon } from '../components/Icons';
import { ResourceCard } from '../components/ResourceCard';
import { useBackHandler } from '../lib/backNav';

interface NotesPageProps {
  subjects: Subject[];
  resources: ResourceItem[];
  searchQuery: string;
  loading: boolean;
  initialDept?: DepartmentCode | null;
  initialSubject?: Subject | null;
  onAddFileForSubject: (subject: Subject, category: ResourceCategory) => void;
}

export function NotesPage({
  subjects,
  resources,
  searchQuery,
  loading,
  initialDept,
  initialSubject,
  onAddFileForSubject,
}: NotesPageProps) {
  const [selectedDept, setSelectedDept] = useState<DepartmentCode>(
    initialSubject?.department ?? initialDept ?? 'YE'
  );
  const [selectedLevel, setSelectedLevel] = useState<number>(initialSubject?.level ?? 1);
  const [selectedTerm, setSelectedTerm] = useState<number>(initialSubject?.term ?? 1);
  const [openedSubject, setOpenedSubject] = useState<Subject | null>(initialSubject ?? null);
  const [activeCategory, setActiveCategory] = useState<'All' | ResourceCategory>('All');

  useBackHandler(openedSubject !== null, () => {
    setOpenedSubject(null);
    setActiveCategory('All');
  });

  useEffect(() => {
    if (initialSubject) {
      setSelectedDept(initialSubject.department);
      setSelectedLevel(initialSubject.level);
      setSelectedTerm(initialSubject.term);
      setOpenedSubject(initialSubject);
      setActiveCategory('All');
    } else if (initialDept) {
      setSelectedDept(initialDept);
      setOpenedSubject(null);
    }
  }, [initialDept, initialSubject]);

  const trimmed = searchQuery.trim().toLowerCase();

  const resCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      const k = `${r.department}::${r.subjectCode}`;
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }, [resources]);

  const visibleSubjects = useMemo(() => {
    const list = trimmed
      ? subjects.filter(
          (s) =>
            s.code.toLowerCase().includes(trimmed) ||
            s.name.toLowerCase().includes(trimmed) ||
            s.department.toLowerCase().includes(trimmed)
        )
      : subjects.filter(
          (s) =>
            s.department === selectedDept &&
            s.level === selectedLevel &&
            s.term === selectedTerm
        );
    return list.sort((a, b) => {
      const aHas = (resCountByCode.get(`${a.department}::${a.code}`) ?? 0) > 0 ? 1 : 0;
      const bHas = (resCountByCode.get(`${b.department}::${b.code}`) ?? 0) > 0 ? 1 : 0;
      return bHas - aHas || a.code.localeCompare(b.code);
    });
  }, [subjects, selectedDept, selectedLevel, selectedTerm, trimmed, resCountByCode]);

  const subjectResources = useMemo(() => {
    if (!openedSubject) return [];
    return resources
      .filter((r) => r.department === openedSubject.department && r.subjectCode === openedSubject.code)
      .sort((a, b) => b.uploadDate.localeCompare(a.uploadDate));
  }, [resources, openedSubject]);

  const filteredResources = useMemo(() => {
    return subjectResources.filter((r) => {
      const matchCat = activeCategory === 'All' || r.category === activeCategory;
      const matchQ =
        !trimmed ||
        `${r.title} ${r.subjectCode} ${openedSubject?.name || ''} ${r.category} ${r.description || ''}`
          .toLowerCase()
          .includes(trimmed);
      return matchCat && matchQ;
    });
  }, [subjectResources, activeCategory, trimmed, openedSubject]);

  // Dedicated full-page Subject Detail View
  if (openedSubject) {
    return (
      <div className="flex flex-col gap-5 btec-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setOpenedSubject(null);
              setActiveCategory('All');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] font-label text-xs font-semibold hover:border-primary transition-colors active:scale-95"
          >
            <Icon name="arrow_back" className="text-[17px]" />
            <span>Back to Notes</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onAddFileForSubject(
                openedSubject,
                activeCategory === 'All' ? 'Class Notes' : activeCategory
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-hover text-white font-label text-sm font-semibold transition-colors"
          >
            <Icon name="add" className="text-[19px]" />
            <span>Add File</span>
          </button>
        </div>

        {/* Hero Card */}
        <section className={`rounded-card p-6 flex flex-col gap-2 ${DEPT_PASTEL[openedSubject.department]}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-white/70 dark:bg-white/10">
              {openedSubject.code} · {openedSubject.department} L{openedSubject.level}-T{openedSubject.term}
            </span>
            <span className="font-mono text-xs font-bold tabular-nums">
              {subjectResources.length} {subjectResources.length === 1 ? 'file' : 'files'}
            </span>
          </div>
          <h2 className="font-headline font-bold text-2xl text-[#0F172A] dark:text-[#FFFFFF]">
            {openedSubject.name}
          </h2>
          <p className="text-xs opacity-80">
            Click any PDF or file below to open directly inside the built-in reader.
          </p>
        </section>

        {/* Category Filter Chips */}
        <div role="tablist" aria-label="Resource categories" className="flex flex-wrap items-center gap-2">
          {(['All', ...RESOURCE_CATEGORIES] as const).map((cat) => {
            const active = activeCategory === cat;
            const count =
              cat === 'All'
                ? subjectResources.length
                : subjectResources.filter((r) => r.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-white'
                    : 'bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#475569] dark:text-[#A3A3A3] hover:border-primary'
                }`}
              >
                <span>{cat === 'All' ? 'All' : formatCategoryLabel(cat)}</span>
                {count > 0 && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-[#E2E8F0] dark:bg-[#1F1F1F]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* All Subject PDFs / Files */}
        {filteredResources.length === 0 ? (
          <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-10 text-center">
            <p className="font-headline font-semibold text-sm text-[#0F172A] dark:text-[#FFFFFF]">
              No files in this category yet
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] mt-1">
              Click “Add File” to submit a Google Drive link.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
            {filteredResources.map((item, idx) => (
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

            <button
              type="button"
              onClick={() =>
                onAddFileForSubject(
                  openedSubject,
                  activeCategory === 'All' ? 'Class Notes' : activeCategory
                )
              }
              className="dashed-add-card h-full min-h-[168px] p-6 flex flex-col items-center justify-center gap-2"
            >
              <Icon name="note_add" className="text-[28px]" />
              <span className="font-label text-sm font-semibold">Add File</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // Clean Subject Browser Grid
  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Subject filters" className="flex flex-col gap-4">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1 font-label text-xs font-semibold text-[#475569] dark:text-[#A3A3A3]"
        >
          <span className="text-primary dark:text-blue-400">{selectedDept}</span>
          <Icon name="chevron_right" className="text-[15px]" />
          <span>Level {selectedLevel}</span>
          <Icon name="chevron_right" className="text-[15px]" />
          <span>Term {selectedTerm === 1 ? 'I' : 'II'}</span>
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Department">
            {DEPT_ORDER.map((dept) => (
              <button
                key={dept}
                type="button"
                onClick={() => setSelectedDept(dept)}
                className={`px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                  selectedDept === dept
                    ? 'bg-primary text-white'
                    : 'bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] hover:border-primary'
                }`}
              >
                {dept}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Level">
            {[1, 2, 3, 4].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSelectedLevel(lvl)}
                className={`px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                  selectedLevel === lvl
                    ? 'bg-primary text-white'
                    : 'bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] hover:border-primary'
                }`}
              >
                Level {lvl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Term">
            {[1, 2].map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSelectedTerm(term)}
                className={`px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                  selectedTerm === term
                    ? 'bg-primary text-white'
                    : 'bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] hover:border-primary'
                }`}
              >
                Term {term === 1 ? 'I' : 'II'}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#64748B] dark:text-[#A3A3A3]">
          Click any subject card to open a dedicated page with all its PDFs and files.
        </p>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-32 rounded-card bg-[#F1F5F9] dark:bg-[#141414] animate-pulse" />
            ))}
          </div>
        ) : visibleSubjects.length === 0 ? (
          <div className="rounded-card bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] p-8 text-center">
            <p className="text-sm text-[#475569] dark:text-[#A3A3A3]">
              {trimmed
                ? `No subjects match "${searchQuery}".`
                : 'No subjects found for this selection.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            {visibleSubjects.map((subj) => {
              const fileCount = resCountByCode.get(`${subj.department}::${subj.code}`) ?? 0;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => {
                    setOpenedSubject(subj);
                    setActiveCategory('All');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`pastel-card-lift text-left h-full p-5 flex flex-col justify-between gap-4 ${DEPT_PASTEL[subj.department]}`}
                >
                  <header className="flex items-center justify-between w-full gap-2">
                    <span className="font-mono text-xs font-bold">{subj.code}</span>
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/70 dark:bg-white/10 tabular-nums">
                      {fileCount > 0 ? `${fileCount} PDF${fileCount === 1 ? '' : 's'}` : '0'}
                    </span>
                  </header>
                  <div>
                    <h3 className="font-headline font-semibold text-sm leading-snug">
                      {subj.name}
                    </h3>
                    <p className="font-body text-xs mt-1.5 opacity-80 flex items-center justify-between">
                      <span>Level {subj.level} • Term {subj.term === 1 ? 'I' : 'II'}</span>
                      <Icon name="chevron_right" className="text-[16px]" />
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
