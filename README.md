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
| `tools/make_synthetic.py` | Made-up test bars: pure random walk by default, `--trend 0.0004` plants an edge, `--volcluster` and `--drift` add no-edge variations |
| `tools/calibrate_verdict.py` | Proves the walk-forward verdict on synthetic data with a known answer (see "The verdict") |

## Using the app

1. One-time: in PowerShell, in the project folder, run `uv sync`, then `powershell -NoProfile -ExecutionPolicy Bypass -File tools\make_shortcut.ps1`.
2. Double-click **PineWASM Lab** on the desktop. The dashboard opens in the browser.
3. Click **New run**. Pick Search or Walk-forward, a strategy, a data file and the trials. For a walk-forward, leave **Noise test** on (99 runs). Click **Start**.
4. Watch the progress line. During the noise test it says "Noise test: run X of N (Y as good or better so far)". **Stop** ends the run and all its workers; trials so far are kept.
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

**Walk-forward** (tune 4 months, test the next 1, step 1; 300 trials per fold; noise test up to 99 runs). It writes `runs\orb_qqq5m\report.md` with a verdict, and the dashboard's Walk-forward tab shows it:

```powershell
uv run python -m optimizer walkforward --strategy strategies\orb.pine --bars data\QQQ_5m_rth_dev.json --study orb_qqq5m
```

**Cost stress test:** add `--slippage-ticks 3` to either command (use a new `--study` name).

### The verdict (v2, with the noise test)

A walk-forward ends with one of four verdicts:

- **not enough trades**: fewer than 30 trades across all test months. Can't judge.
- **doesn't hold up**: a basic check failed (out-of-sample profit factor under 1.10, net profit $0 or less, or fewer than half the test months profitable), or the noise test failed.
- **holds up**: the basic checks passed **and** the noise test passed.
- **needs noise test**: the basic checks passed, but the noise test was turned off (`--noise-runs 0`). It is never "holds up" without the noise test.

**Why the noise test.** The basic checks alone passed pure random data (Nov 29). A handful of test months is too few: luck clears fixed thresholds too often.

**What it does.** It makes coin-flip versions of the same bars: every bar keeps its size and its time (busy open, quiet lunch, wild days, gaps), but its direction is random. The market's average drift is kept. Then it runs the exact same tune, pick and test on each version. If the real result (combined out-of-sample net profit) isn't better than about 95% of them, luck explains it. With 99 runs, "holds up" needs 4 or fewer to do as well or better. Data with no edge gets "holds up" about 1 time in 20 at most.

**How long.** Each noise run takes about as long as the walk-forward's folds (the finalist search is skipped), so 99 runs is about 100 times the fold time. The run prints an estimate. It stops early as soon as a pass is impossible, so a result that luck explains usually finishes fast. It only runs when the basic checks pass. Option: `--noise-runs N` (0, or 39 to 999; default 99).

**Every pass still has a 1-in-20 chance of being luck.** The report says how many walk-forwards have been run on the same data file. The more strategies you try on one file, the more of those luck passes you will see. The locked holdout is the real guard.

**Check the verdict itself** (synthetic data only; writes nothing to `runs/` or `data/`):

```powershell
uv run python tools\calibrate_verdict.py --datasets 30 --trials 300 --noise-runs 99 --workers 31
```

It counts "holds up" on no-edge data (random walk, volatility clusters, drift) and on a planted edge, and prints PASS or FAIL. `python scripts\check_noise.py` checks the coin-flip bars.

**Final holdout check, once, only for a walk-forward that says "holds up" with the noise test:**

```powershell
uv run python -m optimizer search --final --strategy strategies\orb.pine --bars data\QQQ_5m_rth_holdout.json --study orb_qqq5m --set-from runs\orb_qqq5m\finalist.json
```

It runs one settings set, no search, writes `final.json`, and adds a line to `runs\README.md`. It refuses a second run for the same holdout file and strategy, even under a new study name (`runs\holdout_ledger.jsonl`).

The code enforces the gate. It refuses unless `--set-from` points at a `finalist.json` that says `holds up` with `verdictVersion` 2 (the noise test), and the strategy file is unchanged since that walk-forward (SHA-256). `--set` is refused, so the finalist can't be hand-edited on its way to the holdout. Walk-forwards from before the noise test say "OLD RULES, not trusted" in the dashboard and are refused.

Checks: `node scripts\check_worker.mjs` (worker metrics equal a direct engine run).

## Bar file format

JSON with equal-length arrays: `open`, `high`, `low`, `close`, `volume`, and `time` (bar open, UTC milliseconds).

## Engine limits to remember

- `session.*` built-ins are not modeled. Write session logic with `hour(time, "America/New_York")` / `minute()` or `time(tf, "0930-1600", tz)`.
- Flatten orders fill at the next bar's open, so send them one bar early. The starter strategies already do this with `flatNow`.
- `request.security`, `strategy.exit` and some others are partly supported. Check `docs/pine-v6-coverage.md` in the PineWASM repo before porting a script.

## Updating PineWASM

The package is built from source in a Linux workspace (`cargo xtask wasm`) and copied here. Record the new commit and hashes in `vendor/pinewasm/PINNED.txt`.
