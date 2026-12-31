export type GameMode = "classic" | "text";

export type GamePhase = "lobby" | "reveal" | "discussion" | "voting" | "results" | "finished";

export type PlayerRole = "civilian" | "imposter";

export type TeamOutcome = "civilians" | "imposters" | null;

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

/** Smallest non-zero timer a host can configure. Zero means "no timer, the host advances". */
export const TIMER_MIN_SECONDS = 10;
export const DISCUSSION_MAX_SECONDS = 1800;
export const VOTING_MAX_SECONDS = 300;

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

/** The public outcome of one voting round. Points are never part of it (they stay hidden until the match ends). */
export interface VoteResult {
  totals: Record<string, number>;
  leaders: string[];
  caught: boolean;
  eliminatedPlayerId: string | null;
  eliminatedRole: PlayerRole | null;
  votes?: Record<string, string>;
}

export interface RoundScore {
  round: number;
  ejectedPlayerId: string | null;
  points: Record<string, number>;
}

/** Revealed to everybody when a match ends. */
export interface MatchReport {
  outcome: TeamOutcome;
  word: string;
  word_hi: string;
  category: string;
  category_hi: string;
  roles: Record<string, PlayerRole>;
  rounds: RoundScore[];
  points: Record<string, number>;
}

export interface PublicRoom {
  id: string;
  code: string;
  status: "lobby" | "playing" | "finished";
  phase: GamePhase;
  hostPlayerId: string;
  settings: GameSettings;
  players: Player[];
  /** Ids of living players who have a vote on the open ballot (never who they voted for). */
  votedPlayerIds: string[];
  voteCount: number;
  /** Minimum number of voters before the host may end voting. */
  votesNeeded: number;
  votingRound: number;
  tieCount: number;
  pendingTieCandidates: string[];
  /** Changes every time a new ballot opens (voting start or revote). */
  ballotId: number;
  /** Totals from earlier, finished matches only. */
  matchScores: Record<string, number>;
  matchesPlayed: number;
  outcome: TeamOutcome;
  remainingImposters: number;
  /** Imposter limit for the players currently in the room (0 when fewer than 3). */
  imposterLimit: number;
  /** Roles of ejected players (everybody's roles once the match is over). */
  revealedRoles: Record<string, PlayerRole>;
  deadline: number | null;
  serverNow: number;
  result: VoteResult | null;
  report: MatchReport | null;
}

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 20,
  imposterCount: 1,
  discussionSeconds: 180,
  allowLateJoin: false,
  mode: "classic",
  anonymousVoting: true,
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
