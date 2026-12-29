import React from "react";
import { FileText, Pencil, RotateCcw } from "lucide-react";
import Caret from "./Caret";
import CardActions from "./CardActions";
import CopyButton from "./CopyButton";
import Markdown from "./Markdown";
import SourceLinks from "./SourceLinks";
import { splitDetail, withoutMarks } from "../utils/markdown";

const ACTION = "flex min-h-11 items-center gap-2 text-sm text-mute transition-colors hover:text-bright";

// Ultron's words stand on the page by themselves; only the user's sit in a bubble. `onEdit`
// and `onRegenerate` are given only for the messages where they make sense right now.
export default function ChatBubble({ message, onEdit, onRegenerate }) {
  const { role, shown, typing, thumb, file } = message;

  if (role === "user") {
    return (
      <div className="flex max-w-[80%] flex-col items-end self-end">
        <div className="max-w-full overflow-hidden rounded-[1.125rem] rounded-br-sm bg-panel">
          {thumb && <img src={thumb} alt="Tumhari bheji photo" className="max-h-72 w-full min-w-40 object-cover" />}
          {file && (
            <p className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm text-bright">
              <FileText size={18} className="shrink-0 text-ember" />
              <span className="truncate">{file.name}</span>
            </p>
          )}
          <p dir="auto" className="px-4 py-3 leading-relaxed break-words whitespace-pre-wrap text-silver">{shown}</p>
        </div>
        {onEdit && (
          <button onClick={onEdit} className={ACTION}>
            <Pencil size={14} /> Badlo
          </button>
        )}
      </div>
    );
  }

  const { talk, detail } = splitDetail(shown);
  const line = withoutMarks(talk);
  return (
    <div className="min-w-0">
      {talk.trim() && (
        <div dir="auto" className="space-y-4 font-display text-[1.375rem] leading-[1.4] break-words text-bright sm:text-2xl sm:leading-[1.4]">
          <Markdown text={talk} />
        </div>
      )}
      {detail && (
        <div dir="auto" className="mt-5 space-y-4 leading-relaxed break-words text-silver">
          <Markdown text={detail} />
        </div>
      )}
      {typing && <Caret />}
      {!typing && message.sources && <SourceLinks sources={message.sources} />}
      {!typing && (
        <div className="mt-1 flex flex-wrap gap-x-4">
          <CopyButton text={shown} />
          {onRegenerate && (
            <button onClick={onRegenerate} className={ACTION}>
              <RotateCcw size={14} /> Naya jawab
            </button>
          )}
          {line.length > 8 && <CardActions text={line} kind="chat" compact />}
        </div>
      )}
    </div>
  );
}
