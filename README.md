# Imposter Online

A mobile-first, online social-deduction game. The target experience has two online play styles: **Classic** (players discuss in person while the server manages the match) and **Text** (players discuss and vote through in-game chat).

> **Development status (5 December 2026):** The current `main` branch passes the GitHub Actions verification workflow (typecheck, tests, lint and production build). This is a verified build state, not a claim of production-grade uptime. Vercel and Render settings are being aligned with the monorepo configuration; check the provider dashboards for the latest deployment health.

## Stack

- Next.js, React and TypeScript for the web client.
- Shared TypeScript game engine for rules and scoring.
- Node.js, Express and Socket.IO for rooms and realtime game events.
- In-memory room state; no persistent database is currently configured.

## Requirements

- Node.js 22 (see `.node-version`)
- npm 10+

## Run locally

Install workspace dependencies:

```bash
npm install
```

Run the web client:

```bash
npm run dev
```

The web app runs at http://localhost:3000. Run the realtime server in a second terminal:

```bash
npm run dev:server
```

Copy `apps/server/.env.example` to `apps/server/.env` to configure the server port and allowed web origin. Set `NEXT_PUBLIC_GAME_SERVER_URL` in `apps/web/.env.local` when the server is not running at its localhost default.

## Checks

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

GitHub Actions runs the typecheck, unit/server tests, lint and production build on pushes to `main`.

## Target game rules

The agreed target scope is:

- Online-only experience; Local Mode is being removed.
- 3–20 players per room.
- Choose 1–4 imposters, with the maximum determined by total player count: 3–6 players: 1; 7–10: 2; 11–15: 3; 16–20: 4.
- Imposters know who their fellow imposters are and receive the same hint. Civilians receive the secret word. Imposters must not receive the actual word.
- English and Hindi words/categories.
- Host controls for room settings, kicking players, and starting/advancing the game.
- Two online modes: Classic discussion (in-person) and Text discussion/chat.
- Optional discussion and voting timers. Timed phases should advance automatically; untimed phases are advanced manually by the host.
- Anonymous voting is configurable; when enabled, individual vote totals are not shown in the results UI. A tied vote is repeated among the tied candidates; a second tie causes no elimination.
- Disconnected players are removed immediately. There is no reconnect or grace period; they must join again as a new player. An active imposter departure updates the remaining-imposter count. If fewer than three players remain, the match resets to the lobby.
- Match scores should accumulate across rematches in the same room.
- The same word and roles persist through voting rounds in one match; only a rematch assigns a new word and new roles.

These are target requirements, not a claim that every item is fully validated in live multiplayer. See the current source and CI status before relying on an individual runtime path.

## Deployment (free tiers only)

The project is intended to use the free plans only. Do not upgrade, add paid resources, or configure paid infrastructure.

### Web client (Vercel Hobby / Free)

The web app is in `apps/web`, while its workspace dependencies live at the repository root. The Vercel project should use:

- **Git repository:** `PRX-15/Imposter-online`
- **Production branch:** `main`
- **Root Directory:** `apps/web`
- **Install Command:** `cd ../.. && npm install --include=dev`
- **Build Command:** `cd ../.. && npm run build --workspace @imposter/game-engine && npm run build --workspace @imposter/word-database && npm run build --workspace @imposter/web`
- **Output Directory:** leave unset / framework default (`.next` relative to `apps/web`)
- **Node.js:** 22.x
- **Environment variable:** `NEXT_PUBLIC_GAME_SERVER_URL` — the public HTTPS origin of the live Render server, without a trailing slash.

Do not set the output directory to `apps/web/.next` while the Vercel root directory is already `apps/web`; that produces a duplicated path and a deployment artifact lookup failure. Redeploy after changing environment variables. Do not use localhost in production.

### Realtime server (Render Free Web Service)

The repository includes `render.yaml` for one Node web service. It runs the compiled Socket.IO server as a long-lived process and exposes `/health` for its health check.

- **Git repository:** `PRX-15/Imposter-online`
- **Branch:** `main`
- **Root Directory:** repository root (empty)
- **Build Command:** `npm install --include=dev && npm run build --workspace @imposter/game-engine && npm run build --workspace @imposter/word-database && npm run build --workspace @imposter/server`
- **Start Command:** `npm run start --workspace @imposter/server`
- **Health Check Path:** `/health`
- **Environment:** `NODE_ENV=production` and `WEB_ORIGIN` set to the exact public Vercel site origin, without a trailing slash.

Render injects `PORT`; the server uses it automatically. Keep the service root directory empty so workspace dependencies and shared packages are available.

The server must run as a Render Web Service, not a serverless function, for Socket.IO connections. The Free instance may spin down while idle and may have cold-start delay. This is an inherent availability limitation of the selected free tier; the application must not assume always-on service.

### Operational notes

- Keep a single canonical Render server URL in Vercel's `NEXT_PUBLIC_GAME_SERVER_URL`.
- Avoid running multiple independent Render services for the same live room system: each service has its own in-memory room state and users connected to different instances cannot see the same rooms.
- Confirm that the configured Render service has the `/health` check and that `WEB_ORIGIN` matches the deployed Vercel domain exactly.
- Verify Vercel production deployment status and the Render service's latest deploy after every configuration change.

## Implemented foundation (current branch)

- Room capacity is configurable within the 3–20 player range, and settings are validated server-side.
- Host-only room setting updates are supported in the lobby and between rounds/matches.
- Host kick requests are server-authorized and immediately remove the target from the room.
- Disconnections remove players immediately and transfer host control to the first remaining connected player.
- Server-side automatic phase timers are wired for discussion and voting; clients receive the server deadline.
- Text chat is accepted only during Text-mode discussion and moderated server-side.
- Room snapshots include a match-score ledger for rematch scoring.

The web UI exposes online room creation, both modes, timer settings, voting, and lobby controls. CI passing proves the code typechecks, its automated tests pass, lint passes, and a production build completes. It does not by itself validate real multi-device Socket.IO behavior, deploy health, or resilience to server restarts.

## Current technical limitations

- Active rooms are stored in server process memory. A server restart, redeploy or instance replacement loses active rooms.
- Multiple server instances are not supported by the current in-memory room manager; scaling horizontally requires shared room state and a Socket.IO adapter.
- Persistent room history and cumulative scores across server restarts require a database. No paid database or paid hosting is part of the current plan.
- Free hosting is suitable for development and low-volume testing, not a guarantee of uninterrupted availability or production-grade uptime.

## Security notes

The server is intended to own room membership, roles, the secret word, vote validation, scoring and phase transitions. Public room snapshots must not disclose the secret word or private roles. Private role data must be delivered only to the relevant player's socket. The current implementation should be reviewed against each of these requirements as the overhaul progresses.

## Word database

The bilingual word database lives in `packages/word-database/src/words.ts`. Entries retain the fields `word`, `word_hi`, `category` and `category_hi`.
