#!/usr/bin/env node
import { parseArgs } from "node:util";
import {
  score,
  venues,
  defaults,
  validate,
  type Options,
  type Weights,
} from "./index.js";
import { format } from "./format.js";
import { preview } from "./server.js";
import { plan, execute, cancelOwned, notice, OrderError } from "./orders.js";
import { credentials } from "./trading.js";

const help = `liquidity-score 0.1.0
  score   [--format table|csv|json]
  serve   [--port 8080]   local widget and /api/score
  plan    [--side buy|sell] [--price P] [--size Q]
  execute [--side buy|sell] [--price P] [--size Q] [--live --venue NAME]
  cancel  --ref JOURNAL_REFERENCE [--live]

Market options (except cancel)
  --symbol BTC/USDT   --notionals 10000,50000,100000
  --weights '{"spread":25,"depth10":25,"depth50":15,"sweep":25,"balance":10}'
  --fixture   deterministic offline books

Dry-run by default. Live execution requires explicit venue, side, price, size,
and environment credentials. Caps $100 per limit, $250 per UTC day, 3 open.
${notice}`;
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new OrderError(message);
}
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (
    !command ||
    command === "--help" ||
    command === "help" ||
    args.includes("--help")
  )
    return console.log(help);
  if (args.includes("--live")) console.error(notice);
  const common = ["symbol", "notionals", "weights", "fixture"];
  const limit = [...common, "side", "price", "size"];
  const allowed: Record<string, string[]> = {
    score: [...common, "format"],
    serve: [...common, "port"],
    plan: limit,
    execute: [...limit, "live", "venue"],
    cancel: ["ref", "live"],
  };
  check(Object.hasOwn(allowed, command), "Unknown command. See --help");
  const str = { type: "string" } as const,
    flag = { type: "boolean" } as const;
  const { values: v, tokens } = parseArgs({
    args,
    tokens: true,
    options: {
      symbol: str,
      notionals: str,
      weights: str,
      format: str,
      fixture: flag,
      port: str,
      side: str,
      price: str,
      size: str,
      live: flag,
      venue: str,
      ref: str,
    },
  });
  check(
    tokens.every(
      (t) => t.kind === "option" && allowed[command].includes(t.name),
    ) && tokens.length === Object.keys(v).length,
    "Unexpected or repeated option",
  );
  if (v.live)
    check(
      !["BITGET", "BYBIT", "CB", "GATE", "HTX", "KRAKEN", "KUCOIN"].some(
        (name) => process.env[name + "TRACE"],
      ),
      "Disable SDK tracing before live requests",
    );
  if (command === "cancel") {
    check(v.ref, "Supply --ref from a live execution");
    return console.log(JSON.stringify(await cancelOwned(v.ref, !!v.live)));
  }
  if (v.live) {
    check(
      !v.fixture && v.side && v.price && v.size,
      "Live execution needs real books and explicit --side, --price and --size",
    );
    const venue = venues.find((name) => name === v.venue);
    check(venue, "Specify --venue using its displayed name");
    credentials(venue);
  }
  const weights: Partial<Weights> = JSON.parse(v.weights ?? "{}");
  check(
    weights && typeof weights === "object" && !Array.isArray(weights),
    "Invalid weights",
  );
  const options: Options = {
    symbol: v.symbol?.toUpperCase(),
    fixture: v.fixture,
    weights,
    notionals: v.notionals?.split(",").map(Number) ?? defaults,
  };
  validate(options.notionals!, weights);
  if (command === "serve") {
    const port = Number(v.port ?? 8080);
    check(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid port");
    await score({ ...options, fixture: true });
    const server = preview(options);
    server.once("error", () => {
      console.error("Preview unavailable");
      process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () =>
      console.log("http://127.0.0.1:" + port + "/"),
    );
    return;
  }
  const mode = v.format ?? "table";
  check(["table", "json", "csv"].includes(mode), "Unknown format");
  const data = await score(options);
  if (data.errors.length)
    console.error("Unavailable: " + data.errors.map((e) => e.venue).join(", "));
  if (command === "score") {
    console.log(format(data, mode));
    if (!data.rows.length) process.exitCode = 1;
    return;
  }
  const order = plan(data, v.side, v.price, v.size);
  if (v.live)
    check(order.venue === v.venue, "Top venue changed. Review a new plan.");
  console.log(
    JSON.stringify(
      { fixture: data.fixture, ...(await execute(order, !!v.live)) },
      null,
      2,
    ),
  );
}
main().catch((e) => {
  // Never echo raw parser arguments, SDK request data or environment values.
  const message =
    e instanceof OrderError
      ? e.message
      : /^Missing [A-Z_]+$/.test(e.message)
        ? e.message
        : "Request failed. Check options, credentials and journal lock. See --help.";
  console.error(message);
  process.exitCode = 1;
});
