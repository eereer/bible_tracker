import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  Plus,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { BIBLE_BOOKS, BOOKS_BY_ID, makeChapterKey } from '../data/bibleData';
import { useTracker } from '../context/TrackerContext';
import type { ChapterRef, ReadingChunk } from '../types/tracker';
import { buildBibleGatewayUrl, createReadingPlan } from '../utils/chunkEngine';
import { formatDisplayDate } from '../utils/dateUtils';
import {
  computeBookStatuses,
  computeOverallStats,
  computeRecentActivity,
  computeStreaks,
  computeTodayStats,
  getChunkProgress,
  getPlanProgress,
} from '../utils/progressStats';
import { STARTER_PLAN_PRESETS, type StarterPreset } from '../utils/storage';
import { ProgressBar } from './ProgressBar';

interface TodayViewProps {
  onOpenPlanner: () => void;
  onOpenBooks: () => void;
  onOpenBookModal: (bookId: string) => void;
}

const GOAL_PRESETS = [1, 3, 5, 10];

export const TodayView: React.FC<TodayViewProps> = ({
  onOpenPlanner,
  onOpenBooks,
  onOpenBookModal,
}) => {
  const {
    state,
    todayStr,
    toggleChapter,
    markChapters,
    toggleChunk,
    updateDailyGoal,
    savePlan,
    catchUpPlan,
  } = useTracker();

  const overall = useMemo(() => computeOverallStats(state.readChapters), [state.readChapters]);
  const todayStats = useMemo(
    () => computeTodayStats(state.readChapters, state.dailyGoal, todayStr),
    [state.readChapters, state.dailyGoal, todayStr]
  );
  const streaks = useMemo(
    () => computeStreaks(state.readChapters, state.dailyGoal, todayStr),
    [state.readChapters, state.dailyGoal, todayStr]
  );
  const recentActivity = useMemo(
    () => computeRecentActivity(state.readChapters, state.dailyGoal, todayStr, 14),
    [state.readChapters, state.dailyGoal, todayStr]
  );
  const bookStatuses = useMemo(() => computeBookStatuses(state.readChapters), [state.readChapters]);

  const activePlan = useMemo(
    () => state.plans.find((p) => p.id === state.activePlanId) ?? null,
    [state.plans, state.activePlanId]
  );

  const activePlanProgress = useMemo(
    () => (activePlan ? getPlanProgress(activePlan, state.readChapters, todayStr) : null),
    [activePlan, state.readChapters, todayStr]
  );

  // Quick-log form state
  const suggestedContinue = useMemo(() => {
    const inProgress = bookStatuses.find((b) => b.status === 'in-progress');
    if (inProgress) {
      for (let ch = 1; ch <= inProgress.totalChapters; ch += 1) {
        if (!state.readChapters[makeChapterKey(inProgress.book.id, ch)]) {
          return { bookId: inProgress.book.id, chapter: ch, bookName: inProgress.book.name };
        }
      }
    }
    return null;
  }, [bookStatuses, state.readChapters]);

  const [quickBookId, setQuickBookId] = useState<string>(
    () => suggestedContinue?.bookId ?? 'gen'
  );
  const [quickStartCh, setQuickStartCh] = useState<number>(1);
  const [quickEndCh, setQuickEndCh] = useState<number>(1);
  const [quickLogMessage, setQuickLogMessage] = useState<string | null>(null);

  const quickBook = BOOKS_BY_ID[quickBookId] ?? BIBLE_BOOKS[0];

  const handleBookSelectChange = (nextId: string) => {
    setQuickBookId(nextId);
    const b = BOOKS_BY_ID[nextId];
    if (!b) return;
    let firstUnread = 1;
    for (let ch = 1; ch <= b.chapters; ch += 1) {
      if (!state.readChapters[makeChapterKey(nextId, ch)]) {
        firstUnread = ch;
        break;
      }
    }
    setQuickStartCh(firstUnread);
    setQuickEndCh(firstUnread);
  };

  const handleQuickLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = Math.max(1, Math.min(quickBook.chapters, quickStartCh));
    const end = Math.max(start, Math.min(quickBook.chapters, quickEndCh));
    const refs: ChapterRef[] = [];
    for (let c = start; c <= end; c += 1) {
      refs.push({ bookId: quickBook.id, chapter: c });
    }
    markChapters(refs, 'today');
    const label = start === end ? `${quickBook.name} ${start}` : `${quickBook.name} ${start}–${end}`;
    setQuickLogMessage(`Logged ${label} toward today's goal.`);
    const nextUnread = Math.min(quickBook.chapters, end + 1);
    setQuickStartCh(nextUnread);
    setQuickEndCh(nextUnread);
  };

  const handleLaunchPreset = (preset: StarterPreset) => {
    const config = preset.buildConfig(todayStr);
    const plan = createReadingPlan(config, state.readChapters);
    savePlan(plan, true);
  };

  // Ring geometry
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const ringOffset = circumference * (1 - todayStats.chapterGoalPercent / 100);
  const maxActivity = Math.max(
    state.dailyGoal.chaptersPerDay,
    ...recentActivity.map((d) => d.chaptersRead),
    1
  );

  // Determine which chunks to highlight on Today view
  const displayedChunks: { chunk: ReadingChunk; badge: string; isOverdue: boolean }[] = [];
  if (activePlan && activePlanProgress) {
    for (const c of activePlanProgress.overdueChunks.slice(0, 3)) {
      displayedChunks.push({
        chunk: c,
        badge: `Overdue · ${formatDisplayDate(c.scheduledDate, todayStr)}`,
        isOverdue: true,
      });
    }
    for (const c of activePlanProgress.todayChunks) {
      displayedChunks.push({ chunk: c, badge: 'Scheduled Today', isOverdue: false });
    }
    if (
      activePlanProgress.todayChunks.length === 0 &&
      activePlanProgress.overdueChunks.length === 0 &&
      activePlanProgress.nextChunk
    ) {
      displayedChunks.push({
        chunk: activePlanProgress.nextChunk,
        badge: `Next Up · ${formatDisplayDate(activePlanProgress.nextChunk.scheduledDate, todayStr)}`,
        isOverdue: false,
      });
    }
  }

  return (
    <div className="stack-lg">
      {/* Top Hero: Daily Goal & Momentum */}
      <div className="hero-grid">
        <section className="card" aria-labelledby="daily-goal-heading">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <h1 id="daily-goal-heading" className="section-title">
                Today&apos;s Reading Goal
              </h1>
              <p className="section-sub">
                {new Date().toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
            <span className={`status-badge ${todayStats.goalMet ? 'gold' : 'sage'}`}>
              {todayStats.goalMet ? (
                <>
                  <Trophy size={14} /> Daily Goal Met!
                </>
              ) : (
                `${Math.max(0, todayStats.chapterGoal - todayStats.chaptersReadToday)} ch left today`
              )}
            </span>
          </div>

          <div className="goal-card-body">
            <div className="goal-ring-wrap">
              <svg width="138" height="138" viewBox="0 0 138 138" className="goal-ring-svg">
                <circle cx="69" cy="69" r={radius} className="goal-ring-track" />
                <circle
                  cx="69"
                  cy="69"
                  r={radius}
                  className={`goal-ring-fill ${todayStats.goalMet ? 'met' : ''}`}
                  strokeDasharray={circumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="goal-ring-center">
                <span className="goal-ring-value tabular">
                  {todayStats.chaptersReadToday}/{todayStats.chapterGoal}
                </span>
                <span className="goal-ring-sub">chapters</span>
              </div>
            </div>

            <div className="goal-details">
              <ProgressBar
                value={todayStats.minutesReadToday}
                max={todayStats.minutesGoal}
                label="Estimated reading time"
                detail={`${todayStats.minutesReadToday} / ${todayStats.minutesGoal} min`}
                size="md"
                tone={todayStats.minutesReadToday >= todayStats.minutesGoal ? 'gold' : 'sage'}
              />

              <div>
                <div className="field-label" style={{ marginBottom: 6 }}>
                  Adjust Daily Goal (ch/day)
                </div>
                <div className="chip-row">
                  {GOAL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`chip tabular ${
                        state.dailyGoal.chaptersPerDay === preset ? 'active' : ''
                      }`}
                      onClick={() =>
                        updateDailyGoal({
                          chaptersPerDay: preset,
                          minutesPerDay: Math.max(preset * 4, 5),
                        })
                      }
                    >
                      {preset} ch
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={150}
                    aria-label="Custom daily chapter goal"
                    className="goal-inline-input tabular"
                    value={state.dailyGoal.chaptersPerDay}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val >= 1) {
                        updateDailyGoal({
                          chaptersPerDay: val,
                          minutesPerDay: state.dailyGoal.minutesPerDay,
                        });
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="momentum-heading">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <h2 id="momentum-heading" className="section-title">
                Reading Momentum
              </h2>
              <p className="section-sub">Last 14 days of daily consistency</p>
            </div>
            <span className="status-badge muted tabular">
              <Flame size={14} /> {streaks.totalActiveDays} active days
            </span>
          </div>

          <div className="momentum-kpis">
            <div className="kpi-box">
              <div className="kpi-value tabular">{streaks.currentStreak}d</div>
              <div className="kpi-label">Current Streak</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-value tabular">{streaks.bestStreak}d</div>
              <div className="kpi-label">Best Streak</div>
            </div>
            <div className="kpi-box">
              <div className="kpi-value tabular">{streaks.goalDaysCount}</div>
              <div className="kpi-label">Goal Days Met</div>
            </div>
          </div>

          <div className="activity-strip" role="img" aria-label="14 day reading bar chart">
            {recentActivity.map((day) => {
              const heightPct =
                day.chaptersRead === 0
                  ? 8
                  : Math.max(16, Math.round((day.chaptersRead / maxActivity) * 100));
              return (
                <div
                  key={day.date}
                  className="activity-col"
                  title={`${formatDisplayDate(day.date, todayStr)}: ${day.chaptersRead} chapter(s)`}
                >
                  <div
                    className={`activity-bar ${day.chaptersRead > 0 ? 'has-read' : ''} ${
                      day.goalMet ? 'goal-met' : ''
                    } ${day.date === todayStr ? 'is-today' : ''}`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="activity-day">{day.shortLabel}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Active Chunked Plan Section */}
      <section className="card" aria-labelledby="today-chunks-heading">
        {activePlan && activePlanProgress ? (
          <>
            <div className="section-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 id="today-chunks-heading" className="section-title">
                    {activePlan.name}
                  </h2>
                  <span className="status-badge sage tabular">
                    {activePlanProgress.completedChunks} / {activePlanProgress.totalChunks} chunks
                  </span>
                </div>
                <p className="section-sub">
                  {activePlanProgress.completedChapters} of {activePlanProgress.totalChapters} planned
                  chapters read
                </p>
              </div>

              <div className="chip-row">
                {activePlanProgress.overdueChunks.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => catchUpPlan(activePlan.id)}
                  >
                    <CalendarClock size={15} />
                    Catch Up ({activePlanProgress.overdueChunks.length} overdue)
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={onOpenPlanner}>
                  Manage Plans
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <ProgressBar
                value={activePlanProgress.completedChapters}
                max={Math.max(1, activePlanProgress.totalChapters)}
                size="md"
                detail={`${activePlanProgress.percent}% plan complete`}
              />
            </div>

            {displayedChunks.length > 0 ? (
              <div className="chunk-cards-grid">
                {displayedChunks.map(({ chunk, badge, isOverdue }) => {
                  const prog = getChunkProgress(chunk, state.readChapters);
                  const readUrl = buildBibleGatewayUrl(chunk.chapters, state.translation);
                  return (
                    <article
                      key={chunk.id}
                      className={`chunk-card ${isOverdue ? 'overdue' : ''} ${
                        prog.isComplete ? 'complete' : ''
                      }`}
                    >
                      <div className="chunk-card-top">
                        <div>
                          <div className="chunk-title">{chunk.label}</div>
                          <div className="chunk-meta tabular">
                            Day {chunk.index} · {badge} · ~{chunk.estimatedMinutes} min
                          </div>
                        </div>
                        <span className={`status-badge ${prog.isComplete ? 'sage' : 'muted'} tabular`}>
                          {prog.completedCount}/{prog.totalCount}
                        </span>
                      </div>

                      <div className="chapter-pill-list">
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
                              title={`Toggle ${book?.name ?? ref.bookId} ${ref.chapter}`}
                            >
                              {book?.abbr ?? ref.bookId} {ref.chapter}
                            </button>
                          );
                        })}
                      </div>

                      <div className="chunk-actions">
                        <a
                          href={readUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm"
                        >
                          <span>Read {state.translation}</span>
                          <ExternalLink size={13} />
                        </a>

                        <button
                          type="button"
                          className={`btn btn-sm ${prog.isComplete ? '' : 'btn-primary'}`}
                          onClick={() => toggleChunk(chunk)}
                        >
                          {prog.isComplete ? (
                            <>
                              <CheckCircle2 size={15} /> Completed
                            </>
                          ) : (
                            <>
                              <Check size={15} /> Mark Chunk Complete
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="card-subtle" style={{ textAlign: 'center', padding: 24 }}>
                <p style={{ fontWeight: 600 }}>Every chunk in &ldquo;{activePlan.name}&rdquo; is complete!</p>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                  Ready to chunk your next book or reading journey?
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ marginTop: 12 }}
                  onClick={onOpenPlanner}
                >
                  Create Another Chunk Plan
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="section-header">
              <div>
                <h2 id="today-chunks-heading" className="section-title">
                  Start a Chunked Reading Plan
                </h2>
                <p className="section-sub">
                  Break the Bible or any individual book into manageable daily chunks in one click.
                </p>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenPlanner}>
                <Sparkles size={15} />
                Open Custom Chunk Planner
              </button>
            </div>

            <div className="preset-grid">
              {STARTER_PLAN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-card"
                  onClick={() => handleLaunchPreset(preset)}
                >
                  <span className="status-badge sage">{preset.badge}</span>
                  <div className="preset-title">{preset.title}</div>
                  <div className="preset-sub">{preset.subtitle}</div>
                  <span
                    style={{
                      marginTop: 'auto',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: 'var(--accent)',
                    }}
                  >
                    Start Plan →
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Bottom Row: Quick Log + Overall Progress Snapshot */}
      <div className="two-col">
        <section className="card" aria-labelledby="quick-log-heading">
          <div className="section-header">
            <div>
              <h2 id="quick-log-heading" className="section-title">
                Quick Log Reading
              </h2>
              <p className="section-sub">Log any chapters read today outside a schedule</p>
            </div>
            {suggestedContinue && (
              <button
                type="button"
                className="btn btn-gold btn-xs"
                onClick={() => {
                  toggleChapter(suggestedContinue.bookId, suggestedContinue.chapter);
                  setQuickLogMessage(
                    `Logged ${suggestedContinue.bookName} ${suggestedContinue.chapter}.`
                  );
                }}
              >
                <Plus size={13} />
                Continue {suggestedContinue.bookName} {suggestedContinue.chapter}
              </button>
            )}
          </div>

          <form className="quick-log-form" onSubmit={handleQuickLogSubmit}>
            <label className="field quick-log-book">
              <span className="field-label">Book</span>
              <select
                className="select"
                value={quickBook.id}
                onChange={(e) => handleBookSelectChange(e.target.value)}
              >
                {BIBLE_BOOKS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.chapters} ch)
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">From Ch</span>
              <input
                type="number"
                min={1}
                max={quickBook.chapters}
                className="input tabular"
                value={quickStartCh}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(quickBook.chapters, Number(e.target.value) || 1));
                  setQuickStartCh(val);
                  if (quickEndCh < val) setQuickEndCh(val);
                }}
              />
            </label>

            <label className="field">
              <span className="field-label">To Ch</span>
              <input
                type="number"
                min={quickStartCh}
                max={quickBook.chapters}
                className="input tabular"
                value={quickEndCh}
                onChange={(e) => {
                  const val = Math.max(
                    quickStartCh,
                    Math.min(quickBook.chapters, Number(e.target.value) || quickStartCh)
                  );
                  setQuickEndCh(val);
                }}
              />
            </label>

            <button type="submit" className="btn btn-primary quick-log-submit">
              Log Today
            </button>
          </form>

          {quickLogMessage && (
            <div className="status-badge sage" style={{ marginTop: 12 }}>
              <Check size={14} />
              {quickLogMessage}
            </div>
          )}

          {todayStats.todayChapterRefs.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="field-label" style={{ marginBottom: 6 }}>
                Read Today ({todayStats.todayChapterRefs.length})
              </div>
              <div className="chapter-pill-list">
                {todayStats.todayChapterRefs.map((ref) => {
                  const b = BOOKS_BY_ID[ref.bookId];
                  return (
                    <button
                      key={`${ref.bookId}:${ref.chapter}`}
                      type="button"
                      className="chapter-pill read"
                      onClick={() => onOpenBookModal(ref.bookId)}
                    >
                      {b?.abbr ?? ref.bookId} {ref.chapter}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="snapshot-heading">
          <div className="section-header">
            <div>
              <h2 id="snapshot-heading" className="section-title">
                Progress Overview
              </h2>
              <p className="section-sub">
                {overall.completedBooks} of {overall.totalBooks} books completed
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={onOpenBooks}>
              <BookCheck size={15} />
              All Books
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ProgressBar
              value={overall.readChapters}
              max={overall.totalChapters}
              size="lg"
              label="Whole Bible"
              detail={`${overall.readChapters} / ${overall.totalChapters} ch (${overall.percent}%)`}
            />

            <ProgressBar
              value={overall.ot.readChapters}
              max={overall.ot.totalChapters}
              size="md"
              label="Old Testament"
              detail={`${overall.ot.completedBooks}/39 books · ${overall.ot.percent}%`}
            />

            <ProgressBar
              value={overall.nt.readChapters}
              max={overall.nt.totalChapters}
              size="md"
              tone="gold"
              label="New Testament"
              detail={`${overall.nt.completedBooks}/27 books · ${overall.nt.percent}%`}
            />
          </div>
        </section>
      </div>
    </div>
  );
};
