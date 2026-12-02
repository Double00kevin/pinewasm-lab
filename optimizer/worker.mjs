// Long-lived PineWASM worker. JSON lines on stdin -> JSON lines on stdout.
// Read-only and local: it reads strategy and bar files and runs backtests. No network, no orders.
//
// Requests (one JSON object per line):
//   {id, op:"describe", strategy}
//       -> {id, ok, inputs:[...], strategyInfo:{...}}
//   {id, strategy, bars, inputs?, window?, strategyOverrides?, wantTrades?, wantBuyHold?, wantFullEquity?}
//       strategy: path to a .pine file. bars: path to a bar JSON file.
//       inputs: {"<inputId>": {"Int": 5}} (engine value tags: Int, Float, Bool, String).
//       window: {fromMs, toMs} keeps bars with fromMs <= time < toMs.
//       strategyOverrides: passed to the engine as RunOptions.strategy (e.g. {slippage: 3}).
//       -> {id, ok, metrics, error?}
//   {id, op:"ping"} -> {id, ok:true}
//   {id, op:"forget", bars} -> drop that bar file and its windows from the cache -> {id, ok:true, dropped}
//   {id, op:"mem"} -> {id, ok:true, mem:{rssMB, heapUsedMB, externalMB, arrayBuffersMB}, cachedFiles, cachedWindows}
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = path.join(root, "vendor", "pinewasm");
const { default: init, compile, runProgram } = await import(pathToFileURL(path.join(pkg, "pinewasm.js")).href);
await init({ module_or_path: await readFile(path.join(pkg, "pinewasm_bg.wasm")) });

export const EQUITY_POINTS = 300;
const num = (x) => (typeof x === "bigint" ? Number(x) : x);
const plain = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === "bigint" ? Number(v) : v)));

const programs = new Map(); // abs path -> {program, inputs, strategyInfo}
const barFiles = new Map(); // abs path -> bars (least recently used first)
const windows = new Map();  // abs path|from|to -> sliced bars
const MAX_BAR_FILES = 4;    // backstop: a noise test feeds many files; the caller also sends "forget" after each one

async function getProgram(file) {
  const p = path.resolve(root, file);
  if (programs.has(p)) return programs.get(p);
  const c = compile(await readFile(p, "utf8"));
  const errs = (c.diagnostics ?? []).filter((d) => String(d.severity ?? "error").toLowerCase() === "error");
  if (!c.program || errs.length) throw new Error(`compile failed for ${file}: ${errs.map((d) => d.message).join("; ")}`);
  const entry = { program: c.program, inputs: plain(c.program.inputs), strategyInfo: plain(c.program.metadata?.strategy ?? null) };
  programs.set(p, entry);
  return entry;
}

const COLS = ["open", "high", "low", "close", "volume", "time"];
async function getBars(file, window) {
  const p = path.resolve(root, file);
  if (!barFiles.has(p)) {
    const b = JSON.parse(await readFile(p, "utf8"));
    for (const c of COLS) if (!Array.isArray(b[c]) || b[c].length !== b.close.length) throw new Error(`bad bar file ${file}: column ${c}`);
    while (barFiles.size >= MAX_BAR_FILES) forget(barFiles.keys().next().value);
    barFiles.set(p, b);
  } else { const b = barFiles.get(p); barFiles.delete(p); barFiles.set(p, b); } // mark as recently used
  const bars = barFiles.get(p);
  if (!window) return bars;
  const key = `${p}|${window.fromMs}|${window.toMs}`;
  if (!windows.has(key)) {
    const t = bars.time;
    let i = 0; while (i < t.length && t[i] < window.fromMs) i++;
    let j = i; while (j < t.length && t[j] < window.toMs) j++;
    const out = {}; for (const c of COLS) out[c] = bars[c].slice(i, j); for (const k of ["mintick", "syminfo", "timeframe"]) if (bars[k] !== undefined) out[k] = bars[k]; // keep contract specs (e.g. NQ: mintick 0.25, pointvalue 20) on windows
    if (bars.meta) out.meta = bars.meta;
    if (windows.size > 64) windows.clear();
    windows.set(key, out);
  }
  return windows.get(key);
}

function forget(p) {
  let dropped = barFiles.delete(p) ? 1 : 0;
  for (const k of [...windows.keys()]) if (k.startsWith(p + "|")) { windows.delete(k); dropped++; }
  return dropped;
}

const MB = (x) => +(x / 1048576).toFixed(1);

export function downsampleIdx(n, m = EQUITY_POINTS) {
  if (n <= m) return Array.from({ length: n }, (_, i) => i);
  return Array.from({ length: m }, (_, k) => Math.round((k * (n - 1)) / (m - 1)));
}

