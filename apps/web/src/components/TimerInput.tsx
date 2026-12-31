"use client";

import { useState } from "react";
import { TIMER_MIN_SECONDS, clampInt, formatClock } from "../lib/format";
import { Bi, useText } from "./lang";
import type { StringKey } from "../lib/i18n";

interface Props {
  label: StringKey;
  value: number;
  max: number;
  presets: number[];
  onChange: (seconds: number) => void;
  disabled?: boolean;
}

/** Presets for quick picks plus free entry as a minutes : seconds clock. */
export function TimerInput({ label, value, max, presets, onChange, disabled }: Props) {
  const t = useText();
  const options = [0, ...presets];
  const [forceCustom, setForceCustom] = useState(false);
  const custom = forceCustom || !options.includes(value);
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  const maxMinutes = Math.floor(max / 60);

  const set = (m: number, s: number) => onChange(clampInt(m * 60 + s, 0, max));

  return (
    <div className="field">
      <label><Bi k={label} /></label>
      <select
        className="select"
        value={custom ? "custom" : String(value)}
        disabled={disabled}
        onChange={(event) => {
          if (event.target.value === "custom") {
            setForceCustom(true);
            if (value === 0) onChange(Math.min(max, Math.max(TIMER_MIN_SECONDS, presets[0] ?? 60)));
            return;
          }
          setForceCustom(false);
          onChange(Number(event.target.value));
        }}
      >
        {options.map((seconds) => (
          <option key={seconds} value={seconds}>{seconds === 0 ? t("noTimer") : formatClock(seconds)}</option>
        ))}
        <option value="custom">{t("customTime")}</option>
      </select>
      {custom ? (
        <>
          <div className="clockInputs">
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              max={maxMinutes}
              value={minutes}
              disabled={disabled}
              aria-label={t("minutes")}
              onChange={(event) => set(clampInt(Number(event.target.value), 0, maxMinutes), seconds)}
            />
            <span className="clockColon">:</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              value={String(seconds).padStart(2, "0")}
              disabled={disabled}
              aria-label={t("seconds")}
              onChange={(event) => set(minutes, clampInt(Number(event.target.value), 0, 59))}
            />
            <strong className="clockValue">{formatClock(value)}</strong>
          </div>
          <span className="muted small"><Bi k="maxTime" vars={{ t: formatClock(max) }} /></span>
        </>
      ) : null}
    </div>
  );
}
