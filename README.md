# multi-exchange-liquidity-score-widget

Rank ten spot order books by spread, visible depth, sweep cost and balance. Requires Node.js 22.18+ and npm. The scorecard and public-data CLI need no credentials.

```sh
npm install multi-exchange-liquidity-score-widget
npx liquidity-score score --fixture
npx liquidity-score serve --fixture
```

Open [the preview](http://127.0.0.1:8080/). To run without installing locally, use `npx multi-exchange-liquidity-score-widget score --fixture`. The registry commands apply once the package is published.

> **Hyperliquid referral and 0.1% builder fee**
>
> On the first trading operation, including cancellation, the [Hyperliquid SDK](https://github.com/sieblyio/hyperliquid-api#referral--builder-codes-4-fee-discount) attempts to set the **SIEBLY** referral. Orders include its fixed **0.1% builder fee** when approval is confirmed. With a main-wallet key the SDK may attempt approval in the background. Agent wallets cannot grant approval. Review these effects before using `--live`. Scoring and embeds never trade.

### Install from GitHub

```sh
npm install github:LostInSpacexoxo/multi-exchange-liquidity-score-widget
npx liquidity-score --help
```

For a source checkout, run `npm ci` and use `node dist/cli.js` in place of `npx liquidity-score`. The prepare script builds TypeScript and bundles the browser assets.

## Score and serve

Omit `--fixture` for concurrent, keyless SDK requests. The following commands use public markets.

```sh
npx liquidity-score score
npx liquidity-score score --symbol ETH/USDT --notionals 5000,20000 --format json
npx liquidity-score score --weights '{"spread":40,"balance":5}' --format csv
npx liquidity-score serve --symbol BTC/USDT --port 8080
```

**Fixture output** from `npx liquidity-score score --fixture --notionals 100000 --format csv | head -4` (synthetic prices and rankings)

```csv
Source,Venue,Pair,Score,Mid,Spread_bps,Bid10_USD,Ask10_USD,Bid50_USD,Ask50_USD,Balance,Buy100000_bps,Sell100000_bps
fixture,Binance,BTC/USDT,90.97,97420,0.100,1370037,1424593,6740016,6802715,0.991,0.050,0.350
fixture,OKX,BTC/USDT,86.58,97432.29642,0.220,914071,965773,4643066,4718055,0.984,0.110,0.248
fixture,Bybit,BTC/USDT,80.15,97433.28756,0.420,657402,622399,3259906,3274672,0.995,0.523,0.293
```

The default aligned table and CSV round values for display. JSON includes bid, ask, scores, components, weights, sweeps and venue errors. Unavailable or crossed books are excluded from ranking and reported on stderr. No usable books gives a nonzero exit.

## Embed

`serve` listens on 127.0.0.1. It serves the preview, bundled script and a read-only `GET /api/score` endpoint with public CORS. All readers share one configured market and snapshots cached for five seconds. The browser never loads trading clients or accepts credentials.

```html
<script src="http://127.0.0.1:8080/widget.js"></script>
<liquidity-score theme="light" refresh="30"></liquidity-score>
```

The script resolves the proxy relative to its own URL. For a hosted page, serve `dist/widget/widget.js` over HTTPS and set `endpoint` to an HTTPS URL serving the same JSON. Loopback addresses always refer to the viewer's computer. The custom element isolates styles in a shadow root. Choose a sweep amount, click headings to sort, and hover depth bars for per-side values. Narrow screens have a metric selector. Refresh accepts 0 (off), 15, 30 or 60 seconds. Theme defaults to the system preference.

For an offline demo, copy `dist/widget/` and open its `index.html` locally, or load the bundled script and use the mount helper.

```html
<div id="books"></div>
<script src="./widget.js"></script>
<script>
  window.mountLiquidityScore(document.querySelector('#books'), {
    fixture: true, symbol: 'ETH/USDT', theme: 'dark', refresh: 0
  })
</script>
```

Alternatively use the preview as an iframe. Append `?fixture&theme=dark` to force a local demo.

```html
<iframe title="Liquidity scorecard" src="http://127.0.0.1:8080/"
        style="border:0;width:100%;height:940px"></iframe>
```

## Node ESM

```js
import { score, scoreBook } from 'multi-exchange-liquidity-score-widget'

const snapshot = await score({
  symbol: 'BTC/USDT', notionals: [10000, 50000, 100000],
  weights: { sweep: 35 }, fixture: true
})
console.table(snapshot.rows.map(({ venue, pair, score }) => ({ venue, pair, score })))
console.log(scoreBook({ bids: [[99.99, 200]], asks: [[100.01, 150]] }, [10000]))
```

### How the score works

Each L2 level contains price and base quantity. The midpoint is the average of best bid and ask. Spread is their difference divided by midpoint times 10,000. Depth sums price times size separately on each side inside inclusive mid-price bands. Sweeps spend or receive the specified quote amount across best prices first, including a partial final level. Buy cost is `(VWAP / mid - 1) × 10000` and sell cost is `(1 - VWAP / mid) × 10000`. Unfillable sweeps are null in JSON, blank in CSV and a dash on screen.

The score is 100 times the weighted mean of these components. Weights can be zero or positive with a positive total. Unspecified entries retain their defaults.

| Component | Weight | Value |
|---|---:|---|
| spread | 25 | 1 / (1 + spread in bps) |
| depth10 | 25 | Total 10 bps depth / (that depth + $500,000) |
| depth50 | 15 | Total 50 bps depth / (that depth + $2,000,000) |
| sweep | 25 | Mean of 1 / (1 + cost in bps / 5) across both sides and all sizes, with zero for each missing fill |
| balance | 10 | Smaller / larger 50 bps side, or zero when both are empty |

Supported quote currencies are USDT, USDC and USD, valued at par. Coinbase uses USD. Hyperliquid uses USDC spot, mapping BTC, ETH and SOL to UBTC, UETH and USOL. Kraken uses XBT for BTC. Other markets use venue-specific separators and casing. Actual pairs appear in output. Wrapped assets and dollar quotes can diverge. Venues return different numbers of levels at different times, so depth may be a lower bound. Costs exclude fees, latency and subsequent book changes. Scores are a heuristic for the observed snapshot.

## Limit orders in Node

```sh
npx liquidity-score plan --fixture
npx liquidity-score execute --fixture --side buy --price 90000 --size 0.0002
```

Both commands are dry runs. The default template uses the top available venue and same-side best price, sizing roughly $25 down to eight decimal places. Check the actual pair, price tick, minimum and size increment on that venue. Set explicit decimal price and base size for execution. Unsupported increments may cause rejection.

**Live operations can spend funds.** Only `execute --live` and `cancel --live` send private requests. Run a fresh public plan first. Use a protected environment with only the required venue credentials and trading permissions. No credential flags or browser inputs are supported.

| Venue | Environment variables |
|---|---|
| Binance | `BINANCE_API_KEY`, `BINANCE_API_SECRET` |
| OKX | `OKX_API_KEY`, `OKX_API_SECRET`, `OKX_PASSPHRASE` |
| Bybit | `BYBIT_API_KEY`, `BYBIT_API_SECRET` |
| Coinbase | `COINBASE_API_KEY`, `COINBASE_API_SECRET` (CDP key name and private key) |
| Kraken | `KRAKEN_API_KEY`, `KRAKEN_API_SECRET` |
| KuCoin | `KUCOIN_API_KEY`, `KUCOIN_API_SECRET`, `KUCOIN_PASSPHRASE` |
| Bitget | `BITGET_API_KEY`, `BITGET_API_SECRET`, `BITGET_PASSPHRASE` |
| Gate.io | `GATEIO_API_KEY`, `GATEIO_API_SECRET` |
| HTX | `HTX_API_KEY`, `HTX_API_SECRET`, `HTX_ACCOUNT_ID` |
| Hyperliquid | `HYPERLIQUID_PRIVATE_KEY` (see fee notice above) |

Use the exact displayed venue name. Execution re-ranks public books and stops if the top venue has changed. A limit may fill immediately. The following shell templates require your own reviewed values.

```sh
npx liquidity-score plan --symbol BTC/USDT --side buy
npx liquidity-score execute --symbol BTC/USDT --venue "${VENUE:?}" --side buy --price "${LIMIT_PRICE:?}" --size "${BASE_SIZE:?}" --live
npx liquidity-score cancel --ref "${JOURNAL_REF:?}"
npx liquidity-score cancel --ref "${JOURNAL_REF:?}" --live
```

- Hard limits per local journal are **$100 per order, $250 per UTC calendar day, three open orders**. Multiply quantity by the limit price (or the higher observed best bid for a sell) and round up to cents. Caps apply to this pre-trade estimate. Subsequent market moves and fees can change the final amount. Cancellations never refund daily budget.
- The CLI locks `~/.liquidity-score/orders.json` and persists a reservation before submission. An accepted order returns a local `ref`. Cancellation requires that reference, an open journal entry and the same credential identity. Protect this directory and use one home directory for the session. These limits cannot account for activity from other machines or tools.
- Failed or uncertain submissions, fills and unconfirmed cancellations conservatively consume slots. No background reconciliation runs. Before retrying, verify actual status at the exchange. If interrupted, check that no CLI operation is running before clearing a stale `orders.json.lock`. Preserve the history and amounts when reconciling terminal entries.

## SDKs

This project uses the Siebly SDKs because they are easy to use. Typed request and response models catch parameter mistakes, REST clients handle signing and attribution, and WebSocket clients provide reconnect support for streaming integrations. This widget polls REST snapshots.

| Exchange | npm | GitHub |
|---|---|---|
| HTX | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [Source](https://github.com/sieblyio/htx-api) |
| Hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Source](https://github.com/sieblyio/hyperliquid-api) |
| Kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [Source](https://github.com/sieblyio/kraken-api) |
| Binance | [binance](https://www.npmjs.com/package/binance) | [Source](https://github.com/sieblyio/binance) |
| Bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [Source](https://github.com/sieblyio/bitget-api) |
| Bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [Source](https://github.com/sieblyio/bybit-api) |
| Coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [Source](https://github.com/sieblyio/coinbase-api) |
| Gate.io | [gateio-api](https://www.npmjs.com/package/gateio-api) | [Source](https://github.com/sieblyio/gateio-api) |
| KuCoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [Source](https://github.com/sieblyio/kucoin-api) |
| OKX | [okx-api](https://www.npmjs.com/package/okx-api) | [Source](https://github.com/sieblyio/okx-api) |

## Development

```sh
npm ci
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

Offline tests mock SDK transports and generate temporary signing material in memory. The Chrome test uses `CHROME_PATH` or `/usr/bin/google-chrome` and skips if unavailable. Package verification requires `tar` and npm registry access. It checks the archive and smoke-tests a clean install.

`npm run test:live` fails unless explicitly enabled. To check all ten public books with no credentials or orders, use `RUN_LIVE_TESTS=1 npm run test:live`. Regional restrictions, rate limits and outages may prevent a full pass.

[MIT license](LICENSE)
