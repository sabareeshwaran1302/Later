# Later

[![CI](https://github.com/sabareeshwaran1302/Later/actions/workflows/ci.yml/badge.svg)](https://github.com/sabareeshwaran1302/Later/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f5d50.svg)](LICENSE)

Later watches scholarship, internship and college notice pages. It finds each new
notice, lets you confirm the last date, and reminds you 7 days and 1 day before
it closes.

Most site monitors compare the full page text and tell you "something changed".
Later only looks at the notice list you choose. Each link in that list is one
notice, so a new scholarship appears as a title, link and last date, not as a
diff.

## Live app

The app is deployed as a single Node service with a managed Postgres database.

https://later-watch.onrender.com

> The free Render instance sleeps after a period without traffic. A GitHub
> Actions job pings the health endpoint every 5 minutes to keep it awake. After
> a new deploy, the first request can still take up to a minute.
>
> Email delivery is in log mode on this free instance. In-app alerts still work.

## What it does

- **Watches a list, not a page.** You paste a page URL, Later shows the link
  groups it found, and you pick the list with the notices.
- **Ignores noise.** Visitor counters, ads, reordering and tracking parameters
  do not create alerts. Only new or removed notices do.
- **One check for shared pages.** If five students follow the same page, the
  worker checks it once and saves the result for all of them.
- **Keywords per follower.** A watch can match words such as `scholarship`,
  `internship` or `second year`. An empty keyword list means every notice.
- **Deadline help.** Dates near words like "last date", "apply by" or "closes"
  are shown as suggestions. You confirm the date before reminders start.
- **Reminders and retries.** Emails go out for new notices and for confirmed
  deadlines at 7 days and 1 day. A failed send is kept and tried again.
- **A broken page is not a silent failure.** If a page stops returning the
  selected list, the watch is marked "Needs attention" and old notices stay on
  your board.
- **Live dashboard.** New notices, removals and status changes appear without a
  refresh, using Server-Sent Events.
- **Public pages.** Pages added by any student are listed so others can follow
  them in one click.

## How it works

1. You paste a public notice page link.
2. Later fetches the page and suggests the sections that look like notice lists.
3. You pick one section and optional keywords. The notices already on the page
   become the starting point; no alerts are sent for them.
4. The worker checks the page on its interval (15 minutes to once a day).
5. Each link in the selected section becomes an item with a cleaned title, full
   URL and a SHA-256 fingerprint.
6. An unknown fingerprint is a new notice. A missing fingerprint is marked
   removed.
7. New notices that match a follower's keywords create an alert row and an
   email. The unique key on `(user_id, item_id, type)` stops duplicate alerts.
8. If the section returns zero links where it had notices before, or the
   selector is missing, Later records a fault instead of removing everything.
9. You move notices between **New**, **Saved**, **Applied** and **Ignored** on
   the board, and confirm the last date.
10. A minute-by-minute sweep creates 7-day and 1-day reminders for confirmed
    deadlines on New and Saved notices.

Checks are periodic, not instant. A new notice can take up to one interval to
appear.

## Architecture

```mermaid
flowchart LR
  B[React dashboard] <-->|JSON + SSE| A[Express API]
  A <--> D[(PostgreSQL)]
  W[Monitoring worker] <--> D
  W -->|fetch| P[Public notice page]
  W -->|send alerts and reminders| M[Email service]
  D -->|LISTEN / NOTIFY| A
```

The API and worker are separate processes. They share one database. When the
worker saves a check, it emits a PostgreSQL `NOTIFY`. The API listens on the
same channel and pushes the event to the right students over SSE. This keeps
live updates working when API and worker run on different machines.

For deployment, `RUN_WORKER=true` starts the worker loop inside the web service.
That keeps the project on one free instance. Locally, both run separately.

### Stack

| Part | Choice |
| --- | --- |
| Frontend | React 18, TypeScript, Tailwind CSS, Vite |
| Backend | Node.js 20+, Express 5, TypeScript (run with `tsx`) |
| Database | PostgreSQL |
| Parsing | Cheerio |
| Scheduling | `node-cron`, minute-by-minute due-page sweep |
| Live updates | Server-Sent Events over PostgreSQL `LISTEN` / `NOTIFY` |
| Email | Nodemailer (SMTP or console JSON transport) |
| Auth | Email + password, bcrypt hashing, JWT sessions |
| Tests | Vitest, Supertest, real PostgreSQL test database |

## Project layout

```
Later/
├── demo/notices.html        # editable test notice page
├── server/
│   ├── migrations/          # SQL migrations
│   ├── src/
│   │   ├── routes/          # auth, settings, pages, watches, items, stream
│   │   ├── services/        # fetch safety, extraction, monitor, alerts, ...
│   │   ├── app.ts           # Express app
│   │   ├── index.ts         # API server entry
│   │   └── worker.ts        # background worker entry
│   └── tests/               # Vitest tests
├── web/
│   └── src/                 # React pages and components
├── render.yaml              # Render blueprint (web service)
├── docker-compose.yml       # local Postgres
└── .env.example
```

## API

All routes are under `/api`. Private routes need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create an account, returns a token |
| POST | `/auth/login` | Log in |
| GET | `/auth/me` | Current user |
| GET | `/settings` | Read email preference |
| PATCH | `/settings` | Turn email alerts on or off |
| POST | `/pages/preview` | Fetch a URL and list candidate notice sections |
| GET | `/pages` | Public page list with follower count |
| POST | `/pages/:id/follow` | Follow an existing page |
| GET | `/watches` | List watches with status, counts and last check |
| POST | `/watches` | Start a watch from `{ url, selector }` or `{ pageId }` |
| PATCH | `/watches/:id` | Pause, resume, change keywords or interval |
| DELETE | `/watches/:id` | Remove a watch (page is removed when no followers remain) |
| POST | `/watches/:id/check` | Check this page now (rate limited) |
| GET | `/items` | Notices on your board, optional `state` and `keyword` filters |
| PATCH | `/items/:id` | Set `state` and/or confirm `deadline` |
| GET | `/stream?token=...` | SSE stream for live updates |
| GET | `/health` | Health check |

Errors look like `{ "error": "message" }`.

## Database

Migrations live in `server/migrations` and run automatically at API and worker
startup.

| Table | What it holds |
| --- | --- |
| `users` | Name, unique email, password hash, email alert preference |
| `pages` | Watched page URL, CSS selector, interval, next check, status, lock |
| `watches` | One row per user per page, with keywords and paused flag |
| `items` | Notices found on a page: title, link, fingerprint, deadline hint, removed time |
| `user_items` | Per-user board state and confirmed deadline |
| `alerts` | New-notice and reminder log, plus send attempts for retries |
| `checks` | Recent check results for status messages |
| `schema_migrations` | Applied migration names |

`pages` is unique on `(url, selector)`, `watches` on `(user_id, page_id)`,
`items` on `(page_id, fingerprint)`, and `alerts` on
`(user_id, item_id, type)`. Those keys are what make shared pages, duplicate
notice detection and one-time alerts safe.

## Local setup

Requirements: Node.js 20 or newer, npm, and PostgreSQL 14+ (Docker Compose is
the easiest way to get it).

```bash
git clone https://github.com/sabareeshwaran1302/Later.git
cd Later
npm install
cp .env.example .env
```

Start Postgres and update `.env`:

```bash
docker compose up -d
```

The default `DATABASE_URL` in `.env.example` matches the Compose service:

```
DATABASE_URL=postgresql://later:later@127.0.0.1:5432/later
JWT_SECRET=replace-this-with-a-long-random-string
APP_URL=http://localhost:5173
```

Create the tables and start the three dev processes:

```bash
npm run migrate
npm run dev
```

`npm run dev` starts the API on `http://127.0.0.1:4000`, the worker, and the
React dashboard on `http://127.0.0.1:5173`. They can also be started alone with
`npm run dev:server`, `npm run dev:worker` and `npm run dev:web`.

### Trying it with the demo page

A small editable notice page is included at `demo/notices.html` and served at
`/demo/notices.html` by the API.

1. Set `ALLOW_PRIVATE_HOSTS=true` in `.env` for local testing only, then restart
   the API.
2. Open `http://127.0.0.1:5173`, register, and go to **Add watch**.
3. Enter `http://127.0.0.1:4000/demo/notices.html` and pick the list found under
   "Notices".
4. Edit `demo/notices.html`: add a new `<li>` with a link, or change the
   visitor number.
5. Press **Check now** on the My watches page. A new notice appears on the
   board and fires an alert email; a counter change does nothing.

Keep `ALLOW_PRIVATE_HOSTS=false` on any public deployment. It exists only so the
local demo page can be fetched.

### Email in development

`EMAIL_TRANSPORT=json` logs each email subject and recipient to the console
instead of sending it. To send real mail, set:

```
EMAIL_TRANSPORT=smtp
EMAIL_FROM=Later <you@yourdomain>
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
```

## Tests and checks

The server tests use a real PostgreSQL database, not mocks. Create a separate
database first:

```bash
createdb later_test
TEST_DATABASE_URL=postgresql://later:later@127.0.0.1:5432/later_test npm test
npm run typecheck
npm run build
```

The suite has 58 tests covering:

- deadline parsing and rejection of impossible dates
- notice extraction, tracking parameter cleanup, fingerprints and ordering
- URL safety: loopback/private block, DNS results, redirects, robots.txt
- monitor checks: new, removed, reorder, counter change, fetch errors, layout
  faults, shared pages, keyword filters and page locks
- alerts, failed email retries and reminder de-duplication
- scheduler due pages and paused watches
- auth, settings, preview, watch routes, board updates and public pages
- live SSE delivery through PostgreSQL `NOTIFY`

A test notice HTTP server is started inside the tests, so the network is not
needed.

## Security notes

The server fetches URLs typed by users, so fetching is locked down:

- only `http:` and `https:` links; no credentials in URLs
- hostnames are resolved with DNS and every address is checked; loopback,
  private, link-local, carrier-grade NAT, multicast and reserved ranges are
  rejected (including IPv4-mapped IPv6)
- redirects are checked again at every hop, up to five hops
- requests time out, responses are capped at 2 MB, and only HTML is accepted
- checks respect `robots.txt` for the `LaterBot` user agent
- auth, preview and manual-check routes are rate limited
- passwords are hashed with bcrypt; JWT secret must be set in production
- the app only reads public pages and never asks for a portal password

## Limitations

- Pages that load notices with JavaScript are not supported. The server reads
  the HTML it receives.
- PDF notices are not parsed; only HTML link lists.
- A changed title or link counts as a new notice, by design. A small edit on the
  notice page can create a new item.
- Deadline text is a suggestion. Always confirm the date on the board.
- Free hosting sleeps without traffic. The included keep-awake workflow pings
  the app every 5 minutes and waits up to 4 minutes for it to wake (a red
  "Keep awake" run now means the service never answered at all - check the
  Render dashboard); for stricter checks, use an always-on instance.

## Possible next steps

- Read deadlines from PDF notices.
- Render JavaScript notice pages with Playwright for pages that allow it.
- Add Telegram or browser notifications beside email.

## License

MIT. See [LICENSE](LICENSE).
