import {
  BIBLE_BOOKS,
  BIBLE_CATEGORIES,
  BOOKS_BY_ID,
  NT_CHAPTERS,
  OT_CHAPTERS,
  TOTAL_CHAPTERS,
  makeChapterKey,
  parseChapterKey,
} from '../data/bibleData';
import type {
  BibleBook,
  BibleCategory,
  ChapterRef,
  DailyGoalSettings,
  ReadingChunk,
  ReadingPlan,
} from '../types/tracker';
import { addDays, getTodayDateString, isValidDateString, parseLocalDate } from './dateUtils';

export interface BookStatusInfo {
  book: BibleBook;
  readCount: number;
  totalChapters: number;
  percent: number;
  status: 'completed' | 'in-progress' | 'unread';
  completedDate: string | null;
}

export interface OverallStats {
  readChapters: number;
  totalChapters: number;
  percent: number;
  completedBooks: number;
  inProgressBooks: number;
  unreadBooks: number;
  totalBooks: number;
  ot: {
    readChapters: number;
    totalChapters: number;
    percent: number;
    completedBooks: number;
    totalBooks: number;
  };
  nt: {
    readChapters: number;
    totalChapters: number;
    percent: number;
    completedBooks: number;
    totalBooks: number;
  };
}

export interface CategoryStats {
  category: BibleCategory;
  readChapters: number;
  totalChapters: number;
  percent: number;
  completedBooks: number;
  totalBooks: number;
}

export interface TodayStats {
  chaptersReadToday: number;
  minutesReadToday: number;
  chapterGoal: number;
  minutesGoal: number;
  chapterGoalPercent: number;
  minutesGoalPercent: number;
  goalMet: boolean;
  todayChapterRefs: ChapterRef[];
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  goalDaysCount: number;
  totalActiveDays: number;
}

export interface DailyActivityPoint {
  date: string;
  shortLabel: string;
  chaptersRead: number;
  goalMet: boolean;
}

export interface ChunkProgressInfo {
  completedCount: number;
  totalCount: number;
  percent: number;
  isComplete: boolean;
}

export interface PlanProgressInfo {
  completedChunks: number;
  totalChunks: number;
  completedChapters: number;
  totalChapters: number;
  percent: number;
  nextChunk: ReadingChunk | null;
  todayChunks: ReadingChunk[];
  overdueChunks: ReadingChunk[];
  upcomingChunks: ReadingChunk[];
}

export function computeBookStatuses(readChapters: Record<string, string>): BookStatusInfo[] {
  return BIBLE_BOOKS.map((book) => {
    let readCount = 0;
    let latestDated: string | null = null;
    let hasDated = false;

    for (let ch = 1; ch <= book.chapters; ch += 1) {
      const value = readChapters[makeChapterKey(book.id, ch)];
      if (value) {
        readCount += 1;
        if (isValidDateString(value)) {
          hasDated = true;
          if (!latestDated || value > latestDated) {
            latestDated = value;
          }
        }
      }
    }

    const status: BookStatusInfo['status'] =
      readCount === 0 ? 'unread' : readCount === book.chapters ? 'completed' : 'in-progress';
    const percent = Math.round((readCount / book.chapters) * 100);
    const completedDate =
      status === 'completed' ? (hasDated ? latestDated : 'prior') : null;

    return {
      book,
      readCount,
      totalChapters: book.chapters,
      percent,
      status,
      completedDate,
    };
  });
}

export function computeOverallStats(readChapters: Record<string, string>): OverallStats {
  const bookStatuses = computeBookStatuses(readChapters);
  let readTotal = 0;
  let otRead = 0;
  let ntRead = 0;
  let completedBooks = 0;
  let inProgressBooks = 0;
  let unreadBooks = 0;
  let otCompletedBooks = 0;
  let ntCompletedBooks = 0;

  for (const item of bookStatuses) {
    readTotal += item.readCount;
    if (item.book.testament === 'OT') {
      otRead += item.readCount;
      if (item.status === 'completed') otCompletedBooks += 1;
    } else {
      ntRead += item.readCount;
      if (item.status === 'completed') ntCompletedBooks += 1;
    }

    if (item.status === 'completed') completedBooks += 1;
    else if (item.status === 'in-progress') inProgressBooks += 1;
    else unreadBooks += 1;
  }

  return {
    readChapters: readTotal,
    totalChapters: TOTAL_CHAPTERS,
    percent: Number(((readTotal / TOTAL_CHAPTERS) * 100).toFixed(1)),
    completedBooks,
    inProgressBooks,
    unreadBooks,
    totalBooks: BIBLE_BOOKS.length,
    ot: {
      readChapters: otRead,
      totalChapters: OT_CHAPTERS,
      percent: Number(((otRead / OT_CHAPTERS) * 100).toFixed(1)),
      completedBooks: otCompletedBooks,
      totalBooks: 39,
    },
    nt: {
      readChapters: ntRead,
      totalChapters: NT_CHAPTERS,
      percent: Number(((ntRead / NT_CHAPTERS) * 100).toFixed(1)),
      completedBooks: ntCompletedBooks,
      totalBooks: 27,
    },
  };
}

export function computeCategoryStats(readChapters: Record<string, string>): CategoryStats[] {
  const bookStatuses = computeBookStatuses(readChapters);
  return BIBLE_CATEGORIES.map((category) => {
    const items = bookStatuses.filter((b) => b.book.category === category);
    const read = items.reduce((sum, b) => sum + b.readCount, 0);
    const total = items.reduce((sum, b) => sum + b.totalChapters, 0);
    const completedBooks = items.filter((b) => b.status === 'completed').length;
    return {
      category,
      readChapters: read,
      totalChapters: total,
      percent: total > 0 ? Number(((read / total) * 100).toFixed(1)) : 0,
      completedBooks,
      totalBooks: items.length,
    };
  });
}

