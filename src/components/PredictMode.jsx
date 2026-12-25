import React, { useState } from "react";
import { useUltronReply } from "../utils/useUltronReply";
import { playBlip } from "../utils/sounds";
import ModeScreen from "./ModeScreen";
import { FIELD, PRIMARY } from "./styles";

export default function PredictMode({ onBack }) {
  const [goal, setGoal] = useState("");
  const reply = useUltronReply();

  function getPrediction() {
    if (!goal.trim() || reply.loading) return;
    playBlip();
    reply.ask({ mode: "predict", message: goal.trim() });
  }

  return (
    <ModeScreen
      kind="predict"
      title="Future"
      intro="Apna goal ya sapna batao. Uska ant main pehle hi dekh chuka hoon."
      onBack={onBack}
      reply={reply}
      onRetry={getPrediction}
    >
      <div className="flex flex-col gap-3">
        <textarea
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          maxLength={1000}
          placeholder="Jaise: YouTube channel se 1 lakh subscribers"
          aria-label="Tumhara goal ya sapna"
          rows={3}
          className={`${FIELD} resize-none`}
        />
        <button onClick={getPrediction} disabled={reply.loading || !goal.trim()} className={`${PRIMARY} mt-2`}>
          {reply.loading ? "Aage dekh raha hoon" : "Mera future batao"}
        </button>
      </div>
    </ModeScreen>
  );
}
