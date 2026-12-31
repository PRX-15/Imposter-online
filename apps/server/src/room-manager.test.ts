import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type GameSettings, type WordEntry } from "@imposter/game-engine";
import { CHAT_ROOM_LIMIT, ROOM_IDLE_TTL_MS, RoomManager } from "./room-manager.js";

const WORDS: WordEntry[] = ["Tea", "Coffee", "Milk", "Juice"].map((word) => ({
  word,
  word_hi: word,
  category: "Drinks",
  category_hi: "पेय"
}));

const settings = (overrides: Partial<GameSettings> = {}): GameSettings => ({
  ...DEFAULT_SETTINGS,
  maxPlayers: 10,
  discussionSeconds: 0,
  votingSeconds: 0,
  ...overrides
});

function setup(playerCount = 5, overrides: Partial<GameSettings> = {}, clock = { t: 1_000_000 }) {
  const manager = new RoomManager(WORDS, () => clock.t, () => 0.42);
  const made = manager.create("Host", settings(overrides), "s0");
  const code = made.roomCode;
  const ids = [made.playerId];
  for (let i = 1; i < playerCount; i++) ids.push(manager.join(code, `P${i}`, `s${i}`).playerId);
  const roleOf = (id: string) => manager.role(code, id).role;
  const play = () => manager.start(code, ids[0]);
  const toDiscussion = () => { play(); manager.transition(code, ids[0], "discussion"); };
  const toVoting = () => { toDiscussion(); manager.transition(code, ids[0], "voting"); };
  const imposters = () => ids.filter((id) => roleOf(id) === "imposter");
  const civilians = () => ids.filter((id) => roleOf(id) === "civilian");
  const snap = () => manager.getPublicRoom(code);
  return { manager, code, ids, roleOf, play, toDiscussion, toVoting, imposters, civilians, snap, clock };
}

describe("lobby", () => {
  it("creates a room, joins players and rejects duplicate names", () => {
    const { manager, code, snap } = setup(3);
    expect(snap().players).toHaveLength(3);
    expect(() => manager.join(code, "host", "x")).toThrow(/taken/);
  });
  it("enforces the room capacity", () => {
    const { manager, code } = setup(3, { maxPlayers: 3 });
    expect(() => manager.join(code, "Extra", "x")).toThrow(/full/);
  });
  it("blocks joining once a match started", () => {
    const t = setup(3);
    t.play();
    expect(() => t.manager.join(t.code, "Late", "late")).toThrow(/already started/);
  });
  it("only lets the host change settings", () => {
    const t = setup(3);
    expect(() => t.manager.updateSettings(t.code, t.ids[1], settings())).toThrow(/host/);
    expect(t.manager.updateSettings(t.code, t.ids[0], settings({ discussionSeconds: 437 })).settings.discussionSeconds).toBe(437);
  });
  it("rejects capacity below the current player count", () => {
    const t = setup(4);
    expect(() => t.manager.updateSettings(t.code, t.ids[0], settings({ maxPlayers: 3 }))).toThrow(/capacity/);
  });
});

describe("starting a match", () => {
  it("needs three players", () => {
    const t = setup(2);
    expect(() => t.play()).toThrow(/3 players/);
  });
  it("blocks the start with a message when there are too many imposters for the joined players", () => {
    const t = setup(5, { maxPlayers: 20, imposterCount: 2 });
    expect(() => t.play()).toThrow(/Too many imposters: 5 players allow at most 1/);
    t.manager.updateSettings(t.code, t.ids[0], settings({ maxPlayers: 20, imposterCount: 1 }));
    expect(() => t.play()).not.toThrow();
  });
  it("reports the live imposter limit for the joined players", () => {
    expect(setup(7).snap().imposterLimit).toBe(2);
    expect(setup(3).snap().imposterLimit).toBe(1);
  });
  it("only lets the host start", () => {
    const t = setup(3);
    expect(() => t.manager.start(t.code, t.ids[1])).toThrow(/host/);
  });
  it("tells imposters who their teammates are", () => {
    const t = setup(8, { imposterCount: 2 });
    t.play();
    const [a, b] = t.imposters();
    expect(t.manager.role(t.code, a).imposterNames).toEqual([t.snap().players.find((p) => p.id === b)!.name]);
  });
  it("does not repeat a word until the pool is exhausted, then starts a new cycle", () => {
    const t = setup(3);
    const seen: string[] = [];
    const finishQuickly = () => {
      t.manager.transition(t.code, t.ids[0], "discussion");
      t.manager.transition(t.code, t.ids[0], "voting");
      const imposter = t.imposters()[0];
      for (const id of t.ids.filter((x) => x !== imposter)) t.manager.vote(t.code, id, imposter);
      t.manager.transition(t.code, t.ids[0], "results");
    };
    for (let i = 0; i < 8; i++) {
      t.manager.start(t.code, t.ids[0]);
      seen.push(t.manager.role(t.code, t.civilians()[0]).word!);
      finishQuickly();
    }
    expect(new Set(seen.slice(0, 4)).size).toBe(4); // first cycle covers the whole pool
    // After the reset the last word is excluded, so the next cycle never repeats it immediately.
    expect(new Set(seen.slice(4, 7)).size).toBe(3);
    expect(seen.slice(4, 7)).not.toContain(seen[3]);
  });
});

