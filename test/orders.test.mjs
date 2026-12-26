import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { intercept } from "./mock.mjs";
import { plan, execute, cancelOwned } from "../dist/orders.js";
import { score } from "../dist/index.js";

const home = process.env.HOME;
const order = {
  venue: "Binance",
  pair: "BTC/USDT",
  side: "buy",
  price: "90000",
  size: "0.001",
};
const journal = () => join(process.env.HOME, ".liquidity-score/orders.json");
let calls;
beforeEach((t) => {
  process.env.HOME = mkdtempSync(join(tmpdir(), "owned-"));
  process.env.BINANCE_API_KEY = randomBytes(16).toString("hex");
  process.env.BINANCE_API_SECRET = randomBytes(32).toString("hex");
  calls = intercept(t, ({ method, url }) =>
    method === "DELETE"
      ? { orderId: Number(url.searchParams.get("orderId")), status: "CANCELED" }
      : { orderId: calls.length },
  );
});
afterEach(() => {
  rmSync(process.env.HOME, { recursive: true });
  process.env.HOME = home;
});
test("top venue template, no side effects without live and credentials", async () => {
  const snapshot = await score({ fixture: true });
  const limit = plan(snapshot);
  assert.equal(limit.venue, snapshot.rows[0].venue);
  assert.equal(limit.price, String(snapshot.rows[0].bid));
  assert.equal((await execute(limit)).dryRun, true);
  delete process.env.BINANCE_API_SECRET;
  await assert.rejects(execute(order, true), /Missing/);
  assert.equal(calls.length, 0);
  assert.ok(!existsSync(journal()));
});
test("exact per-order cap and invalid decimals", async () => {
  for (const size of ["1.000000000001", "1e-1", "NaN", "0", "-1", " 1"]) {
    await assert.rejects(execute({ ...order, price: "100", size }, true));
  }
  assert.equal(calls.length, 0);
  await execute({ ...order, price: "100", size: "1" }, true);
});
test("only journaled IDs with same credential identity can be cancelled", async () => {
  const { ref } = await execute(order, true);
  const file = readFileSync(journal(), "utf8");
  for (const key of [
    process.env.BINANCE_API_KEY,
    process.env.BINANCE_API_SECRET,
  ])
    assert.ok(!file.includes(key));
  await assert.rejects(cancelOwned("1", true), /No owned/);
  assert.equal((await cancelOwned(ref, false)).dryRun, true);
  const key = process.env.BINANCE_API_KEY;
  process.env.BINANCE_API_KEY = randomBytes(16).toString("hex");
  await assert.rejects(cancelOwned(ref, true), /identity/);
  process.env.BINANCE_API_KEY = key;
  assert.equal(calls.length, 1);
  await cancelOwned(ref, true);
  assert.equal(calls[1].method, "DELETE");
  await assert.rejects(cancelOwned(ref, true), /No owned/);
});
test("session includes cancelled orders", async () => {
  const first = await execute(order, true);
  await cancelOwned(first.ref, true);
  await execute(order, true);
  await assert.rejects(execute(order, true), /session cap/);
});
test("open cap survives ambiguous submission and concurrent lock", async (t) => {
  const small = { ...order, price: "10000" };
  const first = execute(small, true);
  await assert.rejects(execute(small, true), /EEXIST/);
  await first;
  await execute(small, true);
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("timeout");
  });
  await assert.rejects(execute(small, true), /uncertain/);
  await assert.rejects(execute(small, true), /Open order cap/);
});
test("a low sell limit cannot bypass order or session caps", async () => {
  const snapshot = await score({ fixture: true });
  assert.throws(() => plan(snapshot, "sell", "1", "1"), /exceeds/);
  const sell = plan(snapshot, "sell", "1", "0.001");
  await execute(sell, true);
  await execute(sell, true);
  await assert.rejects(execute(sell, true), /session cap/);
});
test("unconfirmed cancellation retains the open-order slot", async (t) => {
  const small = { ...order, price: "10000" };
  const { ref } = await execute(small, true);
  await execute(small, true);
  await execute(small, true);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ orderId: 1, status: "PENDING_CANCEL" }),
  );
  await assert.rejects(cancelOwned(ref, true), /unconfirmed/);
  await assert.rejects(execute(small, true), /Open order cap/);
});
