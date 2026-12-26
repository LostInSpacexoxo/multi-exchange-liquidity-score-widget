import type { Snapshot } from "./index.js";
export function format(data: Snapshot, mode: string) {
  if (mode === "json") return JSON.stringify(data, null, 2);
  const csv = mode === "csv";
  const labels = [
    "Venue",
    "Pair",
    "Score",
    "Mid",
    "Spread_bps",
    "Bid10_USD",
    "Ask10_USD",
    "Bid50_USD",
    "Ask50_USD",
    "Balance",
    ...data.notionals.flatMap((n) => ["Buy" + n + "_bps", "Sell" + n + "_bps"]),
  ];
  const matrix = [
    labels,
    ...data.rows.map((r) => [
      r.venue,
      r.pair,
      r.score.toFixed(2),
      String(Number(r.mid.toPrecision(10))),
      r.spreadBps.toFixed(3),
      ...[r.depth10.bid, r.depth10.ask, r.depth50.bid, r.depth50.ask].map((n) =>
        n.toFixed(0),
      ),
      r.balance.toFixed(3),
      ...r.sweeps.flatMap((s) =>
        [s.buy, s.sell].map((n) =>
          n === null ? (csv ? "" : "—") : n.toFixed(3),
        ),
      ),
    ]),
  ];
  if (csv)
    return matrix
      .map((r, i) =>
        [i === 0 ? "Source" : data.fixture ? "fixture" : "live", ...r].join(
          ",",
        ),
      )
      .join("\n");
  const widths = labels.map((_, i) =>
    Math.max(...matrix.map((row) => row[i].length)),
  );
  return [
    data.fixture ? "Fixture · simulated books" : "Live · " + data.asOf,
    ...matrix.map((row) =>
      row
        .map((cell, i) =>
          i < 2 ? cell.padEnd(widths[i]) : cell.padStart(widths[i]),
        )
        .join("  "),
    ),
  ].join("\n");
}