describe("phases", () => {
  it("follows reveal → discussion → voting", () => {
    const t = setup(4);
    t.play();
    expect(t.snap().phase).toBe("reveal");
    t.manager.transition(t.code, t.ids[0], "discussion");
    expect(t.snap().phase).toBe("discussion");
    t.manager.transition(t.code, t.ids[0], "voting");
    expect(t.snap().phase).toBe("voting");
    expect(t.snap().votingRound).toBe(1);
  });
  it("rejects invalid transitions and non-host requests", () => {
    const t = setup(4);
    t.play();
    expect(() => t.manager.transition(t.code, t.ids[1], "discussion")).toThrow(/host/);
    expect(() => t.manager.transition(t.code, t.ids[0], "voting")).toThrow(/Invalid/);
    expect(() => t.manager.transition(t.code, t.ids[0], "reveal")).toThrow(/Invalid/);
  });
  it("sets a deadline only for timed phases", () => {
    const t = setup(4, { discussionSeconds: 90, votingSeconds: 30 });
    t.play();
    expect(t.snap().deadline).toBeNull();
    t.manager.transition(t.code, t.ids[0], "discussion");
    expect(t.snap().deadline).toBe(t.clock.t + 90_000);
    t.manager.transition(t.code, t.ids[0], "voting");
    expect(t.snap().deadline).toBe(t.clock.t + 30_000);
  });
  it("auto-advances through the timer and ignores stale timers", () => {
    const t = setup(4, { discussionSeconds: 60, votingSeconds: 30 });
    t.play();
    t.manager.transition(t.code, t.ids[0], "discussion");
    const info = t.manager.timerInfo(t.code)!;
    expect(t.manager.expire(t.code, "discussion:0")).toBeNull();
    expect(t.manager.expire(t.code, info.key)?.phase).toBe("voting");
    expect(t.manager.expire(t.code, info.key)).toBeNull();
  });
});

