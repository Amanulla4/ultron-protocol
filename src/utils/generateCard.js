export function downloadCard(quoteText) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const W = 1080, H = 1080;
  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(W / 2, 230, 20, W / 2, 230, 260);
  grad.addColorStop(0, "rgba(6,182,212,0.55)");
  grad.addColorStop(1, "rgba(6,182,212,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 520);

  ctx.strokeStyle = "#06b6d4";
  ctx.lineWidth = 3;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  ctx.beginPath();
  ctx.arc(W / 2, 230, 46, 0, Math.PI * 2);
  ctx.fillStyle = "#06b6d4";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W / 2, 230, 20, 0, Math.PI * 2);
  ctx.fillStyle = "#000000";
  ctx.fill();

  ctx.fillStyle = "#71717a";
  ctx.font = "600 28px monospace";
  ctx.textAlign = "center";
  ctx.fillText("ULTRON PROTOCOL", W / 2, 330);

  ctx.fillStyle = "#f4f4f5";
  ctx.font = "500 42px monospace";
  const words = quoteText.split(" ");
  let line = "";
  let lines = [];
  const maxWidth = W - 180;
  words.forEach((w) => {
    const test = line + w + " ";
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line.trim());
      line = w + " ";
    } else {
      line = test;
    }
  });
  if (line) lines.push(line.trim());
  const startY = H / 2 - ((lines.length - 1) * 54) / 2;
  lines.forEach((l, idx) => {
    ctx.fillText(l, W / 2, startY + idx * 54);
  });

  ctx.fillStyle = "#a1a1aa";
  ctx.font = "400 26px monospace";
  ctx.fillText("talk to ultron yourself", W / 2, H - 90);
  ctx.fillStyle = "#06b6d4";
  ctx.font = "600 26px monospace";
  ctx.fillText("ultron-protocol.app", W / 2, H - 55);

  const link = document.createElement("a");
  link.download = "ultron-roast.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}