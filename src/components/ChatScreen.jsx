import React, { useState, useRef, useEffect, useCallback } from "react";
import { ArrowUp, AudioLines, Volume2, VolumeX, Mic, MicOff, NotebookPen, Trash2 } from "lucide-react";
import BackButton from "./BackButton";
import CallScreen from "./CallScreen";
import ChatBubble from "./ChatBubble";
import MemoryPanel from "./MemoryPanel";
import Waveform from "./Waveform";
import { startSpeech, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst, playTick } from "../utils/sounds";
import { canListen, createRecognizer } from "../utils/listen";
import { loadChat, saveChat } from "../utils/chatStore";
import { addToMemory, loadMemory, saveMemory } from "../utils/memoryStore";
import { askUltron } from "../utils/askUltron";
import ErrorNote from "./ErrorNote";

// Same limits as api/_lib/validate.js
const HISTORY_ITEMS = 20;
const HISTORY_CHARS = 2000;

const STARTERS = ["Aaj ka din bekaar tha", "Tum insaanon ke baare mein kya sochte ho?", "Weekend pe kya karu?"];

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
  const [inCall, setInCall] = useState(false);
  const inCallRef = useRef(false);
  const [memory, setMemory] = useState(loadMemory);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const memoryRef = useRef(memory);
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

  function changeMemory(next) {
    memoryRef.current = next;
    setMemory(next);
    saveMemory(next);
  }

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
      if (tickCounter % 3 === 0 && !inCallRef.current) playTick();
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

  // Answers the last user message in the list. Resolves when Ultron has finished talking,
  // with the error text if he could not answer.
  async function requestReply(list, { aloud = voiceOnRef.current, onStart } = {}) {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    const speech = aloud ? startSpeech({ onStart }) : null;

    try {
      const history = list.slice(0, -1).slice(-HISTORY_ITEMS).map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: (m.full || m.shown).slice(0, HISTORY_CHARS),
        speech: m.speech?.slice(0, HISTORY_CHARS),
      }));
      const answer = await askUltron(
        { mode: "chat", history, message: list.at(-1).shown, memory: memoryRef.current },
        { onSpeech: speech?.add }
      );
      if (request !== requestRef.current) return;
      const reply = answer.text;
      if (answer.memory) changeMemory(addToMemory(memoryRef.current, answer.memory));

      playGlitchBurst();
      const id = crypto.randomUUID();
      setMessages((prev) => [...prev, { id, role: "ultron", shown: "", full: reply, speech: answer.speech, typing: true }]);
      typeOut(id, reply);
      speech?.end(answer);
    } catch (err) {
      speech?.end(null);
      if (request !== requestRef.current) return;
      setError(err.message);
      return err.message;
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
    await speech?.finished;
  }

  async function sendMessageWithText(text, options) {
    if (!text || loading) return;
    playBlip();
    const next = [...messagesRef.current, { id: crypto.randomUUID(), role: "user", shown: text }];
    setMessages(next);
    return requestReply(next, options);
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

  function toggleCall(open) {
    if (open && !canListen()) {
      setMicSupported(false);
      return;
    }
    recognizerRef.current?.abort();
    setListening(false);
    if (open) stopSpeaking();
    inCallRef.current = open;
    setInCall(open);
  }

  const canSend = Boolean(input.trim());

  return (
    <div className="lamplit flex h-dvh w-full flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-1 px-5 py-3">
        <BackButton onBack={onBack} />
        <h1 className="mr-auto font-display text-2xl text-bright">Ultron</h1>
        <div className="mr-1 ml-2 min-w-0 overflow-hidden">
          <Waveform thinking={loading} />
        </div>
        <button
          onClick={() => {
            playBlip();
            setMemoryOpen(true);
          }}
          className="grid size-11 shrink-0 place-items-center rounded-full text-mute transition-colors hover:text-bright"
          title="Ultron ko kya yaad hai"
          aria-label="Ultron ko kya yaad hai"
        >
          <NotebookPen size={18} />
        </button>
        {messages.length > 0 && (
          <button
            onClick={clearChat}
            className={`flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full text-sm transition-colors ${
              confirmClear ? "text-ember" : "text-mute hover:text-bright"
            }`}
            title="Chat mitao"
            aria-label={confirmClear ? "Chat mitane ke liye dobara dabao" : "Chat mitao"}
          >
            <Trash2 size={18} /> {confirmClear && "Pakka?"}
          </button>
        )}
        <button
          onClick={() => setVoiceOn((v) => !v)}
          className="-mr-2 grid size-11 place-items-center rounded-full text-mute transition-colors hover:text-bright"
          title={voiceOn ? "Awaaz band karo" : "Awaaz chalu karo"}
          aria-label={voiceOn ? "Awaaz band karo" : "Awaaz chalu karo"}
        >
          {voiceOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
      </header>

      <div ref={scrollRef} role="log" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-end gap-6 px-6 py-6">
          {messages.length === 0 && (
            <div>
              <p className="mb-6 font-display text-4xl leading-tight text-bright">Bolo, kya chal raha hai dimaag mein?</p>
              {STARTERS.map((text) => (
                <button
                  key={text}
                  onClick={() => sendMessageWithText(text)}
                  className="block w-full border-t border-line py-4 text-left text-silver transition-colors hover:text-ember"
                >
                  {text}
                </button>
              ))}
            </div>
          )}
          {messages.map((m) => (
            <ChatBubble key={m.id} message={m} />
          ))}
          {loading && messages[messages.length - 1]?.role === "user" && (
            <p className="animate-pulse font-display text-[1.375rem] text-mute italic">Soch raha hoon</p>
          )}
          {error && !loading && (
            <ErrorNote message={error} onRetry={messages.at(-1)?.role === "user" ? () => requestReply(messages) : null} />
          )}
        </div>
      </div>

      {inCall && (
        <CallScreen
          onSay={(text, options) => sendMessageWithText(text, { aloud: true, ...options })}
          line={messages.at(-1)?.role === "ultron" ? messages.at(-1).shown : ""}
          onClose={() => toggleCall(false)}
        />
      )}
      {memoryOpen && <MemoryPanel memory={memory} onChange={changeMemory} onClose={() => setMemoryOpen(false)} />}

      {!micSupported && (
        <p className="px-6 pb-2 text-center text-sm text-mute">Is browser mein mic nahi chalta. Chrome mein try karo.</p>
      )}

      <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 rounded-full border border-line bg-panel p-1.5 pl-5 focus-within:border-ember">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            maxLength={1000}
            placeholder={listening ? "Sun raha hoon" : "Kuch bolo"}
            aria-label="Ultron ko message"
            enterKeyHint="send"
            className="min-w-0 flex-1 bg-transparent py-2 text-base text-bright placeholder-mute outline-none"
          />
          {/* Mic and call while the box is empty, send once there is text. */}
          {canSend && !listening ? (
            <button
              onClick={sendMessage}
              disabled={loading}
              aria-label="Bhejo"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-blood text-white transition-colors hover:bg-blood-hover disabled:bg-line disabled:text-mute"
            >
              <ArrowUp size={21} />
            </button>
          ) : (
            <>
              <button
                onClick={toggleMic}
                title={listening ? "Sunna band karo" : "Bol kar batao"}
                aria-label={listening ? "Sunna band karo" : "Bol kar batao"}
                className={`grid size-12 shrink-0 place-items-center rounded-full transition-colors ${
                  listening ? "animate-pulse bg-bright text-ink" : "text-mute hover:text-bright"
                }`}
              >
                {listening ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              {!listening && (
                <button
                  onClick={() => toggleCall(true)}
                  disabled={loading}
                  title="Call par baat karo"
                  aria-label="Call par baat karo"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-blood text-white transition-colors hover:bg-blood-hover disabled:bg-line disabled:text-mute"
                >
                  <AudioLines size={21} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
