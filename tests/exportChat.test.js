import { it } from "node:test";
import assert from "node:assert/strict";
import { chatToText } from "../src/utils/exportChat.js";

it("writes the whole talk in order, with whole replies, files and sources", () => {
  const text = chatToText(
    [
      { role: "user", shown: "ye dekho", thumb: "data:x", file: { name: "notes.pdf" } },
      { role: "ultron", shown: "Achha", full: "Achha, dekha.", typing: true, sources: [{ title: "IPL", url: "https://a.example" }] },
      { role: "ultron", shown: "aur", typing: true },
    ],
    "29 December 2026"
  );
  assert.match(text, /^Ultron se baat-cheet, 29 December 2026\n/);
  assert.ok(text.endsWith("Tum:\n(photo bheji)\n(file bheji: notes.pdf)\nye dekho\n\nUltron:\nAchha, dekha.\n- IPL: https://a.example\n"));
});
