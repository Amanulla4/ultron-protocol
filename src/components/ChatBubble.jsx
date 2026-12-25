import React from "react";
import CardActions from "./CardActions";

// Ultron's words stand on the page by themselves; only the user's sit in a bubble.
export default function ChatBubble({ message }) {
  const { role, shown, typing } = message;

  if (role === "user") {
    return (
      <p className="max-w-[80%] self-end rounded-[1.125rem] rounded-br-sm bg-panel px-4 py-3 leading-relaxed break-words text-silver">
        {shown}
      </p>
    );
  }
  return (
    <div>
      <p className="font-display text-[1.375rem] leading-[1.4] break-words whitespace-pre-line text-bright sm:text-2xl sm:leading-[1.4]">
        {shown}
        {typing && <span className="ml-1 inline-block h-[1em] w-0.5 animate-pulse bg-ember align-[-0.15em]" />}
      </p>
      {!typing && shown.length > 8 && <CardActions text={shown} kind="chat" compact />}
    </div>
  );
}
