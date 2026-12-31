import { randomBytes, randomUUID } from "node:crypto";
import {
  DEFAULT_SETTINGS,
  assignRoles,
  chooseWord,
  imposterLimitForPlayers,
  quorumReached,
  resolveVotingRound,
  validateSettings,
  validateVote,
  votesNeeded,
  type GamePhase,
  type GameSettings,
  type MatchReport,
  type Player,
  type PlayerRole,
  type PrivateRole,
  type PublicRoom,
  type RoundScore,
  type TeamOutcome,
  type VoteResult,
  type WordEntry
} from "@imposter/game-engine";
import { checkChatMessage } from "./chat-filter.js";

export type { PublicRoom } from "@imposter/game-engine";

interface Room {
  id: string;
  code: string;
  status: "lobby" | "playing" | "finished";
  phase: GamePhase;
  hostPlayerId: string;
  settings: GameSettings;
  players: Player[];
  socketByPlayer: Map<string, string>;
  roles: Record<string, PrivateRole>;
  word: WordEntry | null;
  usedWords: Set<string>;
  lastWord?: string;
  votes: Record<string, string>;
  result: VoteResult | null;
  votingRound: number;
  tieCount: number;
  pendingTieCandidates: string[];
  ballotId: number;
  /** Bumped whenever a timed phase or ballot opens/closes so stale timers can be ignored. */
  phaseSeq: number;
  deadline: number | null;
  /** Totals from finished matches (visible). */
  matchScores: Record<string, number>;
  matchesPlayed: number;
  /** Points of the match in progress (hidden until the match ends). */
  currentScores: Record<string, number>;
  roundScores: RoundScore[];
  revealedRoles: Record<string, PlayerRole>;
  report: MatchReport | null;
  outcome: TeamOutcome;
  chatTimes: number[];
  createdAt: number;
  expiresAt: number;
}

export interface TimerInfo { key: string; deadline: number }
export interface ChatEntry { playerId: string; name: string; message: string; at: number; ejected: boolean }

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Rooms expire after three hours without any activity. */
export const ROOM_IDLE_TTL_MS = 3 * 60 * 60 * 1000;
export const CHAT_ROOM_LIMIT = 40;
export const CHAT_ROOM_WINDOW_MS = 10_000;

const ALLOWED_TRANSITIONS: Record<GamePhase, GamePhase[]> = {
  lobby: [],
  reveal: ["discussion"],
  discussion: ["voting"],
  voting: ["results"],
  results: ["discussion", "finished"],
  finished: ["lobby"]
};

export class RoomManager {
  private rooms = new Map<string, Room>();

  constructor(
    private words: WordEntry[],
    private now: () => number = () => Date.now(),
    private random: () => number = Math.random
  ) {}

  // ───────────────────────────── lobby ─────────────────────────────

  create(nickname: string, settings: GameSettings = DEFAULT_SETTINGS, socketId: string) {
    validateSettings(settings);
    this.assertSocketFree(socketId);
    const name = this.nickname(nickname);
    const now = this.now();
    const playerId = randomUUID();
    const room: Room = {
      id: randomUUID(),
      code: this.newCode(),
      status: "lobby",
      phase: "lobby",
      hostPlayerId: playerId,
      settings: { ...settings },
      players: [{ id: playerId, name, connected: true, isHost: true, eliminated: false }],
      socketByPlayer: new Map([[playerId, socketId]]),
      roles: {},
      word: null,
      usedWords: new Set(),
      votes: {},
      result: null,
      votingRound: 0,
      tieCount: 0,
      pendingTieCandidates: [],
      ballotId: 0,
      phaseSeq: 0,
      deadline: null,
      matchScores: {},
      matchesPlayed: 0,
      currentScores: {},
      roundScores: [],
      revealedRoles: {},
      report: null,
      outcome: null,
      chatTimes: [],
      createdAt: now,
      expiresAt: now + ROOM_IDLE_TTL_MS
    };
    this.rooms.set(room.code, room);
    return { roomId: room.id, roomCode: room.code, playerId, snapshot: this.snapshot(room) };
  }

  join(codeInput: string, nickname: string, socketId: string) {
    const room = this.get(codeInput);
    this.assertSocketFree(socketId);
    if (room.status !== "lobby") throw new Error("Game already started.");
    if (room.players.length >= room.settings.maxPlayers) throw new Error("Room is full.");
    const name = this.nickname(nickname);
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Error("Nickname already taken.");
    const playerId = randomUUID();
    room.players.push({ id: playerId, name, connected: true, isHost: false, eliminated: false });
    room.socketByPlayer.set(playerId, socketId);
    return { playerId, snapshot: this.snapshot(room) };
  }

