import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { makeChapterKey } from '../data/bibleData';
import type {
  AuthUser,
  BibleTranslation,
  ChapterRef,
  DailyGoalSettings,
  ReadingChunk,
  ReadingPlan,
  SyncStatus,
  TrackerState,
} from '../types/tracker';
import {
  ApiError,
  apiChangePassword,
  apiGetMe,
  apiGetState,
  apiLogin,
  apiLogout,
  apiLogoutAll,
  apiRegister,
  apiSaveState,
} from '../utils/api';
import { mergeChunkWithNext, shiftRemainingChunks, splitChunkInHalf } from '../utils/chunkEngine';
import { getTodayDateString } from '../utils/dateUtils';
import { getChunkProgress } from '../utils/progressStats';
import {
  DEFAULT_STATE,
  STORAGE_KEY,
  loadState,
  saveState,
  validateImportedState,
} from '../utils/storage';

interface TrackerContextValue {
  state: TrackerState;
  todayStr: string;
  user: AuthUser | null;
  authChecked: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  toggleChapter: (bookId: string, chapter: number, dateValue?: string) => void;
  markChapters: (refs: ChapterRef[], mode: 'today' | 'prior' | 'unread') => void;
  toggleChunk: (chunk: ReadingChunk) => void;
  updateDailyGoal: (goal: DailyGoalSettings) => void;
  savePlan: (plan: ReadingPlan, activate?: boolean) => void;
  setActivePlan: (planId: string | null) => void;
  deletePlan: (planId: string) => void;
  mergePlanChunk: (planId: string, chunkIndex: number) => void;
  splitPlanChunk: (planId: string, chunkIndex: number) => void;
  catchUpPlan: (planId: string) => void;
  setTranslation: (translation: BibleTranslation) => void;
  toggleTheme: () => void;
  importState: (next: TrackerState) => void;
  resetAllData: () => void;
  registerAccount: (params: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<void>;
  loginAccount: (params: { email: string; password: string }) => Promise<void>;
  logoutAccount: () => Promise<void>;
  logoutAllDevices: () => Promise<void>;
  changePassword: (params: { currentPassword: string; newPassword: string }) => Promise<void>;
  syncNow: () => Promise<void>;
}

const TrackerContext = createContext<TrackerContextValue | null>(null);

function hasLocalProgress(s: TrackerState): boolean {
  return Object.keys(s.readChapters).length > 0 || s.plans.length > 0;
}

export const TrackerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TrackerState>(() => loadState());
  const [todayStr, setTodayStr] = useState<string>(() => getTodayDateString());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const lastSyncedJsonRef = useRef<string>('');
  const stateRef = useRef<TrackerState>(state);
  stateRef.current = state;

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
  }, [state.theme]);

  // Refresh local date if app stays open across midnight
  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = getTodayDateString();
      setTodayStr((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Check authenticated session on startup
  useEffect(() => {
    let cancelled = false;

    const bootstrapSession = async () => {
      try {
        const me = await apiGetMe();
        if (cancelled) return;
        if (!me.user) {
          setUser(null);
          setSyncStatus('local');
          setAuthChecked(true);
          return;
        }

        setUser(me.user);
        setSyncStatus('loading');
        const remote = await apiGetState();
        if (cancelled) return;

        const validated = remote.state ? validateImportedState(remote.state) : null;
        if (validated) {
          lastSyncedJsonRef.current = JSON.stringify(validated);
          setState(validated);
          setLastSyncedAt(remote.updatedAt);
          setSyncStatus('synced');
        } else {
          const current = stateRef.current;
          if (hasLocalProgress(current)) {
            const saved = await apiSaveState(current);
            if (cancelled) return;
            lastSyncedJsonRef.current = JSON.stringify(current);
            setLastSyncedAt(saved.updatedAt);
          } else {
            lastSyncedJsonRef.current = JSON.stringify(current);
          }
          setSyncStatus('synced');
        }
      } catch {
        if (!cancelled) {
          setSyncStatus('local');
        }
      } finally {
        if (!cancelled) {
          setAuthChecked(true);
        }
      }
    };

    void bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced automatic sync when signed in
  useEffect(() => {
    if (!user || syncStatus === 'loading') return;

    const serialized = JSON.stringify(state);
    if (serialized === lastSyncedJsonRef.current) return;

    const timer = window.setTimeout(async () => {
      setSyncStatus('saving');
      setSyncError(null);
      try {
        const res = await apiSaveState(state);
        lastSyncedJsonRef.current = serialized;
        setLastSyncedAt(res.updatedAt);
        setSyncStatus('synced');
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setUser(null);
          setSyncStatus('local');
          setSyncError('Your session expired. Sign in again to resume cloud sync.');
        } else {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Failed to save progress to server.');
        }
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [state, user, syncStatus]);

  const toggleChapter = useCallback(
    (bookId: string, chapter: number, dateValue?: string) => {
      const key = makeChapterKey(bookId, chapter);
      setState((prev) => {
        const nextRead = { ...prev.readChapters };
        if (nextRead[key]) {
          delete nextRead[key];
        } else {
          nextRead[key] = dateValue ?? getTodayDateString();
        }
        return { ...prev, readChapters: nextRead };
      });
    },
    []
  );

  const markChapters = useCallback(
    (refs: ChapterRef[], mode: 'today' | 'prior' | 'unread') => {
      const stamp = mode === 'today' ? getTodayDateString() : 'prior';
      setState((prev) => {
        const nextRead = { ...prev.readChapters };
        for (const ref of refs) {
          const key = makeChapterKey(ref.bookId, ref.chapter);
          if (mode === 'unread') {
            delete nextRead[key];
          } else if (mode === 'prior') {
            nextRead[key] = 'prior';
          } else if (!nextRead[key]) {
            nextRead[key] = stamp;
          }
        }
        return { ...prev, readChapters: nextRead };
      });
    },
    []
  );

  const toggleChunk = useCallback((chunk: ReadingChunk) => {
    const today = getTodayDateString();
    setState((prev) => {
      const prog = getChunkProgress(chunk, prev.readChapters);
      const nextRead = { ...prev.readChapters };
      if (prog.isComplete) {
        for (const ref of chunk.chapters) {
          delete nextRead[makeChapterKey(ref.bookId, ref.chapter)];
        }
      } else {
        for (const ref of chunk.chapters) {
          const key = makeChapterKey(ref.bookId, ref.chapter);
          if (!nextRead[key]) {
            nextRead[key] = today;
          }
        }
      }
      return { ...prev, readChapters: nextRead };
    });
  }, []);

  const updateDailyGoal = useCallback((goal: DailyGoalSettings) => {
    setState((prev) => ({
      ...prev,
      dailyGoal: {
        chaptersPerDay: Math.max(1, Math.min(150, Math.round(goal.chaptersPerDay))),
        minutesPerDay: Math.max(1, Math.min(300, Math.round(goal.minutesPerDay))),
      },
    }));
  }, []);

  const savePlan = useCallback((plan: ReadingPlan, activate = true) => {
    setState((prev) => {
      const exists = prev.plans.some((p) => p.id === plan.id);
      const nextPlans = exists
        ? prev.plans.map((p) => (p.id === plan.id ? plan : p))
        : [plan, ...prev.plans];
      return {
        ...prev,
        plans: nextPlans,
        activePlanId: activate ? plan.id : prev.activePlanId,
      };
    });
  }, []);

  const setActivePlan = useCallback((planId: string | null) => {
    setState((prev) => ({
      ...prev,
      activePlanId: planId,
    }));
  }, []);

  const deletePlan = useCallback((planId: string) => {
    setState((prev) => {
      const nextPlans = prev.plans.filter((p) => p.id !== planId);
      const nextActive =
        prev.activePlanId === planId ? (nextPlans[0]?.id ?? null) : prev.activePlanId;
      return {
        ...prev,
        plans: nextPlans,
        activePlanId: nextActive,
      };
    });
  }, []);

  const mergePlanChunk = useCallback((planId: string, chunkIndex: number) => {
    setState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => (p.id === planId ? mergeChunkWithNext(p, chunkIndex) : p)),
    }));
  }, []);

  const splitPlanChunk = useCallback((planId: string, chunkIndex: number) => {
    setState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => (p.id === planId ? splitChunkInHalf(p, chunkIndex) : p)),
    }));
  }, []);

  const catchUpPlan = useCallback((planId: string) => {
    const today = getTodayDateString();
    setState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) =>
        p.id === planId ? shiftRemainingChunks(p, prev.readChapters, today) : p
      ),
    }));
  }, []);

  const setTranslation = useCallback((translation: BibleTranslation) => {
    setState((prev) => ({ ...prev, translation }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

  const importState = useCallback((next: TrackerState) => {
    setState(next);
  }, []);

  const resetAllData = useCallback(() => {
    setState((prev) => ({
      ...DEFAULT_STATE,
      theme: prev.theme,
    }));
  }, []);

  const registerAccount = useCallback(
    async (params: { email: string; password: string; displayName?: string }) => {
      const current = stateRef.current;
      const res = await apiRegister({
        email: params.email,
        password: params.password,
        displayName: params.displayName,
        ...(hasLocalProgress(current) ? { initialState: current } : {}),
      });
      lastSyncedJsonRef.current = JSON.stringify(current);
      setUser(res.user);
      setSyncError(null);
      setSyncStatus('synced');
      if (hasLocalProgress(current)) {
        setLastSyncedAt(new Date().toISOString());
      }
    },
    []
  );

  const loginAccount = useCallback(async (params: { email: string; password: string }) => {
    const res = await apiLogin(params);
    setUser(res.user);
    setSyncError(null);
    setSyncStatus('loading');

    const remote = await apiGetState();
    const validated = remote.state ? validateImportedState(remote.state) : null;
    if (validated) {
      lastSyncedJsonRef.current = JSON.stringify(validated);
      setState(validated);
      setLastSyncedAt(remote.updatedAt);
      setSyncStatus('synced');
    } else {
      const current = stateRef.current;
      if (hasLocalProgress(current)) {
        const saved = await apiSaveState(current);
        lastSyncedJsonRef.current = JSON.stringify(current);
        setLastSyncedAt(saved.updatedAt);
      } else {
        lastSyncedJsonRef.current = JSON.stringify(current);
      }
      setSyncStatus('synced');
    }
  }, []);

  const clearLocalSessionState = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    lastSyncedJsonRef.current = '';
    setUser(null);
    setSyncStatus('local');
    setSyncError(null);
    setLastSyncedAt(null);
    setState((prev) => ({
      ...DEFAULT_STATE,
      theme: prev.theme,
    }));
  }, []);

  const logoutAccount = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      clearLocalSessionState();
    }
  }, [clearLocalSessionState]);

  const logoutAllDevices = useCallback(async () => {
    await apiLogoutAll();
    clearLocalSessionState();
  }, [clearLocalSessionState]);

  const changePassword = useCallback(
    async (params: { currentPassword: string; newPassword: string }) => {
      await apiChangePassword(params);
    },
    []
  );

  const syncNow = useCallback(async () => {
    if (!user) return;
    setSyncStatus('saving');
    setSyncError(null);
    try {
      const current = stateRef.current;
      const res = await apiSaveState(current);
      lastSyncedJsonRef.current = JSON.stringify(current);
      setLastSyncedAt(res.updatedAt);
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Sync failed.');
    }
  }, [user]);

  return (
    <TrackerContext.Provider
      value={{
        state,
        todayStr,
        user,
        authChecked,
        syncStatus,
        syncError,
        lastSyncedAt,
        toggleChapter,
        markChapters,
        toggleChunk,
        updateDailyGoal,
        savePlan,
        setActivePlan,
        deletePlan,
        mergePlanChunk,
        splitPlanChunk,
        catchUpPlan,
        setTranslation,
        toggleTheme,
        importState,
        resetAllData,
        registerAccount,
        loginAccount,
        logoutAccount,
        logoutAllDevices,
        changePassword,
        syncNow,
      }}
    >
      {children}
    </TrackerContext.Provider>
  );
};

export function useTracker(): TrackerContextValue {
  const ctx = useContext(TrackerContext);
  if (!ctx) {
    throw new Error('useTracker must be used within TrackerProvider');
  }
  return ctx;
}
