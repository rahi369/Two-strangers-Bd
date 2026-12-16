import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured, firebaseInitError } from '../firebase';
import {
  subscribeOnlineCount,
  subscribeConnectionState,
  fetchAppSettings,
  ensureAnonymousSession,
  registerPresence,
  DEFAULT_SETTINGS,
} from '../services/presenceService';
import type { AppSettings } from '../types/chat';

interface AppContextValue {
  uid: string | null;
  isAnonymous: boolean;
  firebaseReady: boolean;
  firebaseError: string | null;
  authError: string | null;
  retryFirebaseAuth: () => Promise<void>;
  rtdbConnected: boolean;
  onlineCount: number;
  rulesAccepted: boolean;
  acceptRules: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  settings: AppSettings;
}

const AppContext = createContext<AppContextValue | null>(null);

const RULES_STORAGE_KEY = 'tsbd_rules_accepted_v1';
const SOUND_STORAGE_KEY = 'tsbd_sound_enabled';
const THEME_STORAGE_KEY = 'tsbd_theme_mode';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [rtdbConnected, setRtdbConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [rulesAccepted, setRulesAccepted] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(RULES_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === null ? true : saved === 'dark';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const retryFirebaseAuth = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    setAuthError(null);
    try {
      await ensureAnonymousSession();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Anonymous authentication failed.');
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;

    let unsubCount: (() => void) | null = null;
    let unsubPresence: (() => void) | null = null;

    // Monitor RTDB WebSocket connection independently of auth so connection errors
    // are never misreported simply because anonymous auth hasn't completed yet.
    const unsubConn = subscribeConnectionState(setRtdbConnected);

    const clearAuthenticatedListeners = () => {
      if (unsubCount) {
        unsubCount();
        unsubCount = null;
      }
      if (unsubPresence) {
        unsubPresence();
        unsubPresence = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setUid(null);
        setIsAnonymous(true);
        setOnlineCount(0);
        clearAuthenticatedListeners();

        const isAdminRoute =
          typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
        if (!isAdminRoute) {
          ensureAnonymousSession()
            .then(() => setAuthError(null))
            .catch((err) => {
              setAuthError(
                err instanceof Error ? err.message : 'Anonymous authentication failed.'
              );
            });
        }
        return;
      }

      setAuthError(null);
      setUid(user.uid);
      setIsAnonymous(user.isAnonymous);

      if (user.isAnonymous && !unsubPresence) {
        unsubPresence = registerPresence(user.uid, 'browsing', null);
      }

      if (!unsubCount) {
        unsubCount = subscribeOnlineCount(setOnlineCount, (err) => {
          setAuthError(`Presence read error: ${err.message}`);
        });
      }

      fetchAppSettings().then(setSettings).catch(() => {});
    });

    return () => {
      unsubAuth();
      unsubConn();
      clearAuthenticatedListeners();
    };
  }, []);

  const acceptRules = () => {
    setRulesAccepted(true);
    try {
      sessionStorage.setItem(RULES_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const toggleDarkMode = () => {
    setDarkMode((prev) => !prev);
  };

  return (
    <AppContext.Provider
      value={{
        uid,
        isAnonymous,
        firebaseReady: isFirebaseConfigured,
        firebaseError: firebaseInitError,
        authError,
        retryFirebaseAuth,
        rtdbConnected,
        onlineCount,
        rulesAccepted,
        acceptRules,
        soundEnabled,
        toggleSound,
        darkMode,
        toggleDarkMode,
        settings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
