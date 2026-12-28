import React, { useEffect, useRef, useState } from "react";
import { FileText, ImagePlus, Paperclip } from "lucide-react";
import { FILE_TYPES } from "../utils/readFile";

const ITEM = "flex min-h-12 w-full items-center gap-3 px-4 text-left text-silver transition-colors hover:text-bright";

// One button for both kinds of attachment, because a phone has no room for two.
export default function AttachMenu({ onPhoto, onFile }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const photoRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !boxRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function pick(ref) {
    setOpen(false);
    ref.current.click();
  }

  const chosen = (use) => (event) => {
    const [file] = event.target.files;
    event.target.value = ""; // so the same file can be chosen again
    if (file) use(file);
  };

  return (
    <div ref={boxRef} className="relative shrink-0">
      <input ref={photoRef} type="file" accept="image/*" onChange={chosen(onPhoto)} hidden />
      <input ref={fileRef} type="file" accept={FILE_TYPES} onChange={chosen(onFile)} hidden />
      {open && (
        <div className="absolute bottom-full left-0 z-10 mb-3 w-56 rounded-2xl border border-line bg-panel py-1 shadow-xl">
          <button onClick={() => pick(photoRef)} className={ITEM}>
            <ImagePlus size={18} /> Photo
          </button>
          <button onClick={() => pick(fileRef)} className={ITEM}>
            <FileText size={18} /> PDF ya notes
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        title="Photo ya file bhejo"
        aria-label="Photo ya file bhejo"
        aria-expanded={open}
        className="grid size-12 place-items-center rounded-full text-mute transition-colors hover:text-bright"
      >
        <Paperclip size={20} />
      </button>
    </div>
  );
}
