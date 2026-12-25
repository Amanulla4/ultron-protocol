import { it } from "node:test";
import assert from "node:assert/strict";
import { languageOf, pickVoice, splitForSpeech } from "../src/utils/speak.js";

const v = (name, lang) => ({ name, lang });
const uk = v("Google UK English Male", "en-GB");

it("prefers a Hindi male voice, then any Hindi voice, then Indian English", () => {
  const google = v("Google हिन्दी", "hi-IN");
  const hemant = v("Microsoft Hemant - Hindi (India)", "hi-IN");
  const ravi = v("Microsoft Ravi - English (India)", "en-IN");
  assert.equal(pickVoice([uk, google, ravi, hemant]), hemant);
  assert.equal(pickVoice([uk, ravi, google]), google);
  assert.equal(pickVoice([uk, v("Heera", "en_IN"), ravi]), ravi);
  assert.equal(pickVoice([uk]), null);
});

it("does not mistake a female voice for a male one", () => {
  const female = v("Hindi Female", "hi-IN");
  const male = v("Hindi Male", "hi-IN");
  assert.equal(pickVoice([female, male]), male);
});

it("splits long text without losing words", () => {
  const text = "अरे, क्या हुआ? " + "बहुत लंबी बात ".repeat(30) + "। ठीक है।";
  const parts = splitForSpeech(text);
  assert.ok(parts.every((p) => p.length <= 160));
  assert.equal(parts.join(" ").replace(/\s+/g, ""), text.replace(/\s+/g, ""));
  assert.deepEqual(splitForSpeech(""), []);
});

it("recognises text in other scripts", () => {
  assert.equal(languageOf("வணக்கம், என்ன வேண்டும்?"), "ta");
  assert.equal(languageOf("また来たのか"), "ja");
  assert.equal(languageOf("Haan bolo"), null);
  assert.equal(languageOf("हाँ बोलो"), null);
});
