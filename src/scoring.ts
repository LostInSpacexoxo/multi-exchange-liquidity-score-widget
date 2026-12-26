export type Level = [price: number, size: number];
export type Book = { bids: Level[]; asks: Level[] };
export const defaults = [10000, 50000, 100000] as const;
export const defaultWeights = {
  spread: 25,
  depth10: 25,
  depth50: 15,
  sweep: 25,
  balance: 10,
} as const;
export type Weights = Record<keyof typeof defaultWeights, number>;

export function validate(
  notionals: readonly number[],
  weights: Partial<Weights>,
) {
  if (
    !notionals.length ||
    notionals.length > 20 ||
    new Set(notionals).size !== notionals.length ||
    notionals.some((n) => !Number.isFinite(n) || n <= 0)
  )
    throw Error("Use 1–20 distinct positive notionals");
  const w = { ...defaultWeights, ...weights };
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  if (
    Object.keys(w).some((k) => !Object.hasOwn(defaultWeights, k)) ||
    Object.values(w).some((v) => !Number.isFinite(v) || v < 0) ||
    !Number.isFinite(total) ||
    total <= 0
  )
    throw Error("Invalid weights");
  return { w, total };
}
function sweep(levels: Level[], usd: number, mid: number, sign: number) {
  let remaining = usd,
    base = 0;
  for (const [p, q] of levels) {
    const take = Math.min(remaining, p * q);
    base += take / p;
    remaining -= take;
    if (remaining <= usd * Number.EPSILON)
      return Math.max(0, ((sign * (usd / base - mid)) / mid) * 10000);
  }
  return null;
}
export function scoreBook(
  book: Book,
  notionals: readonly number[] = defaults,
  weights: Partial<Weights> = {},
) {
  const { w, total } = validate(notionals, weights);
  const bids = book.bids.toSorted((a, b) => b[0] - a[0]);
  const asks = book.asks.toSorted((a, b) => a[0] - b[0]);
  if (
    !bids.length ||
    !asks.length ||
    [...bids, ...asks].some(
      ([p, q]) =>
        !(
          p > 0 &&
          q > 0 &&
          Number.isFinite(p) &&
          Number.isFinite(q) &&
          Number.isFinite(p * q)
        ),
    )
  )
    throw Error("Invalid levels");
  const bid = bids[0][0],
    ask = asks[0][0];
  if (bid >= ask) throw Error("Crossed book");
  const mid = (bid + ask) / 2;
  const spreadBps = ((ask - bid) / mid) * 10000;
  function depth(bps: number) {
    const sum = (levels: Level[]) =>
      levels.reduce(
        (s, [p, q]) =>
          s + ((Math.abs(p - mid) / mid) * 10000 <= bps + 1e-9 ? p * q : 0),
        0,
      );
    return { bid: sum(bids), ask: sum(asks) };
  }
  const depth10 = depth(10),
    depth50 = depth(50);
  const balance =
    Math.min(depth50.bid, depth50.ask) / Math.max(depth50.bid, depth50.ask) ||
    0;
  const sweeps = notionals.map((usd) => ({
    usd,
    buy: sweep(asks, usd, mid, 1),
    sell: sweep(bids, usd, mid, -1),
  }));
  const cost = (bps: number | null) => (bps === null ? 0 : 1 / (1 + bps / 5));
  const liquidity = (band: typeof depth10, scale: number) =>
    1 - 1 / (1 + (band.bid + band.ask) / scale);
  const components = {
    spread: 1 / (1 + spreadBps),
    depth10: liquidity(depth10, 500000),
    depth50: liquidity(depth50, 2000000),
    sweep:
      sweeps.reduce((s, x) => s + cost(x.buy) + cost(x.sell), 0) /
      (2 * sweeps.length),
    balance,
  };
  const score =
    (100 *
      (Object.keys(w) as (keyof Weights)[]).reduce(
        (sum, k) => sum + w[k] * components[k],
        0,
      )) /
    total;
  if (!Number.isFinite(score)) throw Error("Invalid score");
  return {
    bid,
    ask,
    mid,
    spreadBps,
    depth10,
    depth50,
    balance,
    sweeps,
    components,
    score,
  };
}
