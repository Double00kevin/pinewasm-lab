# Walk-forward report: mq_putsupport_5m_nq_wf1

**Verdict: DOESN'T HOLD UP**

- Out-of-sample profit factor 1.55 (needs 1.10 or more): pass.
- Out-of-sample net profit $15,362.00 (needs to be above $0): pass.
- 9 of 19 test months made money (needs at least half): fail.
- Noise test: not run, because the basic checks already failed.
- For comparison, the default settings made $9,065.50 in the same test months (tuned did better).
- Buy-and-hold over the same months: +60.68% vs strategy +33.82%.
- This is walk-forward number 1 on this data file. About 1 in 20 strategies with no edge will still pass.

## What was tested

- Strategy: `strategies/futures/mq_put_support/put_support_reclaim_5m.pine` (SHA-256 `1ee9d0900588…`)
- Bars: `data/NQ_5m_dev.json` (2024-12-01 to 2026-10-01, SHA-256 `73b0e3cb5fad…`)
- Each fold: search 300 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 10 trades to count.
- Costs: commission cash_per_contract 2.25, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | +33.82% | +18.07% | +60.68% |
| Net profit | $15,362.00 | $9,065.50 | |
| Profit factor | 1.55 | 1.23 | |
| Trades | 94 | | |
| Max drawdown (stitched) | 12.00% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2024-12-01 to 2025-04-01 | 2025-04-01 to 2025-05-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=330, Max trades per day=3, Touch tolerance (points above level)=10.0 | 1.78 | 1.75 | 22 | $7,211.00 | $4,498.00 | +2.88% |
| 2 | 2025-01-01 to 2025-05-01 | 2025-05-01 to 2025-06-01 | Target (points above fill)=130.0, No new entries after (minutes from open)=210, Max trades per day=1, Touch tolerance (points above level)=15.0 | 1.57 | 3.42 | 3 | $1,836.50 | $394.00 | +7.29% |
| 3 | 2025-02-01 to 2025-06-01 | 2025-06-01 to 2025-07-01 | Target (points above fill)=150.0, No new entries after (minutes from open)=120, Max trades per day=1, Touch tolerance (points above level)=15.0 | 2.21 | 0.92 | 4 | $-258.00 | $2,814.00 | +7.40% |
| 4 | 2025-03-01 to 2025-07-01 | 2025-07-01 to 2025-08-01 | Target (points above fill)=40.0, No new entries after (minutes from open)=270, Max trades per day=3, Touch tolerance (points above level)=0.0 | 1.84 | 0.36 | 7 | $-1,421.50 | $-3,071.50 | +1.82% |
| 5 | 2025-04-01 to 2025-08-01 | 2025-08-01 to 2025-09-01 | Target (points above fill)=30.0, No new entries after (minutes from open)=120, Max trades per day=1, Touch tolerance (points above level)=5.0 | 1.49 | 0.00 | 1 | $-464.50 | $-464.50 | +1.03% |
| 6 | 2025-05-01 to 2025-09-01 | 2025-09-01 to 2025-10-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=270, Max trades per day=1, Touch tolerance (points above level)=5.0 | 1.96 | inf (no losses) | 1 | $195.50 | $-634.00 | +5.49% |
| 7 | 2025-06-01 to 2025-10-01 | 2025-10-01 to 2025-11-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=360, Max trades per day=1, Touch tolerance (points above level)=5.0 | 1.78 | 1.23 | 5 | $222.50 | $-905.00 | +4.64% |
| 8 | 2025-07-01 to 2025-11-01 | 2025-11-01 to 2025-12-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=180, Max trades per day=2, Touch tolerance (points above level)=0.0 | 1.25 | 6.36 | 9 | $4,204.50 | $4,429.50 | -2.16% |
| 9 | 2025-08-01 to 2025-12-01 | 2025-12-01 to 2026-01-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=300, Max trades per day=1, Touch tolerance (points above level)=0.0 | 5.30 | inf (no losses) | 4 | $917.00 | $2,118.50 | -0.13% |
| 10 | 2025-09-01 to 2026-01-01 | 2026-01-01 to 2026-02-01 | Target (points above fill)=20.0, No new entries after (minutes from open)=60, Max trades per day=1, Touch tolerance (points above level)=15.0 | 13.26 | 0.00 | 0 | $0.00 | $0.00 | +0.63% |
| 11 | 2025-10-01 to 2026-02-01 | 2026-02-01 to 2026-03-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=150, Max trades per day=1, Touch tolerance (points above level)=0.0 | 12.77 | 0.37 | 3 | $-653.50 | $-2,537.00 | -2.26% |
| 12 | 2025-11-01 to 2026-03-01 | 2026-03-01 to 2026-04-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=90, Max trades per day=1, Touch tolerance (points above level)=0.0 | 28.88 | 0.00 | 0 | $0.00 | $-259.50 | -2.61% |
| 13 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Target (points above fill)=60.0, No new entries after (minutes from open)=120, Max trades per day=3, Touch tolerance (points above level)=0.0 | 1.52 | 6.65 | 3 | $2,031.50 | $436.00 | +14.80% |
| 14 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=300, Max trades per day=3, Touch tolerance (points above level)=10.0 | 1.12 | 0.95 | 8 | $-166.00 | $-997.50 | +10.45% |
| 15 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=270, Max trades per day=2, Touch tolerance (points above level)=10.0 | 0.89 | 0.45 | 6 | $-947.00 | $-367.00 | +0.18% |
| 16 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=270, Max trades per day=2, Touch tolerance (points above level)=10.0 | 0.92 | 1.99 | 5 | $1,472.50 | $2,223.00 | -7.36% |
| 17 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=330, Max trades per day=3, Touch tolerance (points above level)=15.0 | 1.57 | 1.61 | 13 | $1,181.50 | $1,388.50 | +3.28% |
| 18 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Target (points above fill)=10.0, No new entries after (minutes from open)=240, Max trades per day=2, Touch tolerance (points above level)=15.0 | 1.58 | 0.00 | 0 | $0.00 | $0.00 | +4.46% |
| 19 | 2026-06-01 to 2026-10-01 | 2026-10-01 to 2026-11-01 | Target (points above fill)=40.0, No new entries after (minutes from open)=150, Max trades per day=2, Touch tolerance (points above level)=5.0 | 2.13 | 0.00 | 0 | $0.00 | $0.00 | +0.36% |

## Noise test

Each noise run keeps every bar's size and place in time but flips its direction with a fair coin (method `signflip-v1`), then runs the same tune, pick and test procedure. If the real result is not better than almost all of them, luck explains it.

Not run: the basic checks failed.

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-07-01 to 2026-10-31):

- Target (points above fill): **30.0**
- No new entries after (minutes from open): **330**
- Max trades per day: **2**
- Touch tolerance (points above level): **10.0**

Saved to `finalist.json`. The holdout check only accepts it if the verdict above is **holds up** (with the noise test). It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