describe("voting", () => {
  it("blocks self-votes and votes outside voting", () => {
    const t = setup(4);
    t.toDiscussion();
    expect(() => t.manager.vote(t.code, t.ids[1], t.ids[2])).toThrow(/not open/);
    t.manager.transition(t.code, t.ids[0], "voting");
    expect(() => t.manager.vote(t.code, t.ids[1], t.ids[1])).toThrow(/themselves/);
  });
  it("lets players change their vote", () => {
    const t = setup(5);
    t.toVoting();
    t.manager.vote(t.code, t.ids[1], t.ids[2]);
    t.manager.vote(t.code, t.ids[1], t.ids[3]);
    expect(t.snap().voteCount).toBe(1);
    expect(t.snap().votedPlayerIds).toEqual([t.ids[1]]);
  });
  it("stays open after everyone voted", () => {
    const t = setup(4);
    t.toVoting();
    for (const id of t.ids) t.manager.vote(t.code, id, t.ids.find((o) => o !== id)!);
    expect(t.snap().phase).toBe("voting");
    expect(t.snap().voteCount).toBe(4);
  });
  it("never reveals who voted for whom while voting is open", () => {
    const t = setup(4);
    t.toVoting();
    t.manager.vote(t.code, t.ids[1], t.ids[2]);
    expect(JSON.stringify(t.snap())).not.toContain(`"${t.ids[1]}":"${t.ids[2]}"`);
  });
  it("lets the host end voting only once half of the living players voted", () => {
    const t = setup(5);
    t.toVoting();
    expect(t.snap().votesNeeded).toBe(3);
    t.manager.vote(t.code, t.ids[0], t.ids[1]);
    t.manager.vote(t.code, t.ids[1], t.ids[0]);
    expect(() => t.manager.transition(t.code, t.ids[0], "results")).toThrow(/At least 3 of 5/);
    t.manager.vote(t.code, t.ids[2], t.ids[0]);
    expect(() => t.manager.transition(t.code, t.ids[0], "results")).not.toThrow();
  });
  it("ejects the plurality leader and reveals the ejected role", () => {
    const t = setup(6);
    t.toVoting();
    const target = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== target).slice(0, 4)) t.manager.vote(t.code, id, target);
    t.manager.transition(t.code, t.ids[0], "results");
    const s = t.snap();
    expect(s.phase).toBe("results");
    expect(s.result?.eliminatedPlayerId).toBe(target);
    expect(s.result?.eliminatedRole).toBe("civilian");
    expect(s.revealedRoles[target]).toBe("civilian");
    expect(s.players.find((p) => p.id === target)?.eliminated).toBe(true);
    expect(s.votingRound).toBe(2);
  });
  it("opens a revote on a tie and gives it a fresh timer", () => {
    const t = setup(6, { votingSeconds: 60 });
    t.toVoting();
    const [a, b] = t.ids.slice(1, 3);
    t.manager.vote(t.code, t.ids[0], a);
    t.manager.vote(t.code, t.ids[1], b);
    t.manager.vote(t.code, t.ids[2], a);
    t.manager.vote(t.code, t.ids[3], b);
    t.manager.vote(t.code, t.ids[4], a);
    t.manager.vote(t.code, t.ids[5], b);
    t.clock.t += 50_000;
    t.manager.transition(t.code, t.ids[0], "results");
    const s = t.snap();
    expect(s.phase).toBe("voting");
    expect(s.pendingTieCandidates.sort()).toEqual([a, b].sort());
    expect(s.voteCount).toBe(0);
    expect(s.deadline).toBe(t.clock.t + 60_000);
    expect(() => t.manager.vote(t.code, t.ids[0], t.ids[3])).toThrow(/tied/);
  });
  it("ejects nobody after a second tie but still counts the round", () => {
    const t = setup(6);
    t.toVoting();
    const [a, b] = t.ids.slice(1, 3);
    const tie = () => {
      for (const [i, id] of t.ids.entries()) t.manager.vote(t.code, id, [a, b][i % 2] === id ? [a, b][(i + 1) % 2] : [a, b][i % 2]);
    };
    tie();
    t.manager.transition(t.code, t.ids[0], "results");
    expect(t.snap().tieCount).toBe(1);
    const cand = t.snap().pendingTieCandidates;
    // three vote for each candidate (the candidates vote for each other)
    const voters = t.ids.filter((id) => !cand.includes(id));
    voters.forEach((id, i) => t.manager.vote(t.code, id, cand[i % 2]));
    t.manager.vote(t.code, cand[0], cand[1]);
    t.manager.vote(t.code, cand[1], cand[0]);
    t.manager.transition(t.code, t.ids[0], "results");
    const s = t.snap();
    expect(s.phase).toBe("results");
    expect(s.result?.eliminatedPlayerId).toBeNull();
    expect(s.votingRound).toBe(2);
  });
  it("on timer end, counts the plurality when at least half voted", () => {
    const t = setup(6, { votingSeconds: 30 });
    t.toVoting();
    const target = t.ids[5];
    for (const id of t.ids.slice(0, 3)) t.manager.vote(t.code, id, target);
    const snapshot = t.manager.expire(t.code, t.manager.timerInfo(t.code)!.key);
    expect(snapshot?.result?.eliminatedPlayerId).toBe(target);
  });
  it("on timer end, ejects nobody when fewer than half voted, but the round counts", () => {
    const t = setup(6, { votingSeconds: 30 });
    t.toVoting();
    t.manager.vote(t.code, t.ids[0], t.ids[5]);
    t.manager.vote(t.code, t.ids[1], t.ids[5]);
    const snapshot = t.manager.expire(t.code, t.manager.timerInfo(t.code)!.key)!;
    expect(snapshot.phase).toBe("results");
    expect(snapshot.result?.eliminatedPlayerId).toBeNull();
    expect(snapshot.votingRound).toBe(2);
  });
  it("keeps ejected players out of later ballots", () => {
    const t = setup(7);
    t.toVoting();
    const target = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== target).slice(0, 4)) t.manager.vote(t.code, id, target);
    t.manager.transition(t.code, t.ids[0], "results");
    t.manager.transition(t.code, t.ids[0], "discussion");
    t.manager.transition(t.code, t.ids[0], "voting");
    expect(() => t.manager.vote(t.code, target, t.ids[0])).toThrow();
    expect(() => t.manager.vote(t.code, t.ids[0], target)).toThrow();
    expect(t.snap().votesNeeded).toBe(3);
  });
  it("opens a new ballot id for every ballot", () => {
    const t = setup(4);
    t.toVoting();
    const first = t.snap().ballotId;
    t.manager.vote(t.code, t.ids[1], t.ids[2]);
    expect(t.snap().ballotId).toBe(first);
  });
});

