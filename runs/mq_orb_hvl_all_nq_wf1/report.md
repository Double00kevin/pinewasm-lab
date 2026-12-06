# Walk-forward report: mq_orb_hvl_all_nq_wf1

**Verdict: DOESN'T HOLD UP**

- Out-of-sample profit factor 0.79 (needs 1.10 or more): fail.
- Out-of-sample net profit -$27,806.00 (needs to be above $0): fail.
- 7 of 19 test months made money (needs at least half): fail.
- Noise test: not run, because the basic checks already failed.
- Tuning added nothing here: the default settings did better ($14,626.00 vs -$27,806.00). Prefer the defaults.
- Buy-and-hold over the same months: +60.68% vs strategy -47.27%.
- This is walk-forward number 4 on this data file. About 1 in 20 strategies with no edge will still pass.

## What was tested

- Strategy: `strategies/futures/orb_hvl/orb_hvl_all.pine` (SHA-256 `d0b0413467b3…`)
- Bars: `data/NQ_5m_dev.json` (2024-12-01 to 2026-10-01, SHA-256 `73b0e3cb5fad…`)
- Each fold: search 300 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 10 trades to count.
- Costs: commission cash_per_contract 2.25, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | -47.27% | +22.40% | +60.68% |
| Net profit | $-27,806.00 | $14,626.00 | |
| Profit factor | 0.79 | 1.08 | |
| Trades | 288 | | |
| Max drawdown (stitched) | 60.91% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2024-12-01 to 2025-04-01 | 2025-04-01 to 2025-05-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=60 | 1.26 | 2.22 | 15 | $4,602.50 | $170.50 | +2.88% |
| 2 | 2025-01-01 to 2025-05-01 | 2025-05-01 to 2025-06-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=210 | 1.32 | 1.43 | 23 | $2,681.50 | $3,865.00 | +7.29% |
| 3 | 2025-02-01 to 2025-06-01 | 2025-06-01 to 2025-07-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=210 | 1.51 | 2.04 | 15 | $3,197.50 | $-1,394.50 | +7.40% |
| 4 | 2025-03-01 to 2025-07-01 | 2025-07-01 to 2025-08-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=60 | 1.98 | 0.79 | 11 | $-764.50 | $-4,799.50 | +1.82% |
| 5 | 2025-04-01 to 2025-08-01 | 2025-08-01 to 2025-09-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=60 | 1.54 | 0.85 | 14 | $-588.00 | $9,558.00 | +1.03% |
| 6 | 2025-05-01 to 2025-09-01 | 2025-09-01 to 2025-10-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=150 | 1.44 | 1.35 | 15 | $1,447.50 | $131.50 | +5.49% |
| 7 | 2025-06-01 to 2025-10-01 | 2025-10-01 to 2025-11-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 1.74 | 0.98 | 17 | $-71.50 | $-1,065.50 | +4.64% |
| 8 | 2025-07-01 to 2025-11-01 | 2025-11-01 to 2025-12-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=150 | 1.45 | 1.00 | 19 | $24.50 | $428.50 | -2.16% |
| 9 | 2025-08-01 to 2025-12-01 | 2025-12-01 to 2026-01-01 | Stop (points, above-HVL size)=50.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=150 | 1.37 | 0.68 | 15 | $-3,097.50 | $-3,373.00 | -0.13% |
| 10 | 2025-09-01 to 2026-01-01 | 2026-01-01 to 2026-02-01 | Stop (points, above-HVL size)=50.0, Target (reward:risk)=3.0, No new entries after (minutes from open)=180 | 1.27 | 0.62 | 19 | $-5,015.50 | $5,354.50 | +0.63% |
| 11 | 2025-10-01 to 2026-02-01 | 2026-02-01 to 2026-03-01 | Stop (points, above-HVL size)=50.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=60 | 1.15 | 0.66 | 13 | $-4,043.50 | $-1,316.50 | -2.26% |
| 12 | 2025-11-01 to 2026-03-01 | 2026-03-01 to 2026-04-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=2.0, No new entries after (minutes from open)=150 | 1.14 | 0.20 | 19 | $-12,030.50 | $-9,682.00 | -2.61% |
| 13 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=60 | 0.95 | 5.51 | 12 | $3,626.00 | $5,940.00 | +14.80% |
| 14 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Stop (points, above-HVL size)=40.0, Target (reward:risk)=3.0, No new entries after (minutes from open)=60 | 1.49 | 0.47 | 14 | $-5,373.00 | $6,420.00 | +10.45% |
| 15 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Stop (points, above-HVL size)=100.0, Target (reward:risk)=2.0, No new entries after (minutes from open)=60 | 1.25 | 0.53 | 10 | $-8,785.00 | $7,077.50 | +0.18% |
| 16 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=120 | 1.30 | 0.93 | 20 | $-570.00 | $4,845.00 | -7.36% |
| 17 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=210 | 1.79 | 0.51 | 20 | $-4,220.00 | $-6,016.00 | +3.28% |
| 18 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=240 | 1.51 | 1.23 | 17 | $1,173.50 | $-1,517.50 | +4.46% |
| 19 | 2026-06-01 to 2026-10-01 | 2026-10-01 to 2026-11-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=240 | 1.27 | 0.00 | 0 | $0.00 | $0.00 | +0.36% |

## Noise test

Each noise run keeps every bar's size and place in time but flips its direction with a fair coin (method `signflip-v1`), then runs the same tune, pick and test procedure. If the real result is not better than almost all of them, luck explains it.

Not run: the basic checks failed.

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-07-01 to 2026-10-31):

- Stop (points, above-HVL size): **20.0**
- Target (reward:risk): **1.0**
- No new entries after (minutes from open): **60**

Saved to `finalist.json`. The holdout check only accepts it if the verdict above is **holds up** (with the noise test). It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
