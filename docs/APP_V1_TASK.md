# Task for a Claude Code cloud session: App v1 (one-click start, run from the dashboard)

Read `brief.md`, `CLAUDE.md`, `README.md`, `runs/README.md` and `docs/PHASE4_TASK.md` first. Every hard rule in `CLAUDE.md` still applies: no orders ever, holdout locked, no secrets, pinned versions, no new runtime dependencies (no npm packages, no CDN).

**Goal:** Kevin double-clicks a desktop icon, the dashboard opens, and he starts a search or walk-forward from buttons, without a terminal. Today the dashboard only *views* one study, chosen at server start (`node dashboard/serve.mjs --study NAME`).

**Done means:** every acceptance check below passes in the cloud. Push your branch and open a PR to `main`. Do **not** merge it. Kevin's Claude tests it on his Windows PC (Node 22.23, Python 3.13 via `uv`, PowerShell) before merging.

## Facts you can rely on (verified Nov 29, 2026)

- **CLI:**
  - `uv run python -m optimizer search --strategy S --bars B --trials N --study NAME [--min-trades M]`
  - `uv run python -m optimizer walkforward --strategy S --bars B --study NAME [--trials N] [--min-trades M] [--tune-months 4 --test-months 1 --step-months 1]`
  - Each writes `runs/<NAME>/` (`study.json`, `trials.jsonl`, plus `walkforward.json`, `report.md` and `finalist.json` for walk-forward) and appends a line to `runs/README.md`.
- **Strategies:** `strategies/*.pine` (stocks) and `strategies/futures/*.pine` (futures: 1 contract, $2.25 per side).
- **Bar files** (git-ignored, on the PC only):
  - Tuning sets: `data/QQQ_5m_rth_dev.json`, `data/NQ_5m_dev.json`.
  - Locked holdouts: `data/*_holdout.json`.
  - New unseen data: `data/*_forward.json`.
  - The cloud has only `data/synthetic_5m.json` and whatever synthetic files you generate (`tools/make_synthetic.py`).
- **Dashboard:** `dashboard/serve.mjs` (Node, 127.0.0.1 only, Host-header guard) and `dashboard/index.html` (one file, plain SVG/canvas). Keep the 95th-percentile y-axis and the ▲ outlier markers that were just added.
- **Futures bar files** carry `mintick` and `syminfo` (for example `pointvalue: 20`). Pass the file path through unchanged; the worker already keeps these specs.

## Build

### 1. App mode for the server (`dashboard/serve.mjs`)

- `node dashboard/serve.mjs --app [--port 8765]`. The existing `--study NAME` mode must keep working.
- `GET /api/studies`: every `runs/*/study.json`, newest first. Fields: `name`, `kind` (search or walkforward), `strategy`, `bars`, `started`, `ended`, trials done, and `verdict` if walk-forward. Skip `runs/parity`.
- `GET /api/trials?study=NAME` and `GET /api/walkforward?study=NAME` serve the same data as today, for any study. Validate `NAME` against `^[a-z0-9_-]{1,64}$` and require it to exist under `runs/`.
- `GET /api/options` returns what the New run form may offer:
  - **Strategies:** every `.pine` file under `strategies/`, recursively.
  - **Bar files:** `data/*_dev.json` and `data/*_forward.json` that exist. **Never** `*_holdout.json`, and never anything else.
  - **Limits:** trials 50–20,000; min trades 1–500; months 1–12.
- `POST /api/runs` starts one run. Body: `{kind, strategy, bars, trials, minTrades, tuneMonths?, testMonths?, stepMonths?, study?}`.
  - Re-check every value server-side against `/api/options`. Use exact path matches from that list; anything else is refused, including path tricks like `..`.
  - The study name is auto-generated if missing (`<strategy>_<bars>_<kind>_<YYYYMMDD-HHMM>`), validated, and must not already exist.
  - **Only one run at a time.** A second POST returns 409.
  - **Never expose `--final` or any holdout run.**
