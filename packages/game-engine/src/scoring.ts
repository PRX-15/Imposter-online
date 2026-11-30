import type { VoteResult } from "./types.js";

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
  if (Object.keys(votes).length !== playerIds.length) throw new Error("Every player must cast exactly one vote.");
  const totals: Record<string, number> = Object.fromEntries(playerIds.map(id => [id, 0]));
  for (const [voter, target] of Object.entries(votes)) {
    if (!playerIds.includes(voter) || !playerIds.includes(target)) throw new Error("Invalid vote.");
    if (voter === target) throw new Error("Players cannot vote for themselves.");
    totals[target]++;
  }
  const highest = Math.max(...Object.values(totals));
  const leaders = playerIds.filter(id => totals[id] === highest);
  const caught = leaders.length === 1 && imposterIds.includes(leaders[0]);
  const eliminatedPlayerId = leaders.length === 1 ? leaders[0] : null;
  const points: Record<string, number> = Object.fromEntries(playerIds.map(id => [id, 0]));
  return { totals, leaders, caught, eliminatedPlayerId, points };
}
