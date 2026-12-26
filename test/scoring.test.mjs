import test from "node:test";
import assert from "node:assert/strict";
import { scoreBook, score, venues } from "../dist/index.js";

const book = {
  bids: [
    [99.5, 2],
    [99.9, 1],
    [98, 20],
  ],
  asks: [
    [103, 40],
    [100.1, 1],
    [100.5, 2],
  ],
};
test("unsorted prices, inclusive bands, fractional sweeps and insufficient depth", () => {
  const row = scoreBook(book, [150, 1e6]);
  assert.equal(row.mid, 100);
  assert.ok(Math.abs(row.spreadBps - 20) < 1e-10);
  assert.deepEqual(row.depth10, { bid: 99.9, ask: 100.1 });
  assert.deepEqual(row.depth50, { bid: 298.9, ask: 301.1 });
  assert.equal(row.balance, 298.9 / 301.1);
  const [small, large] = row.sweeps;
  assert.ok(
    Math.abs(small.buy - (150 / (1 + 49.9 / 100.5) - 100) * 100) < 1e-9,
  );
  assert.ok(
    Math.abs(small.sell - (100 - 150 / (1 + 50.1 / 99.5)) * 100) < 1e-9,
  );
  assert.deepEqual(large, { usd: 1e6, buy: null, sell: null });
  assert.ok(row.score >= 0 && row.score <= 100);
});
test("weights and unavailable liquidity", () => {
  const weights = { spread: 0, depth10: 0, depth50: 0, balance: 0, sweep: 1 };
  assert.equal(scoreBook(book, [1e6], weights).score, 0);
  assert.throws(() => scoreBook(book, [1], { ...weights, sweep: 0 }));
  for (const weights of [{ spread: -1 }, { balance: Infinity }, { other: 10 }])
    assert.throws(() => scoreBook(book, [1], weights));
});
test("invalid inputs fail closed", async () => {
  for (const bids of [[], [[104, 1]], [[90, -1]], [[NaN, 3]]])
    assert.throws(() => scoreBook({ ...book, bids }));
  for (const notionals of [[], [0], [NaN], [1, 1]])
    assert.throws(() => scoreBook(book, notionals));
  await assert.rejects(score({ fixture: true, symbol: "BTC/ETH" }));
});
test("fixture ranks all venues with requested sweeps", async () => {
  const result = await score({ fixture: true, notionals: [2500] });
  assert.equal(result.symbol, "BTC/USDT");
  assert.equal(result.rows.length, 10);
  assert.deepEqual(new Set(result.rows.map((r) => r.venue)), new Set(venues));
  assert.ok(
    result.rows.every(
      (r, i) =>
        r.sweeps[0].usd === 2500 && (!i || r.score <= result.rows[i - 1].score),
    ),
  );
});
