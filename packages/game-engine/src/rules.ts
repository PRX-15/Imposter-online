import { DEFAULT_SETTINGS, imposterLimitForPlayers, type GameSettings, type Player, type PrivateRole, type WordEntry } from "./types.js";

export function validatePlayerNames(names: string[], maxPlayers = DEFAULT_SETTINGS.maxPlayers): string[] {
  if (names.length < 3 || names.length > maxPlayers) {
    throw new Error(`Player count must be between 3 and ${maxPlayers}.`);
  }
  const cleaned = names.map((name) => name.trim());
  if (cleaned.some((name) => name.length === 0 || name.length > 24)) {
    throw new Error("Player names must contain 1–24 characters.");
  }
  const normalized = cleaned.map((name) => name.toLocaleLowerCase());
  if (new Set(normalized).size !== normalized.length) throw new Error("Player names must be unique.");
  return cleaned;
}

export function validateSettings(settings: GameSettings): void {
  if (!Number.isInteger(settings.maxPlayers) || settings.maxPlayers < 3 || settings.maxPlayers > 20) {
    throw new Error("Maximum players must be between 3 and 20.");
  }
  const cap = imposterLimitForPlayers(settings.maxPlayers);
  if (!Number.isInteger(settings.imposterCount) || settings.imposterCount < 1 || settings.imposterCount > cap) {
    throw new Error(`Imposter count must be between 1 and ${cap} for this room capacity.`);
  }
  if (!Number.isInteger(settings.discussionSeconds) || settings.discussionSeconds < 0 || settings.discussionSeconds > 1800) {
    throw new Error("Discussion duration must be between 0 and 1800 seconds.");
  }
  const votingSeconds = settings.votingSeconds ?? 0;
  if (!Number.isInteger(votingSeconds) || votingSeconds < 0 || votingSeconds > 300) {
    throw new Error("Voting duration must be between 0 and 300 seconds.");
  }
}

export function assignRoles(
  players: Player[],
  word: WordEntry,
  imposterCount: number,
  random: () => number = Math.random
): Record<string, PrivateRole> {
  if (players.length < 3 || players.length > 20) throw new Error("A game requires 3–20 players.");
  const cap = imposterLimitForPlayers(players.length);
  if (!Number.isInteger(imposterCount) || imposterCount < 1 || imposterCount > cap) {
    throw new Error(`Imposter count must be between 1 and ${cap} for this player count.`);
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
      ? { role: "imposter", word: null, word_hi: null, hint: word.hint ?? word.category, hint_hi: word.hint_hi ?? word.category_hi, category: word.category, category_hi: word.category_hi }
      : { role: "civilian", word: word.word, word_hi: word.word_hi, hint: null, hint_hi: null, category: word.category, category_hi: word.category_hi }
  ]));
}

export function chooseWord(words: WordEntry[], lastWord?: string, random: () => number = Math.random): WordEntry {
  if (words.length === 0) throw new Error("The word database is empty.");
  const candidates = words.length > 1 && lastWord ? words.filter((entry) => entry.word !== lastWord) : words;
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
