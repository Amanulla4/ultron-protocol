import React from "react";
import BackButton from "./BackButton";
import Caret from "./Caret";
import CardActions from "./CardActions";
import ErrorNote from "./ErrorNote";
import Waveform from "./Waveform";
import { reveal } from "../utils/reveal";

// Shared layout of the Roast, Battle, Future and Origin screens. `children` is the form.
export default function ModeScreen({ kind, title, intro, onBack, reply, onRetry, cardTitle, extra, children }) {
  const { reply: text, answer, error, loading } = reply;

  return (
    <div className="lamplit min-h-dvh w-full">
      <div className="mx-auto flex max-w-xl flex-col px-7 pt-5 pb-14">
        <header className="flex items-center justify-between">
          <BackButton onBack={onBack} />
          <Waveform thinking={loading} />
        </header>

        <h1 className="mt-12 font-display text-5xl leading-none tracking-tight text-bright sm:text-6xl">{title}</h1>
        <p className="mt-4 mb-9 max-w-sm leading-relaxed text-mute">{intro}</p>

        {children}

        {error && (
          <div ref={reveal} className="mt-8">
            <ErrorNote message={error} onRetry={onRetry} />
          </div>
        )}

        {text && (
          <section ref={reveal} className="mt-10 border-t border-line pt-8">
            <p dir="auto" className="font-display text-2xl leading-snug break-words whitespace-pre-line text-bright sm:text-[1.75rem]">
              {text}
              {!answer && <Caret />}
            </p>
            {answer && (
              <div ref={reveal}>
                <CardActions text={text} answer={answer} kind={kind} title={cardTitle} />
                {extra}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
