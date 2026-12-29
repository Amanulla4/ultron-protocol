import React, { useEffect, useState } from "react";
import { Download, Share2, Volume2 } from "lucide-react";
import { downloadCard, shareCard } from "../utils/generateCard";
import { speakText } from "../utils/speak";

const NOTES = { copied: "Text aur link copy ho gaya" };
const FAILED = "Card nahi ban paya, dobara try karo";

export default function CardActions({ text, answer, kind, title, compact = false }) {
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
      setNote(NOTES[await action(text, kind, title)] || "");
    } catch {
      setNote(FAILED);
    } finally {
      setBusy(false);
    }
  }

  const style = `flex min-h-11 items-center gap-2 transition-colors hover:text-bright disabled:opacity-50 ${
    compact ? "text-sm text-mute" : "text-silver"
  }`;
  const icon = compact ? 14 : 17;

  return (
    <div className={compact ? "" : "mt-5"}>
      <div className="flex flex-wrap items-center gap-x-5">
        <button onClick={() => run(shareCard)} disabled={busy} className={style}>
          <Share2 size={icon} /> Share
        </button>
        <button onClick={() => run(downloadCard)} disabled={busy} className={style}>
          <Download size={icon} /> {compact ? "Card" : "Card save karo"}
        </button>
        {!compact && (
          <button onClick={() => speakText(answer, kind)} className={style}>
            <Volume2 size={icon} /> Phir se suno
          </button>
        )}
      </div>
      <p role="status" className="text-sm text-mute">
        {note}
      </p>
    </div>
  );
}
