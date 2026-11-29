# pinewasm-lab

Local Pine Script v6 backtesting and settings optimization, using PineWASM, the open-source Pine-to-WebAssembly engine.

## Requirements

- Node.js 22.18 or newer (Windows PC has 22.23.2)
- Python 3.13 via `uv`, for the optimizer. `pyproject.toml` pins `optuna==5.0.0`; `uv.lock` pins everything else.

## Layout

| Path | What |
| --- | --- |
| `vendor/pinewasm/` | Prebuilt PineWASM package, pinned; see `PINNED.txt` for the commit and SHA-256 |
| `strategies/` | Starter Pine v6 strategies: `orb.pine`, `vwap_pullback.pine`, `ema_atr.pine` |
| `scripts/smoke.mjs` | Compiles every strategy, runs it, and runs a small ORB sweep |
| `data/` | Bar files (git-ignored, except the synthetic test file) |
| `optimizer/` | `worker.mjs` (Node engine worker) and the Python search, walk-forward and final holdout check |
| `dashboard/` | `serve.mjs` + `index.html`: live view of a search, or the app (`--app`: pick runs, start and stop them), on 127.0.0.1:8765 only |
| `PineWASM Lab.cmd` | One-click launcher for the app (Windows). `tools/make_shortcut.ps1` puts it on the desktop |
| `runs/` | One folder per study, plus the run log `runs/README.md` and `holdout_ledger.jsonl` |
| `tools/make_synthetic.py` | Made-up test bars: pure random walk by default, `--trend 0.0004` plants an edge |

## Using the app

1. One-time: in PowerShell, in the project folder, run `uv sync`, then `powershell -NoProfile -ExecutionPolicy Bypass -File tools\make_shortcut.ps1`.
2. Double-click **PineWASM Lab** on the desktop. The dashboard opens in the browser.
3. Click **New run**. Pick Search or Walk-forward, a strategy, a data file and the trials. Click **Start**.
4. Watch the progress line. **Stop** ends the run and all its workers; trials so far are kept.
5. Pick any past run from the **Runs** list. A finished walk-forward opens on its Walk-forward tab with the verdict.
6. To shut the app down, close the minimized "PineWASM Lab server" window. A run still going is stopped with it.

The app only offers `data/*_dev.json` and `data/*_forward.json`. Holdout files and the final holdout check are never available from it; that check stays a typed command (below).

## Run the smoke test

```powershell
cd C:\Users\doubl\Projects\pinewasm-lab
node scripts\smoke.mjs
```

It should end with `SMOKE PASS`. `data/synthetic_5m.json` is made-up random data, so its profit numbers mean nothing. It only proves the pipeline works.

## Watch it run

One-time setup, in the project folder (PowerShell):

```powershell
cd C:\Users\doubl\Projects\pinewasm-lab
uv sync
```

**Window 1: the search** (1000 trials on the dev set; the holdout file is refused):

```powershell
cd C:\Users\doubl\Projects\pinewasm-lab
uv run python -m optimizer search --strategy strategies\orb.pine --bars data\QQQ_5m_rth_dev.json --trials 1000 --study orb_qqq5m
```

**Window 2: the dashboard**, then open http://127.0.0.1:8765/ in a browser:

```powershell
cd C:\Users\doubl\Projects\pinewasm-lab
node dashboard\serve.mjs --study orb_qqq5m
```

The page updates every 2 seconds. Ctrl+C stops either window. A study name can only be used once; pick a new one for each search.

**Walk-forward** (tune 4 months, test the next 1, step 1; 300 trials per fold). It writes `runs\orb_qqq5m\report.md` with a verdict, and the dashboard's Walk-forward tab shows it:

```powershell
uv run python -m optimizer walkforward --strategy strategies\orb.pine --bars data\QQQ_5m_rth_dev.json --study orb_qqq5m
```

**Cost stress test:** add `--slippage-ticks 3` to either command (use a new `--study` name).

**Final holdout check, once, only if the walk-forward says "holds up":**

```powershell
uv run python -m optimizer search --final --strategy strategies\orb.pine --bars data\QQQ_5m_rth_holdout.json --study orb_qqq5m --set-from runs\orb_qqq5m\finalist.json
```

It runs one settings set, no search, writes `final.json`, and adds a line to `runs\README.md`. It refuses a second run for the same holdout file and strategy, even under a new study name (`runs\holdout_ledger.jsonl`). Settings can also be given as `--set 0=10 --set 1=2.5` (input id or title).

Checks: `node scripts\check_worker.mjs` (worker metrics equal a direct engine run).

## Bar file format

JSON with equal-length arrays: `open`, `high`, `low`, `close`, `volume`, and `time` (bar open, UTC milliseconds).

## Engine limits to remember

- `session.*` built-ins are not modeled. Write session logic with `hour(time, "America/New_York")` / `minute()` or `time(tf, "0930-1600", tz)`.
- Flatten orders fill at the next bar's open, so send them one bar early. The starter strategies already do this with `flatNow`.
- `request.security`, `strategy.exit` and some others are partly supported. Check `docs/pine-v6-coverage.md` in the PineWASM repo before porting a script.

## Updating PineWASM

The package is built from source in a Linux workspace (`cargo xtask wasm`) and copied here. Record the new commit and hashes in `vendor/pinewasm/PINNED.txt`.
