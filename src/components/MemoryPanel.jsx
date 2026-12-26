import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

// Shows everything Ultron remembers, and lets the user take back any of it.
export default function MemoryPanel({ memory, onChange, onClose }) {
  const ref = useRef(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const { name, facts } = memory;
  const empty = !name && !facts.length;

  useEffect(() => ref.current.showModal(), []);

  const row = (label, remove) => (
    <li key={label} className="flex items-center gap-2 border-t border-line">
      <span className="min-w-0 flex-1 py-3 break-words text-silver">{label}</span>
      <button
        onClick={remove}
        aria-label={`Bhool jao: ${label}`}
        className="-mr-3 grid size-11 shrink-0 place-items-center rounded-full text-mute transition-colors hover:text-ember"
      >
        <X size={17} />
      </button>
    </li>
  );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="memory-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-3xl border border-line bg-ink text-silver backdrop:bg-black/60"
    >
      <div className="flex max-h-[80dvh] flex-col p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="memory-title" className="font-display text-3xl leading-tight text-bright">
            {empty ? "Abhi kuch yaad nahi" : "Mujhe sab yaad hai"}
          </h2>
          <button
            onClick={() => ref.current.close()}
            aria-label="Band karo"
            className="-mt-1 -mr-3 grid size-11 shrink-0 place-items-center rounded-full text-mute hover:text-bright"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mt-2 mb-5 text-[0.9375rem] leading-relaxed text-mute">
          {empty
            ? "Apna naam ya kuch apne baare mein batao, main yaad rakhunga."
            : "Ye sirf isi browser mein rakha hai. Jawab dene ke liye har message ke saath AI ko jaata hai."}
        </p>
        <ul className="min-h-0 overflow-y-auto">
          {name && row(`Naam: ${name}`, () => onChange({ ...memory, name: "" }))}
          {facts.map((fact) => row(fact, () => onChange({ ...memory, facts: facts.filter((f) => f !== fact) })))}
        </ul>
        {!empty && (
          <button
            onClick={() => (confirmAll ? onChange({ name: "", facts: [] }) : setConfirmAll(true))}
            className={`mt-3 min-h-11 self-start underline underline-offset-4 ${confirmAll ? "text-ember" : "text-mute hover:text-bright"}`}
          >
            {confirmAll ? "Pakka? Sab bhool jaunga" : "Sab bhool jao"}
          </button>
        )}
      </div>
    </dialog>
  );
}
