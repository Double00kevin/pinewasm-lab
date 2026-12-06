# Run log

Every strategy and every search that is tried goes here, newest last. This is what keeps the holdout honest.

## Datasets (local only, git-ignored)

| File | Bars | Range (New York) | Use |
| --- | --- | --- | --- |
| `data/QQQ_5m_rth.json` | 19,428 | 2025-12-01 → 2026-11-27 | Full set. Don't tune on it. |
| `data/QQQ_5m_rth_dev.json` | 16,266 | 2025-12-01 → 2026-09-30 | Tuning and walk-forward only |
| `data/QQQ_5m_rth_holdout.json` | 3,162 | 2026-10-01 → 2026-11-27 | **LOCKED.** Opened once, for the finalist |

Source: MooMoo connector `quote_history_kline`, 5-min, unadjusted, regular hours. MooMoo `time_key` is the bar end; it's shifted to the bar start. Checked: 250 days, no gaps, no bad price bars. Missing days are exactly the NYSE holidays; Dec 24 and Nov 27 are 1:00 PM early closes.

Rebuild: `tools/merge_moomoo.py` (from raw connector dumps), then `python tools/split_holdout.py data/QQQ_5m_rth.json 2026-10-01`.

## What writes here

- `search` and `walkforward` add one line to the Log below when they start. Each study gets its own folder with `study.json` (file hashes, date range, settings, engine commit) and, for walk-forward, `walkforward.json`, `report.md` and `finalist.json`. Trial files (`*trials*.jsonl`) are git-ignored.
- `search --final` adds a FINAL line and a row in `holdout_ledger.jsonl`, which blocks a second holdout run for the same holdout file and strategy.

## Log

