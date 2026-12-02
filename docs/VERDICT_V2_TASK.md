# Task for a Claude Code cloud session: Verdict v2 (noise test)

Read `brief.md`, `CLAUDE.md`, `README.md`, `runs/README.md`, `docs/PHASE4_TASK.md` and `docs/APP_V1_TASK.md` first. Every hard rule in `CLAUDE.md` still applies: no orders ever, holdout locked, no secrets, pinned versions. No new dependencies: nothing added to `pyproject.toml`, `uv.lock` or `package.json`, and no CDN. Python standard library is enough for this task.

**Problem.** The walk-forward verdict passes noise. On Nov 29 it said "holds up" on two pure random-walk files (see `runs/README.md`). The rule in `optimizer/walkforward.py` (`_verdict`) is three fixed thresholds on a handful of test months, and luck clears them too often.

**Goal.** "Holds up" must mean: the result beats what the same tune, pick and test procedure gets when price direction is a coin flip. Data with no edge should get "holds up" about 1 time in 20 at most. A planted edge must still be found.

**Done means:** every acceptance check below passes in the cloud on synthetic data. Push a branch, open a PR to `main`, paste the check outputs in the PR body, and do **not** merge. Kevin's Claude runs the full-size calibration on his PC (32 threads) before merging.

## Facts you can rely on (verified Dec 2, 2026, main at 3e4c066)

- **Speed:** a QQQ walk-forward (6 folds x 500 trials, plus the finalist search) took 10 s on the PC with 31 workers.
- **Search:** objectives are maximize profit factor and minimize max drawdown %. The picker is the plateau pick. Do not change either.
- **Verdict strings** used by `dashboard/serve.mjs` and `dashboard/index.html`: `holds up`, `doesn't hold up`, `not enough trades`. Keep these three exactly.
- **Holdout check:** `python -m optimizer search --final` today accepts any `--set`. Only the instructions say "run it only if the verdict is holds up". Nothing in code enforces it.
- **Worker cache:** `optimizer/worker.mjs` keeps every bar file it has read in `barFiles` and `windows` (Maps keyed by path) and never evicts. A noise test feeds it many different files.
- **Bar files:** futures files carry `mintick` and `syminfo`. Stock files may have no `mintick`; use 0.01 then. Real bar files exist only on the PC. The cloud has `data/synthetic_5m.json` and whatever `tools/make_synthetic.py` makes.
- **Old walk-forward results in the repo:** `runs/orb_qqq5m_wf1` and `runs/ema_atr_qqq5m_wf1` (verdict v1, neither says "holds up").

## Build

### 1. Noise bars: `optimizer/noise.py`

`make_noise(bars: dict, seed: int) -> dict` returns a copy of a bar file where every bar keeps its size and its place in time, but its direction is a coin flip. This keeps the real volatility pattern (busy open, quiet lunch, wild days, gap sizes) and removes anything a strategy could predict direction from.

For bar `i`, with `pc` the previous bar's close (for bar 0 use its own open):

- `g = ln(open / pc)`, `c = ln(close / open)`, `h = ln(high / open)`, `l = ln(low / open)`.
- A **session break** is a bar whose time step from the previous bar is larger than the file's usual step (the most common step).
- `mu_c` = mean of `c` over all bars. `mu_g` = mean of `g` over session-break bars.
- Draw a fair sign `s` for each bar's body, and an independent fair sign `t` for each session-break gap, from `random.Random(seed)`.
- Body: if `s = +1` keep `c, h, l`. If `s = -1`: `c' = 2*mu_c - c`, `h' = 2*mu_c - l`, `l' = 2*mu_c - h`. Then force `h' >= max(0, c')` and `l' <= min(0, c')`.
- Gap: at a session break `g' = mu_g + t*(g - mu_g)`. Inside a session `g' = s*g` (it is normally zero).
- Rebuild prices from the first bar's real open, carrying the unrounded close forward. Round the output to `mintick`, then force `high >= max(open, close)` and `low <= min(open, close)` again.
- Copy `time`, `volume` and every other key (`meta`, `mintick`, `syminfo`, timeframe fields) unchanged. Add `meta.noise = {"method": "signflip-v1", "seed": seed}`.
- Refuse a holdout file (`common.is_holdout`).

Re-adding `mu_c` and `mu_g` keeps the market's average drift, so a strategy gets no credit for simply being long while the market rose.

### 2. Noise test inside walk-forward

