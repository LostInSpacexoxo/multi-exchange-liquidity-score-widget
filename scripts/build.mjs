import { execFileSync } from "node:child_process";
import { mkdir, copyFile, rm, chmod } from "node:fs/promises";
import { build } from "esbuild-wasm";
await rm("dist", { recursive: true, force: true });
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc"], {
  stdio: "inherit",
});
await chmod("dist/cli.js", 0o755);
await mkdir("dist/widget");
await copyFile("web/index.html", "dist/widget/index.html");
await build({
  entryPoints: ["web/widget.js"],
  outfile: "dist/widget/widget.js",
  bundle: true,
  format: "iife",
  loader: { ".css": "text" },
  target: "es2022",
  minify: true,
});
