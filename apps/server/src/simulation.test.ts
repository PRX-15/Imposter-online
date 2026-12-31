import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GameServer } from "./app.js";
import { connectBot, createRoom, emit, joinRoom, settle, startServer, type Bot } from "./test-utils.js";

let server: GameServer;
let url: string;
let bots: Bot[] = [];

beforeEach(async () => {
  ({ server, url } = await startServer());
  bots = [];
});
afterEach(async () => {
  for (const bot of bots) bot.socket.close();
  await server.close();
});

const act = (bot: Bot, event: string, extra: Record<string, unknown>, code: string) =>
  emit(bot.socket, event, { code, playerId: bot.playerId, voterId: bot.playerId, ...extra });

/** Plays complete matches with random (but legal) votes until one team wins. */
async function playMatch(code: string, host: Bot): Promise<"civilians" | "imposters"> {
  await act(host, "game:start", {}, code);
  await settle(80);
  await act(host, "game:phase", { phase: "discussion" }, code);
  for (let round = 0; round < 30; round++) {
    await act(host, "game:phase", { phase: "voting" }, code);
    const alive = bots.filter((b) => host.room?.players.some((p) => p.id === b.playerId && !p.eliminated));
    for (const voter of alive) {
      const candidates = host.room!.pendingTieCandidates.length
        ? host.room!.pendingTieCandidates
        : alive.map((b) => b.playerId);
      const options = candidates.filter((id) => id !== voter.playerId);
      const choice = options[Math.floor(Math.random() * options.length)];
      const res = await act(voter, "game:vote", { targetId: choice }, code);
      expect(res.ok, res.error).toBe(true);
    }
    let res = await act(host, "game:phase", { phase: "results" }, code);
    // a tie opens a revote: vote again among the tied players, then close
    for (let attempt = 0; attempt < 6 && res.ok && host.room?.phase === "voting"; attempt++) {
      await settle(30);
      const again = bots.filter((b) => host.room?.players.some((p) => p.id === b.playerId && !p.eliminated));
      for (const voter of again) {
        const options = host.room!.pendingTieCandidates.filter((id) => id !== voter.playerId);
        await act(voter, "game:vote", { targetId: options[Math.floor(Math.random() * options.length)] }, code);
      }
      res = await act(host, "game:phase", { phase: "results" }, code);
    }
    expect(res.ok, res.error).toBe(true);
    await settle(30);
    if (host.room?.phase === "finished") return host.room.outcome as "civilians" | "imposters";
    await act(host, "game:phase", { phase: "discussion" }, code);
  }
  throw new Error("The match never finished.");
}

describe("bot simulations", () => {
  it("plays full matches and rematches with 20 players and 4 imposters", async () => {
    for (let i = 0; i < 20; i++) bots.push(await connectBot(url, `Bot${i}`));
    const code = await createRoom(bots[0], { imposterCount: 4 });
    for (const bot of bots.slice(1)) await joinRoom(bot, code);
    await settle(150);
    expect(bots[19].room?.players).toHaveLength(20);

    const outcomes = [];
    for (let match = 0; match < 3; match++) {
      outcomes.push(await playMatch(code, bots[0]));
      expect(bots[0].room?.report?.points).toBeDefined();
      expect(Object.keys(bots[0].room?.report?.roles ?? {})).toHaveLength(20);
    }
    expect(bots[0].room?.matchesPlayed).toBe(3);
    expect(outcomes.every((o) => o === "civilians" || o === "imposters")).toBe(true);
  }, 60_000);

  it("plays many small matches (3-8 players) without getting stuck", async () => {
    for (const size of [3, 4, 5, 6, 7, 8]) {
      const group: Bot[] = [];
      for (let i = 0; i < size; i++) group.push(await connectBot(url, `G${size}-${i}`));
      bots.push(...group);
      const code = await createRoom(group[0], { imposterCount: 1 });
      for (const bot of group.slice(1)) await joinRoom(bot, code);
      await settle(60);
      const saved = bots;
      bots = group;
      for (let match = 0; match < 3; match++) await playMatch(code, group[0]);
      bots = saved;
    }
  }, 120_000);
});
