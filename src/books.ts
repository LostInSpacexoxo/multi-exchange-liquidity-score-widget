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
import type { Venue } from "./markets.js";
import type { Book, Level } from "./scoring.js";

// Use the SDK transport hook for bounded requests and offline signed-request tests.
export const transport = {
  customFetchFn(url: string, init: RequestInit) {
    const timeout = AbortSignal.timeout(8000);
    return fetch(url, {
      ...init,
      redirect: "error",
      signal: init.signal ? AbortSignal.any([timeout, init.signal]) : timeout,
    });
  },
};
function level(row: unknown): Level {
  if (Array.isArray(row)) return [Number(row[0]), Number(row[1])];
  const r = row as Record<string, string>;
  return [Number(r.price ?? r.px), Number(r.size ?? r.sz)];
}
function normalize({ bids, asks }: { bids: unknown[]; asks: unknown[] }): Book {
  return { bids: bids.map(level), asks: asks.map(level) };
}
export async function fetchBook(venue: Venue, pair: string): Promise<Book> {
  const symbol = pair.replace("/", ""),
    product = pair.replace("/", "-");
  switch (venue) {
    case "Binance":
      return normalize(
        await new MainClient(transport).getOrderBook({ symbol, limit: 1000 }),
      );
    case "OKX":
      return normalize(
        (
          await new OKX(transport).getOrderBook({ instId: product, sz: "400" })
        )[0],
      );
    case "Bybit": {
      const { result } = await new RestClientV5(transport).getOrderbook({
        category: "spot",
        symbol,
        limit: 200,
      });
      return normalize({ bids: result.b, asks: result.a });
    }
    case "Coinbase":
      return normalize(
        (
          await new CBAdvancedTradeClient(transport).getPublicProductBook({
            product_id: product,
            limit: 1000,
          })
        ).pricebook,
      );
    case "Kraken": {
      const response = await new Kraken(transport).getOrderBook({
        pair: symbol.replace(/^BTC/, "XBT"),
        count: 500,
      });
      return normalize(Object.values(response.result)[0]);
    }
    case "KuCoin":
      return normalize(
        (await new KuCoin(transport).getOrderBookLevel100({ symbol: product }))
          .data,
      );
    case "Bitget":
      return normalize(
        (
          await new RestClientV2(transport).getSpotOrderBookDepth({
            symbol,
            type: "step0",
            limit: "150",
          })
        ).data,
      );
    case "Gate.io":
      return normalize(
        await new Gate(transport).getSpotOrderBook({
          currency_pair: pair.replace("/", "_"),
          limit: 100,
        }),
      );
    case "HTX":
      return normalize(
        (
          await new HTX(transport).getMarketDepth({
            symbol: symbol.toLowerCase(),
            type: "step0",
          })
        ).tick,
      );
    case "Hyperliquid": {
      const { levels } = await new Hyperliquid(transport).getOrderBook({
        coin: pair,
      });
      return normalize({ bids: levels[0], asks: levels[1] });
    }
  }
}
