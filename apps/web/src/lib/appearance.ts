export type Material = "clay" | "glass";
export type Mode = "dark" | "light";
export type Appearance = { material: Material; mode: Mode };

export function readAppearance(): Appearance {
  const d = document.documentElement.dataset;
  return { material: d.material === "glass" ? "glass" : "clay", mode: d.mode === "light" ? "light" : "dark" };
}

export function saveAppearance({ material, mode }: Appearance) {
  Object.assign(document.documentElement.dataset, { material, mode });
  try {
    localStorage.setItem("imposter:material", material);
    localStorage.setItem("imposter:mode", mode);
  } catch {
    /* storage unavailable: applies to this visit only */
  }
}

/** Runs before first paint so a saved look never flashes the default. */
export const APPEARANCE_SCRIPT = `try{var d=document.documentElement.dataset;if(localStorage.getItem("imposter:material")==="glass")d.material="glass";if(localStorage.getItem("imposter:mode")==="light")d.mode="light"}catch(e){}`;