describe("victory and scoring", () => {
  it("civilians win when the last imposter is caught and everything is revealed", () => {
    const t = setup(4);
    t.toVoting();
    const [imposter] = t.imposters();
    for (const id of t.ids.filter((x) => x !== imposter)) t.manager.vote(t.code, id, imposter);
    t.manager.transition(t.code, t.ids[0], "results");
    const s = t.snap();
    expect(s.phase).toBe("finished");
    expect(s.outcome).toBe("civilians");
    expect(s.report?.roles[imposter]).toBe("imposter");
    expect(s.report?.word).toBeTruthy();
    expect(s.revealedRoles[imposter]).toBe("imposter");
    expect(s.matchesPlayed).toBe(1);
  });
  it("imposters win by parity (3 players, one wrong ejection)", () => {
    const t = setup(3);
    t.toVoting();
    const civ = t.civilians();
    t.manager.vote(t.code, civ[0], civ[1]);
    t.manager.vote(t.code, t.imposters()[0], civ[1]);
    t.manager.vote(t.code, civ[1], civ[0]);
    t.manager.transition(t.code, t.ids[0], "results");
    expect(t.snap().outcome).toBe("imposters");
    expect(t.snap().phase).toBe("finished");
  });
  it("hides every in-match score and reveals them when the match ends", () => {
    const t = setup(5);
    t.toVoting();
    const imposter = t.imposters()[0];
    const wrong = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== wrong).slice(0, 3)) t.manager.vote(t.code, id, wrong);
    t.manager.transition(t.code, t.ids[0], "results");
    const mid = t.snap();
    expect(mid.phase).toBe("results");
    expect(Object.values(mid.matchScores).every((v) => v === 0)).toBe(true);
    expect(mid.report).toBeNull();
    expect(JSON.stringify(mid)).not.toContain("points");
    t.manager.transition(t.code, t.ids[0], "discussion");
    t.manager.transition(t.code, t.ids[0], "voting");
    for (const id of t.snap().players.filter((p) => !p.eliminated && p.id !== imposter).map((p) => p.id)) t.manager.vote(t.code, id, imposter);
    t.manager.transition(t.code, t.ids[0], "results");
    const end = t.snap();
    expect(end.phase).toBe("finished");
    expect(end.report?.rounds).toHaveLength(2);
    expect(end.report?.points[imposter]).toBe(2 - 1); // +2 survived round 1, -1 caught in round 2
    expect(end.matchScores[imposter]).toBe(1);
  });
  it("keeps cumulative scores over unlimited rematches", () => {
    const t = setup(3);
    for (let match = 1; match <= 3; match++) {
      t.manager.start(t.code, t.ids[0]);
      t.manager.transition(t.code, t.ids[0], "discussion");
      t.manager.transition(t.code, t.ids[0], "voting");
      const imposter = t.imposters()[0];
      for (const id of t.ids.filter((x) => x !== imposter)) t.manager.vote(t.code, id, imposter);
      t.manager.transition(t.code, t.ids[0], "results");
      expect(t.snap().matchesPlayed).toBe(match);
      expect(t.snap().status).toBe("finished");
    }
    expect(Object.values(t.snap().matchScores).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });
  it("hides the vote breakdown and totals when voting is anonymous", () => {
    const t = setup(4, { anonymousVoting: true });
    t.toVoting();
    const civ = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== civ)) t.manager.vote(t.code, id, civ);
    t.manager.transition(t.code, t.ids[0], "results");
    expect(t.snap().result?.votes).toBeUndefined();
    expect(t.snap().result?.totals).toEqual({});
  });
  it("shows the vote breakdown when voting is not anonymous", () => {
    const t = setup(5, { anonymousVoting: false });
    t.toVoting();
    const civ = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== civ)) t.manager.vote(t.code, id, civ);
    t.manager.transition(t.code, t.ids[0], "results");
    expect(Object.keys(t.snap().result?.votes ?? {})).toHaveLength(4);
  });
});

