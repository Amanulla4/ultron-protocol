import { useCallback, useEffect, useRef, useState } from "react";
import { askUltron } from "./askUltron";
import { speakText, stopSpeaking } from "./speak";
import { playGlitchBurst } from "./sounds";

// One-shot request used by the Roast, Predict and Origin screens.
export function useUltronReply() {
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Bumped on every new request, reset and unmount, so late answers are ignored.
  const requestRef = useRef(0);

  useEffect(
    () => () => {
      requestRef.current++;
      stopSpeaking();
    },
    []
  );

  const ask = useCallback(async (payload) => {
    const request = ++requestRef.current;
    stopSpeaking();
    setAnswer(null);
    setError(null);
    setLoading(true);
    try {
      const next = await askUltron(payload);
      if (request !== requestRef.current) return;
      setAnswer(next);
      playGlitchBurst();
      speakText(next);
    } catch (err) {
      if (request === requestRef.current) setError(err.message);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    requestRef.current++;
    stopSpeaking();
    setAnswer(null);
    setError(null);
    setLoading(false);
  }, []);

  return { reply: answer?.text ?? null, answer, error, loading, ask, reset };
}
