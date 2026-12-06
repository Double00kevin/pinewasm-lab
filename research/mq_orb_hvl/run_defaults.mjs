// Run each ORB x HVL strategy once with its default settings and dump the trade list. Read-only, local only.
// Usage: node research/mq_orb_hvl/run_defaults.mjs data/NQ_5m_dev.json <out_dir>
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const pkg = path.join(root, "vendor", "pinewasm");
const { default: init, compile, runProgram } = await import(pathToFileURL(path.join(pkg, "pinewasm.js")).href);
await init({ module_or_path: await readFile(path.join(pkg, "pinewasm_bg.wasm")) });
const plain = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === "bigint" ? Number(v) : v)));

const bars = JSON.parse(await readFile(process.argv[2], "utf8"));
const out = process.argv[3];
await mkdir(out, { recursive: true });
const result = {};
for (const f of ["orb_hvl_all", "orb_hvl_all_flat", "orb_hvl_above", "orb_hvl_below"]) {
  const c = compile(await readFile(path.join(root, "strategies", "futures", "orb_hvl", f + ".pine"), "utf8"));
  if (!c.program) { console.log("compile failed", f, JSON.stringify(plain(c.diagnostics))); process.exit(1); }
  const r = runProgram(c.program, bars);
  if (r.runtimeErrors?.length) { console.log("run failed", f, JSON.stringify(plain(r.runtimeErrors))); process.exit(1); }
  const s = plain(r.strategy);
  const trades = s.trades.map((t) => ({ ...t, entryTime: bars.time[t.entryBar], exitTime: bars.time[t.exitBar] }));
  result[f] = { netProfit: s.netProfit, grossProfit: s.grossProfit, grossLoss: s.grossLoss, closedTrades: s.closedTrades, winTrades: s.winTrades, maxDrawdown: s.maxDrawdown, trades };
  console.log(f, s.closedTrades, "trades, net", s.netProfit.toFixed(0), "keys:", Object.keys(s.trades[0] ?? {}).join(","));
}
await writeFile(path.join(out, "default_trades.json"), JSON.stringify(result));
