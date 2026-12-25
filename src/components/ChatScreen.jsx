import React, { useState, useRef, useEffect, useCallback } from "react";
import { Send, RotateCcw, Volume2, VolumeX, Mic, MicOff, Trash2 } from "lucide-react";
import ChatBubble from "./ChatBubble";
import { speakText, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst, playTick } from "../utils/sounds";
import { createRecognizer } from "../utils/listen";
import { loadChat, saveChat } from "../utils/chatStore";
import { askUltron } from "../utils/askUltron";
import ErrorNote from "./ErrorNote";

// Same limits as api/_lib/validate.js
const HISTORY_ITEMS = 20;
const HISTORY_CHARS = 2000;

export default function ChatScreen({ onBack }) {
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // A saved chat can end on an unanswered message if the page was closed mid-reply.
  const [error, setError] = useState(() =>
    messages.at(-1)?.role === "user" ? "Pichla jawab adhoora reh gaya." : null
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(true);
  const scrollRef = useRef(null);
  const voiceOnRef = useRef(true);
  const recognizerRef = useRef(null);
  // Bumped on clear and unmount, so a late reply is ignored.
  const requestRef = useRef(0);
  const typingTimerRef = useRef(null);
  // The mic callback outlives the render that created it, so it reads messages from here.
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Keyed on length so the typing effect does not write to storage on every tick.
  useEffect(() => {
    saveChat(messagesRef.current);
  }, [messages.length]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 3000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  useEffect(() => {
    voiceOnRef.current = voiceOn;
    if (!voiceOn) stopSpeaking();
  }, [voiceOn]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading, error]);

  useEffect(() => {
    return () => {
      cancelReply();
      stopSpeaking();
      if (recognizerRef.current) recognizerRef.current.stop();
    };
  }, []);

  function cancelReply() {
    requestRef.current++;
    clearTimeout(typingTimerRef.current);
  }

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
        typingTimerRef.current = setTimeout(step, 18);
      } else {
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, typing: false } : m)));
      }
    };
    step();
  }, []);

  // Answers the last user message in the list.
  async function requestReply(list) {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);

    try {
      const history = list.slice(0, -1).slice(-HISTORY_ITEMS).map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: (m.full || m.shown).slice(0, HISTORY_CHARS),
        speech: m.speech?.slice(0, HISTORY_CHARS),
      }));
      const answer = await askUltron({ mode: "chat", history, message: list.at(-1).shown });
      if (request !== requestRef.current) return;
      const reply = answer.text;

      playGlitchBurst();
      const id = crypto.randomUUID();
      setMessages((prev) => [...prev, { id, role: "ultron", shown: "", full: reply, speech: answer.speech, typing: true }]);
      typeOut(id, reply);
      if (voiceOnRef.current) speakText(answer);
    } catch (err) {
      if (request === requestRef.current) setError(err.message);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }

  function sendMessageWithText(text) {
    if (!text || loading) return;
    playBlip();
    const next = [...messagesRef.current, { id: crypto.randomUUID(), role: "user", shown: text }];
    setMessages(next);
    requestReply(next);
  }

  function clearChat() {
    playBlip();
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    cancelReply();
    stopSpeaking();
    recognizerRef.current?.abort();
    setMessages([]);
    setError(null);
    setLoading(false);
    setConfirmClear(false);
  }

  function sendMessage() {
    const text = input.trim();
    if (!text || loading) return;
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
    <div className="h-dvh w-full bg-black flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-900">
        <button
          onClick={() => {
            playBlip();
            onBack();
          }}
          className="-ml-2 p-2 text-zinc-500 hover:text-cyan-400 font-mono text-xs flex items-center gap-1"
        >
          <RotateCcw size={13} /> back
        </button>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full bg-cyan-500 ${loading ? "animate-ping" : "animate-pulse"}`} />
          <span className="text-cyan-400 font-mono text-xs tracking-widest">ULTRON</span>
        </div>
        <div className="flex items-center">
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className={`p-2 font-mono text-xs flex items-center gap-1 ${
                confirmClear ? "text-red-400" : "text-zinc-500 hover:text-cyan-400"
              }`}
              title="Clear chat history"
              aria-label={confirmClear ? "Tap again to clear chat history" : "Clear chat history"}
            >
              <Trash2 size={16} /> {confirmClear && "sure?"}
            </button>
          )}
          <button
            onClick={() => setVoiceOn((v) => !v)}
            className="p-2 text-zinc-500 hover:text-cyan-400"
            title={voiceOn ? "Mute Ultron" : "Unmute Ultron"}
            aria-label={voiceOn ? "Mute Ultron" : "Unmute Ultron"}
          >
            {voiceOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </div>

      <div ref={scrollRef} role="log" className="flex-1 min-h-0 overflow-y-auto px-4 py-6 flex flex-col gap-4">
        {messages.length === 0 && (
          <p className="text-zinc-600 font-mono text-sm text-center mt-10">connection open. say something.</p>
        )}
        {messages.map((m) => (
          <ChatBubble key={m.id} message={m} />
        ))}
        {loading && messages[messages.length - 1]?.role === "user" && (
          <div className="text-zinc-600 font-mono text-sm">ultron is deciding how to respond...</div>
        )}
        {error && !loading && (
          <ErrorNote message={error} onRetry={messages.at(-1)?.role === "user" ? () => requestReply(messages) : null} />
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

      <div className="border-t border-zinc-900 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          maxLength={1000}
          placeholder="talk to Ultron..."
          aria-label="message to Ultron"
          enterKeyHint="send"
          className="flex-1 bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600 min-w-0"
        />
        <button
          onClick={toggleMic}
          className={`px-4 flex items-center justify-center transition-colors ${
            listening ? "bg-cyan-500 animate-pulse" : "bg-zinc-800 hover:bg-zinc-700"
          }`}
          title={listening ? "Stop listening" : "Speak to Ultron"}
          aria-label={listening ? "Stop listening" : "Speak to Ultron"}
        >
          {listening ? <MicOff size={18} className="text-black" /> : <Mic size={18} className="text-zinc-300" />}
        </button>
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          aria-label="Send"
          className="bg-cyan-500 hover:bg-cyan-400 disabled:bg-zinc-800 px-4 flex items-center justify-center transition-colors"
        >
          <Send size={18} className="text-black" />
        </button>
      </div>
    </div>
  );
}