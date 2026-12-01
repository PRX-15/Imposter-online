export type GameMode = "classic" | "text";

export type GamePhase =
  | "lobby"
  | "reveal"
  | "discussion"
  | "voting"
  | "results"
  | "finished";

export type PlayerRole = "civilian" | "imposter";

export interface Player {
  id: string;
  name: string;
  connected: boolean;
  isHost: boolean;
  eliminated: boolean;
}

export interface WordEntry {
  word: string;
  word_hi: string;
  category: string;
  category_hi: string;
  hint?: string;
  hint_hi?: string;
}

export interface GameSettings {
  maxPlayers: number;
  imposterCount: number;
  discussionSeconds: number;
  allowLateJoin: boolean;
  mode?: GameMode;
  anonymousVoting?: boolean;
  votingSeconds?: number;
}

export interface PrivateRole {
  role: PlayerRole;
  imposterNames?: string[];
  word: string | null;
  word_hi: string | null;
  hint?: string | null;
  hint_hi?: string | null;
  category: string;
  category_hi: string;
}

export interface VoteResult {
  totals: Record<string, number>;
  leaders: string[];
  caught: boolean;
  eliminatedPlayerId: string | null;
  points: Record<string, number>;
  votes?: Record<string, string>;
}

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 20,
  imposterCount: 1,
  discussionSeconds: 180,
  allowLateJoin: false,
  mode: "classic",
  anonymousVoting: false,
  votingSeconds: 120
};

export function imposterLimitForPlayers(playerCount: number): number {
  if (!Number.isInteger(playerCount) || playerCount < 3 || playerCount > 20) {
    throw new Error("A game requires 3–20 players.");
  }
  if (playerCount <= 6) return 1;
  if (playerCount <= 10) return 2;
  if (playerCount <= 15) return 3;
  return 4;
}
