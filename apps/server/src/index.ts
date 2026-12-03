import "dotenv/config";
import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { Server } from "socket.io";
import { RoomManager } from "./room-manager.js";
import { WORD_DATABASE } from "@imposter/word-database";
import type { GamePhase, GameSettings } from "@imposter/game-engine";

type SocketAck = (response: unknown) => void;
type SocketEventHandler<T> = (payload: T, ack?: SocketAck) => void;

const app=express(),webOrigins=(process.env.WEB_ORIGIN??"http://localhost:3000").split(",").map(value=>value.trim()).filter(Boolean);
const originAllowed=(origin:string|undefined)=>!origin||webOrigins.includes(origin);
app.use(cors({origin:(origin,callback)=>callback(originAllowed(origin)?null:new Error("Origin not allowed."),originAllowed(origin))}));app.use(express.json({limit:"16kb"}));
app.use(rateLimit({windowMs:60_000,limit:120,standardHeaders:true,legacyHeaders:false}));
app.get("/health",(_req,res)=>res.json({ok:true,service:"imposter-online-server"}));
const httpServer=createServer(app),io=new Server(httpServer,{cors:{origin:(origin,callback)=>callback(originAllowed(origin)?null:new Error("Origin not allowed."),originAllowed(origin)),methods:["GET","POST"]},maxHttpBufferSize:16_384});
const rooms=new RoomManager(WORD_DATABASE),eventWindows=new Map<string,{start:number;count:number}>(),phaseTimers=new Map<string,NodeJS.Timeout>(),phaseDeadlines=new Map<string,number>();
function clearPhaseTimer(code:string){const timer=phaseTimers.get(code);if(timer)clearTimeout(timer);phaseTimers.delete(code);phaseDeadlines.delete(code);}
function clearRoomTimerIfInactive(code:string,phase:GamePhase){if(phase!=="discussion"&&phase!=="voting")clearPhaseTimer(code);}
function armPhaseTimer(code:string,snapshot:{phase:GamePhase;settings:GameSettings;votingRound:number;tieCount:number}){
 clearPhaseTimer(code);
 const duration=snapshot.phase==="discussion"?snapshot.settings.discussionSeconds:snapshot.phase==="voting"?(snapshot.settings.votingSeconds??0):0;
 if(duration<=0||(snapshot.phase!=="discussion"&&snapshot.phase!=="voting"))return;
 const deadline=Date.now()+duration*1000;phaseDeadlines.set(code,deadline);
 const timer=setTimeout(()=>{
  phaseTimers.delete(code);phaseDeadlines.delete(code);
  try{
   const next=snapshot.phase==="discussion"?"voting":"results";
   const current=rooms.getPublicRoom(code);
   if(current.phase!==snapshot.phase||current.votingRound!==snapshot.votingRound||current.tieCount!==snapshot.tieCount)return;
   const updated=rooms.transitionAutomatically(code,next);
   io.to(code).emit("game:phaseChanged",updated);
   if(updated.phase==="results"||updated.phase==="finished"){
    const result=rooms.resultForPublic(code);if(result)io.to(code).emit("game:results",result);
   }
   if(updated.phase==="lobby")io.to(code).emit("room:updated",updated);
   if(updated.phase==="voting")armPhaseTimer(code,{...updated,phase:"voting"});
   else if(updated.phase==="discussion")armPhaseTimer(code,{...updated,phase:"discussion"});
   else clearPhaseTimer(code);
  }catch(error){console.error("Automatic phase transition failed:",error);}
 },duration*1000);
 timer.unref();phaseTimers.set(code,timer);
 io.to(code).emit("game:timer",{phase:snapshot.phase,deadline});
}
function allowEvent(socketId:string){const now=Date.now(),current=eventWindows.get(socketId);if(!current||now-current.start>10_000){eventWindows.set(socketId,{start:now,count:1});return true;}current.count++;return current.count<=35;}
function fail(ack:((response:unknown)=>void)|undefined,error:unknown){ack?.({ok:false,error:error instanceof Error?error.message:"Request failed."});}
io.use((socket,next)=>{const origin=socket.handshake.headers.origin;if(!originAllowed(origin))return next(new Error("Origin not allowed."));next();});
io.on("connection",socket=>{
 const on=<T,>(event:string,handler:SocketEventHandler<T>)=>socket.on(event,(payload:T,ack?:SocketAck)=>{if(!allowEvent(socket.id)){fail(ack,new Error("Too many requests. Slow down."));return;}handler(payload,ack);});
 on("room:create",(data:{nickname:string;settings?:GameSettings},ack)=>{
  try{const made=rooms.create(data.nickname,data.settings,socket.id);socket.join(made.roomCode);ack?.({ok:true,...made});io.to(made.roomCode).emit("room:updated",made.snapshot);}
  catch(e){fail(ack,e);}
 });
 on("room:join",(data:{code:string;nickname:string},ack)=>{
  try{const joined=rooms.join(data.code,data.nickname,socket.id),code=data.code.trim().toUpperCase();socket.join(code);ack?.({ok:true,...joined});io.to(code).emit("room:updated",joined.snapshot);}
  catch(e){fail(ack,e);}
 });
 on("room:settings",(data:{code:string;playerId:string;settings:GameSettings},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.playerId)throw new Error("Player session does not match socket.");const snapshot=rooms.updateSettings(data.code,data.playerId,data.settings);io.to(data.code.toUpperCase()).emit("room:updated",snapshot);ack?.({ok:true,snapshot});}
  catch(e){fail(ack,e);}
 });
 on("room:kick",(data:{code:string;playerId:string;targetPlayerId:string},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.playerId)throw new Error("Player session does not match socket.");const kicked=rooms.kick(data.code,data.playerId,data.targetPlayerId);if(kicked.targetSocket){const target=io.sockets.sockets.get(kicked.targetSocket);target?.emit("room:kicked",{code:data.code.toUpperCase()});target?.leave(data.code.toUpperCase());target?.disconnect(true);}io.to(data.code.toUpperCase()).emit("room:updated",kicked.snapshot);if(kicked.snapshot.phase==="results"||kicked.snapshot.status==="finished"||kicked.snapshot.phase==="lobby"){if(kicked.snapshot.phase==="results"||kicked.snapshot.status==="finished"){io.to(data.code.toUpperCase()).emit("game:phaseChanged",kicked.snapshot);const result=rooms.resultForPublic(data.code);if(result)io.to(data.code.toUpperCase()).emit("game:results",result);}else io.to(data.code.toUpperCase()).emit("game:phaseChanged",kicked.snapshot);}ack?.({ok:true,snapshot:kicked.snapshot});}
  catch(e){fail(ack,e);}
 });
 on("chat:send",(data:{code:string;playerId:string;message:string},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.playerId)throw new Error("Player session does not match socket.");const entry=rooms.chatMessage(data.code,data.playerId,data.message);io.to(data.code.toUpperCase()).emit("chat:message",entry);ack?.({ok:true});}
  catch(e){fail(ack,e);}
 });
 on("game:start",(data:{code:string;playerId:string},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.playerId)throw new Error("Player session does not match socket.");
   clearPhaseTimer(data.code.toUpperCase());const started=rooms.start(data.code,data.playerId);ack?.({ok:true,snapshot:started.snapshot});
   io.to(data.code.toUpperCase()).emit("game:started",started.snapshot);
   for(const playerId of started.playerIds){const target=rooms.socketFor(data.code,playerId);if(target)io.to(target).emit("game:roleAssigned",rooms.role(data.code,playerId));}
  }catch(e){fail(ack,e);}
 });
 on("game:role",(data:{code:string;playerId:string},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.playerId)throw new Error("Player session does not match socket.");ack?.({ok:true,role:rooms.role(data.code,data.playerId)});}
  catch(e){fail(ack,e);}
 });
 on("game:phase",(data:{code:string;playerId:string;phase:GamePhase},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.playerId)throw new Error("Player session does not match socket.");
   const snapshot=rooms.transition(data.code,data.playerId,data.phase);io.to(data.code.toUpperCase()).emit("game:phaseChanged",snapshot);if(snapshot.phase==="voting"||snapshot.phase==="discussion")armPhaseTimer(data.code.toUpperCase(),snapshot);else clearPhaseTimer(data.code.toUpperCase());if(snapshot.phase==="lobby")io.to(data.code.toUpperCase()).emit("room:updated",snapshot);if(snapshot.phase==="reveal"){for(const player of snapshot.players){const target=rooms.socketFor(data.code,player.id);if(target)io.to(target).emit("game:roleAssigned",rooms.role(data.code,player.id));}}if(snapshot.phase==="results"){const result=rooms.resultForPublic(data.code);if(result)io.to(data.code.toUpperCase()).emit("game:results",result);}ack?.({ok:true,snapshot});
  }catch(e){fail(ack,e);}
 });
 on("game:vote",(data:{code:string;voterId:string;targetId:string},ack)=>{
  try{const current=rooms.playerForSocket(socket.id);if(!current||current.code!==data.code.toUpperCase()||current.playerId!==data.voterId)throw new Error("Player session does not match socket.");
   const outcome=rooms.vote(data.code,data.voterId,data.targetId);
   io.to(data.code.toUpperCase()).emit("game:votingProgress",{voteCount:outcome.voteCount,totalEligible:outcome.totalEligible});
   io.to(data.code.toUpperCase()).emit("game:phaseChanged",outcome.snapshot);
   if(outcome.snapshot.phase==="voting"){
    // Keep the voting deadline active while partial ballots arrive. Re-arming
    // here resets the timer, so retain its original deadline when one exists.
    const existingDeadline=phaseDeadlines.get(data.code.toUpperCase());
    if(existingDeadline){
     const remaining=Math.max(0,Math.ceil((existingDeadline-Date.now())/1000));
     const withRemaining={...outcome.snapshot,settings:{...outcome.snapshot.settings,votingSeconds:remaining}};
     armPhaseTimer(data.code.toUpperCase(),withRemaining);
    }else armPhaseTimer(data.code.toUpperCase(),outcome.snapshot);
   }else clearPhaseTimer(data.code.toUpperCase());
   if(outcome.result||outcome.snapshot.phase==="results"||outcome.snapshot.phase==="finished"){const result=rooms.resultForPublic(data.code);if(result)io.to(data.code.toUpperCase()).emit("game:results",result);}
   if(outcome.needsRevote){io.to(data.code.toUpperCase()).emit("game:revote",{candidates:outcome.tieCandidates});}
   ack?.({ok:true,snapshot:outcome.snapshot,needsRevote:outcome.needsRevote});
  }catch(e){fail(ack,e);}
 });
 
 socket.on("disconnect",()=>{eventWindows.delete(socket.id);const update=rooms.disconnect(socket.id);if(update){if(update.snapshot.phase==="discussion"||update.snapshot.phase==="voting")armPhaseTimer(update.code,update.snapshot);else clearPhaseTimer(update.code);io.to(update.code).emit("room:updated",update.snapshot);io.to(update.code).emit("game:phaseChanged",update.snapshot);if(update.snapshot.phase==="results"||update.snapshot.status==="finished"){const result=rooms.resultForPublic(update.code);if(result)io.to(update.code).emit("game:results",result);}}});
});
setInterval(()=>rooms.cleanup(),60_000).unref();
const port=Number(process.env.PORT??4000);
httpServer.listen(port,()=>console.log("IMPOSTER server listening on :"+port));
