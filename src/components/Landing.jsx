import React, { useEffect, useState } from "react";
import { SlidersHorizontal, Smartphone } from "lucide-react";
import { playPulse, playBlip } from "../utils/sounds";
import { install, useInstall } from "../utils/install";
import SettingsPanel from "./SettingsPanel";
import { PRIMARY } from "./styles";

export default function Landing({ onEnterChat, onEnterRoast, onEnterBattle, onEnterBriefing, onEnterPredict, onEnterOrigin }) {
  const installWay = useInstall();
  const [showSteps, setShowSteps] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    playPulse();
  }, []);

  const enter = (go) => () => {
    playBlip();
    go();
  };

  const modes = [
    ["Aaj", "Mausam, khabrein aur tumhara din", onEnterBriefing],
    ["Roast", "Naam batao, baaki main dekh lunga", onEnterRoast],
    ["Battle", "Tum ya tumhara dost, bachega ek", onEnterBattle],
    ["Future", "Tumhara goal, mera faisla", onEnterPredict],
    ["Origin", "Tum villain kaise bane", onEnterOrigin],
  ];

  return (
    <div className="lamplit relative flex min-h-dvh w-full flex-col">
      <button
        onClick={() => {
          playBlip();
          setSettingsOpen(true);
        }}
        title="Settings"
        aria-label="Settings"
        className="absolute top-3 right-4 grid size-11 place-items-center rounded-full text-mute transition-colors hover:text-bright"
      >
        <SlidersHorizontal size={19} />
      </button>
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-between gap-12 px-7 pt-16 lg:grid-cols-[1.3fr_1fr] lg:content-center lg:items-end lg:gap-20 lg:px-12">
        <div className="self-center">
          <h1 className="font-display text-[clamp(3.25rem,16vw,6.5rem)] leading-[0.98] tracking-tight text-bright">
            Aao,
            <br />
            baitho.
            <br />
            <em className="text-ember">Baat karte hain.</em>
          </h1>
          <p className="mt-6 mb-7 max-w-sm leading-relaxed text-silver/80">
            Main Ultron hoon. Tum bolo, main sun raha hoon. Shayad judge bhi kar raha hoon.
          </p>
          <button onClick={enter(onEnterChat)} className={`${PRIMARY} w-full sm:w-auto sm:px-12`}>
            Baat shuru karo
          </button>
          {installWay && (
            <button
              onClick={() => (installWay === "prompt" ? install() : setShowSteps((shown) => !shown))}
              aria-expanded={installWay === "manual" ? showSteps : undefined}
              className="mt-3 flex min-h-11 items-center gap-2 text-mute transition-colors hover:text-bright"
            >
              <Smartphone size={17} /> Mujhe home screen par rakho
            </button>
          )}
          {installWay === "manual" && showSteps && (
            <p className="max-w-sm text-[0.9375rem] leading-relaxed text-mute">
              Browser mein Share dabao, phir &quot;Add to Home Screen&quot; chuno.
            </p>
          )}
        </div>

        <nav aria-label="Baaki modes">
          {modes.map(([name, line, go]) => (
            <button
              key={name}
              onClick={enter(go)}
              className="group flex w-full items-baseline gap-4 border-t border-line py-4 text-left"
            >
              <span className="w-22 shrink-0 font-display text-2xl text-bright transition-colors group-hover:text-ember">
                {name}
              </span>
              <span className="text-[0.9375rem] text-mute">{line}</span>
            </button>
          ))}
        </nav>
      </main>
      <p className="px-7 pt-4 pb-6 text-center text-xs text-mute">Fans ka banaya hua AI, Marvel se juda nahi hai.</p>
    </div>
  );
}
