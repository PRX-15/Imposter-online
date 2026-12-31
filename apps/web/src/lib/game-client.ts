"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { GamePhase, GameSettings, PrivateRole, PublicRoom } from "@imposter/game-engine";

const SERVER_URL = process.env.NEXT_PUBLIC_GAME_SERVER_URL ?? "http://localhost:4000";

export interface ChatLine { id: number; name: string; message: string; ejected: boolean }
export type Notice = "kicked" | "dropped" | null;
type Response = { ok: boolean; error?: string } & Record<string, unknown>;

export function useGameClient() {
  const socketRef = useRef<Socket | null>(null);
  const meRef = useRef<{ code: string; playerId: string } | null>(null);
  const leavingRef = useRef(false);
  const offsetRef = useRef(0);
  const phaseRef = useRef<GamePhase | null>(null);
  const chatIdRef = useRef(0);

  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [me, setMe] = useState<{ code: string; playerId: string } | null>(null);
  const [role, setRole] = useState<PrivateRole | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [connected, setConnected] = useState(false);
  const [slow, setSlow] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [myVote, setMyVote] = useState<{ ballotId: number; target: string } | null>(null);

  const resetSession = useCallback(() => {
    meRef.current = null;
    phaseRef.current = null;
    setMe(null);
    setRoom(null);
    setRole(null);
    setChat([]);
    setMyVote(null);
  }, []);

  useEffect(() => {
    const socket = io(SERVER_URL, { transports: ["websocket", "polling"], reconnectionDelayMax: 3000 });
    socketRef.current = socket;
    const slowTimer = setTimeout(() => setSlow(true), 4000);

    socket.on("connect", () => {
      clearTimeout(slowTimer);
      setSlow(false);
      setConnected(true);
    });
    socket.on("disconnect", (reason) => {
      setConnected(false);
      if (reason === "io server disconnect") socket.connect(); // the server dropped us (e.g. a kick); come back
      if (leavingRef.current) {
        leavingRef.current = false;
        return;
      }
      // The server removes a player the moment the connection drops, so the old session is gone.
      if (meRef.current) {
        resetSession();
        setNotice("dropped");
      }
    });
    socket.on("room:updated", (snapshot: PublicRoom) => {
      offsetRef.current = snapshot.serverNow - Date.now();
      if (snapshot.phase === "reveal" && phaseRef.current !== "reveal") setChat([]);
      if (snapshot.phase === "lobby") {
        setRole(null);
        setChat([]);
      }
      phaseRef.current = snapshot.phase;
      setRoom(snapshot);
    });
    socket.on("game:roleAssigned", (assigned: PrivateRole) => setRole(assigned));
    socket.on("chat:message", (entry: { name: string; message: string; ejected: boolean }) => {
      chatIdRef.current += 1;
      const line: ChatLine = { id: chatIdRef.current, ...entry };
      setChat((lines) => [...lines.slice(-199), line]);
    });
    socket.on("room:kicked", () => {
      if (!meRef.current) return;
      resetSession();
      setNotice("kicked");
    });

    return () => {
      clearTimeout(slowTimer);
      socket.close();
    };
  }, [resetSession]);

  const request = useCallback((event: string, payload: Record<string, unknown>): Promise<Response> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return resolve({ ok: false, error: "Not connected to the server yet. Please wait a moment." });
      const timeout = setTimeout(() => resolve({ ok: false, error: "The server did not answer. Please try again." }), 15_000);
      socket.emit(event, payload, (response: Response) => {
        clearTimeout(timeout);
        resolve(response);
      });
    });
  }, []);

  const withSession = useCallback(() => {
    const current = meRef.current;
    if (!current) throw new Error("You are not in a room.");
    return { code: current.code, playerId: current.playerId };
  }, []);

  /** Runs an action, showing a busy state and any error message. */
  const run = useCallback(async (action: () => Promise<Response>): Promise<Response> => {
    setError("");
    setBusy(true);
    try {
      const response = await action();
      if (!response.ok) setError(response.error ?? "Something went wrong.");
      return response;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Something went wrong.";
      setError(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }, []);

  const enter = (response: Response, code: string) => {
    const playerId = String(response.playerId);
    meRef.current = { code, playerId };
    setMe({ code, playerId });
    setNotice(null);
    const snapshot = response.snapshot as PublicRoom;
    offsetRef.current = snapshot.serverNow - Date.now();
    phaseRef.current = snapshot.phase;
    setRoom(snapshot);
  };

  const create = (nickname: string, settings: GameSettings) =>
    run(async () => {
      const response = await request("room:create", { nickname, settings });
      if (response.ok) enter(response, String(response.roomCode));
      return response;
    });

  const join = (code: string, nickname: string) =>
    run(async () => {
      const upper = code.trim().toUpperCase();
      const response = await request("room:join", { code: upper, nickname });
      if (response.ok) enter(response, upper);
      return response;
    });

  const saveSettings = (settings: GameSettings) =>
    run(() => request("room:settings", { ...withSession(), settings }));
  const kick = (targetPlayerId: string) => run(() => request("room:kick", { ...withSession(), targetPlayerId }));
  const start = () => run(() => request("game:start", withSession()));
  const changePhase = (phase: GamePhase) => run(() => request("game:phase", { ...withSession(), phase }));

  const vote = (targetId: string) =>
    run(async () => {
      const session = withSession();
      const response = await request("game:vote", { code: session.code, voterId: session.playerId, targetId });
      if (response.ok) setMyVote({ ballotId: (response.snapshot as PublicRoom).ballotId, target: targetId });
      return response;
    });

  /** Returns an error message, or "" when the message was sent. */
  const sendChat = async (message: string): Promise<string> => {
    try {
      const response = await request("chat:send", { ...withSession(), message });
      return response.ok ? "" : (response.error ?? "Message not sent.");
    } catch (caught) {
      return caught instanceof Error ? caught.message : "Message not sent.";
    }
  };

  const leave = () => {
    leavingRef.current = true;
    resetSession();
    setError("");
    const socket = socketRef.current;
    socket?.disconnect();
    socket?.connect();
  };

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  return {
    room, me, role, chat, connected, slow, notice, error, busy, myVote,
    serverNow, clearError: () => setError(""), clearNotice: () => setNotice(null),
    create, join, saveSettings, kick, start, changePhase, vote, sendChat, leave
  };
}

export type GameClient = ReturnType<typeof useGameClient>;
