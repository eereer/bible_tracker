import { BIBLE_BOOKS, NT_BOOKS, parseChapterKey } from '../data/bibleData';
import type { BibleTranslation, ChunkConfig, TrackerState } from '../types/tracker';
import { getTodayDateString } from './dateUtils';

export const STORAGE_KEY = 'bible-tracker-online:v1';

const VALID_TRANSLATIONS = new Set<BibleTranslation>([
  'ESV',
  'NIV',
  'KJV',
  'NLT',
  'CSB',
  'NASB',
]);

export const DEFAULT_STATE: TrackerState = {
  version: 1,
  readChapters: {},
  dailyGoal: {
    chaptersPerDay: 3,
    minutesPerDay: 12,
  },
  plans: [],
  activePlanId: null,
  translation: 'ESV',
  theme: 'light',
};

export interface StarterPreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  buildConfig: (startDate?: string) => ChunkConfig;
}

const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

export const STARTER_PLAN_PRESETS: StarterPreset[] = [
  {
    id: 'whole-bible-year',
    title: 'Whole Bible in 1 Year',
    subtitle: 'Daily Old + New Testament paired chunks across 365 days (~11 min/day)',
    badge: '66 Books · 365 Days',
    buildConfig: (startDate = getTodayDateString()) => ({
      name: 'Whole Bible in 1 Year',
      selectedBookIds: BIBLE_BOOKS.map((b) => b.id),
      chapterRanges: {},
      unreadOnly: false,
      order: 'ot-nt-paired',
      mode: 'by-days',
      chaptersPerChunk: 3,
      targetDays: 365,
      targetMinutes: 12,
      keepBookBoundaries: false,
      startDate,
      readingDaysOfWeek: ALL_WEEKDAYS,
    }),
  },
  {
    id: 'nt-90-days',
    title: 'New Testament in 90 Days',
    subtitle: 'Read Matthew through Revelation in ~3 chapters a day',
    badge: '27 Books · 90 Days',
    buildConfig: (startDate = getTodayDateString()) => ({
      name: 'New Testament in 90 Days',
      selectedBookIds: NT_BOOKS.map((b) => b.id),
      chapterRanges: {},
      unreadOnly: false,
      order: 'canonical',
      mode: 'by-days',
      chaptersPerChunk: 3,
      targetDays: 90,
      targetMinutes: 10,
      keepBookBoundaries: false,
      startDate,
      readingDaysOfWeek: ALL_WEEKDAYS,
    }),
  },
  {
    id: 'gospels-30-days',
    title: 'Gospels in 30 Days',
    subtitle: 'Journey through Matthew, Mark, Luke, and John without mixing books',
    badge: '4 Books · 30 Days',
    buildConfig: (startDate = getTodayDateString()) => ({
      name: 'Gospels in 30 Days',
      selectedBookIds: ['mat', 'mrk', 'luk', 'jhn'],
      chapterRanges: {},
      unreadOnly: false,
      order: 'canonical',
      mode: 'by-days',
      chaptersPerChunk: 3,
      targetDays: 30,
      targetMinutes: 12,
      keepBookBoundaries: true,
      startDate,
      readingDaysOfWeek: ALL_WEEKDAYS,
    }),
  },
  {
    id: 'psalms-proverbs-60',
    title: 'Psalms & Proverbs in 60 Days',
    subtitle: 'Daily wisdom & worship in gentle 3-chapter chunks',
    badge: '2 Books · 61 Chunks',
    buildConfig: (startDate = getTodayDateString()) => ({
      name: 'Psalms & Proverbs in 60 Days',
      selectedBookIds: ['psa', 'pro'],
      chapterRanges: {},
      unreadOnly: false,
      order: 'canonical',
      mode: 'by-chapters',
      chaptersPerChunk: 3,
      targetDays: 60,
      targetMinutes: 8,
      keepBookBoundaries: true,
      startDate,
      readingDaysOfWeek: ALL_WEEKDAYS,
    }),
  },
];

export function validateImportedState(raw: unknown): TrackerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const cleanedRead: Record<string, string> = {};
  if (obj.readChapters && typeof obj.readChapters === 'object') {
    for (const [k, v] of Object.entries(obj.readChapters as Record<string, unknown>)) {
      if (parseChapterKey(k) && typeof v === 'string' && v.trim().length > 0) {
        cleanedRead[k] = v;
      }
    }
  }

  const rawGoal = (obj.dailyGoal && typeof obj.dailyGoal === 'object' ? obj.dailyGoal : {}) as Record<
    string,
    unknown
  >;
  const chaptersPerDay =
    typeof rawGoal.chaptersPerDay === 'number' && Number.isFinite(rawGoal.chaptersPerDay)
      ? Math.max(1, Math.min(150, Math.round(rawGoal.chaptersPerDay)))
      : DEFAULT_STATE.dailyGoal.chaptersPerDay;
  const minutesPerDay =
    typeof rawGoal.minutesPerDay === 'number' && Number.isFinite(rawGoal.minutesPerDay)
      ? Math.max(1, Math.min(300, Math.round(rawGoal.minutesPerDay)))
      : DEFAULT_STATE.dailyGoal.minutesPerDay;

  const plans = Array.isArray(obj.plans)
    ? obj.plans.filter(
        (p): p is TrackerState['plans'][number] =>
          Boolean(
            p &&
              typeof p === 'object' &&
              typeof (p as { id?: unknown }).id === 'string' &&
              typeof (p as { name?: unknown }).name === 'string' &&
              Array.isArray((p as { chunks?: unknown }).chunks)
          )
      )
    : [];

  const activePlanId =
    typeof obj.activePlanId === 'string' && plans.some((p) => p.id === obj.activePlanId)
      ? obj.activePlanId
      : plans[0]?.id ?? null;

  const translation =
    typeof obj.translation === 'string' && VALID_TRANSLATIONS.has(obj.translation as BibleTranslation)
      ? (obj.translation as BibleTranslation)
      : DEFAULT_STATE.translation;

  const theme = obj.theme === 'dark' ? 'dark' : 'light';

  return {
    version: 1,
    readChapters: cleanedRead,
    dailyGoal: { chaptersPerDay, minutesPerDay },
    plans,
    activePlanId,
    translation,
    theme,
  };
}

export function loadState(): TrackerState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_STATE;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return validateImportedState(parsed) ?? DEFAULT_STATE;
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveState(state: TrackerState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}
