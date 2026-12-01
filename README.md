# Imposter Online

A mobile-first, online social-deduction game. The target experience has two online play styles: **Classic** (players discuss in person while the server manages the match) and **Text** (players discuss and vote through in-game chat).

> **Development status:** The online multiplayer overhaul is in active implementation on `main`. Major gameplay systems are present, but consolidated test/build verification and deployment configuration are still pending. Do not treat the current deployment as production-ready.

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

These are target requirements, not a claim that every item is already implemented. See the current source and CI status before relying on any individual feature.

## Deployment (free tiers only)

The project is intended to use the free plans only. Do not upgrade, add paid resources, or configure paid infrastructure.

### Web client (Vercel Hobby / Free)

Deploy the repository root as a Next.js project. Configure:

- `NEXT_PUBLIC_GAME_SERVER_URL`: the public HTTPS origin of the Render web service, without a trailing slash.

Redeploy after changing environment variables. Do not use localhost in production.

### Realtime server (Render Free Web Service)

The repository includes `render.yaml` for a Node web service. It runs the compiled Socket.IO server as a long-lived process and uses `/health` for its health check.

Configure:

- `WEB_ORIGIN`: the exact public Vercel site origin, without a trailing slash.

Render injects `PORT`; the server uses it automatically. Keep the service root directory empty so workspace dependencies and shared packages are available.

The server must run as a Render Web Service, not a serverless function, for Socket.IO connections. The Free instance may spin down while idle and may have cold-start delay. This is an inherent availability limitation of the selected free tier; the application must not assume always-on service.

## Implemented foundation (current branch)

- Room capacity is configurable within the 3–20 player range, and settings are validated server-side.
- Host-only room setting updates are supported in the lobby and between rounds/matches.
- Host kick requests are server-authorized and immediately remove the target from the room.
- Disconnections remove players immediately and transfer host control to the first remaining connected player.
- Server-side automatic phase timers are wired for discussion and voting; clients receive the server deadline.
- Text chat is accepted only during Text-mode discussion and moderated server-side.
- Room snapshots include a match-score ledger for rematch scoring.

The web UI exposes the online room creation, two modes, timer settings, voting, and lobby controls. Server-authoritative timed phases, server-side chat filtering, host controls, and match-score storage are present in the codebase. The gameplay flow still requires consolidated validation. In particular, CI has deliberately been deferred until the implementation pass is complete; do not infer a green build from the presence of these features.

## Current technical limitations

- Active rooms are stored in server process memory. A server restart, redeploy or instance replacement loses active rooms.
- Multiple server instances are not supported by the current in-memory room manager; scaling horizontally requires shared room state and a Socket.IO adapter.
- Persistent room history and cumulative scores across server restarts require a database. No paid database or paid hosting is part of the current plan.
- Free hosting is suitable for development and low-volume testing, not a guarantee of uninterrupted availability or production-grade uptime.

## Security notes

The server is intended to own room membership, roles, the secret word, vote validation, scoring and phase transitions. Public room snapshots must not disclose the secret word or private roles. Private role data must be delivered only to the relevant player's socket. The current implementation should be reviewed against each of these requirements as the overhaul progresses.

## Word database

The bilingual word database lives in `packages/word-database/src/words.ts`. Entries retain the fields `word`, `word_hi`, `category` and `category_hi`.
