"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_SETTINGS, type GameSettings, type PrivateRole, type PublicRoom } from "@imposter/game-engine";
import { useCountdown } from "../lib/countdown";
import { formatClock, settingsProblem } from "../lib/format";
import type { GameClient } from "../lib/game-client";
import { Bi, Dual, useText } from "./lang";
import { ChatPanel } from "./ChatPanel";
import { PlayersPanel } from "./PlayersPanel";
import { SettingsForm } from "./SettingsForm";

const nameOf = (room: PublicRoom, id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? "?";

const HOME_SETTINGS: GameSettings = { ...DEFAULT_SETTINGS, maxPlayers: 10, imposterCount: 1, discussionSeconds: 180, votingSeconds: 120 };

// ───────────────────────────── home ─────────────────────────────

export function HomeScreen({ client }: { client: GameClient }) {
  const t = useText();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [nickname, setNickname] = useState("");
  const [code, setCode] = useState("");
  const [settings, setSettings] = useState<GameSettings>(HOME_SETTINGS);
  const problem = settingsProblem(settings);
  const ready = client.connected && !client.busy && nickname.trim().length > 0;

  return (
    <div className="card">
      <div className="actions tabs">
        <button type="button" className={tab === "create" ? "btn" : "btn ghost"} onClick={() => setTab("create")}><Bi k="createRoom" inline /></button>
        <button type="button" className={tab === "join" ? "btn" : "btn ghost"} onClick={() => setTab("join")}><Bi k="joinRoom" inline /></button>
      </div>
      <div className="field">
        <label><Bi k="nickname" /></label>
        <input className="input" value={nickname} maxLength={24} placeholder={t("nickname")} onChange={(event) => setNickname(event.target.value)} />
      </div>
      {tab === "join" ? (
        <>
          <div className="field">
            <label><Bi k="roomCode" /></label>
            <input className="input codeInput" value={code} maxLength={8} placeholder="ABCDE" onChange={(event) => setCode(event.target.value.toUpperCase())} />
          </div>
          <button type="button" className="btn full" disabled={!ready || code.trim().length < 4} onClick={() => void client.join(code, nickname)}><Bi k="joinRoom" /></button>
        </>
      ) : (
        <>
          <div className="sectionTitle small"><Bi k="roomSettings" /></div>
          <SettingsForm value={settings} onChange={setSettings} />
          {problem ? <div className="error">{problem}</div> : null}
          <button type="button" className="btn full" disabled={!ready || problem !== ""} onClick={() => void client.create(nickname, settings)}><Bi k="createRoom" /></button>
        </>
      )}
    </div>
  );
}

// ───────────────────────────── shared pieces ─────────────────────────────

export function RoleCard({ role }: { role: PrivateRole | null }) {
  if (!role) return <div className="notice"><Bi k="loadingRole" /></div>;
  if (role.role === "civilian") {
    return (
      <div className="roleCard">
        <span className="roleSeal"><Bi k="youAreCivilian" inline /></span>
        <div className="muted small"><Bi k="secretWord" /></div>
        <div className="roleWord gradient"><Dual en={role.word ?? ""} hi={role.word_hi} /></div>
        <div className="muted"><Bi k="category" inline />: <Dual en={role.category} hi={role.category_hi} /></div>
        <p className="muted small"><Bi k="civilianHelp" /></p>
      </div>
    );
  }
  return (
    <div className="roleCard">
      <span className="roleSeal imposterSeal"><Bi k="youAreImposter" inline /></span>
      <div className="muted small"><Bi k="hint" /></div>
      <div className="roleWord"><Dual en={role.hint ?? role.category} hi={role.hint_hi ?? role.category_hi} /></div>
      <div className="muted"><Bi k="category" inline />: <Dual en={role.category} hi={role.category_hi} /></div>
      <div className="notice">
        <strong><Bi k="teammates" /></strong>
        {role.imposterNames && role.imposterNames.length > 0 ? <div>{role.imposterNames.join(", ")}</div> : <div className="muted"><Bi k="noTeammates" /></div>}
      </div>
      <p className="muted small"><Bi k="imposterHelp" /></p>
    </div>
  );
}

function useSettingsDraft(room: PublicRoom) {
  const [draft, setDraft] = useState<GameSettings>(room.settings);
  useEffect(() => setDraft(room.settings), [room.settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(room.settings);
  return { draft, setDraft, dirty, problem: settingsProblem(draft) };
}

function HostSettings({ client, room }: { client: GameClient; room: PublicRoom }) {
  const { draft, setDraft, dirty, problem } = useSettingsDraft(room);
  return (
    <div>
      <SettingsForm value={draft} onChange={setDraft} />
      {problem ? <div className="error">{problem}</div> : null}
      <button type="button" className={dirty ? "btn full" : "btn secondary full"} disabled={!dirty || problem !== "" || client.busy} onClick={() => void client.saveSettings(draft)}>
        <Bi k="saveSettings" />
      </button>
    </div>
  );
}

function SettingsSummary({ room }: { room: PublicRoom }) {
  const t = useText();
  const s = room.settings;
  return (
    <div className="statGrid">
      <div className="stat"><strong>{s.maxPlayers}</strong><span><Bi k="capacity" /></span></div>
      <div className="stat"><strong>{s.imposterCount}</strong><span><Bi k="imposters" /></span></div>
      <div className="stat"><strong>{s.mode === "text" ? "Text" : "IRL"}</strong><span><Bi k="mode" /></span></div>
      <div className="stat"><strong>{s.discussionSeconds ? formatClock(s.discussionSeconds) : "—"}</strong><span><Bi k="discussionTimer" /></span></div>
      <div className="stat"><strong>{s.votingSeconds ? formatClock(s.votingSeconds) : "—"}</strong><span><Bi k="votingTimer" /></span></div>
      <div className="stat"><strong>{s.anonymousVoting === false ? "—" : "✓"}</strong><span title={t("anonymous")}><Bi k="anonymous" /></span></div>
    </div>
  );
}

// ───────────────────────────── lobby ─────────────────────────────

export function LobbyScreen({ client, room, meId }: { client: GameClient; room: PublicRoom; meId: string }) {
  const isHost = room.hostPlayerId === meId;
  const [copied, setCopied] = useState(false);
  const { dirty } = useSettingsDraft(room);
  const joined = room.players.length;
  const tooMany = joined >= 3 && room.settings.imposterCount > room.imposterLimit;
  const blocker = joined < 3 ? <Bi k="needPlayers" /> : tooMany ? <Bi k="tooManyImposters" vars={{ p: joined, n: room.imposterLimit }} /> : isHost && dirty ? <Bi k="saveFirst" /> : null;

  return (
    <div className="card">
      <div className="muted small"><Bi k="shareCode" /></div>
      <div className="row">
        <div className="bigCode">{room.code}</div>
        <button type="button" className="btn secondary" onClick={() => { void navigator.clipboard?.writeText(room.code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          <Bi k={copied ? "copied" : "copy"} inline />
        </button>
      </div>
      <div className="sectionTitle small"><Bi k="players" /> ({joined}/{room.settings.maxPlayers})</div>
      <PlayersPanel room={room} meId={meId} isHost={isHost} onKick={(id) => void client.kick(id)} />
      <div className="sectionTitle small"><Bi k="roomSettings" /></div>
      {isHost ? <HostSettings client={client} room={room} /> : <SettingsSummary room={room} />}
      {blocker ? <div className="notice">{blocker}</div> : null}
      <div className="actions">
        {isHost ? (
          <button type="button" className="btn" disabled={client.busy || blocker !== null} onClick={() => void client.start()}><Bi k="startGame" /></button>
        ) : (
          <div className="notice"><Bi k="waitingHost" /></div>
        )}
        <button type="button" className="btn ghost" onClick={client.leave}><Bi k="leaveRoom" inline /></button>
      </div>
    </div>
  );
}

// ───────────────────────────── reveal ─────────────────────────────

export function RevealScreen({ client, room, meId }: { client: GameClient; room: PublicRoom; meId: string }) {
  const isHost = room.hostPlayerId === meId;
  return (
    <div className="card">
      <RoleCard role={client.role} />
      {isHost ? (
        <button type="button" className="btn full" disabled={client.busy} onClick={() => void client.changePhase("discussion")}><Bi k="startDiscussion" /></button>
      ) : (
        <div className="notice"><Bi k="memoriseRole" /></div>
      )}
      <div className="actions"><button type="button" className="btn ghost" onClick={client.leave}><Bi k="leaveRoom" inline /></button></div>
    </div>
  );
}

// ───────────────────────────── discussion + voting ─────────────────────────────

export function PlayScreen({ client, room, meId }: { client: GameClient; room: PublicRoom; meId: string }) {
  const isHost = room.hostPlayerId === meId;
  const me = room.players.find((p) => p.id === meId);
  const ejected = me?.eliminated ?? false;
  const voting = room.phase === "voting";
  const left = useCountdown(room.deadline, client.serverNow);
  const [showRole, setShowRole] = useState(false);
  const [pickState, setPickState] = useState<{ ballotId: number; target: string } | null>(null);

  const current = client.myVote && client.myVote.ballotId === room.ballotId ? client.myVote.target : "";
  const selected = pickState && pickState.ballotId === room.ballotId ? pickState.target : current;
  const tie = room.pendingTieCandidates.length > 0;
  const candidates = useMemo(
    () => room.players.filter((p) => !p.eliminated && p.id !== meId && (!tie || room.pendingTieCandidates.includes(p.id))),
    [room.players, room.pendingTieCandidates, meId, tie]
  );
  const canEnd = room.voteCount >= room.votesNeeded;

  return (
    <div className="card">
      <div className="row wrap">
        <span className="pill"><Bi k="round" vars={{ n: Math.max(1, room.votingRound) }} inline /></span>
        <span className="pill">{voting ? <Bi k="voting" inline /> : <Bi k="discussion" inline />}</span>
        <span className="pill">{room.settings.mode === "text" ? "Text" : "IRL"}</span>
        <span className="pill">{room.remainingImposters === 1 ? <Bi k="imposterLeft1" inline /> : <Bi k="imposterLeftN" vars={{ n: room.remainingImposters }} inline />}</span>
      </div>

      <div className="timerBox">
        <div className="muted small"><Bi k="timeLeft" /></div>
        <div className={left !== null && left <= 10 ? "timer urgent" : "timer"}>{left === null ? <Bi k="noTimerLabel" /> : formatClock(left)}</div>
      </div>

      {ejected ? <div className="notice"><Bi k="ejectedYou" /></div> : null}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={() => setShowRole((v) => !v)}><Bi k={showRole ? "hideRole" : "showRole"} inline /></button>
      </div>
      {showRole ? <RoleCard role={client.role} /> : null}

      {!voting && room.settings.mode !== "text" ? <div className="notice"><Bi k="classicHint" /></div> : null}

      {voting && !ejected ? (
        <div>
          <div className="sectionTitle small"><Bi k="pickSuspect" /></div>
          {tie ? <div className="notice"><Bi k="revoteNotice" /></div> : null}
          {candidates.map((player) => (
            <button
              type="button"
              key={player.id}
              className={selected === player.id ? "voteOption selected" : "voteOption"}
              onClick={() => setPickState({ ballotId: room.ballotId, target: player.id })}
            >
              <span>{player.name}</span>
              <span>{current === player.id ? "✓" : selected === player.id ? "●" : ""}</span>
            </button>
          ))}
          <button
            type="button"
            className="btn full"
            disabled={client.busy || !selected || selected === current}
            onClick={() => void client.vote(selected)}
          >
            <Bi k={current ? "changeVote" : "castVote"} />
          </button>
          {current ? <div className="notice"><Bi k="voteSaved" vars={{ name: nameOf(room, current) }} /></div> : null}
        </div>
      ) : null}

      {voting ? <div className="muted small voteProgress"><Bi k="votesProgress" vars={{ v: room.voteCount, n: room.players.filter((p) => !p.eliminated).length, m: room.votesNeeded }} /></div> : null}

      {room.settings.mode === "text" ? <ChatPanel lines={client.chat} ejected={ejected} onSend={client.sendChat} /> : null}

      <div className="sectionTitle small"><Bi k="players" /></div>
      <PlayersPanel room={room} meId={meId} isHost={isHost} showVotes={voting} onKick={(id) => void client.kick(id)} />

      {isHost ? (
        <div className="actions">
          {voting ? (
            <button type="button" className="btn" disabled={client.busy || !canEnd} onClick={() => void client.changePhase("results")}><Bi k="endVoting" /></button>
          ) : (
            <button type="button" className="btn" disabled={client.busy} onClick={() => void client.changePhase("voting")}><Bi k="startVoting" /></button>
          )}
        </div>
      ) : null}
      <div className="actions"><button type="button" className="btn ghost" onClick={client.leave}><Bi k="leaveRoom" inline /></button></div>
    </div>
  );
}

// ───────────────────────────── results ─────────────────────────────

export function ResultsScreen({ client, room, meId }: { client: GameClient; room: PublicRoom; meId: string }) {
  const isHost = room.hostPlayerId === meId;
  const result = room.result;
  const ejectedName = nameOf(room, result?.eliminatedPlayerId);
  const earlier = room.matchesPlayed > 0;
  const reason = result && !result.eliminatedPlayerId ? (result.leaders.length > 1 ? "nobodyTie" : "nobodyVotes") : null;

  return (
    <div className="card">
      <div className="eyebrow"><Bi k="roundResult" vars={{ n: Math.max(1, room.votingRound - 1) }} /></div>
      {result?.eliminatedPlayerId ? (
        <div className={result.caught ? "resultHeadline caught" : "resultHeadline"}>
          <Bi k={result.caught ? "wasImposter" : "wasCivilian"} vars={{ name: ejectedName }} />
        </div>
      ) : (
        <div className="resultHeadline">
          <Bi k="nobodyEjected" />
          {reason ? <div className="muted small"><Bi k={reason} /></div> : null}
        </div>
      )}
      <div className="notice">{room.remainingImposters === 1 ? <Bi k="imposterLeft1" /> : <Bi k="imposterLeftN" vars={{ n: room.remainingImposters }} />}</div>

      {result?.votes ? (
        <div>
          <div className="sectionTitle small"><Bi k="votesLabel" /></div>
          {Object.entries(result.votes).map(([voter, target]) => (
            <div className="muted small" key={voter}>{nameOf(room, voter)} → {nameOf(room, target)}</div>
          ))}
        </div>
      ) : null}

      {earlier ? (
        <div>
          <div className="sectionTitle small"><Bi k="earlierTotals" /></div>
          {room.players.map((p) => <div className="muted small" key={p.id}>{p.name}: {room.matchScores[p.id] ?? 0}</div>)}
        </div>
      ) : null}

      <div className="sectionTitle small"><Bi k="players" /></div>
      <PlayersPanel room={room} meId={meId} isHost={isHost} onKick={(id) => void client.kick(id)} />

      {isHost ? (
        <>
          <button type="button" className="btn full" disabled={client.busy} onClick={() => void client.changePhase("discussion")}><Bi k="nextRound" /></button>
          <div className="sectionTitle small"><Bi k="nextRoundSettings" /></div>
          <HostSettings client={client} room={room} />
        </>
      ) : (
        <div className="notice"><Bi k="waitingHost" /></div>
      )}
      <div className="actions"><button type="button" className="btn ghost" onClick={client.leave}><Bi k="leaveRoom" inline /></button></div>
    </div>
  );
}

// ───────────────────────────── finished ─────────────────────────────

export function FinishedScreen({ client, room, meId }: { client: GameClient; room: PublicRoom; meId: string }) {
  const isHost = room.hostPlayerId === meId;
  const report = room.report;
  const rows = useMemo(() => {
    if (!report) return [];
    return room.players
      .filter((p) => report.roles[p.id])
      .map((p) => ({
        id: p.id,
        name: p.name,
        role: report.roles[p.id],
        points: report.points[p.id] ?? 0,
        total: room.matchScores[p.id] ?? 0,
        rounds: report.rounds.map((r) => r.points[p.id]).filter((v): v is number => v !== undefined)
      }))
      .sort((a, b) => b.points - a.points);
  }, [report, room.players, room.matchScores]);
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

  return (
    <div className="card">
      <div className={report?.outcome === "imposters" ? "winner imposterWin" : "winner"}>
        <Bi k={report?.outcome === "civilians" ? "civiliansWin" : report?.outcome === "imposters" ? "impostersWin" : "matchEnded"} />
      </div>
      {report?.outcome ? <p className="muted center"><Bi k={report.outcome === "civilians" ? "outcomeCivilians" : "outcomeImposters"} /></p> : null}
      {report ? (
        <div className="notice center">
          <div className="muted small"><Bi k="wordWas" /></div>
          <div className="roleWord gradient"><Dual en={report.word} hi={report.word_hi} /></div>
          <div className="muted"><Bi k="category" inline />: <Dual en={report.category} hi={report.category_hi} /></div>
        </div>
      ) : null}

      <div className="sectionTitle small"><Bi k="scoreboard" /></div>
      <div className="scoreTable">
        <div className="scoreRow scoreHead"><span /><span><Bi k="thisMatch" inline /></span><span><Bi k="total" inline /></span></div>
        {rows.map((row) => (
          <div className="scoreRow" key={row.id}>
            <span>
              <strong>{row.name}</strong>
              <span className={row.role === "imposter" ? "tag imposterTag" : "tag"}>{row.role === "imposter" ? <Bi k="roleImposter" inline /> : <Bi k="roleCivilian" inline />}</span>
              <div className="muted small"><Bi k="byRound" inline />: {row.rounds.length ? row.rounds.map(signed).join(", ") : "—"}</div>
            </span>
            <span className="scoreNum">{signed(row.points)}</span>
            <span className="scoreNum">{row.total}</span>
          </div>
        ))}
      </div>

      <div className="sectionTitle small"><Bi k="players" /></div>
      <PlayersPanel room={room} meId={meId} isHost={isHost} onKick={(id) => void client.kick(id)} />

      {isHost ? (
        <div className="actions">
          <button type="button" className="btn" disabled={client.busy} onClick={() => void client.start()}><Bi k="playAgain" /></button>
          <button type="button" className="btn secondary" disabled={client.busy} onClick={() => void client.changePhase("lobby")}><Bi k="backToLobby" /></button>
        </div>
      ) : (
        <div className="notice"><Bi k="waitingHost" /></div>
      )}
      <div className="actions"><button type="button" className="btn ghost" onClick={client.leave}><Bi k="leaveRoom" inline /></button></div>
    </div>
  );
}
