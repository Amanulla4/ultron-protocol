import { useCallback, useEffect, useRef, useState } from "react";
import { askUltron } from "./askUltron";
import { startSpeech, stopSpeaking } from "./speak";
import { playGlitchBurst } from "./sounds";
import { typeWords, wordDelay } from "./typeWords";

// One-shot request used by the Roast, Predict and Origin screens.
export function useUltronReply() {
  const [shown, setShown] = useState(null); // the words on screen so far
  const [answer, setAnswer] = useState(null); // the whole answer, once it is all on screen
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Bumped on every new request, reset and unmount, so late answers are ignored.
  const requestRef = useRef(0);
  const typerRef = useRef(null);

  useEffect(
    () => () => {
      requestRef.current++;
      typerRef.current?.cancel();
      stopSpeaking();
    },
    []
  );

  const ask = useCallback(async (payload) => {
    const request = ++requestRef.current;
    const speech = startSpeech({ mode: payload.mode });
    typerRef.current?.cancel();
    let finished = null;
    const typer = typeWords({ onShow: setShown, onDone: () => setAnswer(finished), wordMs: wordDelay() });
    typerRef.current = typer;
    setShown(null);
    setAnswer(null);
    setError(null);
    setLoading(true);
    try {
      const next = await askUltron(payload, { onText: typer.write, onSpeech: speech.add });
      if (request !== requestRef.current) return;
      finished = next;
      typer.end(next.text);
      playGlitchBurst();
      speech.end(next);
    } catch (err) {
      speech.end(null);
      if (request !== requestRef.current) return;
      typer.cancel();
      setShown(null);
      setError(err.message);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    requestRef.current++;
    typerRef.current?.cancel();
    stopSpeaking();
    setShown(null);
    setAnswer(null);
    setError(null);
    setLoading(false);
  }, []);

  return { reply: shown, answer, error, loading, ask, reset };
}
