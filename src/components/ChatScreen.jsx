import React, { useState, useRef, useEffect } from "react";
import { ArrowUp, AudioLines, ImagePlus, Volume2, VolumeX, Mic, MicOff, NotebookPen, Trash2, X } from "lucide-react";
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
import { preparePhoto } from "../utils/photo";
import { askUltron } from "../utils/askUltron";
import { typeWords, wordDelay } from "../utils/typeWords";
import ErrorNote from "./ErrorNote";

// Same limits as api/_lib/validate.js
const HISTORY_ITEMS = 20;
const HISTORY_CHARS = 2000;

const PHOTO_MEMORY = 6; // a photo can still be asked about this many messages later
const PHOTO_QUESTION = "Is photo par kya kahoge?";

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
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const fileRef = useRef(null);
  const scrollRef = useRef(null);
  const voiceOnRef = useRef(true);
  const recognizerRef = useRef(null);
  // Bumped on clear and unmount, so a late reply is ignored.
  const requestRef = useRef(0);
  const typerRef = useRef(null);
  // The mic callback outlives the render that created it, so it reads messages from here.
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Not on every change, because a reply being typed out changes many times a second.
  const lastReply = messages.at(-1)?.full;
  useEffect(() => {
    saveChat(messagesRef.current);
  }, [messages.length, lastReply]);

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
    typerRef.current?.cancel();
  }

  // Answers the last user message in the list. Resolves when Ultron has finished talking,
  // with the error text if he could not answer.
  async function requestReply(list, { aloud = voiceOnRef.current, onStart } = {}) {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    const speech = aloud ? startSpeech({ onStart }) : null;
    const id = crypto.randomUUID();
    const change = (fields) => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...fields } : m)));
    let words = 0;
    const typer = typeWords({
      wordMs: wordDelay(),
      onShow(shown) {
        if (words++) {
          change({ shown });
        } else {
          playGlitchBurst();
          setMessages((prev) => [...prev, { id, role: "ultron", shown, typing: true, ...finished }]);
        }
        if (!aloud) playTick(); // the ticks would talk over him
      },
      onDone: () => change({ typing: false }),
    });
    typerRef.current = typer;
    let finished = null;

    try {
      const { shown: message, image = list.at(-1).thumb } = list.at(-1);
      const earlier = list.slice(0, -1).slice(-HISTORY_ITEMS);
      // The latest photo goes along again, so he can still see it. Older ones are only mentioned.
      const recentPhoto = image ? undefined : earlier.slice(-PHOTO_MEMORY).findLast((m) => m.thumb);
      const history = earlier.map((m) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: `${m.thumb && m !== recentPhoto ? "(Photo bheji thi) " : ""}${m.full || m.shown}`.slice(0, HISTORY_CHARS),
        speech: m.speech?.slice(0, HISTORY_CHARS),
        image: m === recentPhoto ? m.image || m.thumb : undefined,
      }));
      const answer = await askUltron(
        { mode: "chat", history, message, image, memory: memoryRef.current },
        { onText: typer.write, onSpeech: speech?.add }
      );
      if (request !== requestRef.current) return;
      if (answer.memory) changeMemory(addToMemory(memoryRef.current, answer.memory));
      finished = { full: answer.text, speech: answer.speech };
      change(finished); // does nothing if no word is on screen yet
      typer.end(answer.text);
      speech?.end(answer);
    } catch (err) {
      speech?.end(null);
      if (request !== requestRef.current) return;
      typer.cancel();
      setMessages((prev) => prev.filter((m) => m.id !== id)); // half an answer is not kept
      setError(err.message);
      return err.message;
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
    await speech?.finished;
  }

  async function sendMessageWithText(text, { photo: sentPhoto, ...options } = {}) {
    if (!text || loading) return;
    playBlip();
    // An answer still being typed out is completed at once.
    typerRef.current?.cancel();
    const earlier = messagesRef.current.map((m) => (m.typing ? { ...m, shown: m.full, typing: false } : m));
    const next = [...earlier, { id: crypto.randomUUID(), role: "user", shown: text, ...sentPhoto }];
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
    const text = input.trim() || (photo ? PHOTO_QUESTION : "");
    if (!text || loading) return;
    setInput("");
    setPhoto(null);
    sendMessageWithText(text, { photo });
  }

  async function choosePhoto(event) {
    const [file] = event.target.files;
    event.target.value = ""; // so the same photo can be chosen again
    if (!file) return;
    setPhotoError("");
    try {
      setPhoto(await preparePhoto(file));
    } catch {
      setPhotoError("Ye photo khul nahi rahi. Koi doosri try karo.");
    }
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

  const canSend = Boolean(input.trim() || photo);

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
        {photoError && (
          <p role="alert" className="px-2 pb-2 text-sm text-ember">
            {photoError}
          </p>
        )}
        {photo && (
          <div className="mb-3 flex items-center gap-3">
            <img src={photo.thumb} alt="Chuni hui photo" className="size-16 rounded-xl object-cover" />
            <p className="flex-1 text-sm leading-snug text-mute">Photo jawab ke liye Google ya Groq ke AI ko jayegi.</p>
            <button
              onClick={() => setPhoto(null)}
              aria-label="Photo hatao"
              className="grid size-11 shrink-0 place-items-center rounded-full text-mute hover:text-bright"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="flex items-center gap-1 rounded-full border border-line bg-panel p-1.5 focus-within:border-ember">
          <input ref={fileRef} type="file" accept="image/*" onChange={choosePhoto} hidden />
          <button
            onClick={() => fileRef.current.click()}
            title="Photo bhejo"
            aria-label="Photo bhejo"
            className="grid size-12 shrink-0 place-items-center rounded-full text-mute transition-colors hover:text-bright"
          >
            <ImagePlus size={20} />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            maxLength={1000}
            placeholder={listening ? "Sun raha hoon" : photo ? "Photo ke baare mein" : "Kuch bolo"}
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