- Refactor the fold loop in `walkforward.run` into one function used for both the real bars and the noise bars, so the procedure is identical by construction: same fold windows, trials, `--min-trades`, cost overrides and optimizer seeds. A noise run skips the finalist search and the equity stitching.
- New option `--noise-runs N` on `walkforward` (default 99; allowed 0, or 39 to 999).
- The noise test runs **only if** the real result passes the basic checks in section 3. Otherwise the verdict is already decided and the time is saved.
- For noise run `i` (1..N): `make_noise(dev bars, seed_i)` with `seed_i` derived from `--seed` and `i`. Write it to a temp file under the study folder, run the walk-forward on it, delete the file. Never write noise files to `data/`.
- **Statistic:** combined out-of-sample net profit over all test months (a sit-out month counts as 0). A noise run with few trades still counts, with whatever it made.
- `b` = number of noise runs whose net profit is **greater than or equal to** the real one. `p = (1 + b) / (1 + N)`. Pass if `p <= 0.05`.
- **Early stop:** once `b` is too large for a pass to be possible, stop. The verdict is "doesn't hold up". Record how many runs were done.
- If any noise run errors, fail the whole walk-forward with the error. Do not skip a noise run; skipping biases the test.
- Append one line per noise run to `runs/<study>/noise.jsonl` (run, seed, netProfit, profitFactor, trades, seconds). Do not write noise trials to `wf_trials.jsonl`.
- After the real walk-forward, print how many noise runs are planned and a time estimate from the real run's duration.
- **Memory:** fix the worker cache so noise files do not pile up (evict, or drop a file when told). Workers must not grow with the number of noise runs.

### 3. Verdict v2

Constants stay fixed in code, as now, so the verdict cannot be tuned after the fact: `MIN_OOS_TRADES = 30`, `MIN_OOS_PF = 1.10`, `MIN_PROFITABLE_FOLDS = 0.5`, new `NOISE_ALPHA = 0.05`.

1. Fewer than 30 out-of-sample trades: `not enough trades` (unchanged, no noise test).
2. Basic checks, unchanged: profit factor >= 1.10, net profit > 0, at least half the test months profitable. Any fail: `doesn't hold up` (no noise test).
3. Basic checks pass and the noise test ran: `holds up` if `p <= 0.05`, else `doesn't hold up`.
4. Basic checks pass and `--noise-runs 0`: new verdict `needs noise test`. It is never `holds up` without the noise test.

Reasons, in plain words, for example: "Noise test: the real result ($1,240) beat 97 of 99 coin-flip versions of the same bars (needs 95 or more): pass." On an early stop: "Noise test: 5 of the first 12 coin-flip versions did as well or better. Luck alone explains this result: fail."

**Not a gate, but say it loudly:** if the default settings made more than the tuned settings in the same test months, add the reason "Tuning added nothing here: the default settings did better ($X vs $Y). Prefer the defaults." (A gate here would throw out a strategy whose defaults are already good.)

Also add one line: "This is walk-forward number K on this data file. About 1 in 20 strategies with no edge will still pass." K = count of `runs/*/walkforward.json` with the same `bars` path, including this one.

Write `verdictVersion: 2` and a `noise` block (method, alpha, planned, done, stoppedEarly, asGoodOrBetter, pValue or null when stopped early, realNetProfit, the list of noise net profits, seed base) to `walkforward.json`. Add `verdictVersion` and `strategySha256` to `finalist.json`. Add a noise section to `report.md`.

### 4. Holdout gate in code (`optimizer/final.py`)

`--final` must refuse unless `--set-from` points at a `finalist.json` with `verdict` = `holds up`, `verdictVersion` = 2, and a `strategySha256` that matches the strategy file. `--set` on its own, or together with `--set-from`, is refused: the finalist cannot be hand-edited on its way to the holdout. Plain refusal messages. The existing once-only ledger stays.

### 5. Dashboard and server

- New run panel, walk-forward only: "Noise test" on by default, with the number of runs (default 99). `serve.mjs` validates it as an integer (0, or 39 to 999) and passes `--noise-runs`. Anything else: 400.
- While it runs: "Noise test: run X of N (Y as good or better so far)".
- Walk-forward tab: the plain sentence for each verdict, including `needs noise test` (neutral style), plus a small plain-SVG histogram of the noise net profits with the real result marked.
- A `walkforward.json` without `verdictVersion` 2 that says `holds up` is shown as "OLD RULES, not trusted" in neutral style.
- Keep every App v1 guard: holdout files never offered, 127.0.0.1 only, Host and Origin checks, Stop kills the whole process tree (also during the noise test).

### 6. Calibration tool: `tools/calibrate_verdict.py`

This proves the verdict with data instead of argument. It makes synthetic datasets with a known answer and counts verdicts.

