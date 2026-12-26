import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { score, type Options } from "./index.js";

export function preview(options: Options = {}) {
  const html = readFileSync(new URL("./widget/index.html", import.meta.url));
  const js = readFileSync(new URL("./widget/widget.js", import.meta.url));
  let cache: ReturnType<typeof score> | undefined;
  let expires = 0;
  function snapshot() {
    if (!cache || Date.now() > expires) {
      expires = Infinity;
      cache = score(options).finally(() => {
        expires = Date.now() + 5000;
      });
    }
    return cache;
  }
  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET" }).end();
      return;
    }
    const path = req.url?.split("?")[0];
    if (path === "/" || path === "/index.html") {
      res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(html);
    } else if (path === "/widget.js") {
      res
        .writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" })
        .end(js);
    } else if (path === "/api/score") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Content-Type", "application/json");
      try {
        const result = await snapshot();
        res
          .writeHead(result.rows.length ? 200 : 503)
          .end(JSON.stringify(result));
      } catch {
        res
          .writeHead(400)
          .end(JSON.stringify({ error: "Invalid configuration" }));
      }
    } else res.writeHead(404).end();
  });
}
