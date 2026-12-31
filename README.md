# Imposter Online

A mobile-first, online social-deduction game. The target experience has two online play styles: **Classic** (players discuss in person while the server manages the match) and **Text** (players discuss and vote through in-game chat).

> **Development status (late December 2026):** the full rules overhaul below is implemented and covered by automated tests (engine, server, socket integration, bot simulations and UI component tests). Real multi-device play on the free Vercel and Render tiers still needs manual testing; check the provider dashboards for deployment health.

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

## Game rules

- Online only (there is no local/offline mode). 3-20 players per room.
- 1-4 imposters, limited by the number of players: 3-6 players: 1; 7-10: 2; 11-15: 3; 16-20: 4. Starting is blocked with a message when the room is set to more imposters than the joined players allow.
- Imposters know their fellow imposters. Civilians get the secret word; imposters get a hint (the category) and never the word. Words are English + Hindi. A word is not repeated in a room until the whole pool has been used.
- Two discussion modes: **IRL** (internal id `classic`: talk in person, the server runs the match) and **Text** (in-app chat during discussion and voting).
- Host controls: room settings (lobby and between rounds/matches), kicking players in any phase, starting/advancing phases. If the host leaves, the next player becomes host.
- Timers: discussion up to 30:00, voting up to 5:00, both free-entry (minutes:seconds, minimum 0:10) or 0 for "no timer". Timed phases advance automatically; untimed phases are advanced by the host. The host can always move on early.
- Voting: pick a player from a list; you cannot vote for yourself; votes can be changed until voting closes. Voting stays open after everyone voted until the timer ends or the host ends it. The host can end voting once at least half of the living players (rounded up) have voted. At timer end, at least half voted: the plurality counts; fewer: nobody is ejected but the round counts. Voting is anonymous by default (configurable).
- A tie opens a revote among the tied players with a fresh voting timer; a second tie ejects nobody (the round still counts).
- The ejected player's role is revealed, plus how many imposters remain. Civilians win when every imposter is out. Imposters win when living imposters are at least as many as living civilians, or when the round limit (living imposters at the start of the round + 2) is passed.
- Scoring (per round, on the final ballot; hidden until the match ends): a civilian voting for an imposter +1, for a civilian -1; if every living civilian voted for an imposter, +1 bonus each; every living imposter +2 per round it is not ejected, an ejected imposter -1. When the match ends the word, all roles and the per-round points are revealed. Totals accumulate over unlimited rematches in the same room.
- Chat (Text mode): one chat, max 200 characters, links and phone numbers are rejected, profanity (English, Hinglish, Devanagari) is masked; no cooldowns or mutes. A room-wide cap of about 40 messages per 10 seconds protects the free server. Ejected players can read everything, but their own messages only reach other ejected players.
- Disconnected players are removed immediately (no grace period, no reconnect): their slot and nickname are free at once and their points are dropped. If fewer than three players remain, or one team can no longer lose, the match ends or resets to the lobby.
- Hindi: a per-device switch in the top bar adds Hindi next to the English text. English cannot be turned off. Server error messages stay in English.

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
- **Environment:** `NODE_ENV=production` and `WEB_ORIGIN` set to the exact public Vercel site origin(s), without a trailing slash. Several origins may be listed, separated by commas.

Render injects `PORT`; the server uses it automatically. Keep the service root directory empty so workspace dependencies and shared packages are available.

The server must run as a Render Web Service, not a serverless function, for Socket.IO connections. The Free instance may spin down while idle and may have cold-start delay. This is an inherent availability limitation of the selected free tier; the application must not assume always-on service.

### Operational notes

- Keep a single canonical Render server URL in Vercel's `NEXT_PUBLIC_GAME_SERVER_URL`.
- Avoid running multiple independent Render services for the same live room system: each service has its own in-memory room state and users connected to different instances cannot see the same rooms.
- Confirm that the configured Render service has the `/health` check and that `WEB_ORIGIN` matches the deployed Vercel domain exactly.
- Verify Vercel production deployment status and the Render service's latest deploy after every configuration change.

## How it works

- `packages/game-engine`: pure rules (settings validation, role assignment, word choice, vote validation, round resolution and scoring).
- `apps/server`: `RoomManager` (all room state and rules), `app.ts` (Express + Socket.IO, timers, private roles, ejected-chat channel), `chat-filter.ts` (link/phone blocking and profanity masking; the word lists are a starter list at the top of that file).
- The server pushes one `room:updated` snapshot to the room after every change (it contains a server deadline and server clock for the countdown), plus private `game:roleAssigned` and `chat:message` events.
- `apps/web`: the Next.js client (`lib/game-client.ts` holds the socket and state, `components/` holds the screens).
- Tests: `npm test` runs engine, word database, server (unit, socket integration and 20-player bot simulations) and web (jsdom component) tests.

## Current technical limitations

- Active rooms are stored in server process memory. A server restart, redeploy or instance replacement loses active rooms.
- Multiple server instances are not supported by the current in-memory room manager; scaling horizontally requires shared room state and a Socket.IO adapter.
- Persistent room history and cumulative scores across server restarts require a database. No paid database or paid hosting is part of the current plan.
- Free hosting is suitable for development and low-volume testing, not a guarantee of uninterrupted availability or production-grade uptime.

## Security notes

The server is intended to own room membership, roles, the secret word, vote validation, scoring and phase transitions. Public room snapshots must not disclose the secret word or private roles. Private role data must be delivered only to the relevant player's socket. The current implementation should be reviewed against each of these requirements as the overhaul progresses.

## Word database

The bilingual word database lives in `packages/word-database/src/words.ts`. Entries retain the fields `word`, `word_hi`, `category` and `category_hi`.
