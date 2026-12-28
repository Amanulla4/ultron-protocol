import React, { memo } from "react";
import CopyButton from "./CopyButton";
import { parseBlocks, parseInline } from "../utils/markdown";

function Inline({ text }) {
  return parseInline(text).map((piece, i) => {
    if (piece.type === "bold") {
      return (
        <strong key={i} className="font-semibold text-bright">
          <Inline text={piece.text} />
        </strong>
      );
    }
    if (piece.type === "italic") return <em key={i}>{piece.text}</em>;
    if (piece.type === "code") {
      return (
        <code key={i} className="rounded bg-panel px-1.5 py-0.5 font-mono text-[0.9em] text-bright">
          {piece.text}
        </code>
      );
    }
    if (piece.type === "link") {
      return (
        <a key={i} href={piece.href} target="_blank" rel="noopener noreferrer" className="text-ember underline underline-offset-4">
          {piece.text}
        </a>
      );
    }
    return piece.text;
  });
}

function Block({ block }) {
  if (block.type === "heading") {
    return (
      <h2 className={`font-display text-bright ${block.level < 3 ? "text-2xl" : "text-xl"}`}>
        <Inline text={block.text} />
      </h2>
    );
  }
  if (block.type === "rule") return <hr className="border-line" />;
  if (block.type === "code") {
    return (
      <div className="overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="flex items-center justify-between border-b border-line pr-1 pl-4 text-sm text-mute">
          {block.language || "code"}
          <CopyButton text={block.text} className="px-3" />
        </div>
        <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-sm leading-relaxed text-bright">
          {block.text}
        </pre>
      </div>
    );
  }
  if (block.type === "table") {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-mute text-bright">
              {block.head.map((cell, i) => (
                <th key={i} className="py-2 pr-5 align-top font-semibold">
                  <Inline text={cell} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, i) => (
              <tr key={i} className="border-b border-line">
                {row.map((cell, j) => (
                  <td key={j} className="min-w-28 py-2 pr-5 align-top">
                    <Inline text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (block.type === "list") {
    return (
      <ul className="space-y-2">
        {block.items.map((item, i) => (
          <li key={i} className={`flex gap-3 whitespace-pre-line ${item.nested ? "ml-8" : ""}`}>
            <span className="min-w-5 shrink-0 text-ember">{item.number === undefined ? "•" : `${item.number}.`}</span>
            <span className="min-w-0 flex-1">
              <Inline text={item.text} />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (block.type === "quote") {
    return (
      <blockquote className="border-l-2 border-ember pl-4 whitespace-pre-line text-mute">
        <Inline text={block.text} />
      </blockquote>
    );
  }
  return (
    <p className="whitespace-pre-line">
      <Inline text={block.text} />
    </p>
  );
}

// Everything is built as React elements, never as raw HTML, so an answer cannot run code.
export default memo(function Markdown({ text }) {
  return parseBlocks(text).map((block, i) => <Block key={i} block={block} />);
});
