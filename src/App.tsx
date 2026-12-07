import React, { useCallback, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { BookChapterModal } from './components/BookChapterModal';
import { BooksOverviewView } from './components/BooksOverviewView';
import { ChunkPlannerView } from './components/ChunkPlannerView';
import { Header, type ActiveTab } from './components/Header';
import { SettingsModal } from './components/SettingsModal';
import { TodayView } from './components/TodayView';
import { TrackerProvider } from './context/TrackerContext';

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [plannerSeedBookId, setPlannerSeedBookId] = useState<string | null>(null);

  const handleChunkBook = useCallback((bookId: string) => {
    setPlannerSeedBookId(bookId);
    setActiveTab('planner');
  }, []);

  const handleConsumeSeedBook = useCallback(() => {
    setPlannerSeedBookId(null);
  }, []);

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="main-container">
        {activeTab === 'today' && (
          <TodayView
            onOpenPlanner={() => setActiveTab('planner')}
            onOpenBooks={() => setActiveTab('books')}
            onOpenBookModal={(bookId) => setSelectedBookId(bookId)}
          />
        )}

        {activeTab === 'planner' && (
          <ChunkPlannerView
            seedBookId={plannerSeedBookId}
            onConsumeSeedBook={handleConsumeSeedBook}
          />
        )}

        {activeTab === 'books' && (
          <BooksOverviewView onOpenBookModal={(bookId) => setSelectedBookId(bookId)} />
        )}
      </main>

      <BookChapterModal
        bookId={selectedBookId}
        onClose={() => setSelectedBookId(null)}
        onChunkBook={handleChunkBook}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
};

export const App: React.FC = () => (
  <TrackerProvider>
    <AppContent />
  </TrackerProvider>
);

export default App;
