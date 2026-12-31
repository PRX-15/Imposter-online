import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { DEFAULT_SETTINGS, type GameSettings, type PrivateRole, type PublicRoom, type WordEntry } from "@imposter/game-engine";
import { createGameServer, type GameServer } from "./app.js";

export const TEST_WORDS: WordEntry[] = ["Tea", "Coffee", "Milk", "Juice", "Water", "Soda"].map((word) => ({
  word,
  word_hi: word,
  category: "Drinks",
  category_hi: "पेय"
}));

export interface Bot {
  name: string;
  socket: Socket;
  playerId: string;
  role: PrivateRole | null;
  room: PublicRoom | null;
  chat: { name: string; message: string; ejected: boolean }[];
  kicked: boolean;
}

export async function startServer(): Promise<{ server: GameServer; url: string }> {
  const server = createGameServer({ words: TEST_WORDS, webOrigins: ["http://localhost:3000"], socketRateLimit: { windowMs: 10_000, max: 1_000_000 } });
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  const { port } = server.httpServer.address() as AddressInfo;
  return { server, url: `http://127.0.0.1:${port}` };
}

export function emit<T = Record<string, unknown>>(socket: Socket, event: string, payload: unknown): Promise<T & { ok: boolean; error?: string }> {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

export async function connectBot(url: string, name: string): Promise<Bot> {
  const socket = connect(url, { transports: ["websocket"], forceNew: true, extraHeaders: { origin: "http://localhost:3000" } });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  const bot: Bot = { name, socket, playerId: "", role: null, room: null, chat: [], kicked: false };
  socket.on("room:updated", (room: PublicRoom) => (bot.room = room));
  socket.on("game:roleAssigned", (role: PrivateRole) => (bot.role = role));
  socket.on("chat:message", (entry: { name: string; message: string; ejected: boolean }) => bot.chat.push(entry));
  socket.on("room:kicked", () => (bot.kicked = true));
  return bot;
}

export async function createRoom(host: Bot, settings: Partial<GameSettings> = {}) {
  const res = await emit<{ roomCode: string; playerId: string }>(host.socket, "room:create", {
    nickname: host.name,
    settings: { ...DEFAULT_SETTINGS, maxPlayers: 20, discussionSeconds: 0, votingSeconds: 0, ...settings }
  });
  if (!res.ok) throw new Error(res.error);
  host.playerId = res.playerId;
  return res.roomCode;
}

export async function joinRoom(bot: Bot, code: string) {
  const res = await emit<{ playerId: string }>(bot.socket, "room:join", { code, nickname: bot.name });
  if (!res.ok) throw new Error(res.error);
  bot.playerId = res.playerId;
}

export const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
