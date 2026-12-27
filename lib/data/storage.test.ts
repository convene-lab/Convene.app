import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  addAccount, emptyState, listAccounts, loadState, removeAccount,
  saveState, selectAccountFor, switchAccount,
} from "./storage";

const store = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

beforeEach(() => store.clear());

const save = (playerId: string) => saveState({ ...emptyState(), playerId });

test("existing data becomes the first account", () => {
  save("700000001");
  assert.deepEqual(listAccounts().map((a) => [a.id, a.playerId, a.active]), [["main", "700000001", true]]);
  assert.ok(store.has("wuwa_tracker_state"));
});

test("a new UID gets its own account and the first is untouched", () => {
  save("700000001");
  assert.equal(selectAccountFor("600000002"), true);
  assert.equal(loadState().playerId, null);
  save("600000002");
  assert.equal(selectAccountFor("700000001"), true);
  assert.equal(loadState().playerId, "700000001");
  assert.equal(listAccounts().length, 2);
});

test("same, unknown or first UID stays on the active account", () => {
  assert.equal(selectAccountFor("700000001"), false);
  save("700000001");
  assert.equal(selectAccountFor("700000001"), false);
  assert.equal(selectAccountFor(null), false);
  assert.equal(selectAccountFor("profile-1"), false);
  assert.equal(listAccounts().length, 1);
});

test("an empty account is reused", () => {
  save("700000001");
  const empty = addAccount();
  switchAccount("main");
  assert.equal(selectAccountFor("600000002"), true);
  assert.equal(listAccounts().find((a) => a.active)?.id, empty);
});

test("removing an account keeps the others, and the last one stays", () => {
  save("700000001");
  addAccount();
  save("600000002");
  removeAccount("main");
  assert.equal(loadState().playerId, "600000002");
  removeAccount(listAccounts()[0].id);
  assert.equal(listAccounts().length, 1);
});
