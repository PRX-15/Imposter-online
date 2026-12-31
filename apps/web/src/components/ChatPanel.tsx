"use client";

import { useEffect, useRef, useState } from "react";
import { CHAT_LIMIT } from "../lib/chat";
import type { ChatLine } from "../lib/game-client";
import { Bi, useText } from "./lang";

interface Props {
  lines: ChatLine[];
  ejected: boolean;
  onSend: (message: string) => Promise<string>;
}

export function ChatPanel({ lines, ejected, onSend }: Props) {
  const t = useText();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lines.length]);

  async function submit() {
    const message = draft.trim();
    if (!message || sending) return;
    setSending(true);
    const problem = await onSend(message);
    setSending(false);
    setError(problem);
    if (!problem) setDraft("");
  }

  return (
    <div className="chatPanel">
      <div className="sectionTitle small"><Bi k="chat" /></div>
      {ejected ? <div className="notice"><Bi k="deadChatHint" /></div> : null}
      <div className="chatLog" ref={logRef}>
        {lines.length === 0 ? <span className="muted small"><Bi k="chatEmpty" /></span> : null}
        {lines.map((line) => (
          <div className={line.ejected ? "chatLine ejectedLine" : "chatLine"} key={line.id}>
            <strong>{line.name}{line.ejected ? <span className="tag ejectedTag"><Bi k="ejectedTag" inline /></span> : null}</strong> {line.message}
          </div>
        ))}
      </div>
      {error ? <div className="error">{error}</div> : null}
      <div className="chatForm">
        <input
          className="input"
          value={draft}
          maxLength={CHAT_LIMIT}
          placeholder={t("chatPlaceholder")}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") void submit(); }}
        />
        <button className="btn" type="button" disabled={sending || draft.trim().length === 0} onClick={() => void submit()}><Bi k="send" inline /></button>
      </div>
    </div>
  );
}
