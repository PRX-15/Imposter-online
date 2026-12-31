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

async function lobby(count: number, settings = {}) {
  for (let i = 0; i < count; i++) bots.push(await connectBot(url, `Bot${i}`));
  const code = await createRoom(bots[0], settings);
  for (const bot of bots.slice(1)) await joinRoom(bot, code);
  await settle();
  return code;
}
const act = (bot: Bot, event: string, extra: Record<string, unknown>, code: string) =>
  emit(bot.socket, event, { code, playerId: bot.playerId, voterId: bot.playerId, ...extra });

describe("socket server", () => {
  it("serves a health check", async () => {
    const res = await fetch(`${url}/health`);
    expect((await res.json()).ok).toBe(true);
  });

  it("plays a text-mode match with private roles, a dead-player chat and kicks", async () => {
    const code = await lobby(6, { mode: "text" });
    expect(bots[3].room?.players).toHaveLength(6);

    // roles are private and arrive on start
    expect((await act(bots[0], "game:start", {}, code)).ok).toBe(true);
    await settle();
    expect(bots.every((b) => b.role !== null)).toBe(true);
    const imposter = bots.find((b) => b.role?.role === "imposter")!;
    expect(imposter.role?.word).toBeNull();
    expect(imposter.role?.hint).toBe("Drinks");
    expect(JSON.stringify(bots[0].room)).not.toContain("imposterNames");

    await act(bots[0], "game:phase", { phase: "discussion" }, code);
    // chat works in discussion and reaches everyone
    expect((await act(bots[1], "chat:send", { message: "hello all" }, code)).ok).toBe(true);
    expect((await act(bots[1], "chat:send", { message: "my number 9876543210" }, code)).ok).toBe(false);
    await settle();
    expect(bots.every((b) => b.chat.some((c) => c.message === "hello all"))).toBe(true);

    // vote out a civilian (the host's vote is among the 4 needed)
    await act(bots[0], "game:phase", { phase: "voting" }, code);
    const civilians = bots.filter((b) => b.role?.role === "civilian");
    const victim = civilians.filter((b) => b !== bots[0]).at(-1)!; // never the host, so the host keeps voting
    const voters = bots.filter((b) => b !== victim).slice(0, 4);
    for (const voter of voters) expect((await act(voter, "game:vote", { targetId: victim.playerId }, code)).ok).toBe(true);
    expect((await act(bots[0], "chat:send", { message: "chat in voting" }, code)).ok).toBe(true);
    // a vote can be changed
    expect((await act(voters[0], "game:vote", { targetId: imposter === voters[0] ? bots[1].playerId : imposter.playerId }, code)).ok).toBe(true);
    expect((await act(voters[0], "game:vote", { targetId: victim.playerId }, code)).ok).toBe(true);
    expect((await act(voters[0], "game:vote", { targetId: voters[0].playerId }, code)).ok).toBe(false);
    expect((await act(bots[0], "game:phase", { phase: "results" }, code)).ok).toBe(true);
    await settle();
    expect(bots[0].room?.result?.eliminatedPlayerId).toBe(victim.playerId);
    expect(bots[0].room?.revealedRoles[victim.playerId]).toBe("civilian");

    // next round: the ejected player talks to the ejected channel only, but reads everything
    await act(bots[0], "game:phase", { phase: "discussion" }, code);
    for (const b of bots) b.chat.length = 0;
    expect((await act(victim, "chat:send", { message: "can anyone hear me" }, code)).ok).toBe(true);
    await settle();
    expect(victim.chat.map((c) => c.message)).toContain("can anyone hear me");
    for (const b of bots.filter((x) => x !== victim)) expect(b.chat).toHaveLength(0);
    const living = bots.find((b) => b !== victim && b !== bots[0])!;
    await act(living, "chat:send", { message: "living talk" }, code);
    await settle();
    expect(victim.chat.map((c) => c.message)).toContain("living talk");

    // host kicks a player mid-match
    const target = bots.find((b) => b !== victim && b !== bots[0] && b !== imposter)!;
    expect((await act(bots[0], "room:kick", { targetPlayerId: target.playerId }, code)).ok).toBe(true);
    await settle();
    expect(target.kicked).toBe(true);
    expect(bots[0].room?.players).toHaveLength(5);

    // a normal player (one who was not kicked) cannot kick
    const normal = bots.find((b) => b !== bots[0] && b !== target)!;
    const other = bots.find((b) => b !== normal && b !== target)!;
    expect((await act(normal, "room:kick", { targetPlayerId: other.playerId }, code)).ok).toBe(false);
  });

  it("removes a dropped player immediately, frees the name and hands the host over", async () => {
    const code = await lobby(3, { maxPlayers: 3 });
    bots[0].socket.close();
    await settle(150);
    expect(bots[1].room?.players).toHaveLength(2);
    expect(bots[1].room?.hostPlayerId).toBe(bots[1].playerId);
    const newcomer = await connectBot(url, "Bot0");
    bots.push(newcomer);
    await joinRoom(newcomer, code); // same nickname, free slot
    expect((await emit(bots[1].socket, "room:join", { code, nickname: "Nope" })).ok).toBe(false); // already in a room
  });

  it("rejects requests from sockets that do not own the player", async () => {
    const code = await lobby(3);
    const res = await emit(bots[1].socket, "game:start", { code, playerId: bots[0].playerId });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/session/);
  });

  it("blocks the start with a clear message when there are too many imposters", async () => {
    const code = await lobby(4, { maxPlayers: 20, imposterCount: 2 });
    const res = await act(bots[0], "game:start", {}, code);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Too many imposters/);
  });

  it("rate limits a socket that floods events", async () => {
    const { createGameServer } = await import("./app.js");
    const limited = createGameServer({ words: [], webOrigins: ["http://localhost:3000"], socketRateLimit: { windowMs: 10_000, max: 3 } });
    await new Promise<void>((resolve) => limited.httpServer.listen(0, resolve));
    const { port } = limited.httpServer.address() as { port: number };
    const bot = await connectBot(`http://127.0.0.1:${port}`, "Flood");
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await emit(bot.socket, "game:role", { code: "NOPE", playerId: "x" }));
    expect(results.slice(3).every((r) => r.error === "Too many requests. Slow down.")).toBe(true);
    bot.socket.close();
    await limited.close();
  });

  it("refuses origins that are not allowed", async () => {
    const { io: connect } = await import("socket.io-client");
    const socket = connect(url, { transports: ["websocket"], forceNew: true, extraHeaders: { origin: "https://evil.example" } });
    const error = await new Promise<Error>((resolve) => socket.once("connect_error", resolve));
    expect(error).toBeTruthy();
    socket.close();
  });
});
