import type {
  BloodDonor,
  Department,
  LabReportItem,
  ResourceItem,
  Subject,
  SyllabusItem,
} from '../types';

const CACHE_KEY = 'btec_public_firestore_cache_v1';
/** 6 hours TTL — cuts Firestore reads by ~100x while keeping data reasonably fresh */
export const PUBLIC_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface PublicDataCache {
  savedAt: number;
  departments: Department[];
  subjects: Subject[];
  resources: ResourceItem[];
  labReports: LabReportItem[];
  syllabus: SyllabusItem[];
  bloodDonors: BloodDonor[];
}

export function readPublicCache(maxAgeMs = PUBLIC_CACHE_TTL_MS): PublicDataCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicDataCache>;
    if (
      typeof parsed?.savedAt !== 'number' ||
      !Array.isArray(parsed.departments) ||
      !Array.isArray(parsed.subjects) ||
      !Array.isArray(parsed.resources) ||
      !Array.isArray(parsed.syllabus) ||
      !Array.isArray(parsed.bloodDonors) ||
      !Array.isArray(parsed.labReports)
    ) {
      return null;
    }
    if (maxAgeMs > 0 && (parsed.savedAt > Date.now() || Date.now() - parsed.savedAt > maxAgeMs)) {
      return null;
    }
    return parsed as PublicDataCache;
  } catch {
    return null;
  }
}

export function writePublicCache(data: Omit<PublicDataCache, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PublicDataCache = {
      savedAt: Date.now(),
      ...data,
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Gracefully ignore storage quota errors on smaller devices
  }
}

export function clearPublicCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
