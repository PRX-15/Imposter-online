import type { VoteResult } from "./types.js";

export function calculateVoteResult(playerIds:string[],votes:Record<string,string>,imposterIds:string[]):VoteResult{
 if(playerIds.length<3||playerIds.length>20)throw new Error("A game requires 3–20 players.");
 if(imposterIds.length!==1||!playerIds.includes(imposterIds[0]))throw new Error("The current scoring rules require exactly one valid imposter.");
 if(new Set(playerIds).size!==playerIds.length)throw new Error("Player IDs must be unique.");
 if(Object.keys(votes).length!==playerIds.length)throw new Error("Every player must cast exactly one vote.");
 const totals:Record<string,number>=Object.fromEntries(playerIds.map(id=>[id,0]));
 for(const [voter,target] of Object.entries(votes)){
  if(!playerIds.includes(voter)||!playerIds.includes(target))throw new Error("Invalid vote.");
  if(voter===target)throw new Error("Players cannot vote for themselves.");
  totals[target]++;
 }
 const highest=Math.max(...Object.values(totals)),leaders=playerIds.filter(id=>totals[id]===highest);
 const imposterId=imposterIds[0],caught=leaders.length===1&&leaders[0]===imposterId;
 const civilianIds=playerIds.filter(id=>id!==imposterId);
 const allCiviliansCorrect=civilianIds.every(id=>votes[id]===imposterId);
 const points:Record<string,number>=Object.fromEntries(playerIds.map(id=>[id,0]));
 points[imposterId]=caught?-1:2;
 for(const id of civilianIds){const correct=votes[id]===imposterId;points[id]=correct?1:-1;if(allCiviliansCorrect&&correct)points[id]++;}
 return {totals,leaders,caught,eliminatedPlayerId:leaders.length===1?leaders[0]:null,points};
}
