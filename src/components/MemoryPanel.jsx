import React, { useState } from "react";
import { X } from "lucide-react";
import Dialog from "./Dialog";

// Shows everything Ultron remembers, and lets the user take back any of it.
export default function MemoryPanel({ memory, onChange, onClose }) {
  const [confirmAll, setConfirmAll] = useState(false);
  const { name, facts } = memory;
  const empty = !name && !facts.length;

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
    <Dialog title={empty ? "Abhi kuch yaad nahi" : "Mujhe sab yaad hai"} onClose={onClose}>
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
    </Dialog>
  );
}
