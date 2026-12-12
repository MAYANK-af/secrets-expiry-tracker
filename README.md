# Keywatch — Secrets Expiry Tracker

A MERN application that tracks the expiry of API keys, TLS certificates, tokens and database passwords, so teams never get caught out by a credential that silently expired. It computes a live status for every secret (Expired, Critical, Warning, Healthy), surfaces what needs attention first, and sends email alerts before anything lapses.

## Why metadata only

**This tracker never stores the actual secret value — only metadata about it** (name, type, owner, environment, expiry date, where it's used, notes). This is a deliberate security decision, not an oversight: a database of live API keys and passwords is a serious liability if it's ever breached, leaked, or simply over-permissioned. Teams already have a secrets manager (Vault, AWS Secrets Manager, etc.) for the values themselves — this tool answers a different question: *"what is about to expire, and who owns it?"*

## Features

- **Dashboard** — expiry health broken down by status, plus an "expiring soon" list for anything due in the next 30 days
- **Secrets list** — filterable by status, owner, environment and type, sorted by expiry date
- **Add / edit secrets** — client-side and server-side validation, with duplicate detection (same name + environment is rejected)
- **Renew** — bump a secret's expiry date without recreating it
- **Delete** — with a confirmation step
- **Daily email alerts** — automatically notifies when a secret crosses the 30, 7, or 1-day threshold, and never sends the same alert twice

### Expiry status rules

Status is computed live from the number of whole days between today and the expiry date — it is never stored in the database.

| Days left   | Status   |
|-------------|----------|
| 0 or less   | Expired  |
| 1 to 7      | Critical |
| 8 to 30     | Warning  |
| 31 or more  | Healthy  |

**Design decision:** a secret is treated as Expired on its expiry date itself, not the day after. Credentials typically stop working at or before the end of that day, so flagging it early is the safer default. This is covered by dedicated boundary tests (see Testing below).

## Tech stack

- **MongoDB** (Atlas) — metadata storage, with a unique index on `name + environment`
- **Express + Node.js** — REST API, validation, error handling
- **React (Vite)** — frontend, with React Router and Axios
- **node-cron** — daily scheduled job to check for expiring secrets
- **Nodemailer** — email alerts (Ethereal for local/dev testing, real SMTP in production)
- **Jest + Supertest + mongodb-memory-server** — backend tests that never touch a real database

### Folder structure

```
secrets-expiry-tracker/
├── server/
│   ├── src/
│   │   ├── config/          # database connection
│   │   ├── models/          # Secret schema
│   │   ├── controllers/     # thin request/response handlers
│   │   ├── services/        # business logic (filtering, status, CRUD)
│   │   ├── routes/          # API route definitions
│   │   ├── middleware/      # validation, async error wrapper, error handler
│   │   ├── utils/           # pure status-calculation logic
│   │   ├── jobs/            # daily cron job + one-shot runner
│   │   └── tests/           # Jest + Supertest suites
│   ├── app.js
│   ├── server.js
│   ├── .env.example
│   └── package.json
├── client/                  # React (Vite) frontend
│   ├── src/
│   └── package.json
├── docs/
│   └── screenshots/
├── CODE0_LOG.md
└── README.md
```

## Setup

### Prerequisites
- Node.js 20+
- A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster

### 1. Clone and configure the backend

```bash
git clone https://github.com/MAYANK-af/secrets-expiry-tracker.git
cd secrets-expiry-tracker/server
cp .env.example .env
```

Edit `.env` with your own values:

```
PORT=3000
MONGODB_URI=<your Atlas connection string>
CORS_ORIGIN=http://localhost:5173

# Email alerts (optional — falls back to Ethereal test inbox if left blank)
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
ALERT_TO=alerts@example.com
ALERT_FROM=secrets-expiry-tracker@example.com
```

> **Atlas note:** if you hit a `querySrv ECONNREFUSED` error on `npm start`, your network may be blocking the `mongodb+srv://` DNS lookup. Switch to the **legacy (non-SRV) connection string** in Atlas → Connect → Drivers → toggle "Legacy URI String". Also make sure your IP is allow-listed under **Network Access** (`0.0.0.0/0` is fine for local development/testing).

Install and run:

```bash
npm install
npm start
```

You should see: `Secrets Expiry Tracker API listening on port 3000`.

### 2. Run the frontend

Only `server/.env` is needed — the client has no `.env` file and uses `http://localhost:3000/api` from `client/src/api.js`.

In a separate terminal:

```bash
cd ../client
npm install
npm run dev
```

Open the local URL it prints (typically `http://localhost:5173`).

## Testing

```bash
cd server
npm test
```

Expect all suites to pass (status boundaries, API endpoints, service layer, email alert logic — 29 tests across 4 suites).

## Email alerts

The daily cron job runs automatically while the server is running. To trigger it manually (useful for testing without waiting for the schedule):

```bash
cd server
npm run alerts
```

Without real SMTP credentials set, it creates a disposable [Ethereal](https://ethereal.email) test inbox and logs a preview URL for each email sent. Each alert includes the secret's name, owner, environment, expiry date and days left — **never the secret value itself**. Running the job again for the same threshold sends nothing, thanks to the `alertsSent` dedupe field on each secret.

## Screenshots

| Overview dashboard | Secrets list |
|---|---|
| ![Overview](docs/screenshots/overview.png) | ![Secrets list](docs/screenshots/secrets-list.png) |

| Filtered view | Add secret |
|---|---|
| ![Filtered](docs/screenshots/filtered-view.png) | ![Add secret](docs/screenshots/add-secret.png) |

| Duplicate-name error | Email alert (Ethereal) |
|---|---|
| ![Duplicate error](docs/screenshots/duplicate-error.png) | ![Email alert](docs/screenshots/email-alert.png) |

## AI development experience (Code0)

Code0 (with GitHub Copilot CLI as the backing agent) was used throughout this build for planning and generating the scaffolds, which I then reviewed, tested, debugged and extended myself. Full detail in [`CODE0_LOG.md`](./CODE0_LOG.md); summary below.

**Task 1 — Backend scaffold.** Asked Code0 to plan an Express/Mongoose backend for a metadata-only secrets tracker. Its first plan was missing endpoints, validation, `.gitignore`, Helmet/CORS, a scheduled job, and database-free tests — I caught all six gaps and had it revise before approving. After it built the code, I installed dependencies myself (Code0's sandboxed test command couldn't run `npm install`), fixed a Jest hook timeout caused by the first-run MongoDB binary download, and reviewed the model, status logic, and controller by hand. Outcome: 10/10 tests passing.

**Task 1b — Database connection debugging.** The server failed to connect to Atlas, first with a DNS resolution error (`ECONNREFUSED` on `querySrv`), then with an IP-whitelist error once the DNS issue was worked around. I diagnosed both from the error messages, switched to the legacy (non-SRV) connection string, and added the correct Atlas network access rule.

**Task 2 — React frontend.** Planned a Vite/React client with a dashboard, filterable list, and add/edit form matching the backend's exact fields and endpoints. The first plan (in a continuing chat thread) returned only a text outline with no buildable plan — I started a fresh Code0 chat, which produced a proper, approvable plan. I asked for two additions before approving: a confirmed delete action and a renew action, plus color-coded status badges.

**Task 2b — Blank page debugging.** After the build, the app loaded a blank page with a `React is not defined` console error. I diagnosed it myself via DevTools and fixed it by adding `import React from 'react'` in `App.jsx` (the client has no `vite.config.js`; Vite handles JSX through esbuild).

**Task 2c/2d — Manual testing and boundary logic.** By manually adding secrets with expiry dates before, on, and after "today," I found that a secret expiring today is classified as Expired rather than Critical. I decided to keep this behavior (credentials can stop working on their expiry date) and documented it explicitly in this README, then asked Code0 to add boundary tests for -1, 0, 1, 7, 8, 30, and 31 days. The first attempt at adding these tests failed with a scoping bug (`now is not defined`) that I diagnosed and fixed myself.

**Task 3 — Email alerts.** Planned a Nodemailer-based alert system triggered at the 30/7/1-day thresholds, with a separate mockable `mailer.js` and `alertsSent` deduplication. I reviewed the plan and asked for one addition — a manual trigger script — since otherwise there was no way to test the feature without waiting for the daily cron. Code0 could not run the live verification itself (it needs a real database connection); I ran it against real secrets expiring in 1 and 7 days, opened both Ethereal email previews to confirm no secret values were included, and ran the job a second time to confirm the dedupe logic worked (no duplicate emails sent).

**Task 4 — Service-layer refactor.** Asked Code0 to move all database access and business logic out of `secretsController.js` into a new `secretsService.js`, with no change in behavior or API contract. I checked the plan preserved the existing tests and response shapes, ran the full test suite myself afterward, reviewed both files to confirm the split was clean, and clicked through the running app to confirm identical behavior. Outcome: 29 tests passing across 4 suites, controller now thin, business logic isolated in the service layer.

**Task 5 — Timezone bug in edit form.** An audit caught that editing a secret shifted its expiry date one day earlier in IST because dates were saved at local midnight (`toISOString()`) but loaded by slicing the UTC ISO string. Fixed the load side in `App.jsx` with a local-time `toDateInputValue` helper so stored data and status logic stay unchanged.

## Known limitations

- Metadata only — no real secret values are stored, by design
- Email alerts only (no Slack/webhook integration)
- Single-tenant, no authentication or user accounts
- Ethereal is for development only; production needs real SMTP
- Atlas allows `0.0.0.0/0` for the assessment; restrict by IP in production
- The API URL is hardcoded in the client (`client/src/api.js`)
- `npm audit` reports some dev-dependency vulnerabilities that were not addressed, as they do not affect runtime/production code