  updateSettings(code: string, requesterId: string, settings: GameSettings) {
    const room = this.get(code);
    if (room.hostPlayerId !== requesterId) throw new Error("Only the host can change room settings.");
    if (room.phase !== "lobby" && room.phase !== "results" && room.phase !== "finished") {
      throw new Error("Settings can only be changed in the lobby or between rounds.");
    }
    validateSettings(settings);
    if (settings.maxPlayers < room.players.length) throw new Error("Room capacity cannot be lower than the current player count.");
    room.settings = { ...settings };
    return this.snapshot(room);
  }

  // ───────────────────────────── match flow ─────────────────────────────

  start(code: string, requesterId: string) {
    const room = this.get(code);
    if (room.hostPlayerId !== requesterId) throw new Error("Only the host can start.");
    if (room.status !== "lobby" && room.status !== "finished") throw new Error("Game already started.");
    if (room.players.length < 3) throw new Error("At least 3 players are required.");
    const limit = imposterLimitForPlayers(room.players.length);
    if (room.settings.imposterCount > limit) {
      throw new Error(
        `Too many imposters: ${room.players.length} players allow at most ${limit}, but the room is set to ${room.settings.imposterCount}. Lower the imposter count in the room settings.`
      );
    }

    const poolSize = new Set(this.words.map((entry) => entry.word)).size;
    if (room.usedWords.size >= poolSize) room.usedWords = new Set(room.lastWord ? [room.lastWord] : []);
    const word = chooseWord(this.words, room.usedWords, this.random);
    room.usedWords.add(word.word);
    room.lastWord = word.word;
    room.word = word;
    room.roles = assignRoles(room.players, word, room.settings.imposterCount, this.random);

    room.status = "playing";
    room.phase = "reveal";
    room.votes = {};
    room.result = null;
    room.votingRound = 0;
    room.tieCount = 0;
    room.pendingTieCandidates = [];
    room.outcome = null;
    room.report = null;
    room.revealedRoles = {};
    room.currentScores = Object.fromEntries(room.players.map((p) => [p.id, 0]));
    room.roundScores = [];
    room.chatTimes = [];
    for (const p of room.players) {
      room.matchScores[p.id] ??= 0;
      p.eliminated = false;
    }
    this.closeTimedPhase(room);
    return { snapshot: this.snapshot(room), playerIds: room.players.map((p) => p.id) };
  }

  role(code: string, playerId: string): PrivateRole {
    const room = this.get(code);
    const base = room.roles[playerId];
    if (room.status !== "playing" || !base) throw new Error("Role unavailable.");
    const role: PrivateRole = { ...base };
    if (role.role === "imposter") {
      role.imposterNames = room.players.filter((p) => p.id !== playerId && room.roles[p.id]?.role === "imposter").map((p) => p.name);
    }
    return role;
  }

  transition(code: string, requesterId: string, next: GamePhase) {
    const room = this.get(code);
    if (room.hostPlayerId !== requesterId) throw new Error("Only the host can change phase.");
    if (!ALLOWED_TRANSITIONS[room.phase].includes(next)) throw new Error("Invalid phase transition.");

    if (next === "voting") this.openBallot(room);
    else if (next === "results") {
      const alive = this.alive(room);
      const voted = this.votedIds(room).length;
      if (!quorumReached(voted, alive.length)) {
        throw new Error(`At least ${votesNeeded(alive.length)} of ${alive.length} living players must vote before voting can end (${voted} so far).`);
      }
      this.finishVoting(room);
    } else if (next === "discussion") this.openDiscussion(room);
    else if (next === "finished") this.finishMatch(room, null);
    else if (next === "lobby") this.resetToLobby(room);
    else room.phase = next;
    return this.snapshot(room);
  }

  vote(code: string, voterId: string, targetId: string) {
    const room = this.get(code);
    if (room.phase !== "voting") throw new Error("Voting is not open.");
    const eligible = this.alive(room).map((p) => p.id);
    const allowed = room.pendingTieCandidates.length ? room.pendingTieCandidates : eligible;
    validateVote(voterId, targetId, eligible, allowed);
    room.votes[voterId] = targetId; // changing an earlier vote simply overwrites it
    return { snapshot: this.snapshot(room) };
  }

