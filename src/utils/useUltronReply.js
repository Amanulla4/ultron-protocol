import { useCallback, useEffect, useRef, useState } from "react";
import { askUltron } from "./askUltron";
import { speakText, stopSpeaking } from "./speak";
import { playGlitchBurst } from "./sounds";

// One-shot request used by the Roast, Predict and Origin screens.
export function useUltronReply() {
  const [reply, setReply] = useState(null);
  const [speech, setSpeech] = useState(null);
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
    setReply(null);
    setError(null);
    setLoading(true);
    try {
      const { text, speech } = await askUltron(payload);
      if (request !== requestRef.current) return;
      setReply(text);
      setSpeech(speech);
      playGlitchBurst();
      speakText(text, speech);
    } catch (err) {
      if (request === requestRef.current) setError(err.message);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    requestRef.current++;
    stopSpeaking();
    setReply(null);
    setError(null);
    setLoading(false);
  }, []);

  return { reply, speech, error, loading, ask, reset };
}
