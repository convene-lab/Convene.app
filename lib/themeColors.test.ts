import { test } from "node:test";
import assert from "node:assert/strict";
import { themeVars, toHsl } from "./themeColors";

test("converts hex to hsl", () => {
  assert.deepEqual(toHsl("#ff0000"), { h: 0, s: 100, l: 50 });
  assert.deepEqual(toHsl("#808080"), { h: 0, s: 0, l: 50 });
});

test("takes hue from the wallpaper but keeps dark surfaces", () => {
  const vars = themeVars({ supported: true, accent200: "#a8c8ff", accent300: "#8aacea", accent800: "#0a305f", neutral: "#72777f" });
  assert.equal(vars["--bg"], "217 5% 5%");
  assert.equal(vars["--accent-solid"], "218 100% 83%");
});