- Add two options to `tools/make_synthetic.py`:
  - `--volcluster`: each day gets a volatility multiplier that persists from day to day (for example the exp of an AR(1) series). No directional edge.
  - `--drift X`: a constant per-bar log drift (for example 0.0000127, about +25% a year). No timing edge.
- Controls:
  - **A** pure random walk (the default).
  - **B** `--volcluster`.
  - **D** `--drift`.
  - **C** planted edge, `--trend 0.0004`.
- Arguments: `--datasets N` (per no-edge control; C uses `max(4, N // 5)`), `--months 12`, `--trials T`, `--noise-runs R`, `--strategy` (default `strategies/orb.pine`), `--seed`, `--workers`, `--out DIR`. Work in a temp folder by default. Write nothing to `runs/` or `data/`.
- For every dataset record two verdicts from the same real walk-forward: the old rule (v1 thresholds only) and v2.
- Print a table: control, datasets, old-rule "holds up" count, v2 "holds up" count. Then PASS or FAIL:
  - **No-edge bar:** v2 "holds up" across A + B + D together must be at most `k`, where `k` is the smallest count with `P(Binomial(n_total, 0.05) > k) < 0.02`. Compute `k` in code (`math.comb`) and print it.
  - **Edge bar:** v2 "holds up" on at least 75% of the C datasets.
- Exit non-zero on FAIL.
- Cloud size: `--datasets 10 --trials 60 --noise-runs 39`. The PC run is larger and is not your job.

### 7. Docs

- `README.md`: replace the verdict text with v2, in plain words (what the noise test is, why, how long it takes, what `needs noise test` means, the holdout gate).
- `CLAUDE.md`: add the hard rule "A walk-forward verdict only counts with the noise test (verdictVersion 2). The holdout check refuses anything else."
- `runs/README.md`: one line for this work, same style as the existing log. The walk-forward log line now includes the number of noise runs.

## Acceptance checks (run all, paste outputs in the PR)

1. `node scripts/smoke.mjs` ends with `SMOKE PASS`, and `node scripts/check_worker.mjs` passes.
2. `scripts/check_noise.py` (new, plain script, no test framework) passes:
   - same bar count, `time` and `volume` identical to the input;
   - every bar valid: `low <= min(open, close)`, `high >= max(open, close)`, all prices > 0 and on the tick grid;
   - same seed gives the same file; different seeds differ;
   - the sum of `abs(ln(close/open))` is within 1% of the input;
   - averaged over 200 seeds, the total log return is close to the input's (drift kept);
   - on a `--trend 0.0004` file, the correlation between each day's first-hour return and its rest-of-day return is clearly positive in the input and near zero in the noise version;
   - a holdout file is refused.
3. Random-walk file, walk-forward v2: `walkforward.json` has `verdictVersion: 2`, and the verdict is not `holds up` because of the old thresholds alone.
4. Planted-edge file (`--trend 0.0004`): `holds up`, with the noise block filled and the noise section in `report.md`.
5. Same planted-edge file with `--noise-runs 0`: `needs noise test`.
6. Early stop: show one dataset (find one with the calibration seeds) where the basic checks pass, the noise test fails, and `done < planned`.
7. Holdout gate, on synthetic files (`make_synthetic.py --split holdout`): refused with `--set` only; refused for a finalist that says `doesn't hold up`; refused for a v1 finalist; refused when the strategy file changed; accepted once for a v2 `holds up` finalist; refused the second time.
8. Dashboard in app mode on synthetic data: start a walk-forward with the noise test from the New run panel; the progress line shows; the Walk-forward tab shows the sentence and the histogram; Stop during the noise test leaves no engine processes; a bad noise-runs value gets 400; no holdout file is offered. Add a screenshot under `docs/img/` if you can.
9. The two old runs in the repo still open in the dashboard.
10. Memory: show that worker memory does not grow across 39 noise runs (numbers before and after).
11. Calibration at cloud size: paste the table and the PASS line.

## If calibration fails

Fix bugs first. Do **not** change `NOISE_ALPHA`, the basic thresholds, or the pass bars to get a PASS. If the method itself misses a bar (for example control B passes too often), stop, put the numbers in the PR, and say what you think is wrong. That is a useful result.

## Not in scope

- Changing the optimizer, the objectives or the plateau picker.
- Changing the basic thresholds.
- Resuming a stopped walk-forward.
- Correcting for many strategies tried on the same data (the "walk-forward number K" line is the only nod to it; the locked holdout is the real guard).
- Touching real bar files, the holdout files, or anything that places orders.
