# Walk-forward report: mq_orb_hvl_above_nq_wf1

**Verdict: DOESN'T HOLD UP**

- Out-of-sample profit factor 1.29 (needs 1.10 or more): pass.
- Out-of-sample net profit $16,597.00 (needs to be above $0): pass.
- 12 of 19 test months made money (needs at least half): pass.
- Noise test: 5 of the first 71 coin-flip versions did as well or better. Luck alone explains this result: fail.
- Tuning added nothing here: the default settings did better ($26,892.00 vs $16,597.00). Prefer the defaults.
- Buy-and-hold over the same months: +60.68% vs strategy +37.51%.
- This is walk-forward number 3 on this data file. About 1 in 20 strategies with no edge will still pass.

## What was tested

- Strategy: `strategies/futures/orb_hvl/orb_hvl_above.pine` (SHA-256 `2a26033492a8…`)
- Bars: `data/NQ_5m_dev.json` (2024-12-01 to 2026-10-01, SHA-256 `73b0e3cb5fad…`)
- Each fold: search 300 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 10 trades to count.
- Costs: commission cash_per_contract 2.25, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | +37.51% | +63.69% | +60.68% |
| Net profit | $16,597.00 | $26,892.00 | |
| Profit factor | 1.29 | 1.29 | |
| Trades | 154 | | |
| Max drawdown (stitched) | 14.43% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2024-12-01 to 2025-04-01 | 2025-04-01 to 2025-05-01 | Stop (points, above-HVL size)=60.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=60 | 1.85 | 1.65 | 5 | $2,347.50 | $-100.50 | +2.88% |
| 2 | 2025-01-01 to 2025-05-01 | 2025-05-01 to 2025-06-01 | Stop (points, above-HVL size)=60.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=60 | 1.80 | 1.24 | 9 | $1,464.50 | $557.00 | +7.29% |
| 3 | 2025-02-01 to 2025-06-01 | 2025-06-01 to 2025-07-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=120 | 1.67 | 2.82 | 8 | $1,524.00 | $1,544.00 | +7.40% |
| 4 | 2025-03-01 to 2025-07-01 | 2025-07-01 to 2025-08-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=60 | 2.55 | 0.70 | 9 | $-740.50 | $-5,836.00 | +1.82% |
| 5 | 2025-04-01 to 2025-08-01 | 2025-08-01 to 2025-09-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=150 | 1.72 | 2.53 | 11 | $1,885.50 | $9,085.00 | +1.03% |
| 6 | 2025-05-01 to 2025-09-01 | 2025-09-01 to 2025-10-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=150 | 1.77 | 1.11 | 13 | $281.50 | $2,235.50 | +5.49% |
| 7 | 2025-06-01 to 2025-10-01 | 2025-10-01 to 2025-11-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=60 | 1.66 | 0.39 | 7 | $-1,891.50 | $1,406.50 | +4.64% |
| 8 | 2025-07-01 to 2025-11-01 | 2025-11-01 to 2025-12-01 | Stop (points, above-HVL size)=60.0, Target (reward:risk)=3.0, No new entries after (minutes from open)=60 | 1.71 | 0.00 | 1 | $-1,219.50 | $-916.50 | -2.16% |
| 9 | 2025-08-01 to 2025-12-01 | 2025-12-01 to 2026-01-01 | Stop (points, above-HVL size)=50.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=60 | 3.07 | 0.97 | 7 | $-121.50 | $-2,425.00 | -0.13% |
| 10 | 2025-09-01 to 2026-01-01 | 2026-01-01 to 2026-02-01 | Stop (points, above-HVL size)=40.0, Target (reward:risk)=3.0, No new entries after (minutes from open)=240 | 1.62 | 2.04 | 12 | $4,476.00 | $3,851.00 | +0.63% |
| 11 | 2025-10-01 to 2026-02-01 | 2026-02-01 to 2026-03-01 | Stop (points, above-HVL size)=50.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=60 | 1.83 | 4.41 | 4 | $3,492.00 | $5,592.50 | -2.26% |
| 12 | 2025-11-01 to 2026-03-01 | 2026-03-01 to 2026-04-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=3.0, No new entries after (minutes from open)=60 | 2.64 | 0.00 | 2 | $-1,239.00 | $1,522.00 | -2.61% |
| 13 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=2.0, No new entries after (minutes from open)=60 | 1.76 | 1.96 | 10 | $2,930.00 | $4,664.00 | +14.80% |
| 14 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Stop (points, above-HVL size)=40.0, Target (reward:risk)=3.0, No new entries after (minutes from open)=90 | 3.13 | 0.91 | 17 | $-921.50 | $4,674.00 | +10.45% |
| 15 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=2.0, No new entries after (minutes from open)=90 | 1.69 | 1.29 | 5 | $537.50 | $737.50 | +0.18% |
| 16 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=120 | 1.60 | 1.78 | 7 | $1,983.50 | $1,483.50 | -7.36% |
| 17 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=180 | 1.51 | 1.08 | 15 | $227.50 | $-2,592.50 | +3.28% |
| 18 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=240 | 1.35 | 1.42 | 12 | $1,581.00 | $1,410.00 | +4.46% |
| 19 | 2026-06-01 to 2026-10-01 | 2026-10-01 to 2026-11-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 1.38 | 0.00 | 0 | $0.00 | $0.00 | +0.36% |

## Noise test

Each noise run keeps every bar's size and place in time but flips its direction with a fair coin (method `signflip-v1`), then runs the same tune, pick and test procedure. If the real result is not better than almost all of them, luck explains it.

- Real out-of-sample net profit: $16,597.00
- Noise runs: 71 of 99 planned (stopped early: a pass was no longer possible)
- As good or better than the real result: 5 (a pass allows at most 4)
- p-value: not computed (stopped early) (pass if 0.05 or less)
- Noise net profit: lowest -$33,290.00, median -$151.00, highest $35,185.00
- Seeds: 100001 to 100071. Every run is in `noise.jsonl`.

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-07-01 to 2026-10-31):

- Stop (points, above-HVL size): **30.0**
- Target (reward:risk): **1.0**
- No new entries after (minutes from open): **90**

Saved to `finalist.json`. The holdout check only accepts it if the verdict above is **holds up** (with the noise test). It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
