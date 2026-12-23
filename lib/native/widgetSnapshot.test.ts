import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../data/storage";
import { processRecords } from "../domain/wuwa";
import { widgetSnapshot } from "./widgetSnapshot";

const record = (name: string, qualityLevel: number, minute: number) => ({
  cardPoolType: "featured_resonator", resourceId: 1000 + minute, qualityLevel, resourceType: "Resonator",
  name, count: 1, time: `2026-01-01T00:0${minute}:00Z`,
});

test("an empty history has no latest pull", () => {
  const snap = widgetSnapshot(emptyState());
  assert.equal(snap.resonator.latest, null);
  assert.equal(snap.weapon.pity, 0);
  assert.equal(snap.updatedAt, null);
});

test("latest 5★, its pity and icon come from the featured banner", () => {
  const state = emptyState();
  state.banners.featured_resonator = processRecords(
    [record("Filler", 3, 2), record("Xiangli Yao", 5, 1), record("Filler", 3, 0)], "featured_resonator");
  const snap = widgetSnapshot(state);
  assert.equal(snap.resonator.pity, 1);
  assert.deepEqual(snap.resonator.latest, { name: "Xiangli Yao", pity: 2, icon: "IconRoleHead256/head_Xiangli_Yao.webp" });
});
