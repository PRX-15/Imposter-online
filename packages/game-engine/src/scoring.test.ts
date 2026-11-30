import { describe, expect, it } from "vitest";
import { calculateVoteResult, resolveVotingRound } from "./scoring.js";

describe("multi-imposter vote resolution", () => {
  it("eliminates a uniquely top-voted imposter", () => {
    const result = calculateVoteResult(["a", "b", "c"], { a: "b", b: "c", c: "b" }, ["b"]);
    expect(result.caught).toBe(true);
    expect(result.eliminatedPlayerId).toBe("b");
  });
  it("does not eliminate on a tie", () => {
    const result = calculateVoteResult(["a", "b", "c"], { a: "b", b: "c", c: "a" }, ["b"]);
    expect(result.caught).toBe(false);
    expect(result.eliminatedPlayerId).toBeNull();
    expect(result.leaders).toHaveLength(3);
  });
  it("supports multiple imposters", () => {
    const result = calculateVoteResult(["a","b","c","d","e","f","g"], {a:"b",b:"c",c:"b",d:"b",e:"b",f:"g",g:"b"}, ["b","g"]);
    expect(result.caught).toBe(true);
    expect(result.eliminatedPlayerId).toBe("b");
    expect(result.points).toEqual({a:0,b:0,c:0,d:0,e:0,f:0,g:0});
  });
  it("rejects invalid imposter sets", () => {
    expect(() => calculateVoteResult(["a","b","c"], {a:"b",b:"c",c:"b"}, [])).toThrow(/imposters/);
    expect(() => calculateVoteResult(["a","b","c"], {a:"b",b:"c",c:"b"}, ["x"])).toThrow(/imposters/);
  });
  it("rejects incomplete and self votes", () => {
    expect(() => calculateVoteResult(["a","b","c"], {a:"b"}, ["b"])).toThrow(/exactly one/);
    expect(() => calculateVoteResult(["a","b","c"], {a:"b",b:"b",c:"b"}, ["b"])).toThrow(/themselves/);
  });
});

describe("round resolution", () => {
  const ids = ["a", "b", "c", "d"];
  it("requests a revote among the tied leaders on the first tie", () => {
    const result = resolveVotingRound(ids, { a: "b", b: "a", c: "d", d: "c" }, ["d"], 1, 0);
    expect(result.needsRevote).toBe(true);
    expect(result.eliminatedPlayerId).toBeNull();
    expect(result.outcome).toBeNull();
  });
  it("does not eliminate anyone after a second tie and counts only one round", () => {
    const result = resolveVotingRound(ids, { a: "b", b: "a", c: "d", d: "c" }, ["d"], 1, 1);
    expect(result.needsRevote).toBe(false);
    expect(result.eliminatedPlayerId).toBeNull();
    expect(result.votingRound).toBe(1);
  });
  it("declares civilians the winners when the final imposter is eliminated", () => {
    const result = resolveVotingRound(ids, { a: "d", b: "d", c: "d", d: "a" }, ["d"], 1);
    expect(result.eliminatedImposter).toBe(true);
    expect(result.remainingImposters).toBe(0);
    expect(result.outcome).toBe("civilians");
  });
  it("declares imposters the winners when they reach parity", () => {
    const result = resolveVotingRound(ids, { a: "b", b: "c", c: "b", d: "b" }, ["a", "d"], 1);
    expect(result.remainingImposters).toBe(2);
    expect(result.remainingCivilians).toBe(2);
    expect(result.outcome).toBe("imposters");
  });
  it("declares imposters the winners after imposter count plus two voting rounds", () => {
    const result = resolveVotingRound(ids, { a: "b", b: "a", c: "a", d: "a" }, ["b"], 3);
    expect(result.outcome).toBe("imposters");
  });
});