- **2026-11-27:** Default settings of orb, vwap_pullback and ema_atr were run once on the FULL set during the smoke test (all slightly negative: PF 0.98 / 0.44 / 0.87). Nothing was tuned or selected. Noted here because the holdout months were included in that one look.
- **2026-11-27:** Phase 3 parity check, ORB defaults, Sep 1–29, 2026 (dev set): PineWASM matched TradingView 14/14 trades, net $110.11 in both. See `runs/parity/RESULT.md`.
- **2026-11-27:** search `orb_qqq5m_first`: `strategies/orb.pine` on `data/QQQ_5m_rth_dev.json` (2025-12-01 → 2026-09-30), 200 trials, NSGA-II, min 10 trades.
- **2026-11-29:** walk-forward `orb_qqq5m_wf1`: `strategies/orb.pine` on `data/QQQ_5m_rth_dev.json` (2025-12-01 → 2026-09-30), tune 4 mo / test 1 mo / step 1 mo, 500 trials per fold.
- **2026-11-29:** walk-forward `ema_atr_qqq5m_wf1`: `strategies/ema_atr.pine` on `data/QQQ_5m_rth_dev.json` (2025-12-01 → 2026-09-30), tune 4 mo / test 1 mo / step 1 mo, 500 trials per fold.
- **2026-11-29:** Parity checks: EMA/ATR 34/34 (Sep 2026) and VWAP pullback 17/17 (Jun-Sep 2026) on TradingView's bars. VWAP on MooMoo bars matched 11/17 because the feeds report different volume. See `runs/parity/RESULT.md`.
- **2026-11-29:** NQ futures data: `data/NQ_5m.json` (MooMoo continuous front month, 5-min, Dec 1 2024 - Nov 27 2026, 141,060 bars). Dev set to Sep 30 2026 (129,633 bars); **holdout LOCKED** Oct 1 - Nov 27 2026 (11,427 bars). Futures ORB parity vs TradingView NQ1!: 10/10 trades, $16,895 in both. Fixed an engine memory leak (close_all/exit while flat) in all strategies; stock parity re-confirmed 14/14, 34/34, 17/17.
- **2026-11-29:** search `nq_orb_live`: `strategies/futures/orb.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), 10000 trials, NSGA-II, min 30 trades.
- **2026-11-29:** App v1 acceptance tests (cloud, synthetic random-walk data only: `data/X_dev.json`, `X_forward.json`, `X_holdout.json`; study folders kept out of the repo): search orb 200 trials; walk-forward orb and ema_atr (100 and 60 trials per fold); two 20,000-trial searches stopped after ~6 s. No real data touched. Both random-walk walk-forwards said "holds up" at these small trial counts.
- **2026-11-29:** search `orb_qqq_5m_rth_dev_search_20261129-1531`: `strategies/orb.pine` on `data/QQQ_5m_rth_dev.json` (2025-12-01 → 2026-09-30), 200 trials, NSGA-II, min 30 trades.
- **2026-11-29:** search `futures-orb_nq_5m_dev_search_20261129-1531`: `strategies/futures/orb.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), 20000 trials, NSGA-II, min 30 trades.
- **2026-12-02:** Verdict v2 acceptance tests (cloud, synthetic data only, in temp folders; no real data touched, nothing tuned on real data): coin-flip noise test (`optimizer/noise.py`, signflip-v1) added to walk-forward, holdout gate in code, calibration tool. Cloud calibration: 34 synthetic walk-forwards (random walk, volatility clusters, drift, planted edge), 60 trials per fold, noise test up to 39 runs. From now on the walk-forward log line includes the number of noise runs.
- **2026-12-05:** weekly refresh: NQ +1380 bars (last bar 2026-12-04 16:55 ET), QQQ +390 bars (last bar 2026-12-04 15:55 ET); checks: ok (0 overlap mismatches, 0 bad OHLC, 0 gaps). Note: the 4-day NQ window 12-01→12-05 hit the 1000-bar cap, so it was re-pulled as 12-01→12-03 and 12-03→12-05.
- **2026-12-05:** walk-forward `mq_putsupport_5m_nq_wf1`: `strategies/futures/mq_put_support/put_support_reclaim_5m.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), tune 4 mo / test 1 mo / step 1 mo, 300 trials per fold, noise test up to 99 runs.
- **2026-12-05:** walk-forward `mq_putsupport_fast_nq_wf1`: `strategies/futures/mq_put_support/put_support_reclaim_fast.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), tune 4 mo / test 1 mo / step 1 mo, 300 trials per fold, noise test up to 99 runs.
- **2026-12-05:** Before the two walk-forwards above, both MenthorQ Put Support strategies were run once with default settings on `data/NQ_5m_dev.json` as a wiring check (5m close: 117 trades, net $8,173; fast: 135 trades, net $16,022). Nothing was tuned from that look. Levels: `strategies/futures/mq_put_support/build.py` from the MenthorQ EOD CSV (project files, menthorq-history/), dev dates only; the holdout was not read. Also a plain count on dev bars: NQ closed the regular session above the prior day's Put Support on 87.5% of 449 sessions, but on the 86 days price touched it, only 34.9% closed back above.
- **2026-12-05:** descriptive study `mq_hvl_regime_nq5m`: NQ RTH sessions grouped by open vs prior-day MenthorQ HVL (`research/mq_hvl_regime/study.py`, `data/NQ_5m.json`, Jan 2025 → Dec 2026). Holdout dates skipped. No strategy, nothing tuned.
- **2026-12-05:** walk-forward `mq_orb_hvl_above_nq_wf1`: `strategies/futures/orb_hvl/orb_hvl_above.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), tune 4 mo / test 1 mo / step 1 mo, 300 trials per fold, noise test up to 99 runs.
- **2026-12-05:** walk-forward `mq_orb_hvl_all_nq_wf1`: `strategies/futures/orb_hvl/orb_hvl_all.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), tune 4 mo / test 1 mo / step 1 mo, 300 trials per fold, noise test up to 99 runs.
- **2026-12-05:** walk-forward `mq_orb_hvl_below_nq_wf1`: `strategies/futures/orb_hvl/orb_hvl_below.pine` on `data/NQ_5m_dev.json` (2024-12-01 → 2026-10-01), tune 4 mo / test 1 mo / step 1 mo, 300 trials per fold, noise test up to 99 runs.
- **2026-12-05:** Before the three ORB x HVL walk-forwards above, each version (every day, above HVL, below HVL, every day with one stop size) was run once with default settings on `data/NQ_5m_dev.json` (`research/mq_orb_hvl/run_defaults.mjs`), plus a VIX check using prior-day VIX closes from the Schwab gateway (`research/mq_orb_hvl/analyze.py`). Nothing was tuned from that look; holdout not read. Results: `runs/mq_orb_hvl_nq5m/cheat_sheet.md`.
