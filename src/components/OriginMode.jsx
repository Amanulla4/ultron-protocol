import React, { useState } from "react";
import { useUltronReply } from "../utils/useUltronReply";
import { loadMemory } from "../utils/memoryStore";
import { playBlip } from "../utils/sounds";
import ModeScreen from "./ModeScreen";
import { FIELD, PRIMARY } from "./styles";

const QUESTIONS = [
  { key: "name", label: "Tumhara naam?", placeholder: "Jaise: Aman" },
  { key: "peeve", label: "Kis cheez par sabse jaldi gussa aata hai?", placeholder: "Jaise: deadline ke waqt slow wifi" },
  { key: "power", label: "Tumhari sabse badi taaqat kya hai?", placeholder: "Jaise: tension mein bhi shaant rehna" },
  { key: "fix", label: "Poori power mil jaye to sabse pehle kya theek ya khatam karoge?", placeholder: "Jaise: mere sheher ka traffic" },
];

export default function OriginMode({ onBack }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [current, setCurrent] = useState(() => loadMemory().name);
  const reply = useUltronReply();
  const { reply: story, error, loading, ask } = reply;

  function handleNext() {
    if (!current.trim() || loading) return;
    playBlip();
    const updated = { ...answers, [QUESTIONS[step].key]: current.trim() };
    setAnswers(updated);
    setCurrent("");

    if (step < QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      generateStory(updated);
    }
  }

  function generateStory(finalAnswers) {
    const message = `Name: ${finalAnswers.name}. Biggest pet peeve: ${finalAnswers.peeve}. Strongest skill/power: ${finalAnswers.power}. What they'd fix/destroy with unlimited power: ${finalAnswers.fix}.`;
    ask({ mode: "origin", message });
  }

  function reset() {
    playBlip();
    setStep(0);
    setAnswers({});
    setCurrent("");
    reply.reset();
  }

  return (
    <ModeScreen
      kind="origin"
      title="Origin"
      intro="Char sawaal, sach sach jawab. Phir main bataunga ki tum villain kaise bane."
      onBack={onBack}
      reply={reply}
      onRetry={() => generateStory(answers)}
      extra={
        <button onClick={reset} className="mt-2 py-3 text-mute underline underline-offset-4 hover:text-bright">
          Naye jawab do
        </button>
      }
    >
      {!story && !error && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-mute">
            Sawaal {step + 1} / {QUESTIONS.length}
          </p>
          <label htmlFor="origin-answer" className="mb-2 font-display text-2xl leading-snug text-bright">
            {QUESTIONS[step].label}
          </label>
          <input
            id="origin-answer"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleNext()}
            placeholder={QUESTIONS[step].placeholder}
            maxLength={200}
            autoFocus
            className={FIELD}
          />
          <button onClick={handleNext} disabled={!current.trim() || loading} className={`${PRIMARY} mt-2`}>
            {loading ? "Kahani likh raha hoon" : step < QUESTIONS.length - 1 ? "Aage" : "Meri kahani batao"}
          </button>
        </div>
      )}
    </ModeScreen>
  );
}
