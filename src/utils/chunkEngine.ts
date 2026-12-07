import { BIBLE_BOOKS, BOOKS_BY_ID, makeChapterKey } from '../data/bibleData';
import type {
  BibleTranslation,
  ChapterRef,
  ChunkConfig,
  ReadingChunk,
  ReadingPlan,
} from '../types/tracker';
import { addDays, formatDisplayDate, generateScheduleDates, getTodayDateString } from './dateUtils';

export function formatPassageLabel(chapters: ChapterRef[]): string {
  if (chapters.length === 0) return 'Empty';

  const bookRuns: { bookId: string; chapters: number[] }[] = [];
  for (const ref of chapters) {
    const lastRun = bookRuns[bookRuns.length - 1];
    if (lastRun && lastRun.bookId === ref.bookId) {
      lastRun.chapters.push(ref.chapter);
    } else {
      bookRuns.push({ bookId: ref.bookId, chapters: [ref.chapter] });
    }
  }

  return bookRuns
    .map((run) => {
      const book = BOOKS_BY_ID[run.bookId];
      const bookName = book ? book.name : run.bookId;
      if (book && book.chapters === 1 && run.chapters.length === 1 && run.chapters[0] === 1) {
        return bookName;
      }

      const ranges: string[] = [];
      let rangeStart = run.chapters[0];
      let rangeEnd = run.chapters[0];

      for (let i = 1; i < run.chapters.length; i += 1) {
        const current = run.chapters[i];
        if (current === rangeEnd + 1) {
          rangeEnd = current;
        } else {
          ranges.push(rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart}–${rangeEnd}`);
          rangeStart = current;
          rangeEnd = current;
        }
      }
      ranges.push(rangeStart === rangeEnd ? `${rangeStart}` : `${rangeStart}–${rangeEnd}`);

      return `${bookName} ${ranges.join(', ')}`;
    })
    .join('; ');
}

export function estimateChunkMinutes(chapters: ChapterRef[]): number {
  if (chapters.length === 0) return 0;
  const total = chapters.reduce((sum, ref) => {
    const book = BOOKS_BY_ID[ref.bookId];
    return sum + (book ? book.avgMinutesPerChapter : 3);
  }, 0);
  return Math.max(1, Math.round(total));
}

export function resolveScopeChapters(
  config: ChunkConfig,
  readChapters: Record<string, string>
): ChapterRef[] {
  const selectedSet = new Set(config.selectedBookIds);
  const books = BIBLE_BOOKS.filter((book) => selectedSet.has(book.id));

  const orderedBooks =
    config.order === 'shortest-first'
      ? [...books].sort((a, b) => a.chapters - b.chapters || a.order - b.order)
      : books;

  const result: ChapterRef[] = [];
  for (const book of orderedBooks) {
    const customRange = config.chapterRanges[book.id];
    const start = customRange ? Math.max(1, Math.min(book.chapters, customRange.start)) : 1;
    const end = customRange ? Math.max(start, Math.min(book.chapters, customRange.end)) : book.chapters;

    for (let ch = start; ch <= end; ch += 1) {
      if (config.unreadOnly && readChapters[makeChapterKey(book.id, ch)]) {
        continue;
      }
      result.push({ bookId: book.id, chapter: ch });
    }
  }

  return result;
}

function splitEvenly<T>(items: T[], bucketCount: number): T[][] {
  const count = Math.max(1, bucketCount);
  const buckets: T[][] = [];
  const total = items.length;
  for (let i = 0; i < count; i += 1) {
    const start = Math.ceil((i * total) / count);
    const end = Math.ceil(((i + 1) * total) / count);
    buckets.push(items.slice(start, end));
  }
  return buckets;
}

function groupByBookRuns(chapters: ChapterRef[]): ChapterRef[][] {
  const groups: ChapterRef[][] = [];
  for (const ref of chapters) {
    const last = groups[groups.length - 1];
    if (last && last[0].bookId === ref.bookId) {
      last.push(ref);
    } else {
      groups.push([ref]);
    }
  }
  return groups;
}

function partitionBookGroupsIntoBuckets(bookGroups: ChapterRef[][], targetBuckets: number): ChapterRef[][] {
  if (bookGroups.length <= targetBuckets) {
    return bookGroups;
  }

  const weights = bookGroups.map((g) => g.length);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let low = Math.max(...weights);
  let high = totalWeight;

  const canPartition = (maxCap: number): boolean => {
    let used = 1;
    let current = 0;
    for (const w of weights) {
      if (current + w > maxCap) {
        used += 1;
        current = w;
      } else {
        current += w;
      }
    }
    return used <= targetBuckets;
  };

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (canPartition(mid)) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }

  // Greedy partition using optimal cap while ensuring enough groups remain for remaining buckets
  const buckets: ChapterRef[][] = [];
  let idx = 0;
  for (let b = 0; b < targetBuckets; b += 1) {
    const remainingBuckets = targetBuckets - b;
    const bucket: ChapterRef[] = [];
    let currentWeight = 0;
    while (idx < bookGroups.length) {
      const remainingGroups = bookGroups.length - idx;
      if (bucket.length > 0 && currentWeight + weights[idx] > low) break;
      if (bucket.length > 0 && remainingGroups <= remainingBuckets - 1) break;
      bucket.push(...bookGroups[idx]);
      currentWeight += weights[idx];
      idx += 1;
    }
    if (bucket.length > 0) {
      buckets.push(bucket);
    }
  }

  return buckets;
}

function chunkByDaysWithBookBoundaries(chapters: ChapterRef[], targetDays: number): ChapterRef[][] {
  const bookGroups = groupByBookRuns(chapters);
  if (targetDays <= bookGroups.length) {
    return partitionBookGroupsIntoBuckets(bookGroups, targetDays);
  }

  // Allocate >= 1 day per book, then distribute extra days proportionally (largest-remainder), capped at book length
  const allocated = bookGroups.map(() => 1);
  let extraDays = Math.min(chapters.length, targetDays) - bookGroups.length;

  while (extraDays > 0) {
    const eligibleIndices = bookGroups
      .map((g, i) => (allocated[i] < g.length ? i : -1))
      .filter((i) => i !== -1);
    if (eligibleIndices.length === 0) break;

    const remainingCapacity = eligibleIndices.reduce(
      (sum, i) => sum + (bookGroups[i].length - allocated[i]),
      0
    );
    const quotas = eligibleIndices.map((i) => {
      const cap = bookGroups[i].length - allocated[i];
      const exact = (extraDays * cap) / remainingCapacity;
      const whole = Math.min(cap, Math.floor(exact));
      return { index: i, whole, remainder: exact - Math.floor(exact), cap };
    });

    let distributed = 0;
    for (const q of quotas) {
      allocated[q.index] += q.whole;
      distributed += q.whole;
    }

    let leftover = extraDays - distributed;
    quotas.sort((a, b) => b.remainder - a.remainder);
    for (const q of quotas) {
      if (leftover <= 0) break;
      if (allocated[q.index] < bookGroups[q.index].length) {
        allocated[q.index] += 1;
        leftover -= 1;
        distributed += 1;
      }
    }

    extraDays -= distributed;
    if (distributed === 0) break;
  }

  const result: ChapterRef[][] = [];
  for (let i = 0; i < bookGroups.length; i += 1) {
    const parts = splitEvenly(bookGroups[i], allocated[i]);
    for (const part of parts) {
      if (part.length > 0) result.push(part);
    }
  }
  return result;
}

function chunkSingleStream(chapters: ChapterRef[], config: ChunkConfig): ChapterRef[][] {
  if (chapters.length === 0) return [];

  if (config.mode === 'by-chapters') {
    const size = Math.max(1, Math.round(config.chaptersPerChunk));
    const groups = config.keepBookBoundaries ? groupByBookRuns(chapters) : [chapters];
    const result: ChapterRef[][] = [];
    for (const group of groups) {
      for (let i = 0; i < group.length; i += size) {
        result.push(group.slice(i, i + size));
      }
    }
    return result;
  }

  if (config.mode === 'by-days') {
    const days = Math.max(1, Math.min(chapters.length, Math.round(config.targetDays)));
    if (config.keepBookBoundaries) {
      return chunkByDaysWithBookBoundaries(chapters, days);
    }
    return splitEvenly(chapters, days).filter((b) => b.length > 0);
  }

  // by-minutes
  const targetMin = Math.max(1, config.targetMinutes);
  const result: ChapterRef[][] = [];
  let current: ChapterRef[] = [];
  let currentMinutes = 0;

  for (const ref of chapters) {
    const book = BOOKS_BY_ID[ref.bookId];
    const chMin = book ? book.avgMinutesPerChapter : 3;

    if (current.length > 0) {
      const crossesBook =
        config.keepBookBoundaries && current[current.length - 1].bookId !== ref.bookId;
      const under = Math.max(0, targetMin - currentMinutes);
      const over = currentMinutes + chMin - targetMin;
      const wouldExceedBetter = currentMinutes >= targetMin || (over > 0 && over > under);

      if (crossesBook || wouldExceedBetter) {
        result.push(current);
        current = [];
        currentMinutes = 0;
      }
    }

    current.push(ref);
    currentMinutes += chMin;
  }

  if (current.length > 0) {
    result.push(current);
  }

  return result;
}

function chunkOtNtPaired(chapters: ChapterRef[], config: ChunkConfig): ChapterRef[][] {
  const ot = chapters.filter((ref) => BOOKS_BY_ID[ref.bookId]?.testament === 'OT');
  const nt = chapters.filter((ref) => BOOKS_BY_ID[ref.bookId]?.testament === 'NT');

  if (ot.length === 0 || nt.length === 0) {
    return chunkSingleStream(chapters, config);
  }

  const totalChapters = ot.length + nt.length;
  let totalBuckets = 1;

  if (config.mode === 'by-days') {
    totalBuckets = Math.max(1, Math.min(totalChapters, Math.round(config.targetDays)));
  } else if (config.mode === 'by-chapters') {
    totalBuckets = Math.max(1, Math.ceil(totalChapters / Math.max(1, Math.round(config.chaptersPerChunk))));
  } else {
    const totalMinutes = chapters.reduce(
      (sum, ref) => sum + (BOOKS_BY_ID[ref.bookId]?.avgMinutesPerChapter ?? 3),
      0
    );
    totalBuckets = Math.max(
      1,
      Math.min(totalChapters, Math.round(totalMinutes / Math.max(1, config.targetMinutes)))
    );
  }

  const otBuckets = splitEvenly(ot, totalBuckets);
  const ntBuckets = splitEvenly(nt, totalBuckets);
  const merged = otBuckets.map((otPart, idx) => [...otPart, ...ntBuckets[idx]]);

  // Guarantee zero empty chunks if totalBuckets <= totalChapters by shifting from surplus days
  const emptyIndices: number[] = [];
  for (let i = 0; i < merged.length; i += 1) {
    if (merged[i].length === 0) emptyIndices.push(i);
  }

  for (const emptyIdx of emptyIndices) {
    const donorIdx = merged.findIndex((b) => b.length > 1);
    if (donorIdx !== -1) {
      const moved = merged[donorIdx].pop();
      if (moved) merged[emptyIdx].push(moved);
    }
  }

  return merged.filter((b) => b.length > 0);
}

export function buildChunkObjects(
  rawBuckets: ChapterRef[][],
  startDate: string,
  daysOfWeek: number[],
  planIdPrefix = 'chunk'
): ReadingChunk[] {
  const dates = generateScheduleDates(startDate, rawBuckets.length, daysOfWeek);
  return rawBuckets.map((chapters, idx) => ({
    id: `${planIdPrefix}-${idx + 1}`,
    index: idx + 1,
    scheduledDate: dates[idx],
    chapters,
    label: formatPassageLabel(chapters),
    estimatedMinutes: estimateChunkMinutes(chapters),
  }));
}

export function generateChunks(
  config: ChunkConfig,
  readChapters: Record<string, string>,
  planIdPrefix = 'chunk'
): ReadingChunk[] {
  const chapters = resolveScopeChapters(config, readChapters);
  if (chapters.length === 0) return [];

  const buckets =
    config.order === 'ot-nt-paired'
      ? chunkOtNtPaired(chapters, config)
      : chunkSingleStream(chapters, config);

  return buildChunkObjects(buckets, config.startDate, config.readingDaysOfWeek, planIdPrefix);
}

export function createReadingPlan(
  config: ChunkConfig,
  readChapters: Record<string, string>
): ReadingPlan {
  const id = `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const name = config.name.trim() || 'Custom Reading Plan';
  const normalizedConfig: ChunkConfig = { ...config, name };
  const chunks = generateChunks(normalizedConfig, readChapters, id);

  return {
    id,
    name,
    createdAt: new Date().toISOString(),
    config: normalizedConfig,
    chunks,
  };
}

export function mergeChunkWithNext(plan: ReadingPlan, chunkIndex: number): ReadingPlan {
  if (chunkIndex < 0 || chunkIndex >= plan.chunks.length - 1) return plan;

  const current = plan.chunks[chunkIndex];
  const next = plan.chunks[chunkIndex + 1];
  const combinedChapters = [...current.chapters, ...next.chapters];

  const mergedChunk: ReadingChunk = {
    ...current,
    chapters: combinedChapters,
    label: formatPassageLabel(combinedChapters),
    estimatedMinutes: estimateChunkMinutes(combinedChapters),
  };

  const nextChunks = [
    ...plan.chunks.slice(0, chunkIndex),
    mergedChunk,
    ...plan.chunks.slice(chunkIndex + 2),
  ].map((chunk, idx) => ({
    ...chunk,
    index: idx + 1,
  }));

  return { ...plan, chunks: nextChunks };
}

export function splitChunkInHalf(plan: ReadingPlan, chunkIndex: number): ReadingPlan {
  const target = plan.chunks[chunkIndex];
  if (!target || target.chapters.length < 2) return plan;

  const midpoint = Math.ceil(target.chapters.length / 2);
  const firstChapters = target.chapters.slice(0, midpoint);
  const secondChapters = target.chapters.slice(midpoint);

  const nextDate = generateScheduleDates(
    addDays(target.scheduledDate, 1),
    1,
    plan.config.readingDaysOfWeek
  )[0];

  const firstChunk: ReadingChunk = {
    ...target,
    chapters: firstChapters,
    label: formatPassageLabel(firstChapters),
    estimatedMinutes: estimateChunkMinutes(firstChapters),
  };

  const secondChunk: ReadingChunk = {
    id: `${target.id}-split-${Date.now().toString(36)}`,
    index: target.index + 1,
    scheduledDate: nextDate,
    chapters: secondChapters,
    label: formatPassageLabel(secondChapters),
    estimatedMinutes: estimateChunkMinutes(secondChapters),
  };

  const nextChunks = [
    ...plan.chunks.slice(0, chunkIndex),
    firstChunk,
    secondChunk,
    ...plan.chunks.slice(chunkIndex + 1),
  ].map((chunk, idx) => ({
    ...chunk,
    index: idx + 1,
  }));

  return { ...plan, chunks: nextChunks };
}

export function isChunkComplete(
  chunk: ReadingChunk,
  readChapters: Record<string, string>
): boolean {
  if (chunk.chapters.length === 0) return false;
  return chunk.chapters.every((ref) => Boolean(readChapters[makeChapterKey(ref.bookId, ref.chapter)]));
}

export function shiftRemainingChunks(
  plan: ReadingPlan,
  readChapters: Record<string, string>,
  fromDate: string = getTodayDateString()
): ReadingPlan {
  const incompleteIndices: number[] = [];
  plan.chunks.forEach((chunk, idx) => {
    if (!isChunkComplete(chunk, readChapters)) {
      incompleteIndices.push(idx);
    }
  });

  if (incompleteIndices.length === 0) return plan;

  const newDates = generateScheduleDates(
    fromDate,
    incompleteIndices.length,
    plan.config.readingDaysOfWeek
  );

  const dateMap = new Map<number, string>();
  incompleteIndices.forEach((chunkIdx, i) => {
    dateMap.set(chunkIdx, newDates[i]);
  });

  const nextChunks = plan.chunks.map((chunk, idx) => {
    const reassigned = dateMap.get(idx);
    return reassigned ? { ...chunk, scheduledDate: reassigned } : chunk;
  });

  return { ...plan, chunks: nextChunks };
}

export function exportPlanToMarkdown(
  plan: ReadingPlan,
  readChapters: Record<string, string>
): string {
  const today = getTodayDateString();
  const lines = [`# ${plan.name}`, ''];
  for (const chunk of plan.chunks) {
    const done = isChunkComplete(chunk, readChapters);
    const dateLabel = formatDisplayDate(chunk.scheduledDate, today);
    lines.push(
      `- [${done ? 'x' : ' '}] Day ${chunk.index} (${dateLabel}): ${chunk.label} (~${chunk.estimatedMinutes} min)`
    );
  }
  return lines.join('\n');
}

export function buildBibleGatewayUrl(
  chapters: ChapterRef[],
  translation: BibleTranslation
): string {
  const passage = formatPassageLabel(chapters);
  const query = encodeURIComponent(passage);
  const version = encodeURIComponent(translation);
  return `https://www.biblegateway.com/passage/?search=${query}&version=${version}`;
}
