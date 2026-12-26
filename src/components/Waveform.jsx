import React, { useEffect, useRef } from "react";
import { voiceLevels } from "../utils/speak";

const BARS = 16;

// Follows Ultron's real voice while he speaks, moves slowly while he thinks, and rests
// as a flat line otherwise. While he listens, one ripple runs through it.
export default function Waveform({ thinking = false, listening = false, large = false }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame;
    const draw = (time) => {
      const levels = voiceLevels(BARS, time);
      [...ref.current.children].forEach((bar, i) => {
        const ripple = Math.max(0, Math.sin(time / 420 - i * 0.4)) ** 6;
        const idle = thinking ? 0.2 + 0.15 * Math.sin(time / 260 + i * 0.6) : listening ? 0.1 + 0.18 * ripple : 0.1;
        bar.style.transform = `scaleY(${Math.max(0.1, levels ? levels[i] : idle)})`;
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [thinking, listening]);

  return (
    <div ref={ref} aria-hidden="true" className={`flex items-center ${large ? "h-28 gap-2" : "h-8 gap-[3px] max-[359px]:gap-0.5"}`}>
      {Array.from({ length: BARS }, (_, i) => (
        <i key={i} className={`h-full rounded-full bg-ember ${large ? "w-1.5" : "w-[3px]"}`} style={{ transform: "scaleY(0.1)" }} />
      ))}
    </div>
  );
}