export function computeTodayStats(
  readChapters: Record<string, string>,
  dailyGoal: DailyGoalSettings,
  todayStr: string = getTodayDateString()
): TodayStats {
  const todayRefs: ChapterRef[] = [];
  let minutes = 0;

  for (const [key, dateVal] of Object.entries(readChapters)) {
    if (dateVal === todayStr) {
      const ref = parseChapterKey(key);
      if (ref) {
        todayRefs.push(ref);
        minutes += BOOKS_BY_ID[ref.bookId]?.avgMinutesPerChapter ?? 3;
      }
    }
  }

  todayRefs.sort((a, b) => {
    const orderA = BOOKS_BY_ID[a.bookId]?.order ?? 999;
    const orderB = BOOKS_BY_ID[b.bookId]?.order ?? 999;
    return orderA - orderB || a.chapter - b.chapter;
  });

  const chaptersReadToday = todayRefs.length;
  const minutesReadToday = Math.round(minutes);
  const chapterGoal = Math.max(1, dailyGoal.chaptersPerDay);
  const minutesGoal = Math.max(1, dailyGoal.minutesPerDay);

  return {
    chaptersReadToday,
    minutesReadToday,
    chapterGoal,
    minutesGoal,
    chapterGoalPercent: Math.min(100, Math.round((chaptersReadToday / chapterGoal) * 100)),
    minutesGoalPercent: Math.min(100, Math.round((minutesReadToday / minutesGoal) * 100)),
    goalMet: chaptersReadToday >= chapterGoal,
    todayChapterRefs: todayRefs,
  };
}

function countByDate(readChapters: Record<string, string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [key, dateVal] of Object.entries(readChapters)) {
    if (!isValidDateString(dateVal)) continue;
    if (!parseChapterKey(key)) continue;
    counts.set(dateVal, (counts.get(dateVal) ?? 0) + 1);
  }
  return counts;
}

export function computeStreaks(
  readChapters: Record<string, string>,
  dailyGoal: DailyGoalSettings,
  todayStr: string = getTodayDateString()
): StreakStats {
  const dateCounts = countByDate(readChapters);
  const sortedDates = Array.from(dateCounts.keys()).sort();

  const chapterGoal = Math.max(1, dailyGoal.chaptersPerDay);
  let goalDaysCount = 0;
  for (const count of dateCounts.values()) {
    if (count >= chapterGoal) goalDaysCount += 1;
  }

  let currentStreak = 0;
  let cursor = dateCounts.has(todayStr) ? todayStr : addDays(todayStr, -1);
  while (dateCounts.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const d of sortedDates) {
    if (prevDate && addDays(prevDate, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = d;
  }

  return {
    currentStreak,
    bestStreak,
    goalDaysCount,
    totalActiveDays: sortedDates.length,
  };
}

export function computeRecentActivity(
  readChapters: Record<string, string>,
  dailyGoal: DailyGoalSettings,
  todayStr: string = getTodayDateString(),
  days = 14
): DailyActivityPoint[] {
  const dateCounts = countByDate(readChapters);
  const goalThreshold = Math.max(1, dailyGoal.chaptersPerDay);
  const points: DailyActivityPoint[] = [];

  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const date = addDays(todayStr, offset);
    const chaptersRead = dateCounts.get(date) ?? 0;
    const parsed = parseLocalDate(date);
    const shortLabel = parsed.toLocaleDateString('en-US', { weekday: 'narrow' });
    points.push({
      date,
      shortLabel,
      chaptersRead,
      goalMet: chaptersRead >= goalThreshold,
    });
  }

  return points;
}

export function getChunkProgress(
  chunk: ReadingChunk,
  readChapters: Record<string, string>
): ChunkProgressInfo {
  const totalCount = chunk.chapters.length;
  if (totalCount === 0) {
    return { completedCount: 0, totalCount: 0, percent: 0, isComplete: false };
  }
  let completedCount = 0;
  for (const ref of chunk.chapters) {
    if (readChapters[makeChapterKey(ref.bookId, ref.chapter)]) {
      completedCount += 1;
    }
  }
  return {
    completedCount,
    totalCount,
    percent: Math.round((completedCount / totalCount) * 100),
    isComplete: completedCount === totalCount,
  };
}

export function getPlanProgress(
  plan: ReadingPlan,
  readChapters: Record<string, string>,
  todayStr: string = getTodayDateString()
): PlanProgressInfo {
  let completedChunks = 0;
  let completedChapters = 0;
  let totalChapters = 0;
  let nextChunk: ReadingChunk | null = null;
  const todayChunks: ReadingChunk[] = [];
  const overdueChunks: ReadingChunk[] = [];
  const upcomingChunks: ReadingChunk[] = [];

  for (const chunk of plan.chunks) {
    const prog = getChunkProgress(chunk, readChapters);
    completedChapters += prog.completedCount;
    totalChapters += prog.totalCount;

    if (prog.isComplete) {
      completedChunks += 1;
    } else {
      if (!nextChunk) nextChunk = chunk;
      if (chunk.scheduledDate < todayStr) {
        overdueChunks.push(chunk);
      } else if (chunk.scheduledDate === todayStr) {
        todayChunks.push(chunk);
      } else {
        upcomingChunks.push(chunk);
      }
    }
  }

  return {
    completedChunks,
    totalChunks: plan.chunks.length,
    completedChapters,
    totalChapters,
    percent: totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0,
    nextChunk,
    todayChunks,
    overdueChunks,
    upcomingChunks,
  };
}
