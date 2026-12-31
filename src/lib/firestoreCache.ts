import type {
  BloodDonor,
  Department,
  LabReportItem,
  ResourceItem,
  Subject,
  SyllabusItem,
} from '../types';

const CACHE_KEY = 'btec_public_firestore_cache_v1';
const IDB_NAME = 'btec_firestore_cache_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'public_v1';

/** 24 hours TTL — cuts Firestore reads dramatically while keeping data fresh */
export const PUBLIC_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface PublicDataCache {
  savedAt: number;
  departments: Department[];
  subjects: Subject[];
  resources: ResourceItem[];
  labReports: LabReportItem[];
  syllabus: SyllabusItem[];
  bloodDonors: BloodDonor[];
}

function isValidCache(parsed: Partial<PublicDataCache> | null | undefined): parsed is PublicDataCache {
  return Boolean(
    parsed &&
      typeof parsed.savedAt === 'number' &&
      Array.isArray(parsed.departments) &&
      Array.isArray(parsed.subjects) &&
      Array.isArray(parsed.resources) &&
      Array.isArray(parsed.syllabus) &&
      Array.isArray(parsed.bloodDonors) &&
      Array.isArray(parsed.labReports)
  );
}

function isFresh(savedAt: number, maxAgeMs: number): boolean {
  if (maxAgeMs <= 0) return true;
  const now = Date.now();
  return savedAt <= now && now - savedAt <= maxAgeMs;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(): Promise<PublicDataCache | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as Partial<PublicDataCache> | undefined;
        resolve(isValidCache(val) ? val : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbSet(payload: PublicDataCache): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbClear(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function readPublicCache(maxAgeMs = PUBLIC_CACHE_TTL_MS): PublicDataCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicDataCache>;
    if (!isValidCache(parsed)) return null;
    if (!isFresh(parsed.savedAt, maxAgeMs)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Reads from IndexedDB first (supports 4,200+ docs without localStorage's ~5MB silent failure),
 * falling back to localStorage. Pass maxAgeMs = 0 to allow stale cache fallback during quota/offline errors.
 */
export async function readPublicCacheAsync(
  maxAgeMs = PUBLIC_CACHE_TTL_MS
): Promise<PublicDataCache | null> {
  const idb = await idbGet();
  if (idb && isFresh(idb.savedAt, maxAgeMs)) return idb;
  const ls = readPublicCache(maxAgeMs);
  if (ls) return ls;
  return null;
}

/**
 * Optional zero-read static catalog bundle (/data/btec-catalog.json).
 * Generated once via `node scripts/export-static-catalog.mjs` to eliminate cold-start Firestore reads.
 */
export async function readStaticCatalog(): Promise<PublicDataCache | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  try {
    const res = await fetch('/data/btec-catalog.json', { cache: 'default' });
    if (!res.ok) return null;
    const parsed = (await res.json()) as Partial<PublicDataCache>;
    if (!isValidCache(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writePublicCache(data: Omit<PublicDataCache, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  const payload: PublicDataCache = {
    savedAt: Date.now(),
    ...data,
  };
  void idbSet(payload);
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Gracefully ignore ~5MB localStorage quota errors; IndexedDB stores the full payload
  }
}

export function clearPublicCache(): void {
  if (typeof window === 'undefined') return;
  void idbClear();
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
