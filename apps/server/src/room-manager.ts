import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { assignRoles, calculateVoteResult, chooseWord, DEFAULT_SETTINGS, validateSettings, validateVote, type GameSettings, type GamePhase, type Player, type PrivateRole, type VoteResult, type WordEntry } from "@imposter/game-engine";

interface Room {
  id:string; code:string; status:"lobby"|"playing"|"finished"; phase:GamePhase; hostPlayerId:string;
  settings:GameSettings; players:Player[]; socketByPlayer:Map<string,string>; tokenHashes:Map<string,string>;
  roles:Record<string,PrivateRole>; word:WordEntry|null; votes:Record<string,string>; result:VoteResult|null;
  lastWord?:string; createdAt:number; expiresAt:number; disconnectedAt:Map<string,number>;
}
export interface PublicRoom {id:string;code:string;status:Room["status"];phase:GamePhase;hostPlayerId:string;settings:GameSettings;players:Player[];voteCount:number;}
const CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS=3*60*60*1000;
export class RoomManager {
 private rooms=new Map<string,Room>();
 constructor(private words:WordEntry[],private now=()=>Date.now()){}
 create(nickname:string,settings:GameSettings=DEFAULT_SETTINGS,socketId:string){
  validateSettings(settings);const name=this.nickname(nickname),code=this.code(),id=randomUUID(),playerId=randomUUID(),sessionToken=randomBytes(32).toString("base64url"),now=this.now();
  const player:Player={id:playerId,name,connected:true,isHost:true,eliminated:false};
  const room:Room={id,code,status:"lobby",phase:"lobby",hostPlayerId:playerId,settings:{...settings},players:[player],socketByPlayer:new Map([[playerId,socketId]]),tokenHashes:new Map([[playerId,this.hash(sessionToken)]]),roles:{},word:null,votes:{},result:null,createdAt:now,expiresAt:now+ROOM_TTL_MS,disconnectedAt:new Map()};
  this.rooms.set(code,room);return {roomId:id,roomCode:code,playerId,sessionToken,snapshot:this.public(room)};
 }
 join(codeInput:string,nickname:string,socketId:string){
  const room=this.get(codeInput);if(room.status!=="lobby")throw new Error("Game already started.");if(room.players.length>=room.settings.maxPlayers)throw new Error("Room is full.");
  const name=this.nickname(nickname);if(room.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw new Error("Nickname already taken.");
  const playerId=randomUUID(),sessionToken=randomBytes(32).toString("base64url");room.players.push({id:playerId,name,connected:true,isHost:false,eliminated:false});
  room.socketByPlayer.set(playerId,socketId);room.tokenHashes.set(playerId,this.hash(sessionToken));room.disconnectedAt.delete(playerId);
  return {playerId,sessionToken,snapshot:this.public(room)};
 }
 start(code:string,requesterId:string){
  const room=this.get(code);if(room.status!=="lobby")throw new Error("Game already started.");if(room.hostPlayerId!==requesterId)throw new Error("Only the host can start.");
  if(room.players.length<3)throw new Error("At least 3 players are required.");if(room.players.some(p=>!p.connected))throw new Error("All players must be connected before starting.");
  room.word=chooseWord(this.words,room.lastWord);room.lastWord=room.word.word;room.roles=assignRoles(room.players,room.word,room.settings.imposterCount);
  room.status="playing";room.phase="reveal";room.votes={};room.result=null;room.players.forEach(p=>p.eliminated=false);
  return {snapshot:this.public(room),playerIds:room.players.map(p=>p.id)};
 }
 role(code:string,playerId:string):PrivateRole{const room=this.get(code);if(room.status!=="playing"||!room.roles[playerId])throw new Error("Role unavailable.");return {...room.roles[playerId]};}
 socketFor(code:string,playerId:string){return this.get(code).socketByPlayer.get(playerId)??"";}
 transition(code:string,requesterId:string,next:GamePhase){
  const room=this.get(code);if(room.hostPlayerId!==requesterId)throw new Error("Only the host can change phase.");
  const allowed:Record<GamePhase,GamePhase[]>={lobby:["reveal"],reveal:["discussion"],discussion:["voting"],voting:[],results:["finished","reveal"],finished:["lobby"]};
  if(!allowed[room.phase].includes(next))throw new Error("Invalid phase transition.");
  if(next==="voting")room.votes={};
  if(next==="reveal"){room.roles=assignRoles(room.players,room.word!,room.settings.imposterCount);room.players.forEach(p=>p.eliminated=false);room.result=null;room.votes={};}
  room.phase=next;if(next==="finished")room.status="finished";return this.public(room);
 }
 vote(code:string,voterId:string,targetId:string){
  const room=this.get(code);if(room.phase!=="voting")throw new Error("Voting is not open.");
  const eligible=room.players.filter(p=>!p.eliminated).map(p=>p.id);validateVote(voterId,targetId,eligible,room.votes);room.votes[voterId]=targetId;
  if(Object.keys(room.votes).length===eligible.length){
   const imposters=Object.entries(room.roles).filter(([,r])=>r.role==="imposter").map(([id])=>id);
   room.result=calculateVoteResult(eligible,room.votes,imposters);room.phase="results";
   if(room.result.eliminatedPlayerId){const eliminated=room.players.find(p=>p.id===room.result!.eliminatedPlayerId);if(eliminated)eliminated.eliminated=true;}
  }
  return {voteCount:Object.keys(room.votes).length,totalEligible:eligible.length,result:room.result};
 }
 reconnect(code:string,playerId:string,token:string,socketId:string){
  const room=this.get(code),expected=room.tokenHashes.get(playerId),actual=this.hash(token);
  if(!expected||!this.safeEqual(expected,actual))throw new Error("Invalid reconnect token.");
  const player=room.players.find(p=>p.id===playerId);if(!player)throw new Error("Player not found.");
  const previous=room.socketByPlayer.get(playerId);if(previous&&previous!==socketId)room.socketByPlayer.delete(playerId);
  room.socketByPlayer.set(playerId,socketId);player.connected=true;room.disconnectedAt.delete(playerId);
  return {snapshot:this.public(room),privateRole:room.roles[playerId]??null};
 }
 disconnect(socketId:string){
  for(const room of this.rooms.values())for(const [playerId,current] of room.socketByPlayer){
   if(current!==socketId)continue;room.socketByPlayer.delete(playerId);
   room.disconnectedAt.delete(playerId);
   room.tokenHashes.delete(playerId);
   room.players=room.players.filter(p=>p.id!==playerId);
   delete room.roles[playerId];
   delete room.votes[playerId];
   for(const [voter,target] of Object.entries(room.votes))if(target===playerId)delete room.votes[voter];
   if(playerId===room.hostPlayerId)this.promoteHost(room);
   if(room.status==="playing"&&room.phase==="voting") {
    const eligible=room.players.filter(p=>p.connected&&!p.eliminated).map(p=>p.id);
    if(eligible.length>=2&&eligible.every(id=>Object.hasOwn(room.votes,id))) {
     const imposters=Object.entries(room.roles).filter(([,role])=>role.role==="imposter").map(([id])=>id);
     room.result=calculateVoteResult(eligible,room.votes,imposters);
     room.phase="results";
     if(room.result.eliminatedPlayerId){const eliminated=room.players.find(p=>p.id===room.result!.eliminatedPlayerId);if(eliminated)eliminated.eliminated=true;}
    } else if(eligible.length<2) { room.phase="results"; room.result=null; }
   }
   return {code:room.code,snapshot:this.public(room)};
  }return null;
 }
 cleanup(){const now=this.now();for(const [code,room] of this.rooms)if(room.expiresAt<=now)this.rooms.delete(code);}
 playerForSocket(socketId:string){for(const room of this.rooms.values())for(const [playerId,current] of room.socketByPlayer)if(current===socketId)return {code:room.code,playerId};return null;}
 getPublicRoom(code:string){return this.public(this.get(code));}
 private promoteHost(room:Room){const next=room.players.find(p=>p.connected);if(next){room.hostPlayerId=next.id;for(const p of room.players)p.isHost=p.id===next.id;}}
 private get(code:string){this.cleanup();const room=this.rooms.get(code.trim().toUpperCase());if(!room)throw new Error("Room not found or expired.");return room;}
 private public(room:Room):PublicRoom{return {id:room.id,code:room.code,status:room.status,phase:room.phase,hostPlayerId:room.hostPlayerId,settings:{...room.settings},players:room.players.map(p=>({...p})),voteCount:Object.keys(room.votes).length};}
 private nickname(input:string){const name=input.trim();if(!name||name.length>24)throw new Error("Nickname must contain 1–24 characters.");return name;}
 private code(){for(let i=0;i<40;i++){const code=[...randomBytes(5)].map(b=>CHARS[b%CHARS.length]).join("");if(!this.rooms.has(code))return code;}throw new Error("Could not allocate room code.");}
 private hash(token:string){return createHash("sha256").update(token).digest("hex");}
 private safeEqual(a:string,b:string){const x=Buffer.from(a,"hex"),y=Buffer.from(b,"hex");return x.length===y.length&&timingSafeEqual(x,y);}
}
