import { test } from "node:test";
import assert from "node:assert/strict";
import { updateKind } from "./updateKind";

const release = { build: 12, native: "abc", url: "https://example.com/web.zip", checksum: "00" };

test("only a newer build counts", () => {
  assert.equal(updateKind(release, 12, "abc"), "none");
  assert.equal(updateKind(release, 13, "abc"), "none");
});

test("same native code updates in place, different native code needs the APK", () => {
  assert.equal(updateKind(release, 11, "abc"), "web");
  assert.equal(updateKind(release, 11, "def"), "apk");
});
