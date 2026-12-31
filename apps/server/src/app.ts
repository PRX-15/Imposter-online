import { createServer, type Server as HttpServer } from "node:http";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { Server, type Socket } from "socket.io";
import type { GamePhase, GameSettings, PublicRoom, WordEntry } from "@imposter/game-engine";
import { RoomManager } from "./room-manager.js";

type Ack = (response: unknown) => void;
type Handler<T> = (payload: T, ack?: Ack) => void;

export interface GameServerOptions {
  words: WordEntry[];
  webOrigins: string[];
  manager?: RoomManager;
  /** Per-socket event guard. Defaults to 35 events per 10 seconds. */
  socketRateLimit?: { windowMs: number; max: number };
}

export interface GameServer {
  httpServer: HttpServer;
  io: Server;
  rooms: RoomManager;
  close(): Promise<void>;
}

const deadRoom = (code: string) => `${code}:dead`;

export function createGameServer(options: GameServerOptions): GameServer {
  const originAllowed = (origin: string | undefined) => !origin || options.webOrigins.includes(origin);
  const corsOrigin = (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) =>
    callback(originAllowed(origin) ? null : new Error("Origin not allowed."), originAllowed(origin));

  const app = express();
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: "16kb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));
  app.get("/health", (_req, res) => res.json({ ok: true, service: "imposter-online-server" }));

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: corsOrigin, methods: ["GET", "POST"] },
    maxHttpBufferSize: 16_384,
    // Players are removed as soon as their socket drops, so detect dead connections quickly.
    pingInterval: 10_000,
    pingTimeout: 10_000
  });
  const rooms = options.manager ?? new RoomManager(options.words);
  const eventWindows = new Map<string, { start: number; count: number }>();
  const { windowMs: eventWindowMs, max: eventMax } = options.socketRateLimit ?? { windowMs: 10_000, max: 35 };
  const timers = new Map<string, { key: string; handle: NodeJS.Timeout }>();

  function allowEvent(socketId: string): boolean {
    const now = Date.now();
    const current = eventWindows.get(socketId);
    if (!current || now - current.start > eventWindowMs) {
      eventWindows.set(socketId, { start: now, count: 1 });
      return true;
    }
    current.count++;
    return current.count <= eventMax;
  }

  /** Keeps exactly one JS timer per room in step with the room's current deadline. */
  function syncTimer(code: string): void {
    const info = rooms.timerInfo(code);
    const current = timers.get(code);
    if (!info) {
      if (current) clearTimeout(current.handle);
      timers.delete(code);
      return;
    }
    if (current?.key === info.key) return; // same phase/ballot: never restart the timer
    if (current) clearTimeout(current.handle);
    const handle = setTimeout(() => {
      timers.delete(code);
      try {
        const snapshot = rooms.expire(code, info.key);
        if (snapshot) publish(code, snapshot);
      } catch (error) {
        console.error("Automatic phase transition failed:", error);
      }
    }, Math.max(0, info.deadline - Date.now()));
    handle.unref();
    timers.set(code, { key: info.key, handle });
  }

  /** Ejected players join an extra socket room so their messages stay among ejected players. */
  function syncDeadRoom(code: string): void {
    for (const { socketId, eliminated } of rooms.socketsOf(code)) {
      const socket = io.sockets.sockets.get(socketId);
      if (!socket) continue;
      if (eliminated) void socket.join(deadRoom(code));
      else void socket.leave(deadRoom(code));
    }
  }

  function publish(code: string, snapshot: PublicRoom): void {
    syncDeadRoom(code);
    io.to(code).emit("room:updated", snapshot);
    syncTimer(code);
  }

  function sendRoles(code: string, playerIds: string[]): void {
    for (const playerId of playerIds) {
      const target = rooms.socketFor(code, playerId);
      if (target) io.to(target).emit("game:roleAssigned", rooms.role(code, playerId));
    }
  }

  const fail = (ack: Ack | undefined, error: unknown) =>
    ack?.({ ok: false, error: error instanceof Error ? error.message : "Request failed." });

  io.use((socket, next) => {
    if (!originAllowed(socket.handshake.headers.origin)) return next(new Error("Origin not allowed."));
    next();
  });

  io.on("connection", (socket: Socket) => {
    const on = <T,>(event: string, handler: Handler<T>) =>
      socket.on(event, (payload: T, ack?: Ack) => {
        if (!allowEvent(socket.id)) return fail(ack, new Error("Too many requests. Slow down."));
        try {
          handler(payload, ack);
        } catch (error) {
          fail(ack, error);
        }
      });

    /** The socket must belong to the player making the request. */
    const session = (code: string, playerId: string): string => {
      const current = rooms.playerForSocket(socket.id);
      const upper = String(code ?? "").toUpperCase();
      if (!current || current.code !== upper || current.playerId !== playerId) throw new Error("Player session does not match socket.");
      return upper;
    };

    on("room:create", (data: { nickname: string; settings?: GameSettings }, ack) => {
      const made = rooms.create(data.nickname, data.settings, socket.id);
      void socket.join(made.roomCode);
      ack?.({ ok: true, ...made });
      publish(made.roomCode, made.snapshot);
    });

    on("room:join", (data: { code: string; nickname: string }, ack) => {
      const joined = rooms.join(data.code, data.nickname, socket.id);
      const code = data.code.trim().toUpperCase();
      void socket.join(code);
      ack?.({ ok: true, ...joined });
      publish(code, joined.snapshot);
    });

    on("room:settings", (data: { code: string; playerId: string; settings: GameSettings }, ack) => {
      const code = session(data.code, data.playerId);
      const snapshot = rooms.updateSettings(code, data.playerId, data.settings);
      publish(code, snapshot);
      ack?.({ ok: true, snapshot });
    });

    on("room:kick", (data: { code: string; playerId: string; targetPlayerId: string }, ack) => {
      const code = session(data.code, data.playerId);
      const kicked = rooms.kick(code, data.playerId, data.targetPlayerId);
      if (kicked.targetSocket) {
        const target = io.sockets.sockets.get(kicked.targetSocket);
        target?.emit("room:kicked", { code });
        void target?.leave(code);
        void target?.leave(deadRoom(code));
        target?.disconnect(true);
      }
      publish(code, kicked.snapshot);
      ack?.({ ok: true, snapshot: kicked.snapshot });
    });

    on("chat:send", (data: { code: string; playerId: string; message: string }, ack) => {
      const code = session(data.code, data.playerId);
      const { entry, channel } = rooms.chatMessage(code, data.playerId, data.message);
      io.to(channel === "dead" ? deadRoom(code) : code).emit("chat:message", entry);
      ack?.({ ok: true });
    });

    on("game:start", (data: { code: string; playerId: string }, ack) => {
      const code = session(data.code, data.playerId);
      const started = rooms.start(code, data.playerId);
      ack?.({ ok: true, snapshot: started.snapshot });
      publish(code, started.snapshot);
      sendRoles(code, started.playerIds);
    });

    on("game:role", (data: { code: string; playerId: string }, ack) => {
      const code = session(data.code, data.playerId);
      ack?.({ ok: true, role: rooms.role(code, data.playerId) });
    });

    on("game:phase", (data: { code: string; playerId: string; phase: GamePhase }, ack) => {
      const code = session(data.code, data.playerId);
      const snapshot = rooms.transition(code, data.playerId, data.phase);
      publish(code, snapshot);
      ack?.({ ok: true, snapshot });
    });

    on("game:vote", (data: { code: string; voterId: string; targetId: string }, ack) => {
      const code = session(data.code, data.voterId);
      const { snapshot } = rooms.vote(code, data.voterId, data.targetId);
      publish(code, snapshot);
      ack?.({ ok: true, snapshot });
    });

    socket.on("disconnect", () => {
      eventWindows.delete(socket.id);
      const update = rooms.disconnect(socket.id);
      if (!update) return;
      if (update.snapshot) publish(update.code, update.snapshot);
      else syncTimer(update.code);
    });
  });

  const sweeper = setInterval(() => {
    rooms.cleanup();
    for (const code of [...timers.keys()]) syncTimer(code);
  }, 60_000);
  sweeper.unref();

  return {
    httpServer,
    io,
    rooms,
    close: async () => {
      clearInterval(sweeper);
      for (const { handle } of timers.values()) clearTimeout(handle);
      timers.clear();
      await io.close();
    }
  };
}
