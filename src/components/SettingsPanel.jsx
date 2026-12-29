import React from "react";
import { ChevronRight, NotebookPen } from "lucide-react";
import Dialog from "./Dialog";
import { FIELD } from "./styles";
import { LANGUAGES } from "../utils/languages";
import { changeSettings, useSettings } from "../utils/settings";

const ROW = "border-t border-line py-4";

// `onMemory` is given only in the chat.
export default function SettingsPanel({ onMemory, onClose }) {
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
