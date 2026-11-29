// Live dashboard server for one study. Local only: binds 127.0.0.1, serves fixed routes, no packages, no outbound calls.
// Usage: node dashboard/serve.mjs --study orb_qqq5m [--runs-dir runs] [--port 8765]
import http from "node:http";
import { readFile, stat, open } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HOST = "127.0.0.1"; // never 0.0.0.0
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}
const study = arg("study");
if (!study || !/^[A-Za-z0-9_.-]+$/.test(study)) {
  console.error("usage: node dashboard/serve.mjs --study NAME [--runs-dir runs] [--port 8765]");
  process.exit(2);
}
const runsDir = path.resolve(root, arg("runs-dir", "runs"));
const port = Number(arg("port", "8765"));
const studyDir = path.join(runsDir, study);
const files = {
  study: path.join(studyDir, "study.json"),
  trials: path.join(studyDir, "trials.jsonl"),
  walkforward: path.join(studyDir, "walkforward.json"),
  final: path.join(studyDir, "final.json"),
};

// Incremental tail of trials.jsonl: only complete lines are parsed.
const tail = { offset: 0, rest: "", trials: [] };
// One tail read at a time: concurrent polls share the in-flight read, so no line is appended twice.
let inflight = null;
function readTrials() {
  if (!inflight) inflight = readTrialsOnce().finally(() => { inflight = null; });
  return inflight;
}
async function readTrialsOnce() {
  let st;
  try { st = await stat(files.trials); } catch { return tail.trials; }
  if (st.size < tail.offset) Object.assign(tail, { offset: 0, rest: "", trials: [] }); // file replaced
  if (st.size === tail.offset) return tail.trials;
  const fh = await open(files.trials, "r");
  try {
    const buf = Buffer.alloc(st.size - tail.offset);
    await fh.read(buf, 0, buf.length, tail.offset);
    tail.offset = st.size;
    const text = tail.rest + buf.toString("utf8");
    const lines = text.split("\n");
    tail.rest = lines.pop();
    for (const l of lines) if (l.trim()) { try { tail.trials.push(JSON.parse(l)); } catch { /* skip a bad line */ } }
  } finally { await fh.close(); }
  return tail.trials;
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

function send(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}

const SECURITY = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
};

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  // DNS-rebinding guard: only answer requests addressed to this machine.
  const hostName = String(req.headers.host ?? "").replace(/:\d+$/, "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(hostName)) return send(res, 403, { error: "local only" });
  if (req.method !== "GET") return send(res, 405, { error: "GET only" });
  const url = new URL(req.url, `http://${HOST}`);
  try {
    switch (url.pathname) {
      case "/": return sendFile(res, path.join(here, "index.html"), "text/html; charset=utf-8");
      case "/api/study": return sendFile(res, files.study, "application/json; charset=utf-8");
      case "/api/walkforward": return sendFile(res, files.walkforward, "application/json; charset=utf-8");
      case "/api/final": return sendFile(res, files.final, "application/json; charset=utf-8");
      case "/api/trials": {
        const since = Math.max(0, Number.parseInt(url.searchParams.get("since") ?? "0", 10) || 0);
        const all = await readTrials();
        return send(res, 200, { study, total: all.length, since, trials: all.slice(since) });
      }
      default: return send(res, 404, { error: "not found" });
    }
  } catch (e) {
    return send(res, 500, { error: String(e?.message ?? e) });
  }
});

server.listen(port, HOST, () => {
  const a = server.address();
  console.log(`dashboard for study '${study}' on http://${a.address}:${a.port}/  (reading ${studyDir})`);
  console.log("Ctrl+C to stop.");
});
