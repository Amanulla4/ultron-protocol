import React from "react";
import CardActions from "./CardActions";

// Ultron's words stand on the page by themselves; only the user's sit in a bubble.
export default function ChatBubble({ message }) {
  const { role, shown, typing, thumb } = message;

  if (role === "user") {
    return (
      <div className="max-w-[80%] self-end overflow-hidden rounded-[1.125rem] rounded-br-sm bg-panel">
        {thumb && <img src={thumb} alt="Tumhari bheji photo" className="max-h-72 w-full min-w-40 object-cover" />}
        <p className="px-4 py-3 leading-relaxed break-words text-silver">{shown}</p>
      </div>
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
