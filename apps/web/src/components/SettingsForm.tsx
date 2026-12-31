"use client";

import { imposterLimitForPlayers, type GameMode, type GameSettings } from "@imposter/game-engine";
import { DISCUSSION_MAX_SECONDS, DISCUSSION_PRESETS, VOTING_MAX_SECONDS, VOTING_PRESETS } from "../lib/format";
import { Bi, useText } from "./lang";
import { TimerInput } from "./TimerInput";

interface Props {
  value: GameSettings;
  onChange: (settings: GameSettings) => void;
  disabled?: boolean;
}

export function SettingsForm({ value, onChange, disabled }: Props) {
  const t = useText();
  const cap = imposterLimitForPlayers(value.maxPlayers);
  const update = (patch: Partial<GameSettings>) => onChange({ ...value, ...patch });
  const capacities = Array.from({ length: 18 }, (_, i) => i + 3);

  return (
    <div>
      <div className="field">
        <label><Bi k="capacity" /></label>
        <select
          className="select"
          disabled={disabled}
          value={value.maxPlayers}
          onChange={(event) => {
            const maxPlayers = Number(event.target.value);
            update({ maxPlayers, imposterCount: Math.min(value.imposterCount, imposterLimitForPlayers(maxPlayers)) });
          }}
        >
          {capacities.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div className="field">
        <label><Bi k="imposters" /></label>
        <select className="select" disabled={disabled} value={value.imposterCount} onChange={(event) => update({ imposterCount: Number(event.target.value) })}>
          {Array.from({ length: cap }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span className="muted small"><Bi k="imposterCapHint" vars={{ n: cap, c: value.maxPlayers }} /></span>
      </div>
      <div className="field">
        <label><Bi k="mode" /></label>
        <select className="select" disabled={disabled} value={value.mode ?? "classic"} onChange={(event) => update({ mode: event.target.value as GameMode })}>
          <option value="classic">{t("modeClassic")}</option>
          <option value="text">{t("modeText")}</option>
        </select>
      </div>
      <TimerInput label="discussionTimer" value={value.discussionSeconds} max={DISCUSSION_MAX_SECONDS} presets={DISCUSSION_PRESETS} disabled={disabled} onChange={(discussionSeconds) => update({ discussionSeconds })} />
      <TimerInput label="votingTimer" value={value.votingSeconds ?? 0} max={VOTING_MAX_SECONDS} presets={VOTING_PRESETS} disabled={disabled} onChange={(votingSeconds) => update({ votingSeconds })} />
      <div className="field">
        <label><Bi k="anonymous" /></label>
        <select className="select" disabled={disabled} value={value.anonymousVoting === false ? "off" : "on"} onChange={(event) => update({ anonymousVoting: event.target.value === "on" })}>
          <option value="on">{t("anonymousOn")}</option>
          <option value="off">{t("anonymousOff")}</option>
        </select>
      </div>
    </div>
  );
}
