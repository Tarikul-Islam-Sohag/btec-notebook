export type DepartmentCode = 'AE' | 'WPE' | 'YE' | 'FE';
export type Platform = 'Drive' | 'Telegram';
export type ResourceStatus = 'pending' | 'approved';
export type AppTab = 'home' | 'notes' | 'saved' | 'questionbank' | 'community' | 'syllabus' | 'admin';
export type CommunityTab = 'blood' | 'labs';

export type ResourceCategory =
  | 'Class Notes'
  | 'Lecture Sheets'
  | 'Previous Questions'
  | 'Suggestions'
  | 'Important Materials'
  | 'Other Resources';

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  'Class Notes',
  'Lecture Sheets',
  'Previous Questions',
  'Suggestions',
  'Important Materials',
  'Other Resources',
];

export function formatCategoryLabel(category: string): string {
  return category === 'Previous Questions' ? 'Question & Solve' : category;
}

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const DEPT_ORDER: DepartmentCode[] = ['AE', 'WPE', 'YE', 'FE'];

export interface Department {
  id: string;
  code: DepartmentCode;
  name: string;
  description: string;
  icon: string;
  order: number;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  department: DepartmentCode;
  level: number;
  term: number;
  isPractical: boolean;
}

export interface ResourceItem {
  id: string;
  title: string;
  description?: string;
  platform: Platform;
  url: string;
  category: ResourceCategory;
  department: DepartmentCode;
  level: number;
  term: number;
  subjectCode: string;
  status: ResourceStatus;
  submittedBy: string;
  ownerId: string;
  uploadDate: string;
  pageCount?: number;
}

export interface LabReportItem {
  id: string;
  title: string;
  description?: string;
  platform: Platform;
  url: string;
  department: DepartmentCode;
  level: number;
  term: number;
  subjectCode: string;
  uploadDate: string;
  status: ResourceStatus;
  pageCount?: number;
}

export interface SyllabusItem {
  id: string;
  department: DepartmentCode;
  level: number;
  term: number;
  subjectCode: string;
  subjectName: string;
  title: string;
  platform: Platform;
  url: string;
  updatedDate: string;
  pageCount?: number;
}

export interface BloodDonor {
  id: string;
  name: string;
  bloodGroup: BloodGroup;
  contactNumber: string;
  location: string;
  department: DepartmentCode;
  batch: number;
  available: boolean;
}

export type TrashCollection = 'resources' | 'labReports' | 'syllabus' | 'subjects' | 'bloodDonors';

export interface TrashItem {
  id: string;
  originalCollection: TrashCollection;
  originalId: string;
  title: string;
  subtitle: string;
  data: Record<string, unknown>;
  deletedAt: string;
  expiresAt: string;
  deletedBy: string;
}

export type PdfReportAction = 'remove' | 'move' | 'rename';

export interface PdfReportItem {
  id: string;
  resourceId: string;
  resourceTitle: string;
  resourceUrl: string;
  currentDepartment: DepartmentCode;
  currentLevel: number;
  currentTerm: number;
  currentSubjectCode: string;
  currentCategory: ResourceCategory;
  action: PdfReportAction;
  reason?: string;
  suggestedTitle?: string;
  suggestedDepartment?: DepartmentCode;
  suggestedLevel?: number;
  suggestedTerm?: number;
  suggestedSubjectCode?: string;
  suggestedCategory?: ResourceCategory;
  status: 'pending' | 'approved' | 'rejected';
  reportedBy: string;
  createdAt: string;
}

export function detectPlatform(url: string): Platform {
  const lower = url.trim().toLowerCase();
  if (lower.startsWith('https://t.me/') || lower.startsWith('https://telegram.me/')) {
    return 'Telegram';
  }
  return 'Drive';
}

export function isValidResourceUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 12 || trimmed.length > 1000 || /\s/.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    return (
      u.protocol === 'https:' &&
      (host === 'drive.google.com' || host === 'docs.google.com' || host === 'drive.usercontent.google.com')
    );
  } catch {
    return false;
  }
}

export function detectFileKind(description?: string, title?: string): string {
  const src = `${description || ''} ${title || ''}`.trim();
  const m = src.match(/^(PPTX|PPT|DOCX|DOC|XLSX|XLS|ZIP|RAR|JPG|JPEG|PNG)\b/i);
  if (m) return m[1].toUpperCase();
  if (/\.pptx(\b|$)/i.test(src)) return 'PPTX';
  if (/\.docx?(\b|$)/i.test(src)) return 'DOC';
  if (/\.xlsx?(\b|$)/i.test(src)) return 'XLS';
  if (/\.(png|jpe?g)(\b|$)/i.test(src)) return 'IMG';
  return 'PDF';
}

export function toDrivePreviewUrl(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) {
    return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
  }
  const idMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) {
    return `https://drive.google.com/file/d/${idMatch[1]}/preview`;
  }
  if (/\.pdf(\?.*)?$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function sanitizeTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}
