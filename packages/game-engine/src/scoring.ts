import type { VoteResult } from "./types.js";

export function calculateVoteResult(
  playerIds: string[],
  votes: Record<string, string>,
  imposterIds: string[]
): VoteResult {
  if (playerIds.length < 3 || playerIds.length > 20) throw new Error("A game requires 3–20 players.");
  if (imposterIds.length < 1 || imposterIds.length >= playerIds.length) throw new Error("Invalid imposter count.");
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Player IDs must be unique.");
  if (imposterIds.some((id) => !playerIds.includes(id))) throw new Error("Unknown imposter.");
  if (Object.keys(votes).length !== playerIds.length) throw new Error("Every player must cast exactly one vote.");

  const totals: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  for (const [voter, target] of Object.entries(votes)) {
    if (!playerIds.includes(voter) || !playerIds.includes(target)) throw new Error("Invalid vote.");
    if (voter === target) throw new Error("Players cannot vote for themselves.");
    totals[target] += 1;
  }

  const highest = Math.max(...Object.values(totals));
  const leaders = playerIds.filter((id) => totals[id] === highest);
  const caught = leaders.length === 1 && imposterIds.includes(leaders[0]);
  const eliminatedPlayerId = leaders.length === 1 ? leaders[0] : null;
  const civilianIds = playerIds.filter((id) => !imposterIds.includes(id));
  const allCiviliansCorrect = civilianIds.every((id) => votes[id] === imposterIds[0]);
  const points: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));

  // This scoring contract follows the current Android game's single-imposter rules.
  // Multiple-imposter rooms are supported for role assignment; scoring generalizes
  // to a civilian successfully identifying any imposter, with caught only when all
  // top-voted leaders are uniquely a single imposter (no tie).
  for (const imposterId of imposterIds) points[imposterId] = caught ? -1 : 2;
  for (const civilianId of civilianIds) {
    const correct = imposterIds.includes(votes[civilianId]);
    points[civilianId] = correct ? 1 : -1;
    if (allCiviliansCorrect && correct) points[civilianId] += 1;
  }
  return { totals, leaders, caught, eliminatedPlayerId, points };
}
