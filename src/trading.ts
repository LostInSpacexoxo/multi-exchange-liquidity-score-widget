import { MainClient } from "binance";
import { RestClient as OKX } from "okx-api";
import { RestClientV5 } from "bybit-api";
import { CBAdvancedTradeClient } from "coinbase-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { SpotClient as KuCoin } from "kucoin-api";
import { RestClientV2 } from "bitget-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as HTX } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { transport } from "./books.js";
import type { Venue } from "./markets.js";
import { createHash } from "node:crypto";

export type Limit = {
  venue: Venue;
  pair: string;
  side: "buy" | "sell";
  price: string;
  size: string;
  bestBid?: string;
};
function env(name: string) {
  const value = process.env[name];
  if (!value?.trim()) throw Error("Missing " + name);
  return value;
}
export function credentials(venue: Venue) {
  const prefix = venue.toUpperCase().replace(".", "");
  const apiKey = env(
    prefix + (venue === "Hyperliquid" ? "_PRIVATE_KEY" : "_API_KEY"),
  );
  const apiSecret = venue === "Hyperliquid" ? "" : env(prefix + "_API_SECRET");
  const pass = ["OKX", "KuCoin", "Bitget"].includes(venue)
    ? env(prefix + "_PASSPHRASE")
    : "";
  const account = venue === "HTX" ? env("HTX_ACCOUNT_ID") : "";
  const owner = createHash("sha256")
    .update(JSON.stringify([venue, apiKey, account]))
    .digest("hex");
  return { apiKey, apiSecret, pass, account, owner };
}
export function validId(id: unknown): string {
  if (
    (typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id)) ||
    (typeof id === "number" && id > 0 && Number.isSafeInteger(id))
  )
    return String(id);
  throw Error("Missing or invalid order ID");
}
function numericId(id: string) {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0 || String(n) !== id)
    throw Error("Invalid numeric ID");
  return n;
}

// No client IDs, tags, broker headers or builder parameters are supplied here.
export async function submit(
  order: Limit,
  auth: ReturnType<typeof credentials>,
) {
  const { venue, pair, price, size, side } = order;
  const symbol = pair.replace("/", ""),
    product = pair.replace("/", "-");
  const { apiKey, apiSecret, pass, account } = auth;
  const opts = { ...transport, apiKey, apiSecret };
  const upper = side === "buy" ? "BUY" : "SELL";
  switch (venue) {
    case "Binance": {
      const c = new MainClient({
        ...transport,
        api_key: apiKey,
        api_secret: apiSecret,
      });
      const r = await c.submitNewOrder({
        symbol,
        side: upper,
        type: "LIMIT",
        timeInForce: "GTC",
        quantity: size,
        price,
      });
      return validId(r.orderId);
    }
    case "OKX": {
      const [r] = await new OKX({ ...opts, apiPass: pass }).submitOrder({
        instId: product,
        tdMode: "cash",
        side,
        ordType: "limit",
        sz: size,
        px: price,
      });
      return validId(r.sCode === "0" && r.ordId);
    }
    case "Bybit": {
      const r = await new RestClientV5({
        ...transport,
        key: apiKey,
        secret: apiSecret,
      }).submitOrder({
        category: "spot",
        symbol,
        side: side === "buy" ? "Buy" : "Sell",
        orderType: "Limit",
        qty: size,
        price,
        timeInForce: "GTC",
      });
      return validId(r.retCode === 0 && r.result.orderId);
    }
    case "Coinbase": {
      const r = await new CBAdvancedTradeClient(opts).submitOrder({
        product_id: product,
        side: upper,
        order_configuration: {
          limit_limit_gtc: {
            base_size: size,
            limit_price: price,
            post_only: false,
          },
        },
      });
      return validId(r.success && r.success_response?.order_id);
    }
    case "Kraken": {
      const r = await new Kraken(opts).submitOrder({
        pair: symbol.replace(/^BTC/, "XBT"),
        ordertype: "limit",
        type: side,
        volume: size,
        price,
      });
      return validId(r.result.txid[0]);
    }
    case "KuCoin": {
      const r = await new KuCoin({
        ...opts,
        apiPassphrase: pass,
      }).submitHFOrder({ symbol: product, side, type: "limit", price, size });
      return validId(r.data.orderId);
    }
    case "Bitget": {
      const r = await new RestClientV2({
        ...opts,
        apiPass: pass,
      }).spotSubmitOrder({
        symbol,
        side,
        orderType: "limit",
        force: "gtc",
        price,
        size,
      });
      return validId(r.code === "00000" && r.data.orderId);
    }
    case "Gate.io": {
      const r = await new Gate(opts).submitSpotOrder({
        currency_pair: pair.replace("/", "_"),
        account: "spot",
        side,
        type: "limit",
        amount: size,
        price,
      });
      return validId(r.id);
    }
    case "HTX": {
      const r = await new HTX(opts).submitOrder({
        "account-id": account,
        symbol: symbol.toLowerCase(),
        type: side === "buy" ? "buy-limit" : "sell-limit",
        amount: size,
        price,
      });
      return validId(r.data);
    }
    case "Hyperliquid": {
      const r = await new Hyperliquid({
        ...transport,
        privateKey: apiKey,
      }).submitLimitOrder({ symbol: pair, side, size, price });
      if (r.status === "ok") {
        const status = r.response.data.statuses[0];
        if ("resting" in status) return validId(status.resting.oid);
        if ("filled" in status) return validId(status.filled.oid);
      }
      throw Error("Unconfirmed order");
    }
  }
}

