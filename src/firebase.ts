import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

declare global {
  interface Window {
    btecDesktop?: {
      isDesktop: boolean;
      openExternalLogin: () => Promise<boolean>;
      openExternalUrl: (url: string) => Promise<boolean>;
      downloadFile?: (payload: { url: string; fileName: string }) => Promise<{
        ok: boolean;
        canceled?: boolean;
        fileName?: string;
        error?: string;
      }>;
      fetchPdfBytes?: (payload: { url: string }) => Promise<{
        ok: boolean;
        bytes?: Uint8Array;
        error?: string;
      }>;
      getPdfPageCount?: (payload: { url: string }) => Promise<{
        ok: boolean;
        pageCount?: number;
        error?: string;
      }>;
      onAuthToken: (
        callback: (payload: { idToken?: string; accessToken?: string }) => void
      ) => () => void;
      consumePendingAuth?: () => Promise<{ idToken?: string; accessToken?: string } | null>;
      onUpdateAvailable: (
        callback: (payload: {
          currentVersion: string;
          latestVersion: string;
          changelog: string;
          downloadUrl: string;
        }) => void
      ) => () => void;
    };
  }
}

const webFirebaseConfig = {
  ...firebaseConfig,
  authDomain:
    typeof window !== 'undefined' && window.location.hostname === 'btec-notebook.vercel.app'
      ? 'btec-notebook.vercel.app'
      : firebaseConfig.authDomain,
};

const app = initializeApp(webFirebaseConfig);
export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getStandaloneUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function normalizeLocalhostIfNeeded(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.hostname === '127.0.0.1') {
    const target = getStandaloneUrl();
    window.location.replace(target);
    return true;
  }
  return false;
}

export interface SignInResult {
  user: User | null;
  needsExternalBrowser: boolean;
  errorMessage: string | null;
  redirecting?: boolean;
}

const NO_REDIRECT_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
]);

export function buildDesktopCallbackUrl(cred: UserCredential): string | null {
  const oauth = GoogleAuthProvider.credentialFromResult(cred);
  const idToken = oauth?.idToken || '';
  const accessToken = oauth?.accessToken || '';
  if (!idToken && !accessToken) return null;
  const params = new URLSearchParams();
  if (idToken) params.set('id_token', idToken);
  if (accessToken) params.set('access_token', accessToken);
  return `btec-notebook://auth?${params.toString()}`;
}

export async function signInWithGoogleTokens(
  idToken?: string,
  accessToken?: string
): Promise<User> {
  const credential = GoogleAuthProvider.credential(idToken || null, accessToken || undefined);
  const res = await signInWithCredential(auth, credential);
  return res.user;
}

export async function signInWithGoogle(): Promise<SignInResult> {
  // Inside the Windows Electron (.exe) app, open the PC's default browser to sign in
  if (typeof window !== 'undefined' && window.btecDesktop?.isDesktop) {
    try {
      await window.btecDesktop.openExternalLogin();
      return {
        user: null,
        needsExternalBrowser: false,
        errorMessage: null,
        redirecting: true,
      };
    } catch (err: unknown) {
      return {
        user: null,
        needsExternalBrowser: false,
        errorMessage:
          err instanceof Error ? err.message : 'Unable to open browser for Google Sign-In.',
      };
    }
  }

  if (normalizeLocalhostIfNeeded()) {
    return { user: null, needsExternalBrowser: false, errorMessage: null };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const startRedirect = async (): Promise<SignInResult> => {
    try {
      await signInWithRedirect(auth, provider);
      return {
        user: null,
        needsExternalBrowser: false,
        errorMessage: null,
        redirecting: true,
      };
    } catch (redirectErr: unknown) {
      const redirectMsg =
        redirectErr instanceof Error
          ? redirectErr.message
          : 'Unable to redirect to Google Sign-In.';
      return {
        user: null,
        needsExternalBrowser: window.self !== window.top,
        errorMessage: redirectMsg,
      };
    }
  };

  // Brave / restricted environments may disable or override window.open
  if (typeof window === 'undefined' || typeof window.open !== 'function') {
    return startRedirect();
  }

  try {
    const cred = await signInWithPopup(auth, provider);
    return { user: cred.user, needsExternalBrowser: false, errorMessage: null };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    const message = err instanceof Error ? err.message : 'Unable to sign in with Google.';

    if (NO_REDIRECT_CODES.has(code)) {
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      return {
        user: null,
        needsExternalBrowser: inIframe,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'This domain is not yet authorized for Google Sign-In. Open in a browser tab or wait a minute and reload.'
            : inIframe
              ? 'Google Sign-In popup was blocked or closed. Open this app in a full browser tab to sign in.'
              : 'Google Sign-In was cancelled. Please try again.',
      };
    }

    // Automatically fall back to redirect when popup fails (e.g. window.open errors, popup-blocked)
    console.warn('signInWithPopup failed, falling back to signInWithRedirect:', code || message);
    return startRedirect();
  }
}

export async function handleGoogleRedirectResult(): Promise<{
  user: User | null;
  errorMessage: string | null;
  desktopCallbackUrl?: string | null;
}> {
  try {
    const cred = await getRedirectResult(auth);
    return {
      user: cred?.user ?? null,
      errorMessage: null,
      desktopCallbackUrl: cred ? buildDesktopCallbackUrl(cred) : null,
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { user: null, errorMessage: null };
    }
    const message =
      err instanceof Error ? err.message : 'Unable to complete Google Sign-In redirect.';
    console.error('getRedirectResult error:', code, message);
    return { user: null, errorMessage: message };
  }
}

export async function signInWithGoogleForDesktop(): Promise<{
  callbackUrl: string | null;
  errorMessage: string | null;
  redirecting?: boolean;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  if (typeof window === 'undefined' || typeof window.open !== 'function') {
    await signInWithRedirect(auth, provider);
    return { callbackUrl: null, errorMessage: null, redirecting: true };
  }

  try {
    const cred = await signInWithPopup(auth, provider);
    const callbackUrl = buildDesktopCallbackUrl(cred);
    if (!callbackUrl) {
      return { callbackUrl: null, errorMessage: 'Could not extract Google sign-in token.' };
    }
    return { callbackUrl, errorMessage: null };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { callbackUrl: null, errorMessage: 'Sign-in cancelled. Please try again.' };
    }
    try {
      await signInWithRedirect(auth, provider);
      return { callbackUrl: null, errorMessage: null, redirecting: true };
    } catch (redirectErr: unknown) {
      return {
        callbackUrl: null,
        errorMessage:
          redirectErr instanceof Error ? redirectErr.message : 'Unable to sign in with Google.',
      };
    }
  }
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

// Project owner email fallback is checked in Firestore rules alongside /admins/{uid}
export const ADMIN_DOC_COLLECTION = 'admins';
