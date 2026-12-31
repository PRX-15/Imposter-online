import { DISCUSSION_MAX_SECONDS, TIMER_MIN_SECONDS, VOTING_MAX_SECONDS, validateSettings, type GameSettings } from "@imposter/game-engine";

export const DISCUSSION_PRESETS = [60, 120, 180, 300, 600, 1800];
export const VOTING_PRESETS = [30, 60, 120, 180, 300];
export { DISCUSSION_MAX_SECONDS, VOTING_MAX_SECONDS, TIMER_MIN_SECONDS };

/** 125 -> "2:05" */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/** Returns the validation message for the settings, or "" when they are valid. */
export function settingsProblem(settings: GameSettings): string {
  try {
    validateSettings(settings);
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid settings.";
  }
}

export const clampInt = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? Math.trunc(value) : min));
