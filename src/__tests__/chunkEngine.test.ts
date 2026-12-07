import { describe, expect, it } from 'vitest';
import { BIBLE_BOOKS, NT_BOOKS, makeChapterKey } from '../data/bibleData';
import type { ChunkConfig } from '../types/tracker';
import {
  createReadingPlan,
  formatPassageLabel,
  generateChunks,
  mergeChunkWithNext,
  shiftRemainingChunks,
  splitChunkInHalf,
} from '../utils/chunkEngine';

function baseConfig(overrides: Partial<ChunkConfig> = {}): ChunkConfig {
  return {
    name: 'Test Plan',
    selectedBookIds: ['rut', '1sa'],
    chapterRanges: {},
    unreadOnly: false,
    order: 'canonical',
    mode: 'by-chapters',
    chaptersPerChunk: 3,
    targetDays: 10,
    targetMinutes: 10,
    keepBookBoundaries: false,
    startDate: '2026-12-05',
    readingDaysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    ...overrides,
  };
}

describe('Chunk Engine', () => {
  it('formats passage labels accurately across edge cases', () => {
    expect(formatPassageLabel([{ bookId: 'oba', chapter: 1 }])).toBe('Obadiah');

    expect(
      formatPassageLabel([
        { bookId: 'gen', chapter: 1 },
        { bookId: 'gen', chapter: 2 },
        { bookId: 'gen', chapter: 3 },
      ])
    ).toBe('Genesis 1–3');

    expect(
      formatPassageLabel([
        { bookId: 'gen', chapter: 1 },
        { bookId: 'gen', chapter: 3 },
        { bookId: 'gen', chapter: 4 },
      ])
    ).toBe('Genesis 1, 3–4');

    expect(
      formatPassageLabel([
        { bookId: 'rut', chapter: 3 },
        { bookId: 'rut', chapter: 4 },
        { bookId: '1sa', chapter: 1 },
      ])
    ).toBe('Ruth 3–4; 1 Samuel 1');
  });

  it('respects keepBookBoundaries in by-chapters mode', () => {
    const freeFlow = generateChunks(
      baseConfig({ selectedBookIds: ['rut', 'jon'], chaptersPerChunk: 3, keepBookBoundaries: false }),
      {}
    );
    expect(freeFlow.map((c) => c.label)).toEqual([
      'Ruth 1–3',
      'Ruth 4; Jonah 1–2',
      'Jonah 3–4',
    ]);

    const separated = generateChunks(
      baseConfig({ selectedBookIds: ['rut', 'jon'], chaptersPerChunk: 3, keepBookBoundaries: true }),
      {}
    );
    expect(separated.map((c) => c.label)).toEqual([
      'Ruth 1–3',
      'Ruth 4',
      'Jonah 1–3',
      'Jonah 4',
    ]);
  });

  it('conserves every chapter across by-days mode with and without book boundaries', () => {
    const ntIds = NT_BOOKS.map((b) => b.id);

    const flowChunks = generateChunks(
      baseConfig({
        selectedBookIds: ntIds,
        mode: 'by-days',
        targetDays: 90,
        keepBookBoundaries: false,
      }),
      {}
    );
    expect(flowChunks).toHaveLength(90);
    expect(flowChunks.reduce((s, c) => s + c.chapters.length, 0)).toBe(260);

    const boundaryChunksManyDays = generateChunks(
      baseConfig({
        selectedBookIds: ntIds,
        mode: 'by-days',
        targetDays: 90,
        keepBookBoundaries: true,
      }),
      {}
    );
    expect(boundaryChunksManyDays).toHaveLength(90);
    expect(boundaryChunksManyDays.reduce((s, c) => s + c.chapters.length, 0)).toBe(260);
    for (const chunk of boundaryChunksManyDays) {
      const uniqueBooks = new Set(chunk.chapters.map((r) => r.bookId));
      expect(uniqueBooks.size).toBe(1);
    }

    // Fewer days than books (4 Gospels across 2 days)
    const fewDaysChunks = generateChunks(
      baseConfig({
        selectedBookIds: ['mat', 'mrk', 'luk', 'jhn'],
        mode: 'by-days',
        targetDays: 2,
        keepBookBoundaries: true,
      }),
      {}
    );
    expect(fewDaysChunks).toHaveLength(2);
    expect(fewDaysChunks.reduce((s, c) => s + c.chapters.length, 0)).toBe(89);
  });

  it('chunks by target reading minutes without dropping chapters', () => {
    const chunks = generateChunks(
      baseConfig({
        selectedBookIds: ['mat', 'mrk'],
        mode: 'by-minutes',
        targetMinutes: 12,
        keepBookBoundaries: true,
      }),
      {}
    );
    const total = chunks.reduce((sum, c) => sum + c.chapters.length, 0);
    expect(total).toBe(44);
    expect(chunks.length).toBeGreaterThan(5);
  });

  it('pairs Old and New Testament in ot-nt-paired order for a 365-day Bible plan', () => {
    const chunks = generateChunks(
      baseConfig({
        selectedBookIds: BIBLE_BOOKS.map((b) => b.id),
        order: 'ot-nt-paired',
        mode: 'by-days',
        targetDays: 365,
      }),
      {}
    );

    expect(chunks).toHaveLength(365);
    expect(chunks.reduce((sum, c) => sum + c.chapters.length, 0)).toBe(1189);
    expect(chunks[0].label).toContain('Genesis');
    expect(chunks[0].label).toContain('Matthew');
  });

  it('filters out already-read chapters when unreadOnly is enabled', () => {
    const readChapters = {
      [makeChapterKey('rut', 1)]: '2026-12-01',
      [makeChapterKey('rut', 2)]: 'prior',
    };
    const chunks = generateChunks(
      baseConfig({
        selectedBookIds: ['rut'],
        unreadOnly: true,
        mode: 'by-chapters',
        chaptersPerChunk: 2,
      }),
      readChapters
    );

    expect(chunks).toHaveLength(1);
    expect(chunks[0].label).toBe('Ruth 3–4');
  });

  it('supports splitting, merging, and shifting remaining chunks to today', () => {
    const plan = createReadingPlan(
      baseConfig({
        selectedBookIds: ['rut'],
        mode: 'by-chapters',
        chaptersPerChunk: 2,
        startDate: '2026-12-01',
      }),
      {}
    );
    expect(plan.chunks.map((c) => c.label)).toEqual(['Ruth 1–2', 'Ruth 3–4']);

    const splitPlan = splitChunkInHalf(plan, 0);
    expect(splitPlan.chunks.map((c) => c.label)).toEqual(['Ruth 1', 'Ruth 2', 'Ruth 3–4']);

    const mergedPlan = mergeChunkWithNext(splitPlan, 0);
    expect(mergedPlan.chunks.map((c) => c.label)).toEqual(['Ruth 1–2', 'Ruth 3–4']);

    // Mark first chunk complete, then shift remaining to 2026-12-05
    const readChapters = {
      [makeChapterKey('rut', 1)]: '2026-12-01',
      [makeChapterKey('rut', 2)]: '2026-12-01',
    };
    const shifted = shiftRemainingChunks(mergedPlan, readChapters, '2026-12-05');
    expect(shifted.chunks[0].scheduledDate).toBe('2026-12-01');
    expect(shifted.chunks[1].scheduledDate).toBe('2026-12-05');
  });
});
