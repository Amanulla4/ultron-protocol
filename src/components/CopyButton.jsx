import React, { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyButton({ text, className = "" }) {
  const [state, setState] = useState("Copy");

  useEffect(() => {
    if (state === "Copy") return;
    const t = setTimeout(() => setState("Copy"), 2000);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("Ho gaya");
    } catch {
      setState("Copy nahi hua");
    }
  }

  const Icon = state === "Ho gaya" ? Check : Copy;
  return (
    <button
      onClick={copy}
      className={`flex min-h-11 items-center gap-2 text-sm text-mute transition-colors hover:text-bright ${className}`}
    >
      <Icon size={14} /> <span role="status">{state}</span>
    </button>
  );
}
