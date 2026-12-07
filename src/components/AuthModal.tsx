import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useTracker } from '../context/TrackerContext';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const {
    state,
    user,
    syncStatus,
    syncError,
    lastSyncedAt,
    registerAccount,
    loginAccount,
    logoutAccount,
    logoutAllDevices,
    changePassword,
    syncNow,
  } = useTracker();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Change password fields
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setCurrentPwd('');
    setNewPwd('');
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const localChaptersCount = Object.keys(state.readChapters).length;
  const localPlansCount = state.plans.length;
  const emailLower = email.trim().toLowerCase();
  const localPart = emailLower.split('@')[0] ?? '';
  const hasMinLen = password.length >= 10;
  const avoidsEmail =
    password.length === 0 ||
    (password.toLowerCase() !== emailLower &&
      (localPart.length < 4 || !password.toLowerCase().includes(localPart)));

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        await registerAccount({ email, password, displayName });
        setPassword('');
        onClose();
      } else {
        await loginAccount({ email, password });
        setPassword('');
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      await changePassword({ currentPassword: currentPwd, newPassword: newPwd });
      setCurrentPwd('');
      setNewPwd('');
      setSuccessMsg('Password updated and other devices signed out.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async (allDevices: boolean) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (allDevices) {
        await logoutAllDevices();
      } else {
        await logoutAccount();
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign out.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" className="section-title">
              {user ? 'Account & Cloud Sync' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </h2>
            <p className="section-sub">
              {user
                ? 'Your reading progress, daily goals, and chunk plans sync securely.'
                : 'Save and sync your Bible progress across devices.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close account dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {!user ? (
            <>
              <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr' }} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  className={`seg-btn ${mode === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={`seg-btn ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                  }}
                >
                  Create Account
                </button>
              </div>

              {mode === 'register' && (localChaptersCount > 0 || localPlansCount > 0) && (
                <div className="status-badge sage" style={{ width: '100%' }}>
                  <Cloud size={14} />
                  Your current local progress ({localChaptersCount} ch, {localPlansCount} plan)
                  will be saved to your new account.
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="auth-form">
                <label className="field">
                  <span className="field-label">Email</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    className="input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>

                {mode === 'register' && (
                  <label className="field">
                    <span className="field-label">Display Name (optional)</span>
                    <input
                      type="text"
                      maxLength={60}
                      autoComplete="name"
                      className="input"
                      placeholder="Reader name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </label>
                )}

                <label className="field">
                  <span className="field-label">Password</span>
                  <div className="password-input-wrap">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'register' ? 10 : 1}
                      maxLength={128}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      className="input password-input"
                      placeholder={
                        mode === 'register' ? 'At least 10 characters' : 'Enter your password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="password-eye-btn"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                {mode === 'register' && (
                  <div className="security-box">
                    <div className="security-check-row">
                      <Check
                        size={14}
                        color={hasMinLen ? 'var(--accent)' : 'var(--ink-subtle)'}
                      />
                      <span style={{ color: hasMinLen ? 'var(--ink)' : 'var(--ink-muted)' }}>
                        At least 10 characters
                      </span>
                    </div>
                    <div className="security-check-row">
                      <Check
                        size={14}
                        color={avoidsEmail ? 'var(--accent)' : 'var(--danger)'}
                      />
                      <span style={{ color: avoidsEmail ? 'var(--ink)' : 'var(--danger)' }}>
                        Does not contain your email address
                      </span>
                    </div>
                    <div className="security-note">
                      <ShieldCheck size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        Passwords are hashed with salted <strong>scrypt</strong> and checked
                        against known data breaches via <strong>k-anonymity</strong> (your
                        password never leaves in plaintext).
                      </span>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="alert-banner error" role="alert">
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  style={{ width: '100%' }}
                >
                  {submitting
                    ? mode === 'register'
                      ? 'Creating Account & Checking Password...'
                      : 'Signing In...'
                    : mode === 'register'
                      ? 'Create Account'
                      : 'Sign In'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{user.displayName}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>{user.email}</div>
                  </div>
                  <span
                    className={`status-badge ${
                      syncStatus === 'error'
                        ? 'gold'
                        : syncStatus === 'synced'
                          ? 'sage'
                          : 'muted'
                    }`}
                  >
                    {syncStatus === 'error' ? <CloudOff size={14} /> : <Cloud size={14} />}
                    {syncStatus === 'synced'
                      ? 'Synced'
                      : syncStatus === 'saving'
                        ? 'Saving...'
                        : syncStatus === 'loading'
                          ? 'Loading...'
                          : syncStatus === 'error'
                            ? 'Sync Error'
                            : 'Local'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    {lastSyncedAt
                      ? `Last saved: ${new Date(lastSyncedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : 'Sync active'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => void syncNow()}
                    disabled={syncStatus === 'saving'}
                  >
                    <RefreshCw size={13} />
                    Sync Now
                  </button>
                </div>

                {syncError && (
                  <div className="alert-banner error" role="alert">
                    <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                    <span>{syncError}</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleChangePassword} className="auth-form">
                <div className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={13} /> Change Password
                </div>

                <label className="field">
                  <span className="field-label">Current Password</span>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    className="input"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                  />
                </label>

                <label className="field">
                  <span className="field-label">New Password (10+ chars, leak-checked)</span>
                  <div className="password-input-wrap">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={10}
                      maxLength={128}
                      autoComplete="new-password"
                      className="input password-input"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                    />
                    <button
                      type="button"
                      className="password-eye-btn"
                      onClick={() => setShowNewPwd((v) => !v)}
                      aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                    >
                      {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                {errorMsg && (
                  <div className="alert-banner error" role="alert">
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="status-badge sage" style={{ width: '100%' }}>
                    <Check size={14} />
                    {successMsg}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-sm"
                  disabled={submitting}
                  style={{ alignSelf: 'flex-start' }}
                >
                  Update Password
                </button>
              </form>

              <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '2px 0' }} />

              <div className="chip-row" style={{ justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={submitting}
                  onClick={() => void handleLogout(false)}
                >
                  <LogOut size={14} />
                  Sign Out
                </button>

                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={submitting}
                  onClick={() => void handleLogout(true)}
                >
                  Sign Out All Devices
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
