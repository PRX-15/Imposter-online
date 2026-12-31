import type { TeamOutcome } from "./types.js";

export type { TeamOutcome } from "./types.js";

export interface RoundInput {
  /** Living players at the start of the round. */
  playerIds: string[];
  /** Living imposters at the start of the round. */
  imposterIds: string[];
  /** voter id -> target id (the final ballot of the round). */
  votes: Record<string, string>;
  /** 1-based number of the round being resolved. */
  votingRound: number;
  /** True when this ballot is the revote after a tie. */
  isRevote: boolean;
  /** True when enough living players voted for the ballot to count. */
  quorumMet: boolean;
}

export interface RoundResolution {
  totals: Record<string, number>;
  leaders: string[];
  eliminatedPlayerId: string | null;
  eliminatedImposter: boolean;
  needsRevote: boolean;
  remainingImposters: number;
  remainingCivilians: number;
  votingRound: number;
  maxVotingRounds: number;
  outcome: TeamOutcome;
  /** Points earned this round. Hidden from players until the match ends. */
  points: Record<string, number>;
}

export const POINTS = {
  correctVote: 1,
  wrongVote: -1,
  allCiviliansCorrectBonus: 1,
  imposterSurvives: 2,
  imposterCaught: -1
} as const;

export function resolveVotingRound(input: RoundInput): RoundResolution {
  const { playerIds, imposterIds, votes, votingRound, isRevote, quorumMet } = input;
  if (!Number.isInteger(votingRound) || votingRound < 1) throw new Error("Voting round must be a positive integer.");
  if (playerIds.length < 2 || playerIds.length > 20) throw new Error("A round needs 2–20 living players.");
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Player IDs must be unique.");
  if (new Set(imposterIds).size !== imposterIds.length || imposterIds.some((id) => !playerIds.includes(id))) {
    throw new Error("Imposters must be unique living players.");
  }
  const imposterSet = new Set(imposterIds);
  const civilianIds = playerIds.filter((id) => !imposterSet.has(id));

  // Only valid ballots count: living voter, living target, never yourself.
  const valid: Record<string, string> = {};
  for (const [voter, target] of Object.entries(votes)) {
    if (playerIds.includes(voter) && playerIds.includes(target) && voter !== target) valid[voter] = target;
  }
  const totals: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  for (const target of Object.values(valid)) totals[target]++;
  const highest = Math.max(0, ...Object.values(totals));
  const leaders = highest > 0 ? playerIds.filter((id) => totals[id] === highest) : [];

  const needsRevote = quorumMet && leaders.length > 1 && !isRevote;
  const eliminatedPlayerId = !needsRevote && quorumMet && leaders.length === 1 ? leaders[0] : null;
  const eliminatedImposter = eliminatedPlayerId !== null && imposterSet.has(eliminatedPlayerId);

  const points: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  if (!needsRevote) {
    for (const civilian of civilianIds) {
      const target = valid[civilian];
      if (target === undefined) continue;
      points[civilian] += imposterSet.has(target) ? POINTS.correctVote : POINTS.wrongVote;
    }
    const everyCivilianVotedImposter =
      civilianIds.length > 0 && civilianIds.every((id) => valid[id] !== undefined && imposterSet.has(valid[id]));
    if (everyCivilianVotedImposter) for (const civilian of civilianIds) points[civilian] += POINTS.allCiviliansCorrectBonus;
    for (const imposter of imposterIds) {
      points[imposter] += imposter === eliminatedPlayerId ? POINTS.imposterCaught : POINTS.imposterSurvives;
    }
  }

  const remainingImposters = imposterIds.length - Number(eliminatedImposter);
  const remainingCivilians = civilianIds.length - Number(eliminatedPlayerId !== null && !eliminatedImposter);
  const maxVotingRounds = imposterIds.length + 2;
  let outcome: TeamOutcome = null;
  if (!needsRevote) {
    if (remainingImposters === 0) outcome = "civilians";
    else if (remainingImposters >= remainingCivilians) outcome = "imposters";
    else if (votingRound > maxVotingRounds) outcome = "imposters";
  }

  return {
    totals,
    leaders,
    eliminatedPlayerId,
    eliminatedImposter,
    needsRevote,
    remainingImposters,
    remainingCivilians,
    votingRound,
    maxVotingRounds,
    outcome,
    points
  };
}
