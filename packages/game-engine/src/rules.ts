import { DEFAULT_SETTINGS, type GameSettings, type Player, type PrivateRole, type WordEntry } from "./types.js";

export function validatePlayerNames(names: string[], maxPlayers = DEFAULT_SETTINGS.maxPlayers): string[] {
  if (names.length < 3 || names.length > maxPlayers) {
    throw new Error(`Player count must be between 3 and ${maxPlayers}.`);
  }

  const cleaned = names.map((name) => name.trim());
  if (cleaned.some((name) => name.length === 0 || name.length > 24)) {
    throw new Error("Player names must contain 1–24 characters.");
  }

  const normalized = cleaned.map((name) => name.toLocaleLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    throw new Error("Player names must be unique.");
  }
  return cleaned;
}

export function validateSettings(settings: GameSettings): void {
  if (!Number.isInteger(settings.maxPlayers) || settings.maxPlayers < 3 || settings.maxPlayers > 20) {
    throw new Error("Maximum players must be between 3 and 20.");
  }
  if (!Number.isInteger(settings.imposterCount) || settings.imposterCount < 1 || settings.imposterCount >= settings.maxPlayers) {
    throw new Error("Imposter count must be at least 1 and less than the player limit.");
  }
  if (!Number.isInteger(settings.discussionSeconds) || settings.discussionSeconds < 15 || settings.discussionSeconds > 3600) {
    throw new Error("Discussion duration must be between 15 and 3600 seconds.");
  }
}

export function assignRoles(
  players: Player[],
  word: WordEntry,
  imposterCount: number,
  random: () => number = Math.random
): Record<string, PrivateRole> {
  if (players.length < 3 || players.length > 20) throw new Error("A game requires 3–20 players.");
  if (!Number.isInteger(imposterCount) || imposterCount < 1 || imposterCount >= players.length) {
    throw new Error("Invalid imposter count.");
  }

  const indexes = players.map((_, index) => index);
  for (let i = indexes.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  const imposters = new Set(indexes.slice(0, imposterCount));
  return Object.fromEntries(players.map((player, index) => [
    player.id,
    imposters.has(index)
      ? { role: "imposter", word: null, word_hi: null, category: word.category, category_hi: word.category_hi }
      : { role: "civilian", word: word.word, word_hi: word.word_hi, category: word.category, category_hi: word.category_hi }
  ]));
}

export function chooseWord(words: WordEntry[], lastWord?: string, random: () => number = Math.random): WordEntry {
  if (words.length === 0) throw new Error("The word database is empty.");
  const candidates = words.length > 1 && lastWord
    ? words.filter((entry) => entry.word !== lastWord)
    : words;
  return candidates[Math.floor(random() * candidates.length)];
}

export function validateVote(
  voterId: string,
  targetId: string,
  eligiblePlayerIds: string[],
  existingVotes: Record<string, string>
): void {
  if (!eligiblePlayerIds.includes(voterId) || !eligiblePlayerIds.includes(targetId)) {
    throw new Error("Invalid voter or target.");
  }
  if (voterId === targetId) throw new Error("Players cannot vote for themselves.");
  if (Object.hasOwn(existingVotes, voterId)) throw new Error("This player has already voted.");
}
