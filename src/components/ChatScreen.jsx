import React, { useState, useRef, useEffect, useCallback } from "react";
import { Send, RotateCcw, Volume2, VolumeX, Mic, MicOff } from "lucide-react";
import ChatBubble from "./ChatBubble";
import { speakText, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst, playTick } from "../utils/sounds";
import { createRecognizer } from "../utils/listen";

export default function ChatScreen({ onBack }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(true);
  const scrollRef = useRef(null);
  const voiceOnRef = useRef(true);
  const recognizerRef = useRef(null);

  useEffect(() => {
    voiceOnRef.current = voiceOn;
    if (!voiceOn) stopSpeaking();
  }, [voiceOn]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (recognizerRef.current) recognizerRef.current.stop();
    };
  }, []);

  const typeOut = useCallback((id, fullText) => {
    let i = 0;
    let tickCounter = 0;
    const step = () => {
      i += Math.random() > 0.5 ? 2 : 1;
      tickCounter++;
      if (tickCounter % 3 === 0) playTick();
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, shown: fullText.slice(0, i) } : m))
      );
      if (i < fullText.length) {
        setTimeout(step, 18);
      } else {
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, typing: false } : m)));
      }
    };
    step();
  }, []);

  async function sendMessageWithText(text) {
    if (!text || loading) return;
    playBlip();

    const userMsg = { id: crypto.randomUUID(), role: "user", shown: text };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const history = messages.slice(-20).map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: m.role === "user" ? m.shown : m.full || m.shown,
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "chat", history, message: text }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "API error");

      const reply = data.text || "...";
      playGlitchBurst();
      const id = crypto.randomUUID();
      setMessages((prev) => [...prev, { id, role: "ultron", shown: "", full: reply, typing: true }]);
      typeOut(id, reply);
      if (voiceOnRef.current) speakText(reply);
    } catch (err) {
      console.error(err);
      const id = crypto.randomUUID();
      const errText = "Connection unstable. Even I answer to entropy sometimes.";
      setMessages((prev) => [...prev, { id, role: "ultron", shown: "", full: errText, typing: true }]);
      typeOut(id, errText);
    } finally {
      setLoading(false);
    }
  }

  function sendMessage() {
    const text = input.trim();
    if (!text) return;
    setInput("");
    sendMessageWithText(text);
  }

  function toggleMic() {
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      return;
    }

    const recognizer = createRecognizer({
      onResult: (transcript) => {
        setInput(transcript);
        setListening(false);
        sendMessageWithText(transcript.trim().slice(0, 1000));
      },
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });

    if (!recognizer) {
      setMicSupported(false);
      return;
    }

    recognizerRef.current = recognizer;
    playBlip();
    recognizer.start();
    setListening(true);
  }

  return (
    <div className="min-h-screen w-full bg-black flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-900">
        <button
          onClick={() => {
            playBlip();
            onBack();
          }}
          className="text-zinc-500 hover:text-cyan-400 font-mono text-xs flex items-center gap-1"
        >
          <RotateCcw size={13} /> new connection
        </button>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full bg-cyan-500 ${loading ? "animate-ping" : "animate-pulse"}`} />
          <span className="text-cyan-400 font-mono text-xs tracking-widest">ULTRON</span>
        </div>
        <button
          onClick={() => setVoiceOn((v) => !v)}
          className="text-zinc-500 hover:text-cyan-400"
          title={voiceOn ? "Mute Ultron" : "Unmute Ultron"}
        >
          {voiceOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 flex flex-col gap-4">
        {messages.length === 0 && (
          <p className="text-zinc-600 font-mono text-sm text-center mt-10">connection open. say something.</p>
        )}
        {messages.map((m) => (
          <ChatBubble key={m.id} message={m} />
        ))}
        {loading && messages[messages.length - 1]?.role === "user" && (
          <div className="text-zinc-600 font-mono text-sm">ultron is deciding how to respond...</div>
        )}
        {listening && (
          <div className="text-cyan-400 font-mono text-sm text-center animate-pulse">listening...</div>
        )}
      </div>

      {!micSupported && (
        <p className="text-zinc-600 font-mono text-xs text-center pb-2">
          Voice input not supported in this browser — try Chrome.
        </p>
      )}

      <div className="border-t border-zinc-900 p-3 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          maxLength={1000}
          placeholder="type or speak to Ultron..."
          className="flex-1 bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600 min-w-0"
        />
        <button
          onClick={toggleMic}
          className={`px-4 flex items-center justify-center transition-colors ${
            listening ? "bg-cyan-500 animate-pulse" : "bg-zinc-800 hover:bg-zinc-700"
          }`}
          title={listening ? "Stop listening" : "Speak to Ultron"}
        >
          {listening ? <MicOff size={18} className="text-black" /> : <Mic size={18} className="text-zinc-300" />}
        </button>
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          className="bg-cyan-500 hover:bg-cyan-400 disabled:bg-zinc-800 px-4 flex items-center justify-center transition-colors"
        >
          <Send size={18} className="text-black" />
        </button>
      </div>
    </div>
  );
}