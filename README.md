# Selah — Bible Tracker Online

![Vibecoded](https://img.shields.io/badge/status-vibecoded-blueviolet)

> **Note:** This project is **vibecoded** (built interactively with AI assistance).

A web app for tracking Bible reading progress, planning custom reading chunks, hitting daily reading goals, and syncing progress across devices.

## Features

- **Daily Goals & Momentum:** Daily chapter/minute goal ring, streaks, 14-day activity strip, and quick logging.
- **Book & Chapter Chunk Planner:** Split any books or chapter ranges by chapters/session, target days, or estimated reading minutes (`Canonical`, `OT + NT Paired`, or `Shortest First`), plus live preview, Markdown export, and direct split/merge/catch-up tools.
- **Completed Books Overview & Progress Bars:** Progress bars for the whole Bible (`1,189` chapters), Old/New Testaments, 10 canonical sections, and all 66 books with a completed-books showcase and range-selectable chapter modal.
- **Accounts & Cloud Sync:** Optional account sign-in/registration backed by SQLite (`node:sqlite`), salted `scrypt` password hashing, Have I Been Pwned k-anonymity password breach checks, and `HttpOnly` SHA-256-hashed sessions.

## Local Development

```bash
npm install

# Terminal 1: API + SQLite backend (port 3001)
npm run dev:server

# Terminal 2: Vite frontend (port 5173, proxies /api to :3001)
npm run dev
```

## Tests & Build

```bash
npm test
npm run typecheck
npm run build
```

## Deployment

See [DEPLOY_HETZNER.md](./DEPLOY_HETZNER.md) for Docker Compose + Caddy setup.
