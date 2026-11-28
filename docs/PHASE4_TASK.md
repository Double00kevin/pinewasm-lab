# Task for a Claude Code cloud session: Phases 4–5 (optimizer, walk-forward, dashboard)

Read `brief.md`, `CLAUDE.md`, `README.md` and `runs/README.md` first. The hard rules in `CLAUDE.md` apply: no orders ever, holdout locked, no secrets, pinned versions.

**Done means:** all acceptance checks at the bottom pass on synthetic data in the cloud. Push to branch `phase4-optimizer` and open a PR to `main`. Do **not** merge it. Kevin runs it on his real data on his Windows PC afterward, where Node 22.23 and Python 3.13 (via `uv`) are installed.

## Context you can rely on (verified Nov 27, 2026)

- **Engine:** `vendor/pinewasm/` (PineWASM commit d5c6ffa, AGPL-3.0). Usage pattern: `scripts/smoke.mjs`.
  - Compile once: `compile(src)` → `{ program, diagnostics }`.
  - Run: `runProgram(program, bars, { inputs: new Map([[id, { Int: 5 }]]) })`. Value tags are `Int`, `Float`, `Bool` and `String`.
- **Search space:** `program.inputs[i]` has `id`, `kind` (Int/Float/Bool/String), `title`, `defval`, and `constraints.{min,max,step,options}`, each tagged like `{ "Int": 5 }`. Build the search space from these automatically. Skip strategy-property inputs and any input without constraints, unless it's a Bool.
- **Results:** `r.strategy` has `netProfit`, `grossProfit`, `grossLoss`, `maxDrawdown`, `closedTrades`, `winTrades` and `trades[]` (`entryBar`, `exitBar`, `entryPrice`, `exitPrice`, `pnl`). Some numbers are BigInt; convert them.
- **Parity:** ORB defaults matched TradingView 14/14 trades (`runs/parity/RESULT.md`). Don't change `strategies/*.pine` logic.
- **Data:** bar files are JSON with arrays `open, high, low, close, volume, time` (bar start, UTC ms), plus `meta`. Real data is git-ignored and not in the repo. In the cloud, use `data/synthetic_5m.json` or generate more synthetic data. On the PC the files are `data/QQQ_5m_rth_dev.json` (tuning) and `data/QQQ_5m_rth_holdout.json` (locked).
- **Speed:** ORB on 16k 5-min bars takes about 60 ms per run on the PC. The cloud VM may be slower.

## Build

### 1. Worker pool: `optimizer/worker.mjs`

- A long-lived Node process. It loads the wasm once and compiles each strategy once, then caches the program.
- Protocol: JSON lines on stdin and stdout. In: `{id, strategy, bars, inputs, window?}`, where `window` is `{fromMs, toMs}` and slices the bars. Out: `{id, ok, metrics, error?}`.
- `metrics`: `trades`, `wins`, `netProfit`, `grossProfit`, `grossLoss`, `profitFactor`, `maxDrawdown`, `maxDrawdownPct` (of equity peak), `avgTrade`, `expectancy`, `buyHoldReturn` over the same window, and `equity` (a downsampled equity curve, at most 300 points). Return the full trade list only when `wantTrades: true` is sent.
- Each trial gets a timeout (default 30 s). Kill and restart a worker that hangs. Pool size: CPU count minus 1, minimum 1.

### 2. Optimizer: `optimizer/` (Python 3.13, run with `uv`)

- `pyproject.toml` pins `optuna` to an exact version and has no other runtime dependencies unless they're truly needed. Commit `uv.lock`.
- CLI: `uv run python -m optimizer search --strategy strategies/orb.pine --bars data/QQQ_5m_rth_dev.json --trials 1000 --study orb_qqq5m`.
- Multi-objective search with Optuna's NSGA-II or TPE: **maximize profit factor, minimize max drawdown %**. Hard constraint: **at least 10 trades**, otherwise the trial counts as infeasible.
- Costs: use the strategy's own `commission`/`slippage`. Add a `--slippage-ticks` override for stress tests.
- Each trial is appended as one line to `runs/<study>/trials.jsonl`: inputs, metrics, the time it took, and the trial number. This file is what the dashboard reads while the search runs.
- `runs/<study>/study.json`: strategy file plus its SHA-256, bars file plus its SHA-256, date range, settings, engine commit, and start and end times.
- **Refuse any bars file whose name or `meta.split` says `holdout`**, unless `--final` is passed (see 4).

