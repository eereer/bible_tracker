import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface SafeUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface UserAuthRecord extends SafeUser {
  passwordHash: string;
}

export interface SessionWithUser {
  sessionId: string;
  expiresAt: string;
  user: SafeUser;
}

export interface UserProgressRecord {
  stateJson: string;
  updatedAt: string;
}

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS user_progress (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  return db;
}

export class TrackerRepository {
  constructor(private readonly db: DatabaseSync) {}

  createUser(params: {
    id: string;
    email: string;
    displayName: string;
    passwordHash: string;
    createdAt: string;
  }): SafeUser {
    const stmt = this.db.prepare(
      `INSERT INTO users (id, email, display_name, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    stmt.run(params.id, params.email, params.displayName, params.passwordHash, params.createdAt);
    return {
      id: params.id,
      email: params.email,
      displayName: params.displayName,
      createdAt: params.createdAt,
    };
  }

  findUserAuthByEmail(email: string): UserAuthRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, email, display_name, password_hash, created_at
         FROM users
         WHERE email = ?`
      )
      .get(email) as
      | {
          id: string;
          email: string;
          display_name: string;
          password_hash: string;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
    };
  }

  findUserById(id: string): SafeUser | null {
    const row = this.db
      .prepare(
        `SELECT id, email, display_name, created_at
         FROM users
         WHERE id = ?`
      )
      .get(id) as
      | {
          id: string;
          email: string;
          display_name: string;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      createdAt: row.created_at,
    };
  }

  updateUserPassword(userId: string, newPasswordHash: string): void {
    this.db
      .prepare(`UPDATE users SET password_hash = ? WHERE id = ?`)
      .run(newPasswordHash, userId);
  }

  createSession(params: {
    id: string;
    userId: string;
    tokenHash: string;
    createdAt: string;
    expiresAt: string;
    userAgent: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, last_seen_at, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.id,
        params.userId,
        params.tokenHash,
        params.createdAt,
        params.expiresAt,
        params.createdAt,
        params.userAgent
      );
  }

  findSessionWithUser(tokenHash: string, nowIso: string): SessionWithUser | null {
    const row = this.db
      .prepare(
        `SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.email, u.display_name, u.created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          session_id: string;
          expires_at: string;
          user_id: string;
          email: string;
          display_name: string;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    if (row.expires_at <= nowIso) {
      this.deleteSessionByTokenHash(tokenHash);
      return null;
    }

    return {
      sessionId: row.session_id,
      expiresAt: row.expires_at,
      user: {
        id: row.user_id,
        email: row.email,
        displayName: row.display_name,
        createdAt: row.created_at,
      },
    };
  }

  touchSession(sessionId: string, nowIso: string): void {
    this.db
      .prepare(`UPDATE sessions SET last_seen_at = ? WHERE id = ?`)
      .run(nowIso, sessionId);
  }

  deleteSessionByTokenHash(tokenHash: string): void {
    this.db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
  }

  deleteOtherUserSessions(userId: string, keepSessionId: string): void {
    this.db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND id != ?`)
      .run(userId, keepSessionId);
  }

  deleteAllUserSessions(userId: string): void {
    this.db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
  }

  purgeExpiredSessions(nowIso: string): void {
    this.db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).run(nowIso);
  }

  getUserProgress(userId: string): UserProgressRecord | null {
    const row = this.db
      .prepare(`SELECT state_json, updated_at FROM user_progress WHERE user_id = ?`)
      .get(userId) as { state_json: string; updated_at: string } | undefined;
    if (!row) return null;
    return {
      stateJson: row.state_json,
      updatedAt: row.updated_at,
    };
  }

  upsertUserProgress(userId: string, stateJson: string, updatedAt: string): void {
    this.db
      .prepare(
        `INSERT INTO user_progress (user_id, state_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`
      )
      .run(userId, stateJson, updatedAt);
  }
}
