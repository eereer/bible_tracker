import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  GitMerge,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BIBLE_BOOKS,
  BIBLE_CATEGORIES,
  BOOKS_BY_ID,
  NT_BOOKS,
  OT_BOOKS,
  makeChapterKey,
} from '../data/bibleData';
import { useTracker } from '../context/TrackerContext';
import type { ChunkConfig, ChunkMode, PlanOrder, ReadingChunk } from '../types/tracker';
import {
  buildBibleGatewayUrl,
  createReadingPlan,
  exportPlanToMarkdown,
  generateChunks,
  isChunkComplete,
  resolveScopeChapters,
} from '../utils/chunkEngine';
import { formatDisplayDate } from '../utils/dateUtils';
import { getPlanProgress } from '../utils/progressStats';
import { ProgressBar } from './ProgressBar';

interface ChunkPlannerViewProps {
  seedBookId: string | null;
  onConsumeSeedBook: () => void;
}

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const MON_FRI = [1, 2, 3, 4, 5];

function buildDefaultConfig(todayStr: string): ChunkConfig {
  return {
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
    startDate: todayStr,
    readingDaysOfWeek: ALL_WEEKDAYS,
  };
}

function suggestPlanName(config: ChunkConfig): string {
  const count = config.selectedBookIds.length;
  if (count === 0) return 'Custom Reading Plan';
  let scopeLabel = `${count} Books`;
  if (count === BIBLE_BOOKS.length) scopeLabel = 'Whole Bible';
  else if (
    count === OT_BOOKS.length &&
    OT_BOOKS.every((b) => config.selectedBookIds.includes(b.id))
  ) {
    scopeLabel = 'Old Testament';
  } else if (
    count === NT_BOOKS.length &&
    NT_BOOKS.every((b) => config.selectedBookIds.includes(b.id))
  ) {
    scopeLabel = 'New Testament';
  } else if (count === 1) {
    const book = BOOKS_BY_ID[config.selectedBookIds[0]];
    const custom = book ? config.chapterRanges[book.id] : undefined;
    if (book && custom) {
      scopeLabel = `${book.name} ${custom.start}–${custom.end}`;
    } else if (book) {
      scopeLabel = book.name;
    }
  } else if (
    count === 4 &&
    ['mat', 'mrk', 'luk', 'jhn'].every((id) => config.selectedBookIds.includes(id))
  ) {
    scopeLabel = 'Gospels';
  }

  if (config.mode === 'by-days') return `${scopeLabel} in ${config.targetDays} Days`;
  if (config.mode === 'by-chapters')
    return `${scopeLabel} (${config.chaptersPerChunk} ch/day)`;
  return `${scopeLabel} (~${config.targetMinutes} min/day)`;
}

