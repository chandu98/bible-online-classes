# Bible Online Classes

A small, self-contained Bible-study platform:

- Accounts with **single-device login** (signing in anywhere else automatically signs out the previous device)
- **Live online classes** via an embedded free Jitsi room (no accounts required to join)
- **Recorded classes** — admin uploads MP4/WEBM; students stream with range-request support
- **PDFs** — admin uploads study notes, students read or download
- **Exams & results** — multiple-choice exams with timer, per-student results, admin sees all results

Stack: Node.js 18+ · Express · SQLite (`better-sqlite3`) · plain HTML/CSS/JS · Jitsi Meet (external).

---

## Run locally

```bash
npm install
npm start
```

Visit [http://localhost:3000](http://localhost:3000). Default admin: `admin` / `admin123` (change it immediately from the Admin page).

Data is written to `./data/` (SQLite DB, uploaded videos, uploaded PDFs). Add `data/` to any backup you care about.

### Environment variables

| Var | Default | Purpose |
|-----|---------|---------|
| `PORT` | `3000` | HTTP port |
| `DATA_DIR` | `./data` | Where the SQLite file and uploads live |
| `ADMIN_USERNAME` | `admin` | Initial admin username (only used on first boot) |
| `ADMIN_PASSWORD` | `admin123` | Initial admin password (only used on first boot) |
| `NODE_ENV` | — | Set to `production` on the server (enables secure cookies) |

---

## Deploy to Render.com (free, open-source friendly)

This repo ships with a `Dockerfile` and `render.yaml`.

1. Push this repo to GitHub.
2. Go to [https://dashboard.render.com/blueprints](https://dashboard.render.com/blueprints) → **New Blueprint** → point it at your repo.
3. Render reads `render.yaml`, provisions a free web service, and generates a random `ADMIN_PASSWORD` you can read in the service → Environment tab.
4. First deploy takes ~5 minutes (native build of `better-sqlite3`). After it's up, open the URL and sign in as `admin`.

> **Important — free plan limitation.** Render's free plan does **not** support persistent disks, so the SQLite database and any uploaded videos/PDFs are **wiped on every redeploy and container restart**. The free plan also sleeps when idle, which triggers restarts.
>
> To make data survive, open `render.yaml` and (a) change `plan: free` to `plan: starter`, and (b) uncomment the `disk:` block. Then push the change and Render will attach a 1 GB persistent volume at `/data`. Starter is $7/mo and also stays always-on.
>
> If you want free *and* persistent, use Fly.io instead (see below) — Fly's free allowance includes small persistent volumes.

### Deploy to Fly.io / Railway

The Dockerfile is portable. For Fly:

```bash
fly launch --no-deploy        # answer yes to using the existing Dockerfile
fly volumes create data --size 1
# then add [[mounts]] source="data" destination="/data" in fly.toml
fly deploy
```

### Self-host with Docker

```bash
docker build -t bible-classes .
docker run -d --name bible-classes \
  -p 3000:3000 \
  -v $PWD/data:/data \
  -e ADMIN_PASSWORD='change-me' \
  bible-classes
```

---

## Notes on single-device auth

Each successful login writes a fresh random token to the user's row and sets it as the session cookie. The server validates each request by matching the cookie against the DB column. Logging in on a second device **overwrites** that column, so the first device's cookie stops being accepted on its next request and the user is bounced to the login page with a notice.

Admins can also force-sign-out any user from the Admin page.

## Notes on live classes & recordings

Live video uses [Jitsi Meet](https://meet.jit.si/) as a hosted free component — no accounts needed and no self-hosted media server to operate. Jitsi does not record for you by default, so after each class the admin uploads the recorded file (e.g. from OBS, phone screen recording, or Jitsi's own Jibri if self-hosted) under the class; it then shows up in **Recorded Classes** and the live class is marked `ended`.
