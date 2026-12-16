import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

/**
 * TWO STRANGERS BD — Firebase Configuration Module
 *
 * Replace the placeholder values below OR set VITE_FIREBASE_* in your .env file.
 * Safe for client-side use under Firebase Spark Plan.
 * NEVER place Firebase Admin SDK credentials or service account keys here.
 */
function cleanEnv(val: string | undefined): string {
  return (val || '').trim();
}

export const firebaseConfig = {
  apiKey: cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  databaseURL: cleanEnv(import.meta.env.VITE_FIREBASE_DATABASE_URL).replace(/\/+$/, ''),
  projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID),
};

const PLACEHOLDER_MARKERS = ['YOUR_', 'MY_', 'REPLACE_', 'EXAMPLE'];

function isValidConfigValue(val: string | undefined): boolean {
  if (!val || val.trim() === '') return false;
  return !PLACEHOLDER_MARKERS.some((marker) => val.includes(marker));
}

export const isFirebaseConfigured: boolean = Boolean(
  isValidConfigValue(firebaseConfig.apiKey) &&
    isValidConfigValue(firebaseConfig.authDomain) &&
    isValidConfigValue(firebaseConfig.databaseURL) &&
    firebaseConfig.databaseURL.startsWith('https://') &&
    isValidConfigValue(firebaseConfig.projectId) &&
    isValidConfigValue(firebaseConfig.appId)
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let rtdb: Database | null = null;
let firebaseInitError: string | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(app);
    rtdb = getDatabase(app);
  } catch (err) {
    firebaseInitError =
      err instanceof Error ? err.message : 'Failed to initialize Firebase services.';
    app = null;
    auth = null;
    rtdb = null;
  }
}

export { app, auth, rtdb, firebaseInitError };
