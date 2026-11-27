# Imposter Online

A mobile-first social deduction game with two play modes:

- **Local:** pass one device around; roles are revealed privately.
- **Online:** create a private room and play from separate devices with a server-authoritative game.

## Stack

- Next.js + React + TypeScript for the web client.
- Shared TypeScript game engine for rules and scoring.
- Node.js + Socket.IO for online rooms and realtime game events.
- PostgreSQL/Supabase integration is designed for a later persistence milestone; the initial server uses in-memory rooms and clearly documents that limitation.

## Requirements

- Node.js 20.11+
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

Copy `apps/server/.env.example` to `apps/server/.env` to configure the server port and allowed web origin.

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

## Security model

In online play the server owns the game state, role assignments, secret word, vote validation, scoring, phase transitions, and timers. Public room snapshots never contain the secret word or private roles. Private role payloads are sent only to the corresponding player's socket session. Reconnect support uses a player session token distinct from the transient Socket.IO socket ID.

## Word database

The original bilingual dataset was ported without changing its entry shape or translations. It lives in `packages/word-database/src/words.ts` and exports the same conceptual fields: `word`, `word_hi`, `category`, and `category_hi`.

## Deployment notes

Deploy `apps/web` to a Next.js-compatible frontend host and `apps/server` to a Node host supporting long-lived WebSocket connections. Do not deploy the Socket.IO process as a serverless request handler. The first server version stores active rooms in memory; a production multi-instance deployment needs a shared adapter/store and persistent snapshots.
