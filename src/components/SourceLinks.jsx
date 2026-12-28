import React from "react";
import { ExternalLink } from "lucide-react";

const site = (url) => url.replace(/^https?:\/\/(www\.)?/, "").split(/[/?#]/)[0];

// The web pages behind an answer, so that prices and news can be checked.
export default function SourceLinks({ sources }) {
  return (
    <div className="mt-5">
      <p className="text-sm text-mute">Yahan se dekha</p>
      <ul>
        {sources.map(({ title, url }) => (
          <li key={url} className="border-b border-line">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center gap-3 py-2 text-sm text-silver transition-colors hover:text-ember"
            >
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <span className="max-w-[40%] shrink-0 truncate text-mute">{site(url)}</span>
              <ExternalLink size={14} className="shrink-0 text-mute" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
