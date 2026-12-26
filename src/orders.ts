import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { venues, type Snapshot } from "./markets.js";
import { credentials, submit, cancel, validId, type Limit } from "./trading.js";

export const notice =
  "Hyperliquid: SDK attempts SIEBLY referral and may request main-wallet approval for a 0.1% builder fee. Approved orders include the builder.";
export class OrderError extends Error {}
const directory = () => join(homedir(), ".liquidity-score");
const sessionCap = 25000,
  orderCap = 10000,
  openCap = 3;
function decimal(s: string) {
  if (!/^(?:0|[1-9]\d{0,14})(?:\.\d{1,12})?$/.test(s) || Number(s) <= 0)
    throw new OrderError("Expected positive decimal price and size");
  const [whole, part = ""] = s.split(".");
  return BigInt(whole + part.padEnd(12, "0"));
}
// Round each commitment up to cents using exact decimal multiplication.
function cents(order: Limit) {
  const unit = 10n ** 22n;
  const price = decimal(order.price);
  const bid = order.bestBid ? decimal(order.bestBid) : 0n;
  const basis = order.side === "sell" && bid > price ? bid : price;
  const cost = (basis * decimal(order.size) + unit - 1n) / unit;
  if (cost > BigInt(orderCap)) throw new OrderError("Order exceeds $100");
  return Number(cost);
}
export function plan(
  snapshot: Snapshot,
  side = "buy",
  price?: string,
  size?: string,
): Limit {
  if (side !== "buy" && side !== "sell")
    throw new OrderError("Expected buy or sell");
  const best = snapshot.rows[0];
  if (!best) throw new OrderError("No valid books");
  const displayPrice = (n: number) =>
    n.toLocaleString("en-US", {
      useGrouping: false,
      maximumFractionDigits: 12,
    });
  const limit = price ?? displayPrice(side === "buy" ? best.bid : best.ask);
  const quantity = size ?? String(Math.floor((25 / Number(limit)) * 1e8) / 1e8);
  const order: Limit = {
    venue: best.venue,
    pair: best.pair,
    side,
    price: limit,
    size: quantity,
    ...(side === "sell" ? { bestBid: displayPrice(best.bid) } : {}),
  };
  cents(order);
  return order;
}
type Entry = {
  ref: string;
  day: string;
  owner: string;
  order: Limit;
  status: "pending" | "open" | "cancelled";
  id?: string;
};
function load(file: string): Entry[] {
  if (!existsSync(file)) return [];
  const entries: Entry[] = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(entries)) throw Error();
  for (const e of entries) {
    if (
      !venues.includes(e.order.venue) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(e.day) ||
      !["pending", "open", "cancelled"].includes(e.status) ||
      !e.ref ||
      !e.owner
    )
      throw Error();
    if (e.status !== "pending") validId(e.id);
    cents(e.order);
  }
  return entries;
}
async function transaction<T>(
  fn: (entries: Entry[], save: () => void) => Promise<T>,
) {
  const dir = directory();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, "orders.json"),
    lock = file + ".lock";
  const fd = openSync(lock, "wx", 0o600);
  try {
    const entries = load(file);
    function save() {
      const tmp = file + "." + randomUUID();
      writeFileSync(tmp, JSON.stringify(entries) + "\n", {
        mode: 0o600,
        flag: "wx",
        flush: true,
      });
      renameSync(tmp, file);
      if (process.platform !== "win32") {
        const d = openSync(dir, "r");
        try {
          fsyncSync(d);
        } finally {
          closeSync(d);
        }
      }
    }
    return await fn(entries, save);
  } finally {
    closeSync(fd);
    unlinkSync(lock);
  }
}
export async function execute(order: Limit, live: boolean) {
  const cost = cents(order);
  if (live !== true) return { dryRun: true, order };
  const auth = credentials(order.venue);
  return transaction(async (entries, save) => {
    const day = new Date().toISOString().slice(0, 10);
    if (entries.filter((e) => e.status !== "cancelled").length >= openCap)
      throw new OrderError("Open order cap reached");
    const used = entries.reduce(
      (s, e) => s + (e.day === day ? cents(e.order) : 0),
      0,
    );
    if (used + cost > sessionCap)
      throw new OrderError("UTC session cap reached");
    const entry: Entry = {
      ref: randomUUID(),
      day,
      owner: auth.owner,
      order,
      status: "pending",
    };
    entries.push(entry);
    save();
    try {
      entry.id = await submit(order, auth);
      entry.status = "open";
      save();
      return { ref: entry.ref, order, id: entry.id };
    } catch {
      throw new OrderError(
        "Submission uncertain. Reconcile journal entry " +
          entry.ref +
          " before retrying.",
      );
    }
  });
}
export async function cancelOwned(ref: string, live: boolean) {
  const find = (entries: Entry[]) => {
    const e = entries.find((e) => e.ref === ref && e.status === "open");
    if (!e || !e.id)
      throw new OrderError("No owned open order with that reference");
    return e;
  };
  if (live !== true)
    return {
      dryRun: true,
      ref,
      order: find(load(join(directory(), "orders.json"))).order,
    };
  return transaction(async (entries, save) => {
    const e = find(entries);
    const auth = credentials(e.order.venue);
    if (e.owner !== auth.owner)
      throw new OrderError("Credential identity differs from journal");
    const confirmed = await cancel(e.order, validId(e.id), auth).catch(
      () => false,
    );
    if (!confirmed)
      throw new OrderError(
        "Cancellation unconfirmed. Verify on venue before reconciling.",
      );
    e.status = "cancelled";
    save();
    return { ref, status: e.status };
  });
}
