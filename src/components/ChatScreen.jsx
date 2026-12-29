import React, { useState, useRef, useEffect } from "react";
import { ArrowUp, AudioLines, FileText, Volume2, VolumeX, Mic, MicOff, SlidersHorizontal, Square, Trash2, X } from "lucide-react";
import AttachMenu from "./AttachMenu";
import BackButton from "./BackButton";
import CallScreen from "./CallScreen";
import ChatBubble from "./ChatBubble";
import MemoryPanel from "./MemoryPanel";
import SettingsPanel from "./SettingsPanel";
import Waveform from "./Waveform";
import { isSpeaking, startSpeech, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst, playTick } from "../utils/sounds";
import { canListen, createRecognizer } from "../utils/listen";
import { loadChat, saveChat } from "../utils/chatStore";
import { addToMemory, loadMemory, saveMemory } from "../utils/memoryStore";
import { preparePhoto } from "../utils/photo";
import { readFile } from "../utils/readFile";
import { useSettings } from "../utils/settings";
import { askUltron } from "../utils/askUltron";
import { typeWords, wordDelay } from "../utils/typeWords";
import ErrorNote from "./ErrorNote";

// Same limits as api/_lib/validate.js
const HISTORY_ITEMS = 20;
const MESSAGE_CHARS = 4000;
const HISTORY_CHARS = 6000;

// Only the latest messages go along in full, so a long chat does not use up the free limits.
const FULL_ITEMS = 4;
const OLD_CHARS = 1000;

const PHOTO_MEMORY = 6; // a photo can still be asked about this many messages later
const PHOTO_QUESTION = "Is photo par kya kahoge?";
const FILE_QUESTION = "Is file mein kya hai?";

// Said in place of a file that does not go along. Its content is never saved, so after a
// refresh only the name is left.
const fileMention = ({ name }, gone) => `(File bheji thi: ${name}.${gone ? " Ab wo khuli nahi hai. Zaroorat ho to dobara maango." : ""}) `;
const hasContent = (file) => Boolean(file?.pdf || file?.text);

// How long the user can be quiet before Ultron speaks first, by how many replies in a row he
// has already given. After the last one he waits for the user.
const QUIET_MS = [30_000, 45_000, 120_000];
const READING_MS = 50; // more for each letter of an answer beyond the first few hundred

function quietLimit(messages) {
  const lastUser = messages.findLastIndex((m) => m.role === "user");
  const inARow = messages.length - 1 - lastUser;
  // In a chat where the user never said anything, one opening line is enough.
  if (lastUser < 0 && inARow > 0) return undefined;
  const length = inARow > 0 ? messages.at(-1).shown.length : 0;
  return QUIET_MS[inARow] && QUIET_MS[inARow] + Math.max(0, length - 300) * READING_MS;
}

const STARTERS = ["Aaj ka din bekaar tha", "Tum insaanon ke baare mein kya sochte ho?", "Interview ke liye 7 din ka plan banao"];

