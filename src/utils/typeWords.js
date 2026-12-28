const WORD_MS = 60;
const CATCH_UP = 120; // letters waiting for each extra word shown at a time

// The next word with the space before it. Scripts without spaces go two letters at a time,
// and very long words in pieces.
const NEXT = /\s*(?:[\u3040-\u9fff\uac00-\ud7af]{1,2}|\S{1,20})\s*/y;

// Shows a reply word by word while it is still being written. Give `write` everything
// received so far and `end` the final text. `onShow` gets the text to show, and `onDone`
// is called once all of it is there.
export function typeWords({ onShow, onDone, wordMs = WORD_MS }) {
  let target = "";
  let at = 0;
  let ended = false;
  let timer = null;

  function step() {
    timer = null;
    const from = at;
    // Long answers arrive faster than one word at a time could show them.
    for (let words = Math.ceil((target.length - at) / CATCH_UP); words > 0 && at < target.length; words--) {
      NEXT.lastIndex = at;
      const next = NEXT.test(target) ? NEXT.lastIndex : target.length;
      if (next === target.length && !ended) break; // the last word may still be growing
      at = next;
    }
    if (at > from) onShow(target.slice(0, at).trimEnd());
    else if (!ended) return;
    if (at < target.length) timer = setTimeout(step, wordMs);
    else onDone?.();
  }

  function update(text) {
    // The final text can differ from the draft, so go back to where they still agree.
    let same = 0;
    while (same < at && text[same] === target[same]) same++;
    at = same;
    target = text;
    timer ??= setTimeout(step, 0);
  }

  return {
    write: update,
    end(text) {
      ended = true;
      update(text);
    },
    cancel() {
      clearTimeout(timer);
      timer = -1; // nothing starts again after this
    },
  };
}

export const wordDelay = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : WORD_MS);
