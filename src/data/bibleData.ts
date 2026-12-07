import type { BibleBook, BibleCategory, ChapterKey, ChapterRef } from '../types/tracker';

export const BIBLE_CATEGORIES: readonly BibleCategory[] = [
  'Law',
  'History',
  'Poetry & Wisdom',
  'Major Prophets',
  'Minor Prophets',
  'Gospels',
  'Church History',
  'Pauline Epistles',
  'General Epistles',
  'Prophecy',
] as const;

export const BIBLE_BOOKS: readonly BibleBook[] = [
  // Law (5 books, 187 chapters)
  { id: 'gen', order: 1, name: 'Genesis', abbr: 'Gen', testament: 'OT', category: 'Law', chapters: 50, avgMinutesPerChapter: 3.8 },
  { id: 'exo', order: 2, name: 'Exodus', abbr: 'Exod', testament: 'OT', category: 'Law', chapters: 40, avgMinutesPerChapter: 4.1 },
  { id: 'lev', order: 3, name: 'Leviticus', abbr: 'Lev', testament: 'OT', category: 'Law', chapters: 27, avgMinutesPerChapter: 4.3 },
  { id: 'num', order: 4, name: 'Numbers', abbr: 'Num', testament: 'OT', category: 'Law', chapters: 36, avgMinutesPerChapter: 4.6 },
  { id: 'deu', order: 5, name: 'Deuteronomy', abbr: 'Deut', testament: 'OT', category: 'Law', chapters: 34, avgMinutesPerChapter: 4.3 },

  // History (12 books, 249 chapters)
  { id: 'jos', order: 6, name: 'Joshua', abbr: 'Josh', testament: 'OT', category: 'History', chapters: 24, avgMinutesPerChapter: 3.9 },
  { id: 'jdg', order: 7, name: 'Judges', abbr: 'Judg', testament: 'OT', category: 'History', chapters: 21, avgMinutesPerChapter: 4.3 },
  { id: 'rut', order: 8, name: 'Ruth', abbr: 'Ruth', testament: 'OT', category: 'History', chapters: 4, avgMinutesPerChapter: 3.2 },
  { id: '1sa', order: 9, name: '1 Samuel', abbr: '1 Sam', testament: 'OT', category: 'History', chapters: 31, avgMinutesPerChapter: 4.1 },
  { id: '2sa', order: 10, name: '2 Samuel', abbr: '2 Sam', testament: 'OT', category: 'History', chapters: 24, avgMinutesPerChapter: 3.9 },
  { id: '1ki', order: 11, name: '1 Kings', abbr: '1 Kgs', testament: 'OT', category: 'History', chapters: 22, avgMinutesPerChapter: 4.7 },
  { id: '2ki', order: 12, name: '2 Kings', abbr: '2 Kgs', testament: 'OT', category: 'History', chapters: 25, avgMinutesPerChapter: 4.6 },
  { id: '1ch', order: 13, name: '1 Chronicles', abbr: '1 Chr', testament: 'OT', category: 'History', chapters: 29, avgMinutesPerChapter: 4.2 },
  { id: '2ch', order: 14, name: '2 Chronicles', abbr: '2 Chr', testament: 'OT', category: 'History', chapters: 36, avgMinutesPerChapter: 4.2 },
  { id: 'ezr', order: 15, name: 'Ezra', abbr: 'Ezra', testament: 'OT', category: 'History', chapters: 10, avgMinutesPerChapter: 3.8 },
  { id: 'neh', order: 16, name: 'Nehemiah', abbr: 'Neh', testament: 'OT', category: 'History', chapters: 13, avgMinutesPerChapter: 4.2 },
  { id: 'est', order: 17, name: 'Esther', abbr: 'Esth', testament: 'OT', category: 'History', chapters: 10, avgMinutesPerChapter: 3.3 },

  // Poetry & Wisdom (5 books, 243 chapters)
  { id: 'job', order: 18, name: 'Job', abbr: 'Job', testament: 'OT', category: 'Poetry & Wisdom', chapters: 42, avgMinutesPerChapter: 3.0 },
  { id: 'psa', order: 19, name: 'Psalms', abbr: 'Ps', testament: 'OT', category: 'Poetry & Wisdom', chapters: 150, avgMinutesPerChapter: 1.5 },
  { id: 'pro', order: 20, name: 'Proverbs', abbr: 'Prov', testament: 'OT', category: 'Poetry & Wisdom', chapters: 31, avgMinutesPerChapter: 2.4 },
  { id: 'ecc', order: 21, name: 'Ecclesiastes', abbr: 'Eccl', testament: 'OT', category: 'Poetry & Wisdom', chapters: 12, avgMinutesPerChapter: 2.8 },
  { id: 'sng', order: 22, name: 'Song of Solomon', abbr: 'Song', testament: 'OT', category: 'Poetry & Wisdom', chapters: 8, avgMinutesPerChapter: 2.3 },

  // Major Prophets (5 books, 183 chapters)
  { id: 'isa', order: 23, name: 'Isaiah', abbr: 'Isa', testament: 'OT', category: 'Major Prophets', chapters: 66, avgMinutesPerChapter: 3.4 },
  { id: 'jer', order: 24, name: 'Jeremiah', abbr: 'Jer', testament: 'OT', category: 'Major Prophets', chapters: 52, avgMinutesPerChapter: 4.6 },
  { id: 'lam', order: 25, name: 'Lamentations', abbr: 'Lam', testament: 'OT', category: 'Major Prophets', chapters: 5, avgMinutesPerChapter: 3.5 },
  { id: 'ezk', order: 26, name: 'Ezekiel', abbr: 'Ezek', testament: 'OT', category: 'Major Prophets', chapters: 48, avgMinutesPerChapter: 4.7 },
  { id: 'dan', order: 27, name: 'Daniel', abbr: 'Dan', testament: 'OT', category: 'Major Prophets', chapters: 12, avgMinutesPerChapter: 4.2 },

  // Minor Prophets (12 books, 67 chapters)
  { id: 'hos', order: 28, name: 'Hosea', abbr: 'Hos', testament: 'OT', category: 'Minor Prophets', chapters: 14, avgMinutesPerChapter: 2.6 },
  { id: 'jol', order: 29, name: 'Joel', abbr: 'Joel', testament: 'OT', category: 'Minor Prophets', chapters: 3, avgMinutesPerChapter: 3.2 },
  { id: 'amo', order: 30, name: 'Amos', abbr: 'Amos', testament: 'OT', category: 'Minor Prophets', chapters: 9, avgMinutesPerChapter: 2.8 },
  { id: 'oba', order: 31, name: 'Obadiah', abbr: 'Obad', testament: 'OT', category: 'Minor Prophets', chapters: 1, avgMinutesPerChapter: 2.5 },
  { id: 'jon', order: 32, name: 'Jonah', abbr: 'Jonah', testament: 'OT', category: 'Minor Prophets', chapters: 4, avgMinutesPerChapter: 2.2 },
  { id: 'mic', order: 33, name: 'Micah', abbr: 'Mic', testament: 'OT', category: 'Minor Prophets', chapters: 7, avgMinutesPerChapter: 2.7 },
  { id: 'nah', order: 34, name: 'Nahum', abbr: 'Nah', testament: 'OT', category: 'Minor Prophets', chapters: 3, avgMinutesPerChapter: 2.4 },
  { id: 'hab', order: 35, name: 'Habakkuk', abbr: 'Hab', testament: 'OT', category: 'Minor Prophets', chapters: 3, avgMinutesPerChapter: 2.6 },
  { id: 'zep', order: 36, name: 'Zephaniah', abbr: 'Zeph', testament: 'OT', category: 'Minor Prophets', chapters: 3, avgMinutesPerChapter: 2.8 },
  { id: 'hag', order: 37, name: 'Haggai', abbr: 'Hag', testament: 'OT', category: 'Minor Prophets', chapters: 2, avgMinutesPerChapter: 3.0 },
  { id: 'zec', order: 38, name: 'Zechariah', abbr: 'Zech', testament: 'OT', category: 'Minor Prophets', chapters: 14, avgMinutesPerChapter: 2.9 },
  { id: 'mal', order: 39, name: 'Malachi', abbr: 'Mal', testament: 'OT', category: 'Minor Prophets', chapters: 4, avgMinutesPerChapter: 2.6 },

  // Gospels (4 books, 89 chapters)
  { id: 'mat', order: 40, name: 'Matthew', abbr: 'Matt', testament: 'NT', category: 'Gospels', chapters: 28, avgMinutesPerChapter: 4.1 },
  { id: 'mrk', order: 41, name: 'Mark', abbr: 'Mark', testament: 'NT', category: 'Gospels', chapters: 16, avgMinutesPerChapter: 4.0 },
  { id: 'luk', order: 42, name: 'Luke', abbr: 'Luke', testament: 'NT', category: 'Gospels', chapters: 24, avgMinutesPerChapter: 4.5 },
  { id: 'jhn', order: 43, name: 'John', abbr: 'John', testament: 'NT', category: 'Gospels', chapters: 21, avgMinutesPerChapter: 4.1 },

  // Church History (1 book, 28 chapters)
  { id: 'act', order: 44, name: 'Acts', abbr: 'Acts', testament: 'NT', category: 'Church History', chapters: 28, avgMinutesPerChapter: 4.2 },

  // Pauline Epistles (13 books, 87 chapters)
  { id: 'rom', order: 45, name: 'Romans', abbr: 'Rom', testament: 'NT', category: 'Pauline Epistles', chapters: 16, avgMinutesPerChapter: 3.2 },
  { id: '1co', order: 46, name: '1 Corinthians', abbr: '1 Cor', testament: 'NT', category: 'Pauline Epistles', chapters: 16, avgMinutesPerChapter: 3.1 },
  { id: '2co', order: 47, name: '2 Corinthians', abbr: '2 Cor', testament: 'NT', category: 'Pauline Epistles', chapters: 13, avgMinutesPerChapter: 2.9 },
  { id: 'gal', order: 48, name: 'Galatians', abbr: 'Gal', testament: 'NT', category: 'Pauline Epistles', chapters: 6, avgMinutesPerChapter: 2.8 },
  { id: 'eph', order: 49, name: 'Ephesians', abbr: 'Eph', testament: 'NT', category: 'Pauline Epistles', chapters: 6, avgMinutesPerChapter: 2.9 },
  { id: 'php', order: 50, name: 'Philippians', abbr: 'Phil', testament: 'NT', category: 'Pauline Epistles', chapters: 4, avgMinutesPerChapter: 2.8 },
  { id: 'col', order: 51, name: 'Colossians', abbr: 'Col', testament: 'NT', category: 'Pauline Epistles', chapters: 4, avgMinutesPerChapter: 2.7 },
  { id: '1th', order: 52, name: '1 Thessalonians', abbr: '1 Thess', testament: 'NT', category: 'Pauline Epistles', chapters: 5, avgMinutesPerChapter: 2.4 },
  { id: '2th', order: 53, name: '2 Thessalonians', abbr: '2 Thess', testament: 'NT', category: 'Pauline Epistles', chapters: 3, avgMinutesPerChapter: 2.3 },
  { id: '1ti', order: 54, name: '1 Timothy', abbr: '1 Tim', testament: 'NT', category: 'Pauline Epistles', chapters: 6, avgMinutesPerChapter: 2.6 },
  { id: '2ti', order: 55, name: '2 Timothy', abbr: '2 Tim', testament: 'NT', category: 'Pauline Epistles', chapters: 4, avgMinutesPerChapter: 2.5 },
  { id: 'tit', order: 56, name: 'Titus', abbr: 'Titus', testament: 'NT', category: 'Pauline Epistles', chapters: 3, avgMinutesPerChapter: 2.2 },
  { id: 'phm', order: 57, name: 'Philemon', abbr: 'Phlm', testament: 'NT', category: 'Pauline Epistles', chapters: 1, avgMinutesPerChapter: 2.0 },

  // General Epistles (8 books, 34 chapters)
  { id: 'heb', order: 58, name: 'Hebrews', abbr: 'Heb', testament: 'NT', category: 'General Epistles', chapters: 13, avgMinutesPerChapter: 3.4 },
  { id: 'jas', order: 59, name: 'James', abbr: 'Jas', testament: 'NT', category: 'General Epistles', chapters: 5, avgMinutesPerChapter: 2.6 },
  { id: '1pe', order: 60, name: '1 Peter', abbr: '1 Pet', testament: 'NT', category: 'General Epistles', chapters: 5, avgMinutesPerChapter: 2.7 },
  { id: '2pe', order: 61, name: '2 Peter', abbr: '2 Pet', testament: 'NT', category: 'General Epistles', chapters: 3, avgMinutesPerChapter: 2.8 },
  { id: '1jn', order: 62, name: '1 John', abbr: '1 John', testament: 'NT', category: 'General Epistles', chapters: 5, avgMinutesPerChapter: 2.6 },
  { id: '2jn', order: 63, name: '2 John', abbr: '2 John', testament: 'NT', category: 'General Epistles', chapters: 1, avgMinutesPerChapter: 1.8 },
  { id: '3jn', order: 64, name: '3 John', abbr: '3 John', testament: 'NT', category: 'General Epistles', chapters: 1, avgMinutesPerChapter: 1.8 },
  { id: 'jud', order: 65, name: 'Jude', abbr: 'Jude', testament: 'NT', category: 'General Epistles', chapters: 1, avgMinutesPerChapter: 2.2 },

  // Prophecy (1 book, 22 chapters)
  { id: 'rev', order: 66, name: 'Revelation', abbr: 'Rev', testament: 'NT', category: 'Prophecy', chapters: 22, avgMinutesPerChapter: 3.4 },
] as const;

export const BOOKS_BY_ID: Record<string, BibleBook> = Object.fromEntries(
  BIBLE_BOOKS.map((book) => [book.id, book])
);

export const OT_BOOKS: readonly BibleBook[] = BIBLE_BOOKS.filter((b) => b.testament === 'OT');
export const NT_BOOKS: readonly BibleBook[] = BIBLE_BOOKS.filter((b) => b.testament === 'NT');

export const OT_CHAPTERS = 929;
export const NT_CHAPTERS = 260;
export const TOTAL_CHAPTERS = 1189;

export function makeChapterKey(bookId: string, chapter: number): ChapterKey {
  return `${bookId}:${chapter}`;
}

export function parseChapterKey(key: ChapterKey): ChapterRef | null {
  const sep = key.indexOf(':');
  if (sep === -1) return null;
  const bookId = key.slice(0, sep);
  const chapter = Number(key.slice(sep + 1));
  const book = BOOKS_BY_ID[bookId];
  if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
    return null;
  }
  return { bookId, chapter };
}
