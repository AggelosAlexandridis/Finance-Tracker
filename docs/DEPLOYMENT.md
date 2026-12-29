# Deployment

Running Tracker in production, with Docker or directly on a machine. Back to the [README](../README.md).

The hostnames and the registry below are the ones this project uses. Replace them with your own, in `docker-compose.yml`, `.env`, the `tag` scripts and the `VITE_API_URL` build arg.

## Deploying with Docker (production)

There are two images:

| Image | What | Port in compose |
|---|---|---|
| `registry.xenstack.dev/tracker-app` | the built app, served by nginx | 3010 → `tracker.xenstack.dev` |
| `registry.xenstack.dev/tracker-server` | the API (Fastify + Prisma + SQLite); database in the `tracker-data` volume | 3011 → `api.tracker.xenstack.dev` |

The app calls the API on its own host: `VITE_API_URL` is baked in at build time (default `https://api.tracker.xenstack.dev`, a build arg in `app/Dockerfile`), and the server allows the site's origin with `CORS_ORIGINS` (set in `.env`, e.g. `https://tracker.xenstack.dev`). Local `pnpm build` / `pnpm start` are unaffected (the app calls `/api` on the same host).

**Build and push** (on your machine, logged in to the registry):

```bash
pnpm run tag              # both images; or: pnpm -C server run tag, or yarn tag in app/
```

Each image is tagged `latest` and the git commit (or a timestamp while the folder isn't a git repo).

**On the server**: copy `docker-compose.yml` and `.env.example` (as `.env`, with your username and password filled in), then

```bash
docker compose pull && docker compose up -d
```

The server applies database migrations on start. In Nginx Proxy Manager add two proxy hosts with SSL:
`tracker.xenstack.dev → http://<server-ip>:3010` and `api.tracker.xenstack.dev → http://<server-ip>:3011`.
Docker publishes ports past ufw, so block 3010/3011 from the internet with the Hetzner Cloud Firewall.

**Moving your current data in** (either way):

- In the app: Settings → Export backup here, then Settings → Import backup on the new site. (The version history starts fresh.)
- Or copy the database with its history: `pnpm backup` here, then on the server
  ```bash
  docker compose stop server
  docker compose cp app-<date>.db server:/app/data/app.db
  docker compose run --rm --user root --entrypoint chown server node:node /app/data/app.db
  docker compose start server
  ```

**Backups** (written into the volume, under `/app/data/backups`):

```bash
docker compose exec server node scripts/backup.ts
docker compose cp server:/app/data/backups ./tracker-backups   # copy them off the container
```

**Updating**: `pnpm run tag` here, then `docker compose pull && docker compose up -d` on the server.

## Accounts and sign-in

`ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env` create the first account on the first start. After that they do nothing: accounts live in the database.

- **Adding people**: Settings → People (admin only). There is no public sign-up. The admin can also set someone a new password or delete an account with all its plans.
- **Privacy**: everyone only gets their own plans, and the admin can't open other people's in the app. The database isn't encrypted, so whoever runs the server could read it there.
- **Remember me** (ticked by default) keeps you signed in for 30 days after you last use the app on that device; otherwise 12 hours without use.
- Sign-in sets an HttpOnly, `SameSite=Lax` cookie (`Secure` over https) on the API host; the database stores only a SHA-256 of its token.
- 10 login attempts per 15 minutes per IP (the IP is the one Nginx Proxy Manager adds to `X-Forwarded-For`; the server believes it only from a private or local address, so the proxy must reach it over one, and keep the ports firewalled).
- If the session ends while you're editing, the sign-in screen appears and your unsaved edits are sent after you sign in again.
- Tabs share one sign-in. If another tab signs in as someone else, the older tab is refused, so plans can't end up in the wrong account.
- Settings → Account: change password (signs out your other devices), **Sign out** (also forgets the copy cached in that browser) and **Sign out everywhere**.
- Forgot the admin password: `docker compose exec server node scripts/user.ts password <username>` prints a new one.

The site (`tracker.`) and the API (`api.tracker.`) are on the same site (`xenstack.dev`), so the cookie works across them; the server allows the site's origin with credentials (`CORS_ORIGINS`).

## Without Docker

### systemd (`/etc/systemd/system/tracker.service`)

```ini
[Unit]
Description=Tracker
After=network.target

[Service]
WorkingDirectory=/path/to/tracker/server
ExecStartPre=/path/to/tracker/server/node_modules/.bin/prisma migrate deploy
ExecStartPre=/path/to/tracker/server/node_modules/.bin/prisma generate
ExecStart=/usr/bin/node server.ts
Environment=PORT=3001
Restart=always
User=your-user

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now tracker
```

### Nginx Proxy Manager

Add a proxy host that forwards to this machine on port 3001.

- If Nginx Proxy Manager runs in Docker, it can't reach `127.0.0.1` on the host. Start the server with `HOST=0.0.0.0` (or the Docker bridge IP, e.g. `HOST=172.17.0.1`) and forward to the host's IP, and keep port 3001 closed to the outside with your firewall.
- Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` for the first start (e.g. `Environment=ADMIN_PASSWORD=…` in the systemd unit), or read the generated password in the log.
- Turn on SSL (Let's Encrypt) if it's reachable from the internet.
