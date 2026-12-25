import React from "react";
import { TriangleAlert } from "lucide-react";

export default function ErrorNote({ message, onRetry }) {
  return (
    <div role="alert" className="w-full max-w-sm border border-red-900 bg-zinc-950 px-4 py-3 font-mono text-sm text-red-400">
      <p className="flex items-start gap-2">
        <TriangleAlert size={16} className="shrink-0 mt-0.5" /> {message}
      </p>
      {onRetry && (
        <button onClick={onRetry} className="mt-1 py-2 text-zinc-300 hover:text-cyan-400 underline underline-offset-4">
          retry
        </button>
      )}
    </div>
  );
}
