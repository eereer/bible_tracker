import path from 'node:path';
import { createAppServer } from './app.js';
import { openDatabase, TrackerRepository } from './db.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';
const dbPath = process.env.DB_PATH ?? path.resolve(process.cwd(), 'data', 'bible-tracker.db');
const pepper = process.env.PASSWORD_PEPPER || undefined;
const hibpEnabled = process.env.HIBP_CHECK_ENABLED !== 'false';
const trustProxy = process.env.TRUST_PROXY === 'true';
const cookieSecure = process.env.COOKIE_SECURE === 'true';
const allowedOrigin = process.env.ALLOWED_ORIGIN || undefined;
const staticDir = path.resolve(process.cwd(), 'dist');

const db = openDatabase(dbPath);
const repo = new TrackerRepository(db);
repo.purgeExpiredSessions(new Date().toISOString());

const cleanupTimer = setInterval(() => {
  try {
    repo.purgeExpiredSessions(new Date().toISOString());
  } catch {
    // Ignore periodic cleanup errors
  }
}, 60 * 60 * 1000);
cleanupTimer.unref();

const server = createAppServer({
  db,
  pepper,
  hibpEnabled,
  staticDir,
  trustProxy,
  cookieSecure,
  allowedOrigin,
});

server.listen(port, host, () => {
  console.log(
    `Selah Bible Tracker server listening on http://${host}:${port} (HIBP breach check: ${
      hibpEnabled ? 'enabled' : 'disabled'
    })`
  );
});

const shutdown = () => {
  clearInterval(cleanupTimer);
  server.close(() => {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
