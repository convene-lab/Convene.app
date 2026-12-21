import { test } from "node:test";
import assert from "node:assert/strict";
import { processRecords } from "./wuwa";
import { appendPullsToBanner } from "./merge";
import type { ConveneRecord, Pull } from "./types";

function fullHistory(count: number): ConveneRecord[] {
  const base = Date.UTC(2026, 0, 1);
  const rows: ConveneRecord[] = [];
  for (let i = 0; i < count; i++) {
    const five = (i + 1) % 37 === 0;
    rows.push({
      cardPoolType: "1",
      resourceId: 2000 + i,
      qualityLevel: five ? 5 : 3,
      resourceType: "Resonator",
      name: five ? (i % 2 ? "Jinhsi" : "Verina") : "Filler",
      count: 1,
      time: new Date(base + i * 60_000).toISOString(),
      group: 1,
    });
  }
  return rows.reverse(); // newest first
}

const asRecords = (pulls: Pull[]): ConveneRecord[] =>
  pulls.map((p) => ({
    cardPoolType: "1",
    resourceId: p.resourceId,
    qualityLevel: p.qualityLevel,
    resourceType: p.resourceType,
    name: p.name,
    count: 1,
    time: p.time,
    group: p.group,
  }));

test("merging an older history with a later partial window keeps pity and numbering correct", () => {
  const all = fullHistory(300);
  const truth = processRecords(all, "featured_resonator");

  // older history we already had, and a later "live" window that overlaps it and
  // starts mid-pity (so processRecords alone would restart its pity count at 1)
  const oldStats = processRecords(all.slice(100), "featured_resonator");
  const newStats = processRecords(all.slice(0, 180), "featured_resonator");
  const merged = appendPullsToBanner(oldStats, newStats);

  assert.equal(merged.pulls.length, truth.pulls.length);
  assert.deepEqual(
    merged.pulls.map((p) => [p.pullNumber, p.pityNumber, p.wonFiftyFifty]),
    truth.pulls.map((p) => [p.pullNumber, p.pityNumber, p.wonFiftyFifty])
  );
  assert.equal(merged.currentPity, truth.currentPity);
  assert.equal(merged.isGuaranteed, truth.isGuaranteed);
  assert.equal(merged.fiveStarCount, truth.fiveStarCount);
});

test("existing pull ids survive a merge so later imports still dedupe", () => {
  const all = fullHistory(120);
  const oldStats = processRecords(all.slice(40), "featured_resonator");
  const newStats = processRecords(all.slice(0, 80), "featured_resonator");
  const merged = appendPullsToBanner(oldStats, newStats);
  const mergedIds = new Set(merged.pulls.map((p) => p.id));
  for (const p of oldStats.pulls) assert.ok(mergedIds.has(p.id));
  assert.equal(new Set(asRecords(merged.pulls).map((r) => r.time + r.resourceId)).size, merged.pulls.length);
});

test("merging the same data twice adds nothing", () => {
  const all = fullHistory(100);
  const stats = processRecords(all, "featured_resonator");
  const merged = appendPullsToBanner(stats, processRecords(all, "featured_resonator"));
  assert.equal(merged.pulls.length, stats.pulls.length);
});
