import React, { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useUltronReply } from "../utils/useUltronReply";
import { loadMemory } from "../utils/memoryStore";
import { preparePhoto } from "../utils/photo";
import { playBlip } from "../utils/sounds";
import ModeScreen from "./ModeScreen";
import { FIELD, PRIMARY } from "./styles";

const SIDES = [
  { title: "Tum", name: "Tumhara naam", fact: "Apni ek aadat (chaho to)", unnamed: "Tum" },
  { title: "Dost", name: "Dost ka naam", fact: "Dost ki ek aadat (chaho to)", unnamed: "Tumhara dost" },
];
const EMPTY = { name: "", fact: "", photo: null };
const isReady = ({ name, photo }) => Boolean(name.trim() || photo);

function Player({ side, player, onChange }) {
  const [problem, setProblem] = useState("");
  const fileRef = useRef(null);

  async function choosePhoto(event) {
    const [file] = event.target.files;
    event.target.value = ""; // so the same photo can be chosen again
    if (!file) return;
    setProblem("");
    try {
      onChange({ photo: await preparePhoto(file) });
    } catch {
      setProblem("Ye photo khul nahi rahi. Koi doosri try karo.");
    }
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 font-display text-2xl text-bright">{side.title}</legend>
      <input
        value={player.name}
        onChange={(e) => onChange({ name: e.target.value })}
        maxLength={60}
        placeholder={side.name}
        aria-label={side.name}
        className={FIELD}
      />
      <input
        value={player.fact}
        onChange={(e) => onChange({ fact: e.target.value })}
        maxLength={300}
        placeholder={side.fact}
        aria-label={side.fact}
        className={FIELD}
      />
      <input ref={fileRef} type="file" accept="image/*" onChange={choosePhoto} hidden />
      {player.photo ? (
        <div className="flex items-center gap-3">
          <img src={player.photo.thumb} alt={`${side.title}: chuni hui photo`} className="size-16 rounded-xl object-cover" />
          <button
            onClick={() => onChange({ photo: null })}
            className="flex min-h-11 items-center gap-2 text-mute transition-colors hover:text-bright"
          >
            <X size={17} /> Photo hatao
          </button>
        </div>
      ) : (
        <button
          onClick={() => fileRef.current.click()}
          aria-label={`${side.title}: photo lagao`}
          className="flex min-h-11 items-center gap-2 self-start text-mute transition-colors hover:text-bright"
        >
          <ImagePlus size={17} /> Photo lagao
        </button>
      )}
      {problem && (
        <p role="alert" className="text-sm text-ember">
          {problem}
        </p>
      )}
    </fieldset>
  );
}

export default function BattleMode({ onBack }) {
  const [players, setPlayers] = useState(() => [{ ...EMPTY, name: loadMemory().name }, EMPTY]);
  // Kept from the moment of the battle, so editing a name later does not change its card.
  const [cardTitle, setCardTitle] = useState("");
  const reply = useUltronReply();
  const ready = players.every(isReady);

  const change = (index) => (fields) =>
    setPlayers((prev) => prev.map((player, i) => (i === index ? { ...player, ...fields } : player)));

  function startBattle() {
    if (!ready || reply.loading) return;
    playBlip();
    setCardTitle(players.map((p, i) => p.name.trim() || SIDES[i].unnamed).join(" vs "));
    reply.ask({
      mode: "battle",
      players: players.map(({ name, fact, photo }) => ({ name: name.trim(), fact: fact.trim(), image: photo?.image })),
    });
  }

  return (
    <ModeScreen
      kind="battle"
      title="Battle"
      intro="Dono ka naam ya photo do. Roast dono honge, haarega ek."
      onBack={onBack}
      reply={reply}
      onRetry={startBattle}
      cardTitle={cardTitle}
    >
      <div className="grid gap-8 sm:grid-cols-2 sm:gap-6">
        {SIDES.map((side, i) => (
          <Player key={side.title} side={side} player={players[i]} onChange={change(i)} />
        ))}
      </div>
      {players.some((p) => p.photo) && (
        <p className="mt-5 text-sm leading-snug text-mute">
          Photo jawab ke liye Google ya Groq ke AI ko jayegi. Dost ki ho to pehle usse pooch lo.
        </p>
      )}
      <button onClick={startBattle} disabled={reply.loading || !ready} className={`${PRIMARY} mt-7`}>
        {reply.loading ? "Dono ko tol raha hoon" : reply.answer ? "Phir se ladao" : "Ladao"}
      </button>
    </ModeScreen>
  );
}