- **How to launch the run:** `child_process.spawn` with an **argument array and no shell**, cwd = repo root. On Windows, resolve `uv` from PATH. Capture stdout and stderr, keeping the last 200 lines.
- `GET /api/runs/current`: whether a run is going, plus kind, study, pid, start time, exit code when done, and the last log lines.
- `POST /api/runs/stop` stops the run and all its child processes (the Python optimizer plus its Node workers):
  - **Windows:** `taskkill /PID <pid> /T /F`, spawned with an args array.
  - **Elsewhere:** kill the process group.
  - Record in the study folder that the run was stopped.
- **Guard every POST** against cross-site requests:
  - It must have `Content-Type: application/json` and the header `X-PineWASM: 1`.
  - If an `Origin` header is present, it must equal `http://127.0.0.1:<port>` (or `http://localhost:<port>`).
  - Keep the existing Host-header check.
  - Request bodies are limited to 10 KB.

### 2. Dashboard UI (`dashboard/index.html`)

- **Top bar:** a **Runs** dropdown (from `/api/studies`, newest first) that switches the whole page to that study, and a **New run** button.
- **New run panel**, with all choices from `/api/options`:
  - Kind: Search or Walk-forward.
  - Strategy and data file. Name the data plainly, for example "NQ futures, 5-min (tuning set)".
  - Trials, and min trades (default 30).
  - For walk-forward, the tune, test and step months.
  - A **Start** button.
- **While a run is going:** a progress line with trials done out of total and elapsed time, plus a **Stop** button. The page follows the new study live, as it does today.
- **When a walk-forward finishes:** switch to its Walk-forward tab and show the verdict in plain words.
- **Errors** from the server are shown in plain words.
- Keep the dark theme, the phone-width layout, no CDN, and no packages.

### 3. One-click launcher (Windows)

- `PineWASM Lab.cmd` at the repo root:
  - If nothing is listening on 127.0.0.1:8765, start `node dashboard\serve.mjs --app` minimized.
  - Wait until it answers, then open `http://127.0.0.1:8765/` in the default browser.
  - If the server is already running, just open the browser.
- `tools/make_shortcut.ps1` creates a desktop shortcut named **"PineWASM Lab"** pointing at the `.cmd`. It doesn't run on its own; Kevin's Claude runs it once on the PC.
- In `README.md`, add a short "Using the app" section with one line per step.

## Acceptance checks (run in the cloud on synthetic data; paste the outputs in the PR)

1. `node scripts/smoke.mjs` and `node scripts/check_worker.mjs` still pass.
2. `--study NAME` mode still serves exactly as before.
3. **App mode:** `/api/studies` lists studies, `/api/options` lists strategies and **only** dev/forward bar files. Create a synthetic `data/X_holdout.json`, `data/X_dev.json` and `data/X_forward.json` to prove it.
4. **POST /api/runs**, search, 200 trials on `data/X_dev.json`: it starts, `/api/runs/current` shows progress, and it finishes with 200 lines in `trials.jsonl`.
5. **Walk-forward via POST** on a synthetic dev file with at least 9 months: it completes and `walkforward.json` exists.
6. **Stop:** start a 20,000-trial search, stop it after a few seconds, and show that no optimizer or worker process remains.
7. **Refusals,** each with a clear message:
   - holdout bars;
   - a strategy outside the list;
   - a path containing `..`;
   - a second concurrent run (409);
   - a POST without `X-PineWASM`;
   - a POST with `Origin: http://evil.example`;
   - a wrong Host header;
   - an oversized body.
8. The server listens on 127.0.0.1 only.
9. **Hygiene:** no secrets, no new dependencies, no outbound network calls in new code.

## Out of scope

Live orders (never), holdout runs from the UI, editing strategies from the UI, remote access, user accounts, installers beyond the `.cmd` and shortcut.
