import React from "react";
import { Download } from "lucide-react";
import { downloadCard } from "../utils/generateCard";

export default function ChatBubble({ message }) {
  const { role, shown, typing } = message;

  return (
    <div className={`flex flex-col ${role === "user" ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[85%] sm:max-w-md px-4 py-3 font-mono text-sm leading-relaxed break-words ${
          role === "user" ? "bg-zinc-800 text-zinc-100" : "bg-zinc-950 border border-cyan-900 text-cyan-400"
        }`}
      >
        {shown}
        {typing && <span className="animate-pulse">▍</span>}
      </div>
      {role === "ultron" && !typing && shown.length > 8 && (
        <button
          onClick={() => downloadCard(shown)}
          className="mt-1 flex items-center gap-1 text-zinc-600 hover:text-cyan-400 font-mono text-xs"
        >
          <Download size={12} /> screenshot this
        </button>
      )}
    </div>
  );
}