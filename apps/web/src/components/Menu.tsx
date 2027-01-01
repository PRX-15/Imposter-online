"use client";

import { useEffect, useState } from "react";
import { readAppearance, saveAppearance, type Appearance } from "../lib/appearance";
import { cue, readPref, savePref, type Pref } from "../lib/feedback";
import { useHindi } from "./lang";

type Pair = [en: string, hi: string];

const HOW: [Pair, Pair][] = [
  [["Roles", "भूमिकाएँ"], ["Civilians see the secret word. Imposters see only a hint, and know each other.", "नागरिकों को गुप्त शब्द दिखता है। इम्पोस्टर को सिर्फ़ संकेत मिलता है, और वे एक-दूसरे को जानते हैं।"]],
  [["Discussion", "चर्चा"], ["Talk in person (IRL) or in chat (Text) without giving the word away.", "शब्द बताए बिना आमने-सामने या चैट में बात करें।"]],
  [["Voting", "वोटिंग"], ["Vote for a suspect. You can change your vote until voting ends. A tie means one revote.", "किसी संदिग्ध को वोट दें। वोटिंग खत्म होने तक वोट बदल सकते हैं। टाई होने पर दोबारा वोट होता है।"]],
  [["Discovery", "पहचान"], ["The ejected player's role is revealed.", "बाहर हुए खिलाड़ी की भूमिका बताई जाती है।"]],
  [["Winning", "जीत"], ["Civilians win by ejecting every imposter. Imposters win if they equal the civilians or survive all rounds.", "सभी इम्पोस्टर बाहर हों तो नागरिक जीतते हैं। इम्पोस्टर बराबरी पर आएँ या सारे राउंड बच जाएँ तो वे जीतते हैं।"]]
];

export function Menu({ onClose }: { onClose: () => void }) {
  const hindi = useHindi();
  const t = ([en, hi]: Pair) => (hindi ? `${en} / ${hi}` : en);
  const [look, setLook] = useState<Appearance>({ material: "clay", mode: "dark" });
  const [prefs, setPrefs] = useState({ sound: false, haptics: true });
  useEffect(() => {
    setLook(readAppearance());
    setPrefs({ sound: readPref("sound"), haptics: readPref("haptics") });
  }, []);
  const togglePref = (pref: Pref) => {
    const on = !prefs[pref];
    savePref(pref, on);
    setPrefs({ ...prefs, [pref]: on });
    if (on) cue("vote"); // a sample, so the player knows it worked
  };
  const apply = (patch: Partial<Appearance>) => {
    const next = { ...look, ...patch };
    saveAppearance(next);
    setLook(next);
  };
  const light = look.mode === "light";

  return (
    <div className="card menu">
      <button type="button" className="btn ghost" onClick={onClose} autoFocus>← {t(["Back to game", "खेल पर लौटें"])}</button>
      <details open>
        <summary>{t(["Appearance", "रूप"])}</summary>
        <div className="previews">
          {(["clay", "glass"] as const).map((m) => (
            <button type="button" key={m} className="preview" data-material={m} aria-pressed={look.material === m} onClick={() => apply({ material: m })}>
              {m === "clay" ? "Clay" : "Glass"}
            </button>
          ))}
        </div>
        <div className="row">
          <span>{light ? t(["Light mode", "लाइट मोड"]) : t(["Dark mode", "डार्क मोड"])}</span>
          <button type="button" className="themeToggle" aria-label={t(["Light mode", "लाइट मोड"])} aria-pressed={light} onClick={() => apply({ mode: light ? "dark" : "light" })}>
            <span aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/light-toggle.png" alt="" className="sun" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/dark-toggle.png" alt="" className="moon" />
            </span>
          </button>
        </div>
      </details>
      <details>
        <summary>{t(["Sound & haptics", "आवाज़ और कंपन"])}</summary>
        <div className="presets">
          <button type="button" className="pill" aria-pressed={prefs.sound} onClick={() => togglePref("sound")}>{t(["Sound", "आवाज़"])}: {prefs.sound ? "On" : "Off"}</button>
          <button type="button" className="pill" aria-pressed={prefs.haptics} onClick={() => togglePref("haptics")}>{t(["Haptics", "कंपन"])}: {prefs.haptics ? "On" : "Off"}</button>
        </div>
        <p className="muted small">{t(["Haptics depend on your device and browser. iPhones don't support them here.", "कंपन आपके डिवाइस और ब्राउज़र पर निर्भर है। iPhone पर यह काम नहीं करता।"])}</p>
      </details>
      <details>
        <summary>{t(["How to Play", "कैसे खेलें"])}</summary>
        {HOW.map(([title, body]) => (
          <section key={title[0]}><h3>{t(title)}</h3><p className="muted">{t(body)}</p></section>
        ))}
      </details>
      <details>
        <summary>{t(["About Imposter", "इम्पोस्टर के बारे में"])}</summary>
        <p className="muted">{t(["An online social deduction word game for 3–20 players, in English and Hindi.", "3–20 खिलाड़ियों के लिए अंग्रेज़ी और हिन्दी में एक ऑनलाइन शब्द-अनुमान खेल।"])}</p>
      </details>
    </div>
  );
}
