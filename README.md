# Imposter Online

A mobile-first social deduction game with two play modes:

- **Local:** pass one device around; roles are revealed privately.
- **Online:** create a private room and play from separate devices with a server-authoritative game.

## Stack

- Next.js + React + TypeScript for the web client.
- Shared TypeScript game engine for rules and scoring.
- Node.js + Socket.IO for online rooms and realtime game events.
- PostgreSQL/Supabase integration is designed for a later persistence milestone; the initial server uses in-memory rooms.

## Requirements

- Node.js 22 (see `.node-version`)
- npm 10+

## Run locally

```bash
npm install
npm run dev
```

The web app runs on http://localhost:3000. The realtime server runs separately:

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

## Game rules preserved from the existing Android implementation

- 3–20 players.
- Normal players receive the English/Hindi word and category.
- The imposter receives only the category and its Hindi translation.
- Every player must submit exactly one valid vote; a player cannot vote for themselves.
- The imposter is caught only when they are the unique highest-vote target. A tie means the imposter escapes.
- Imposter: −1 when caught, +2 otherwise.
- Each civilian: +1 for voting for the imposter, −1 for an incorrect vote.
- If every civilian votes for the imposter, each civilian gets one additional bonus point.
- Scores persist across rounds in a match.

## Deployment

### Web client (Vercel)

Deploy the repository root as a Next.js project. Set this environment variable in the Vercel project:

- `NEXT_PUBLIC_GAME_SERVER_URL`: the public HTTPS origin of the Render web service, without a trailing slash.

Redeploy the Vercel project after changing the variable. Do not set this variable to localhost in production.

### Realtime server (Render)

The repository includes `render.yaml` for a Node web service. It runs the compiled Socket.IO server as a long-lived process and uses `/health` for its health check.

Set the Render environment variable:

- `WEB_ORIGIN`: the exact public Vercel site origin, for example `https://imposter-online-nine.vercel.app` (no trailing slash).

Render injects `PORT`; the server uses it automatically. Do not manually hard-code a production port. Keep the Render service root directory empty so workspace dependencies and shared packages are available.

The server is not a serverless function. It must run as a Render **Web Service** so Socket.IO can maintain long-lived connections. A free instance may sleep when idle; use an always-on paid instance for reliable availability.

## Current multiplayer limitations

- Active rooms are held in process memory. A server restart, redeploy or instance replacement loses active rooms.
- The reconnect token is saved by the browser for the current browser profile, but it cannot restore a room after its in-memory server state is lost.
- Multi-instance deployment requires a shared Socket.IO adapter/store and shared room state.
- Persistent match history, cumulative scores across server restarts, and full online rematches require a database-backed match lifecycle. PostgreSQL/Supabase is a later milestone.

## Security model

In online play the server owns the game state, role assignments, secret word, vote validation, scoring, phase transitions, and timers. Public room snapshots never contain the secret word or private roles. Private role payloads are sent only to the corresponding player's socket session. Reconnect support uses a player session token distinct from the transient Socket.IO socket ID.

## Word database

The original bilingual dataset was ported without changing its entry shape or translations. It lives in `packages/word-database/src/words.ts` and exports the same conceptual fields: `word`, `word_hi`, `category`, and `category_hi`.
