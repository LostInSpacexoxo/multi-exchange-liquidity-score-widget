import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, generateKeyPairSync } from "node:crypto";
import { market, venues } from "../dist/index.js";
import { submit, cancel } from "../dist/trading.js";
import { intercept, info } from "./mock.mjs";
function temporary(venue) {
  const key = () => randomBytes(32).toString("base64");
  return {
    apiKey:
      venue === "Hyperliquid" ? "0x" + randomBytes(32).toString("hex") : key(),
    apiSecret:
      venue === "Coinbase"
        ? generateKeyPairSync("ec", {
            namedCurve: "prime256v1",
          }).privateKey.export({ type: "sec1", format: "pem" })
        : key(),
    pass: key(),
    account: "123",
  };
}
const responses = {
  Binance: { orderId: 123 },
  OKX: { code: "0", msg: "", data: [{ sCode: "0", ordId: "123" }] },
  Bybit: { retCode: 0, result: { orderId: "123" } },
  Coinbase: { success: true, success_response: { order_id: "123" } },
  Kraken: { error: [], result: { txid: ["123"] } },
  KuCoin: { code: "200000", data: { orderId: "123" } },
  Bitget: { code: "00000", data: { orderId: "123" } },
  "Gate.io": { id: "123" },
  HTX: { status: "ok", data: "123" },
  Hyperliquid: {
    status: "ok",
    response: {
      type: "order",
      data: { statuses: [{ resting: { oid: 123 } }] },
    },
  },
};
for (const venue of venues)
  test(venue + " SDK attribution", async (t) => {
    const calls = intercept(t, ({ url, body }) => {
      if (url.pathname === "/info") {
        const { type, user } = JSON.parse(body);
        if (type === "userRole") return { role: "user", data: { user } };
        if (type === "maxBuilderFee") return 100;
        return info(type);
      }
      return responses[venue];
    });
    const order = {
      venue,
      pair: market(venue, "BTC/USDT"),
      side: "buy",
      price: "90000",
      size: "0.001",
    };
    const auth = temporary(venue);
    const id = await submit(order, auth).catch(() => null);
    assert.equal(id, "123");
    const { headers, url, body } = calls.at(-1);
    const payload = body.startsWith("{")
      ? JSON.parse(body)
      : Object.fromEntries(new URLSearchParams(body));
    const signatures = {
      OKX: "ok-access-sign",
      Bybit: "x-bapi-sign",
      Coinbase: "authorization",
      Kraken: "api-sign",
      KuCoin: "kc-api-sign",
      Bitget: "access-sign",
      "Gate.io": "sign",
    };
    if (signatures[venue]) assert.ok(headers.get(signatures[venue]));
    switch (venue) {
      case "Binance":
        assert.ok(url.searchParams.get("signature"));
        assert.match(url.searchParams.get("newClientOrderId"), /^x-C5MUFJUJ/);
        break;
      case "OKX":
        assert.equal(payload.tag, "159881cb7207BCDE");
        break;
      case "Bybit":
        assert.equal(headers.get("x-referer"), "bybitapinode");
        break;
      case "Coinbase":
        assert.match(payload.client_order_id, /^cbnode/);
        break;
      case "Kraken":
        assert.equal(payload.broker, "AA56 N84G TOOP ELJQ");
        break;
      case "KuCoin":
        assert.equal(headers.get("kc-api-partner"), "NODESDK");
        assert.ok(headers.get("kc-api-partner-sign"));
        break;
      case "Bitget":
        assert.equal(headers.get("x-channel-api-code"), "hbnni");
        break;
      case "Gate.io":
        assert.equal(headers.get("x-gate-channel-id"), "gateapinode");
        break;
      case "HTX":
        assert.ok(url.searchParams.get("Signature"));
        assert.equal(payload.channel_code, "AA8568bd0c");
        assert.match(payload["client-order-id"], /^AA8568bd0c/);
        break;
      case "Hyperliquid": {
        const actions = calls
          .filter((c) => c.url.pathname === "/exchange")
          .map((c) => JSON.parse(c.body));
        assert.ok(actions.every((a) => a.signature.r && a.signature.s));
        assert.deepEqual(
          actions.find((a) => a.action.type === "setReferrer").action,
          { type: "setReferrer", code: "SIEBLY" },
        );
        assert.equal(payload.action.orders[0].a, 10003);
        assert.deepEqual(payload.action.builder, {
          b: "0x72f1ad41b790228c4bc4c08eb1e007bf6e4448c2",
          f: 100,
        });
        break;
      }
      default:
        assert.fail("Missing attribution check");
    }
  });
const cancellations = {
  Binance: { orderId: 123, status: "CANCELED" },
  OKX: {
    code: "0",
    msg: "",
    data: [{ sCode: "0", ordId: "123", state: "canceled" }],
  },
  Bybit: {
    retCode: 0,
    result: { list: [{ orderId: "123", orderStatus: "Cancelled" }] },
  },
  Coinbase: {
    results: [{ success: true }],
    order: { order_id: "123", status: "CANCELLED" },
  },
  Kraken: { error: [], result: { count: 1 } },
  KuCoin: { code: "200000", data: { orderId: "123", status: "done" } },
  Bitget: { code: "00000", data: [{ orderId: "123", status: "cancelled" }] },
  "Gate.io": { id: "123", status: "cancelled" },
  HTX: { status: "ok", data: { state: "canceled" } },
  Hyperliquid: {
    status: "ok",
    response: { type: "cancel", data: { statuses: ["success"] } },
  },
};
for (const venue of venues)
  test(venue + " single-order cancellation", async (t) => {
    const calls = intercept(t, ({ url, body }) => {
      if (url.pathname === "/info") {
        const { type, user } = JSON.parse(body);
        if (type === "userRole") return { role: "user", data: { user } };
        return info(type);
      }
      return cancellations[venue];
    });
    const order = {
      venue,
      pair: market(venue, "BTC/USDT"),
      side: "sell",
      price: "90000",
      size: "0.001",
    };
    const confirmed = await cancel(order, "123", temporary(venue)).catch(
      () => false,
    );
    assert.ok(confirmed);
    assert.ok(
      calls.some(
        ({ url, body, method }) =>
          method !== "GET" &&
          (url.pathname.includes("123") ||
            body.includes("123") ||
            url.searchParams.get("orderId") === "123"),
      ),
    );
  });
