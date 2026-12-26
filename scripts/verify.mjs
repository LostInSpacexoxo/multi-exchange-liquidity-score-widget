import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(), "score-package-"));
const run = (bin, args, cwd = root) =>
  execFileSync(bin, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
try {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const name = manifest.name;
  run("npm", ["pack", "--pack-destination", root, "--silent"], process.cwd());
  const tarball = join(root, name + "-" + manifest.version + ".tgz");
  const files = run("tar", ["-tzf", tarball]).trim().split("\n");
  const allowed =
    /^package\/(?:README\.md|LICENSE|package\.json|dist\/(?:(?:index|books|scoring|markets|cli|server|format|orders|trading)\.(?:d\.ts|js)|widget\/(?:index\.html|widget\.js)))$/;
  const forbidden =
    /\/workspace|\/home\/box|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|npm_)[\w-]{25,}|AKIA[A-Z\d]{16}|\b(?:api[_-]?(?:secret|key)|private[_-]?key|password|token)["']?\s*[:=]\s*["'][^"'\n]{8,}["']|_authToken\s*=|0x[a-f0-9]{64}/i;
  for (const file of files) {
    assert.ok(allowed.test(file), "Unexpected tarball entry");
    const content = run("tar", ["-xOzf", tarball, file]);
    assert.ok(!forbidden.test(content), "Sensitive or local data in " + file);
  }
  for (const path of [
    "dist/cli.js",
    "dist/index.js",
    "dist/index.d.ts",
    "dist/widget/index.html",
    "dist/widget/widget.js",
    "LICENSE",
    "README.md",
  ])
    assert.ok(files.includes("package/" + path), "Missing " + path);
  writeFileSync(join(root, "package.json"), '{"private":true}');
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-fund",
    "--no-audit",
    tarball,
  ]);
  assert.match(
    run(join(root, "node_modules", ".bin", "liquidity-score"), ["--help"]),
    /liquidity-score 0\.1\.0/,
  );
  run(process.execPath, [
    "--input-type=module",
    "-e",
    `import {score} from '${name}'; if((await score({fixture:true})).rows.length!==10)process.exit(1)`,
  ]);
  console.log(
    "Verified " +
      files.length +
      " packed files, clean install, CLI help and ESM fixture.",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
