import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  handleGoogleRedirectResult,
  normalizeLocalhostIfNeeded,
  OperationType,
  signInWithGoogle,
  signInWithGoogleForDesktop,
  signInWithGoogleTokens,
  signOutUser,
} from './firebase';
import type {
  AppTab,
  BloodDonor,
  CommunityTab,
  Department,
  DepartmentCode,
  LabReportItem,
  PdfReportAction,
  PdfReportItem,
  ResourceCategory,
  ResourceItem,
  Subject,
  SyllabusItem,
  TrashCollection,
  TrashItem,
} from './types';
import { detectPlatform } from './types';
import { Sidebar } from './components/Sidebar';
import { CanvasHeader } from './components/CanvasHeader';
import { BottomNav } from './components/BottomNav';
import { AuthNoticeBanner } from './components/AuthNoticeBanner';
import { subscribeOpenInAppPdf, type InAppPdfPayload } from './lib/openViewer';
import { subscribeOpenReportPdf, type ReportPdfTarget } from './lib/openReport';
import {
  pushTabHistoryEntry,
  registerTabBackListener,
  resetToHomeHistory,
  useBackHandler,
} from './lib/backNav';
import { isRunningAsApp } from './lib/appEnv';
import { subscribePageCountDetected } from './lib/pdfPageCount';
import { canonicalPdfKey } from './lib/pinnedFiles';
import {
  clearPublicCache,
  readPublicCacheAsync,
  readStaticCatalog,
  writePublicCache,
} from './lib/firestoreCache';
import { Icon } from './components/Icons';
import { HomePage } from './pages/HomePage';
import { NotesPage } from './pages/NotesPage';
import { SavedPage } from './pages/SavedPage';
import { QuestionbankPage } from './pages/QuestionbankPage';
import { CommunityPage } from './pages/CommunityPage';
import { SyllabusPage } from './pages/SyllabusPage';

const AddResourceModal = lazy(() =>
  import('./components/AddResourceModal').then((m) => ({ default: m.AddResourceModal })),
);
const DownloadAppsModal = lazy(() =>
  import('./components/DownloadAppsModal').then((m) => ({ default: m.DownloadAppsModal })),
);
const PdfViewerModal = lazy(() =>
  import('./components/PdfViewerModal').then((m) => ({ default: m.PdfViewerModal })),
);
const ReportPdfModal = lazy(() =>
  import('./components/ReportPdfModal').then((m) => ({ default: m.ReportPdfModal })),
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);

const THEME_STORAGE_KEY = 'btec-notebook-theme';