  /** Called by the scheduler when a timed phase runs out. Stale timers (phaseSeq mismatch) are ignored. */
  expire(code: string, key: string): PublicRoom | null {
    const room = this.rooms.get(code);
    if (!room || this.timerKey(room) !== key) return null;
    if (room.phase === "discussion") this.openBallot(room);
    else if (room.phase === "voting") this.finishVoting(room);
    else return null;
    return this.snapshot(room);
  }

  /** What the scheduler should currently be waiting for, if anything. */
  timerInfo(code: string): TimerInfo | null {
    const room = this.rooms.get(code);
    if (!room || room.deadline === null) return null;
    return { key: this.timerKey(room), deadline: room.deadline };
  }

  // ───────────────────────────── chat ─────────────────────────────

  chatMessage(code: string, playerId: string, message: string): { entry: ChatEntry; channel: "all" | "dead" } {
    const room = this.get(code);
    const player = room.players.find((p) => p.id === playerId);
    if (!player) throw new Error("Player cannot use chat.");
    if (room.status !== "playing" || room.settings.mode !== "text" || (room.phase !== "discussion" && room.phase !== "voting")) {
      throw new Error("Chat is only available during Text mode discussion and voting.");
    }
    const checked = checkChatMessage(message);
    if (!checked.ok) throw new Error(checked.error);
    const now = this.now();
    room.chatTimes = room.chatTimes.filter((at) => now - at < CHAT_ROOM_WINDOW_MS);
    if (room.chatTimes.length >= CHAT_ROOM_LIMIT) throw new Error("The chat is very busy. Try again in a moment.");
    room.chatTimes.push(now);
    const ejected = player.eliminated;
    return { entry: { playerId, name: player.name, message: checked.text, at: now, ejected }, channel: ejected ? "dead" : "all" };
  }

  // ───────────────────────────── leaving ─────────────────────────────

  kick(code: string, requesterId: string, targetPlayerId: string) {
    const room = this.get(code);
    if (room.hostPlayerId !== requesterId) throw new Error("Only the host can kick players.");
    if (requesterId === targetPlayerId) throw new Error("The host cannot kick themselves.");
    if (!room.players.some((p) => p.id === targetPlayerId)) throw new Error("Player not found.");
    const targetSocket = room.socketByPlayer.get(targetPlayerId) ?? null;
    this.removePlayer(room, targetPlayerId);
    return { targetSocket, snapshot: this.snapshot(room) };
  }

  /** Immediate removal, no grace period: the slot and the nickname are free again straight away. */
  disconnect(socketId: string): { code: string; snapshot: PublicRoom | null } | null {
    for (const room of this.rooms.values()) {
      for (const [playerId, current] of room.socketByPlayer) {
        if (current !== socketId) continue;
        this.removePlayer(room, playerId);
        if (room.players.length === 0) {
          this.rooms.delete(room.code);
          return { code: room.code, snapshot: null };
        }
        return { code: room.code, snapshot: this.snapshot(room) };
      }
    }
    return null;
  }

  // ───────────────────────────── queries ─────────────────────────────

  playerForSocket(socketId: string) {
    for (const room of this.rooms.values()) {
      for (const [playerId, current] of room.socketByPlayer) if (current === socketId) return { code: room.code, playerId };
    }
    return null;
  }

  socketFor(code: string, playerId: string): string {
    return this.get(code).socketByPlayer.get(playerId) ?? "";
  }

  /** Socket ids of every player currently in the room, with whether they are ejected. */
  socketsOf(code: string): { socketId: string; playerId: string; eliminated: boolean }[] {
    const room = this.rooms.get(code);
    if (!room) return [];
    return room.players.flatMap((p) => {
      const socketId = room.socketByPlayer.get(p.id);
      return socketId ? [{ socketId, playerId: p.id, eliminated: p.eliminated }] : [];
    });
  }

  getPublicRoom(code: string): PublicRoom {
    return this.snapshot(this.get(code));
  }

  cleanup(): void {
    const now = this.now();
    for (const [code, room] of this.rooms) if (room.expiresAt <= now) this.rooms.delete(code);
  }

  // ───────────────────────────── internals ─────────────────────────────

  private alive(room: Room): Player[] {
    return room.players.filter((p) => !p.eliminated);
  }

  private votedIds(room: Room): string[] {
    return this.alive(room).map((p) => p.id).filter((id) => Object.hasOwn(room.votes, id));
  }

