// Same limits as api/_lib/validate.js
const MAX_PDF_BYTES = 3_000_000;
const MAX_TEXT = 200_000;
const NAME_CHARS = 120;

const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|html?|xml|ya?ml|srt|log|ini|js|jsx|ts|tsx|py|java|c|cpp|h|cs|go|rb|php|css|sql|sh|kt|swift|dart|rs)$/i;

// What the file picker offers. Phones know files by type, computers by their ending.
export const FILE_TYPES = ".pdf,application/pdf,text/*,application/json,.txt,.md,.csv,.tsv,.json,.srt,.log,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.sql,.yaml,.yml";

const fail = (message) => Object.assign(new Error(message), { ready: true });

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Reads a chosen file into { name, pdf } or { name, text }, as the chat API takes it.
// Rejects with an Error whose message is ready to show the user.
export async function readFile(file) {
  const name = file.name.slice(-NAME_CHARS).trim() || "file";
  try {
    if (!file.size) throw fail("Ye file khaali hai.");
    if (file.type === "application/pdf" || /\.pdf$/i.test(name)) {
      if (file.size > MAX_PDF_BYTES) throw fail("PDF 3 MB se badi hai. Use chhota karo ya sirf zaroori pages bhejo.");
      return { name, pdf: `data:application/pdf;base64,${await toBase64(file)}` };
    }
    if (!file.type.startsWith("text/") && file.type !== "application/json" && !TEXT_FILE.test(name)) {
      throw fail("Main PDF aur text files (txt, md, csv) padhta hoon. Word file ko pehle PDF bana lo.");
    }
    // One letter takes at most 4 bytes, so a bigger file need not even be opened.
    const text = file.size > MAX_TEXT * 4 ? null : (await file.text()).trim();
    if (text === null || text.length > MAX_TEXT) throw fail("Ye file bahut lambi hai. 2 lakh akshar tak ki file bhejo.");
    if (!text) throw fail("Ye file khaali hai.");
    if (text.includes("\0")) throw fail("Is file mein padhne layak text nahi mila.");
    return { name, text };
  } catch (err) {
    throw err.ready ? err : fail("Ye file khul nahi rahi. Koi doosri try karo.");
  }
}
