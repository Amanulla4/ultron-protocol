import { it } from "node:test";
import assert from "node:assert/strict";
import { loadBriefing, saveBriefing } from "../src/utils/briefingStore.js";

it("keeps the briefing for its day and language, and the city for longer", () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
  assert.deepEqual(loadBriefing("auto"), { city: "", topic: "", answer: null });
  const day = new Date(2026, 11, 29, 8);
  const answer = { text: "Uth gaye?" };
  saveBriefing({ city: "Pune", topic: "", answer, language: "auto" }, day);
  assert.deepEqual(loadBriefing("auto", new Date(2026, 11, 29, 23)).answer, answer);
  assert.equal(loadBriefing("ta", day).answer, null);
  assert.deepEqual(loadBriefing("auto", new Date(2026, 11, 30, 1)), { city: "Pune", topic: "", answer: null });
  delete globalThis.localStorage;
});