### 3. Walk-forward: `uv run python -m optimizer walkforward ...` (Phase 5 code)

- Rolling windows over the dev set. Default: tune on 4 months, test on the next 1 month, step 1 month.
- Each fold:
  1. Run the search on the tune window only.
  2. Pick settings from a **plateau**: among feasible trials near the Pareto front, choose the one whose neighbors score well too (for example, the median score of the nearest trials in input space). Not the single best trial.
  3. Run the picked settings on the test window.
- Report per fold: the picked settings, tune metrics, test metrics, buy-and-hold for the test window, and the default settings on the test window.
- Combined: stitch the out-of-sample test windows into one equity curve.
- Output: `runs/<study>/walkforward.json` and `runs/<study>/report.md`, a plain-English verdict: **holds up / doesn't hold up / not enough trades**, and why.

### 4. Final holdout: `--final`

- Runs **only** one fixed settings set, given on the command line, on the holdout file. Once. No search.
- Appends an entry to `runs/README.md` (date, strategy, settings, result).
- Refuses to run if `runs/<study>/final.json` already exists.

### 5. Live dashboard: `dashboard/serve.mjs` plus one static `dashboard/index.html`

Kevin wants to **watch the search run**, like the dot clouds in AI Edge's video.

- `node dashboard/serve.mjs --study orb_qqq5m` serves on **127.0.0.1:8765 only**, never 0.0.0.0. It tails `trials.jsonl` and pushes new trials to the page with Server-Sent Events or 2-second polling.
- **No CDN, no npm packages.** Draw everything with plain SVG or canvas in one self-contained `index.html`: the supply chain stays small and it works offline.
- Panels:
  1. **Header:** study name, strategy, data range, trials done and total, trials per second, best feasible profit factor.
  2. **Dot cloud:** profit factor (y) against max drawdown % (x). Each dot is one trial, in a muted color if infeasible. Pareto front highlighted, defaults shown as a distinct marker. Hover shows the inputs; click selects.
  3. **Heatmap:** pick any 2 inputs from dropdowns. Cells colored by the best or median profit factor. This shows plateaus against lone peaks.
  4. **Selected trial:** its inputs, metrics, and the equity curve against buy-and-hold.
  5. **Trial table:** sortable, top 50 feasible.
  6. **Walk-forward tab** (when `walkforward.json` exists): fold table and the stitched out-of-sample equity curve.
- It must be readable on a 27-inch monitor and usable on a phone-width screen. Dark theme.
- In `README.md`, under "Watch it run", add the exact PowerShell commands to start the search and the dashboard in two windows on Windows.

## Acceptance checks (run them all in the cloud on synthetic data; paste the output in the PR)

1. `node scripts/smoke.mjs` still ends with `SMOKE PASS`.
2. **Worker parity:** for ORB defaults on `data/synthetic_5m.json`, worker metrics equal `smoke.mjs` metrics exactly.
3. **Search:** 300 trials of ORB on synthetic data finish with no worker errors. `trials.jsonl` has 300 lines and `study.json` is written.
4. **Holdout guard:** `search --bars data/X_holdout.json` exits non-zero with a clear message, using a synthetic file named holdout.
5. **Walk-forward:** completes on synthetic data (generate at least 9 months), and `report.md` gives a verdict.
6. **Dashboard:** `serve.mjs` starts, `GET /` returns the page, `GET /api/trials` (or the SSE endpoint) returns trials, and the server is bound to 127.0.0.1. Include a screenshot if the environment allows one.
7. **Hygiene:** no secrets, no new network calls at runtime, `.gitignore` covers `runs/*/trials.jsonl` and any new data files.

## Out of scope

Live orders (never). Editing strategy logic. A full trading app. Uploading data anywhere. Changing `vendor/pinewasm/`.
