import { describe, expect, it } from "vitest";
import { RoomManager } from "./room-manager.js";
import type { WordEntry } from "@imposter/game-engine";
const words:WordEntry[]=[{word:"Mango",word_hi:"आम",category:"Fruits",category_hi:"फल"}];

describe("room manager",()=>{
 it("creates public room state without secret word or role",()=>{const m=new RoomManager(words);const r=m.create("Host",undefined,"s1");expect(r.roomCode).toMatch(/^[A-Z2-9]{5}$/);expect(JSON.stringify(r.snapshot)).not.toContain("Mango");expect(JSON.stringify(r.snapshot)).not.toContain("imposter");});
 it("joins guests and rejects duplicate nicknames",()=>{const m=new RoomManager(words);const r=m.create("Host",undefined,"s1");expect(m.join(r.roomCode,"Guest","s2").snapshot.players).toHaveLength(2);expect(()=>m.join(r.roomCode,"host","s3")).toThrow(/taken/);});
 it("enforces host-only start and private roles",()=>{const m=new RoomManager(words);const r=m.create("Host",undefined,"s1");m.join(r.roomCode,"B","s2");m.join(r.roomCode,"C","s3");expect(()=>m.start(r.roomCode,"other")).toThrow(/host/);m.start(r.roomCode,r.playerId);expect(m.role(r.roomCode,r.playerId).category).toBe("Fruits");});
 it("requires correct reconnect token",()=>{const m=new RoomManager(words);const r=m.create("Host",undefined,"s1");expect(()=>m.reconnect(r.roomCode,r.playerId,"wrong","s2")).toThrow(/token/);expect(m.reconnect(r.roomCode,r.playerId,r.sessionToken,"s2").snapshot.players[0].connected).toBe(true);});
 it("enforces legal host phase transitions and private votes",()=>{const m=new RoomManager(words);const r=m.create("Host",undefined,"s1");const b=m.join(r.roomCode,"B","s2"),c=m.join(r.roomCode,"C","s3");m.start(r.roomCode,r.playerId);m.transition(r.roomCode,r.playerId,"discussion");m.transition(r.roomCode,r.playerId,"voting");expect(()=>m.vote(r.roomCode,r.playerId,r.playerId)).toThrow(/themselves/);expect(m.vote(r.roomCode,r.playerId,b.playerId).voteCount).toBe(1);expect(m.vote(r.roomCode,b.playerId,r.playerId).voteCount).toBe(2);expect(m.vote(r.roomCode,c.playerId,r.playerId).result).not.toBeNull();});
 it("reassigns a disconnected host to the next connected player",()=>{const m=new RoomManager(words);const r=m.create("Host",undefined,"s1"),g=m.join(r.roomCode,"Guest","s2");const d=m.join(r.roomCode,"Third","s3");const update=m.disconnect("s1");expect(update?.snapshot.hostPlayerId).toBe(g.playerId);expect(update?.snapshot.players.find(p=>p.id===d.playerId)?.connected).toBe(true);});
 it("expires idle rooms",()=>{let now=1_000;const m=new RoomManager(words,()=>now);const r=m.create("Host",undefined,"s1");now+=3*60*60*1000+1;expect(()=>m.role(r.roomCode,r.playerId)).toThrow(/expired/);});
});
