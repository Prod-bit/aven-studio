// Runs every tests/*.cjs file in sequence and reports failures.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "tests");
const only = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".cjs") && (!only.length || only.some((o) => f.includes(o)))).sort();
const failed = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(dir, f)], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  const ok = r.status === 0;
  console.log(`${ok ? "OK  " : "FAIL"} ${f}`);
  if (!ok) { failed.push(f); process.stderr.write((r.stdout || "") + (r.stderr || "")); }
}
console.log(`\n${files.length - failed.length}/${files.length} tests réussis.`);
process.exit(failed.length ? 1 : 0);
