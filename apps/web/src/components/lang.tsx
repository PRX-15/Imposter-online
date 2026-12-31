"use client";

import { createContext, useContext, type ReactNode } from "react";
import { STRINGS, fmt, text, type StringKey } from "../lib/i18n";

const LangContext = createContext<{ hindi: boolean }>({ hindi: false });

export function LangProvider({ hindi, children }: { hindi: boolean; children: ReactNode }) {
  return <LangContext.Provider value={{ hindi }}>{children}</LangContext.Provider>;
}

export const useHindi = () => useContext(LangContext).hindi;

/** Plain-string translation for attributes such as placeholders: "English / हिन्दी" when Hindi is on. */
export function useText() {
  const hindi = useHindi();
  return (key: StringKey, vars?: Record<string, string | number>) => text(key, hindi, vars);
}

/** Bilingual label: English always, Hindi underneath when the Hindi switch is on. */
export function Bi({ k, vars, inline }: { k: StringKey; vars?: Record<string, string | number>; inline?: boolean }) {
  const hindi = useHindi();
  const entry = STRINGS[k];
  if (!hindi) return <>{fmt(entry.en, vars)}</>;
  return (
    <>
      {fmt(entry.en, vars)}
      <span className={inline ? "hi hiInline" : "hi"} lang="hi">{fmt(entry.hi, vars)}</span>
    </>
  );
}

/** A word/category/hint in English with the Hindi version below it when Hindi is on. */
export function Dual({ en, hi }: { en: string; hi?: string | null }) {
  const hindi = useHindi();
  return (
    <>
      {en}
      {hindi && hi ? <span className="hi" lang="hi">{hi}</span> : null}
    </>
  );
}
