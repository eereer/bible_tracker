# Deploying Selah Bible Tracker on Hetzner

This app includes a built-in Node 24 + SQLite backend with salted `scrypt` password hashing, Have I Been Pwned k-anonymity password leak checking, and automatic progress sync.

## 1. Copy the project to your Hetzner server

```bash
rsync -av --exclude node_modules --exclude dist --exclude dist-server --exclude '/data' ./ root@YOUR_SERVER_IP:/opt/bible-tracker
cd /opt/bible-tracker
```

## 2. Create `.env` with a strong server-side pepper

```bash
cp .env.example .env
sed -i "s|replace-with-openssl-rand-hex-32|$(openssl rand -hex 32)|" .env
# Optional: set your public origin
# echo "ALLOWED_ORIGIN=https://bible.yourdomain.com" >> .env
```

> Keep `.env` secret and backed up! Changing `PASSWORD_PEPPER` invalidates existing password hashes.

## 3. Start with Docker Compose

```bash
docker compose up -d --build
```

The container listens only on `127.0.0.1:3000` and persists the SQLite database inside the `bible_tracker_data` volume at `/data/bible-tracker.db`.

## 4. Put Caddy (automatic HTTPS) in front of it

In `/etc/caddy/Caddyfile`:

```caddyfile
bible.yourdomain.com {
    reverse_proxy 127.0.0.1:3000
}
```

Reload Caddy:

```bash
sudo systemctl reload caddy
```

*(If testing over plain `http://YOUR_SERVER_IP` without HTTPS, set `COOKIE_SECURE=false` in `.env` so browsers accept the session cookie—switch back to `true` as soon as HTTPS is enabled.)*

## 5. Backing up the SQLite database

Create a safe consistent snapshot using SQLite's `.backup` or copy while stopped:

```bash
docker exec selah-bible-tracker node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('/data/bible-tracker.db'); db.exec(\"VACUUM INTO '/data/backup.db'\");"
docker cp selah-bible-tracker:/data/backup.db ./bible-tracker-backup.db
```
