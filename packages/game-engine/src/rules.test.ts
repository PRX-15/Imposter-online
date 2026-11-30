import { describe, expect, it } from "vitest";
import { assignRoles, chooseWord, validatePlayerNames, validateSettings, validateVote } from "./rules.js";
import { DEFAULT_SETTINGS, imposterLimitForPlayers, type Player } from "./types.js";

const players: Player[] = Array.from({ length: 20 }, (_, index) => ({
  id: `p${index}`, name: `Player ${index + 1}`, connected: true, isHost: index === 0, eliminated: false
}));
const word = { word: "Mango", word_hi: "आम", category: "Fruits", category_hi: "फल", hint: "Orchard", hint_hi: "बाग़" };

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
  it("sets imposter limits from player count", () => {
    expect([3, 6, 7, 10, 11, 15, 16, 20].map(imposterLimitForPlayers)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it("validates settings and both timer limits", () => {
    validateSettings(DEFAULT_SETTINGS);
    validateSettings({ ...DEFAULT_SETTINGS, maxPlayers: 20, imposterCount: 4, discussionSeconds: 1800, votingSeconds: 300 });
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, maxPlayers: 6, imposterCount: 2 })).toThrow(/between 1 and 1/);
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, discussionSeconds: 1801 })).toThrow(/1800/);
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, votingSeconds: 301 })).toThrow(/300/);
  });
  it("assigns the configured number of imposters and keeps the word private", () => {
    const roles = assignRoles(players, word, 4, () => 0.42);
    expect(Object.values(roles).filter((role) => role.role === "imposter")).toHaveLength(4);
    expect(Object.values(roles).filter((role) => role.role === "imposter").map(role => role.hint)).toEqual(["Orchard","Orchard","Orchard","Orchard"]);
    expect(Object.values(roles).filter((role) => role.role === "civilian").every(role => role.word === "Mango")).toBe(true);
  });
  it("rejects too many imposters for a given player count", () => {
    expect(() => assignRoles(players.slice(0, 5), word, 2)).toThrow(/between 1 and 1/);
    expect(() => assignRoles(players.slice(0, 7), word, 3)).toThrow(/between 1 and 2/);
  });
  it("never gives the secret word to an imposter", () => {
    const roles = assignRoles(players.slice(0, 3), word, 1, () => 0);
    expect(Object.values(roles).find(role => role.role === "imposter")).toMatchObject({
      word: null, word_hi: null, hint: "Orchard", hint_hi: "बाग़", category: "Fruits", category_hi: "फल"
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
