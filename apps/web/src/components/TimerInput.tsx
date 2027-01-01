"use client";

import { useState } from "react";
import { clampInt, formatClock } from "../lib/format";
import { Bi, useText } from "./lang";
import { Sheet } from "./Sheet";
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
  const [open, setOpen] = useState(false);
  const custom = !options.includes(value);
  const name = (s: number) => (s === 0 ? t("noTimer") : formatClock(s));
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  const maxMinutes = Math.floor(max / 60);

  const set = (m: number, s: number) => onChange(clampInt(m * 60 + s, 0, max));

  return (
    <div className="field">
      <label><Bi k={label} /></label>
      <button type="button" className="select" aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
        {name(value)}
      </button>
      <Sheet open={open} title={<Bi k={label} />} onClose={() => setOpen(false)}>
        <div className="presets">
          {options.map((preset) => (
            <button type="button" key={preset} className="pill" aria-pressed={value === preset} disabled={disabled} onClick={() => { onChange(preset); setOpen(false); }}>
              {name(preset)}
            </button>
          ))}
        </div>
        <details open={custom || undefined}>
          <summary>{t("customTime")}</summary>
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
        </details>
      </Sheet>
    </div>
  );
}
