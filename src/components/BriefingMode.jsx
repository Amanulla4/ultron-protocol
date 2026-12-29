import React, { useState } from "react";
import { useUltronReply } from "../utils/useUltronReply";
import { loadBriefing, saveBriefing } from "../utils/briefingStore";
import { loadMemory } from "../utils/memoryStore";
import { getSettings } from "../utils/settings";
import { playBlip } from "../utils/sounds";
import ModeScreen from "./ModeScreen";
import SourceLinks from "./SourceLinks";
import { FIELD, PRIMARY } from "./styles";

export default function BriefingMode({ onBack }) {
  const [saved] = useState(() => loadBriefing(getSettings().language));
  const [city, setCity] = useState(saved.city);
  const [topic, setTopic] = useState(saved.topic);
  const reply = useUltronReply(saved.answer);

  async function getBriefing() {
    if (reply.loading) return;
    playBlip();
    const { language } = getSettings();
    const choice = { city: city.trim(), topic: topic.trim() };
    const answer = await reply.ask({ mode: "briefing", ...choice, memory: loadMemory() });
    if (answer) saveBriefing({ ...choice, answer, language });
  }

  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long" });

  return (
    <ModeScreen
      kind="briefing"
      title="Aaj"
      intro="Mausam, teen khabrein, aur jo tum bhool rahe ho. Ek minute mein."
      onBack={onBack}
      reply={reply}
      onRetry={getBriefing}
      cardTitle={today}
      extra={reply.answer?.sources?.length > 0 && <SourceLinks sources={reply.answer.sources} />}
    >
      <div className="flex flex-col gap-3">
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          maxLength={60}
          placeholder="Tumhara sheher (mausam ke liye)"
          aria-label="Tumhara sheher (mausam ke liye)"
          autoComplete="address-level2"
          className={FIELD}
        />
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={100}
          placeholder="Koi khaas topic, jaise cricket (chaho to)"
          aria-label="Koi khaas topic, jaise cricket (chaho to)"
          onKeyDown={(e) => e.key === "Enter" && getBriefing()}
          className={FIELD}
        />
        <button onClick={getBriefing} disabled={reply.loading} className={`${PRIMARY} mt-2`}>
          {reply.loading ? "Khabrein padh raha hoon" : reply.answer ? "Taaza briefing lao" : "Aaj ki briefing sunao"}
        </button>
      </div>
    </ModeScreen>
  );
}
