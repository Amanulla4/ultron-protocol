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
