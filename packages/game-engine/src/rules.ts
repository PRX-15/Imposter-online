import {
  DEFAULT_SETTINGS,
  DISCUSSION_MAX_SECONDS,
  TIMER_MIN_SECONDS,
  VOTING_MAX_SECONDS,
  imposterLimitForPlayers,
  type GameSettings,
  type Player,
  type PrivateRole,
  type WordEntry
} from "./types.js";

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

function validateTimer(label: string, seconds: number, max: number): void {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > max) {
    throw new Error(`${label} must be between 0 and ${max} seconds.`);
  }
  if (seconds !== 0 && seconds < TIMER_MIN_SECONDS) {
    throw new Error(`${label} must be at least ${TIMER_MIN_SECONDS} seconds (or 0 for no timer).`);
  }
}

export function validateSettings(settings: GameSettings): void {
  if (!Number.isInteger(settings.maxPlayers) || settings.maxPlayers < 3 || settings.maxPlayers > 20) {
    throw new Error("Maximum players must be between 3 and 20.");
  }
  const cap = imposterLimitForPlayers(settings.maxPlayers);
  if (!Number.isInteger(settings.imposterCount) || settings.imposterCount < 1 || settings.imposterCount > cap) {
    throw new Error(`Imposter count must be between 1 and ${cap} for this room capacity.`);
  }
  if (settings.mode !== undefined && settings.mode !== "classic" && settings.mode !== "text") {
    throw new Error("Game mode must be classic or text.");
  }
  if (settings.anonymousVoting !== undefined && typeof settings.anonymousVoting !== "boolean") {
    throw new Error("Anonymous voting must be on or off.");
  }
  validateTimer("Discussion duration", settings.discussionSeconds, DISCUSSION_MAX_SECONDS);
  validateTimer("Voting duration", settings.votingSeconds ?? 0, VOTING_MAX_SECONDS);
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
  return Object.fromEntries(
    players.map((player, index) => [
      player.id,
      imposters.has(index)
        ? {
            role: "imposter",
            word: null,
            word_hi: null,
            hint: word.hint ?? word.category,
            hint_hi: word.hint_hi ?? word.category_hi,
            category: word.category,
            category_hi: word.category_hi
          }
        : {
            role: "civilian",
            word: word.word,
            word_hi: word.word_hi,
            hint: null,
            hint_hi: null,
            category: word.category,
            category_hi: word.category_hi
          }
    ])
  );
}

/**
 * Picks a word that has not been used yet. Callers track `usedWords` and reset it once the whole
 * pool has been used; if every word is somehow used the whole pool is eligible again.
 */
export function chooseWord(
  words: WordEntry[],
  usedWords: ReadonlySet<string> = new Set(),
  random: () => number = Math.random
): WordEntry {
  if (words.length === 0) throw new Error("The word database is empty.");
  const unused = words.filter((entry) => !usedWords.has(entry.word));
  const candidates = unused.length > 0 ? unused : words;
  return candidates[Math.floor(random() * candidates.length)];
}

/** Number of living players that must have voted before voting may be closed early (half, rounded up). */
export function votesNeeded(eligibleCount: number): number {
  return Math.ceil(eligibleCount / 2);
}

export function quorumReached(votedCount: number, eligibleCount: number): boolean {
  return eligibleCount > 0 && votedCount >= votesNeeded(eligibleCount);
}

/** Validates a single ballot choice. Changing an earlier vote is allowed; voting for yourself is not. */
export function validateVote(
  voterId: string,
  targetId: string,
  eligiblePlayerIds: string[],
  allowedTargetIds: string[] = eligiblePlayerIds
): void {
  if (!eligiblePlayerIds.includes(voterId) || !eligiblePlayerIds.includes(targetId)) {
    throw new Error("Invalid voter or target.");
  }
  if (voterId === targetId) throw new Error("Players cannot vote for themselves.");
  if (!allowedTargetIds.includes(targetId)) throw new Error("A revote must target one of the tied candidates.");
}
