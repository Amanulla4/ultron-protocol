import { useSyncExternalStore } from "react";
import { LANGUAGES } from "./languages.js";

const KEY = "ultron-settings-v1";

// The first choice of each is the default. "auto" answers in the language of the message.
const CHOICES = {
  language: ["auto", ...Object.keys(LANGUAGES)],
  nudge: [true, false], // whether Ultron speaks first after a silence
};

// Storage can be blocked or hand-edited, so anything unknown becomes the default.
export function cleanSettings(saved) {
  return Object.fromEntries(
    Object.entries(CHOICES).map(([key, allowed]) => [key, allowed.includes(saved?.[key]) ? saved[key] : allowed[0]])
  );
}

function load() {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return cleanSettings();
  }
}

let settings = load();
const listeners = new Set();

export const getSettings = () => settings;

export function changeSettings(fields) {
  settings = cleanSettings({ ...settings, ...fields });
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // It still holds until the page closes.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useSettings = () => useSyncExternalStore(subscribe, getSettings);
