"use client";

import { useEffect, useState } from "react";
import { Bi, LangProvider } from "../components/lang";
import { FinishedScreen, HomeScreen, LobbyScreen, PlayScreen, RevealScreen, ResultsScreen } from "../components/screens";
import { Menu } from "../components/Menu";
import { useGameCues } from "../lib/feedback";
import { useGameClient } from "../lib/game-client";

const HINDI_KEY = "imposter:hindi";

export default function Page() {
  const client = useGameClient();
  const [hindi, setHindi] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    try {
      setHindi(window.localStorage.getItem(HINDI_KEY) === "1");
    } catch {
      /* storage unavailable: keep the default (English only) */
    }
  }, []);

  const toggleHindi = () => {
    const next = !hindi;
    setHindi(next);
    try {
      window.localStorage.setItem(HINDI_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const { room, me } = client;
  useGameCues(room?.phase, Boolean(room?.result?.caught), client.myVote ? `${client.myVote.ballotId}:${client.myVote.target}` : "");
  let screen = <HomeScreen client={client} />;
  if (room && me) {
    if (room.phase === "lobby") screen = <LobbyScreen client={client} room={room} meId={me.playerId} />;
    else if (room.phase === "reveal") screen = <RevealScreen client={client} room={room} meId={me.playerId} />;
    else if (room.phase === "discussion" || room.phase === "voting") screen = <PlayScreen client={client} room={room} meId={me.playerId} />;
    else if (room.phase === "results") screen = <ResultsScreen client={client} room={room} meId={me.playerId} />;
    else screen = <FinishedScreen client={client} room={room} meId={me.playerId} />;
  }

  return (
    <LangProvider hindi={hindi}>
      <main className="shell">
        <div className="topbar">
          <span className="brand">IMPOSTER</span>
          <div className="topActions">
            <button type="button" className="pill" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰ Menu</button>
            <button type="button" className={hindi ? "pill pillOn" : "pill"} aria-pressed={hindi} onClick={toggleHindi} lang="hi">
              {hindi ? "✓ हिन्दी" : "+ हिन्दी"}
            </button>
            <span className="pill">{client.connected ? <>● <Bi k="online" inline /></> : <>○ <Bi k="connecting" inline /></>}</span>
          </div>
        </div>

        {!room ? (
          <div className="hero">
            <div className="eyebrow">ONLINE</div>
            <h1><span className="gradient">IMPOSTER</span></h1>
            <p className="subtitle"><Bi k="tagline" /></p>
          </div>
        ) : null}

        {!client.connected && client.slow ? <div className="notice"><Bi k="wakingUp" /></div> : null}
        {client.notice === "kicked" ? <div className="error"><Bi k="kickedNotice" /></div> : null}
        {client.notice === "dropped" ? <div className="error"><Bi k="droppedNotice" /></div> : null}
        {client.error ? <div className="error">{client.error}</div> : null}

        {menu ? <Menu onClose={() => setMenu(false)} /> : null}
        <div hidden={menu}>{screen}</div>
      </main>
    </LangProvider>
  );
}