export default function ChatScreen({ onBack }) {
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState(null); // id of the message being rewritten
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
  const settings = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const memoryRef = useRef(memory);
  const [attachment, setAttachment] = useState(null);
  const [attachError, setAttachError] = useState("");
  const inputRef = useRef(null);
  const scrollRef = useRef(null);
  const followRef = useRef(true); // off while the user has scrolled up to read
  const abortRef = useRef(null);
  const voiceOnRef = useRef(true);
  const recognizerRef = useRef(null);
  // Bumped on clear and unmount, so a late reply is ignored.
  const requestRef = useRef(0);
  const typerRef = useRef(null);
  const nudgingRef = useRef(false); // Ultron is about to speak first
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
    if (followRef.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading, error]);

  // The box grows with the text, up to its maximum height.
  useEffect(() => {
    const box = inputRef.current;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [input]);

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
    abortRef.current?.abort();
  }

  // Stops the answer where it is. What is already on screen stays.
  function stopReply() {
    const answered = messagesRef.current.at(-1)?.role === "ultron";
    cancelReply();
    stopSpeaking();
    nudgingRef.current = false;
    setMessages((prev) => prev.map((m) => (m.typing ? { ...m, full: m.shown, typing: false } : m)));
    setLoading(false);
    if (!answered) setError("Rok diya.");
  }

  // Drops a line he was about to say on his own, because the user is doing something now.
  function cancelNudge() {
    if (!nudgingRef.current) return;
    nudgingRef.current = false;
    cancelReply();
    stopSpeaking();
    messagesRef.current = messagesRef.current.filter((m) => !m.typing || m.full);
    setMessages(messagesRef.current);
  }

  // Lets Ultron speak first after a silence. If that fails, nobody needs to know.
  function nudge(options) {
    // Browsers keep a page silent until it has been touched once.
    const aloud = voiceOnRef.current && navigator.userActivation?.hasBeenActive !== false;
    return requestReply(messagesRef.current, { aloud, ...options, isNudge: true });
  }

  // Answers the last user message in the list, or with `isNudge` speaks first. Resolves when Ultron has finished talking,
  // with the error text if he could not answer.
  async function requestReply(list, { aloud = voiceOnRef.current, onStart, isNudge = false } = {}) {
    const request = ++requestRef.current;
    const abort = new AbortController();
    abortRef.current = abort;
    setSearching(false);
    nudgingRef.current = isNudge;
    if (!isNudge) setLoading(true);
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
      const last = isNudge ? {} : list.at(-1);
      const { shown, image = last.thumb } = last;
      const file = hasContent(last.file) ? last.file : undefined;
      const message = last.file && !file ? (fileMention(last.file, true) + shown).slice(0, MESSAGE_CHARS) : shown;
      const earlier = (isNudge ? list : list.slice(0, -1)).slice(-HISTORY_ITEMS);
      // The latest photo goes along again, so he can still see it. Older ones are only mentioned.
      const recentPhoto = image || isNudge ? undefined : earlier.slice(-PHOTO_MEMORY).findLast((m) => m.thumb);
      // So does the latest file, for as long as the chat reaches back to it.
      const recentFile = file || isNudge ? undefined : earlier.findLast((m) => hasContent(m.file));
      const history = earlier.map((m, i) => ({
        role: m.role === "user" ? "user" : "assistant",
        content: `${m.thumb && m !== recentPhoto ? "(Photo bheji thi) " : ""}${m.file && m !== recentFile ? fileMention(m.file, !isNudge && !hasContent(m.file)) : ""}${m.full || m.shown}`.slice(
          0,
          i < earlier.length - FULL_ITEMS ? OLD_CHARS : HISTORY_CHARS
        ),
        speech: m.speech?.slice(0, OLD_CHARS),
        image: m === recentPhoto ? m.image || m.thumb : undefined,
        file: m === recentFile ? m.file : undefined,
      }));
      const answer = await askUltron(
        { mode: "chat", nudge: isNudge || undefined, call: inCallRef.current || undefined, history, message, image, file, memory: memoryRef.current },
        { onText: typer.write, onSpeech: speech?.add, onSearch: () => setSearching(true), signal: abort.signal }
      );
      if (request !== requestRef.current) return;
      if (answer.memory && !isNudge) changeMemory(addToMemory(memoryRef.current, answer.memory));
      finished = { full: answer.text, speech: answer.speech, sources: answer.sources };
      change(finished); // does nothing if no word is on screen yet
      typer.end(answer.text);
      speech?.end(answer);
    } catch (err) {
      speech?.end(null);
      if (request !== requestRef.current) return;
      typer.cancel();
      setMessages((prev) => prev.filter((m) => m.id !== id)); // half an answer is not kept
      // A file nobody can read would make every later message fail too, so it is let go.
      if (err.code === "file") setMessages((prev) => prev.map((m) => (m.file?.pdf ? { ...m, file: { name: m.file.name } } : m)));
      if (!isNudge) setError(err.message);
      return err.message;
    } finally {
      if (request === requestRef.current) {
        nudgingRef.current = false;
        setLoading(false);
      }
    }
    await speech?.finished;
  }

  async function sendMessageWithText(text, { attachment: sent, replaces, ...options } = {}) {
    if (!text || loading) return;
    playBlip();
    followRef.current = true;
    cancelNudge();
    // An answer still being typed out is completed at once.
    typerRef.current?.cancel();
    const all = messagesRef.current.map((m) => (m.typing ? { ...m, shown: m.full, typing: false } : m));
    // A rewritten message takes the place of the old one and of everything after it.
    const at = replaces ? all.findIndex((m) => m.id === replaces) : -1;
    const earlier = at < 0 ? all : all.slice(0, at);
    const next = [...earlier, { id: crypto.randomUUID(), role: "user", shown: text, ...sent }];
    setMessages(next);
    return requestReply(next, options);
  }

  // Asks for another answer to the last message.
  function regenerate() {
    playBlip();
    cancelNudge();
    stopSpeaking();
    followRef.current = true;
    const list = messagesRef.current.slice(0, -1);
    setMessages(list);
    requestReply(list);
  }

  function startEdit(message) {
    playBlip();
    setEditing(message.id);
    setInput(message.shown);
    const { thumb, image, file } = message;
    setAttachment(thumb ? { thumb, image } : hasContent(file) ? { file } : null);
    setAttachError("");
    inputRef.current.focus();
  }

  function cancelEdit() {
    setEditing(null);
    setInput("");
    setAttachment(null);
  }

  function clearChat() {
    playBlip();
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    cancelReply();
    nudgingRef.current = false;
    stopSpeaking();
    recognizerRef.current?.abort();
    setMessages([]);
    cancelEdit();
    setError(null);
    setLoading(false);
    setConfirmClear(false);
  }

  function sendMessage() {
    const text = input.trim() || (attachment ? (attachment.file ? FILE_QUESTION : PHOTO_QUESTION) : "");
    if (!text || loading) return;
    setInput("");
    setAttachment(null);
    setEditing(null);
    sendMessageWithText(text, { attachment, replaces: editing });
  }

  async function chooseFile(chosen) {
    setAttachError("");
    try {
      setAttachment({ file: await readFile(chosen) });
    } catch (err) {
      setAttachError(err.message);
    }
  }

  async function choosePhoto(file) {
    setAttachError("");
    try {
      setAttachment(await preparePhoto(file));
    } catch {
      setAttachError("Ye photo khul nahi rahi. Koi doosri try karo.");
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
        setListening(false);
        sendMessageWithText(transcript.trim().slice(0, MESSAGE_CHARS));
      },
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });

    if (!recognizer) {
      setMicSupported(false);
      return;
    }

    recognizerRef.current = recognizer;
    cancelNudge();
    stopSpeaking(); // or the mic would hear him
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
    cancelNudge();
    if (open) stopSpeaking();
    inCallRef.current = open;
    setInCall(open);
  }

  const busy = loading || error || inCall || listening || input || attachment || memoryOpen || settingsOpen || messages.at(-1)?.typing;
  const quietMs = busy || !settings.nudge ? undefined : quietLimit(messages);
  const nudgeRef = useRef(nudge);
  useEffect(() => {
    nudgeRef.current = nudge;
  });
  useEffect(() => {
    if (!quietMs) return;
    let timer;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (document.hidden || isSpeaking() ? wait() : nudgeRef.current()), quietMs);
    };
    // Reading back through the chat is not silence.
    const signs = ["pointerdown", "keydown", "wheel", "touchmove"];
    signs.forEach((sign) => window.addEventListener(sign, wait, { passive: true }));
    wait();
    return () => {
      clearTimeout(timer);
      signs.forEach((sign) => window.removeEventListener(sign, wait));
    };
  }, [quietMs, messages.length]);

  const canSend = Boolean(input.trim() || attachment);
  const answering = loading || messages.at(-1)?.typing;
  const lastUserId = messages.findLast((m) => m.role === "user")?.id;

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
            setSettingsOpen(true);
          }}
          className="grid size-11 shrink-0 place-items-center rounded-full text-mute transition-colors hover:text-bright"
          title="Settings"
          aria-label="Settings"
        >
          <SlidersHorizontal size={18} />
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

      <div
        ref={scrollRef}
        onScroll={({ currentTarget: box }) => {
          followRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        }}
        role="log"
        className="min-h-0 flex-1 overflow-y-auto"
      >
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
            <ChatBubble
              key={m.id}
              message={m}
              onEdit={m.id === lastUserId && !answering && !editing ? () => startEdit(m) : undefined}
              onRegenerate={
                !answering && m === messages.at(-1) && messages.at(-2)?.role === "user" ? regenerate : undefined
              }
            />
          ))}
          {loading && messages[messages.length - 1]?.role === "user" && (
            <p className="animate-pulse font-display text-[1.375rem] text-mute italic">
              {searching ? "Web par dhoondh raha hoon" : "Soch raha hoon"}
            </p>
          )}
          {error && !loading && (
            <ErrorNote message={error} onRetry={messages.at(-1)?.role === "user" ? () => requestReply(messages) : null} />
          )}
        </div>
      </div>

      {inCall && (
        <CallScreen
          onSay={(text, options) => sendMessageWithText(text, { aloud: true, ...options })}
          onNudge={settings.nudge ? (options) => nudge({ aloud: true, ...options }) : null}
          line={messages.at(-1)?.role === "ultron" ? messages.at(-1).shown : ""}
          onClose={() => toggleCall(false)}
        />
      )}
      {settingsOpen && (
        <SettingsPanel
          messages={messages}
          onMemory={() => {
            setSettingsOpen(false);
            setMemoryOpen(true);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {memoryOpen && <MemoryPanel memory={memory} onChange={changeMemory} onClose={() => setMemoryOpen(false)} />}

      {!micSupported && (
        <p className="px-6 pb-2 text-center text-sm text-mute">Is browser mein mic nahi chalta. Chrome mein try karo.</p>
      )}

      <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {attachError && (
          <p role="alert" className="px-2 pb-2 text-sm text-ember">
            {attachError}
          </p>
        )}
        {editing && (
          <div className="flex items-center justify-between pl-2 text-sm text-mute">
            Message badal rahe ho. Iske baad ki baatein hat jayengi.
            <button
              onClick={cancelEdit}
              aria-label="Badalna rehne do"
              className="grid size-11 shrink-0 place-items-center rounded-full hover:text-bright"
            >
              <X size={18} />
            </button>
          </div>
        )}
        {attachment && (
          <div className="mb-3 flex items-center gap-3">
            {attachment.file ? (
              <>
                <FileText size={24} className="ml-2 shrink-0 text-ember" />
                <div className="min-w-0 flex-1 text-sm leading-snug text-mute">
                  <p className="truncate text-bright">{attachment.file.name}</p>
                  File Google ya Groq ke free AI ko jayegi. ID ya bank ke kaagaz mat bhejna.
                </div>
              </>
            ) : (
              <>
                <img src={attachment.thumb} alt="Chuni hui photo" className="size-16 rounded-xl object-cover" />
                <p className="flex-1 text-sm leading-snug text-mute">Photo jawab ke liye Google ya Groq ke AI ko jayegi.</p>
              </>
            )}
            <button
              onClick={() => setAttachment(null)}
              aria-label={attachment.file ? "File hatao" : "Photo hatao"}
              className="grid size-11 shrink-0 place-items-center rounded-full text-mute hover:text-bright"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="flex items-end gap-1 rounded-[1.9rem] border border-line bg-panel p-1.5 focus-within:border-ember">
          <AttachMenu onPhoto={choosePhoto} onFile={chooseFile} />
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              sendMessage();
            }}
            maxLength={MESSAGE_CHARS}
            placeholder={listening ? "Sun raha hoon" : attachment ? (attachment.file ? "File ke baare mein" : "Photo ke baare mein") : "Kuch bolo"}
            aria-label="Ultron ko message"
            enterKeyHint="send"
            className="max-h-40 min-w-0 flex-1 resize-none bg-transparent py-3 text-base text-bright placeholder-mute outline-none"
          />
          {/* Stop while he answers, mic and call while the box is empty, send once there is text. */}
          {answering && !(canSend && !loading) ? (
            <button
              onClick={stopReply}
              title="Jawab roko"
              aria-label="Jawab roko"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-bright text-ink transition-colors hover:bg-silver"
            >
              <Square size={17} fill="currentColor" />
            </button>
          ) : canSend && !listening ? (
            <button
              onClick={sendMessage}
              aria-label="Bhejo"
              className="grid size-12 shrink-0 place-items-center rounded-full bg-blood text-white transition-colors hover:bg-blood-hover"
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
                  title="Call par baat karo"
                  aria-label="Call par baat karo"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-blood text-white transition-colors hover:bg-blood-hover"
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
