import { it } from "node:test";
import assert from "node:assert/strict";
import { cleanSettings } from "../src/utils/settings.js";

it("keeps known settings and replaces anything else with the default", () => {
  assert.equal(cleanSettings().language, "auto");
  assert.equal(cleanSettings({ language: "ta" }).language, "ta");
  assert.equal(cleanSettings({ language: "xx" }).language, "auto");
  assert.equal(cleanSettings({ nudge: false }).nudge, false);
  assert.equal(cleanSettings({ nudge: "no" }).nudge, true);
  assert.equal(cleanSettings({ theme: "light" }).theme, "light");
  assert.equal(cleanSettings({ theme: "pink", size: 9 }).theme, "dark");
  assert.equal(cleanSettings("broken").language, "auto");
});
