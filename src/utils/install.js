import { useSyncExternalStore } from "react";

// Chrome offers the install prompt once, often before React is ready, so this module
// catches it as soon as the page loads.
let prompt = null;
const listeners = new Set();
const setPrompt = (next) => {
  prompt = next;
  listeners.forEach((listener) => listener());
};

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  setPrompt(event);
});
window.addEventListener("appinstalled", () => setPrompt(null));

const isApp = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// iPads call themselves Macs, but Macs have no touch screen.
const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// How the app can be installed here: "prompt" (one tap), "manual" (iPhone, by hand), or null.
function currentWay() {
  if (isApp()) return null;
  if (prompt) return "prompt";
  return isApple() ? "manual" : null;
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useInstall = () => useSyncExternalStore(subscribe, currentWay);

export async function install() {
  const event = prompt;
  setPrompt(null); // the browser lets each prompt be used only once
  await event?.prompt();
}
