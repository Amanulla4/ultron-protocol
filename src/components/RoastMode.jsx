import React, { useState } from "react";
import { useUltronReply } from "../utils/useUltronReply";
import { loadMemory } from "../utils/memoryStore";
import { playBlip } from "../utils/sounds";
import ModeScreen from "./ModeScreen";
import { FIELD, PRIMARY } from "./styles";

export default function RoastMode({ onBack }) {
  const [name, setName] = useState(() => loadMemory().name);
  const [fact, setFact] = useState("");
  const reply = useUltronReply();

  function getRoast() {
    if (!name.trim() || reply.loading) return;
    playBlip();
    reply.ask({ mode: "roast", name: name.trim(), fact: fact.trim() });
  }

  return (
    <ModeScreen
      kind="roast"
      title="Roast"
      intro="Naam batao aur apni ek aadat. Baaki main dekh lunga."
      onBack={onBack}
      reply={reply}
      onRetry={getRoast}
    >
      <div className="flex flex-col gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Tumhara naam"
          aria-label="Tumhara naam"
          className={FIELD}
        />
        <input
          value={fact}
          onChange={(e) => setFact(e.target.value)}
          maxLength={300}
          placeholder="Apni ek aadat (chaho to)"
          aria-label="Apni ek aadat (chaho to)"
          onKeyDown={(e) => e.key === "Enter" && getRoast()}
          className={FIELD}
        />
        <button onClick={getRoast} disabled={reply.loading || !name.trim()} className={`${PRIMARY} mt-2`}>
          {reply.loading ? "Tumhe parakh raha hoon" : "Roast karo"}
        </button>
      </div>
    </ModeScreen>
  );
}
