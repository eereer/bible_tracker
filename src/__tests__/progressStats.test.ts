import { describe, expect, it } from 'vitest';
import { makeChapterKey } from '../data/bibleData';
import {
  computeBookStatuses,
  computeCategoryStats,
  computeOverallStats,
  computeStreaks,
  computeTodayStats,
} from '../utils/progressStats';

describe('Progress Stats & Daily Goals', () => {
  it('detects completed books and excludes "prior" entries from today goal and streaks', () => {
    const today = '2026-12-05';
    const readChapters: Record<string, string> = {
      // Ruth (4 chapters) completed previously ('prior')
      [makeChapterKey('rut', 1)]: 'prior',
      [makeChapterKey('rut', 2)]: 'prior',
      [makeChapterKey('rut', 3)]: 'prior',
      [makeChapterKey('rut', 4)]: 'prior',
      // Obadiah (1 chapter) completed today
      [makeChapterKey('oba', 1)]: today,
      // Genesis 1-2 read today, Genesis 3 read yesterday
      [makeChapterKey('gen', 1)]: today,
      [makeChapterKey('gen', 2)]: today,
      [makeChapterKey('gen', 3)]: '2026-12-04',
    };

    const overall = computeOverallStats(readChapters);
    expect(overall.readChapters).toBe(8);
    expect(overall.completedBooks).toBe(2); // Ruth + Obadiah
    expect(overall.inProgressBooks).toBe(1); // Genesis
    expect(overall.unreadBooks).toBe(63);

    const bookStatuses = computeBookStatuses(readChapters);
    const ruth = bookStatuses.find((b) => b.book.id === 'rut');
    const obadiah = bookStatuses.find((b) => b.book.id === 'oba');
    const genesis = bookStatuses.find((b) => b.book.id === 'gen');

    expect(ruth?.status).toBe('completed');
    expect(ruth?.completedDate).toBe('prior');
    expect(obadiah?.status).toBe('completed');
    expect(obadiah?.completedDate).toBe(today);
    expect(genesis?.status).toBe('in-progress');
    expect(genesis?.readCount).toBe(3);

    const todayStats = computeTodayStats(
      readChapters,
      { chaptersPerDay: 3, minutesPerDay: 10 },
      today
    );
    expect(todayStats.chaptersReadToday).toBe(3); // Oba 1 + Gen 1-2 (not 'prior' Ruth)
    expect(todayStats.chapterGoalPercent).toBe(100);
    expect(todayStats.goalMet).toBe(true);

    const streaks = computeStreaks(
      readChapters,
      { chaptersPerDay: 3, minutesPerDay: 10 },
      today
    );
    expect(streaks.currentStreak).toBe(2); // 2026-12-04 and 2026-12-05
    expect(streaks.bestStreak).toBe(2);
    expect(streaks.goalDaysCount).toBe(1); // Only today met 3 chapters
  });

  it('computes category progress accurately across all 10 canonical sections', () => {
    const readChapters: Record<string, string> = {
      [makeChapterKey('oba', 1)]: '2026-12-05',
      [makeChapterKey('jon', 1)]: '2026-12-05',
    };
    const categories = computeCategoryStats(readChapters);
    expect(categories).toHaveLength(10);
    const minorProphets = categories.find((c) => c.category === 'Minor Prophets');
    expect(minorProphets?.readChapters).toBe(2);
    expect(minorProphets?.totalChapters).toBe(67);
    expect(minorProphets?.completedBooks).toBe(1); // Obadiah
    expect(minorProphets?.totalBooks).toBe(12);
  });

  it('computes bestStreak and currentStreak properly with historical gaps', () => {
    const today = '2026-12-05';
    const readChapters: Record<string, string> = {
      // 3-day run in November
      [makeChapterKey('gen', 1)]: '2026-11-10',
      [makeChapterKey('gen', 2)]: '2026-11-11',
      [makeChapterKey('gen', 3)]: '2026-11-12',
      // 1-day yesterday (none today yet -> current streak should still count yesterday!)
      [makeChapterKey('gen', 4)]: '2026-12-04',
    };

    const streaks = computeStreaks(
      readChapters,
      { chaptersPerDay: 1, minutesPerDay: 5 },
      today
    );
    expect(streaks.currentStreak).toBe(1);
    expect(streaks.bestStreak).toBe(3);
  });
});
