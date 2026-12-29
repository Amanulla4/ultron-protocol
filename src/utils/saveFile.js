export function saveFile(file) {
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
