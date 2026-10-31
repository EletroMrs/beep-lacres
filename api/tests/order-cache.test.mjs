import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  clearOrderCache,
  loadOrder,
  publishOrder,
  invalidateOrder,
  ORDER_UPDATED,
} from "../../src/services/orderCache.ts";
const storage = new Map();
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const order = (status) => ({ id: "order-1", status });
beforeEach(() => {
  globalThis.window = new EventTarget();
  globalThis.sessionStorage = { getItem: (key) => storage.get(key) || null };
  storage.set("lacres.session", "session-a");
  clearOrderCache();
});
afterEach(() => {
  clearOrderCache();
  delete globalThis.window;
  delete globalThis.sessionStorage;
  storage.clear();
});
test("coalesces simultaneous screen and progress requests", async () => {
  let calls = 0;
  const response = deferred();
  const loader = () => {
    calls++;
    return response.promise;
  };
  const first = loadOrder("order-1", loader),
    second = loadOrder("order-1", loader);
  assert.equal(calls, 1);
  response.resolve(order("draft"));
  assert.equal(await first, await second);
});
test("a delayed GET cannot overwrite a confirmed mutation", async () => {
  const response = deferred();
  const reading = loadOrder("order-1", () => response.promise);
  const saved = order("awaiting-checklist");
  publishOrder(saved);
  response.resolve(order("draft"));
  assert.equal(await reading, saved);
  assert.equal(
    await loadOrder("order-1", () => {
      throw Error("Unnecessary read");
    }),
    saved,
  );
});
test("failed detail fallback invalidates stale and pending reads", async () => {
  const old = deferred(),
    fresh = deferred();
  const loaderCalls = [];
  const loader = () => {
    loaderCalls.push(1);
    return loaderCalls.length === 1 ? old.promise : fresh.promise;
  };
  const before = loadOrder("order-1", loader);
  invalidateOrder("order-1");
  const after = loadOrder("order-1", loader);
  old.resolve(order("draft"));
  fresh.resolve(order("saved"));
  assert.equal((await before).status, "saved");
  assert.equal((await after).status, "saved");
  assert.equal(loaderCalls.length, 2);
});
test("never reuses private order data after account switching", async () => {
  const old = deferred();
  const before = loadOrder("order-1", () => old.promise);
  storage.set("lacres.session", "session-b");
  clearOrderCache();
  const current = order("redacted-for-operator");
  await loadOrder("order-1", async () => current);
  old.resolve(order("private-admin-detail"));
  await before;
  assert.equal(
    await loadOrder("order-1", () => {
      throw Error("Unexpected read");
    }),
    current,
  );
});
test("ignores mutation events from a previous session", async () => {
  let events = 0;
  window.addEventListener(ORDER_UPDATED, () => events++);
  publishOrder(order("private"), "previous-session");
  assert.equal(events, 0);
  assert.equal((await loadOrder("order-1", async () => order("current"))).status, "current");
});
test("expires the short shared read window", async (t) => {
  let now = 1000,
    calls = 0;
  t.mock.method(Date, "now", () => now);
  const loader = async () => {
    calls++;
    return order("read-" + calls);
  };
  await loadOrder("order-1", loader);
  now += 1000;
  await loadOrder("order-1", loader);
  assert.equal(calls, 1);
  now += 3001;
  await loadOrder("order-1", loader);
  assert.equal(calls, 2);
});
