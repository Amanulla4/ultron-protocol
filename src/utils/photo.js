function drawAsJpeg(bitmap, longestSide, quality) {
  const scale = Math.min(1, longestSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

// Shrinks a chosen photo: `image` is for the AI and `thumb` is small enough to keep in the
// saved chat. Drawing it again also drops hidden data such as the location.
export async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file);
  try {
    return { image: drawAsJpeg(bitmap, 1024, 0.8), thumb: drawAsJpeg(bitmap, 320, 0.7) };
  } finally {
    bitmap.close();
  }
}