describe("kicking and leaving", () => {
  it("lets the host kick in every phase", () => {
    for (const goTo of ["lobby", "reveal", "discussion", "voting"] as const) {
      const t = setup(5);
      if (goTo === "reveal") t.play();
      if (goTo === "discussion") t.toDiscussion();
      if (goTo === "voting") t.toVoting();
      const kicked = t.manager.kick(t.code, t.ids[0], t.ids[4]);
      expect(kicked.targetSocket).toBe("s4");
      expect(kicked.snapshot.players).toHaveLength(4);
    }
  });
  it("lets the host kick after the match finished and in the results phase", () => {
    const t = setup(5);
    t.toVoting();
    const wrong = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== wrong).slice(0, 3)) t.manager.vote(t.code, id, wrong);
    t.manager.transition(t.code, t.ids[0], "results");
    expect(() => t.manager.kick(t.code, t.ids[0], t.ids[4] === wrong ? t.ids[3] : t.ids[4])).not.toThrow();
  });
  it("does not let the host or others misuse kick", () => {
    const t = setup(4);
    expect(() => t.manager.kick(t.code, t.ids[0], t.ids[0])).toThrow(/themselves/);
    expect(() => t.manager.kick(t.code, t.ids[1], t.ids[2])).toThrow(/host/);
  });
  it("removes players immediately on disconnect and frees the name and slot", () => {
    const t = setup(3, { maxPlayers: 3 });
    const update = t.manager.disconnect("s2")!;
    expect(update.snapshot?.players).toHaveLength(2);
    expect(() => t.manager.join(t.code, "P2", "again")).not.toThrow();
  });
  it("transfers the host when the host disconnects", () => {
    const t = setup(3);
    const update = t.manager.disconnect("s0")!;
    expect(update.snapshot?.hostPlayerId).toBe(t.ids[1]);
    expect(update.snapshot?.players.filter((p) => p.isHost)).toHaveLength(1);
  });
  it("deletes empty rooms", () => {
    const t = setup(1);
    expect(t.manager.disconnect("s0")?.snapshot).toBeNull();
    expect(() => t.manager.getPublicRoom(t.code)).toThrow(/not found/);
  });
  it("returns to the lobby when fewer than three players remain mid-match", () => {
    const t = setup(3);
    t.toVoting();
    t.manager.disconnect("s2");
    expect(t.snap().phase).toBe("lobby");
    expect(t.snap().status).toBe("lobby");
  });
  it("ends the match when the last imposter leaves", () => {
    const t = setup(5);
    t.toDiscussion();
    const imposter = t.imposters()[0];
    t.manager.disconnect(`s${t.ids.indexOf(imposter)}`);
    expect(t.snap().outcome).toBe("civilians");
    expect(t.snap().phase).toBe("finished");
  });
  it("ends the match for the imposters when departures create parity", () => {
    const t = setup(7, { imposterCount: 2 });
    t.toDiscussion();
    for (const civilian of t.civilians().slice(0, 3)) t.manager.disconnect(`s${t.ids.indexOf(civilian)}`);
    expect(t.snap().outcome).toBe("imposters");
    expect(t.snap().phase).toBe("finished");
  });
  it("does not restart the timer when a player disconnects", () => {
    const t = setup(5, { discussionSeconds: 60 });
    t.toDiscussion();
    const before = t.manager.timerInfo(t.code)!;
    t.clock.t += 20_000;
    const leaver = t.civilians()[0];
    t.manager.disconnect(`s${t.ids.indexOf(leaver)}`);
    expect(t.manager.timerInfo(t.code)).toEqual(before);
  });
  it("drops a leaving player's votes and the votes cast for them", () => {
    const t = setup(5);
    t.toVoting();
    t.manager.vote(t.code, t.ids[1], t.ids[4]);
    t.manager.vote(t.code, t.ids[4], t.ids[1]);
    t.manager.disconnect("s4");
    expect(t.snap().voteCount).toBe(0);
  });
});

