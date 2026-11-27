// Smoke test: compile every strategy in ../strategies, run it on a bar file,
// then run a small settings sweep on the first one. Read-only, local only.
// Usage: node scripts/smoke.mjs [bars.json]
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = path.join(root, "vendor", "pinewasm");
const { default: init, compile, runProgram } = await import(
  new URL("file:///" + path.join(pkg, "pinewasm.js").replace(/\\/g, "/")).href
);
await init({ module_or_path: await readFile(path.join(pkg, "pinewasm_bg.wasm")) });

const barsFile = process.argv[2] ?? path.join(root, "data", "synthetic_5m.json") // pass data/QQQ_5m_rth_dev.json for real bars;
const bars = JSON.parse(await readFile(barsFile, "utf8"));
console.log(`bars: ${bars.close.length} from ${barsFile}`);

const num = (x) => (typeof x === "bigint" ? Number(x) : x);
const report = (s) => ({
  trades: num(s.closedTrades), wins: num(s.winTrades),
  net: +num(s.netProfit).toFixed(2), maxDD: +num(s.maxDrawdown).toFixed(2),
  pf: num(s.grossLoss) ? +(num(s.grossProfit) / Math.abs(num(s.grossLoss))).toFixed(2) : null,
});

let ok = true;
const stratDir = path.join(root, "strategies");
const files = (await readdir(stratDir)).filter((f) => f.endsWith(".pine")).sort();
const compiled = {};
for (const f of files) {
  const c = compile(await readFile(path.join(stratDir, f), "utf8"));
  const errs = (c.diagnostics ?? []).filter((d) => (d.severity ?? "error").toString().toLowerCase().includes("error"));
  if (errs.length || !c.program) { ok = false; console.log(`FAIL compile ${f}:`, JSON.stringify(c.diagnostics, (k, v) => typeof v === "bigint" ? Number(v) : v)); continue; }
  const r = runProgram(c.program, bars);
  if (r.runtimeErrors?.length) { ok = false; console.log(`FAIL run ${f}:`, JSON.stringify(r.runtimeErrors)); continue; }
  compiled[f] = c.program;
  console.log(`OK ${f}  inputs=[${c.program.inputs.map((i) => `${i.id}:${i.title}`).join(", ")}]  default ->`, report(r.strategy), `${r.runMs?.toFixed?.(1) ?? r.runMs} ms`);
}

if (compiled["orb.pine"]) {
  const t0 = performance.now(); const rows = [];
  for (const orMin of [5, 10, 15, 30]) for (const rr of [1, 1.5, 2, 3]) {
    const r = runProgram(compiled["orb.pine"], bars, { inputs: new Map([[0, { Int: orMin }], [1, { Float: rr }]]) });
    rows.push({ orMin, rr, ...report(r.strategy) });
  }
  console.log(`sweep orb.pine: ${rows.length} runs in ${(performance.now() - t0).toFixed(0)} ms`);
  console.table(rows);
}
console.log(ok ? "SMOKE PASS" : "SMOKE FAIL");
process.exit(ok ? 0 : 1);
