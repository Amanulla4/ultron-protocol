const SITE = "ultron-protocol.vercel.app";
const SIZE = 1080;
const EDGE = 90;
const DISPLAY = '"Bodoni Moda", Georgia, serif';
const SANS = '"Hanken Grotesk", sans-serif';

const WAVE = [10, 24, 14, 40, 56, 30, 64, 36, 50, 20, 32, 12];

const KINDS = {
  chat: { label: "Ultron ne kaha", path: "/chat" },
  roast: { label: "Ultron ka roast", path: "/roast" },
  battle: { label: "Ultron ki roast battle", path: "/battle" },
  predict: { label: "Ultron ki bhavishyavaani", path: "/predict" },
  origin: { label: "Mera villain origin", path: "/origin" },
};

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  for (let word of text.split(/\s+/)) {
    // Break a single word that is wider than the card, such as a long link.
    while (ctx.measureText(word).width > maxWidth) {
      if (line) lines.push(line);
      line = "";
      let end = word.length - 1;
      while (end > 1 && ctx.measureText(word.slice(0, end)).width > maxWidth) end--;
      lines.push(word.slice(0, end));
      word = word.slice(end);
    }
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Largest font size at which the whole text fits between the header and the footer. An empty
// line separates paragraphs.
function fitText(ctx, text, maxWidth, maxHeight) {
  for (let size = 60; ; size -= 2) {
    ctx.font = `500 ${size}px ${DISPLAY}`;
    const lines = text.split(/\n\s*/).flatMap((part, i) => [...(i ? [""] : []), ...wrap(ctx, part, maxWidth)]);
    const lineHeight = Math.round(size * 1.35);
    const maxLines = Math.floor(maxHeight / lineHeight);
    if (lines.length <= maxLines) return { lines, lineHeight };
    if (size <= 24) {
      const cut = lines.slice(0, maxLines);
      cut[maxLines - 1] = `${cut[maxLines - 1].slice(0, -1)}…`;
      return { lines: cut, lineHeight };
    }
  }
}

const loadFont = (family) =>
  document.fonts.load(family.startsWith("italic") ? family.replace("italic", "italic 500 40px") : `500 40px ${family}`);

async function createCard(text, kind, title) {
  // Canvas does not wait for web fonts by itself. Falls back to system fonts if they fail.
  await Promise.race([
    Promise.all([DISPLAY, `italic ${DISPLAY}`, SANS].map(loadFont)).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#15171a";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const lamp = ctx.createRadialGradient(SIZE * 0.8, 0, 0, SIZE * 0.8, 0, 640);
  lamp.addColorStop(0, "#3a4046");
  lamp.addColorStop(1, "rgba(58,64,70,0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.fillStyle = "#e25a64";
  ctx.font = `italic 500 42px ${DISPLAY}`;
  ctx.fillText(KINDS[kind].label, EDGE, 140);
  WAVE.forEach((height, i) => ctx.fillRect(SIZE - EDGE - (WAVE.length - i) * 14 + 7, 126 - height / 2, 7, height));

  if (title) {
    ctx.fillStyle = "#f1f2f3";
    let size = 64;
    do ctx.font = `500 ${size}px ${DISPLAY}`;
    while (ctx.measureText(title).width > SIZE - EDGE * 2 && (size -= 2) > 24);
    ctx.fillText(title, EDGE, 240, SIZE - EDGE * 2);
  }

  const top = title ? 290 : 220;
  const bottom = SIZE - 200;
  const { lines, lineHeight } = fitText(ctx, text.trim(), SIZE - EDGE * 2, bottom - top);
  ctx.fillStyle = "#f1f2f3";
  ctx.textBaseline = "middle";
  const firstY = (top + bottom) / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((l, i) => ctx.fillText(l, EDGE, firstY + i * lineHeight));

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#343940";
  ctx.fillRect(EDGE, SIZE - 150, SIZE - EDGE * 2, 2);
  ctx.font = `500 28px ${SANS}`;
  ctx.fillStyle = "#9aa1a8";
  ctx.fillText("Tum bhi baat karo", EDGE, SIZE - 92);
  ctx.fillStyle = "#f1f2f3";
  ctx.textAlign = "right";
  ctx.fillText(SITE, SIZE - EDGE, SIZE - 92);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("card could not be created");
  return new File([blob], `ultron-${kind}.png`, { type: "image/png" });
}

function saveFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.download = file.name;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari still reads the URL shortly after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadCard(text, kind, title) {
  saveFile(await createCard(text, kind, title));
}

// Opens the share sheet with the card where the browser supports it, otherwise copies
// the text and link. Resolves with "shared", "copied" or "cancelled".
export async function shareCard(text, kind, title) {
  const link = `https://${SITE}${KINDS[kind].path}`;
  const file = await createCard(text, kind, title);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: link });
      return "shared";
    } catch (err) {
      if (err.name === "AbortError") return "cancelled";
      // Any other failure falls through to copying.
    }
  }
  await navigator.clipboard.writeText(`${title ? `${title}\n\n` : ""}"${text}"\n\n${link}`);
  return "copied";
}
