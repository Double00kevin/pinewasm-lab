// Dashboard server. Local only: binds 127.0.0.1, serves fixed routes, no packages, no outbound calls.
//
//   node dashboard/serve.mjs --study NAME [--runs-dir runs] [--port 8765]   view one study (read-only)
//   node dashboard/serve.mjs --app [--port 8765]                            pick studies, start and stop runs
//
// App mode can start `uv run python -m optimizer search|walkforward` on dev or forward bar files only.
// It never offers a holdout file and never runs `--final`. One run at a time.
import http from "node:http";
import { spawn } from "node:child_process";
import { readFile, readdir, stat, lstat, open, writeFile, rename, mkdir } from "node:fs/promises";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HOST = "127.0.0.1"; // never 0.0.0.0
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const IS_WIN = process.platform === "win32";

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : dflt;
}
const appMode = process.argv.includes("--app");
const fixedStudy = arg("study");
if (!appMode && (!fixedStudy || !/^[A-Za-z0-9_.-]+$/.test(fixedStudy))) {
  console.error("usage: node dashboard/serve.mjs --study NAME [--runs-dir runs] [--port 8765]\n       node dashboard/serve.mjs --app [--port 8765]");
  process.exit(2);
}
const runsDir = path.resolve(root, arg("runs-dir", "runs"));
const dataDir = path.join(root, "data");
const strategiesDir = path.join(root, "strategies");
const port = Number(arg("port", "8765"));
if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error("bad --port"); process.exit(2); }

const STUDY_RE = /^[a-z0-9_-]{1,64}$/;
const LIMITS = { trials: { min: 50, max: 20000 }, minTrades: { min: 1, max: 500 }, months: { min: 1, max: 12 }, noiseRuns: { min: 39, max: 999, off: 0, default: 99 } };
const MAX_BODY = 10 * 1024;
const LOG_LINES = 200;

const studyFiles = (dir) => ({
  study: path.join(dir, "study.json"),
  trials: path.join(dir, "trials.jsonl"),
  wfTrials: path.join(dir, "wf_trials.jsonl"),
  walkforward: path.join(dir, "walkforward.json"),
  final: path.join(dir, "final.json"),
  stopped: path.join(dir, "stopped.json"),
});

class HttpError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}

// ---------- trials tail (incremental; only complete lines are parsed) ----------
// One tail per study, a few kept in memory. One read at a time per tail, so no line is appended twice.
const tails = new Map();
function tailFor(file) {
  let t = tails.get(file);
  if (!t) {
    t = { file, offset: 0, rest: "", trials: [], inflight: null };
    tails.set(file, t);
    if (tails.size > 4) tails.delete(tails.keys().next().value); // drop the oldest
  }
  return t;
}
function readTrials(file) {
  const t = tailFor(file);
  if (!t.inflight) t.inflight = readTrialsOnce(t).finally(() => { t.inflight = null; });
  return t.inflight;
}
async function readTrialsOnce(t) {
  let st;
  try { st = await stat(t.file); } catch { return t.trials; }
  if (st.size < t.offset) Object.assign(t, { offset: 0, rest: "", trials: [] }); // file replaced
  if (st.size === t.offset) return t.trials;
  const fh = await open(t.file, "r");
  try {
    const buf = Buffer.alloc(st.size - t.offset);
    await fh.read(buf, 0, buf.length, t.offset);
    t.offset = st.size;
    const text = t.rest + buf.toString("utf8");
    const lines = text.split("\n");
    t.rest = lines.pop();
    for (const l of lines) if (l.trim()) { try { t.trials.push(JSON.parse(l)); } catch { /* skip a bad line */ } }
  } finally { await fh.close(); }
  return t.trials;
}

// Count complete lines of a growing file without parsing it.
// Reads of one file are chained, so concurrent polls never count the same bytes twice.
const counters = new Map();
function countLines(file) {
  let c = counters.get(file);
  if (!c) { c = { offset: 0, count: 0, chain: Promise.resolve() }; counters.set(file, c); }
  const next = c.chain.then(() => countLinesOnce(file, c));
  c.chain = next.catch(() => {});
  return next;
}
async function countLinesOnce(file, c) {
  let st;
  try { st = await stat(file); } catch { return 0; }
  if (st.size < c.offset) Object.assign(c, { offset: 0, count: 0 });
  if (st.size > c.offset) {
    const fh = await open(file, "r");
    try {
      const buf = Buffer.alloc(st.size - c.offset);
      await fh.read(buf, 0, buf.length, c.offset);
      c.offset = st.size;
      for (let i = 0; i < buf.length; i++) if (buf[i] === 10) c.count++;
    } finally { await fh.close(); }
  }
  return c.count;
}

