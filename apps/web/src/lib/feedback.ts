"use client";

import { useEffect, useRef } from "react";

export type Cue = "reveal" | "vote" | "countdown" | "caught" | "victory";
export type Pref = "sound" | "haptics";

const DEFAULTS: Record<Pref, boolean> = { sound: false, haptics: true };

export function readPref(pref: Pref): boolean {
  try {
    const saved = localStorage.getItem(`imposter:${pref}`);
    return saved === null ? DEFAULTS[pref] : saved === "1";
  } catch {
    return DEFAULTS[pref];
  }
}

export function savePref(pref: Pref, on: boolean) {
  try {
    localStorage.setItem(`imposter:${pref}`, on ? "1" : "0");
  } catch {
    /* storage unavailable: the default applies */
  }
}

let context: AudioContext | null = null;

/** One shared context, created on demand. Browsers only let it start after a tap. */
function audio(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

// [frequency Hz, start s, length s, waveform]
const SOUNDS: Record<Cue, [number, number, number, OscillatorType][]> = {
  reveal: [[196, 0, 0.35, "triangle"], [294, 0.12, 0.35, "triangle"], [466, 0.28, 0.6, "sine"]],
  vote: [[660, 0, 0.06, "square"], [440, 0.07, 0.12, "triangle"]],
  countdown: [[880, 0, 0.09, "sine"]],
  caught: [[330, 0, 0.18, "sawtooth"], [247, 0.16, 0.18, "sawtooth"], [123, 0.32, 0.7, "sawtooth"]],
  victory: [[392, 0, 0.18, "triangle"], [494, 0.14, 0.18, "triangle"], [587, 0.28, 0.18, "triangle"], [784, 0.42, 0.7, "triangle"]]
};
const BUZZ: Record<Cue, number[]> = { reveal: [40, 60, 80], vote: [30], countdown: [20], caught: [120, 60, 200], victory: [60, 40, 60, 40, 160] };

export function cue(name: Cue) {
  if (readPref("haptics")) navigator.vibrate?.(BUZZ[name]); // iOS has no vibrate: this is a no-op there
  const ctx = readPref("sound") ? audio() : null;
  if (!ctx) return;
  for (const [frequency, start, length, type] of SOUNDS[name]) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = ctx.currentTime + start;
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.09, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  }
}

/** Cues from what this player can already see. Nothing fires for the state found on first load. */
export function useGameCues(phase: string | undefined, caught: boolean, voteKey: string) {
  const last = useRef({ phase, voteKey });
  useEffect(() => {
    const unlock = () => {
      if (readPref("sound")) audio();
    };
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  useEffect(() => {
    const before = last.current;
    last.current = { phase, voteKey };
    if (before.phase && phase !== before.phase) {
      if (phase === "reveal") cue("reveal");
      else if (phase === "results" && caught) cue("caught");
      else if (phase === "finished") cue("victory");
    }
    if (voteKey && voteKey !== before.voteKey && phase === before.phase) cue("vote");
  }, [phase, caught, voteKey]);
}
