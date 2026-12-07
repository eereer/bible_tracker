import React from 'react';
import {
  BookOpen,
  CalendarRange,
  Cloud,
  CloudOff,
  Flame,
  Library,
  Moon,
  Settings,
  Sun,
  Target,
  User,
} from 'lucide-react';
import { useTracker } from '../context/TrackerContext';
import { computeOverallStats, computeStreaks } from '../utils/progressStats';

export type ActiveTab = 'today' | 'planner' | 'books';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  onOpenSettings,
  onOpenAuth,
}) => {
  const { state, todayStr, toggleTheme, user, syncStatus } = useTracker();
  const overall = computeOverallStats(state.readChapters);
  const streaks = computeStreaks(state.readChapters, state.dailyGoal, todayStr);

  return (
    <header className="app-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand"
          onClick={() => onTabChange('today')}
          aria-label="Go to Today dashboard"
        >
          <div className="brand-mark">
            <BookOpen size={19} strokeWidth={2.2} />
          </div>
          <div>
            <div className="brand-title">Selah</div>
            <div className="brand-sub">Bible Tracker Online</div>
          </div>
        </button>

        <nav className="nav-tabs" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'today' ? 'active' : ''}`}
            onClick={() => onTabChange('today')}
          >
            <Target size={16} />
            <span>Today</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'planner' ? 'active' : ''}`}
            onClick={() => onTabChange('planner')}
          >
            <CalendarRange size={16} />
            <span>Chunk Planner</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'books' ? 'active' : ''}`}
            onClick={() => onTabChange('books')}
          >
            <Library size={16} />
            <span>Books & Progress</span>
            <span className="nav-badge tabular">
              {overall.completedBooks}/{overall.totalBooks}
            </span>
          </button>
        </nav>

        <div className="header-utils">
          <div
            className="stat-pill tabular hide-xs"
            title={`${overall.readChapters} of ${overall.totalChapters} chapters read`}
          >
            <span>{overall.percent}%</span>
            <span style={{ color: 'var(--ink-subtle)' }}>Bible</span>
          </div>

          <div
            className="stat-pill streak tabular"
            title={`Current streak: ${streaks.currentStreak} day(s)`}
          >
            <Flame size={15} />
            <span>{streaks.currentStreak}d</span>
          </div>

          <button
            type="button"
            className={`account-pill ${user ? 'signed-in' : ''} ${
              syncStatus === 'error' ? 'sync-error' : ''
            }`}
            onClick={onOpenAuth}
            title={user ? `Signed in as ${user.email} (${syncStatus})` : 'Sign in or create account'}
          >
            {user ? (
              syncStatus === 'error' ? (
                <CloudOff size={15} />
              ) : (
                <Cloud size={15} />
              )
            ) : (
              <User size={15} />
            )}
            <span>
              {user
                ? syncStatus === 'saving'
                  ? 'Saving…'
                  : user.displayName.split(' ')[0].slice(0, 14)
                : 'Sign In'}
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${state.theme === 'light' ? 'dark' : 'light'} theme`}
            title={`Switch to ${state.theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {state.theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="Open settings and backups"
            title="Settings & Backups"
          >
            <Settings size={17} />
          </button>
        </div>
      </div>
    </header>
  );
};
