import { describe, expect, it } from 'vitest';
import {
  BIBLE_BOOKS,
  NT_BOOKS,
  NT_CHAPTERS,
  OT_BOOKS,
  OT_CHAPTERS,
  TOTAL_CHAPTERS,
  makeChapterKey,
  parseChapterKey,
} from '../data/bibleData';

describe('Canonical Bible Data', () => {
  it('contains exactly 66 books (39 OT and 27 NT)', () => {
    expect(BIBLE_BOOKS).toHaveLength(66);
    expect(OT_BOOKS).toHaveLength(39);
    expect(NT_BOOKS).toHaveLength(27);
  });

  it('sums to exact canonical chapter totals: 929 OT + 260 NT = 1,189', () => {
    const otSum = OT_BOOKS.reduce((sum, b) => sum + b.chapters, 0);
    const ntSum = NT_BOOKS.reduce((sum, b) => sum + b.chapters, 0);
    const totalSum = BIBLE_BOOKS.reduce((sum, b) => sum + b.chapters, 0);

    expect(otSum).toBe(OT_CHAPTERS);
    expect(otSum).toBe(929);
    expect(ntSum).toBe(NT_CHAPTERS);
    expect(ntSum).toBe(260);
    expect(totalSum).toBe(TOTAL_CHAPTERS);
    expect(totalSum).toBe(1189);
  });

  it('has unique IDs, unique abbreviations, canonical order, and positive estimates', () => {
    const ids = new Set(BIBLE_BOOKS.map((b) => b.id));
    const abbrs = new Set(BIBLE_BOOKS.map((b) => b.abbr));

    expect(ids.size).toBe(66);
    expect(abbrs.size).toBe(66);

    BIBLE_BOOKS.forEach((book, idx) => {
      expect(book.order).toBe(idx + 1);
      expect(book.chapters).toBeGreaterThanOrEqual(1);
      expect(book.avgMinutesPerChapter).toBeGreaterThan(0);
    });
  });

  it('parses and formats valid chapter keys while rejecting invalid ones', () => {
    const key = makeChapterKey('psa', 119);
    expect(key).toBe('psa:119');
    expect(parseChapterKey(key)).toEqual({ bookId: 'psa', chapter: 119 });
    expect(parseChapterKey('gen:51')).toBeNull();
    expect(parseChapterKey('unknown:1')).toBeNull();
    expect(parseChapterKey('invalid')).toBeNull();
  });
});
