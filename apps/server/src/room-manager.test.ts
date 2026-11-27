import { describe, expect, it } from "vitest";
import { RoomManager } from "./room-manager.js";
import type { WordEntry } from "@imposter/game-engine";
const words:WordEntry[]=[{word:"Mango",word_hi:"आम",category:"Fruits",category_hi:"फल"}];
describe("room manager",()=>{
  it("creates opaque public room state",()=>{const manager=new RoomManager(words);const room=manager.create("Host",undefined,"s1");expect(room.roomCode).toMatch(/^[A-Z2-9]{5}$/);expect(JSON.stringify(room.snapshot)).not.toContain("Mango");});
  it("joins players and rejects duplicate nicknames",()=>{const manager=new RoomManager(words);const room=manager.create("Host",undefined,"s1");expect(manager.join(room.roomCode,"Guest","s2").snapshot.players).toHaveLength(2);expect(()=>manager.join(room.roomCode,"host","s3")).toThrow(/taken/);});
  it("only host starts and role payload is private",()=>{const manager=new RoomManager(words);const room=manager.create("Host",undefined,"s1");manager.join(room.roomCode,"B","s2");manager.join(room.roomCode,"C","s3");expect(()=>manager.start(room.roomCode,"invalid")).toThrow(/host/);manager.start(room.roomCode,room.playerId);expect(manager.role(room.roomCode,room.playerId).category).toBe("Fruits");});
  it("reconnects only with the correct session token",()=>{const manager=new RoomManager(words);const room=manager.create("Host",undefined,"s1");expect(()=>manager.reconnect(room.roomCode,room.playerId,"wrong","s2")).toThrow(/token/);expect(manager.reconnect(room.roomCode,room.playerId,room.sessionToken,"s2").snapshot.players[0].connected).toBe(true);});
  it("validates host phase transitions and private vote identity",()=>{const manager=new RoomManager(words);const room=manager.create("Host",undefined,"s1");manager.join(room.roomCode,"B","s2");manager.join(room.roomCode,"C","s3");manager.start(room.roomCode,room.playerId);manager.transition(room.roomCode,room.playerId,"discussion");manager.transition(room.roomCode,room.playerId,"voting");expect(()=>manager.vote(room.roomCode,room.playerId,room.playerId)).toThrow(/themselves/);});
});