const PAGE_META: Record<AppTab, { title: string; placeholder: string }> = {
  home: { title: 'BTEC NOTEBOOK', placeholder: 'Search subjects, notes, or codes...' },
  notes: { title: 'ALL NOTES', placeholder: 'Search subject or code...' },
  saved: { title: 'PINNED FILES', placeholder: 'Search pinned PDFs...' },
  questionbank: { title: 'QUESTIONBANK', placeholder: 'Search past exams or subject...' },
  community: { title: 'BLOOD DONORS', placeholder: 'Search blood group or location...' },
  syllabus: { title: 'SYLLABUS', placeholder: 'Search subject syllabus...' },
  admin: { title: 'ADMIN PANEL', placeholder: 'Search resources, syllabus, subjects, donors...' },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [tabHistory, setTabHistory] = useState<AppTab[]>([]);
  const [communityTab, setCommunityTab] = useState<CommunityTab>('blood');
  const [notesInitialDept, setNotesInitialDept] = useState<DepartmentCode | null>(null);
  const [notesInitialSubject, setNotesInitialSubject] = useState<Subject | null>(null);
  const [searchByTab, setSearchByTab] = useState<Record<AppTab, string>>({
    home: '',
    notes: '',
    saved: '',
    questionbank: '',
    community: '',
    syllabus: '',
    admin: '',
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<{
    message: string;
    showOpenInBrowser: boolean;
  } | null>(null);

  const [toast, setToast] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const [addModalState, setAddModalState] = useState<{
    open: boolean;
    subject: Subject | null;
    category: ResourceCategory;
  }>({ open: false, subject: null, category: 'Class Notes' });
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [isDesktopAuthBridge] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('desktop_auth') === '1';
  });
  const [desktopCallbackUrl, setDesktopCallbackUrl] = useState<string | null>(null);
  const [desktopAuthError, setDesktopAuthError] = useState<string | null>(null);
  const [desktopAuthBusy, setDesktopAuthBusy] = useState(false);
  const [activePdf, setActivePdf] = useState<InAppPdfPayload | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportPdfTarget | null>(null);

  // Mobile/browser Back navigation stack for tabs (no push/back race) & every modal/viewer
  useEffect(() => {
    return registerTabBackListener(() => {
      if (tabHistory.length > 0) {
        const prevTab = tabHistory[tabHistory.length - 1];
        setTabHistory((prev) => prev.slice(0, -1));
        setActiveTab(prevTab);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
      return false;
    });
  }, [activeTab, tabHistory]);
  useBackHandler(activePdf !== null, () => setActivePdf(null));
  useBackHandler(reportTarget !== null, () => setReportTarget(null));
  useBackHandler(addModalState.open, () => setAddModalState((prev) => ({ ...prev, open: false })));
  useBackHandler(downloadModalOpen, () => setDownloadModalOpen(false));
  const [desktopUpdate, setDesktopUpdate] = useState<{
    currentVersion: string;
    latestVersion: string;
    changelog: string;
    downloadUrl: string;
  } | null>(null);

  // Public data loaded from Firestore
  const [departments, setDepartments] = useState<Department[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [labReports, setLabReports] = useState<LabReportItem[]>([]);
  const [syllabus, setSyllabus] = useState<SyllabusItem[]>([]);
  const [bloodDonors, setBloodDonors] = useState<BloodDonor[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Admin-only pending queues & 30-day trash bin
  const [pendingResources, setPendingResources] = useState<ResourceItem[]>([]);
  const [pendingLabs, setPendingLabs] = useState<LabReportItem[]>([]);
  const [pdfReports, setPdfReports] = useState<PdfReportItem[]>([]);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);

  const showToast = useCallback((kind: 'success' | 'error', message: string) => {
    setToast({ kind, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    normalizeLocalhostIfNeeded();
  }, []);

  const loadPublicData = useCallback(async (forceRefresh = false) => {
    setLoadError(null);
    const applyBundle = (bundle: {
      departments: Department[];
      subjects: Subject[];
      resources: ResourceItem[];
      labReports: LabReportItem[];
      syllabus: SyllabusItem[];
      bloodDonors: BloodDonor[];
    }) => {
      setDepartments(bundle.departments);
      setSubjects(bundle.subjects);
      setResources(bundle.resources);
      setLabReports(bundle.labReports);
      setSyllabus(bundle.syllabus);
      setBloodDonors(bundle.bloodDonors);
    };

    if (!forceRefresh) {
      const cached = await readPublicCacheAsync();
      if (cached) {
        applyBundle(cached);
        setLoadingPublic(false);
        return;
      }
      const staticCatalog = await readStaticCatalog();
      if (staticCatalog) {
        applyBundle(staticCatalog);
        writePublicCache({
          departments: staticCatalog.departments,
          subjects: staticCatalog.subjects,
          resources: staticCatalog.resources,
          labReports: staticCatalog.labReports,
          syllabus: staticCatalog.syllabus,
          bloodDonors: staticCatalog.bloodDonors,
        });
        setLoadingPublic(false);
        return;
      }
    }
    setLoadingPublic(true);
    try {
      const [deptSnap, subjSnap, resSnap, labSnap, sylSnap, donorSnap] = await Promise.all([
        getDocs(collection(db, 'departments')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'departments')
        ),
        getDocs(collection(db, 'subjects')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'subjects')
        ),
        getDocs(query(collection(db, 'resources'), where('status', '==', 'approved'))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'resources')
        ),
        getDocs(query(collection(db, 'labReports'), where('status', '==', 'approved'))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'labReports')
        ),
        getDocs(collection(db, 'syllabus')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'syllabus')
        ),
        getDocs(collection(db, 'bloodDonors')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'bloodDonors')
        ),
      ]);

      const nextDepartments = deptSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Department, 'id'>) }))
        .sort((a, b) => a.order - b.order);
      const nextSubjects = subjSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Subject, 'id'>),
      }));
      const nextResources = resSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ResourceItem, 'id'>),
      }));
      const nextLabReports = labSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LabReportItem, 'id'>),
      }));
      const nextSyllabus = sylSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SyllabusItem, 'id'>),
      }));
      const nextBloodDonors = donorSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BloodDonor, 'id'>) }))
        .sort((a, b) => Number(b.available) - Number(a.available));

      const nextBundle = {
        departments: nextDepartments,
        subjects: nextSubjects,
        resources: nextResources,
        labReports: nextLabReports,
        syllabus: nextSyllabus,
        bloodDonors: nextBloodDonors,
      };
      applyBundle(nextBundle);
      writePublicCache(nextBundle);
    } catch {
      const stale = (await readPublicCacheAsync(0)) || (await readStaticCatalog());
      if (stale) {
        applyBundle(stale);
      } else {
        setLoadError('Could not load academic resources right now. Please check your connection and retry.');
      }
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    return subscribePageCountDetected(({ url, pageCount }) => {
      const targetKey = canonicalPdfKey(url);
      const matchesUrl = (candidate: string) =>
        candidate === url || (targetKey.length > 0 && canonicalPdfKey(candidate) === targetKey);
      setResources((prev) => {
        const match = prev.find((r) => matchesUrl(r.url));
        if (match && match.pageCount !== pageCount) {
          if (isAdmin) {
            void updateDoc(doc(db, 'resources', match.id), { pageCount }).catch(() => undefined);
          }
          return prev.map((r) => (r.id === match.id ? { ...r, pageCount } : r));
        }
        return prev;
      });
      setSyllabus((prev) => {
        const match = prev.find((s) => matchesUrl(s.url));
        if (match && match.pageCount !== pageCount) {
          if (isAdmin) {
            void updateDoc(doc(db, 'syllabus', match.id), { pageCount }).catch(() => undefined);
          }
          return prev.map((s) => (s.id === match.id ? { ...s, pageCount } : s));
        }
        return prev;
      });
      setLabReports((prev) => {
        const match = prev.find((l) => matchesUrl(l.url));
        if (match && match.pageCount !== pageCount) {
          if (isAdmin) {
            void updateDoc(doc(db, 'labReports', match.id), { pageCount }).catch(() => undefined);
          }
          return prev.map((l) => (l.id === match.id ? { ...l, pageCount } : l));
        }
        return prev;
      });
    });
  }, [isAdmin]);

  useEffect(() => {
    return subscribeOpenReportPdf((target) => setReportTarget(target));
  }, []);

  useEffect(() => {
    let unsubPendingRes: Unsubscribe | null = null;
    let unsubPendingLabs: Unsubscribe | null = null;
    let unsubTrash: Unsubscribe | null = null;
    let unsubReports: Unsubscribe | null = null;
    let disposed = false;
    let authSeq = 0;

    const clearAdminListeners = () => {
      unsubPendingRes?.();
      unsubPendingLabs?.();
      unsubTrash?.();
      unsubReports?.();
      unsubPendingRes = null;
      unsubPendingLabs = null;
      unsubTrash = null;
      unsubReports = null;
      setPendingResources([]);
      setPendingLabs([]);
      setPdfReports([]);
      setTrashItems([]);
    };

    void handleGoogleRedirectResult().then((result) => {
      if (disposed) return;
      if (isDesktopAuthBridge && result.desktopCallbackUrl) {
        setDesktopCallbackUrl(result.desktopCallbackUrl);
        window.location.href = result.desktopCallbackUrl;
        return;
      }
      if (result.user) {
        showToast('success', `Signed in as ${result.user.displayName || 'Google User'}`);
      } else if (result.errorMessage) {
        if (isDesktopAuthBridge) {
          setDesktopAuthError(result.errorMessage);
        } else {
          setAuthNotice({
            message: result.errorMessage,
            showOpenInBrowser: false,
          });
        }
      }
    });

    const handleDesktopAuthPayload = async (payload: { idToken?: string; accessToken?: string }) => {
      try {
        const signedInUser = await signInWithGoogleTokens(payload.idToken || '', payload.accessToken || '');
        showToast('success', `Signed in as ${signedInUser.displayName || 'Google User'}`);
      } catch (err) {
        console.error('Desktop deep-link sign-in failed:', err);
        showToast('error', 'Desktop sign-in failed. Please try again.');
      } finally {
        setSigningIn(false);
      }
    };

    const unsubDesktopAuth = window.btecDesktop?.onAuthToken(handleDesktopAuthPayload);
    if (window.btecDesktop?.consumePendingAuth) {
      window.btecDesktop
        .consumePendingAuth()
        .then((pending) => {
          if (!disposed && pending && (pending.idToken || pending.accessToken)) {
            void handleDesktopAuthPayload(pending);
          }
        })
        .catch(() => undefined);
    }

    const unsubDesktopUpdate = window.btecDesktop?.onUpdateAvailable((payload) => {
      if (!disposed) {
        setDesktopUpdate(payload);
      }
    });

    const unsubOpenPdf = subscribeOpenInAppPdf((payload) => {
      if (!disposed) {
        setActivePdf(payload);
      }
    });

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      const seq = ++authSeq;
      setUser(currentUser);
      clearAdminListeners();
      setIsAdmin(false);

      if (!currentUser) {
        setActiveTab((prev) => (prev === 'admin' ? 'home' : prev));
        return;
      }

      let adminAllowed = false;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        if (adminSnap.exists()) {
          const data = adminSnap.data();
          adminAllowed = data?.isAdmin === true || data?.role === 'admin';
        }
      } catch {
        adminAllowed = false;
      }

      if (disposed || seq !== authSeq) return;

      if (
        !adminAllowed &&
        currentUser.emailVerified &&
        ['t4rikul@gmail.com', 'darktarikul@gmail.com', 'assistancegfx@gmail.com'].includes(currentUser.email ?? '')
      ) {
        adminAllowed = true;
      }

      setIsAdmin(adminAllowed);
      if (!adminAllowed) {
        setActiveTab((prev) => (prev === 'admin' ? 'home' : prev));
        return;
      }

      unsubPendingRes = onSnapshot(
        query(collection(db, 'resources'), where('status', '==', 'pending')),
        (snap) => {
          setPendingResources(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResourceItem, 'id'>) }))
          );
        },
        (err) => {
          console.error('Pending resources listener error:', err);
          showToast('error', 'Could not sync pending resources.');
        }
      );

      unsubPendingLabs = onSnapshot(
        query(collection(db, 'labReports'), where('status', '==', 'pending')),
        (snap) => {
          setPendingLabs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LabReportItem, 'id'>) }))
          );
        },
        (err) => {
          console.error('Pending lab reports listener error:', err);
          showToast('error', 'Could not sync pending lab reports.');
        }
      );

      unsubTrash = onSnapshot(
        collection(db, 'trash'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TrashItem, 'id'>) }))
            .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
          setTrashItems(list);
        },
        (err) => {
          console.error('Trash listener error:', err);
        }
      );

      unsubReports = onSnapshot(
        query(collection(db, 'pdfReports'), where('status', '==', 'pending')),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<PdfReportItem, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setPdfReports(list);
        },
        (err) => {
          console.error('PDF reports listener error:', err);
        }
      );
    });

    return () => {
      disposed = true;
      authSeq++;
      unsubAuth();
      unsubDesktopAuth?.();
      unsubDesktopUpdate?.();
      unsubOpenPdf();
      clearAdminListeners();
    };
  }, [showToast, isDesktopAuthBridge]);

  async function handleSignIn(): Promise<boolean> {
    setSigningIn(true);
    setAuthNotice(null);
    const result = await signInWithGoogle();
    if (result.redirecting) {
      if (window.btecDesktop?.isDesktop) setSigningIn(false);
      return false;
    }
    setSigningIn(false);

    if (result.user) {
      showToast('success', `Signed in as ${result.user.displayName || 'Google User'}`);
      return true;
    }

    if (result.errorMessage) {
      setAuthNotice({
        message: result.errorMessage,
        showOpenInBrowser: result.needsExternalBrowser,
      });
    }
    return false;
  }

  async function handleSignOut() {
    try {
      await signOutUser();
      setTabHistory((prev) => prev.filter((t) => t !== 'admin'));
      setActiveTab('home');
      resetToHomeHistory();
      showToast('success', 'Signed out successfully.');
    } catch {
      showToast('error', 'Failed to sign out. Please try again.');
    }
  }

  function handleNavigate(
    tab: AppTab,
    opts?: { communityTab?: CommunityTab; dept?: DepartmentCode; subject?: Subject }
  ) {
    if (opts?.communityTab) setCommunityTab(opts.communityTab);
    if (opts?.subject) {
      setNotesInitialSubject(opts.subject);
      setNotesInitialDept(opts.subject.department);
    } else if (opts?.dept) {
      setNotesInitialDept(opts.dept);
      setNotesInitialSubject(null);
    } else if (tab === 'notes') {
      setNotesInitialSubject(null);
    }
    if (tab !== activeTab) {
      if (tab === 'home') {
        setTabHistory([]);
        resetToHomeHistory();
      } else {
        setTabHistory((prev) => [...prev.slice(-15), activeTab]);
        pushTabHistoryEntry(tab);
      }
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function openAddModal(subject: Subject | null = null, category: ResourceCategory = 'Class Notes') {
    if (!auth.currentUser) {
      const ok = await handleSignIn();
      if (!ok) return;
    }
    setAddModalState({ open: true, subject, category });
  }

  async function handleSubmitResource(payload: {
    subject: Subject;
    title: string;
    url: string;
    category: ResourceCategory;
    description: string;
  }) {
    let activeUser = auth.currentUser;
    if (!activeUser) {
      const ok = await handleSignIn();
      if (!ok) throw new Error('Please sign in with Google to submit a resource link.');
      activeUser = auth.currentUser;
    }
    if (!activeUser) throw new Error('Sign-in required.');

    const newDoc = {
      title: payload.title.trim(),
      description: payload.description.trim(),
      platform: detectPlatform(payload.url),
      url: payload.url.trim(),
      category: payload.category,
      department: payload.subject.department,
      level: payload.subject.level,
      term: payload.subject.term,
      subjectCode: payload.subject.code,
      status: 'pending' as const,
      submittedBy: (activeUser.displayName || 'BTEC Student').slice(0, 120),
      ownerId: activeUser.uid,
      uploadDate: new Date().toISOString(),
    };

    try {
      await addDoc(collection(db, 'resources'), newDoc);
      setAddModalState((prev) => ({ ...prev, open: false }));
      showToast('success', 'Submitted! Your link will appear after Admin approval.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'resources');
    }
  }

  async function handleApproveResource(id: string) {
    try {
      await updateDoc(doc(db, 'resources', id), { status: 'approved' });
      showToast('success', 'Resource approved and published.');
      await loadPublicData(true);
    } catch (err) {
      console.error('Approve resource failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to approve resource.');
    }
  }

  async function moveToTrash(
    originalCollection: TrashCollection,
    id: string,
    fallbackTitle?: string,
    fallbackSubtitle?: string
  ) {
    const ref = doc(db, originalCollection, id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Item not found.');
    }
    const data = snap.data() as Record<string, unknown>;
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const title = String(
      fallbackTitle || data.title || data.name || (data.code ? `${data.code}` : id)
    );
    const subtitle = String(
      fallbackSubtitle ||
        [data.subjectCode, data.department, data.bloodGroup].filter(Boolean).join(' • ') ||
        originalCollection
    );

    await addDoc(collection(db, 'trash'), {
      originalCollection,
      originalId: id,
      title,
      subtitle,
      data,
      deletedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      deletedBy: auth.currentUser?.email || auth.currentUser?.displayName || 'Admin',
    });
    await deleteDoc(ref);
  }

  async function handleDeleteResource(id: string) {
    try {
      await moveToTrash('resources', id);
      showToast('success', 'Moved to Trash (recoverable for 30 days).');
      await loadPublicData(true);
    } catch (err) {
      console.error('Delete resource failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to delete resource.');
    }
  }

  async function handleApproveLab(id: string) {
    try {
      await updateDoc(doc(db, 'labReports', id), { status: 'approved' });
      showToast('success', 'Lab report approved and published.');
      await loadPublicData(true);
    } catch (err) {
      console.error('Approve lab failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to approve lab report.');
    }
  }

  async function handleDeleteLab(id: string) {
    try {
      await moveToTrash('labReports', id);
      showToast('success', 'Lab report moved to Trash (30 days).');
      await loadPublicData(true);
    } catch (err) {
      console.error('Delete lab failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to delete lab report.');
    }
  }

  // Admin direct publish (two-step to satisfy firestore.rules create status == 'pending')
  async function handleCreateResourceAdmin(payload: {
    subject: Subject;
    title: string;
    url: string;
    category: ResourceCategory;
    description: string;
  }) {
    const activeUser = auth.currentUser;
    if (!activeUser || !isAdmin) throw new Error('Admin sign-in required.');
    const newDoc = {
      title: payload.title.trim(),
      description: payload.description.trim(),
      platform: detectPlatform(payload.url),
      url: payload.url.trim(),
      category: payload.category,
      department: payload.subject.department,
      level: payload.subject.level,
      term: payload.subject.term,
      subjectCode: payload.subject.code,
      status: 'pending' as const,
      submittedBy: (activeUser.displayName || 'BTEC Student').slice(0, 120),
      ownerId: activeUser.uid,
      uploadDate: new Date().toISOString(),
    };
    const ref = await addDoc(collection(db, 'resources'), newDoc);
    await updateDoc(doc(db, 'resources', ref.id), { status: 'approved' });
    showToast('success', 'Resource published successfully.');
    await loadPublicData(true);
  }

  async function handleUpdateResourceAdmin(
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
  ) {
    await updateDoc(doc(db, 'resources', item.id), {
      title: payload.title.trim(),
      description: payload.description.trim(),
      platform: detectPlatform(payload.url),
      url: payload.url.trim(),
      category: payload.category,
      department: payload.department,
      level: payload.level,
      term: payload.term,
      subjectCode: payload.subjectCode,
      status: payload.status,
    });
    showToast('success', 'Resource updated.');
    await loadPublicData(true);
  }

  async function handleCreateSyllabusAdmin(
    payload: Omit<SyllabusItem, 'id' | 'updatedDate' | 'platform'>
  ) {
    await addDoc(collection(db, 'syllabus'), {
      ...payload,
      platform: detectPlatform(payload.url),
      updatedDate: new Date().toISOString(),
    });
    showToast('success', 'Syllabus PDF added.');
    await loadPublicData(true);
  }

  async function handleUpdateSyllabusAdmin(
    id: string,
    payload: Omit<SyllabusItem, 'id' | 'updatedDate' | 'platform'>
  ) {
    await updateDoc(doc(db, 'syllabus', id), {
      ...payload,
      platform: detectPlatform(payload.url),
      updatedDate: new Date().toISOString(),
    });
    showToast('success', 'Syllabus PDF updated.');
    await loadPublicData(true);
  }

  async function handleDeleteSyllabusAdmin(id: string) {
    try {
      await moveToTrash('syllabus', id);
      showToast('success', 'Syllabus PDF moved to Trash (30 days).');
      await loadPublicData(true);
    } catch (err) {
      console.error('Delete syllabus failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to delete syllabus.');
    }
  }

  async function handleCreateSubjectAdmin(payload: Omit<Subject, 'id'>) {
    await addDoc(collection(db, 'subjects'), payload);
    showToast('success', 'Subject added.');
    await loadPublicData(true);
  }

  async function handleUpdateSubjectAdmin(id: string, payload: Omit<Subject, 'id'>) {
    await updateDoc(doc(db, 'subjects', id), payload);
    showToast('success', 'Subject updated.');
    await loadPublicData(true);
  }

  async function handleDeleteSubjectAdmin(id: string) {
    try {
      await moveToTrash('subjects', id);
      showToast('success', 'Subject moved to Trash (30 days).');
      await loadPublicData(true);
    } catch (err) {
      console.error('Delete subject failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to delete subject.');
    }
  }

  async function handleCreateDonorAdmin(payload: Omit<BloodDonor, 'id'>) {
    await addDoc(collection(db, 'bloodDonors'), payload);
    showToast('success', 'Blood donor added.');
    await loadPublicData(true);
  }

  async function handleUpdateDonorAdmin(id: string, payload: Omit<BloodDonor, 'id'>) {
    await updateDoc(doc(db, 'bloodDonors', id), payload);
    showToast('success', 'Blood donor updated.');
    await loadPublicData(true);
  }

  async function handleDeleteDonorAdmin(id: string) {
    try {
      await moveToTrash('bloodDonors', id);
      showToast('success', 'Blood donor moved to Trash (30 days).');
      await loadPublicData(true);
    } catch (err) {
      console.error('Delete donor failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to delete donor.');
    }
  }

  async function handleRestoreTrash(item: TrashItem) {
    try {
      await setDoc(doc(db, item.originalCollection, item.originalId), item.data);
      await deleteDoc(doc(db, 'trash', item.id));
      showToast('success', `Restored "${item.title}".`);
      await loadPublicData(true);
    } catch (err) {
      console.error('Restore trash failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to restore item.');
    }
  }

  async function handleDeleteTrashForever(id: string) {
    try {
      await deleteDoc(doc(db, 'trash', id));
      showToast('success', 'Permanently deleted.');
    } catch (err) {
      console.error('Permanent delete failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to permanently delete item.');
    }
  }

  async function handleCleanExpiredTrash() {
    const nowMs = Date.now();
    const expired = trashItems.filter((item) => new Date(item.expiresAt).getTime() <= nowMs);
    if (expired.length === 0) return;
    try {
      await Promise.all(expired.map((item) => deleteDoc(doc(db, 'trash', item.id))));
      showToast('success', `Cleaned ${expired.length} expired item(s) from Trash.`);
    } catch (err) {
      console.error('Clean expired trash failed:', err);
      showToast('error', 'Failed to clean expired Trash items.');
    }
  }

  async function handleSubmitPdfReport(payload: {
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
  }) {
    const activeUser = auth.currentUser;
    const docData: Record<string, unknown> = {
      resourceId: payload.resourceId,
      resourceTitle: payload.resourceTitle,
      resourceUrl: payload.resourceUrl,
      currentDepartment: payload.currentDepartment,
      currentLevel: payload.currentLevel,
      currentTerm: payload.currentTerm,
      currentSubjectCode: payload.currentSubjectCode,
      currentCategory: payload.currentCategory,
      action: payload.action,
      status: 'pending',
      reportedBy: (activeUser?.displayName || activeUser?.email || 'BTEC Student').slice(0, 120),
      createdAt: new Date().toISOString(),
    };
    if (payload.reason) docData.reason = payload.reason;
    if (payload.action === 'rename' && payload.suggestedTitle) {
      docData.suggestedTitle = payload.suggestedTitle;
    }
    if (payload.action === 'move') {
      if (payload.suggestedDepartment) docData.suggestedDepartment = payload.suggestedDepartment;
      if (payload.suggestedLevel) docData.suggestedLevel = payload.suggestedLevel;
      if (payload.suggestedTerm) docData.suggestedTerm = payload.suggestedTerm;
      if (payload.suggestedSubjectCode) docData.suggestedSubjectCode = payload.suggestedSubjectCode;
      if (payload.suggestedCategory) docData.suggestedCategory = payload.suggestedCategory;
    }
    await addDoc(collection(db, 'pdfReports'), docData);
    showToast('success', 'Report submitted! An Admin will review it shortly.');
  }

  async function handleApproveReport(report: PdfReportItem) {
    try {
      const targetRes =
        (report.resourceId ? resources.find((r) => r.id === report.resourceId) : undefined) ??
        resources.find((r) => r.url === report.resourceUrl);

      if (!targetRes) {
        await deleteDoc(doc(db, 'pdfReports', report.id));
        showToast('error', 'Target PDF no longer exists; report cleared.');
        return;
      }

      if (report.action === 'remove') {
        await moveToTrash('resources', targetRes.id);
        showToast('success', 'PDF moved to Trash (30 days) from report.');
      } else if (report.action === 'rename') {
        const nextTitle = (report.suggestedTitle || '').trim().slice(0, 200);
        if (!nextTitle) {
          throw new Error('Report has an empty suggested name.');
        }
        await updateDoc(doc(db, 'resources', targetRes.id), {
          title: nextTitle,
        });
        showToast('success', 'PDF title updated from report.');
      } else if (report.action === 'move') {
        await updateDoc(doc(db, 'resources', targetRes.id), {
          department: report.suggestedDepartment ?? targetRes.department,
          level: report.suggestedLevel ?? targetRes.level,
          term: report.suggestedTerm ?? targetRes.term,
          subjectCode: (report.suggestedSubjectCode || targetRes.subjectCode).slice(0, 20),
          category: report.suggestedCategory ?? targetRes.category,
        });
        showToast('success', 'PDF moved to new subject/location.');
      }
      await deleteDoc(doc(db, 'pdfReports', report.id));
      clearPublicCache();
      await loadPublicData(true);
    } catch (err) {
      console.error('Approve report failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to apply report.');
    }
  }

  async function handleRejectReport(id: string) {
    try {
      await deleteDoc(doc(db, 'pdfReports', id));
      showToast('success', 'Report dismissed.');
    } catch (err) {
      console.error('Reject report failed:', err);
      showToast('error', err instanceof Error ? err.message : 'Failed to dismiss report.');
    }
  }

  const totalPending = pendingResources.length + pendingLabs.length + pdfReports.length;
  const meta = PAGE_META[activeTab];

  if (isDesktopAuthBridge) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#000000] text-[#0F172A] dark:text-[#FFFFFF] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] shadow-xl overflow-hidden">
          <div className="px-6 py-5 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white">
            <h1 className="font-headline font-extrabold text-xl tracking-tight">
              BTEC NOTEBOOK Desktop
            </h1>
            <p className="text-xs text-white/85 mt-1">
              Sign in with Google in your browser and return to the PC app automatically.
            </p>
          </div>
          <div className="p-6 flex flex-col gap-4 text-center">
            {desktopCallbackUrl ? (
              <>
                <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto">
                  <Icon name="check_circle" className="text-[28px]" filled />
                </div>
                <p className="font-headline font-bold text-base">Sign-in successful!</p>
                <p className="text-xs text-[#64748B] dark:text-[#9CA3AF]">
                  Returning to the BTEC NOTEBOOK desktop app. If it doesn&rsquo;t open automatically,
                  click the button below.
                </p>
                <a
                  href={desktopCallbackUrl}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-label text-sm font-semibold transition-colors"
                >
                  <Icon name="open_in_new" className="text-[18px]" />
                  <span>Open BTEC NOTEBOOK App</span>
                </a>
              </>
            ) : (
              <>
                <p className="text-sm text-[#475569] dark:text-[#A3A3A3]">
                  Click below to choose your Google account and connect it to the Windows app.
                </p>
                <button
                  type="button"
                  disabled={desktopAuthBusy}
                  onClick={async () => {
                    setDesktopAuthBusy(true);
                    setDesktopAuthError(null);
                    const res = await signInWithGoogleForDesktop();
                    if (res.redirecting) return;
                    setDesktopAuthBusy(false);
                    if (res.errorMessage) {
                      setDesktopAuthError(res.errorMessage);
                    } else if (res.callbackUrl) {
                      setDesktopCallbackUrl(res.callbackUrl);
                      window.location.href = res.callbackUrl;
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  <Icon name="login" className="text-[18px]" />
                  <span>{desktopAuthBusy ? 'Signing in...' : 'Continue with Google'}</span>
                </button>
                {desktopAuthError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{desktopAuthError}</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#000000] text-[#0F172A] dark:text-[#FFFFFF]">
      <div className="min-h-screen max-w-screen-2xl mx-auto p-2 sm:p-4 lg:p-6 pb-24 lg:pb-6 flex flex-col lg:flex-row gap-3 sm:gap-4 lg:gap-6">
        {/* Desktop Slim Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onNavigate={(tab) => handleNavigate(tab)}
          onQuickAdd={() => openAddModal(null, 'Class Notes')}
          onOpenDownloads={() => setDownloadModalOpen(true)}
          isAdmin={isAdmin}
          pendingCount={totalPending}
        />

        {/* Crisp White Main Canvas Panel */}
        <main className="flex-1 min-w-0 canvas-panel p-3.5 sm:p-6 lg:p-8 flex flex-col gap-5 sm:gap-6 lg:gap-8">
          <CanvasHeader
            title={meta.title}
            searchPlaceholder={meta.placeholder}
            searchValue={searchByTab[activeTab]}
            onSearchChange={(val) =>
              setSearchByTab((prev) => ({ ...prev, [activeTab]: val }))
            }
            user={user}
            isAdmin={isAdmin}
            pendingCount={totalPending}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onNavigate={(tab) => handleNavigate(tab)}
            onOpenDownloads={() => setDownloadModalOpen(true)}
            signingIn={signingIn}
          />

          {authNotice && (
            <AuthNoticeBanner
              message={authNotice.message}
              showOpenInBrowser={authNotice.showOpenInBrowser}
              onDismiss={() => setAuthNotice(null)}
            />
          )}

          {loadError && (
            <div
              role="alert"
              className="rounded-card bg-error-container text-error-on-container px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 btec-fade-up"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadPublicData(true)}
                className="px-3.5 py-1 rounded-full bg-error text-white text-xs font-semibold btec-press"
              >
                Retry
              </button>
            </div>
          )}

          <div key={activeTab} className="btec-fade-in">
            {activeTab === 'home' && (
              <HomePage
                departments={departments}
                subjects={subjects}
                resources={resources}
                searchQuery={searchByTab.home}
                loading={loadingPublic}
                onNavigate={handleNavigate}
                onQuickAdd={() => openAddModal(null, 'Class Notes')}
              />
            )}

            {activeTab === 'notes' && (
              <NotesPage
                subjects={subjects}
                resources={resources}
                searchQuery={searchByTab.notes}
                loading={loadingPublic}
                initialDept={notesInitialDept}
                initialSubject={notesInitialSubject}
                onAddFileForSubject={(subj, cat) => openAddModal(subj, cat)}
              />
            )}

            {activeTab === 'saved' && (
              <SavedPage
                searchQuery={searchByTab.saved}
                onBrowseNotes={() => handleNavigate('notes')}
              />
            )}

            {activeTab === 'questionbank' && (
              <QuestionbankPage
                resources={resources}
                searchQuery={searchByTab.questionbank}
                loading={loadingPublic}
                onAddFile={() => openAddModal(null, 'Previous Questions')}
              />
            )}

            {activeTab === 'community' && (
              <CommunityPage
                key={communityTab}
                initialTab={communityTab}
                bloodDonors={bloodDonors}
                labReports={labReports}
                subjects={subjects}
                searchQuery={searchByTab.community}
                loading={loadingPublic}
              />
            )}

            {activeTab === 'syllabus' && (
              <SyllabusPage
                syllabus={syllabus}
                searchQuery={searchByTab.syllabus}
                loading={loadingPublic}
              />
            )}

            {activeTab === 'admin' && isAdmin && (
              <Suspense
                fallback={
                  <div className="space-y-4 py-4">
                    <div className="h-12 rounded-card btec-skeleton" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="h-32 rounded-card btec-skeleton" />
                      <div className="h-32 rounded-card btec-skeleton" />
                    </div>
                  </div>
                }
              >
                <AdminPage
                  departmentsCount={departments.length}
                  subjects={subjects}
                  resources={resources}
                  pendingResources={pendingResources}
                  pendingLabs={pendingLabs}
                  pdfReports={pdfReports}
                  syllabus={syllabus}
                  bloodDonors={bloodDonors}
                  searchQuery={searchByTab.admin}
                  onApproveResource={handleApproveResource}
                  onDeleteResource={handleDeleteResource}
                  onApproveLab={handleApproveLab}
                  onDeleteLab={handleDeleteLab}
                  onCreateResourceAdmin={handleCreateResourceAdmin}
                  onUpdateResourceAdmin={handleUpdateResourceAdmin}
                  onCreateSyllabusAdmin={handleCreateSyllabusAdmin}
                  onUpdateSyllabusAdmin={handleUpdateSyllabusAdmin}
                  onDeleteSyllabusAdmin={handleDeleteSyllabusAdmin}
                  onCreateSubjectAdmin={handleCreateSubjectAdmin}
                  onUpdateSubjectAdmin={handleUpdateSubjectAdmin}
                  onDeleteSubjectAdmin={handleDeleteSubjectAdmin}
                  onCreateDonorAdmin={handleCreateDonorAdmin}
                  onUpdateDonorAdmin={handleUpdateDonorAdmin}
                  onDeleteDonorAdmin={handleDeleteDonorAdmin}
                  trashItems={trashItems}
                  onRestoreTrash={handleRestoreTrash}
                  onDeleteTrashForever={handleDeleteTrashForever}
                  onCleanExpiredTrash={handleCleanExpiredTrash}
                  onApproveReport={handleApproveReport}
                  onRejectReport={handleRejectReport}
                />
              </Suspense>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNav activeTab={activeTab} onNavigate={(tab) => handleNavigate(tab)} />

      {/* Global Add Resource Modal */}
      {addModalState.open && (
        <Suspense fallback={null}>
          <AddResourceModal
            subjects={subjects}
            initialSubject={addModalState.subject}
            defaultCategory={addModalState.category}
            onClose={() => setAddModalState((prev) => ({ ...prev, open: false }))}
            onSubmit={handleSubmitResource}
          />
        </Suspense>
      )}

      {/* Global Report PDF Modal (anyone can suggest remove / move / rename) */}
      {reportTarget && (
        <Suspense fallback={null}>
          <ReportPdfModal
            target={reportTarget}
            resources={resources}
            subjects={subjects}
            onClose={() => setReportTarget(null)}
            onSubmit={handleSubmitPdfReport}
          />
        </Suspense>
      )}

      {/* Download Android & Windows Apps Modal (web only) */}
      {!isRunningAsApp() && downloadModalOpen && (
        <Suspense fallback={null}>
          <DownloadAppsModal
            open={downloadModalOpen}
            onClose={() => setDownloadModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Global In-App PDF Viewer Modal */}
      {activePdf && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm btec-backdrop-in">
              <div className="px-5 py-3.5 rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] shadow-xl flex items-center gap-3 text-sm font-semibold text-[#0F172A] dark:text-white btec-modal-pop">
                <span className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <span>Opening PDF viewer...</span>
              </div>
            </div>
          }
        >
          <PdfViewerModal
            key={activePdf.externalUrl || activePdf.embedUrl}
            title={activePdf.title}
            embedUrl={activePdf.embedUrl}
            externalUrl={activePdf.externalUrl}
            onClose={() => setActivePdf(null)}
          />
        </Suspense>
      )}

      {/* Desktop App Update Available Popup */}
      {desktopUpdate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 btec-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="desktop-update-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] shadow-2xl overflow-hidden btec-modal-pop">
            <div className="px-5 py-4 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Icon name="system_update" className="text-[22px]" />
              </span>
              <div>
                <h2 id="desktop-update-title" className="font-headline font-bold text-base leading-tight">
                  Update Available
                </h2>
                <p className="text-xs text-white/85">
                  v{desktopUpdate.currentVersion} → v{desktopUpdate.latestVersion}
                </p>
              </div>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <p className="text-sm text-[#334155] dark:text-[#D4D4D8] leading-relaxed">
                {desktopUpdate.changelog}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDesktopUpdate(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-[#475569] dark:text-[#A3A3A3] hover:bg-[#F1F5F9] dark:hover:bg-[#1F2937] transition-colors"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.btecDesktop?.openExternalUrl) {
                      void window.btecDesktop.openExternalUrl(desktopUpdate.downloadUrl);
                    } else {
                      window.open(desktopUpdate.downloadUrl, '_blank', 'noopener,noreferrer');
                    }
                    setDesktopUpdate(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Icon name="download" className="text-[18px]" />
                  <span>Download Update</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 bottom-20 lg:bottom-6 z-50 px-4 py-2.5 rounded-full shadow-lg text-sm font-medium flex items-center gap-2 max-w-[92vw] btec-fade-up ${
            toast.kind === 'error'
              ? 'bg-error text-white'
              : 'bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A]'
          }`}
        >
          <Icon name={toast.kind === 'error' ? 'error' : 'check_circle'} className="text-[18px] shrink-0" filled />
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