// Asynchronous cancel acknowledgements alone cannot release an open-order slot.
export async function cancel(
  order: Limit,
  id: string,
  auth: ReturnType<typeof credentials>,
) {
  const { venue, pair } = order;
  const symbol = pair.replace("/", ""),
    product = pair.replace("/", "-");
  const { apiKey, apiSecret, pass } = auth;
  const opts = { ...transport, apiKey, apiSecret };
  switch (venue) {
    case "Binance": {
      const c = new MainClient({
        ...transport,
        api_key: apiKey,
        api_secret: apiSecret,
      });
      const r = await c.cancelOrder({ symbol, orderId: numericId(id) });
      return String(r.orderId) === id && r.status === "CANCELED";
    }
    case "OKX": {
      const c = new OKX({ ...opts, apiPass: pass });
      const params = { instId: product, ordId: id };
      const [r] = await c.cancelOrder(params);
      if (r.sCode !== "0") return false;
      const [detail] = await c.getOrderDetails(params);
      return detail.ordId === id && detail.state === "canceled";
    }
    case "Bybit": {
      const c = new RestClientV5({
        ...transport,
        key: apiKey,
        secret: apiSecret,
      });
      const params = { category: "spot" as const, symbol, orderId: id };
      if ((await c.cancelOrder(params)).retCode !== 0) return false;
      return (await c.getHistoricOrders(params)).result.list.some(
        (o) =>
          o.orderId === id &&
          ["Cancelled", "PartiallyFilledCanceled"].includes(o.orderStatus),
      );
    }
    case "Coinbase": {
      const c = new CBAdvancedTradeClient(opts);
      const r = await c.cancelOrders({ order_ids: [id] });
      if (!r.results[0].success) return false;
      const { order: detail } = await c.getOrder({ order_id: id });
      return detail.order_id === id && detail.status === "CANCELLED";
    }
    case "Kraken": {
      const r = await new Kraken(opts).cancelOrder({ txid: id });
      return r.result.count === 1 && !r.result.pending;
    }
    case "KuCoin": {
      const r = await new KuCoin({
        ...opts,
        apiPassphrase: pass,
      }).cancelHFOrderSync({ symbol: product, orderId: id });
      return r.data.orderId === id && r.data.status === "done";
    }
    case "Bitget": {
      const c = new RestClientV2({ ...opts, apiPass: pass });
      const r = await c.spotCancelOrder({ symbol, orderId: id });
      if (r.code !== "00000") return false;
      const detail = await c.getSpotOrder({ orderId: id });
      return detail.data.some(
        (o) => o.orderId === id && o.status === "cancelled",
      );
    }
    case "Gate.io": {
      const r = await new Gate(opts).cancelSpotOrder({
        currency_pair: pair.replace("/", "_"),
        order_id: id,
      });
      return r.id === id && r.status === "cancelled";
    }
    case "HTX": {
      const c = new HTX(opts);
      await c.cancelOrderById({ orderId: id });
      const r = await c.getOrder({ orderId: id });
      return ["canceled", "partial-canceled"].includes(r.data.state);
    }
    case "Hyperliquid": {
      const r = await new Hyperliquid({
        ...transport,
        privateKey: apiKey,
      }).cancelOrders({ cancels: [{ a: pair, o: numericId(id) }] });
      return r.status === "ok" && r.response.data.statuses[0] === "success";
    }
  }
}