  private livingImposterIds(room: Room): string[] {
    return this.alive(room).map((p) => p.id).filter((id) => room.roles[id]?.role === "imposter");
  }

  private timerKey(room: Room): string {
    return `${room.phase}:${room.phaseSeq}`;
  }

  private closeTimedPhase(room: Room): void {
    room.phaseSeq++;
    room.deadline = null;
  }

  private openTimedPhase(room: Room, seconds: number): void {
    room.phaseSeq++;
    room.deadline = seconds > 0 ? this.now() + seconds * 1000 : null;
  }

  private openDiscussion(room: Room): void {
    room.phase = "discussion";
    room.votes = {};
    room.pendingTieCandidates = [];
    room.tieCount = 0;
    room.result = null;
    this.openTimedPhase(room, room.settings.discussionSeconds);
  }

  private openBallot(room: Room): void {
    room.phase = "voting";
    room.votes = {};
    room.pendingTieCandidates = [];
    room.tieCount = 0;
    room.result = null;
    if (room.votingRound === 0) room.votingRound = 1;
    room.ballotId++;
    this.openTimedPhase(room, room.settings.votingSeconds ?? 0);
  }

  private openRevote(room: Room, candidates: string[]): void {
    room.pendingTieCandidates = [...candidates];
    room.tieCount = 1;
    room.votes = {};
    room.result = null;
    room.ballotId++;
    this.openTimedPhase(room, room.settings.votingSeconds ?? 0); // a revote gets a fresh, full voting timer
  }

  /** Resolves the open ballot, whether the host closed it or the timer ran out. */
  private finishVoting(room: Room): void {
    const alive = this.alive(room);
    const playerIds = alive.map((p) => p.id);
    const resolution = resolveVotingRound({
      playerIds,
      imposterIds: this.livingImposterIds(room),
      votes: room.votes,
      votingRound: Math.max(1, room.votingRound),
      isRevote: room.pendingTieCandidates.length > 0,
      quorumMet: quorumReached(this.votedIds(room).length, playerIds.length)
    });
    if (resolution.needsRevote) {
      this.openRevote(room, resolution.leaders);
      return;
    }

    const ejectedId = resolution.eliminatedPlayerId;
    const ejectedRole = ejectedId ? room.roles[ejectedId]?.role ?? null : null;
    room.result = {
      totals: resolution.totals,
      leaders: resolution.leaders,
      caught: resolution.eliminatedImposter,
      eliminatedPlayerId: ejectedId,
      eliminatedRole: ejectedRole,
      votes: { ...room.votes }
    };
    if (ejectedId) {
      const ejected = room.players.find((p) => p.id === ejectedId);
      if (ejected) ejected.eliminated = true;
      if (ejectedRole) room.revealedRoles[ejectedId] = ejectedRole;
    }
    for (const [id, points] of Object.entries(resolution.points)) room.currentScores[id] = (room.currentScores[id] ?? 0) + points;
    room.roundScores.push({ round: resolution.votingRound, ejectedPlayerId: ejectedId, points: { ...resolution.points } });
    room.votingRound = resolution.votingRound + 1;
    room.pendingTieCandidates = [];
    room.tieCount = 0;

    if (resolution.outcome) {
      this.finishMatch(room, resolution.outcome);
    } else {
      room.phase = "results";
      this.closeTimedPhase(room);
    }
  }

  private finishMatch(room: Room, outcome: TeamOutcome): void {
    const word = room.word;
    room.outcome = outcome;
    room.status = "finished";
    room.phase = "finished";
    room.pendingTieCandidates = [];
    room.tieCount = 0;
    this.closeTimedPhase(room);
    const roles: Record<string, PlayerRole> = {};
    for (const p of room.players) if (room.roles[p.id]) roles[p.id] = room.roles[p.id].role;
    room.revealedRoles = { ...roles };
    for (const p of room.players) room.matchScores[p.id] = (room.matchScores[p.id] ?? 0) + (room.currentScores[p.id] ?? 0);
    room.matchesPlayed++;
    room.report = {
      outcome,
      word: word?.word ?? "",
      word_hi: word?.word_hi ?? "",
      category: word?.category ?? "",
      category_hi: word?.category_hi ?? "",
      roles,
      rounds: room.roundScores.map((r) => ({ ...r, points: { ...r.points } })),
      points: Object.fromEntries(room.players.map((p) => [p.id, room.currentScores[p.id] ?? 0]))
    };
  }

