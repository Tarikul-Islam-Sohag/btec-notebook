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

export function detectPlatform(url: string): Platform {
  const lower = url.trim().toLowerCase();
  if (lower.startsWith('https://t.me/') || lower.startsWith('https://telegram.me/')) {
    return 'Telegram';
  }
  return 'Drive';
}

export function isValidResourceUrl(raw: string): boolean {
  const trimmed = raw.trim();
  return (
    /^https:\/\/(drive|docs)\.google\.com\/.+/.test(trimmed) ||
    /^https:\/\/(t|telegram)\.me\/.+/.test(trimmed)
  );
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
