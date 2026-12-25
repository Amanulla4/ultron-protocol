const SITE = "ultron-protocol.vercel.app";
const SIZE = 1080;

const KINDS = {
  chat: { label: "ULTRON PROTOCOL", path: "/chat" },
  roast: { label: "ROASTED BY ULTRON", path: "/roast" },
  predict: { label: "ULTRON PREDICTS", path: "/predict" },
  origin: { label: "VILLAIN ORIGIN", path: "/origin" },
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

// Largest font size at which the whole text fits between the header and the footer.
function fitText(ctx, text, maxWidth, maxHeight) {
  for (let size = 46; ; size -= 2) {
    ctx.font = `500 ${size}px "JetBrains Mono", monospace`;
    const lines = wrap(ctx, text, maxWidth);
    const lineHeight = Math.round(size * 1.35);
    const maxLines = Math.floor(maxHeight / lineHeight);
    if (lines.length <= maxLines) return { lines, lineHeight };
    if (size <= 20) {
      const cut = lines.slice(0, maxLines);
      cut[maxLines - 1] = `${cut[maxLines - 1].slice(0, -1)}…`;
      return { lines: cut, lineHeight };
    }
  }
}

async function createCard(text, kind) {
  // Canvas does not wait for web fonts by itself. Falls back to monospace if they fail.
  await Promise.race([
    Promise.all(["500", "600"].map((w) => document.fonts.load(`${w} 40px "JetBrains Mono"`))).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const mid = SIZE / 2;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, SIZE, SIZE);

  const grad = ctx.createRadialGradient(mid, 190, 20, mid, 190, 260);
  grad.addColorStop(0, "rgba(6,182,212,0.55)");
  grad.addColorStop(1, "rgba(6,182,212,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SIZE, 480);

  ctx.strokeStyle = "#06b6d4";
  ctx.lineWidth = 3;
  ctx.strokeRect(40, 40, SIZE - 80, SIZE - 80);

  for (const [radius, color] of [[46, "#06b6d4"], [20, "#000000"]]) {
    ctx.beginPath();
    ctx.arc(mid, 190, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#a1a1aa";
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(KINDS[kind].label, mid, 300);

  const top = 350;
  const bottom = SIZE - 170;
  const { lines, lineHeight } = fitText(ctx, text.trim(), SIZE - 180, bottom - top);
  ctx.fillStyle = "#f4f4f5";
  ctx.textBaseline = "middle";
  const firstY = (top + bottom) / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((l, i) => ctx.fillText(l, mid, firstY + i * lineHeight));

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#a1a1aa";
  ctx.font = '500 26px "JetBrains Mono", monospace';
  ctx.fillText("talk to ultron yourself", mid, SIZE - 105);
  ctx.fillStyle = "#06b6d4";
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText(SITE, mid, SIZE - 68);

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

export async function downloadCard(text, kind) {
  saveFile(await createCard(text, kind));
}

// Opens the share sheet with the card where the browser supports it, otherwise copies
// the text and link. Resolves with "shared", "copied" or "cancelled".
export async function shareCard(text, kind) {
  const link = `https://${SITE}${KINDS[kind].path}`;
  const file = await createCard(text, kind);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: link });
      return "shared";
    } catch (err) {
      if (err.name === "AbortError") return "cancelled";
      // Any other failure falls through to copying.
    }
  }
  await navigator.clipboard.writeText(`"${text}"\n\n${link}`);
  return "copied";
}
