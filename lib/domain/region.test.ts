import { test } from "node:test";
import assert from "node:assert/strict";
import { getNextReset } from "./region";

// Sunday 2026-12-13 06:44 UTC (14:44 in Asia).
const now = new Date("2026-12-13T06:44:00Z");

test("daily reset is 4:00 server time in each region", () => {
  assert.equal(getNextReset("asia", false, now).toISOString(), "2026-12-13T20:00:00.000Z");
  assert.equal(getNextReset("europe", false, now).toISOString(), "2026-12-14T03:00:00.000Z");
  assert.equal(getNextReset("america", false, now).toISOString(), "2026-12-13T09:00:00.000Z");
});

test("weekly reset is Monday 4:00 server time, including when it is the very next reset", () => {
  assert.equal(getNextReset("asia", true, now).toISOString(), "2026-12-13T20:00:00.000Z");
  assert.equal(getNextReset("europe", true, now).toISOString(), "2026-12-14T03:00:00.000Z");
  assert.equal(getNextReset("america", true, now).toISOString(), "2026-12-14T09:00:00.000Z");
});

test("weekly reset rolls to the following Monday once it has passed", () => {
  const afterAsia = new Date("2026-12-13T21:00:00Z");
  assert.equal(getNextReset("asia", true, afterAsia).toISOString(), "2026-12-20T20:00:00.000Z");
});
