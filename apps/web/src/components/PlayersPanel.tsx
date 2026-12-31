"use client";

import type { PlayerRole, PublicRoom } from "@imposter/game-engine";
import { Bi } from "./lang";

interface Props {
  room: PublicRoom;
  meId: string;
  isHost: boolean;
  onKick: (playerId: string) => void;
  showVotes?: boolean;
}

export function PlayersPanel({ room, meId, isHost, onKick, showVotes }: Props) {
  const roleLabel = (role: PlayerRole | undefined) => (role === "imposter" ? <Bi k="roleImposter" inline /> : role === "civilian" ? <Bi k="roleCivilian" inline /> : null);
  return (
    <div className="playerList">
      {room.players.map((player, index) => {
        const role = room.revealedRoles[player.id];
        const voted = showVotes && !player.eliminated && room.votedPlayerIds.includes(player.id);
        return (
          <div className={player.eliminated ? "playerRow ejected" : "playerRow"} key={player.id}>
            <span className="playerNumber">{index + 1}</span>
            <span className="playerName">
              {player.name}
              {player.id === meId ? <span className="tag"><Bi k="you" inline /></span> : null}
              {player.id === room.hostPlayerId ? <span className="tag hostTag"><Bi k="host" inline /></span> : null}
              {player.eliminated ? <span className="tag ejectedTag"><Bi k="ejectedTag" inline /></span> : null}
              {player.eliminated && role ? <span className="tag roleTag">{roleLabel(role)}</span> : null}
              {voted ? <span className="tag votedTag">✓ <Bi k="voted" inline /></span> : null}
            </span>
            {isHost && player.id !== meId ? (
              <button className="btn ghost kickBtn" type="button" onClick={() => onKick(player.id)}><Bi k="kick" inline /></button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
