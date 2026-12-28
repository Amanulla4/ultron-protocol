import { it } from "node:test";
import assert from "node:assert/strict";
import { typeWords } from "../src/utils/typeWords.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function setup() {
  const seen = [];
  let done = 0;
  const typer = typeWords({ onShow: (text) => seen.push(text), onDone: () => done++, wordMs: 0 });
  return { typer, seen, isDone: () => done };
}

it("shows whole words, and holds back one that may still grow", async () => {
  const { typer, seen, isDone } = setup();
  typer.write("Aao, bai");
  await wait(20);
  assert.deepEqual([seen, isDone()], [["Aao,"], 0]);
  typer.write("Aao, baitho. Bo");
  typer.end("Aao, baitho. Bolo.");
  await wait(20);
  assert.deepEqual([seen, isDone()], [["Aao,", "Aao, baitho.", "Aao, baitho. Bolo."], 1]);
});

it("shows several words at a time when far behind, without losing any", async () => {
  const { typer, seen } = setup();
  const text = "ek do teen ".repeat(200).trim();
  typer.end(text);
  await wait(400);
  assert.equal(seen.at(-1), text);
  assert.ok(seen.length < 300);
});

it("ends on the final text even when the draft was different", async () => {
  const { typer, seen, isDone } = setup();
  typer.write("Ek do teen char");
  await wait(20);
  typer.end("Ek nayi baat");
  await wait(20);
  assert.deepEqual([seen.at(-1), isDone()], ["Ek nayi baat", 1]);
});

it("keeps every letter in scripts without spaces, and stops when cancelled", async () => {
  const { typer, seen } = setup();
  typer.end("また来たのか、人間。");
  await wait(20);
  assert.ok(seen.length > 3);
  assert.equal(seen.at(-1), "また来たのか、人間。");
  const other = setup();
  other.typer.write("ek do teen ");
  other.typer.cancel();
  other.typer.end("ek do teen");
  await wait(10);
  assert.deepEqual(other.seen, []);
});
