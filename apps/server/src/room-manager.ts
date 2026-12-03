import { randomBytes, randomUUID } from "node:crypto";
import { assignRoles, chooseWord, DEFAULT_SETTINGS, resolveVotingRound, validateSettings, validateVote, imposterLimitForPlayers, type GameSettings, type GamePhase, type Player, type PrivateRole, type VoteResult, type WordEntry } from "@imposter/game-engine";
interface Room { id:string; code:string; status:"lobby"|"playing"|"finished"; phase:GamePhase; hostPlayerId:string; settings:GameSettings; players:Player[]; socketByPlayer:Map<string,string>; roles:Record<string,PrivateRole>; word:WordEntry|null; votes:Record<string,string>; result:VoteResult|null; lastWord?:string; votingRound:number; tieCount:number; pendingTieCandidates:string[]; matchScores:Record<string,number>; outcome:"civilians"|"imposters"|null; remainingImposters:number; createdAt:number; expiresAt:number; }
export interface PublicRoom { id:string; code:string; status:Room["status"]; phase:GamePhase; hostPlayerId:string; settings:GameSettings; players:Player[]; voteCount:number; votingRound:number; tieCount:number; pendingTieCandidates:string[]; matchScores:Record<string,number>; outcome:Room["outcome"]; remainingImposters:number; }
const CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789", ROOM_TTL_MS=3*60*60*1000;
const isVotingPhase=(room:Pick<Room,"phase">):boolean=>room.phase==="voting";
export class RoomManager {
 private rooms=new Map<string,Room>();
 constructor(private words:WordEntry[],private now=()=>Date.now()){}
 create(nickname:string,settings:GameSettings=DEFAULT_SETTINGS,socketId:string){
  validateSettings(settings);if([...this.rooms.values()].some(room=>room.socketByPlayer.has(socketId)))throw new Error("Socket already belongs to a room.");const name=this.nickname(nickname),code=this.code(),id=randomUUID(),playerId=randomUUID(),now=this.now();
  const player:Player={id:playerId,name,connected:true,isHost:true,eliminated:false};
  const room:Room={id,code,status:"lobby",phase:"lobby",hostPlayerId:playerId,settings:{...settings},players:[player],socketByPlayer:new Map([[playerId,socketId]]),roles:{},word:null,votes:{},result:null,votingRound:0,tieCount:0,pendingTieCandidates:[],matchScores:{},outcome:null,remainingImposters:0,createdAt:now,expiresAt:now+ROOM_TTL_MS};
  this.rooms.set(code,room);return {roomId:id,roomCode:code,playerId,snapshot:this.public(room)};
 }
 join(codeInput:string,nickname:string,socketId:string){
  const room=this.get(codeInput);if([...this.rooms.values()].some(existing=>existing.socketByPlayer.has(socketId)))throw new Error("Socket already belongs to a room.");if(room.status!=="lobby")throw new Error("Game already started.");if(room.players.length>=room.settings.maxPlayers)throw new Error("Room is full.");
  const name=this.nickname(nickname);if(room.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw new Error("Nickname already taken.");
  const playerId=randomUUID();room.players.push({id:playerId,name,connected:true,isHost:false,eliminated:false});room.socketByPlayer.set(playerId,socketId);
  return {playerId,snapshot:this.public(room)};
 }
 start(code:string,requesterId:string){
  const room=this.get(code);if(room.status!=="lobby"&&room.status!=="finished")throw new Error("Game already started.");if(room.hostPlayerId!==requesterId)throw new Error("Only the host can start.");
  if(room.players.length<3)throw new Error("At least 3 players are required.");if(room.settings.imposterCount>imposterLimitForPlayers(room.players.length))throw new Error("Too many imposters for the current number of joined players.");if(room.players.some(p=>!p.connected))throw new Error("All players must be connected before starting.");
  room.word=chooseWord(this.words,room.lastWord);room.lastWord=room.word.word;room.roles=assignRoles(room.players,room.word,room.settings.imposterCount);
  room.status="playing";room.phase="reveal";room.votes={};room.result=null;room.players.forEach(p=>{room.matchScores[p.id]??=0;p.eliminated=false;});room.votingRound=0;room.tieCount=0;room.pendingTieCandidates=[];room.outcome=null;room.remainingImposters=room.settings.imposterCount;room.players.forEach(p=>p.eliminated=false);
  return {snapshot:this.public(room),playerIds:room.players.map(p=>p.id)};
 }
 role(code:string,playerId:string):PrivateRole{const room=this.get(code);if(room.status!=="playing"||!room.roles[playerId])throw new Error("Role unavailable.");const role={...room.roles[playerId]};if(role.role==="imposter")role.imposterNames=room.players.filter(p=>p.id!==playerId&&room.roles[p.id]?.role==="imposter").map(p=>p.name);return role;}
 socketFor(code:string,playerId:string){return this.get(code).socketByPlayer.get(playerId)??"";}
 transition(code:string,requesterId:string,next:GamePhase){
  const room=this.get(code);
  if(room.hostPlayerId!==requesterId)throw new Error("Only the host can change phase.");
  const allowed:Record<GamePhase,GamePhase[]>={lobby:["reveal"],reveal:["discussion"],discussion:["voting"],voting:["results"],results:["discussion","finished"],finished:["lobby"]};
  if(!allowed[room.phase].includes(next))throw new Error("Invalid phase transition.");

  if(next==="voting"){
   room.votes={};
   room.pendingTieCandidates=[];
   room.tieCount=0;
   if(room.votingRound===0)room.votingRound=1;
   room.phase="voting";
   return this.public(room);
  }
  if(next==="results"&&room.phase==="voting"){
   this.finishVoting(room);
   return this.public(room);
  }
  if(next==="discussion"&&room.phase==="results"){
   room.result=null;room.votes={};room.pendingTieCandidates=[];room.tieCount=0;
   room.phase="discussion";
   return this.public(room);
  }
  if(next==="lobby"){this.resetToLobby(room);return this.public(room);}
  room.phase=next;
  if(next==="finished")room.status="finished";
  return this.public(room);
 }
 vote(code:string,voterId:string,targetId:string){
  const room=this.get(code);if(room.phase!=="voting")throw new Error("Voting is not open.");
  const eligible=room.players.filter(p=>!p.eliminated).map(p=>p.id);
  validateVote(voterId,targetId,eligible,room.votes);
  const allowedTargets=room.pendingTieCandidates.length?room.pendingTieCandidates:eligible;
  if(!allowedTargets.includes(targetId))throw new Error("A revote must target one of the tied candidates.");
  room.votes[voterId]=targetId;
  if(Object.keys(room.votes).length===eligible.length)this.finishVoting(room);
  return {voteCount:Object.keys(room.votes).length,totalEligible:eligible.length,result:room.result,snapshot:this.public(room),needsRevote:room.pendingTieCandidates.length>0,tieCandidates:[...room.pendingTieCandidates]};
 }

 // Used by the server scheduler. Missing votes are abstentions, never fabricated.
 transitionAutomatically(code:string,next:GamePhase){
  const room=this.get(code);
  const allowed:Record<GamePhase,GamePhase[]>={lobby:["reveal"],reveal:["discussion"],discussion:["voting"],voting:["results"],results:["discussion","finished"],finished:["lobby"]};
  if(!allowed[room.phase].includes(next))return this.public(room);
  if(next==="voting"){
   room.votes={};room.pendingTieCandidates=[];room.tieCount=0;
   if(room.votingRound===0)room.votingRound=1;
   room.phase="voting";
   return this.public(room);
  }
  if(next==="results"&&room.phase==="voting"){
   this.finishVoting(room);
   return this.public(room);
  }
  if(next==="discussion"&&room.phase==="results"){
   room.result=null;room.votes={};room.pendingTieCandidates=[];room.tieCount=0;
   room.phase="discussion";
   return this.public(room);
  }
  if(next==="lobby"){this.resetToLobby(room);return this.public(room);}
  room.phase=next;if(next==="finished")room.status="finished";
  return this.public(room);
 }
 private finishVoting(room:Room){
  const eligible=room.players.filter(p=>!p.eliminated).map(p=>p.id);
  if(eligible.length<3)throw new Error("At least three eligible players are required to resolve voting.");
  const totals:Record<string,number>=Object.fromEntries(eligible.map(id=>[id,0]));
  for(const [voter,target] of Object.entries(room.votes)){
   if(eligible.includes(voter)&&eligible.includes(target)&&voter!==target)totals[target]++;
  }
  const highest=Math.max(0,...Object.values(totals));
  const leaders=eligible.filter(id=>totals[id]===highest&&highest>0);
  const wasRevote=room.pendingTieCandidates.length>0;
  const eligibleImposters=Object.entries(room.roles).filter(([id,role])=>role.role==="imposter"&&eligible.includes(id)).map(([id])=>id);
  if(!leaders.length){
   room.result={totals,leaders:[],caught:false,eliminatedPlayerId:null,points:Object.fromEntries(eligible.map(id=>[id,0]))};
   room.outcome=null;room.pendingTieCandidates=[];room.tieCount=0;room.votingRound++;
  }else if(leaders.length>1&&!wasRevote){
   room.result={totals,leaders,caught:false,eliminatedPlayerId:null,points:Object.fromEntries(eligible.map(id=>[id,0]))};
   room.pendingTieCandidates=[...leaders];room.tieCount=1;room.votes={};
   return;
  }else if(leaders.length>1&&wasRevote){
   room.result={totals,leaders,caught:false,eliminatedPlayerId:null,points:Object.fromEntries(eligible.map(id=>[id,0]))};
   room.pendingTieCandidates=[];room.tieCount=0;room.outcome=null;room.votingRound++;
  }else{
   const resolution=resolveVotingRound(eligible,room.votes,eligibleImposters,Math.max(1,room.votingRound),wasRevote?1:0);
   room.result=resolution.vote;
   room.remainingImposters=resolution.remainingImposters;
   const eliminatedId=resolution.eliminatedPlayerId;
   if(eliminatedId){
    const eliminated=room.players.find(p=>p.id===eliminatedId);
    if(eliminated)eliminated.eliminated=true;
    for(const [id,points] of Object.entries(resolution.vote.points))room.matchScores[id]=(room.matchScores[id]??0)+points;
   }
   room.outcome=resolution.outcome;
   room.votingRound=resolution.votingRound+1;
   room.pendingTieCandidates=[];room.tieCount=0;
  }
  room.phase=room.outcome?"finished":"results";
  if(room.phase==="finished")room.status="finished";
  room.votes={};
 }
 chatMessage(code:string,playerId:string,message:string){
  const room=this.get(code);
  if(room.status!=="playing"||room.settings.mode!=="text"||room.phase!=="discussion")throw new Error("Chat is only available during Text mode discussion.");
  const player=room.players.find(p=>p.id===playerId&&!p.eliminated);if(!player)throw new Error("Player cannot use chat.");
  const cleaned=message.trim();if(!cleaned||cleaned.length>280)throw new Error("Messages must contain 1–280 characters.");
  const filtered=cleaned.replace(/\b(?:d+a+m+n+|h+e+l+l+|s+h+[i1!]t+|f+u+c+k+|b+[i1!]t+c+h+|b+a+s+t+a+r+d+)\b/gi,word=>"•".repeat(word.length));
  return {playerId,name:player.name,message:filtered,at:this.now()};
 }
 updateSettings(code:string,requesterId:string,settings:GameSettings){
  const room=this.get(code);if(room.hostPlayerId!==requesterId)throw new Error("Only the host can change room settings.");
  if(room.phase!=="lobby"&&room.phase!=="results"&&room.phase!=="finished")throw new Error("Settings can only be changed in the lobby or between rounds.");
  validateSettings(settings);if(settings.maxPlayers<room.players.length)throw new Error("Room capacity cannot be lower than the current player count.");
  room.settings={...settings};return this.public(room);
 }
 kick(code:string,requesterId:string,targetPlayerId:string){
  const room=this.get(code);if(room.hostPlayerId!==requesterId)throw new Error("Only the host can kick players.");
  if(requesterId===targetPlayerId)throw new Error("The host cannot kick themselves.");
  if(room.phase!=="lobby"&&room.phase!=="results")throw new Error("Players can only be kicked in the lobby or between rounds.");
  const target=room.players.find(p=>p.id===targetPlayerId);if(!target)throw new Error("Player not found.");
  const targetSocket=room.socketByPlayer.get(targetPlayerId)??null;
  const removedImposter=room.roles[targetPlayerId]?.role==="imposter"&&!target.eliminated;
  room.socketByPlayer.delete(targetPlayerId);room.players=room.players.filter(p=>p.id!==targetPlayerId);delete room.roles[targetPlayerId];delete room.votes[targetPlayerId];
  if(room.status==="playing"&&removedImposter)room.remainingImposters=Math.max(0,room.remainingImposters-1);
  for(const [voter,votedTarget] of Object.entries(room.votes))if(votedTarget===targetPlayerId)delete room.votes[voter];
  room.pendingTieCandidates=room.pendingTieCandidates.filter(id=>id!==targetPlayerId);if(room.pendingTieCandidates.length<2&&room.tieCount===1){room.pendingTieCandidates=[];room.tieCount=0;}
  if(room.players.length===0){this.rooms.delete(room.code);return {targetSocket,snapshot:this.public(room)};}
  if(room.status==="playing"&&room.remainingImposters===0){room.outcome="civilians";room.phase="finished";room.status="finished";}
  if(room.status==="playing"&&room.players.length<3){this.resetToLobby(room);}
  if(isVotingPhase(room)){
   const eligible=room.players.filter(p=>!p.eliminated).map(p=>p.id);
   if(eligible.length>=3&&eligible.every(id=>Object.hasOwn(room.votes,id)))this.resolveCurrentBallot(room,eligible);
   else if(eligible.length<3){room.phase="results";room.result=null;room.pendingTieCandidates=[];}
  }
  if(room.phase==="finished"&&room.outcome){room.votes={};room.pendingTieCandidates=[];room.tieCount=0;}
  return {targetSocket,snapshot:this.public(room)};
 }
 disconnect(socketId:string){
  for(const room of this.rooms.values())for(const [playerId,current] of room.socketByPlayer){if(current!==socketId)continue;
   const player=room.players.find(p=>p.id===playerId);
   const removedImposter=room.roles[playerId]?.role==="imposter"&&!!player&&!player.eliminated;
   room.socketByPlayer.delete(playerId);room.players=room.players.filter(p=>p.id!==playerId);delete room.roles[playerId];delete room.votes[playerId];
   if(room.status==="playing"&&removedImposter)room.remainingImposters=Math.max(0,room.remainingImposters-1);
   for(const [voter,target] of Object.entries(room.votes))if(target===playerId)delete room.votes[voter];
   room.pendingTieCandidates=room.pendingTieCandidates.filter(id=>id!==playerId);if(playerId===room.hostPlayerId)this.promoteHost(room);
   if(room.players.length===0){this.rooms.delete(room.code);return null;}
   if(room.status==="playing"&&room.remainingImposters===0){room.outcome="civilians";room.phase="finished";room.status="finished";}
   if(room.status==="playing"&&room.players.length<3){this.resetToLobby(room);}
   if(isVotingPhase(room)){
    const eligible=room.players.filter(p=>!p.eliminated).map(p=>p.id);
    if(eligible.length>=3&&eligible.every(id=>Object.hasOwn(room.votes,id)))this.resolveCurrentBallot(room,eligible);
    else if(eligible.length<3){room.phase="results";room.result=null;room.pendingTieCandidates=[];}
   }
   if(room.phase==="finished"&&room.outcome){room.votes={};room.pendingTieCandidates=[];room.tieCount=0;}
   return {code:room.code,snapshot:this.public(room)};
  }return null;
 }
 cleanup(){const now=this.now();for(const [code,room] of this.rooms)if(room.expiresAt<=now)this.rooms.delete(code);}
 playerForSocket(socketId:string){for(const room of this.rooms.values())for(const [playerId,current] of room.socketByPlayer)if(current===socketId)return {code:room.code,playerId};return null;}
 getPublicRoom(code:string){return this.public(this.get(code));}
 resultForPublic(code:string){const room=this.get(code);if(!room.result)return null;return room.settings.anonymousVoting?{...room.result}:{...room.result,votes:{...room.votes}};}
 private resolveCurrentBallot(room:Room,eligible:string[]){
  const wasRevote=room.pendingTieCandidates.length>0;
  const imposters=Object.entries(room.roles).filter(([id,role])=>role.role==="imposter"&&eligible.includes(id)).map(([id])=>id);
  const resolution=resolveVotingRound(eligible,room.votes,imposters,Math.max(1,room.votingRound),room.tieCount);
  room.result=resolution.vote;room.remainingImposters=resolution.remainingImposters;
  if(resolution.needsRevote){room.pendingTieCandidates=resolution.vote.leaders;room.tieCount=1;room.votes={};return;}
  if(wasRevote&&resolution.vote.leaders.length>1){
   room.result={...resolution.vote,eliminatedPlayerId:null,caught:false,points:Object.fromEntries(eligible.map(id=>[id,0]))};
   room.pendingTieCandidates=[];room.tieCount=0;room.outcome=null;room.votingRound=resolution.votingRound+1;room.phase="results";return;
  }
  room.pendingTieCandidates=[];room.tieCount=0;
  if(resolution.eliminatedPlayerId){const eliminated=room.players.find(p=>p.id===resolution.eliminatedPlayerId);if(eliminated)eliminated.eliminated=true;}
  if(resolution.eliminatedPlayerId)for(const [id,points] of Object.entries(resolution.vote.points))room.matchScores[id]=(room.matchScores[id]??0)+points;
  room.outcome=resolution.outcome;room.votingRound=resolution.votingRound+1;
  if(resolution.outcome){room.phase="finished";room.status="finished";}else room.phase="results";
 }
 private resetToLobby(room:Room){
  room.status="lobby";room.phase="lobby";room.roles={};room.word=null;room.votes={};room.result=null;room.votingRound=0;room.tieCount=0;room.pendingTieCandidates=[];room.outcome=null;room.remainingImposters=0;
  room.players.forEach(p=>p.eliminated=false);
 }
 private promoteHost(room:Room){const next=room.players.find(p=>p.connected);if(next){room.hostPlayerId=next.id;for(const p of room.players)p.isHost=p.id===next.id;}}
 private get(code:string){this.cleanup();const room=this.rooms.get(code.trim().toUpperCase());if(!room)throw new Error("Room not found or expired.");return room;}
 private public(room:Room):PublicRoom{return {id:room.id,code:room.code,status:room.status,phase:room.phase,hostPlayerId:room.hostPlayerId,settings:{...room.settings},players:room.players.map(p=>({...p})),voteCount:Object.keys(room.votes).length,votingRound:room.votingRound,tieCount:room.tieCount,pendingTieCandidates:[...room.pendingTieCandidates],outcome:room.outcome,remainingImposters:room.remainingImposters,matchScores:{...room.matchScores}};}
 private nickname(input:string){const name=input.trim();if(!name||name.length>24)throw new Error("Nickname must contain 1–24 characters.");return name;}
 private code(){for(let i=0;i<40;i++){const code=[...randomBytes(5)].map(b=>CHARS[b%CHARS.length]).join("");if(!this.rooms.has(code))return code;}throw new Error("Could not allocate room code.");}
}
