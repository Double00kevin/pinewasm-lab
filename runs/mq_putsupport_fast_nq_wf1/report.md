# Walk-forward report: mq_putsupport_fast_nq_wf1

**Verdict: DOESN'T HOLD UP**

- Out-of-sample profit factor 0.94 (needs 1.10 or more): fail.
- Out-of-sample net profit -$1,555.00 (needs to be above $0): fail.
- 5 of 19 test months made money (needs at least half): fail.
- Noise test: not run, because the basic checks already failed.
- Tuning added nothing here: the default settings did better ($15,957.00 vs -$1,555.00). Prefer the defaults.
- Buy-and-hold over the same months: +60.68% vs strategy -3.64%.
- This is walk-forward number 2 on this data file. About 1 in 20 strategies with no edge will still pass.

## What was tested

- Strategy: `strategies/futures/mq_put_support/put_support_reclaim_fast.pine` (SHA-256 `0a8cfbcec01e…`)
- Bars: `data/NQ_5m_dev.json` (2024-12-01 to 2026-10-01, SHA-256 `73b0e3cb5fad…`)
- Each fold: search 300 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 10 trades to count.
- Costs: commission cash_per_contract 2.25, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | -3.64% | +34.29% | +60.68% |
| Net profit | $-1,555.00 | $15,957.00 | |
| Profit factor | 0.94 | 1.45 | |
| Trades | 80 | | |
| Max drawdown (stitched) | 15.27% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2024-12-01 to 2025-04-01 | 2025-04-01 to 2025-05-01 | Target (points above fill)=150.0, No new entries after (minutes from open)=360, Max trades per day=1, Touch tolerance (points above level)=10.0 | 2.33 | 0.70 | 9 | $-1,290.50 | $7,658.50 | +2.88% |
| 2 | 2025-01-01 to 2025-05-01 | 2025-05-01 to 2025-06-01 | Target (points above fill)=50.0, No new entries after (minutes from open)=270, Max trades per day=1, Touch tolerance (points above level)=10.0 | 1.83 | 2.62 | 4 | $1,232.00 | $494.00 | +7.29% |
| 3 | 2025-02-01 to 2025-06-01 | 2025-06-01 to 2025-07-01 | Target (points above fill)=40.0, No new entries after (minutes from open)=300, Max trades per day=1, Touch tolerance (points above level)=15.0 | 2.13 | 0.79 | 5 | $-517.50 | $2,999.50 | +7.40% |
| 4 | 2025-03-01 to 2025-07-01 | 2025-07-01 to 2025-08-01 | Target (points above fill)=50.0, No new entries after (minutes from open)=300, Max trades per day=1, Touch tolerance (points above level)=0.0 | 2.10 | 0.00 | 4 | $-1,203.00 | $93.50 | +1.82% |
| 5 | 2025-04-01 to 2025-08-01 | 2025-08-01 to 2025-09-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=300, Max trades per day=1, Touch tolerance (points above level)=10.0 | 1.81 | 0.00 | 1 | $-159.50 | $-209.00 | +1.03% |
| 6 | 2025-05-01 to 2025-09-01 | 2025-09-01 to 2025-10-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=270, Max trades per day=1, Touch tolerance (points above level)=5.0 | 2.66 | 0.66 | 2 | $-99.00 | $-928.50 | +5.49% |
| 7 | 2025-06-01 to 2025-10-01 | 2025-10-01 to 2025-11-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=360, Max trades per day=1, Touch tolerance (points above level)=0.0 | 2.16 | 7.29 | 5 | $1,537.50 | $1,240.00 | +4.64% |
| 8 | 2025-07-01 to 2025-11-01 | 2025-11-01 to 2025-12-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=300, Max trades per day=1, Touch tolerance (points above level)=0.0 | 3.94 | 10.99 | 6 | $2,088.00 | $5,600.50 | -2.16% |
| 9 | 2025-08-01 to 2025-12-01 | 2025-12-01 to 2026-01-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=330, Max trades per day=1, Touch tolerance (points above level)=5.0 | 4.93 | inf (no losses) | 4 | $1,582.00 | $2,118.50 | -0.13% |
| 10 | 2025-09-01 to 2026-01-01 | 2026-01-01 to 2026-02-01 | Target (points above fill)=40.0, No new entries after (minutes from open)=150, Max trades per day=1, Touch tolerance (points above level)=0.0 | 11.88 | 0.00 | 0 | $0.00 | $0.00 | +0.63% |
| 11 | 2025-10-01 to 2026-02-01 | 2026-02-01 to 2026-03-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=300, Max trades per day=1, Touch tolerance (points above level)=0.0 | 11.61 | 0.67 | 4 | $-348.00 | $-2,561.50 | -2.26% |
| 12 | 2025-11-01 to 2026-03-01 | 2026-03-01 to 2026-04-01 | Target (points above fill)=30.0, No new entries after (minutes from open)=90, Max trades per day=1, Touch tolerance (points above level)=0.0 | 10.78 | 0.00 | 0 | $0.00 | $-649.00 | -2.61% |
| 13 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Target (points above fill)=40.0, No new entries after (minutes from open)=90, Max trades per day=2, Touch tolerance (points above level)=0.0 | 1.16 | 7.61 | 2 | $691.00 | $691.00 | +14.80% |
| 14 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Target (points above fill)=50.0, No new entries after (minutes from open)=150, Max trades per day=3, Touch tolerance (points above level)=10.0 | 1.85 | 0.35 | 7 | $-3,726.50 | $-3,087.00 | +10.45% |
| 15 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Target (points above fill)=30.0, No new entries after (minutes from open)=150, Max trades per day=2, Touch tolerance (points above level)=20.0 | 0.98 | 0.65 | 4 | $-838.00 | $2,308.00 | +0.18% |
| 16 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=240, Max trades per day=3, Touch tolerance (points above level)=0.0 | 1.81 | 0.96 | 8 | $-156.00 | $653.50 | -7.36% |
| 17 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=360, Max trades per day=3, Touch tolerance (points above level)=5.0 | 1.71 | 0.91 | 15 | $-347.50 | $-465.00 | +3.28% |
| 18 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=300, Max trades per day=3, Touch tolerance (points above level)=15.0 | 1.39 | 0.00 | 0 | $0.00 | $0.00 | +4.46% |
| 19 | 2026-06-01 to 2026-10-01 | 2026-10-01 to 2026-11-01 | Target (points above fill)=50.0, No new entries after (minutes from open)=30, Max trades per day=3, Touch tolerance (points above level)=10.0 | 1.68 | 0.00 | 0 | $0.00 | $0.00 | +0.36% |

## Noise test

Each noise run keeps every bar's size and place in time but flips its direction with a fair coin (method `signflip-v1`), then runs the same tune, pick and test procedure. If the real result is not better than almost all of them, luck explains it.

Not run: the basic checks failed.

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-07-01 to 2026-10-31):

- Target (points above fill): **60.0**
- No new entries after (minutes from open): **60**
- Max trades per day: **2**
- Touch tolerance (points above level): **20.0**

Saved to `finalist.json`. The holdout check only accepts it if the verdict above is **holds up** (with the noise test). It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
