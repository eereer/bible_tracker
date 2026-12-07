import React, { useEffect, useState } from 'react';
import { CalendarRange, CheckCheck, ExternalLink, History, RotateCcw, X } from 'lucide-react';
import { BOOKS_BY_ID, makeChapterKey } from '../data/bibleData';
import { useTracker } from '../context/TrackerContext';
import type { ChapterRef } from '../types/tracker';
import { buildBibleGatewayUrl } from '../utils/chunkEngine';
import { ProgressBar } from './ProgressBar';

interface BookChapterModalProps {
  bookId: string | null;
  onClose: () => void;
  onChunkBook: (bookId: string) => void;
}

export const BookChapterModal: React.FC<BookChapterModalProps> = ({
  bookId,
  onClose,
  onChunkBook,
}) => {
  const { state, todayStr, toggleChapter, markChapters } = useTracker();
  const [rangeMode, setRangeMode] = useState(false);
  const [rangeAnchor, setRangeAnchor] = useState<number | null>(null);

  useEffect(() => {
    setRangeMode(false);
    setRangeAnchor(null);
  }, [bookId]);

  useEffect(() => {
    if (!bookId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [bookId, onClose]);

  if (!bookId) return null;
  const book = BOOKS_BY_ID[bookId];
  if (!book) return null;

  const chaptersList = Array.from({ length: book.chapters }, (_, i) => i + 1);
  const allRefs: ChapterRef[] = chaptersList.map((chapter) => ({ bookId: book.id, chapter }));
  const readCount = chaptersList.filter((ch) =>
    Boolean(state.readChapters[makeChapterKey(book.id, ch)])
  ).length;
  const isCompleted = readCount === book.chapters;
  const readOnlineUrl = buildBibleGatewayUrl(allRefs, state.translation);

  const handleTileClick = (ch: number) => {
    if (!rangeMode) {
      toggleChapter(book.id, ch);
      return;
    }

    if (rangeAnchor === null) {
      setRangeAnchor(ch);
      return;
    }

    const start = Math.min(rangeAnchor, ch);
    const end = Math.max(rangeAnchor, ch);
    const spanRefs: ChapterRef[] = [];
    for (let c = start; c <= end; c += 1) {
      spanRefs.push({ bookId: book.id, chapter: c });
    }
    const allInSpanRead = spanRefs.every((r) =>
      Boolean(state.readChapters[makeChapterKey(r.bookId, r.chapter)])
    );
    markChapters(spanRefs, allInSpanRead ? 'unread' : 'today');
    setRangeAnchor(null);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 id="book-modal-title" className="section-title">
                {book.name}
              </h2>
              <span className={`status-badge ${isCompleted ? 'gold' : 'muted'}`}>
                {book.testament} · {book.category}
              </span>
            </div>
            <p className="section-sub">
              {readCount} of {book.chapters} chapters completed · ~{book.avgMinutesPerChapter} min/ch
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close book details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <ProgressBar
            value={readCount}
            max={book.chapters}
            size="lg"
            tone={isCompleted ? 'gold' : 'sage'}
            label={isCompleted ? 'Book Completed' : 'Book Progress'}
            detail={`${Math.round((readCount / book.chapters) * 100)}%`}
          />

          <div className="chip-row" style={{ justifyContent: 'space-between' }}>
            <div className="chip-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => markChapters(allRefs, 'today')}
              >
                <CheckCheck size={15} />
                Mark All Today
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => markChapters(allRefs, 'prior')}
                title="Mark all chapters as previously read without counting toward today's daily goal"
              >
                <History size={15} />
                Mark Previously Read
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => markChapters(allRefs, 'unread')}
                disabled={readCount === 0}
              >
                <RotateCcw size={14} />
                Clear
              </button>
            </div>

            <div className="chip-row">
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() => {
                  onChunkBook(book.id);
                  onClose();
                }}
              >
                <CalendarRange size={15} />
                Chunk This Book
              </button>

              <a
                href={readOnlineUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm"
              >
                <span>Read ({state.translation})</span>
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          <div className="toggle-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>Range Select Mode</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                {rangeMode
                  ? rangeAnchor !== null
                    ? `Selected start: Ch ${rangeAnchor}. Click an end chapter to toggle the span.`
                    : 'Click a starting chapter, then an ending chapter.'
                  : 'Click individual chapters to toggle, or turn on to toggle a span at once.'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={rangeMode}
              className={`switch-btn ${rangeMode ? 'on' : ''}`}
              onClick={() => {
                setRangeMode((v) => !v);
                setRangeAnchor(null);
              }}
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div className="chapter-grid">
            {chaptersList.map((ch) => {
              const dateVal = state.readChapters[makeChapterKey(book.id, ch)];
              const isRead = Boolean(dateVal);
              const isToday = dateVal === todayStr;
              const isPrior = isRead && !isToday;
              const isAnchor = rangeAnchor === ch;

              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => handleTileClick(ch)}
                  className={`chapter-tile ${isToday ? 'read-today' : ''} ${
                    isPrior ? 'read-prior' : ''
                  } ${isAnchor ? 'range-anchor' : ''}`}
                  title={
                    isToday
                      ? `Chapter ${ch} — read today`
                      : isPrior
                        ? `Chapter ${ch} — read (${dateVal === 'prior' ? 'previously' : dateVal})`
                        : `Chapter ${ch} — unread`
                  }
                  aria-pressed={isRead}
                >
                  {ch}
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'flex',
              gap: 14,
              flexWrap: 'wrap',
              fontSize: '0.76rem',
              color: 'var(--ink-muted)',
            }}
          >
            <span>Solid green: read today</span>
            <span>Soft green: read previously</span>
            <span>Neutral: unread</span>
          </div>
        </div>
      </div>
    </div>
  );
};
