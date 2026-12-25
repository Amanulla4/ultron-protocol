import React from "react";
import { ArrowLeft } from "lucide-react";
import { playBlip } from "../utils/sounds";

export default function BackButton({ onBack }) {
  return (
    <button
      onClick={() => {
        playBlip();
        onBack();
      }}
      aria-label="Wapas home par"
      className="-ml-3 grid size-11 place-items-center rounded-full text-mute transition-colors hover:text-bright"
    >
      <ArrowLeft size={20} />
    </button>
  );
}
