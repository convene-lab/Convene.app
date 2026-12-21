import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveGroups, processRecords } from "./wuwa";
import type { ConveneRecord } from "./types";

// Builds a chronological history, then returns it newest-first like the importers do.
function history(qualities: number[], names: Record<number, string> = {}): ConveneRecord[] {
  const base = Date.UTC(2026, 0, 1);
  const rows = qualities.map((q, i) => ({
    cardPoolType: "1",
    resourceId: 1000 + i,
    qualityLevel: q,
    resourceType: "Resonator",
    name: names[i] ?? (q === 5 ? "Jinhsi" : "Filler"),
    count: 1,
    time: new Date(base + i * 60_000).toISOString(),
    group: 1,
  }));
  return rows.reverse();
}

test("pity counts up and resets on each 5★", () => {
  const q = Array(10).fill(3);
  q[4] = 5; // pull 5
  const stats = processRecords(history(q), "featured_resonator");
  const asc = [...stats.pulls].reverse();
  assert.equal(asc[4].pityNumber, 5);
  assert.equal(asc[5].pityNumber, 1);
  assert.equal(stats.currentPity, 5);
  assert.equal(stats.fiveStarCount, 1);
});

test("losing the 50/50 to a standard 5★ makes the next 5★ guaranteed", () => {
  const q = [5, 3, 5, 3, 5];
  const stats = processRecords(history(q, { 0: "Jinhsi", 2: "Verina", 4: "Jinhsi" }), "featured_resonator");
  const asc = [...stats.pulls].reverse();
  assert.equal(asc[0].wonFiftyFifty, true);
  assert.equal(asc[2].wonFiftyFifty, false);
  assert.equal(asc[4].wonFiftyFifty, undefined); // guaranteed, not a 50/50
});

test("a record with an unparseable time is skipped instead of failing the import", () => {
  const records = history([3, 3, 5]);
  records[1].time = "not a date";
  const stats = processRecords(records, "featured_resonator");
  assert.equal(stats.totalPulls, 2);
});

test("deriveGroups numbers a newest-first batch so the first pull gets group 1", () => {
  const time = "2026-01-01T00:00:00.000Z";
  const rec = (name: string): ConveneRecord => ({
    cardPoolType: "1", resourceId: 1, qualityLevel: 3, resourceType: "Resonator", name, count: 1, time,
  });
  // Kuro lists the last pull of a batch first.
  const out = deriveGroups([rec("tenth"), rec("ninth"), rec("first")]);
  assert.deepEqual(out.map((r) => r.group), [3, 2, 1]);
});
