// A small Markdown reader for Ultron's answers: only what the prompt asks the model to use.
// Also used by api/_lib, so nothing here may touch the browser.

const DETAIL_START = /^[ \t]*(?:#{1,6} |[-*+•] |\d{1,2}[.)] |```|\||-{3,}[ \t]*$)/m;

// An answer opens with a few spoken words. The written part, if any, begins at the first
// heading, list, table, code block or line, and is shown but never spoken.
export function splitDetail(text) {
  const at = text.search(DETAIL_START);
  return at < 0 ? { talk: text, detail: "" } : { talk: text.slice(0, at), detail: text.slice(at) };
}

// Without the signs a voice would stumble over.
export const withoutMarks = (text) =>
  text
    .replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1")
    .replace(/\*{2,}|(?<![\d\s])\*|\*(?![\d\s])|`+/g, "") // but not in 2 * 3
    .trim();

const FENCE = /^\s*```\s*([^\s`]*)/;
const HEADING = /^\s*(#{1,6})\s+(.+?)\s*#*$/;
const RULE = /^\s*-{3,}\s*$/;
const ITEM = /^(\s*)(?:[-*+•]|(\d{1,3})[.)])\s+(.*)$/;
const TABLE_LINE = /^\s*\|/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const QUOTE = /^\s*>\s?/;

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

const startsBlock = (line) => [FENCE, HEADING, RULE, ITEM, TABLE_LINE, QUOTE].some((sign) => sign.test(line));

// Turns text into a list of blocks. Text that is still being written works too: an open code
// block simply runs to the end.
export function parseBlocks(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks = [];
  // The model sometimes leaves out the outer bars, so the line of dashes gives a table away.
  const startsTable = (n) =>
    TABLE_LINE.test(lines[n]) || (lines[n].includes("|") && lines[n + 1]?.includes("|") && TABLE_RULE.test(lines[n + 1]));
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let match;
    if (!line.trim()) {
      i++;
    } else if ((match = line.match(FENCE))) {
      const code = [];
      const indent = line.match(/^\s*/)[0].length;
      for (i++; i < lines.length && !/^\s*```\s*$/.test(lines[i]); i++) {
        code.push(lines[i].slice(0, indent).trim() ? lines[i] : lines[i].slice(indent));
      }
      i++;
      blocks.push({ type: "code", language: match[1], text: code.join("\n") });
    } else if ((match = line.match(HEADING))) {
      blocks.push({ type: "heading", level: match[1].length, text: match[2] });
      i++;
    } else if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      i++;
    } else if (startsTable(i)) {
      const rows = [];
      for (; i < lines.length && lines[i].includes("|"); i++) if (!TABLE_RULE.test(lines[i])) rows.push(cells(lines[i]));
      if (rows.length) blocks.push({ type: "table", head: rows[0], rows: rows.slice(1) });
    } else if (ITEM.test(line)) {
      const list = { type: "list", items: [] };
      const base = line.match(ITEM)[1].length;
      while (i < lines.length) {
        const item = lines[i].match(ITEM);
        if (item) {
          // Bullets under a numbered step are its details, even when the model forgot to indent.
          const number = item[2] ? Number(item[2]) : undefined;
          const nested = item[1].length > base || (list.items[0]?.number !== undefined && number === undefined);
          list.items.push({ number, nested, text: item[3] });
          i++;
        } else if (!lines[i].trim() && ITEM.test(lines[i + 1] || "")) {
          i++; // an empty line between items
        } else if (/^\s+\S/.test(lines[i]) && !startsBlock(lines[i])) {
          list.items.at(-1).text += `\n${lines[i].trim()}`;
          i++;
        } else {
          break;
        }
      }
      blocks.push(list);
    } else if (QUOTE.test(line)) {
      const quote = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) quote.push(lines[i].replace(QUOTE, ""));
      blocks.push({ type: "quote", text: quote.join("\n") });
    } else {
      const paragraph = [];
      do paragraph.push(lines[i++].trim());
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i]) && !startsTable(i));
      blocks.push({ type: "paragraph", text: paragraph.join("\n") });
    }
  }
  return blocks;
}

const INLINE = /`([^`\n]+)`|\*\*([^\n]+?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

// Splits a line into { type, text, href } pieces. Only http links become links.
export function parseInline(text) {
  const pieces = [];
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, code, bold, italic, label, href] = match;
    if (match.index > at) pieces.push({ type: "text", text: text.slice(at, match.index) });
    if (code) pieces.push({ type: "code", text: code });
    else if (bold) pieces.push({ type: "bold", text: bold });
    else if (italic) pieces.push({ type: "italic", text: italic });
    else pieces.push({ type: "link", text: label, href });
    at = match.index + whole.length;
  }
  if (at < text.length) pieces.push({ type: "text", text: text.slice(at) });
  return pieces;
}
