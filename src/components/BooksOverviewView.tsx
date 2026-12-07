import React, { useMemo, useState } from 'react';
import { Award, Check, Search, Sparkles } from 'lucide-react';
import { BIBLE_CATEGORIES } from '../data/bibleData';
import { useTracker } from '../context/TrackerContext';
import type { BibleCategory, Testament } from '../types/tracker';
import { formatDisplayDate } from '../utils/dateUtils';
import {
  computeBookStatuses,
  computeCategoryStats,
  computeOverallStats,
} from '../utils/progressStats';
import { ProgressBar } from './ProgressBar';

interface BooksOverviewViewProps {
  onOpenBookModal: (bookId: string) => void;
}

type StatusFilter = 'all' | 'completed' | 'in-progress' | 'unread';

export const BooksOverviewView: React.FC<BooksOverviewViewProps> = ({ onOpenBookModal }) => {
  const { state, todayStr } = useTracker();
  const [searchQuery, setSearchQuery] = useState('');
  const [testamentFilter, setTestamentFilter] = useState<'ALL' | Testament>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<BibleCategory | null>(null);

  const overall = useMemo(() => computeOverallStats(state.readChapters), [state.readChapters]);
  const categories = useMemo(
    () => computeCategoryStats(state.readChapters),
    [state.readChapters]
  );
  const bookStatuses = useMemo(
    () => computeBookStatuses(state.readChapters),
    [state.readChapters]
  );

  const completedList = useMemo(
    () => bookStatuses.filter((b) => b.status === 'completed'),
    [bookStatuses]
  );

  const quickWins = useMemo(
    () =>
      bookStatuses
        .filter((b) => b.status !== 'completed')
        .sort((a, b) => a.totalChapters - b.totalChapters)
        .slice(0, 6),
    [bookStatuses]
  );

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookStatuses.filter((item) => {
      if (testamentFilter !== 'ALL' && item.book.testament !== testamentFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (selectedCategory && item.book.category !== selectedCategory) return false;
      if (
        q &&
        !item.book.name.toLowerCase().includes(q) &&
        !item.book.abbr.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [bookStatuses, searchQuery, testamentFilter, statusFilter, selectedCategory]);

  const showGroupedByCategory =
    !searchQuery.trim() && statusFilter === 'all' && selectedCategory === null;

  return (
    <div className="stack-lg">
      {/* Hero Progress Bars */}
      <section className="card" aria-labelledby="overall-progress-heading">
        <div className="section-header">
          <div>
            <h1 id="overall-progress-heading" className="section-title">
              Bible Progress Bars
            </h1>
            <p className="section-sub">
              {overall.readChapters.toLocaleString()} of {overall.totalChapters.toLocaleString()}{' '}
              chapters read · {overall.completedBooks} completed · {overall.inProgressBooks} in
              progress
            </p>
          </div>
          <span className="status-badge gold tabular">
            <Award size={15} /> {overall.completedBooks} / {overall.totalBooks} Books Completed
          </span>
        </div>

        <ProgressBar
          value={overall.readChapters}
          max={overall.totalChapters}
          size="lg"
          label="Whole Bible Progress"
          detail={`${overall.readChapters} / ${overall.totalChapters} chapters · ${overall.percent}%`}
        />

        <div className="testament-grid">
          <div className="card-subtle">
            <ProgressBar
              value={overall.ot.readChapters}
              max={overall.ot.totalChapters}
              size="md"
              label="Old Testament"
              detail={`${overall.ot.readChapters}/929 ch · ${overall.ot.completedBooks}/39 books (${overall.ot.percent}%)`}
            />
          </div>
          <div className="card-subtle">
            <ProgressBar
              value={overall.nt.readChapters}
              max={overall.nt.totalChapters}
              size="md"
              tone="gold"
              label="New Testament"
              detail={`${overall.nt.readChapters}/260 ch · ${overall.nt.completedBooks}/27 books (${overall.nt.percent}%)`}
            />
          </div>
        </div>

        <div className="categories-grid">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.category;
            return (
              <button
                key={cat.category}
                type="button"
                className={`category-tile ${isSelected ? 'active' : ''}`}
                onClick={() =>
                  setSelectedCategory((prev) => (prev === cat.category ? null : cat.category))
                }
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                    width: '100%',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>{cat.category}</span>
                  <span className="tabular" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                    {cat.completedBooks}/{cat.totalBooks} books
                  </span>
                </div>
                <ProgressBar
                  value={cat.readChapters}
                  max={cat.totalChapters}
                  size="sm"
                  tone={cat.completedBooks === cat.totalBooks ? 'gold' : 'sage'}
                />
                <div
                  className="tabular"
                  style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}
                >
                  {cat.readChapters} / {cat.totalChapters} ch ({cat.percent}%)
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Completed Books Showcase */}
      <section className="card" aria-labelledby="completed-books-heading">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <h2 id="completed-books-heading" className="section-title">
              Completed Books Overview
            </h2>
            <p className="section-sub">
              {completedList.length > 0
                ? `You have finished ${completedList.length} of 66 canonical books.`
                : 'Books turn gold here as soon as you complete every chapter.'}
            </p>
          </div>
        </div>

        {completedList.length > 0 ? (
          <div className="completed-ribbon-wrap">
            {completedList.map((item) => (
              <button
                key={item.book.id}
                type="button"
                className="completed-ribbon"
                onClick={() => onOpenBookModal(item.book.id)}
              >
                <Check size={14} strokeWidth={2.8} />
                <span>{item.book.name}</span>
                {item.completedDate && (
                  <span style={{ opacity: 0.78, fontWeight: 600, fontSize: '0.76rem' }}>
                    · {formatDisplayDate(item.completedDate, todayStr)}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="card-subtle">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Sparkles size={16} color="var(--gold)" />
              <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                Shortest books for an easy first completion:
              </span>
            </div>
            <div className="chip-row">
              {quickWins.map((item) => (
                <button
                  key={item.book.id}
                  type="button"
                  className="chip"
                  onClick={() => onOpenBookModal(item.book.id)}
                >
                  {item.book.name} ({item.totalChapters} ch)
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 66-Book Visual Matrix */}
      <section className="card" aria-labelledby="all-books-heading">
        <div className="section-header">
          <div>
            <h2 id="all-books-heading" className="section-title">
              All 66 Books
            </h2>
            <p className="section-sub">Click any book to check off chapters or mark ranges.</p>
          </div>
          {selectedCategory && (
            <button
              type="button"
              className="chip active"
              onClick={() => setSelectedCategory(null)}
            >
              Section: {selectedCategory} ✕
            </button>
          )}
        </div>

        <div className="books-filter-bar">
          <div className="search-box">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              placeholder="Find a book..."
              className="input search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="chip-row">
            {(['ALL', 'OT', 'NT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${testamentFilter === t ? 'active' : ''}`}
                onClick={() => setTestamentFilter(t)}
              >
                {t === 'ALL' ? 'All Testaments' : t}
              </button>
            ))}
          </div>

          <div className="chip-row">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'completed', label: `Completed (${overall.completedBooks})` },
                { id: 'in-progress', label: `In Progress (${overall.inProgressBooks})` },
                { id: 'unread', label: `Unread (${overall.unreadBooks})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip ${statusFilter === f.id ? 'gold-active' : ''}`}
                onClick={() => setStatusFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredBooks.length === 0 ? (
          <div className="card-subtle" style={{ textAlign: 'center', padding: 28 }}>
            <p style={{ color: 'var(--ink-muted)' }}>No books match the current filters.</p>
          </div>
        ) : showGroupedByCategory ? (
          BIBLE_CATEGORIES.map((category) => {
            const groupBooks = filteredBooks.filter((b) => b.book.category === category);
            if (groupBooks.length === 0) return null;
            const groupDone = groupBooks.filter((b) => b.status === 'completed').length;
            return (
              <div key={category} className="book-category-block">
                <div className="book-category-heading">
                  <span>{category}</span>
                  <span
                    className="tabular"
                    style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontFamily: 'var(--font-sans)' }}
                  >
                    {groupDone}/{groupBooks.length} completed
                  </span>
                </div>
                <div className="books-grid">
                  {groupBooks.map((item) => (
                    <button
                      key={item.book.id}
                      type="button"
                      className={`book-card ${item.status}`}
                      onClick={() => onOpenBookModal(item.book.id)}
                    >
                      <div className="book-card-top">
                        <div>
                          <div className="book-abbr">
                            {item.book.abbr} · {item.book.testament}
                          </div>
                          <div className="book-name">{item.book.name}</div>
                        </div>
                        {item.status === 'completed' ? (
                          <span className="book-status-icon completed" title="Completed">
                            <Check size={13} strokeWidth={3} />
                          </span>
                        ) : item.status === 'in-progress' ? (
                          <span className="book-status-icon in-progress tabular">
                            {item.percent}%
                          </span>
                        ) : null}
                      </div>

                      <ProgressBar
                        value={item.readCount}
                        max={item.totalChapters}
                        size="sm"
                        tone={item.status === 'completed' ? 'gold' : 'sage'}
                      />

                      <div
                        className="tabular"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.75rem',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        <span>
                          {item.readCount} / {item.totalChapters} ch
                        </span>
                        <span>{item.percent}%</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })
        ) : (
          <div className="books-grid">
            {filteredBooks.map((item) => (
              <button
                key={item.book.id}
                type="button"
                className={`book-card ${item.status}`}
                onClick={() => onOpenBookModal(item.book.id)}
              >
                <div className="book-card-top">
                  <div>
                    <div className="book-abbr">
                      {item.book.abbr} · {item.book.category}
                    </div>
                    <div className="book-name">{item.book.name}</div>
                  </div>
                  {item.status === 'completed' ? (
                    <span className="book-status-icon completed" title="Completed">
                      <Check size={13} strokeWidth={3} />
                    </span>
                  ) : item.status === 'in-progress' ? (
                    <span className="book-status-icon in-progress tabular">{item.percent}%</span>
                  ) : null}
                </div>

                <ProgressBar
                  value={item.readCount}
                  max={item.totalChapters}
                  size="sm"
                  tone={item.status === 'completed' ? 'gold' : 'sage'}
                />

                <div
                  className="tabular"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.75rem',
                    color: 'var(--ink-muted)',
                  }}
                >
                  <span>
                    {item.readCount} / {item.totalChapters} ch
                  </span>
                  <span>{item.percent}%</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
