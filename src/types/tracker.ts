export type Testament = 'OT' | 'NT';

export type BibleCategory =
  | 'Law'
  | 'History'
  | 'Poetry & Wisdom'
  | 'Major Prophets'
  | 'Minor Prophets'
  | 'Gospels'
  | 'Church History'
  | 'Pauline Epistles'
  | 'General Epistles'
  | 'Prophecy';

export interface BibleBook {
  id: string;
  order: number;
  name: string;
  abbr: string;
  testament: Testament;
  category: BibleCategory;
  chapters: number;
  avgMinutesPerChapter: number;
}

export interface ChapterRef {
  bookId: string;
  chapter: number;
}

/** Canonical format: `${bookId}:${chapter}`, e.g. "gen:1" */
export type ChapterKey = string;

/** Local YYYY-MM-DD calendar date or 'prior' for backfilled reading history */
export type ReadDateValue = string;

export type ChunkMode = 'by-chapters' | 'by-days' | 'by-minutes';

export type PlanOrder = 'canonical' | 'ot-nt-paired' | 'shortest-first';

export interface ChunkConfig {
  name: string;
  selectedBookIds: string[];
  chapterRanges: Record<string, { start: number; end: number }>;
  unreadOnly: boolean;
  order: PlanOrder;
  mode: ChunkMode;
  chaptersPerChunk: number;
  targetDays: number;
  targetMinutes: number;
  keepBookBoundaries: boolean;
  startDate: string;
  readingDaysOfWeek: number[];
}

export interface ReadingChunk {
  id: string;
  index: number;
  scheduledDate: string;
  chapters: ChapterRef[];
  label: string;
  estimatedMinutes: number;
}

export interface ReadingPlan {
  id: string;
  name: string;
  createdAt: string;
  config: ChunkConfig;
  chunks: ReadingChunk[];
}

export interface DailyGoalSettings {
  chaptersPerDay: number;
  minutesPerDay: number;
}

export type BibleTranslation = 'ESV' | 'NIV' | 'KJV' | 'NLT' | 'CSB' | 'NASB';

export interface TrackerState {
  version: number;
  readChapters: Record<ChapterKey, ReadDateValue>;
  dailyGoal: DailyGoalSettings;
  plans: ReadingPlan[];
  activePlanId: string | null;
  translation: BibleTranslation;
  theme: 'light' | 'dark';
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export type SyncStatus = 'local' | 'loading' | 'saving' | 'synced' | 'error';

