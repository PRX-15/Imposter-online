import {describe,expect,it} from "vitest";
import {RoomManager} from "./room-manager.js";
import type {WordEntry} from "@imposter/game-engine";
const words:WordEntry[]=[{word:"Mango",word_hi:"आम",category:"Fruits",category_hi:"फल"},{word:"Apple",word_hi:"सेब",category:"Fruits",category_hi:"फल"}];
function setup(count=4,imposterCount=1){
 const m=new RoomManager(words);
 const created=m.create("Host",{maxPlayers:20,imposterCount,discussionSeconds:180,votingSeconds:120,allowLateJoin:false,mode:"classic",anonymousVoting:false},"s0");
 const host={playerId:created.playerId,roomCode:created.roomCode,roomId:created.roomId,snapshot:created.snapshot};
 const joined:Array<{playerId:string;snapshot:typeof created.snapshot}>=[{playerId:host.playerId,snapshot:host.snapshot}];
 for(let i=1;i<count;i++){const next=m.join(host.roomCode,`P${i}`,`s${i}`);joined.push({playerId:next.playerId,snapshot:next.snapshot});}
 return {m,host,joined,code:host.roomCode,ids:joined.map(p=>p.playerId)};
}
function begin(m:RoomManager,code:string,hostId:string){
 m.start(code,hostId);m.transition(code,hostId,"discussion");m.transition(code,hostId,"voting");
}
function voteAll(m:RoomManager,code:string,ids:string[],imposter:string,eliminateImposter=true){
 for(const voter of ids){
  const target=voter===imposter?ids.find(id=>id!==imposter)!:(eliminateImposter?imposter:ids.find(id=>id!==voter&&id!==imposter)!);
  m.vote(code,voter,target);
 }
}

