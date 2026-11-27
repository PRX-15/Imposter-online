export type GameMode = "local" | "online";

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
}

export interface GameSettings {
  maxPlayers: number;
  imposterCount: number;
  discussionSeconds: number;
  allowLateJoin: boolean;
}

export interface PrivateRole {
  role: PlayerRole;
  word: string | null;
  word_hi: string | null;
  category: string;
  category_hi: string;
}

export interface VoteResult {
  totals: Record<string, number>;
  leaders: string[];
  caught: boolean;
  eliminatedPlayerId: string | null;
  points: Record<string, number>;
}

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 20,
  imposterCount: 1,
  discussionSeconds: 180,
  allowLateJoin: false
};