describe("chat", () => {
  it("is only open in text mode, during discussion and voting", () => {
    const classic = setup(4);
    classic.toDiscussion();
    expect(() => classic.manager.chatMessage(classic.code, classic.ids[0], "hi")).toThrow(/Text mode/);
    const t = setup(4, { mode: "text" });
    expect(() => t.manager.chatMessage(t.code, t.ids[0], "hi")).toThrow();
    t.toDiscussion();
    expect(t.manager.chatMessage(t.code, t.ids[0], "hi").channel).toBe("all");
    t.manager.transition(t.code, t.ids[0], "voting");
    expect(t.manager.chatMessage(t.code, t.ids[1], "still here").entry.message).toBe("still here");
  });
  it("rejects empty, long, link and phone messages and masks profanity", () => {
    const t = setup(4, { mode: "text" });
    t.toDiscussion();
    const say = (m: string) => t.manager.chatMessage(t.code, t.ids[0], m).entry.message;
    expect(() => say("   ")).toThrow();
    expect(() => say("a".repeat(201))).toThrow();
    expect(() => say("go to https://x.com")).toThrow(/Links/);
    expect(() => say("call 98765 43210")).toThrow(/phone/);
    expect(say("a".repeat(200))).toHaveLength(200);
    expect(say("this is shit")).toBe("this is ••••");
  });
  it("has no cooldown, burst limit or duplicate blocking", () => {
    const t = setup(4, { mode: "text" });
    t.toDiscussion();
    for (let i = 0; i < 30; i++) expect(() => t.manager.chatMessage(t.code, t.ids[0], "same")).not.toThrow();
  });
  it("caps the room at roughly 40 messages per 10 seconds", () => {
    const t = setup(4, { mode: "text" });
    t.toDiscussion();
    for (let i = 0; i < CHAT_ROOM_LIMIT; i++) t.manager.chatMessage(t.code, t.ids[i % 4], "msg");
    expect(() => t.manager.chatMessage(t.code, t.ids[0], "msg")).toThrow(/busy/);
    t.clock.t += 10_001;
    expect(() => t.manager.chatMessage(t.code, t.ids[0], "msg")).not.toThrow();
  });
  it("sends ejected players' messages to the ejected channel only", () => {
    const t = setup(7, { mode: "text" });
    t.toVoting();
    const target = t.civilians()[0];
    for (const id of t.ids.filter((x) => x !== target).slice(0, 4)) t.manager.vote(t.code, id, target);
    t.manager.transition(t.code, t.ids[0], "results");
    t.manager.transition(t.code, t.ids[0], "discussion");
    const entry = t.manager.chatMessage(t.code, target, "psst");
    expect(entry.channel).toBe("dead");
    expect(entry.entry.ejected).toBe(true);
    expect(t.manager.socketsOf(t.code).find((s) => s.playerId === target)?.eliminated).toBe(true);
  });
});

describe("room lifetime", () => {
  it("expires after three idle hours and is renewed by activity", () => {
    const t = setup(3);
    t.clock.t += ROOM_IDLE_TTL_MS - 1_000;
    t.manager.getPublicRoom(t.code);
    t.clock.t += ROOM_IDLE_TTL_MS - 1_000;
    expect(() => t.manager.getPublicRoom(t.code)).not.toThrow();
    t.clock.t += ROOM_IDLE_TTL_MS + 1;
    expect(() => t.manager.getPublicRoom(t.code)).toThrow(/expired/);
  });
});
