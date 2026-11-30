import type { VoteResult } from "./types.js";

export type TeamOutcome = "civilians" | "imposters" | null;

export interface RoundResolution {
  vote: VoteResult;
  eliminatedPlayerId: string | null;
  eliminatedImposter: boolean;
  remainingImposters: number;
  remainingCivilians: number;
  votingRound: number;
  maxVotingRounds: number;
  outcome: TeamOutcome;
  needsRevote: boolean;
}

export function calculateVoteResult(
  playerIds: string[],
  votes: Record<string, string>,
  imposterIds: string[]
): VoteResult {
  if (playerIds.length < 3 || playerIds.length > 20) throw new Error("A game requires 3–20 players.");
  if (imposterIds.length < 1 || imposterIds.length > 4 || imposterIds.some(id => !playerIds.includes(id)) || new Set(imposterIds).size !== imposterIds.length) {
    throw new Error("At least one and at most four valid imposters are required.");
  }
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Player IDs must be unique.");
  if (Object.keys(votes).length !== playerIds.length) throw new Error("Every eligible player must cast exactly one vote.");
  const totals: Record<string, number> = Object.fromEntries(playerIds.map(id => [id, 0]));
  for (const [voter, target] of Object.entries(votes)) {
    if (!playerIds.includes(voter) || !playerIds.includes(target)) throw new Error("Invalid vote.");
    if (voter === target) throw new Error("Players cannot vote for themselves.");
    totals[target]++;
  }
  const highest = Math.max(...Object.values(totals));
  const leaders = playerIds.filter(id => totals[id] === highest);
  const eliminatedPlayerId = leaders.length === 1 ? leaders[0] : null;
  const points: Record<string, number> = Object.fromEntries(playerIds.map(id => [id, 0]));
  return { totals, leaders, caught: eliminatedPlayerId !== null && imposterIds.includes(eliminatedPlayerId), eliminatedPlayerId, points };
}

/** Resolve one completed ballot. A tie is rerun only among tied candidates. */
export function resolveVotingRound(
  playerIds: string[],
  votes: Record<string, string>,
  imposterIds: string[],
  votingRound: number,
  tieCount = 0
): RoundResolution {
  if (!Number.isInteger(votingRound) || votingRound < 1) throw new Error("Voting round must be a positive integer.");
  if (tieCount !== 0 && tieCount !== 1) throw new Error("Tie count must be zero or one.");
  const vote = calculateVoteResult(playerIds, votes, imposterIds);
  const needsRevote = vote.leaders.length > 1 && tieCount === 0;
  const eliminatedPlayerId = needsRevote ? null : vote.eliminatedPlayerId;
  const eliminatedImposter = eliminatedPlayerId !== null && imposterIds.includes(eliminatedPlayerId);
  const remainingImposters = imposterIds.length - Number(eliminatedImposter);
  const remainingCivilians = playerIds.length - imposterIds.length -
    Number(eliminatedPlayerId !== null && !eliminatedImposter);
  const maxVotingRounds = imposterIds.length + 2;
  const outcome: TeamOutcome = remainingImposters === 0
    ? "civilians"
    : remainingImposters >= remainingCivilians || votingRound >= maxVotingRounds
      ? "imposters"
      : null;
  return {
    vote,
    eliminatedPlayerId,
    eliminatedImposter,
    remainingImposters,
    remainingCivilians,
    votingRound,
    maxVotingRounds,
    outcome: needsRevote ? null : outcome,
    needsRevote
  };
}
