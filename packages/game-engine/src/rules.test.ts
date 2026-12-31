import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  assignRoles,
  chooseWord,
  imposterLimitForPlayers,
  quorumReached,
  validateSettings,
  validateVote,
  votesNeeded,
  type Player,
  type WordEntry
} from "./index.js";

const players = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, connected: true, isHost: i === 0, eliminated: false }));
const word: WordEntry = { word: "Tea", word_hi: "चाय", category: "Drinks", category_hi: "पेय" };

describe("imposter limits", () => {
  it("follows the player-count table", () => {
    expect([3, 6, 7, 10, 11, 15, 16, 20].map(imposterLimitForPlayers)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it("rejects player counts outside 3-20", () => {
    expect(() => imposterLimitForPlayers(2)).toThrow();
    expect(() => imposterLimitForPlayers(21)).toThrow();
  });
});

describe("settings validation", () => {
  it("accepts the defaults", () => expect(() => validateSettings(DEFAULT_SETTINGS)).not.toThrow());
  it("limits imposters by room capacity", () => {
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, maxPlayers: 6, imposterCount: 2 })).toThrow();
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, maxPlayers: 20, imposterCount: 4 })).not.toThrow();
  });
  it("allows free-entry timers within the maximums", () => {
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, discussionSeconds: 437, votingSeconds: 93 })).not.toThrow();
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, discussionSeconds: 1800, votingSeconds: 300 })).not.toThrow();
  });
  it("rejects timers above the maximums or below ten seconds", () => {
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, discussionSeconds: 1801 })).toThrow();
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, votingSeconds: 301 })).toThrow();
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, discussionSeconds: 5 })).toThrow();
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, votingSeconds: 9 })).toThrow();
  });
  it("treats zero as no timer", () => {
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, discussionSeconds: 0, votingSeconds: 0 })).not.toThrow();
  });
  it("rejects unknown modes", () => {
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, mode: "weird" as never })).toThrow();
  });
});

describe("role assignment", () => {
  it("gives civilians the word and imposters only the hint", () => {
    const roles = assignRoles(players(5), word, 1, () => 0.3);
    const imposters = Object.values(roles).filter((r) => r.role === "imposter");
    expect(imposters).toHaveLength(1);
    expect(imposters[0].word).toBeNull();
    expect(imposters[0].hint).toBe("Drinks");
    for (const role of Object.values(roles)) if (role.role === "civilian") expect(role.word).toBe("Tea");
  });
  it("refuses more imposters than the player count allows", () => {
    expect(() => assignRoles(players(6), word, 2)).toThrow();
  });
});

describe("word choice", () => {
  const pool: WordEntry[] = ["A", "B", "C"].map((w) => ({ word: w, word_hi: w, category: "X", category_hi: "X" }));
  it("never returns a used word while unused words remain", () => {
    const used = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const next = chooseWord(pool, used);
      expect(used.has(next.word)).toBe(false);
      used.add(next.word);
    }
    expect(used.size).toBe(3);
  });
  it("falls back to the whole pool when everything is used", () => {
    expect(() => chooseWord(pool, new Set(["A", "B", "C"]))).not.toThrow();
  });
  it("throws on an empty database", () => expect(() => chooseWord([])).toThrow());
});

describe("votes", () => {
  const ids = ["a", "b", "c"];
  it("blocks self-votes", () => expect(() => validateVote("a", "a", ids)).toThrow(/themselves/));
  it("allows changing a vote (no already-voted check)", () => {
    expect(() => validateVote("a", "b", ids)).not.toThrow();
    expect(() => validateVote("a", "c", ids)).not.toThrow();
  });
  it("restricts revotes to the allowed targets", () => {
    expect(() => validateVote("a", "c", ids, ["b"])).toThrow(/tied/);
  });
  it("rejects players who are not eligible", () => expect(() => validateVote("x", "a", ids)).toThrow());
});

describe("voting quorum", () => {
  it("needs half the living players, rounded up", () => {
    expect([2, 3, 4, 5, 20].map(votesNeeded)).toEqual([1, 2, 2, 3, 10]);
  });
  it("checks the quorum", () => {
    expect(quorumReached(2, 4)).toBe(true);
    expect(quorumReached(1, 4)).toBe(false);
    expect(quorumReached(0, 0)).toBe(false);
  });
});
