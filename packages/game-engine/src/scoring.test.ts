import { describe, expect, it } from "vitest";
import { calculateVoteResult } from "./scoring.js";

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
