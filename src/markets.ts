import {
  defaults,
  validate,
  scoreBook,
  type Book,
  type Level,
  type Weights,
} from "./scoring.js";
export const venues = [
  "Binance",
  "OKX",
  "Bybit",
  "Coinbase",
  "Kraken",
  "KuCoin",
  "Bitget",
  "Gate.io",
  "HTX",
  "Hyperliquid",
] as const;
export type Venue = (typeof venues)[number];
export type Options = {
  symbol?: string;
  notionals?: readonly number[];
  weights?: Partial<Weights>;
  fixture?: boolean;
};
export function market(venue: Venue, symbol: string) {
  const [base, quote] = symbol.split("/");
  if (venue === "Coinbase") return base + "/USD";
  if (venue === "Hyperliquid")
    return (["BTC", "ETH", "SOL"].includes(base) ? "U" : "") + base + "/USDC";
  return base + "/" + quote;
}
export function fixtureBook(venue: Venue, symbol: string): Book {
  const i = venues.indexOf(venue);
  const mid =
    (symbol.endsWith("BTC/USDC") || symbol.startsWith("BTC/")
      ? 97420
      : symbol.endsWith("ETH/USDC") || symbol.startsWith("ETH/")
        ? 3450
        : 100) *
    (1 + Math.sin(i) * 0.00015);
  const half = [0.05, 0.11, 0.21, 0.18, 0.42, 0.55, 0.72, 0.95, 1.3, 1.65][i];
  const side = (sign: number) =>
    Array.from({ length: 60 }, (_, j): Level => [
      mid * (1 + (sign * (half + j * (0.85 + i * 0.07))) / 10000),
      ((1.25 + 0.65 * Math.sin(i + j * 3 + sign)) *
        [92000, 68000, 51000, 37000, 26000, 18000, 13000, 10500, 7200, 4400][
          i
        ]) /
        mid,
    ]);
  return { bids: side(-1), asks: side(1) };
}
export async function rank(
  options: Options,
  fetchBook: (v: Venue, m: string) => Promise<Book>,
) {
  const {
    symbol = "BTC/USDT",
    notionals = defaults,
    weights = {},
    fixture = false,
  } = options;
  if (
    !/^[A-Z0-9]{2,15}\/(USDT|USDC|USD)$/.test(symbol) ||
    symbol.split("/")[0] === symbol.split("/")[1]
  )
    throw Error("Expected BASE/USDT, BASE/USDC or BASE/USD");
  const { w } = validate(notionals, weights);
  const results = await Promise.all(
    venues.map(async (venue) => {
      const pair = market(venue, symbol);
      try {
        const book = fixture
          ? fixtureBook(venue, pair)
          : await fetchBook(venue, pair);
        return { venue, pair, ...scoreBook(book, notionals, w) };
      } catch {
        return { venue, pair, error: "Book unavailable" as const };
      }
    }),
  );
  const rows = results
    .filter((r) => r.error === undefined)
    .sort((a, b) => b.score - a.score);
  const errors = results.filter((r) => r.error !== undefined);
  return {
    symbol,
    fixture,
    asOf: new Date().toISOString(),
    notionals,
    weights: w,
    rows,
    errors,
  };
}
export type Snapshot = Awaited<ReturnType<typeof rank>>;
