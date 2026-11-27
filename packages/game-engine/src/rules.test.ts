import { describe, expect, it } from "vitest";
import { assignRoles, chooseWord, validatePlayerNames, validateSettings, validateVote } from "./rules.js";
import { DEFAULT_SETTINGS, type Player } from "./types.js";

const players: Player[] = Array.from({ length: 20 }, (_, index) => ({
  id: `p${index}`, name: `Player ${index + 1}`, connected: true, isHost: index === 0, eliminated: false
}));
const word = { word: "Mango", word_hi: "आम", category: "Fruits", category_hi: "फल" };

describe("game rules", () => {
  it("accepts 3 through 20 unique player names", () => {
    expect(validatePlayerNames(["A", "B", "C"])).toHaveLength(3);
    expect(validatePlayerNames(Array.from({ length: 20 }, (_, i) => `P${i}`))).toHaveLength(20);
  });
  it("rejects duplicate, blank and excessive player names", () => {
    expect(() => validatePlayerNames(["A", "a", "C"])).toThrow(/unique/);
    expect(() => validatePlayerNames(["A", " ", "C"])).toThrow();
    expect(() => validatePlayerNames(Array.from({ length: 21 }, (_, i) => `P${i}`))).toThrow();
  });
  it("validates room settings", () => {
    validateSettings(DEFAULT_SETTINGS);
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, imposterCount: 2 })).toThrow(/exactly one/);
  });
  it("assigns exactly one imposter", () => {
    const roles = assignRoles(players, word, 1, () => 0.42);
    expect(Object.values(roles).filter((role) => role.role === "imposter")).toHaveLength(1);
    expect(roles.p0.word).toBe("Mango");
  });
  it("rejects multiple imposters until scoring rules support them", () => {\n    expect(() => assignRoles(players.slice(0, 5), word, 2)).toThrow(/exactly one/);\n  });\n  it("never gives the word to an imposter", () => {
    const roles = assignRoles(players.slice(0, 3), word, 1, () => 0);
    expect(Object.values(roles).find((role) => role.role === "imposter")).toMatchObject({
      word: null, word_hi: null, category: "Fruits", category_hi: "फल"
    });
  });
  it("avoids immediately repeating a word when alternatives exist", () => {
    expect(chooseWord([word, { ...word, word: "Apple" }], "Mango", () => 0).word).toBe("Apple");
  });
  it("rejects self-votes and duplicate votes", () => {
    expect(() => validateVote("p1", "p1", ["p1", "p2", "p3"], {})).toThrow();
    expect(() => validateVote("p1", "p2", ["p1", "p2", "p3"], { p1: "p3" })).toThrow();
  });
});