export function metricsFrom(s, bars, { wantTrades = false, wantBuyHold = false, wantFullEquity = false } = {}) {
  const trades = num(s.closedTrades), wins = num(s.winTrades);
  const grossProfit = num(s.grossProfit), grossLoss = num(s.grossLoss), netProfit = num(s.netProfit);
  const gl = Math.abs(grossLoss);
  const profitFactor = gl > 0 ? grossProfit / gl : grossProfit > 0 ? null : 0; // null = no losing trades (infinite)
  const eq = Array.from(s.equity, num);
  let peak = -Infinity, ddPct = 0;
  for (const e of eq) { if (e > peak) peak = e; if (peak > 0) ddPct = Math.max(ddPct, ((peak - e) / peak) * 100); }
  const n = bars.close.length;
  const cap = num(s.initialCapital);
  const firstOpen = n ? bars.open[0] : NaN, lastClose = n ? bars.close[n - 1] : NaN;
  const idx = downsampleIdx(eq.length);
  const m = {
    trades, wins, netProfit, grossProfit, grossLoss, profitFactor,
    maxDrawdown: num(s.maxDrawdown), maxDrawdownPct: ddPct,
    avgTrade: trades ? netProfit / trades : 0,
    // expectancy in $ per trade from win rate and average win / loss
    expectancy: trades ? (wins / trades) * (wins ? grossProfit / wins : 0) - ((trades - wins) / trades) * ((trades - wins) ? gl / (trades - wins) : 0) : 0,
    initialCapital: cap,
    buyHoldReturn: n ? (lastClose / firstOpen - 1) * 100 : 0, // percent
    bars: n,
    fromMs: n ? bars.time[0] : null, toMs: n ? bars.time[n - 1] : null,
    equity: idx.map((i) => +eq[i].toFixed(2)),
    equityTime: idx.map((i) => bars.time[i]),
  };
  if (wantFullEquity) { // every bar, for exact risk stats when windows are stitched
    m.equityFull = eq.map((e) => +e.toFixed(2));
    m.timeFull = Array.from(bars.time.slice(0, eq.length));
    if (wantBuyHold) m.buyHoldFull = m.timeFull.map((_, i) => +((cap * bars.close[i]) / firstOpen).toFixed(2));
  }
  if (wantBuyHold) m.buyHoldEquity = idx.map((i) => +((cap * bars.close[i]) / firstOpen).toFixed(2));
  if (wantTrades) m.tradeList = s.trades.map((t) => ({ entryBar: num(t.entryBar), exitBar: num(t.exitBar), entryTime: bars.time[num(t.entryBar)], exitTime: bars.time[num(t.exitBar)], entryPrice: num(t.entryPrice), exitPrice: num(t.exitPrice), qty: num(t.qty), sign: num(t.sign), pnl: num(t.pnl), commission: num(t.commission) }));
  return m;
}

function toInputMap(inputs) {
  const m = new Map();
  for (const [k, v] of Object.entries(inputs ?? {})) m.set(Number(k), v);
  return m;
}

async function handle(req) {
  if (req.op === "ping") return { id: req.id, ok: true };
  if (req.op === "forget") return { id: req.id, ok: true, dropped: forget(path.resolve(root, req.bars)) };
  if (req.op === "mem") {
    const m = process.memoryUsage();
    return { id: req.id, ok: true, mem: { rssMB: MB(m.rss), heapUsedMB: MB(m.heapUsed), externalMB: MB(m.external), arrayBuffersMB: MB(m.arrayBuffers) },
             cachedFiles: barFiles.size, cachedWindows: windows.size };
  }
  const prog = await getProgram(req.strategy);
  if (req.op === "describe") return { id: req.id, ok: true, inputs: prog.inputs, strategyInfo: prog.strategyInfo };
  const bars = await getBars(req.bars, req.window);
  if (!bars.close.length) throw new Error("window has no bars");
  const opts = {};
  if (req.inputs && Object.keys(req.inputs).length) opts.inputs = toInputMap(req.inputs);
  if (req.strategyOverrides) opts.strategy = req.strategyOverrides;
  const t0 = performance.now();
  const r = runProgram(prog.program, bars, opts);
  const ms = performance.now() - t0;
  if (r.runtimeErrors?.length) throw new Error("runtime: " + r.runtimeErrors.map((e) => e.message).join("; "));
  if (!r.strategy) throw new Error("not a strategy (no strategy result)");
  return { id: req.id, ok: true, ms, metrics: metricsFrom(r.strategy, bars, req) };
}

// Only start the stdin loop when run directly (not when imported by a check script).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let chain = Promise.resolve();
  rl.on("line", (line) => {
    if (!line.trim()) return;
    chain = chain.then(async () => {
      let req;
      try { req = JSON.parse(line); } catch (e) { process.stdout.write(JSON.stringify({ id: null, ok: false, error: "bad json" }) + "\n"); return; }
      let out;
      try { out = await handle(req); } catch (e) { out = { id: req.id ?? null, ok: false, error: String(e?.message ?? e) }; }
      process.stdout.write(JSON.stringify(out) + "\n");
    });
  });
  // On stdin close, let Node exit by itself once stdout drains (process.exit could cut off a large reply).
  rl.on("close", () => chain.then(() => { process.exitCode = 0; }));
}
