import { beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import { loadChat, saveChat } from "../src/utils/chatStore.js";

const KEY = "ultron-chat-v1";
let data;
beforeEach(() => {
  data = {};
  globalThis.localStorage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => (data[k] = v),
    removeItem: (k) => delete data[k],
  };
});
const brief = (list) => list.map(({ role, shown }) => [role, shown]);

it("restores messages, using the full text of a reply still being typed", () => {
  saveChat([
    { role: "user", shown: "hi" },
    { role: "ultron", shown: "Ev", full: "Evolution.", typing: true },
  ]);
  assert.deepEqual(brief(loadChat()), [["user", "hi"], ["ultron", "Evolution."]]);
});

it("leaves out a reply that is still being written", () => {
  saveChat([{ role: "user", shown: "hi" }, { role: "ultron", shown: "Evol", typing: true }]);
  assert.deepEqual(brief(loadChat()), [["user", "hi"]]);
});

it("keeps only the last 100 messages", () => {
  saveChat(Array.from({ length: 130 }, (_, i) => ({ role: "user", shown: `m${i}` })));
  const list = loadChat();
  assert.equal(list.length, 100);
  assert.equal(list[0].shown, "m30");
});

it("ignores broken or foreign data", () => {
  assert.deepEqual(loadChat(), []);
  for (const bad of ["{oops", "null", "{}", '[null,{"role":"system","text":"x"},{"role":"user","text":5}]']) {
    data[KEY] = bad;
    assert.deepEqual(loadChat(), []);
  }
});

it("removes the entry when cleared and survives blocked storage", () => {
  saveChat([{ role: "user", shown: "hi" }]);
  saveChat([]);
  assert.equal(KEY in data, false);
  globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); } };
  saveChat([{ role: "user", shown: "hi" }]);
  assert.deepEqual(loadChat(), []);
});

it("keeps the small photo but not the big one, and drops anything that is not a photo", () => {
  const thumb = "data:image/jpeg;base64,AAAA";
  saveChat([{ role: "user", shown: "dekho", thumb, image: `${thumb}BBBB` }]);
  assert.doesNotMatch(data[KEY], /BBBB/);
  assert.equal(loadChat()[0].thumb, thumb);
  data[KEY] = JSON.stringify([{ role: "user", text: "x", thumb: "https://example.com/a.jpg" }]);
  assert.equal(loadChat()[0].thumb, undefined);
});

it("keeps source links, but only real web links", () => {
  const good = { title: "IPL", url: "https://ipl.example/1" };
  saveChat([{ role: "ultron", shown: "CSK.", sources: [good, { title: "x", url: "javascript:alert(1)" }, null] }]);
  assert.deepEqual(loadChat()[0].sources, [good]);
  data[KEY] = JSON.stringify([{ role: "ultron", text: "CSK.", sources: "x" }]);
  assert.equal(loadChat()[0].sources, undefined);
});

it("keeps the name of a file but not its content", () => {
  saveChat([{ role: "user", shown: "samjhao", file: { name: "notes.txt", text: "SECRET" } }]);
  assert.doesNotMatch(data[KEY], /SECRET/);
  assert.deepEqual(loadChat()[0].file, { name: "notes.txt" });
});
