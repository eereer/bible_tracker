import React, { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { useTracker } from '../context/TrackerContext';
import type { BibleTranslation } from '../types/tracker';
import { validateImportedState } from '../utils/storage';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const TRANSLATIONS: BibleTranslation[] = ['ESV', 'NIV', 'KJV', 'NLT', 'CSB', 'NASB'];

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const { state, updateDailyGoal, setTranslation, importState, resetAllData } = useTracker();
  const [chaptersGoal, setChaptersGoal] = useState(state.dailyGoal.chaptersPerDay);
  const [minutesGoal, setMinutesGoal] = useState(state.dailyGoal.minutesPerDay);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setChaptersGoal(state.dailyGoal.chaptersPerDay);
    setMinutesGoal(state.dailyGoal.minutesPerDay);
    setFeedback(null);
    setConfirmReset(false);
  }, [open, state.dailyGoal.chaptersPerDay, state.dailyGoal.minutesPerDay]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveGoals = (e: React.FormEvent) => {
    e.preventDefault();
    updateDailyGoal({
      chaptersPerDay: chaptersGoal,
      minutesPerDay: minutesGoal,
    });
    setFeedback({ kind: 'ok', msg: 'Daily goals updated.' });
  };

  const handleExport = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `selah-bible-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ kind: 'ok', msg: 'Backup downloaded.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateImportedState(parsed);
      if (!validated) {
        setFeedback({ kind: 'err', msg: 'Invalid backup file format.' });
      } else {
        importState(validated);
        setFeedback({
          kind: 'ok',
          msg: `Imported ${Object.keys(validated.readChapters).length} read chapters and ${validated.plans.length} plan(s).`,
        });
      }
    } catch {
      setFeedback({ kind: 'err', msg: 'Could not read JSON backup file.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="settings-modal-title" className="section-title">
              Settings & Backup
            </h2>
            <p className="section-sub">Customize daily goals, online reader, and data backups.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleSaveGoals} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label className="field">
                <span className="field-label">Daily Chapter Goal</span>
                <input
                  type="number"
                  min={1}
                  max={150}
                  className="input tabular"
                  value={chaptersGoal}
                  onChange={(e) => setChaptersGoal(Number(e.target.value) || 1)}
                />
              </label>

              <label className="field">
                <span className="field-label">Daily Minutes Goal</span>
                <input
                  type="number"
                  min={1}
                  max={300}
                  className="input tabular"
                  value={minutesGoal}
                  onChange={(e) => setMinutesGoal(Number(e.target.value) || 1)}
                />
              </label>
            </div>

            <div className="field">
              <span className="field-label">Online Bible Translation</span>
              <div className="chip-row">
                {TRANSLATIONS.map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    className={`chip ${state.translation === tr ? 'active' : ''}`}
                    onClick={() => setTranslation(tr)}
                  >
                    {tr}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
              Save Goals
            </button>
          </form>

          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '4px 0' }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="field-label">Portability & Backup</div>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
              Your progress and chunked plans are saved automatically in your browser. Export a JSON
              file anytime to move devices or keep a spare copy.
            </p>
            <div className="chip-row">
              <button type="button" className="btn btn-sm" onClick={handleExport}>
                <Download size={15} />
                Download Backup (.json)
              </button>

              <button
                type="button"
                className="btn btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} />
                Import Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={handleImportFile}
              />
            </div>
          </div>

          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '4px 0' }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="field-label">Reset Progress</div>
            {!confirmReset ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={15} />
                Reset All Data
              </button>
            ) : (
              <div className="chip-row">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    resetAllData();
                    setConfirmReset(false);
                    setFeedback({ kind: 'ok', msg: 'All reading history and plans cleared.' });
                  }}
                >
                  Confirm Clear Everything
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`status-badge ${feedback.kind === 'ok' ? 'sage' : 'gold'}`}
              style={{ width: '100%' }}
            >
              {feedback.msg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
