// Acceptance check 2: worker metrics must equal a direct runProgram call (the smoke.mjs path) exactly.
// Usage: node scripts/check_worker.mjs [bars.json] [strategy.pine]
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const barsFile = process.argv[2] ?? "data/synthetic_5m.json";
const stratFile = process.argv[3] ?? "strategies/orb.pine";

// Direct path, exactly as smoke.mjs does it.
const pkg = path.join(root, "vendor", "pinewasm");
const { default: init, compile, runProgram } = await import(pathToFileURL(path.join(pkg, "pinewasm.js")).href);
await init({ module_or_path: await readFile(path.join(pkg, "pinewasm_bg.wasm")) });
const bars = JSON.parse(await readFile(path.resolve(root, barsFile), "utf8"));
const c = compile(await readFile(path.resolve(root, stratFile), "utf8"));
const s = runProgram(c.program, bars).strategy;
const num = (x) => (typeof x === "bigint" ? Number(x) : x);
const direct = { trades: num(s.closedTrades), wins: num(s.winTrades), netProfit: num(s.netProfit), grossProfit: num(s.grossProfit), grossLoss: num(s.grossLoss), maxDrawdown: num(s.maxDrawdown) };

// Worker path.
const w = spawn(process.execPath, [path.join(root, "optimizer", "worker.mjs")], { stdio: ["pipe", "pipe", "inherit"] });
const rl = createInterface({ input: w.stdout });
const reply = new Promise((res) => rl.once("line", (l) => res(JSON.parse(l))));
w.stdin.write(JSON.stringify({ id: 1, strategy: stratFile, bars: barsFile }) + "\n");
const r = await reply; w.stdin.end();
if (!r.ok) { console.log("FAIL worker error:", r.error); process.exit(1); }
const m = r.metrics;
const worker = { trades: m.trades, wins: m.wins, netProfit: m.netProfit, grossProfit: m.grossProfit, grossLoss: m.grossLoss, maxDrawdown: m.maxDrawdown };

let ok = true;
for (const k of Object.keys(direct)) {
  const same = Object.is(direct[k], worker[k]);
  ok &&= same;
  console.log(`${same ? "same" : "DIFF"}  ${k.padEnd(12)} direct=${direct[k]}  worker=${worker[k]}`);
}
const pfDirect = direct.grossLoss ? +(direct.grossProfit / Math.abs(direct.grossLoss)).toFixed(2) : null;
const pfWorker = m.profitFactor === null ? null : +m.profitFactor.toFixed(2);
ok &&= pfDirect === pfWorker;
console.log(`${pfDirect === pfWorker ? "same" : "DIFF"}  profitFactor direct=${pfDirect}  worker=${pfWorker} (2 dp, as smoke.mjs prints it)`);
console.log(ok ? "WORKER PARITY PASS" : "WORKER PARITY FAIL");
process.exit(ok ? 0 : 1);
