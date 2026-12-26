/* global document, window */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { preview } from "../dist/server.js";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

function cli(...args) {
  return spawnSync(process.execPath, ["dist/cli.js", ...args], {
    env: {},
    encoding: "utf8",
    timeout: 10000,
  });
}
test("table, CSV and JSON output", () => {
  const table = cli("score", "--fixture", "--notionals", "12000");
  assert.equal(table.status, 0);
  const lines = table.stdout.trim().split("\n");
  assert.match(lines[0], /Fixture/);
  assert.match(lines[1], /Sell12000_bps/);
  assert.equal(new Set(lines.slice(1).map((l) => l.length)).size, 1);
  const csv = cli("score", "--fixture", "--format", "csv")
    .stdout.trim()
    .split("\n");
  assert.equal(csv.length, 11);
  assert.ok(csv.every((l) => l.split(",").length === 17));
  const data = JSON.parse(
    cli(
      "score",
      "--fixture",
      "--format",
      "json",
      "--symbol",
      "eth/usdt",
      "--weights",
      '{"balance":0}',
    ).stdout,
  );
  assert.equal(data.symbol, "ETH/USDT");
  assert.equal(data.weights.balance, 0);
  assert.equal(data.rows.length, 10);
});
test("CLI rejects secrets, fixtures with live, missing credentials and duplicate flags", () => {
  const marker = randomBytes(16).toString("hex");
  for (const args of [
    ["--fixture", "--api-key", marker],
    ["--fixture", "--live"],
    [
      "--live",
      "--venue",
      "Binance",
      "--side",
      "buy",
      "--price",
      "1",
      "--size",
      "1",
    ],
    ["--live", "--live"],
  ]) {
    const result = cli("execute", ...args);
    assert.equal(result.status, 1);
    assert.ok(!(result.stdout + result.stderr).includes(marker));
    if (args.includes("--live")) assert.match(result.stderr, /SIEBLY.*0.1%/);
  }
  assert.equal(JSON.parse(cli("execute", "--fixture").stdout).dryRun, true);
});
async function start(t) {
  const server = preview({ fixture: true }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}
test("proxy shares snapshots, serves only allowlisted public resources", async (t) => {
  const url = await start(t);
  const r = await fetch(url + "/api/score");
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  const data = await r.json();
  assert.equal(data.fixture, true);
  assert.equal(data.rows.length, 10);
  assert.deepEqual(await (await fetch(url + "/api/score")).json(), data);
  assert.equal((await fetch(url + "/execute")).status, 404);
  assert.equal(
    (await fetch(url + "/api/score", { method: "POST" })).status,
    405,
  );
  assert.equal((await fetch(url + "/trading.js")).status, 404);
  assert.doesNotMatch(
    await (await fetch(url + "/widget.js")).text(),
    /apiKey|apiSecret|PRIVATE_KEY|submitOrder|node:fs|process\.env/,
  );
});
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";
test(
  "browser embeds, sorting, theme, sweep controls, mobile and offline mode",
  { skip: !existsSync(chrome), timeout: 20000 },
  async (t) => {
    const url = await start(t);
    const browser = await chromium.launch({
      executablePath: chrome,
      args: ["--disable-background-networking"],
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ colorScheme: "light" });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let requests = 0;
    await page.route("**/*", (route) => {
      const target = route.request().url();
      if (target.endsWith("/api/score")) requests++;
      return target.startsWith(url + "/") ? route.continue() : route.abort();
    });
    await page.goto(url);
    await page.locator("tbody tr").last().waitFor();
    const first = page.locator("tbody tr").first();
    const previous = await first.locator("td").last().textContent();
    await page.getByText("$10K", { exact: true }).click();
    assert.notEqual(await first.locator("td").last().textContent(), previous);
    await page.locator('[data-sort="1"]').click();
    assert.match(await first.textContent(), /Hyperliquid/);
    await page.getByLabel("Toggle theme").click();
    assert.equal(
      await page.locator("liquidity-score").getAttribute("theme"),
      "dark",
    );
    await page.setViewportSize({ width: 390, height: 850 });
    await page.getByLabel("Visible metric").selectOption("9");
    assert.equal(await first.locator("td:visible").count(), 4);
    assert.ok(await first.locator("td").last().isVisible());
    await page.getByLabel("Refresh", { exact: true }).click();
    await page.waitForFunction(
      () =>
        !document
          .querySelector("liquidity-score")
          .shadowRoot.querySelector(".reload").disabled,
    );
    assert.equal(requests, 2);
    await page.setContent(
      `<script src="${url}/widget.js"></script><iframe src="${url}/?fixture"></iframe>`,
    );
    await page.evaluate(() => {
      window.mountLiquidityScore(document.body, {
        fixture: true,
        theme: "dark",
      });
    });
    await page.frameLocator("iframe").locator("tbody tr").last().waitFor();
    assert.equal(await page.locator("tbody tr").count(), 10);
    assert.equal(requests, 2);
    assert.deepEqual(errors, []);
  },
);
