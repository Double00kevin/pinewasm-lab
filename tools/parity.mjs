// Parity check: run a strategy in PineWASM on a bar window and list its trades
// (New York time), optionally comparing against TradingView trades.
// Usage: node tools/parity.mjs <strategy.pine> <bars.json> <fromYYYY-MM-DD> <toYYYY-MM-DD> [tvTrades.json]
// tvTrades.json: [{entryTime, exitTime, entryPrice, exitPrice, pnl}] with ISO or ms times.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = path.join(root, "vendor", "pinewasm");
const { default: init, compile, runProgram } = await import(new URL("file:///" + path.join(pkg, "pinewasm.js").replace(/\\/g, "/")).href);
await init({ module_or_path: await readFile(path.join(pkg, "pinewasm_bg.wasm")) });
const [stratFile, barsFile, from, to, tvFile] = process.argv.slice(2);
const all = JSON.parse(await readFile(barsFile, "utf8"));
const NY = "America/New_York";
const day = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: NY });
const hm = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: NY, hour: "2-digit", minute: "2-digit" });
const idx = all.time.map((t, i) => [t, i]).filter(([t]) => day(t) >= from && day(t) <= to).map(([, i]) => i);
const pick = (c) => idx.map((i) => all[c][i]);
const bars = { open: pick("open"), high: pick("high"), low: pick("low"), close: pick("close"), volume: pick("volume"), time: pick("time") };
for (const k of ["mintick", "syminfo", "timeframe"]) if (all[k] !== undefined) bars[k] = all[k];  // keep contract specs (futures)
const c = compile(await readFile(stratFile, "utf8"));
if (!c.program) { console.log(JSON.stringify(c.diagnostics)); process.exit(1); }
const r = runProgram(c.program, bars);
const n = (x) => (typeof x === "bigint" ? Number(x) : x);
const mine = r.strategy.trades.map((t) => ({
  entry: `${day(bars.time[n(t.entryBar)])} ${hm(bars.time[n(t.entryBar)])}`, exit: `${hm(bars.time[n(t.exitBar)])}`,
  entryPx: +n(t.entryPrice).toFixed(2), exitPx: +n(t.exitPrice).toFixed(2), pnl: +n(t.pnl).toFixed(2), exitId: t.exitId ?? "close_all",
}));
const s = r.strategy;
console.log(`PineWASM ${path.basename(stratFile)} on ${path.basename(barsFile)} ${from}..${to}: bars ${bars.time.length}, trades ${n(s.closedTrades)}, net ${n(s.netProfit).toFixed(2)}, PF ${(n(s.grossProfit) / Math.abs(n(s.grossLoss) || 1)).toFixed(3)}`);
if (!tvFile) { console.table(mine); process.exit(0); }
const tv = JSON.parse(await readFile(tvFile, "utf8")).map((t) => {
  const e = typeof t.entryTime === "number" ? t.entryTime : Date.parse(t.entryTime);
  const x = typeof t.exitTime === "number" ? t.exitTime : Date.parse(t.exitTime);
  return { entry: `${day(e)} ${hm(e)}`, exit: hm(x), entryPx: +(+t.entryPrice).toFixed(2), exitPx: +(+t.exitPrice).toFixed(2), pnl: +(+t.pnl).toFixed(2) };
});
const tvBy = new Map(tv.map((t) => [t.entry, t])); let same = 0; const diffs = [];
for (const m of mine) { const t = tvBy.get(m.entry); if (t && t.exit === m.exit && Math.abs(t.entryPx - m.entryPx) <= 0.02 && Math.abs(t.exitPx - m.exitPx) <= 0.02) same++; else diffs.push({ pinewasm: m, tradingview: t ?? null }); }
for (const t of tv) if (!mine.find((m) => m.entry === t.entry)) diffs.push({ pinewasm: null, tradingview: t });
console.log(`TradingView trades ${tv.length}; matching (same entry bar, exit bar, prices within 2c): ${same}/${Math.max(tv.length, mine.length)}`);
if (diffs.length) console.log(JSON.stringify(diffs, null, 1));
