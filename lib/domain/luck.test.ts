import { test } from "node:test";
import assert from "node:assert/strict";
import { avgPityTone, luckVerdict, rateTone, winRateTone } from "./luck";

test("low avg pity alone is lucky, a lost 50/50 streak drags it to average", () => {
  assert.equal(luckVerdict([avgPityTone(49, 80)]), "good");
  assert.equal(luckVerdict([avgPityTone(49, 80), rateTone(1.98, 500, 80), winRateTone(38, 8)]), "mid");
});

test("all signals agree", () => {
  assert.equal(luckVerdict([avgPityTone(45, 80), rateTone(2.1, 300, 80), winRateTone(70, 6)]), "good");
  assert.equal(luckVerdict([avgPityTone(74, 80), rateTone(1.1, 300, 80), winRateTone(25, 8)]), "bad");
});

test("tiny samples are ignored", () => {
  assert.equal(rateTone(5, 10, 80), "none");
  assert.equal(winRateTone(0, 2), "none");
  assert.equal(luckVerdict([]), "none");
});

test("rateTone is centered on the game's 1.8% average for an 80-pity banner", () => {
  assert.equal(rateTone(2.1, 100, 80), "good");
  assert.equal(rateTone(1.8, 100, 80), "mid");
  assert.equal(rateTone(1.5, 100, 80), "bad");
});