describe("room manager",()=>{
 it("creates public room state without secret word or roles",()=>{const m=new RoomManager(words),r=m.create("Host",undefined,"s1");expect(JSON.stringify(r.snapshot)).not.toContain("Mango");expect(r.snapshot).not.toHaveProperty("word");expect(r.snapshot.players[0]).not.toHaveProperty("role");});
 it("joins guests and rejects duplicate nicknames",()=>{const m=new RoomManager(words),r=m.create("Host",undefined,"s1");expect(m.join(r.roomCode,"Guest","s2").snapshot.players).toHaveLength(2);expect(()=>m.join(r.roomCode,"host","s3")).toThrow(/taken/);});
 it("does not disclose private roles through public room state",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  const snapshot=m.getPublicRoom(code);
  expect(JSON.stringify(snapshot)).not.toContain("Mango");
  expect(JSON.stringify(snapshot)).not.toContain("imposterNames");
  expect(snapshot.players.every(player=>!Object.hasOwn(player,"role"))).toBe(true);
  for(const id of ids){
   const role=m.role(code,id);
   expect(role.role==="imposter"?role.word:null).toBeNull();
  }
 });
 it("rejects role retrieval for a player without an assigned role",()=>{
  const m=new RoomManager(words);
  const room=m.create("Host",undefined,"socket-host");
  expect(()=>m.role(room.roomCode,"forged-player-id")).toThrow(/Role unavailable/);
 });
 it("enforces host-only start and assigns private roles",()=>{const {m,host,code}=setup();expect(()=>m.start(code,"bad")).toThrow(/host/);begin(m,code,host.playerId);expect(m.role(code,host.playerId).category).toBe("Fruits");});
 it("removes disconnected players immediately",()=>{const {m,host,code,joined}=setup();begin(m,code,host.playerId);const player=joined[3];m.disconnect("s3");expect(m.getPublicRoom(code).players.map(p=>p.id)).not.toContain(player.playerId);});
 it("uses the engine\'s tie rule and restricts the revote to tied candidates",()=>{const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);m.vote(code,ids[0],ids[1]);m.vote(code,ids[1],ids[0]);m.vote(code,ids[2],ids[3]);const tie=m.vote(code,ids[3],ids[2]);expect(tie.needsRevote).toBe(true);expect(tie.tieCandidates).toHaveLength(4);expect(tie.snapshot.phase).toBe("voting");expect(tie.snapshot.voteCount).toBe(0);});
 it("preserves the anonymous voting setting in public room snapshots",()=>{
  const m=new RoomManager(words),r=m.create("Host",{maxPlayers:10,imposterCount:1,discussionSeconds:180,votingSeconds:120,allowLateJoin:false,mode:"classic",anonymousVoting:true},"s0");
  expect(r.snapshot.settings.anonymousVoting).toBe(true);
 });
 it("does not eliminate anyone after a second tied ballot",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  m.vote(code,ids[0],ids[1]);m.vote(code,ids[1],ids[0]);m.vote(code,ids[2],ids[3]);const first=m.vote(code,ids[3],ids[2]);
  expect(first.needsRevote).toBe(true);
  m.vote(code,ids[0],ids[1]);m.vote(code,ids[1],ids[0]);m.vote(code,ids[2],ids[3]);const second=m.vote(code,ids[3],ids[2]);
  expect(second.snapshot.phase).toBe("results");
  expect(second.snapshot.players.every(player=>!player.eliminated)).toBe(true);
  expect(second.snapshot.outcome).toBeNull();
  expect(second.snapshot.votingRound).toBe(2);
  expect(Object.values(second.snapshot.matchScores).every(points=>points===0)).toBe(true);
 });
 it("rejects duplicate votes and votes from eliminated players",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  m.vote(code,civilians[0],imposter);
  expect(()=>m.vote(code,civilians[0],imposter)).toThrow(/already voted/);
  m.vote(code,civilians[1],imposter);
  m.vote(code,civilians[2],imposter);
  const final=m.vote(code,imposter,civilians[0]);
  expect(final.snapshot.phase).toBe("finished");
  expect(()=>m.vote(code,imposter,civilians[0])).toThrow(/Voting is not open/);
 });
 it("ends the match when the last imposter is eliminated",()=>{const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);const imposter=ids.find(id=>m.role(code,id).role==="imposter")!,civilians=ids.filter(id=>id!==imposter);m.vote(code,civilians[0],imposter);m.vote(code,civilians[1],imposter);m.vote(code,imposter,civilians[0]);const result=m.vote(code,civilians[2],imposter);expect(result.snapshot.outcome).toBe("civilians");expect(result.snapshot.status).toBe("finished");});
 it("censors abusive words on the server while preserving surrounding text",()=>{
  const m=new RoomManager(words),host=m.create("Host",{maxPlayers:10,imposterCount:1,discussionSeconds:0,votingSeconds:0,allowLateJoin:false,mode:"text",anonymousVoting:false},"s0");
  const ids=[host.playerId,m.join(host.roomCode,"P1","s1").playerId,m.join(host.roomCode,"P2","s2").playerId];
  m.start(host.roomCode,host.playerId);m.transition(host.roomCode,host.playerId,"discussion");
  const entry=m.chatMessage(host.roomCode,ids[1],"hello shit friend");
  expect(entry.message).toBe("hello •••• friend");
  expect(()=>m.chatMessage(host.roomCode,ids[1],"   ")).toThrow(/1–280/);
  expect(()=>m.chatMessage(host.roomCode,ids[1],"x".repeat(281))).toThrow(/1–280/);
 });
 it("prevents eliminated players from sending Text-mode chat",()=>{
  const m=new RoomManager(words),host=m.create("Host",{maxPlayers:10,imposterCount:1,discussionSeconds:0,votingSeconds:0,allowLateJoin:false,mode:"text"},"s0");
  const second=m.join(host.roomCode,"Second","s1"),third=m.join(host.roomCode,"Third","s2"),fourth=m.join(host.roomCode,"Fourth","s3");
  m.start(host.roomCode,host.playerId);m.transition(host.roomCode,host.playerId,"discussion");m.transition(host.roomCode,host.playerId,"voting");
  const roles=[host.playerId,second.playerId,third.playerId,fourth.playerId].map(id=>({id,role:m.role(host.roomCode,id).role}));
  const imposter=roles.find(x=>x.role==="imposter")!.id;
  const voters=roles.filter(x=>x.id!==imposter).map(x=>x.id);
  // A deliberately decisive ballot catches the imposter.
  m.vote(host.roomCode,voters[0],imposter);m.vote(host.roomCode,voters[1],imposter);m.vote(host.roomCode,voters[2],imposter);
  expect(()=>m.chatMessage(host.roomCode,imposter,"I should not be able to chat")).toThrow();
 });
 it("rejects chat in Classic mode and outside discussion",()=>{
  const {m,host,code,ids}=setup(4);
  begin(m,code,host.playerId);
  expect(()=>m.chatMessage(code,ids[1],"hello")).toThrow(/Text mode/);
  const textRoom=m.create("A",{maxPlayers:10,imposterCount:1,discussionSeconds:0,votingSeconds:0,allowLateJoin:false,mode:"text"},"t0");
  m.join(textRoom.roomCode,"B","t1");m.join(textRoom.roomCode,"C","t2");m.start(textRoom.roomCode,textRoom.playerId);
  expect(()=>m.chatMessage(textRoom.roomCode,textRoom.playerId,"hello")).toThrow(/discussion/);
 });
 it("treats an incomplete timed-out ballot as abstentions without inventing votes",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  m.vote(code,ids[0],ids[1]);
  const snapshot=m.transitionAutomatically(code,"results");
  expect(snapshot.phase).toBe("results");
  expect(snapshot.voteCount).toBe(1);
  const result=m.resultForPublic(code);
  expect(result?.totals).toEqual({[ids[0]]:0,[ids[1]]:1,[ids[2]]:0,[ids[3]]:0});
  expect(result?.eliminatedPlayerId).toBeNull();
  expect(result?.points).toEqual({[ids[0]]:0,[ids[1]]:0,[ids[2]]:0,[ids[3]]:0});
 });
 it("counts an incomplete timed ballot as a round toward imposter victory",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  let snapshot=m.getPublicRoom(code);
  for(let round=1;round<=4;round++){
   m.vote(code,ids[0],ids[1]);
   snapshot=m.transitionAutomatically(code,"results");
   if(round<4){expect(snapshot.status).toBe("playing");m.transition(code,host.playerId,"discussion");m.transition(code,host.playerId,"voting");}
  }
  expect(snapshot.status).toBe("finished");
  expect(snapshot.outcome).toBe("imposters");
 });
 it("ends for imposters only after more than imposters plus two voting rounds",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  for(let round=1;round<=4;round++){
   m.vote(code,civilians[0],civilians[1]);
   m.vote(code,civilians[1],civilians[2]);
   m.vote(code,civilians[2],civilians[0]);
   // The imposter abstains. Each timed-out incomplete ballot still counts
   // toward the match limit but cannot eliminate a player.
   const last=m.transitionAutomatically(code,"results");
   if(round<4){expect(last.phase).toBe("results");m.transition(code,host.playerId,"discussion");m.transition(code,host.playerId,"voting");}
   else expect(last.outcome).toBe("imposters");
  }
 });
 it("keeps roles and the secret word stable between voting rounds",()=>{
  const {m,host,code,ids}=setup(4);
  begin(m,code,host.playerId);
  const roles=ids.map(id=>m.role(code,id).role);
  const wordsBefore=ids.map(id=>m.role(code,id).word);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  m.vote(code,civilians[0],civilians[1]);m.vote(code,civilians[1],civilians[2]);m.vote(code,civilians[2],civilians[0]);m.transitionAutomatically(code,"results");
  expect(m.getPublicRoom(code).phase).toBe("results");
  m.transition(code,host.playerId,"discussion");
  expect(ids.map(id=>m.role(code,id).role)).toEqual(roles);
  expect(ids.map(id=>m.role(code,id).word)).toEqual(wordsBefore);
 });
 it("includes teammate names only in private imposter roles",()=>{
  const {m,host,code,ids}=setup(7,2);begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  expect(m.role(code,imposter).imposterNames).toHaveLength(1);
  const civilian=ids.find(id=>m.role(code,id).role==="civilian")!;
  expect(m.role(code,civilian).imposterNames).toBeUndefined();
 });
 it("awards points when the voted-out player is an imposter",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  m.vote(code,civilians[0],imposter);m.vote(code,civilians[1],imposter);m.vote(code,imposter,civilians[0]);m.vote(code,civilians[2],imposter);
  expect(m.getPublicRoom(code).matchScores[imposter]).toBe(2);
 });
 it("allows the host to start a rematch with a different word and preserved score ledger",()=>{
  const {m,host,code,ids}=setup(4);
  begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  const player=civilians[0];
  m.vote(code,civilians[0],imposter);m.vote(code,civilians[1],imposter);m.vote(code,civilians[2],imposter);m.vote(code,imposter,civilians[0]);
  const before=m.getPublicRoom(code).matchScores[player]??0;
  const previousWord=m.role(code,ids[0]).word??m.role(code,ids[0]).hint;
  m.start(code,host.playerId);
  const after=m.getPublicRoom(code);
  expect(after.status).toBe("playing");
  expect(after.phase).toBe("reveal");
  expect(after.matchScores[player]).toBe(before);
  const newPrivateRole=m.role(code,ids.find(id=>m.role(code,id).role==="civilian")??ids[0]);
  expect(newPrivateRole.word??newPrivateRole.hint).not.toBe(previousWord);
 });
 it("requires every eligible player to vote before manual phase advancement",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  m.vote(code,ids[0],ids[1]);
  expect(()=>m.transition(code,host.playerId,"results")).toThrow(/every eligible player/);
 });
 it("returns a finished match to a clean lobby without clearing cumulative scores",()=>{
  const {m,host,code,ids}=setup(4);
  begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  m.vote(code,civilians[0],imposter);m.vote(code,civilians[1],imposter);m.vote(code,imposter,civilians[0]);m.vote(code,civilians[2],imposter);
  const before=m.getPublicRoom(code).matchScores;
  const lobby=m.transition(code,host.playerId,"lobby");
  expect(lobby.status).toBe("lobby");
  expect(lobby.phase).toBe("lobby");
  expect(lobby.matchScores).toEqual(before);
  expect(lobby.players.every(player=>!player.eliminated)).toBe(true);
 });
 it("enforces imposter limits against joined players rather than room capacity",()=>{
  const m=new RoomManager(words),host=m.create("Host",{maxPlayers:20,imposterCount:2,discussionSeconds:0,votingSeconds:0,allowLateJoin:false,mode:"classic"},"s0");
  m.join(host.roomCode,"P1","s1");m.join(host.roomCode,"P2","s2");
  expect(()=>m.start(host.roomCode,host.playerId)).toThrow(/current number of joined players/);
 });
 it("returns to lobby when the active roster drops below three",()=>{
  const {m,host,code}=setup(3);begin(m,code,host.playerId);
  const update=m.disconnect("s1");
  expect(update?.snapshot.phase).toBe("lobby");
  expect(m.getPublicRoom(code).status).toBe("lobby");
 });
 it("counts an imposter disconnect as removal from the imposter team",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const socket="s"+ids.indexOf(imposter);
  const update=m.disconnect(socket);
  expect(update?.snapshot.remainingImposters).toBe(0);
  expect(update?.snapshot.outcome).toBe("civilians");
  expect(update?.snapshot.status).toBe("finished");
 });
 it("resolves the ballot when an unvoted player disconnects",()=>{
  const {m,host,code,ids}=setup(4);begin(m,code,host.playerId);
  const imposter=ids.find(id=>m.role(code,id).role==="imposter")!;
  const civilians=ids.filter(id=>id!==imposter);
  const departing=civilians[2];
  const remaining=ids.filter(id=>id!==departing);
  for(const voter of remaining){
   const target=voter===imposter?civilians[0]:imposter;
   m.vote(code,voter,target);
  }
  const update=m.disconnect("s"+ids.indexOf(departing));
  expect(update?.snapshot.phase).toBe("finished");
  expect(update?.snapshot.players.map(p=>p.id)).not.toContain(departing);
  expect(update?.snapshot.remainingImposters).toBe(0);
  expect(update?.snapshot.outcome).toBe("civilians");
 });
 it("deletes a room after its final player disconnects",()=>{
  const m=new RoomManager(words),r=m.create("Host",undefined,"s0");
  expect(m.disconnect("s0")).toBeNull();
  expect(()=>m.getPublicRoom(r.roomCode)).toThrow(/expired/);
 });
 it("removes the disconnected host and promotes the next connected player",()=>{
  const m=new RoomManager(words),r=m.create("Host",undefined,"s0");
  const second=m.join(r.roomCode,"Second","s1");
  const third=m.join(r.roomCode,"Third","s2");
  const update=m.disconnect("s0");
  expect(update?.snapshot.players.map(p=>p.id)).not.toContain(r.playerId);
  expect(update?.snapshot.hostPlayerId).toBe(second.playerId);
  expect(update?.snapshot.players.find(p=>p.id===second.playerId)?.isHost).toBe(true);
  expect(update?.snapshot.players.find(p=>p.id===third.playerId)?.isHost).toBe(false);
 });
 it("promotes the oldest remaining player when host disconnects",()=>{const m=new RoomManager(words),r=m.create("Host",undefined,"s1"),b=m.join(r.roomCode,"Guest","s2");m.join(r.roomCode,"Third","s3");expect(m.disconnect("s1")?.snapshot.hostPlayerId).toBe(b.playerId);});
 it("expires idle rooms",()=>{let now=1000;const m=new RoomManager(words,()=>now),r=m.create("Host",undefined,"s1");now+=3*60*60*1000+1;expect(()=>m.getPublicRoom(r.roomCode)).toThrow(/expired/);});
 it("allows host settings updates in lobby and rejects unauthorized or unsafe changes",()=>{const m=new RoomManager(words),r=m.create("Host",undefined,"s0"),guest=m.join(r.roomCode,"Guest","s1");const settings={...r.snapshot.settings,maxPlayers:12,discussionSeconds:240};expect(m.updateSettings(r.roomCode,r.playerId,settings).settings).toEqual(settings);expect(()=>m.updateSettings(r.roomCode,guest.playerId,settings)).toThrow(/Only the host/);expect(()=>m.updateSettings(r.roomCode,r.playerId,{...settings,maxPlayers:1})).toThrow(/capacity/);});
 it("allows the host to change settings between rounds",()=>{
  const {m,host,code,ids}=setup(4);
  begin(m,code,host.playerId);
  m.vote(code,ids[0],ids[1]);m.vote(code,ids[1],ids[2]);m.vote(code,ids[2],ids[1]);m.vote(code,ids[3],ids[1]);
  const settings={...m.getPublicRoom(code).settings,discussionSeconds:60,votingSeconds:30};
  expect(m.updateSettings(code,host.playerId,settings).settings).toEqual(settings);
 });
 it("rejects settings changes during active reveal or discussion",()=>{const {m,host,code}=setup();m.start(code,host.playerId);expect(()=>m.updateSettings(code,host.playerId,{...m.getPublicRoom(code).settings,discussionSeconds:90})).toThrow();m.transition(code,host.playerId,"discussion");expect(()=>m.updateSettings(code,host.playerId,{...m.getPublicRoom(code).settings,discussionSeconds:90})).toThrow();});
 it("host can kick another player in the lobby",()=>{const m=new RoomManager(words),r=m.create("Host",undefined,"s0"),target=m.join(r.roomCode,"Guest","s1");const kicked=m.kick(r.roomCode,r.playerId,target.playerId);expect(kicked.targetSocket).toBe("s1");expect(kicked.snapshot.players.map(p=>p.id)).not.toContain(target.playerId);});
 it("prevents kicks during active discussion and voting",()=>{const {m,host,code,joined}=setup();m.start(code,host.playerId);m.transition(code,host.playerId,"discussion");expect(()=>m.kick(code,host.playerId,joined[3].playerId)).toThrow(/between rounds/);m.transition(code,host.playerId,"voting");expect(()=>m.kick(code,host.playerId,joined[3].playerId)).toThrow(/between rounds/);});
 it("prevents guests from kicking players and host from kicking themselves",()=>{const {m,host,code,joined}=setup();expect(()=>m.kick(code,joined[1].playerId,joined[2].playerId)).toThrow(/Only the host/);expect(()=>m.kick(code,host.playerId,host.playerId)).toThrow(/cannot kick themselves/);});

});
