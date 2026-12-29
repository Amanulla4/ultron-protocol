import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function Dialog({ title, onClose, children }) {
  const ref = useRef(null);

  useEffect(() => ref.current.showModal(), []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="dialog-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-3xl border border-line bg-ink text-silver backdrop:bg-black/60"
    >
      <div className="flex max-h-[80dvh] flex-col p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="dialog-title" className="font-display text-3xl leading-tight text-bright">
            {title}
          </h2>
          <button
            onClick={() => ref.current.close()}
            aria-label="Band karo"
            className="-mt-1 -mr-3 grid size-11 shrink-0 place-items-center rounded-full text-mute hover:text-bright"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