// ---------- helpers ----------
const SECURITY = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
};

function send(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}
async function sendFile(res, file, type) {
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    res.end(body);
  } catch {
    send(res, 404, { error: "not found" });
  }
}
async function readJSON(file) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; }
}
async function writeJSON(file, obj) {
  const tmp = file + ".tmp";
  await writeFile(tmp, JSON.stringify(obj, null, 2) + "\n", "utf8");
  await rename(tmp, file);
}
async function isDir(p) { try { return (await stat(p)).isDirectory(); } catch { return false; } }
const posix = (p) => p.split(path.sep).join("/");

// Which study a GET is about. --study mode: always the fixed one, as before. App mode: ?study=NAME, validated.
async function studyDirFor(url) {
  if (!appMode) return { name: fixedStudy, dir: path.join(runsDir, fixedStudy) };
  const name = url.searchParams.get("study") ?? "";
  if (!STUDY_RE.test(name)) throw new HttpError(400, "Study name must be 1-64 characters: a-z, 0-9, _ or -.");
  const dir = path.join(runsDir, name);
  if (name === "parity" || !(await isDir(dir))) throw new HttpError(404, `No study named '${name}'.`);
  return { name, dir };
}

// ---------- what the New run form may offer ----------
const FUTURES_ROOTS = new Set(["NQ", "MNQ", "ES", "MES", "YM", "MYM", "RTY", "M2K", "CL", "MCL", "GC", "MGC", "SI", "ZB", "ZN", "6E"]);
function barsLabel(file) {
  const base = file.replace(/\.json$/i, "");
  const parts = base.split("_");
  const kind = parts.pop(); // dev | forward
  const sym = parts.shift() ?? base;
  const bits = [];
  for (const p of parts) {
    const m = /^(\d+)([mhd])$/i.exec(p);
    if (m) bits.push(`${m[1]}-${{ m: "min", h: "hour", d: "day" }[m[2].toLowerCase()]}`);
    else if (p.toLowerCase() === "rth") bits.push("regular hours");
    else bits.push(p);
  }
  const what = FUTURES_ROOTS.has(sym.toUpperCase()) ? `${sym} futures` : sym;
  const set = kind === "dev" ? "tuning set" : "new data, not tuned on yet";
  return `${[what, ...bits].join(", ")} (${set})`;
}
function strategyLabel(rel) {
  const p = rel.replace(/^strategies\//, "").replace(/\.pine$/, "");
  const futures = p.startsWith("futures/");
  const ACRO = new Set(["orb", "ema", "atr", "vwap", "rsi", "macd", "sma"]);
  const name = p.replace(/^futures\//, "").split(/[_-]+/).map((w) => (ACRO.has(w) ? w.toUpperCase() : w)).join(" ");
  return `${name} (${futures ? "futures, 1 contract" : "stocks"})`;
}
async function walkPine(dir, out = []) {
  let ents;
  try { ents = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walkPine(p, out);
    else if (e.isFile() && e.name.endsWith(".pine")) out.push(posix(path.relative(root, p)));
  }
  return out;
}
async function listOptions() {
  const strategies = (await walkPine(strategiesDir)).sort().map((p) => ({ path: p, label: strategyLabel(p) }));
  const bars = [];
  let names = [];
  try { names = await readdir(dataDir); } catch { /* no data folder */ }
  for (const n of names.sort()) {
    if (!/^[A-Za-z0-9._-]+_(dev|forward)\.json$/.test(n)) continue;
    if (/holdout/i.test(n)) continue; // belt and braces: a holdout file is never offered
    try { if (!(await lstat(path.join(dataDir, n))).isFile()) continue; } catch { continue; } // no symlinks
    bars.push({ path: `data/${n}`, label: barsLabel(n) });
  }
  return { strategies, bars, limits: LIMITS, kinds: ["search", "walkforward"] };
}

// ---------- the one run ----------
let run = null;       // the current or last run
let starting = false; // a POST /api/runs is being checked

const alive = () => !!run && run.exitCode === null && run.signal === null && !run.spawnError;

function findOnPath(cmd) {
  const names = IS_WIN ? [`${cmd}.exe`] : [cmd];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const n of names) {
      const p = path.join(dir.replace(/^"|"$/g, ""), n);
      try { if (statSyncIsFile(p)) return p; } catch { /* keep looking */ }
    }
  }
  return null;
}
function statSyncIsFile(p) { return statSync(p).isFile(); }

