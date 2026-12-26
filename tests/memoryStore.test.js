import { beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import { addToMemory, loadMemory, saveMemory } from "../src/utils/memoryStore.js";

let data;
beforeEach(() => {
  data = {};
  globalThis.localStorage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => (data[k] = v),
    removeItem: (k) => delete data[k],
  };
});

it("keeps the name and facts, and drops them when emptied", () => {
  saveMemory(addToMemory(loadMemory(), { name: "Aman", facts: ["Pune mein rehta hai"] }));
  assert.deepEqual(loadMemory(), { name: "Aman", facts: ["Pune mein rehta hai"] });
  saveMemory({ name: "", facts: [] });
  assert.deepEqual(data, {});
});

it("does not repeat a fact, and forgets the oldest when full", () => {
  let memory = { name: "Aman", facts: Array.from({ length: 25 }, (_, i) => `fact ${i}`) };
  memory = addToMemory(memory, { facts: ["Fact 0!", "naya"] });
  assert.equal(memory.name, "Aman");
  assert.equal(memory.facts.length, 25);
  assert.deepEqual(memory.facts.slice(-2), ["Fact 0!", "naya"]);
  assert.equal(memory.facts.includes("fact 1"), false);
});

it("ignores broken data", () => {
  for (const bad of ["{oops", "null", "[]", '{"name":5,"facts":[1,null]}']) {
    data["ultron-memory-v1"] = bad;
    assert.deepEqual(loadMemory(), { name: "", facts: [] });
  }
});