  private resetToLobby(room: Room): void {
    room.status = "lobby";
    room.phase = "lobby";
    room.roles = {};
    room.word = null;
    room.votes = {};
    room.result = null;
    room.votingRound = 0;
    room.tieCount = 0;
    room.pendingTieCandidates = [];
    room.outcome = null;
    room.report = null;
    room.revealedRoles = {};
    room.currentScores = {};
    room.roundScores = [];
    room.chatTimes = [];
    room.players.forEach((p) => (p.eliminated = false));
    this.closeTimedPhase(room);
  }

  private removePlayer(room: Room, playerId: string): void {
    room.socketByPlayer.delete(playerId);
    room.players = room.players.filter((p) => p.id !== playerId);
    delete room.roles[playerId];
    delete room.currentScores[playerId];
    delete room.matchScores[playerId];
    delete room.revealedRoles[playerId];
    for (const round of room.roundScores) delete round.points[playerId];
    if (room.report) {
      delete room.report.roles[playerId];
      delete room.report.points[playerId];
      for (const round of room.report.rounds) delete round.points[playerId];
    }
    delete room.votes[playerId];
    for (const [voter, target] of Object.entries(room.votes)) if (target === playerId) delete room.votes[voter];
    room.pendingTieCandidates = room.pendingTieCandidates.filter((id) => id !== playerId);
    if (room.pendingTieCandidates.length < 2) {
      room.pendingTieCandidates = [];
      room.tieCount = 0;
    }
    if (playerId === room.hostPlayerId) this.promoteHost(room);
    if (room.players.length === 0) return;

    if (room.status !== "playing") return;
    if (room.players.length < 3) {
      this.resetToLobby(room); // not enough players left to continue the match
      return;
    }
    const imposters = this.livingImposterIds(room).length;
    const civilians = this.alive(room).length - imposters;
    if (imposters === 0) this.finishMatch(room, "civilians");
    else if (imposters >= civilians) this.finishMatch(room, "imposters");
  }

  private promoteHost(room: Room): void {
    const next = room.players[0];
    if (!next) return;
    room.hostPlayerId = next.id;
    for (const p of room.players) p.isHost = p.id === next.id;
  }

  private publicResult(room: Room): VoteResult | null {
    if (!room.result || (room.phase !== "results" && room.phase !== "finished")) return null;
    const { votes, totals, ...rest } = room.result;
    if (room.settings.anonymousVoting) return { ...rest, totals: {} };
    return { ...rest, totals: { ...totals }, votes: { ...(votes ?? {}) } };
  }

  private snapshot(room: Room): PublicRoom {
    const alive = this.alive(room);
    const voting = room.phase === "voting";
    return {
      id: room.id,
      code: room.code,
      status: room.status,
      phase: room.phase,
      hostPlayerId: room.hostPlayerId,
      settings: { ...room.settings },
      players: room.players.map((p) => ({ ...p })),
      votedPlayerIds: voting ? this.votedIds(room) : [],
      voteCount: voting ? this.votedIds(room).length : 0,
      votesNeeded: votesNeeded(alive.length),
      votingRound: room.votingRound,
      tieCount: room.tieCount,
      pendingTieCandidates: [...room.pendingTieCandidates],
      ballotId: room.ballotId,
      matchScores: { ...room.matchScores },
      matchesPlayed: room.matchesPlayed,
      outcome: room.outcome,
      remainingImposters: this.livingImposterIds(room).length,
      imposterLimit: room.players.length >= 3 ? imposterLimitForPlayers(room.players.length) : 0,
      revealedRoles: { ...room.revealedRoles },
      deadline: room.deadline,
      serverNow: this.now(),
      result: this.publicResult(room),
      report: room.report
    };
  }

  private get(code: string): Room {
    this.cleanup();
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) throw new Error("Room not found or expired.");
    room.expiresAt = this.now() + ROOM_IDLE_TTL_MS; // any activity keeps the room alive
    return room;
  }

  private assertSocketFree(socketId: string): void {
    if ([...this.rooms.values()].some((room) => [...room.socketByPlayer.values()].includes(socketId))) {
      throw new Error("Socket already belongs to a room.");
    }
  }

  private nickname(input: string): string {
    const name = typeof input === "string" ? input.trim() : "";
    if (!name || Array.from(name).length > 24) throw new Error("Nickname must contain 1–24 characters.");
    return name;
  }

  private newCode(): string {
    for (let i = 0; i < 40; i++) {
      const code = [...randomBytes(5)].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("Could not allocate room code.");
  }
}
