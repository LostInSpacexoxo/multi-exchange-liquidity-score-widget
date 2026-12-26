import assert from "node:assert/strict";
if (process.env.RUN_LIVE_TESTS !== "1") {
  console.error("Public network checks require RUN_LIVE_TESTS=1");
  process.exit(1);
}
const { score, venues } = await import("../dist/index.js");
const { rows, errors } = await score();
for (const row of rows) {
  assert.ok(
    row.mid > 0 && row.spreadBps > 0 && row.score >= 0 && row.score <= 100,
  );
  assert.ok(
    row.depth50.bid >= row.depth10.bid && row.depth50.ask >= row.depth10.ask,
  );
  assert.equal(row.sweeps.length, 3);
  console.log(row.venue, row.pair, row.mid);
}
assert.deepEqual(errors, []);
assert.equal(rows.length, venues.length);
