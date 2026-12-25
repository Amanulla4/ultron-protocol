import React from "react";
import { TriangleAlert } from "lucide-react";

export default function ErrorNote({ message, onRetry }) {
  return (
    <div role="alert" className="w-full rounded-2xl border border-blood bg-panel px-5 py-4 text-silver">
      <p className="flex items-start gap-3">
        <TriangleAlert size={18} className="mt-1 shrink-0 text-ember" /> {message}
      </p>
      {onRetry && (
        <button onClick={onRetry} className="ml-7.5 py-2.5 font-medium text-bright underline underline-offset-4 hover:text-ember">
          Dobara try karo
        </button>
      )}
    </div>
  );
}
