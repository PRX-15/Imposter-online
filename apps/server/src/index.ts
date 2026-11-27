import "dotenv/config";
import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { RoomManager } from "./room-manager.js";
import { WORD_DATABASE } from "@imposter/word-database";
import type { GamePhase, GameSettings } from "@imposter/game-engine";

const app=express(),webOrigin=process.env.WEB_ORIGIN??"http://localhost:3000";
app.use(cors({origin:webOrigin}));app.use(express.json());
app.get("/health",(_req,res)=>res.json({ok:true,service:"imposter-online-server"}));
const httpServer=createServer(app),io=new Server(httpServer,{cors:{origin:webOrigin,methods:["GET","POST"]}});
const rooms=new RoomManager(WORD_DATABASE);
io.on("connection",socket=>{
  socket.on("room:create",(data:{nickname:string;settings?:GameSettings},ack)=>{
    try{const created=rooms.create(data.nickname,data.settings,socket.id);socket.join(created.roomCode);ack?.({ok:true,...created});io.to(created.roomCode).emit("room:updated",created.snapshot);}
    catch(e){ack?.({ok:false,error:e instanceof Error?e.message:"Room creation failed."});}
  });
  socket.on("room:join",(data:{code:string;nickname:string},ack)=>{
    try{const joined=rooms.join(data.code,data.nickname,socket.id),code=data.code.trim().toUpperCase();socket.join(code);ack?.({ok:true,...joined});io.to(code).emit("room:updated",joined.snapshot);}
    catch(e){ack?.({ok:false,error:e instanceof Error?e.message:"Could not join room."});}
  });
  socket.on("game:start",(data:{code:string;playerId:string},ack)=>{
    try{const started=rooms.start(data.code,data.playerId);ack?.({ok:true,snapshot:started.snapshot});
      for(const playerId of started.playerIds){const socketId=rooms.socketFor(data.code,playerId);if(socketId)io.to(socketId).emit("game:roleAssigned",rooms.role(data.code,playerId));}
      io.to(data.code.toUpperCase()).emit("game:started",started.snapshot);
    }catch(e){ack?.({ok:false,error:e instanceof Error?e.message:"Could not start game."});}
  });
  socket.on("game:phase",(data:{code:string;playerId:string;phase:GamePhase},ack)=>{
    try{const snapshot=rooms.transition(data.code,data.playerId,data.phase);io.to(data.code.toUpperCase()).emit("game:phaseChanged",snapshot);ack?.({ok:true,snapshot});}
    catch(e){ack?.({ok:false,error:e instanceof Error?e.message:"Invalid phase transition."});}
  });
  socket.on("game:vote",(data:{code:string;voterId:string;targetId:string},ack)=>{
    try{const player=rooms.playerForSocket(socket.id);if(!player||player.code!==data.code.toUpperCase()||player.playerId!==data.voterId)throw new Error("Socket identity mismatch.");
      const outcome=rooms.vote(data.code,data.voterId,data.targetId);
      io.to(data.code.toUpperCase()).emit("game:votingProgress",{voteCount:outcome.voteCount,totalEligible:outcome.totalEligible});
      if(outcome.result)io.to(data.code.toUpperCase()).emit("game:results",outcome.result);ack?.({ok:true});
    }catch(e){ack?.({ok:false,error:e instanceof Error?e.message:"Vote failed."});}
  });
  socket.on("room:reconnect",(data:{code:string;playerId:string;sessionToken:string},ack)=>{
    try{const restored=rooms.reconnect(data.code,data.playerId,data.sessionToken,socket.id);socket.join(data.code.toUpperCase());ack?.({ok:true,...restored});io.to(data.code.toUpperCase()).emit("room:updated",restored.snapshot);}
    catch(e){ack?.({ok:false,error:e instanceof Error?e.message:"Reconnect failed."});}
  });
  socket.on("disconnect",()=>{const update=rooms.disconnect(socket.id);if(update)io.to(update.code).emit("room:updated",update.snapshot);});
});
const port=Number(process.env.PORT??4000);
httpServer.listen(port,()=>console.log("IMPOSTER server listening on :"+port));
