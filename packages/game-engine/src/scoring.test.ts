import { describe, expect, it } from "vitest";
import { calculateVoteResult } from "./scoring.js";

const players = ["a", "b", "c"];
describe("Android-compatible round scoring", () => {
  it("catches a unique top-voted imposter", () => {
    const result = calculateVoteResult(players, { a: "b", b: "c", c: "b" }, ["b"]);
    expect(result.caught).toBe(true);
    expect(result.eliminatedPlayerId).toBe("b");
    expect(result.points).toEqual({ a: 1, b: -1, c: 2 });
  });
  it("lets the imposter escape a tie", () => {
    const result = calculateVoteResult(players, { a: "b", b: "a", c: "c" }, ["b"]);
    expect(result.caught).toBe(false);
    expect(result.eliminatedPlayerId).toBeNull();
    expect(result.points.b).toBe(2);
  });
  it("awards the perfect-civilian bonus when everyone is correct", () => {
    const result = calculateVoteResult(players, { a: "b", b: "a", c: "b" }, ["b"]);
    expect(result.points).toEqual({ a: 2, b: 2, c: 2 });
  });
  it("rejects multiple imposters until scoring rules support them", () => {\n    expect(() => calculateVoteResult(players, { a: "b", b: "a", c: "b" }, ["a", "b"])).toThrow(/exactly one/);\n  });\n  it("requires one valid vote from each player", () => {
    expect(() => calculateVoteResult(players, { a: "b" }, ["b"])).toThrow(/exactly one/);
    expect(() => calculateVoteResult(players, { a: "b", b: "b", c: "b" }, ["b"])).toThrow(/themselves/);
  });
});
