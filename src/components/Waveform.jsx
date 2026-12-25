import React, { useEffect, useRef } from "react";
import { voiceLevels } from "../utils/speak";

const BARS = 16;

// Follows Ultron's real voice while he speaks, moves slowly while he thinks, and rests
// as a flat line otherwise.
export default function Waveform({ thinking = false }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame;
    const draw = (time) => {
      const levels = voiceLevels(BARS, time);
      [...ref.current.children].forEach((bar, i) => {
        const idle = thinking ? 0.2 + 0.15 * Math.sin(time / 260 + i * 0.6) : 0.1;
        bar.style.transform = `scaleY(${Math.max(0.1, levels ? levels[i] : idle)})`;
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [thinking]);

  return (
    <div ref={ref} aria-hidden="true" className="flex h-8 items-center gap-[3px] max-[359px]:gap-0.5">
      {Array.from({ length: BARS }, (_, i) => (
        <i key={i} className="h-full w-[3px] rounded-full bg-ember" style={{ transform: "scaleY(0.1)" }} />
      ))}
    </div>
  );
}
