import test from "node:test";
import assert from "node:assert/strict";
import { score } from "../dist/index.js";
import { intercept, info } from "./mock.mjs";
test("all ten SDKs parse public L2 wire formats without authentication", async (t) => {
  const book = { bids: [["99", "2"]], asks: [["101", "1"]] };
  const calls = intercept(t, ({ url, body }) => {
    const host = url.hostname;
    if (host.includes("hyperliquid")) {
      const { type, coin } = JSON.parse(body);
      if (type !== "l2Book") return info(type);
      assert.equal(coin, "@3");
      return { levels: [[{ px: "99", sz: "2" }], [{ px: "101", sz: "1" }]] };
    }
    if (host.includes("coinbase"))
      return {
        pricebook: {
          bids: [{ price: "99", size: "2" }],
          asks: [{ price: "101", size: "1" }],
        },
      };
    if (host.includes("okx")) return { code: "0", msg: "", data: [book] };
    if (host.includes("bybit"))
      return { retCode: 0, result: { a: book.asks, b: book.bids } };
    if (host.includes("bitget")) return { code: "00000", data: book };
    if (host.includes("kucoin")) return { code: "200000", data: book };
    if (host.includes("kraken"))
      return { error: [], result: { XBTUSDT: book } };
    if (/huobi|htx/.test(host)) return { status: "ok", tick: book };
    return book;
  });
  const result = await score();
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 10);
  assert.equal(calls.length, 13);
  for (const row of result.rows) assert.equal(row.mid, 100);
  for (const { headers, url } of calls) {
    assert.doesNotMatch(
      [...headers.keys()].join(" "),
      /authorization|api-key|signature/,
    );
    assert.doesNotMatch(url.search, /signature/i);
  }
});
test("unavailable venues isolated, upstream errors hidden", async (t) => {
  intercept(t, ({ url }) => {
    if (url.hostname.includes("binance"))
      return { bids: [[1, 1]], asks: [[2, 1]] };
    throw Error("upstream detail");
  });
  const snapshot = await score();
  assert.equal(snapshot.rows.length, 1);
  assert.equal(snapshot.errors.length, 9);
  assert.doesNotMatch(JSON.stringify(snapshot), /upstream detail/);
});
