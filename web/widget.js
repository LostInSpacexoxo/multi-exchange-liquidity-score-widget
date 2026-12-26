import css from "./widget.css";
import { rank } from "../src/markets.ts";
const base = document.currentScript?.src || location.href;
const icons = {
  moon: "M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z",
  refresh: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
  sort: "M8 9l4-4 4 4M8 15l4 4 4-4",
  down: "M6 9l6 6 6-6",
  up: "M6 15l6-6 6 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
};
const icon = (name) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const brands = {
  Binance: [
    "#16191d",
    "#f7bc19",
    "M12 2l6 6-2.5 2.5L12 7l-3.5 3.5L6 8Zm0 20-6-6 2.5-2.5L12 17l3.5-3.5L18 16ZM2 12l2.5-2.5L7 12l-2.5 2.5Zm7.5 0 2.5-2.5 2.5 2.5-2.5 2.5Zm7.5 0 2.5-2.5L22 12l-2.5 2.5Z",
  ],
  OKX: [
    "#08090c",
    "white",
    "M4 4h5v5H4zm11 0h5v5h-5zM9.5 9.5h5v5h-5zM4 15h5v5H4zm11 0h5v5h-5z",
  ],
  Coinbase: [
    "#1653fa",
    "white",
    "M20 10h-4a4.5 4.5 0 1 0 0 4h4a8.3 8.3 0 1 1 0-4",
  ],
  Kraken: [
    "#7044ef",
    "white",
    "M4 13a8 8 0 0 1 16 0v5a1.4 1.4 0 0 1-2.8 0v-4h-1.6v4a1.4 1.4 0 0 1-2.8 0v-4h-1.6v4a1.4 1.4 0 0 1-2.8 0v-4H6.8v4A1.4 1.4 0 0 1 4 18Z",
  ],
  KuCoin: [
    "#05b98e",
    "white",
    "M4 5h3v5l6-6 3 2-6 6 6 6-3 2-6-6v5H4Zm9 7 2-2 2 2-2 2zm4-5 2-2 2 2-2 2zm0 10 2-2 2 2-2 2Z",
  ],
  Bybit: ["#181b21", "#ffb632", "M11 4h3v16h-3zM6 7h3v10H6zm10 0h3v10h-3z"],
  "Gate.io": [
    "#2455fb",
    "white",
    "M20 11H11v3h5a5 5 0 1 1-4-7V4a8 8 0 1 0 8 7M15 4h5v5h-5z",
  ],
  Bitget: [
    "#12d5e5",
    "#101921",
    "M3 9h11l-4-4h5l7 7H3zm18 6H10l4 4H9l-7-6h19z",
  ],
  HTX: [
    "#133478",
    "#42b9ff",
    "M13 2C14 9 4 10 6 17c1 3 3 4 6 4-4-6 7-8 1-19m4 10c0 3-6 6-3 9 5-1 6-6 3-9",
  ],
  Hyperliquid: [
    "#092b2b",
    "#88f7d8",
    "M3 12C3 5 9 3 12 10C15 17 20 1 21 12C21 19 15 21 12 14C9 7 4 23 3 12",
  ],
};
const compact = (n) =>
  "$" +
  Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(n);
const money = (n) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: n < 1 ? 10 : 2,
  });
