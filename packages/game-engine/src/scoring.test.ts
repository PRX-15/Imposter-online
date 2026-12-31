import { describe, expect, it } from "vitest";
import { resolveVotingRound } from "./index.js";

const base = { votingRound: 1, isRevote: false, quorumMet: true };

describe("round resolution", () => {
  it("ejects the unique leader and lets civilians win when the last imposter is caught", () => {
    const r = resolveVotingRound({ ...base, playerIds: ["a", "b", "c", "d"], imposterIds: ["d"], votes: { a: "d", b: "d", c: "d", d: "a" } });
    expect(r.eliminatedPlayerId).toBe("d");
    expect(r.eliminatedImposter).toBe(true);
    expect(r.outcome).toBe("civilians");
  });
  it("asks for a revote on the first tie", () => {
    const r = resolveVotingRound({ ...base, playerIds: ["a", "b", "c", "d"], imposterIds: ["d"], votes: { a: "b", b: "a", c: "a", d: "b" } });
    expect(r.needsRevote).toBe(true);
    expect(r.eliminatedPlayerId).toBeNull();
    expect(r.outcome).toBeNull();
    expect(Object.values(r.points).every((p) => p === 0)).toBe(true);
  });
  it("ejects nobody on a tie in the revote", () => {
    const r = resolveVotingRound({ ...base, isRevote: true, playerIds: ["a", "b", "c", "d", "e"], imposterIds: ["e"], votes: { a: "b", b: "a", c: "a", d: "b", e: "c" } });
    expect(r.leaders).toEqual(["a", "b"]);
    expect(r.needsRevote).toBe(false);
    expect(r.eliminatedPlayerId).toBeNull();
  });
  it("ejects nobody when the quorum is not met, but still scores the ballot", () => {
    const r = resolveVotingRound({ ...base, quorumMet: false, playerIds: ["a", "b", "c", "d", "e"], imposterIds: ["e"], votes: { a: "e" } });
    expect(r.eliminatedPlayerId).toBeNull();
    expect(r.points.a).toBe(1);
    expect(r.points.e).toBe(2);
  });
  it("ignores invalid ballots (self votes, unknown players)", () => {
    const r = resolveVotingRound({ ...base, playerIds: ["a", "b", "c", "d", "e"], imposterIds: ["e"], votes: { a: "a", b: "zzz", zzz: "a" } });
    expect(Object.values(r.totals).every((t) => t === 0)).toBe(true);
    expect(r.leaders).toEqual([]);
  });
});

describe("scoring", () => {
  const players = ["c1", "c2", "c3", "i1", "i2"];
  it("gives +1 / -1 for civilian votes and +2 to surviving imposters", () => {
    const r = resolveVotingRound({ ...base, playerIds: players, imposterIds: ["i1", "i2"], votes: { c1: "i1", c2: "c3", c3: "c2", i1: "c1", i2: "c1" } });
    expect(r.points.c1).toBe(1);
    expect(r.points.c2).toBe(-1);
    expect(r.points.c3).toBe(-1);
    expect(r.points.i1).toBe(2);
    expect(r.points.i2).toBe(2);
  });
  it("adds the all-civilians bonus when every living civilian votes for an imposter (any imposter)", () => {
    const r = resolveVotingRound({ ...base, playerIds: players, imposterIds: ["i1", "i2"], votes: { c1: "i1", c2: "i2", c3: "i1", i1: "c1", i2: "c2" } });
    expect(r.eliminatedPlayerId).toBe("i1");
    expect(r.points.c1).toBe(2);
    expect(r.points.c2).toBe(2);
    expect(r.points.c3).toBe(2);
  });
  it("gives no bonus when a civilian did not vote", () => {
    const r = resolveVotingRound({ ...base, playerIds: players, imposterIds: ["i1", "i2"], votes: { c1: "i1", c2: "i1" } });
    expect(r.points.c1).toBe(1);
    expect(r.points.c3).toBe(0);
  });
  it("gives the ejected imposter -1 once and the surviving teammate +2", () => {
    const r = resolveVotingRound({ ...base, playerIds: players, imposterIds: ["i1", "i2"], votes: { c1: "i1", c2: "i1", c3: "i1", i1: "c1", i2: "c1" } });
    expect(r.eliminatedPlayerId).toBe("i1");
    expect(r.points.i1).toBe(-1);
    expect(r.points.i2).toBe(2);
    expect(r.outcome).toBeNull();
  });
  it("gives every imposter +2 when nobody is ejected", () => {
    const r = resolveVotingRound({ ...base, quorumMet: false, playerIds: players, imposterIds: ["i1", "i2"], votes: {} });
    expect(r.points.i1).toBe(2);
    expect(r.points.i2).toBe(2);
  });
  it("does not score imposter votes", () => {
    const r = resolveVotingRound({ ...base, playerIds: players, imposterIds: ["i1", "i2"], votes: { c1: "i1", i1: "c1", i2: "c1" } });
    expect(r.points.i1).toBe(2);
    expect(r.points.c1).toBe(1);
    expect(r.points.c2).toBe(0);
  });
});

describe("victory conditions", () => {
  it("gives imposters the win when they equal the civilians (parity)", () => {
    // 3 players, 1 imposter: a wrong ejection leaves 1 civilian vs 1 imposter.
    const r = resolveVotingRound({ ...base, playerIds: ["a", "b", "x"], imposterIds: ["x"], votes: { a: "b", b: "a", x: "b" } });
    expect(r.eliminatedPlayerId).toBe("b");
    expect(r.remainingCivilians).toBe(1);
    expect(r.outcome).toBe("imposters");
  });
  it("keeps playing while civilians outnumber imposters", () => {
    const r = resolveVotingRound({ ...base, playerIds: ["a", "b", "c", "d", "x"], imposterIds: ["x"], votes: { a: "b", c: "b", d: "b", x: "b", b: "a" } });
    expect(r.eliminatedPlayerId).toBe("b");
    expect(r.outcome).toBeNull();
  });
  it("gives imposters the win once the round limit is passed", () => {
    const players = ["a", "b", "c", "d", "e", "x"];
    const votes = { a: "b", b: "a" };
    const early = resolveVotingRound({ ...base, votingRound: 3, quorumMet: false, playerIds: players, imposterIds: ["x"], votes });
    expect(early.maxVotingRounds).toBe(3);
    expect(early.outcome).toBeNull();
    const late = resolveVotingRound({ ...base, votingRound: 4, quorumMet: false, playerIds: players, imposterIds: ["x"], votes });
    expect(late.outcome).toBe("imposters");
  });
  it("shrinks the round limit as imposters are caught", () => {
    const r = resolveVotingRound({ ...base, playerIds: ["a", "b", "c", "d", "e", "f", "g", "x", "y"], imposterIds: ["x", "y"], votes: {} , quorumMet: false });
    expect(r.maxVotingRounds).toBe(4);
  });
});
