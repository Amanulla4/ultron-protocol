import React, { useEffect, useState } from "react";
import { Download, Share2, Volume2 } from "lucide-react";
import { downloadCard, shareCard } from "../utils/generateCard";
import { speakText } from "../utils/speak";

const NOTES = { copied: "text aur link copy ho gaya" };
const FAILED = "card nahi ban paya, dobara try karo";

export default function CardActions({ text, speech, kind, compact = false }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 3000);
    return () => clearTimeout(t);
  }, [note]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    try {
      setNote(NOTES[await action(text, kind)] || "");
    } catch {
      setNote(FAILED);
    } finally {
      setBusy(false);
    }
  }

  const style = `flex items-center gap-2 py-2 font-mono disabled:opacity-50 ${
    compact ? "text-xs text-zinc-500 hover:text-cyan-400" : "text-sm text-cyan-400 hover:text-cyan-300"
  }`;
  const icon = compact ? 12 : 16;

  return (
    <div className={compact ? "" : "mt-3"}>
      <div className="flex flex-wrap items-center gap-x-5">
        <button onClick={() => run(shareCard)} disabled={busy} className={style}>
          <Share2 size={icon} /> share
        </button>
        <button onClick={() => run(downloadCard)} disabled={busy} className={style}>
          <Download size={icon} /> {compact ? "save card" : `download ${kind} card`}
        </button>
        {!compact && (
          <button onClick={() => speakText(text, speech)} className={`${style} !text-zinc-500 hover:!text-cyan-400`}>
            <Volume2 size={icon} /> replay
          </button>
        )}
      </div>
      <p role="status" className="font-mono text-xs text-zinc-500">
        {note}
      </p>
    </div>
  );
}
