import React, { useState } from "react";
import { ChevronRight, Download, NotebookPen, Share2 } from "lucide-react";
import Dialog from "./Dialog";
import { FIELD } from "./styles";
import { LANGUAGES } from "../utils/languages";
import { saveChatFile, shareChat } from "../utils/exportChat";
import { changeSettings, useSettings } from "../utils/settings";

const ROW = "border-t border-line py-4";

function Choice({ title, name, options }) {
  const settings = useSettings();
  return (
    <fieldset className={ROW}>
      <legend className="float-left mb-2 w-full text-bright">{title}</legend>
      <div className="clear-both flex rounded-full border border-line bg-panel p-1">
        {options.map(([value, label]) => (
          <label
            key={value}
            className="flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-full px-2 text-center text-[0.9375rem] text-mute transition-colors hover:text-bright has-checked:bg-blood has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ember"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={settings[name] === value}
              onChange={() => changeSettings({ [name]: value })}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const THEMES = [["dark", "Raat"], ["light", "Din"]];
const SIZES = [["normal", "Normal"], ["large", "Bada"], ["larger", "Aur bada"]];

const EXPORT_NOTES = {
  saved: "File save ho gayi.",
  shared: "",
  cancelled: "",
  copied: "Poori chat copy ho gayi, ab kahin bhi paste karo.",
};
const ACTION = "flex min-h-11 items-center gap-2 text-silver transition-colors hover:text-bright";

function ChatExport({ messages }) {
  const [note, setNote] = useState("");

  async function run(action) {
    try {
      setNote(EXPORT_NOTES[await action(messages)]);
    } catch {
      setNote("Nahi ho paya, dobara try karo.");
    }
  }

  return (
    <div className={ROW}>
      <p className="text-bright">Poori chat</p>
      <div className="flex flex-wrap gap-x-6">
        <button onClick={() => run(shareChat)} className={ACTION}>
          <Share2 size={17} /> Share karo
        </button>
        <button onClick={() => run(saveChatFile)} className={ACTION}>
          <Download size={17} /> File save karo
        </button>
      </div>
      <p role="status" className="text-sm leading-snug text-mute">
        {note}
      </p>
    </div>
  );
}

// `onMemory` and `messages` are given only in the chat.
export default function SettingsPanel({ onMemory, messages = [], onClose }) {
  const settings = useSettings();

  return (
    <Dialog title="Tumhari marzi" onClose={onClose}>
      <div className="mt-5 min-h-0 overflow-y-auto">
        <div className={ROW}>
          <label htmlFor="language" className="mb-2 block text-bright">
            Jawab ki language
          </label>
          <select
            id="language"
            value={settings.language}
            onChange={(e) => changeSettings({ language: e.target.value })}
            className={FIELD}
          >
            <option value="auto">Jis mein main likhu</option>
            {Object.entries(LANGUAGES).map(([id, { label }]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <p className="mt-2 text-sm leading-snug text-mute">Roast aur baaki modes mein bhi. Mic bhi isi language mein sunega.</p>
        </div>

        <div className={ROW}>
          <label className="flex min-h-7 cursor-pointer items-center gap-4 text-bright">
            <span className="flex-1">Main chup rahu to Ultron khud bole</span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.nudge}
              onChange={(e) => changeSettings({ nudge: e.target.checked })}
              className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border border-line bg-panel transition-colors before:absolute before:top-1/2 before:left-1 before:size-5 before:-translate-y-1/2 before:rounded-full before:bg-mute before:transition-transform checked:border-blood checked:bg-blood checked:before:translate-x-[1.125rem] checked:before:bg-white"
            />
          </label>
          <p className="mt-2 text-sm leading-snug text-mute">
            {settings.nudge ? "Chat mein 30 se 45 second baad, call par thoda jaldi." : "Ab wo tabhi bolega jab tum kuch bologe."}
          </p>
        </div>

        <Choice title="Rang" name="theme" options={THEMES} />
        <Choice title="Likhaai" name="size" options={SIZES} />

        {messages.length > 0 && <ChatExport messages={messages} />}

        {onMemory && (
          <button onClick={onMemory} className={`${ROW} flex min-h-14 w-full items-center gap-3 text-left text-bright hover:text-ember`}>
            <NotebookPen size={18} className="shrink-0" />
            <span className="flex-1">Ultron ko kya yaad hai</span>
            <ChevronRight size={18} className="shrink-0 text-mute" />
          </button>
        )}
      </div>
    </Dialog>
  );
}