export const ChunkPlannerView: React.FC<ChunkPlannerViewProps> = ({
  seedBookId,
  onConsumeSeedBook,
}) => {
  const {
    state,
    todayStr,
    toggleChapter,
    toggleChunk,
    savePlan,
    setActivePlan,
    deletePlan,
    mergePlanChunk,
    splitPlanChunk,
    catchUpPlan,
  } = useTracker();

  const [viewMode, setViewMode] = useState<'builder' | 'saved'>(() =>
    state.plans.length > 0 ? 'saved' : 'builder'
  );
  const [viewedPlanId, setViewedPlanId] = useState<string | null>(
    () => state.activePlanId ?? state.plans[0]?.id ?? null
  );

  const [config, setConfig] = useState<ChunkConfig>(() => buildDefaultConfig(todayStr));
  const [nameEditedManually, setNameEditedManually] = useState(false);
  const [rangeBookCandidate, setRangeBookCandidate] = useState<string>('');
  const [chunkFilter, setChunkFilter] = useState<'all' | 'remaining' | 'completed'>('all');
  const [showLimit, setShowLimit] = useState(60);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // If user clicked "Chunk This Book" from BookChapterModal
  useEffect(() => {
    if (!seedBookId) return;
    const book = BOOKS_BY_ID[seedBookId];
    if (book) {
      const targetDays = Math.min(30, Math.max(1, book.chapters));
      const nextConfig: ChunkConfig = {
        name: `${book.name} in ${targetDays} Days`,
        selectedBookIds: [book.id],
        chapterRanges: {},
        unreadOnly: false,
        order: 'canonical',
        mode: book.chapters <= 5 ? 'by-chapters' : 'by-days',
        chaptersPerChunk: 1,
        targetDays,
        targetMinutes: 10,
        keepBookBoundaries: true,
        startDate: todayStr,
        readingDaysOfWeek: ALL_WEEKDAYS,
      };
      setConfig(nextConfig);
      setNameEditedManually(false);
      setViewMode('builder');
      setShowLimit(60);
    }
    onConsumeSeedBook();
  }, [seedBookId, todayStr, onConsumeSeedBook]);

  // Keep viewedPlanId valid when plans change
  useEffect(() => {
    if (state.plans.length === 0) {
      setViewedPlanId(null);
      setViewMode('builder');
    } else if (!viewedPlanId || !state.plans.some((p) => p.id === viewedPlanId)) {
      setViewedPlanId(state.activePlanId ?? state.plans[0].id);
    }
  }, [state.plans, state.activePlanId, viewedPlanId]);

  const updateConfig = (updater: (prev: ChunkConfig) => ChunkConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      if (!nameEditedManually) {
        next.name = suggestPlanName(next);
      }
      return next;
    });
  };

  const previewChapters = useMemo(
    () => resolveScopeChapters(config, state.readChapters),
    [config, state.readChapters]
  );

  const previewChunks = useMemo(
    () => generateChunks(config, state.readChapters, 'preview'),
    [config, state.readChapters]
  );

  const previewStats = useMemo(() => {
    const totalCh = previewChapters.length;
    const totalChunks = previewChunks.length;
    const totalMin = previewChunks.reduce((sum, c) => sum + c.estimatedMinutes, 0);
    const avgCh = totalChunks > 0 ? (totalCh / totalChunks).toFixed(1) : '0';
    const avgMin = totalChunks > 0 ? Math.round(totalMin / totalChunks) : 0;
    const endDate = totalChunks > 0 ? previewChunks[totalChunks - 1].scheduledDate : config.startDate;
    return { totalCh, totalChunks, avgCh, avgMin, endDate };
  }, [previewChapters.length, previewChunks, config.startDate]);

  const viewedPlan = useMemo(
    () => state.plans.find((p) => p.id === viewedPlanId) ?? null,
    [state.plans, viewedPlanId]
  );

  const viewedPlanProgress = useMemo(
    () => (viewedPlan ? getPlanProgress(viewedPlan, state.readChapters, todayStr) : null),
    [viewedPlan, state.readChapters, todayStr]
  );

  const handleApplyScopePreset = (bookIds: string[]) => {
    updateConfig((prev) => ({
      ...prev,
      selectedBookIds: bookIds,
      chapterRanges: {},
    }));
  };

  const handleToggleBook = (bookId: string) => {
    updateConfig((prev) => {
      const exists = prev.selectedBookIds.includes(bookId);
      const nextIds = exists
        ? prev.selectedBookIds.filter((id) => id !== bookId)
        : [...prev.selectedBookIds, bookId];
      const nextRanges = { ...prev.chapterRanges };
      if (exists) delete nextRanges[bookId];
      return { ...prev, selectedBookIds: nextIds, chapterRanges: nextRanges };
    });
  };

  const handleToggleCategory = (category: (typeof BIBLE_CATEGORIES)[number]) => {
    const catBookIds = BIBLE_BOOKS.filter((b) => b.category === category).map((b) => b.id);
    updateConfig((prev) => {
      const allSelected = catBookIds.every((id) => prev.selectedBookIds.includes(id));
      const nextSet = new Set(prev.selectedBookIds);
      const nextRanges = { ...prev.chapterRanges };
      for (const id of catBookIds) {
        if (allSelected) {
          nextSet.delete(id);
          delete nextRanges[id];
        } else {
          nextSet.add(id);
        }
      }
      return {
        ...prev,
        selectedBookIds: Array.from(nextSet),
        chapterRanges: nextRanges,
      };
    });
  };

  const handleRangeChange = (bookId: string, bound: 'start' | 'end', rawVal: number) => {
    const book = BOOKS_BY_ID[bookId];
    if (!book) return;
    updateConfig((prev) => {
      const current = prev.chapterRanges[bookId] ?? { start: 1, end: book.chapters };
      const clamped = Math.max(1, Math.min(book.chapters, rawVal || 1));
      const nextStart = bound === 'start' ? clamped : Math.min(current.start, clamped);
      const nextEnd = bound === 'end' ? Math.max(nextStart, clamped) : Math.max(clamped, current.end);
      const nextRanges = { ...prev.chapterRanges };
      if (nextStart === 1 && nextEnd === book.chapters) {
        delete nextRanges[bookId];
      } else {
        nextRanges[bookId] = { start: nextStart, end: nextEnd };
      }
      return { ...prev, chapterRanges: nextRanges };
    });
  };

  const handleToggleWeekday = (dayIdx: number) => {
    updateConfig((prev) => {
      const exists = prev.readingDaysOfWeek.includes(dayIdx);
      if (exists && prev.readingDaysOfWeek.length === 1) return prev;
      const next = exists
        ? prev.readingDaysOfWeek.filter((d) => d !== dayIdx)
        : [...prev.readingDaysOfWeek, dayIdx].sort();
      return { ...prev, readingDaysOfWeek: next };
    });
  };

  const handleSavePlan = () => {
    if (previewChunks.length === 0) return;
    const created = createReadingPlan(config, state.readChapters);
    savePlan(created, true);
    setViewedPlanId(created.id);
    setViewMode('saved');
    setShowLimit(60);
  };

  const handleCopyMarkdown = async (planObj: {
    id: string;
    name: string;
    createdAt: string;
    config: ChunkConfig;
    chunks: ReadingChunk[];
  }) => {
    try {
      const md = exportPlanToMarkdown(planObj, state.readChapters);
      await navigator.clipboard.writeText(md);
      setCopiedId(planObj.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked in non-secure contexts
    }
  };

  const selectedBooksList = useMemo(
    () => BIBLE_BOOKS.filter((b) => config.selectedBookIds.includes(b.id)),
    [config.selectedBookIds]
  );

  const visiblePreviewChunks = previewChunks.slice(0, showLimit);

  const filteredSavedChunks = useMemo(() => {
    if (!viewedPlan) return [];
    return viewedPlan.chunks
      .map((chunk, idx) => ({ chunk, originalIndex: idx }))
      .filter(({ chunk }) => {
        if (chunkFilter === 'all') return true;
        const complete = isChunkComplete(chunk, state.readChapters);
        return chunkFilter === 'completed' ? complete : !complete;
      });
  }, [viewedPlan, chunkFilter, state.readChapters]);

  const visibleSavedChunks = filteredSavedChunks.slice(0, showLimit);

  return (
    <div className="stack-lg">
      {/* Saved Plans Strip */}
      <section className="card" aria-label="Saved reading plans">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <h1 className="section-title">Book & Chapter Chunk Planner</h1>
            <p className="section-sub">
              Split any books or chapter ranges into balanced daily chunks by chapter count, target
              days, or reading time.
            </p>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'builder' ? 'btn-primary' : ''}`}
            onClick={() => {
              setViewMode('builder');
              setShowLimit(60);
            }}
          >
            <Plus size={15} />
            New Chunk Plan
          </button>
        </div>

        {state.plans.length > 0 && (
          <div className="saved-plans-bar">
            {state.plans.map((plan) => {
              const prog = getPlanProgress(plan, state.readChapters, todayStr);
              const isSelected = viewMode === 'saved' && viewedPlanId === plan.id;
              const isActive = state.activePlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  className={`plan-tab-card ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    setViewedPlanId(plan.id);
                    setViewMode('saved');
                    setChunkFilter('all');
                    setShowLimit(60);
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{plan.name}</span>
                    {isActive && <span className="status-badge sage">Active</span>}
                  </div>
                  <ProgressBar
                    value={prog.completedChapters}
                    max={Math.max(1, prog.totalChapters)}
                    size="sm"
                  />
                  <div
                    className="tabular"
                    style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}
                  >
                    {prog.completedChunks}/{prog.totalChunks} chunks · {prog.percent}%
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {viewMode === 'builder' ? (
        <div className="planner-layout">
          {/* Left Column: Builder Controls */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div className="field-label" style={{ marginBottom: 8 }}>
                1. Choose Books & Chapter Scope
              </div>
              <div className="chip-row" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleApplyScopePreset(BIBLE_BOOKS.map((b) => b.id))}
                >
                  Whole Bible
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleApplyScopePreset(OT_BOOKS.map((b) => b.id))}
                >
                  Old Testament
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleApplyScopePreset(NT_BOOKS.map((b) => b.id))}
                >
                  New Testament
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleApplyScopePreset(['mat', 'mrk', 'luk', 'jhn'])}
                >
                  Gospels
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleApplyScopePreset(['job', 'psa', 'pro', 'ecc', 'sng'])}
                >
                  Wisdom
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() =>
                    handleApplyScopePreset(
                      BIBLE_BOOKS.filter((b) => b.category === 'Pauline Epistles').map((b) => b.id)
                    )
                  }
                >
                  Paul&apos;s Letters
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => handleApplyScopePreset([])}
                >
                  Clear
                </button>
              </div>

              <div className="toggle-row" style={{ marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>Unread chapters only</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                    Skip chapters you have already marked read
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.unreadOnly}
                  className={`switch-btn ${config.unreadOnly ? 'on' : ''}`}
                  onClick={() =>
                    updateConfig((prev) => ({ ...prev, unreadOnly: !prev.unreadOnly }))
                  }
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="scope-book-list">
                {BIBLE_CATEGORIES.map((category) => {
                  const catBooks = BIBLE_BOOKS.filter((b) => b.category === category);
                  const selectedInCat = catBooks.filter((b) =>
                    config.selectedBookIds.includes(b.id)
                  ).length;
                  return (
                    <div key={category}>
                      <div className="scope-cat-header">
                        <span>
                          {category} ({selectedInCat}/{catBooks.length})
                        </span>
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => handleToggleCategory(category)}
                        >
                          {selectedInCat === catBooks.length ? 'Unselect' : 'Select All'}
                        </button>
                      </div>
                      <div className="scope-books-wrap">
                        {catBooks.map((book) => {
                          const isSelected = config.selectedBookIds.includes(book.id);
                          return (
                            <button
                              key={book.id}
                              type="button"
                              className={`scope-book-btn ${isSelected ? 'selected' : ''}`}
                              onClick={() => handleToggleBook(book.id)}
                            >
                              {book.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional Chapter Range Narrowing */}
              {selectedBooksList.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div className="field-label" style={{ marginBottom: 6 }}>
                    Optional: Narrow Chapter Ranges
                  </div>

                  {selectedBooksList.length <= 6 ? (
                    <div className="range-editor-list">
                      {selectedBooksList.map((book) => {
                        const range = config.chapterRanges[book.id] ?? {
                          start: 1,
                          end: book.chapters,
                        };
                        return (
                          <div key={book.id} className="range-editor-row">
                            <span style={{ fontWeight: 600 }}>{book.name}</span>
                            <input
                              type="number"
                              min={1}
                              max={book.chapters}
                              aria-label={`${book.name} start chapter`}
                              className="input tabular"
                              style={{ padding: '4px 7px' }}
                              value={range.start}
                              onChange={(e) =>
                                handleRangeChange(book.id, 'start', Number(e.target.value))
                              }
                            />
                            <span style={{ textAlign: 'center', color: 'var(--ink-subtle)' }}>
                              –
                            </span>
                            <input
                              type="number"
                              min={range.start}
                              max={book.chapters}
                              aria-label={`${book.name} end chapter`}
                              className="input tabular"
                              style={{ padding: '4px 7px' }}
                              value={range.end}
                              onChange={(e) =>
                                handleRangeChange(book.id, 'end', Number(e.target.value))
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <select
                          className="select"
                          value={rangeBookCandidate}
                          onChange={(e) => setRangeBookCandidate(e.target.value)}
                        >
                          <option value="">Pick a selected book to narrow chapters...</option>
                          {selectedBooksList.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} (1–{b.chapters})
                            </option>
                          ))}
                        </select>
                        {rangeBookCandidate && !config.chapterRanges[rangeBookCandidate] && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              const b = BOOKS_BY_ID[rangeBookCandidate];
                              if (b) {
                                handleRangeChange(b.id, 'end', Math.max(1, Math.floor(b.chapters / 2)));
                              }
                            }}
                          >
                            Edit
                          </button>
                        )}
                      </div>

                      {Object.keys(config.chapterRanges).length > 0 && (
                        <div className="range-editor-list">
                          {Object.entries(config.chapterRanges).map(([bId, range]) => {
                            const b = BOOKS_BY_ID[bId];
                            if (!b) return null;
                            return (
                              <div key={bId} className="range-editor-row">
                                <span style={{ fontWeight: 600 }}>{b.name}</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={b.chapters}
                                  className="input tabular"
                                  style={{ padding: '4px 7px' }}
                                  value={range.start}
                                  onChange={(e) =>
                                    handleRangeChange(bId, 'start', Number(e.target.value))
                                  }
                                />
                                <span style={{ textAlign: 'center' }}>–</span>
                                <input
                                  type="number"
                                  min={range.start}
                                  max={b.chapters}
                                  className="input tabular"
                                  style={{ padding: '4px 7px' }}
                                  value={range.end}
                                  onChange={(e) =>
                                    handleRangeChange(bId, 'end', Number(e.target.value))
                                  }
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: 0 }} />

            {/* Step 2: How to Chunk */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field-label">2. Chunking Method & Pace</div>

              <div className="segmented" role="tablist" aria-label="Chunking method">
                {(
                  [
                    { id: 'by-chapters', label: 'Chapters / Day' },
                    { id: 'by-days', label: 'Target Days' },
                    { id: 'by-minutes', label: 'Minutes / Day' },
                  ] as { id: ChunkMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={config.mode === m.id}
                    className={`seg-btn ${config.mode === m.id ? 'active' : ''}`}
                    onClick={() => updateConfig((prev) => ({ ...prev, mode: m.id }))}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {config.mode === 'by-chapters' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      marginBottom: 6,
                    }}
                  >
                    <span>Chapters per chunk</span>
                    <span className="tabular">{config.chaptersPerChunk} chapters</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={25}
                    className="range-slider"
                    value={Math.min(25, config.chaptersPerChunk)}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        chaptersPerChunk: Number(e.target.value),
                      }))
                    }
                  />
                  <div className="chip-row" style={{ marginTop: 8 }}>
                    {[1, 2, 3, 4, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`chip tabular ${config.chaptersPerChunk === n ? 'active' : ''}`}
                        onClick={() =>
                          updateConfig((prev) => ({ ...prev, chaptersPerChunk: n }))
                        }
                      >
                        {n} ch
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {config.mode === 'by-days' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      marginBottom: 6,
                    }}
                  >
                    <span>Target reading days</span>
                    <span className="tabular">{config.targetDays} days</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={365}
                    className="range-slider"
                    value={Math.min(365, config.targetDays)}
                    onChange={(e) =>
                      updateConfig((prev) => ({ ...prev, targetDays: Number(e.target.value) }))
                    }
                  />
                  <div className="chip-row" style={{ marginTop: 8 }}>
                    {[14, 30, 60, 90, 180, 365].map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`chip tabular ${config.targetDays === d ? 'active' : ''}`}
                        onClick={() => updateConfig((prev) => ({ ...prev, targetDays: d }))}
                      >
                        {d}d
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={1189}
                      aria-label="Custom target days"
                      className="goal-inline-input tabular"
                      value={config.targetDays}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          targetDays: Math.max(1, Math.min(1189, Number(e.target.value) || 1)),
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {config.mode === 'by-minutes' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      marginBottom: 6,
                    }}
                  >
                    <span>Target reading time per chunk</span>
                    <span className="tabular">~{config.targetMinutes} min</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={60}
                    className="range-slider"
                    value={Math.min(60, config.targetMinutes)}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        targetMinutes: Number(e.target.value),
                      }))
                    }
                  />
                  <div className="chip-row" style={{ marginTop: 8 }}>
                    {[5, 10, 15, 20, 30].map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`chip tabular ${config.targetMinutes === m ? 'active' : ''}`}
                        onClick={() => updateConfig((prev) => ({ ...prev, targetMinutes: m }))}
                      >
                        {m} min
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="field-label" style={{ marginBottom: 6 }}>
                  Reading Order
                </div>
                <div className="segmented">
                  {(
                    [
                      { id: 'canonical', label: 'Canonical' },
                      { id: 'ot-nt-paired', label: 'OT + NT Paired' },
                      { id: 'shortest-first', label: 'Shortest First' },
                    ] as { id: PlanOrder; label: string }[]
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className={`seg-btn ${config.order === o.id ? 'active' : ''}`}
                      onClick={() => updateConfig((prev) => ({ ...prev, order: o.id }))}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {config.order !== 'ot-nt-paired' && (
                <div className="toggle-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                      Keep books separate
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                      Avoid mixing two books inside the same daily chunk
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.keepBookBoundaries}
                    className={`switch-btn ${config.keepBookBoundaries ? 'on' : ''}`}
                    onClick={() =>
                      updateConfig((prev) => ({
                        ...prev,
                        keepBookBoundaries: !prev.keepBookBoundaries,
                      }))
                    }
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label className="field">
                  <span className="field-label">Start Date</span>
                  <input
                    type="date"
                    className="input"
                    value={config.startDate}
                    onChange={(e) =>
                      updateConfig((prev) => ({ ...prev, startDate: e.target.value || todayStr }))
                    }
                  />
                </label>

                <div className="field">
                  <span className="field-label">Schedule Rhythm</span>
                  <div className="chip-row" style={{ marginTop: 2 }}>
                    <button
                      type="button"
                      className={`chip ${config.readingDaysOfWeek.length === 7 ? 'active' : ''}`}
                      onClick={() =>
                        updateConfig((prev) => ({ ...prev, readingDaysOfWeek: ALL_WEEKDAYS }))
                      }
                    >
                      Daily
                    </button>
                    <button
                      type="button"
                      className={`chip ${
                        config.readingDaysOfWeek.length === 5 &&
                        MON_FRI.every((d) => config.readingDaysOfWeek.includes(d))
                          ? 'active'
                          : ''
                      }`}
                      onClick={() =>
                        updateConfig((prev) => ({ ...prev, readingDaysOfWeek: MON_FRI }))
                      }
                    >
                      Mon–Fri
                    </button>
                  </div>
                </div>
              </div>

              <div className="weekday-row" aria-label="Reading weekdays">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const active = config.readingDaysOfWeek.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`weekday-btn ${active ? 'active' : ''}`}
                      onClick={() => handleToggleWeekday(idx)}
                      aria-pressed={active}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Live Preview & Save */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="preview-summary-banner">
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--accent-ink)' }}>
                  {previewStats.totalCh} chapters → {previewStats.totalChunks} chunks
                </div>
                <div className="tabular" style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  Avg {previewStats.avgCh} ch (~{previewStats.avgMin} min/session) · Finishes{' '}
                  {formatDisplayDate(previewStats.endDate, todayStr)}
                </div>
              </div>
              <span className="status-badge sage">Live Preview</span>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
              <label className="field" style={{ flex: 1, minWidth: 200 }}>
                <span className="field-label">Plan Name</span>
                <input
                  type="text"
                  className="input"
                  value={config.name}
                  onChange={(e) => {
                    setNameEditedManually(true);
                    setConfig((prev) => ({ ...prev, name: e.target.value }));
                  }}
                />
              </label>

              <button
                type="button"
                className="btn btn-primary"
                disabled={previewChunks.length === 0}
                onClick={handleSavePlan}
              >
                <Sparkles size={15} />
                Save & Activate Plan
              </button>

              <button
                type="button"
                className="btn"
                disabled={previewChunks.length === 0}
                onClick={() =>
                  handleCopyMarkdown({
                    id: 'preview',
                    name: config.name,
                    createdAt: '',
                    config,
                    chunks: previewChunks,
                  })
                }
              >
                <Copy size={15} />
                {copiedId === 'preview' ? 'Copied!' : 'Copy Markdown'}
              </button>
            </div>

            {previewChunks.length === 0 ? (
              <div className="card-subtle" style={{ textAlign: 'center', padding: 32 }}>
                <p style={{ color: 'var(--ink-muted)' }}>
                  Select at least one book or unread chapter on the left to generate reading chunks.
                </p>
              </div>
            ) : (
              <>
                <div className="chunk-timeline">
                  {visiblePreviewChunks.map((chunk) => (
                    <div key={chunk.id} className="chunk-row">
                      <div className="chunk-row-left">
                        <span
                          className="status-badge muted tabular"
                          style={{ marginTop: 2, flexShrink: 0 }}
                        >
                          Day {chunk.index}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{chunk.label}</div>
                          <div
                            className="tabular"
                            style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}
                          >
                            {formatDisplayDate(chunk.scheduledDate, todayStr)} ·{' '}
                            {chunk.chapters.length} ch · ~{chunk.estimatedMinutes} min
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {previewChunks.length > showLimit && (
                  <div className="chip-row" style={{ justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setShowLimit((s) => s + 60)}
                    >
                      Show 60 More ({previewChunks.length - showLimit} remaining)
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setShowLimit(previewChunks.length)}
                    >
                      Show All ({previewChunks.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : viewedPlan && viewedPlanProgress ? (
        /* Saved Plan Inspector with Direct Merge/Split/Catch-Up */
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="section-header" style={{ marginBottom: 0 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 className="section-title">{viewedPlan.name}</h2>
                {state.activePlanId === viewedPlan.id && (
                  <span className="status-badge sage">Active Plan</span>
                )}
              </div>
              <p className="section-sub tabular">
                {viewedPlanProgress.completedChunks} / {viewedPlanProgress.totalChunks} chunks
                completed · {viewedPlanProgress.completedChapters} /{' '}
                {viewedPlanProgress.totalChapters} chapters
              </p>
            </div>

            <div className="chip-row">
              {state.activePlanId !== viewedPlan.id && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActivePlan(viewedPlan.id)}
                >
                  Set as Active Plan
                </button>
              )}

              {viewedPlanProgress.overdueChunks.length > 0 && (
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  onClick={() => catchUpPlan(viewedPlan.id)}
                >
                  <CalendarClock size={14} />
                  Catch Up ({viewedPlanProgress.overdueChunks.length} overdue)
                </button>
              )}

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setConfig({ ...viewedPlan.config, name: `${viewedPlan.name} (Copy)` });
                  setNameEditedManually(true);
                  setViewMode('builder');
                }}
              >
                Duplicate / Edit in Builder
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => handleCopyMarkdown(viewedPlan)}
              >
                <Copy size={14} />
                {copiedId === viewedPlan.id ? 'Copied!' : 'Copy Markdown'}
              </button>

              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => deletePlan(viewedPlan.id)}
                title="Delete plan"
              >
                <Trash2 size={14} />
                Delete
              </button>
            </div>
          </div>

          <ProgressBar
            value={viewedPlanProgress.completedChapters}
            max={Math.max(1, viewedPlanProgress.totalChapters)}
            size="md"
            detail={`${viewedPlanProgress.percent}% complete`}
          />

          <div className="books-filter-bar" style={{ marginBottom: 0 }}>
            <div className="chip-row">
              {(
                [
                  { id: 'all', label: `All (${viewedPlan.chunks.length})` },
                  {
                    id: 'remaining',
                    label: `Remaining (${viewedPlan.chunks.length - viewedPlanProgress.completedChunks})`,
                  },
                  { id: 'completed', label: `Completed (${viewedPlanProgress.completedChunks})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`chip ${chunkFilter === tab.id ? 'active' : ''}`}
                  onClick={() => {
                    setChunkFilter(tab.id);
                    setShowLimit(60);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Tip: Use <strong>Split</strong> or <strong>Merge ↓</strong> to adjust any chunk on the
              fly.
            </span>
          </div>

          <div className="chunk-timeline">
            {visibleSavedChunks.map(({ chunk, originalIndex }) => {
              const complete = isChunkComplete(chunk, state.readChapters);
              const readUrl = buildBibleGatewayUrl(chunk.chapters, state.translation);
              return (
                <div key={chunk.id} className={`chunk-row ${complete ? 'done' : ''}`}>
                  <div className="chunk-row-left">
                    <button
                      type="button"
                      className={`check-circle ${complete ? 'checked' : ''}`}
                      onClick={() => toggleChunk(chunk)}
                      aria-label={`Mark Day ${chunk.index} (${chunk.label}) ${
                        complete ? 'incomplete' : 'complete'
                      }`}
                    >
                      {complete && <Check size={14} strokeWidth={3} />}
                    </button>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>{chunk.label}</span>
                        <span
                          className="tabular"
                          style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}
                        >
                          Day {chunk.index} · {formatDisplayDate(chunk.scheduledDate, todayStr)} · ~
                          {chunk.estimatedMinutes} min
                        </span>
                      </div>

                      <div className="chapter-pill-list" style={{ marginTop: 6 }}>
                        {chunk.chapters.map((ref) => {
                          const book = BOOKS_BY_ID[ref.bookId];
                          const isRead = Boolean(
                            state.readChapters[makeChapterKey(ref.bookId, ref.chapter)]
                          );
                          return (
                            <button
                              key={`${ref.bookId}:${ref.chapter}`}
                              type="button"
                              className={`chapter-pill ${isRead ? 'read' : ''}`}
                              onClick={() => toggleChapter(ref.bookId, ref.chapter)}
                            >
                              {book?.abbr ?? ref.bookId} {ref.chapter}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="chip-row" style={{ flexShrink: 0 }}>
                    <a href={readUrl} target="_blank" rel="noreferrer" className="btn btn-xs">
                      <span>Read</span>
                      <ExternalLink size={12} />
                    </a>

                    {chunk.chapters.length >= 2 && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => splitPlanChunk(viewedPlan.id, originalIndex)}
                        title="Split this chunk into two chunks"
                      >
                        <Scissors size={12} />
                        Split
                      </button>
                    )}

                    {originalIndex < viewedPlan.chunks.length - 1 && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => mergePlanChunk(viewedPlan.id, originalIndex)}
                        title="Merge with the next chunk"
                      >
                        <GitMerge size={12} />
                        Merge ↓
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filteredSavedChunks.length > showLimit && (
            <div className="chip-row" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowLimit((s) => s + 60)}
              >
                Show 60 More ({filteredSavedChunks.length - showLimit} remaining)
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowLimit(filteredSavedChunks.length)}
              >
                Show All ({filteredSavedChunks.length})
              </button>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
};
