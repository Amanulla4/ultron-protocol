import { saveFile } from "./saveFile.js";

const SITE = "https://ultron-protocol.vercel.app";

// The whole talk as plain text that opens anywhere.
export function chatToText(messages, date) {
  const turns = messages
    .filter((m) => !m.typing || m.full)
    .map((m) => {
      const lines = [m.role === "user" ? "Tum:" : "Ultron:"];
      if (m.thumb) lines.push("(photo bheji)");
      if (m.file) lines.push(`(file bheji: ${m.file.name})`);
      lines.push(m.full || m.shown);
      m.sources?.forEach(({ title, url }) => lines.push(`- ${title}: ${url}`));
      return lines.join("\n");
    });
  return [`Ultron se baat-cheet, ${date}\n${SITE}`, ...turns].join("\n\n") + "\n";
}

function createFile(messages) {
  const now = new Date();
  const text = chatToText(messages, now.toLocaleDateString("en-IN", { dateStyle: "long" }));
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  // Without the mark at the start, some phone apps show Hindi letters as garbage.
  return { text, file: new File(["\uFEFF", text], `ultron-chat-${day}.txt`, { type: "text/plain" }) };
}

export function saveChatFile(messages) {
  saveFile(createFile(messages).file);
  return "saved";
}

// Opens the share sheet where there is one, otherwise copies the talk. Resolves with
// "shared", "copied" or "cancelled".
export async function shareChat(messages) {
  const { text, file } = createFile(messages);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (err) {
      if (err.name === "AbortError") return "cancelled";
      // Any other failure falls through to copying.
    }
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
