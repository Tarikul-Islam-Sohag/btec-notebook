import type { DepartmentCode, ResourceCategory, ResourceItem } from '../types';

export interface ReportPdfTarget {
  resourceId?: string;
  title: string;
  url: string;
  department?: DepartmentCode;
  level?: number;
  term?: number;
  subjectCode: string;
  category?: ResourceCategory;
}

const EVENT_NAME = 'btec-open-report-pdf';

export function openReportPdf(target: ReportPdfTarget): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ReportPdfTarget>(EVENT_NAME, { detail: target }));
}

export function openReportForResource(r: ResourceItem): void {
  openReportPdf({
    resourceId: r.id,
    title: r.title,
    url: r.url,
    department: r.department,
    level: r.level,
    term: r.term,
    subjectCode: r.subjectCode,
    category: r.category,
  });
}

export function subscribeOpenReportPdf(handler: (target: ReportPdfTarget) => void): () => void {
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<ReportPdfTarget>;
    if (custom.detail?.url) {
      handler(custom.detail);
    }
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
