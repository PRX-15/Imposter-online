import {describe,expect,it} from "vitest";
import {calculateVoteResult,resolveVotingRound} from "./scoring.js";
describe("vote resolution",()=>{
 it("eliminates a uniquely top-voted imposter",()=>{const r=calculateVoteResult(["a","b","c"],{a:"b",b:"c",c:"b"},["b"]);expect(r.caught).toBe(true);expect(r.eliminatedPlayerId).toBe("b");});
 it("rejects invalid voters, targets and incomplete ballots",()=>{expect(()=>calculateVoteResult(["a","b","c"],{a:"b"},["b"])).toThrow(/exactly one/);expect(()=>calculateVoteResult(["a","b","c"],{a:"b",b:"b",c:"b"},["b"])).toThrow(/themselves/);expect(()=>calculateVoteResult(["a","b","c"],{a:"x",b:"a",c:"a"},["b"])).toThrow(/Invalid vote/);});
 it("requests a revote on the first tie and reports tied leaders",()=>{const r=resolveVotingRound(["a","b","c","d"],{a:"b",b:"a",c:"d",d:"c"},["d"],1);expect(r.needsRevote).toBe(true);expect(r.vote.leaders).toEqual(["a","b","c","d"]);expect(r.outcome).toBeNull();});
 it("does not eliminate after a second tie",()=>{const r=resolveVotingRound(["a","b","c","d"],{a:"b",b:"a",c:"d",d:"c"},["d"],1,1);expect(r.needsRevote).toBe(false);expect(r.eliminatedPlayerId).toBeNull();expect(r.outcome).toBeNull();});
 it("keeps the match active while at least one imposter remains",()=>{
  const r=resolveVotingRound(["a","b","c","d","e","f","g"],{a:"d",b:"d",c:"d",d:"a",e:"d",f:"a",g:"a"},["d","e"],1);
  expect(r.remainingImposters).toBe(1);
  expect(r.outcome).toBeNull();
 });
 it("declares civilians winners when the last imposter is eliminated",()=>{const r=resolveVotingRound(["a","b","c","d"],{a:"d",b:"d",c:"d",d:"a"},["d"],1);expect(r.remainingImposters).toBe(0);expect(r.outcome).toBe("civilians");});
 it("does not end the match at parity before the round limit",()=>{const r=resolveVotingRound(["a","b","c","d","e","f","g"],{a:"b",b:"c",c:"b",d:"b",e:"b",f:"g",g:"b"},["a","d"],1);expect(r.outcome).toBeNull();});
 it("does not declare imposters winners at exactly imposters plus two rounds",()=>{const r=resolveVotingRound(["a","b","c","d"],{a:"b",b:"a",c:"a",d:"a"},["b"],3);expect(r.outcome).toBeNull();});
 it("declares imposters winners after more than imposters plus two rounds",()=>{const r=resolveVotingRound(["a","b","c","d"],{a:"b",b:"a",c:"a",d:"a"},["b"],4);expect(r.outcome).toBe("imposters");});
});