const columns = [
  "Venue",
  "Score",
  "Mid price",
  "Spread",
  "Depth ±10 bps",
  "Depth ±50 bps",
  "Buy slip",
  "Sell slip",
];
const total = (d) => d.bid + d.ask;
const values = (row, i) => [
  row.venue,
  row.score,
  row.mid,
  row.spreadBps,
  total(row.depth10),
  total(row.depth50),
  row.sweeps[i].buy,
  row.sweeps[i].sell,
];
const template = `
<style>${css}</style>
<section data-column="4" aria-label="Liquidity scorecard">
<header>
 <div class="title"><svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#365bfa"/><path d="M7 25l5-12h5l-5 12zm7 0 7-17h5l-7 17zm7 0 4-10h5l-4 10z" fill="white"/></svg>
 <h2>Liquidity scorecard</h2></div>
 <div class="actions">
 <label>${icon("clock")}<select aria-label="Auto-refresh"><option value="0">Off</option><option value="15">15s</option><option value="30">30s</option><option value="60">60s</option></select>${icon("down")}</label>
 <button class="reload" title="Refresh" aria-label="Refresh">${icon("refresh")}</button>
 <button class="theme" title="Toggle theme" aria-label="Toggle theme"></button>
 </div>
</header>
<div class="controls">
 <div class="market"><b></b><span class="count"></span><span class="badge"></span></div>
 <div class="sweep">Sweep size <div class="choices"></div></div>
</div>
<div class="compact">Compare by <label><select aria-label="Visible metric">${columns
  .slice(2)
  .map((c, i) => `<option value="${i + 4}">${c}</option>`)
  .join("")}</select>${icon("down")}</label></div>
<div class="scroll"><table aria-label="Liquidity rankings"><thead><tr><th>#</th>${columns.map((c, i) => `<th><button data-sort="${i}">${c}<span></span></button></th>`).join("")}</tr></thead><tbody></tbody></table></div>
<p role="status">Loading books…</p>
<footer><span class="legend"><i></i> Bid depth <i></i> Ask depth</span><details><summary>How scores work</summary><article></article></details><time></time></footer>
</section>`;
class LiquidityScore extends HTMLElement {
  #data;
  #index = 0;
  #sort = 1;
  #direction = -1;
  #timer;
  #abort;
  #find = (selector) => this.shadowRoot.querySelector(selector);
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = template;
    const $ = this.#find;
    $(".reload").onclick = () => this.refresh();
    $(".theme").onclick = () => this.#theme(!this.classList.contains("night"));
    $("select").onchange = () => this.#schedule();
    $(".compact select").onchange = (e) => {
      $("section").dataset.column = e.target.value;
      if (this.#sort > 1) {
        this.#sort = 1;
        this.#direction = -1;
        this.#rows();
      }
    };
    for (const btn of this.shadowRoot.querySelectorAll("[data-sort]")) {
      btn.onclick = () => {
        const key = Number(btn.dataset.sort);
        this.#direction =
          this.#sort === key
            ? -this.#direction
            : [0, 3, 6, 7].includes(key)
              ? 1
              : -1;
        this.#sort = key;
        this.#rows();
      };
    }
  }
  connectedCallback() {
    const theme = this.getAttribute("theme");
    this.#theme(
      theme === "dark" ||
        (theme !== "light" &&
          matchMedia("(prefers-color-scheme: dark)").matches),
    );
    const interval = this.getAttribute("refresh") ?? "30";
    this.#find("select").value = ["15", "30", "60"].includes(interval)
      ? interval
      : "0";
    this.refresh();
  }
  disconnectedCallback() {
    clearTimeout(this.#timer);
    this.#abort?.abort();
  }
  #theme(dark) {
    this.classList.toggle("night", dark);
    this.setAttribute("theme", dark ? "dark" : "light");
    this.#find(".theme").innerHTML = icon(dark ? "sun" : "moon");
  }
  #schedule() {
    clearTimeout(this.#timer);
    const seconds = Number(this.#find("select").value);
    if (seconds && this.isConnected)
      this.#timer = setTimeout(() => this.refresh(), seconds * 1000);
  }
  async refresh() {
    clearTimeout(this.#timer);
    this.#abort?.abort();
    const controller = (this.#abort = new AbortController());
    const $ = this.#find;
    $(".reload").disabled = true;
    try {
      let data;
      if (this.hasAttribute("fixture"))
        data = await rank({
          fixture: true,
          symbol: this.getAttribute("symbol") ?? undefined,
        });
      else {
        const url = this.getAttribute("endpoint") || new URL("api/score", base);
        const response = await fetch(url, {
          credentials: "omit",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(20000),
          ]),
        });
        if (!response.ok) throw Error();
        data = await response.json();
      }
      if (controller.signal.aborted) return;
      if (!this.#data || this.#index >= data.notionals.length)
        this.#index = data.notionals.length - 1;
      this.#data = data;
      $("b").textContent = data.symbol;
      $(".count").textContent = data.rows.length + " venues";
      $(".badge").textContent = data.fixture ? "Demo data" : "Live";
      $(".badge").classList.toggle("demo", data.fixture);
      $(".choices").replaceChildren(
        ...data.notionals.map((n, i) => {
          const btn = document.createElement("button");
          btn.textContent = compact(n);
          btn.onclick = () => {
            this.#index = i;
            this.#rows();
          };
          return btn;
        }),
      );
      this.#rows();
      $("p").textContent = data.errors.length
        ? "Unavailable · " + data.errors.map((e) => e.venue).join(", ")
        : "";
      $("time").textContent =
        "Updated " + new Date(data.asOf).toLocaleTimeString("en-GB");
      $("article").textContent =
        "Scores combine spread, two-sided depth, sweep costs and balance. Relative weights are " +
        Object.entries(data.weights)
          .map(([k, v]) => k + " " + v)
          .join(", ") +
        ". The selector shows mid-relative buy and sell slippage in bps. All sweep sizes count toward the score. A dash means insufficient depth. Depth totals reflect visible levels only. USD stablecoins are valued at par. " +
        data.rows
          .filter((r) => r.pair !== data.symbol)
          .map((r) => r.venue + " uses " + r.pair + ".")
          .join(" ");
    } catch {
      if (controller.signal.aborted) return;
      $("p").textContent = this.#data
        ? "Refresh failed. Showing the last snapshot."
        : "Books unavailable. Check the proxy or try again.";
      $(".badge").textContent = "Offline";
      $(".badge").classList.add("demo");
    } finally {
      if (!controller.signal.aborted) {
        $(".reload").disabled = false;
        this.#schedule();
      }
    }
  }
  #rows() {
    if (!this.#data) return;
    const $ = this.#find;
    Array.from($(".choices").children).forEach((btn, i) =>
      btn.setAttribute("aria-pressed", String(i === this.#index)),
    );
    this.shadowRoot.querySelectorAll("[data-sort]").forEach((btn, i) => {
      const active = i === this.#sort;
      btn.parentElement.setAttribute(
        "aria-sort",
        active ? (this.#direction === 1 ? "ascending" : "descending") : "none",
      );
      btn.querySelector("span").innerHTML = icon(
        active ? (this.#direction === 1 ? "up" : "down") : "sort",
      );
    });
    const rows = this.#data.rows.toSorted((a, b) => {
      const x = values(a, this.#index)[this.#sort],
        y = values(b, this.#index)[this.#sort];
      if (x === null || y === null)
        return Number(x === null) - Number(y === null);
      return (
        this.#direction * (typeof x === "string" ? x.localeCompare(y) : x - y)
      );
    });
    $("tbody").replaceChildren(
      ...rows.map((row) => {
        const tr = document.createElement("tr");
        const cells = Array.from({ length: 9 }, () => tr.insertCell());
        cells[0].textContent = this.#data.rows.indexOf(row) + 1;
        const brand = Object.hasOwn(brands, row.venue)
          ? brands[row.venue]
          : null;
        const name = document.createElement("div");
        name.className = "brand";
        if (brand)
          name.innerHTML = `<svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="${brand[0]}" rx="7"/><path d="${brand[2]}" fill="${brand[1]}"/></svg>`;
        name.append(row.venue);
        name.title = row.pair;
        cells[1].append(name);
        function bar(cell, pct) {
          const track = document.createElement("div");
          track.className = "track";
          const fill = document.createElement("div");
          fill.style.width = pct + "%";
          track.append(fill);
          cell.append(track);
        }
        cells[2].textContent = row.score.toFixed(1);
        bar(cells[2], row.score);
        cells[3].textContent = money(row.mid);
        cells[4].textContent = row.spreadBps.toFixed(2) + " bps";
        for (const [j, d] of [row.depth10, row.depth50].entries()) {
          const cell = cells[5 + j];
          cell.textContent = compact(total(d));
          cell.title =
            "Bid " +
            money(d.bid) +
            " · Ask " +
            money(d.ask) +
            " · Balance " +
            (row.balance * 100).toFixed(1) +
            "%";
          if (total(d)) bar(cell, (100 * d.bid) / total(d));
        }
        const sweep = row.sweeps[this.#index];
        for (const [j, n] of [sweep.buy, sweep.sell].entries())
          cells[7 + j].textContent = n === null ? "—" : n.toFixed(2) + " bps";
        return tr;
      }),
    );
  }
}
if (!customElements.get("liquidity-score"))
  customElements.define("liquidity-score", LiquidityScore);
window.mountLiquidityScore = (target, options = {}) => {
  const el = document.createElement("liquidity-score");
  for (const key of ["theme", "fixture", "symbol", "endpoint", "refresh"])
    if (options[key] != null && options[key] !== false)
      el.setAttribute(key, options[key]);
  target.append(el);
  return el;
};