function pushLog(text) {
  const lines = (run.partial + text).split(/\r?\n|\r/);
  run.partial = lines.pop();
  for (const l of lines) run.log.push(l);
  if (run.log.length > LOG_LINES) run.log.splice(0, run.log.length - LOG_LINES);
}

function int(v, name, lim) {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new HttpError(400, `${name} must be a whole number.`);
  if (v < lim.min || v > lim.max) throw new HttpError(400, `${name} must be between ${lim.min} and ${lim.max.toLocaleString("en-US")}.`);
  return v;
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");

async function validateRun(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Send a JSON object.");
  const allowed = new Set(["kind", "strategy", "bars", "trials", "minTrades", "tuneMonths", "testMonths", "stepMonths", "noiseRuns", "study"]);
  const extra = Object.keys(body).filter((k) => !allowed.has(k));
  if (extra.length) throw new HttpError(400, `Unknown field(s): ${extra.join(", ")}. Holdout and final runs can't be started from the app.`);
  const { kind, strategy, bars } = body;
  if (kind !== "search" && kind !== "walkforward") throw new HttpError(400, "Kind must be 'search' or 'walkforward'.");
  const opts = await listOptions();
  const pathCheck = (v, what) => {
    if (typeof v !== "string" || !v) throw new HttpError(400, `Pick a ${what}.`);
    if (v.includes("..") || v.includes("\\") || path.isAbsolute(v) || v.includes("\0")) throw new HttpError(400, `That ${what} path isn't allowed. Pick one from the list.`);
  };
  pathCheck(strategy, "strategy");
  if (!opts.strategies.some((s) => s.path === strategy)) throw new HttpError(400, `Strategy '${strategy}' isn't in the list.`);
  pathCheck(bars, "data file");
  if (/holdout/i.test(bars)) throw new HttpError(400, "Holdout files are locked. They can't be used for searching or tuning, and the app never runs the final holdout check.");
  if (!opts.bars.some((b) => b.path === bars)) throw new HttpError(400, `Data file '${bars}' isn't in the list. Only tuning (_dev) and new (_forward) files can be used.`);
  const trials = int(body.trials, "Trials", LIMITS.trials);
  const minTrades = int(body.minTrades ?? 30, "Min trades", LIMITS.minTrades);
  const args = ["run", "python", "-m", "optimizer", kind, "--strategy", strategy, "--bars", bars];
  let months = null, noiseRuns = null;
  if (kind === "walkforward") {
    const nr = body.noiseRuns === undefined ? LIMITS.noiseRuns.default : body.noiseRuns; // null, strings etc. are refused below
    if (typeof nr !== "number" || !Number.isInteger(nr) || (nr !== 0 && (nr < LIMITS.noiseRuns.min || nr > LIMITS.noiseRuns.max)))
      throw new HttpError(400, `Noise runs must be a whole number: 0 (no noise test), or ${LIMITS.noiseRuns.min} to ${LIMITS.noiseRuns.max}.`);
    noiseRuns = nr;
    months = {
      tune: int(body.tuneMonths ?? 4, "Tune months", LIMITS.months),
      test: int(body.testMonths ?? 1, "Test months", LIMITS.months),
      step: int(body.stepMonths ?? 1, "Step months", LIMITS.months),
    };
    if (months.test > months.step) throw new HttpError(400, "Test months can't be more than step months (test windows would overlap).");
  } else if (["tuneMonths", "testMonths", "stepMonths", "noiseRuns"].some((k) => body[k] !== undefined)) {
    throw new HttpError(400, "Tune, test and step months and the noise test are only for walk-forward runs.");
  }
  let study = body.study;
  if (study !== undefined && study !== null && study !== "") {
    if (typeof study !== "string" || !STUDY_RE.test(study)) throw new HttpError(400, "Study name must be 1-64 characters: a-z, 0-9, _ or -.");
    if (await isDir(path.join(runsDir, study))) throw new HttpError(409, `A study named '${study}' already exists. Pick a new name.`);
  } else {
    const s = slug(strategy.replace(/^strategies\//, "").replace(/\.pine$/, ""));
    const b = slug(bars.replace(/^data\//, "").replace(/\.json$/, ""));
    const base = `${s}_${b}_${kind}`.slice(0, 64 - 1 - 13 - 3);
    study = `${base}_${stamp()}`;
    for (let n = 2; await isDir(path.join(runsDir, study)); n++) {
      if (n > 99) throw new HttpError(409, "Couldn't pick a free study name. Try again in a minute.");
      study = `${base}_${stamp()}-${n}`;
    }
  }
  args.push("--study", study, "--trials", String(trials), "--min-trades", String(minTrades), "--runs-dir", runsDir);
  if (months) args.push("--tune-months", String(months.tune), "--test-months", String(months.test), "--step-months", String(months.step), "--noise-runs", String(noiseRuns));
  if (args.includes("--final")) throw new HttpError(400, "Final holdout runs can't be started from the app."); // can't happen; kept as a tripwire
  return { kind, strategy, bars, trials, minTrades, months, noiseRuns, study, args };
}

async function startRun(body) {
  if (alive() || starting) throw new HttpError(409, `A run is already going (${run?.study ?? "starting"}). Stop it or wait for it to finish.`);
  starting = true;
  try {
    const v = await validateRun(body);
    const uv = findOnPath("uv");
    if (!uv) throw new HttpError(500, "Can't find 'uv' on PATH. Install uv, then restart the app.");
    const child = spawn(uv, v.args, {
      cwd: root, shell: false, windowsHide: true, detached: !IS_WIN, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    });
    run = {
      kind: v.kind, study: v.study, strategy: v.strategy, bars: v.bars, trials: v.trials, minTrades: v.minTrades, months: v.months, noiseRuns: v.noiseRuns,
      pid: child.pid ?? null, started: new Date().toISOString(), ended: null, exitCode: null, signal: null,
      stopped: false, spawnError: null, log: [], partial: "", child,
    };
    const r = run;
    console.log(`run started: ${v.study} (pid ${child.pid}): uv ${v.args.join(" ")}`);
    child.stdout.on("data", (d) => { if (run === r) pushLog(d.toString("utf8")); });
    child.stderr.on("data", (d) => { if (run === r) pushLog(d.toString("utf8")); });
    child.on("error", (e) => { r.spawnError = String(e.message); r.ended = new Date().toISOString(); r.log.push(`could not start: ${e.message}`); });
    child.on("exit", (code, signal) => {
      r.exitCode = code; r.signal = signal; r.ended = new Date().toISOString();
      if (r.partial) { r.log.push(r.partial); r.partial = ""; }
      console.log(`run ended: ${r.study} exit ${code}${signal ? ` signal ${signal}` : ""}${r.stopped ? " (stopped)" : ""}`);
      markStudyEnded(r).catch((e) => console.error("could not update study.json:", e.message));
    });
    return publicRun();
  } finally {
    starting = false;
  }
}

// A run that was stopped or crashed leaves study.json saying "running": fix that so the list tells the truth.
async function markStudyEnded(r) {
  const f = studyFiles(path.join(runsDir, r.study));
  const st = await readJSON(f.study);
  if (st && st.status === "running") {
    st.status = r.stopped ? "stopped" : "failed";
    st.ended = r.ended;
    st.exitCode = r.exitCode;
    await writeJSON(f.study, st);
  }
}

async function stopRun() {
  if (!alive()) throw new HttpError(409, "No run is going.");
  const r = run;
  r.stopped = true;
  const dir = path.join(runsDir, r.study);
  await mkdir(dir, { recursive: true });
  await writeJSON(studyFiles(dir).stopped, {
    study: r.study, kind: r.kind, strategy: r.strategy, bars: r.bars, started: r.started,
    stoppedAt: new Date().toISOString(), by: "dashboard Stop button", pid: r.pid,
  });
  killTree(r.pid);
  // Wait (up to 8 s) for the process to go, so the answer says what really happened.
  const t0 = Date.now();
  while (r.exitCode === null && r.signal === null && Date.now() - t0 < 8000) await new Promise((ok) => setTimeout(ok, 100));
  return publicRun();
}

function killTree(pid) {
  if (!pid) return;
  if (IS_WIN) {
    const taskkill = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
    spawn(taskkill, ["/PID", String(pid), "/T", "/F"], { shell: false, windowsHide: true, stdio: "ignore" }).on("error", (e) => console.error("taskkill failed:", e.message));
  } else {
    // The run was started in its own process group (detached), so -pid reaches uv, Python and every Node worker.
    try { process.kill(-pid, "SIGTERM"); } catch { /* already gone */ }
    setTimeout(() => { try { process.kill(-pid, "SIGKILL"); } catch { /* already gone */ } }, 3000).unref();
  }
}

async function progressOf(r) {
  const f = studyFiles(path.join(runsDir, r.study));
  if (r.kind === "search") return { done: await countLines(f.trials), total: r.trials, unit: "trials" };
  let folds = null;
  for (let i = r.log.length - 1; i >= 0 && folds === null; i--) { const m = /^fold \d+\/(\d+):/.exec(r.log[i]); if (m) folds = Number(m[1]); }
  // Each fold searches `trials`, then the finalist window searches `trials` once more.
  // Noise runs write no trials; their progress comes from the log ("noise run X/N: ... so far: Y)").
  let noise = null;
  for (let i = r.log.length - 1; i >= 0 && noise === null; i--) {
    const l = r.log[i];
    let m = /^noise run (\d+)\/(\d+): .*so far: (\d+)\)/.exec(l);
    if (m) { noise = { done: Number(m[1]), total: Number(m[2]), asGood: Number(m[3]) }; break; }
    m = /^noise test: up to (\d+) /.exec(l);
    if (m) noise = { done: 0, total: Number(m[1]), asGood: 0 };
    else if (/^noise test: (not run|\d+ of \d+ runs)/.test(l)) break; // finished or skipped: no live noise line
  }
  return { done: await countLines(f.wfTrials), total: folds === null ? null : r.trials * (folds + 1), unit: "trials", folds, noise };
}

async function publicRun() {
  if (!run) return { running: false };
  const { child, partial, ...pub } = run;
  return { ...pub, running: alive(), progress: await progressOf(run), log: run.log.slice(-LOG_LINES) };
}

// ---------- study list ----------
async function listStudies() {
  let ents = [];
  try { ents = await readdir(runsDir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of ents) {
    if (!e.isDirectory() || e.name === "parity" || !STUDY_RE.test(e.name)) continue;
    const dir = path.join(runsDir, e.name), f = studyFiles(dir);
    const isCurrent = alive() && run.study === e.name;
    let row = null;
    const st = await readJSON(f.study);
    if (st) {
      row = { name: e.name, kind: "search", strategy: st.strategy, bars: st.bars, started: st.started, ended: st.ended ?? null,
              status: st.status, trialsDone: st.summary?.trials ?? (await countLines(f.trials)), trialsTotal: st.settings?.trials ?? null };
    } else {
      const wf = await readJSON(f.walkforward);
      if (wf) {
        row = { name: e.name, kind: "walkforward", strategy: wf.strategy, bars: wf.bars, started: wf.started, ended: wf.ended,
                status: "done", verdict: wf.verdict, verdictVersion: wf.verdictVersion ?? 1, trialsDone: (wf.folds ?? []).reduce((a, x) => a + (x.trials ?? 0), 0),
                trialsTotal: null };
      } else {
        const sp = await readJSON(f.stopped);
        const src = sp ?? (isCurrent ? run : null);
        if (src) row = { name: e.name, kind: src.kind, strategy: src.strategy, bars: src.bars, started: src.started,
                         ended: sp?.stoppedAt ?? null, status: sp ? "stopped" : "running", trialsDone: await countLines(src.kind === "search" ? f.trials : f.wfTrials), trialsTotal: null };
      }
    }
    if (!row) continue;
    if (isCurrent) row.status = "running";
    else if (row.status === "running" && (await readJSON(f.stopped))) row.status = "stopped";
    let mt = 0;
    try { mt = (await stat(dir)).mtimeMs; } catch { /* ignore */ }
    row._sort = Date.parse(row.started ?? "") || mt;
    out.push(row);
  }
  // A just-started run whose folder doesn't exist yet still shows.
  if (alive() && !out.some((r) => r.name === run.study)) {
    out.push({ name: run.study, kind: run.kind, strategy: run.strategy, bars: run.bars, started: run.started, ended: null, status: "running", trialsDone: 0, trialsTotal: null, _sort: Date.parse(run.started) });
  }
  out.sort((a, b) => b._sort - a._sort);
  for (const r of out) delete r._sort;
  return out;
}

// ---------- request guards ----------
let allowedOrigins = new Set();
function guardPost(req) {
  const ct = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
  if (ct !== "application/json") throw new HttpError(415, "Content-Type must be application/json.");
  if (req.headers["x-pinewasm"] !== "1") throw new HttpError(403, "Missing header X-PineWASM: 1. Requests from other web pages are refused.");
  const origin = req.headers.origin;
  if (origin !== undefined && !allowedOrigins.has(origin)) throw new HttpError(403, `Requests from ${origin} are refused. Only this dashboard can start or stop runs.`);
}
function readBody(req) {
  return new Promise((ok, fail) => {
    const len = Number(req.headers["content-length"] ?? 0);
    if (len > MAX_BODY) { req.resume(); return fail(new HttpError(413, `Request body is too big (limit ${MAX_BODY / 1024} KB).`)); }
    const chunks = [];
    let size = 0, over = false;
    req.on("data", (c) => {
      if (over) return;
      size += c.length;
      if (size > MAX_BODY) { over = true; chunks.length = 0; fail(new HttpError(413, `Request body is too big (limit ${MAX_BODY / 1024} KB).`)); }
      else chunks.push(c);
    });
    req.on("end", () => {
      if (over) return;
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text.trim()) return ok({});
      try { ok(JSON.parse(text)); } catch { fail(new HttpError(400, "Request body isn't valid JSON.")); }
    });
    req.on("error", fail);
  });
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  // DNS-rebinding guard: only answer requests addressed to this machine.
  const hostName = String(req.headers.host ?? "").replace(/:\d+$/, "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(hostName)) return send(res, 403, { error: "local only" });
  const url = new URL(req.url, `http://${HOST}`);
  try {
    if (req.method === "POST" && appMode && (url.pathname === "/api/runs" || url.pathname === "/api/runs/stop")) {
      guardPost(req);
      const body = await readBody(req);
      if (url.pathname === "/api/runs") return send(res, 200, await startRun(body));
      return send(res, 200, await stopRun());
    }
    if (req.method !== "GET") return send(res, 405, { error: appMode ? "Only GET here; runs are started with POST /api/runs." : "GET only" });
    switch (url.pathname) {
      case "/": return sendFile(res, path.join(here, "index.html"), "text/html; charset=utf-8");
      case "/api/mode": return send(res, 200, { app: appMode, study: appMode ? null : fixedStudy });
      case "/api/study": { const s = await studyDirFor(url); return sendFile(res, studyFiles(s.dir).study, "application/json; charset=utf-8"); }
      case "/api/walkforward": { const s = await studyDirFor(url); return sendFile(res, studyFiles(s.dir).walkforward, "application/json; charset=utf-8"); }
      case "/api/final": { const s = await studyDirFor(url); return sendFile(res, studyFiles(s.dir).final, "application/json; charset=utf-8"); }
      case "/api/trials": {
        const s = await studyDirFor(url);
        const since = Math.max(0, Number.parseInt(url.searchParams.get("since") ?? "0", 10) || 0);
        const all = await readTrials(studyFiles(s.dir).trials);
        return send(res, 200, { study: s.name, total: all.length, since, trials: all.slice(since) });
      }
    }
    if (appMode) {
      switch (url.pathname) {
        case "/api/studies": return send(res, 200, { studies: await listStudies() });
        case "/api/options": return send(res, 200, await listOptions());
        case "/api/runs/current": return send(res, 200, await publicRun());
      }
    }
    return send(res, 404, { error: "not found" });
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.code, { error: e.message });
    return send(res, 500, { error: String(e?.message ?? e) });
  }
});

server.listen(port, HOST, () => {
  const a = server.address();
  allowedOrigins = new Set([`http://127.0.0.1:${a.port}`, `http://localhost:${a.port}`]);
  if (appMode) console.log(`PineWASM Lab app on http://${a.address}:${a.port}/  (studies in ${runsDir})`);
  else console.log(`dashboard for study '${fixedStudy}' on http://${a.address}:${a.port}/  (reading ${path.join(runsDir, fixedStudy)})`);
  console.log("Ctrl+C to stop.");
});
server.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${port} is already in use. Is the app already running?` : String(e.message));
  process.exit(1);
});

// Closing the server also stops a run it started, so no optimizer is left running unseen.
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  server.close();
  if (alive()) { try { await stopRun(); } catch (e) { console.error("stop on exit:", e.message); } }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
