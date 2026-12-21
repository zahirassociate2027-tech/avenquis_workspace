'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/contacts',
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let cachedGisUser: User | null = null;
let isSigningIn = false;

const gisListeners = new Set<(user: User | null, token: string | null) => void>();

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface WindowWithGis extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: GisTokenResponse) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => GisTokenClient;
        revoke?: (token: string, done?: () => void) => void;
      };
    };
  };
}

let gisScriptPromise: Promise<void> | null = null;

function ensureGisLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser.'));
  }
  const win = window as WindowWithGis;
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://accounts.google.com/gsi/client"]'
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => {
            gisScriptPromise = null;
            reject(new Error('Failed to load Google Sign-In script.'));
          },
          { once: true }
        );
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisScriptPromise = null;
        reject(new Error('Failed to load Google Sign-In script.'));
      };
      document.head.appendChild(script);
    });
  }
  return gisScriptPromise;
}

function createProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent',
  });
  return provider;
}

async function signInWithGisFallback(): Promise<{
  user: User;
  accessToken: string;
}> {
  const clientId =
    (firebaseConfig as { oAuthClientId?: string }).oAuthClientId?.trim() || '';
  if (!clientId) {
    throw new Error('Google OAuth Client ID is not configured.');
  }

  await ensureGisLoaded();
  const win = window as WindowWithGis;
  const oauth2 = win.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services OAuth client is unavailable.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: [...WORKSPACE_SCOPES, 'openid', 'email', 'profile'].join(' '),
      callback: (resp: GisTokenResponse) => {
        if (resp.error) {
          reject(
            new Error(resp.error_description || `Google OAuth error: ${resp.error}`)
          );
          return;
        }
        if (!resp.access_token) {
          reject(new Error('Google OAuth did not return an access token.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(
          new Error(
            err.message ||
              (err.type === 'popup_closed'
                ? 'Google sign-in popup was closed before finishing.'
                : 'Google sign-in popup was blocked or cancelled.')
          )
        );
      },
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  });

  let email: string | null = null;
  let displayName: string | null = 'Google Workspace User';
  let photoURL: string | null = null;
  let uid = 'gis-user';

  try {
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (profileRes.ok) {
      const profile = (await profileRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
      };
      if (profile.sub) uid = profile.sub;
      if (profile.email) email = profile.email;
      if (profile.name) displayName = profile.name;
      if (profile.picture) photoURL = profile.picture;
    }
  } catch {
    // Non-blocking profile fetch
  }

  const userShim = {
    uid,
    email,
    displayName,
    photoURL,
  } as unknown as User;

  cachedGisUser = userShim;
  cachedAccessToken = accessToken;
  gisListeners.forEach((cb) => cb(cachedGisUser, cachedAccessToken));
  return { user: userShim, accessToken };
}

export function subscribeGoogleAuth(
  onUserChange: (user: User | null, token: string | null) => void
): () => void {
  gisListeners.add(onUserChange);
  if (typeof window !== 'undefined') {
    void ensureGisLoaded().catch(() => {});
  }

  const unsubFirebase = onAuthStateChanged(auth, (user) => {
    if (cachedGisUser && cachedAccessToken) {
      onUserChange(cachedGisUser, cachedAccessToken);
      return;
    }
    if (!user) {
      cachedAccessToken = null;
      onUserChange(null, null);
      return;
    }
    if (!isSigningIn) {
      onUserChange(user, cachedAccessToken);
    }
  });

  return () => {
    gisListeners.delete(onUserChange);
    unsubFirebase();
  };
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const clientId =
      (firebaseConfig as { oAuthClientId?: string }).oAuthClientId?.trim() || '';
    const isCloudRunPreview =
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.run.app');

    // On dynamic *.run.app preview URLs, use Google Identity Services directly
    // within the user click gesture to avoid Firebase auth/unauthorized-domain.
    if (isCloudRunPreview && clientId) {
      return await signInWithGisFallback();
    }

    const provider = createProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error(
          'Google sign-in completed, but no Workspace access token was returned.'
        );
      }
      cachedGisUser = null;
      cachedAccessToken = credential.accessToken;
      return { user: result.user, accessToken: cachedAccessToken };
    } catch (firebaseErr) {
      const code =
        typeof firebaseErr === 'object' &&
        firebaseErr !== null &&
        'code' in firebaseErr
          ? String((firebaseErr as { code?: unknown }).code ?? '')
          : '';
      const msg =
        firebaseErr instanceof Error ? firebaseErr.message : String(firebaseErr);

      if (
        (code === 'auth/unauthorized-domain' ||
          msg.includes('unauthorized-domain')) &&
        clientId
      ) {
        return await signInWithGisFallback();
      }
      throw firebaseErr;
    }
  } finally {
    isSigningIn = false;
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedAccessToken(): void {
  cachedAccessToken = null;
  cachedGisUser = null;
}

export async function signOutGoogleWorkspace(): Promise<void> {
  const tokenToRevoke = cachedAccessToken;
  cachedAccessToken = null;
  cachedGisUser = null;
  gisListeners.forEach((cb) => cb(null, null));

  if (tokenToRevoke && typeof window !== 'undefined') {
    try {
      const win = window as WindowWithGis;
      win.google?.accounts?.oauth2?.revoke?.(tokenToRevoke);
    } catch {
      // Ignore revoke errors
    }
  }
  await signOut(auth);
}
