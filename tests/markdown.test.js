import { it } from "node:test";
import assert from "node:assert/strict";
import { parseBlocks, parseInline, splitDetail, withoutMarks } from "../src/utils/markdown.js";

it("splits the spoken opening from the written part", () => {
  assert.deepEqual(splitDetail("Dekho.\n\n1. Ek"), { talk: "Dekho.\n\n", detail: "1. Ek" });
  for (const text of ["Bas 2 - 3 din. 5. nahi.", "Pehla.\n\nDoosra.", "Saal\n2026. Bas."]) {
    assert.equal(splitDetail(text).detail, "", text);
  }
});

it("reads every kind of block", () => {
  const blocks = parseBlocks(
    "### Plan\nPehli line\ndoosri\n\n1. Ek\n   - andar\n\n2. Do\n\n| A | B |\n|---|:-:|\n| 1 | 2 |\n\n---\n> kaha\n```py\nif x:\n    y\n```\nEnd"
  );
  assert.deepEqual(blocks, [
    { type: "heading", level: 3, text: "Plan" },
    { type: "paragraph", text: "Pehli line\ndoosri" },
    {
      type: "list",
      items: [
        { number: 1, nested: false, text: "Ek" },
        { number: undefined, nested: true, text: "andar" },
        { number: 2, nested: false, text: "Do" },
      ],
    },
    { type: "table", head: ["A", "B"], rows: [["1", "2"]] },
    { type: "rule" },
    { type: "quote", text: "kaha" },
    { type: "code", language: "py", text: "if x:\n    y" },
    { type: "paragraph", text: "End" },
  ]);
});

it("reads a table without outer bars", () => {
  assert.deepEqual(parseBlocks("Dekho:\n**A** | B\n--- | ---\n1 | 2\n\nEk | do"), [
    { type: "paragraph", text: "Dekho:" },
    { type: "table", head: ["**A**", "B"], rows: [["1", "2"]] },
    { type: "paragraph", text: "Ek | do" },
  ]);
});

it("copes with any half-written answer", () => {
  const text = "Dekho.\n\n### Plan\n1. **Ek** `a`\n```js\nlet a;\n```\n| a | b |\n|---|---|\n> x\n* y\n#";
  for (let i = 0; i <= text.length; i++) parseBlocks(text.slice(0, i)).forEach((b) => b.text && parseInline(b.text));
  assert.deepEqual(parseBlocks("```js\nlet a"), [{ type: "code", language: "js", text: "let a" }]);
});

it("reads inline marks, and only http links", () => {
  assert.deepEqual(parseInline("a **b** `c*` *d* 2 * 3 * 4 [e](https://x.com) [f](javascript:1)"), [
    { type: "text", text: "a " },
    { type: "bold", text: "b" },
    { type: "text", text: " " },
    { type: "code", text: "c*" },
    { type: "text", text: " " },
    { type: "italic", text: "d" },
    { type: "text", text: " 2 * 3 * 4 " },
    { type: "link", text: "e", href: "https://x.com" },
    { type: "text", text: " [f](javascript:1)" },
  ]);
  assert.equal(withoutMarks("**Haan** *ji* `x` 2 * 3 [yahan](https://x.com)."), "Haan ji x 2 * 3 yahan.");
});
