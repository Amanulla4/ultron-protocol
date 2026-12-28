import { it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "../src/utils/readFile.js";

const refused = (file, message) => assert.rejects(readFile(file), (err) => err.ready && message.test(err.message));

it("reads text files, also when the phone does not know their type", async () => {
  assert.deepEqual(await readFile(new File([" नोट्स \n"], "notes.txt", { type: "text/plain" })), { name: "notes.txt", text: "नोट्स" });
  assert.deepEqual(await readFile(new File(["a,b"], "marks.csv")), { name: "marks.csv", text: "a,b" });
});

it("explains why it refuses a file", async () => {
  await refused(new File([], "a.txt"), /khaali/);
  await refused(new File(["  "], "a.txt"), /khaali/);
  await refused(new File(["PK"], "a.docx"), /PDF bana lo/);
  await refused(new File(["a\0b"], "a.txt"), /padhne layak/);
  await refused(new File(["x".repeat(200_001)], "a.txt"), /lambi/);
  await refused(new File([new Uint8Array(3_000_001)], "a.pdf", { type: "application/pdf" }), /3 MB/);
});
