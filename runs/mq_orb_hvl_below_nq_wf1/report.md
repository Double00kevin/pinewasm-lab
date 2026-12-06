# Walk-forward report: mq_orb_hvl_below_nq_wf1

**Verdict: DOESN'T HOLD UP**

- Out-of-sample profit factor 0.81 (needs 1.10 or more): fail.
- Out-of-sample net profit -$7,297.50 (needs to be above $0): fail.
- 7 of 19 test months made money (needs at least half): fail. 2 of them sat out (no settings with enough trades) and count as not profitable.
- Noise test: not run, because the basic checks already failed.
- Tuning added nothing here: the default settings did better (-$1,817.00 vs -$7,297.50). Prefer the defaults.
- Buy-and-hold over the same months: +60.68% vs strategy -16.88%.
- This is walk-forward number 5 on this data file. About 1 in 20 strategies with no edge will still pass.

## What was tested

- Strategy: `strategies/futures/orb_hvl/orb_hvl_below.pine` (SHA-256 `c60c77c33d9a…`)
- Bars: `data/NQ_5m_dev.json` (2024-12-01 to 2026-10-01, SHA-256 `73b0e3cb5fad…`)
- Each fold: search 300 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 10 trades to count.
- Costs: commission cash_per_contract 2.25, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | -16.88% | -8.20% | +60.68% |
| Net profit | $-7,297.50 | $-1,817.00 | |
| Profit factor | 0.81 | 0.98 | |
| Trades | 65 | | |
| Max drawdown (stitched) | 33.45% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2024-12-01 to 2025-04-01 | 2025-04-01 to 2025-05-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 1.62 | 3.42 | 9 | $4,659.50 | $1,080.50 | +2.88% |
| 2 | 2025-01-01 to 2025-05-01 | 2025-05-01 to 2025-06-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=60 | 1.86 | 0.98 | 4 | $-38.00 | $2,522.00 | +7.29% |
| 3 | 2025-02-01 to 2025-06-01 | 2025-06-01 to 2025-07-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 1.86 | inf (no losses) | 1 | $935.50 | $-1,309.50 | +7.40% |
| 4 | 2025-03-01 to 2025-07-01 | 2025-07-01 to 2025-08-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 1.95 | 0.00 | 0 | $0.00 | $0.00 | +1.82% |
| 5 | 2025-04-01 to 2025-08-01 | 2025-08-01 to 2025-09-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=210 | 1.94 | inf (no losses) | 3 | $2,491.50 | $1,271.00 | +1.03% |
| 6 | 2025-05-01 to 2025-09-01 | 2025-09-01 to 2025-10-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=240 | 1.52 | inf (no losses) | 1 | $1,595.50 | $-1,289.50 | +5.49% |
| 7 | 2025-06-01 to 2025-10-01 | 2025-10-01 to 2025-11-01 | none (too few trades) | – | – | – | – | $-28.50 | +4.64% |
| 8 | 2025-07-01 to 2025-11-01 | 2025-11-01 to 2025-12-01 | none (too few trades) | – | – | – | – | $-250.50 | -2.16% |
| 9 | 2025-08-01 to 2025-12-01 | 2025-12-01 to 2026-01-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=120 | 1.61 | 0.00 | 2 | $-1,944.00 | $681.00 | -0.13% |
| 10 | 2025-09-01 to 2026-01-01 | 2026-01-01 to 2026-02-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=120 | 1.10 | 0.48 | 3 | $-1,023.50 | $-63.50 | +0.63% |
| 11 | 2025-10-01 to 2026-02-01 | 2026-02-01 to 2026-03-01 | Stop (points, above-HVL size)=40.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=120 | 1.02 | 0.63 | 10 | $-3,370.00 | $-5,295.00 | -2.26% |
| 12 | 2025-11-01 to 2026-03-01 | 2026-03-01 to 2026-04-01 | Stop (points, above-HVL size)=40.0, Target (reward:risk)=1.5, No new entries after (minutes from open)=120 | 0.97 | 0.15 | 11 | $-11,034.50 | $-10,394.50 | -2.61% |
| 13 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 0.70 | inf (no losses) | 2 | $1,281.00 | $1,276.00 | +14.80% |
| 14 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=90 | 0.82 | 0.00 | 1 | $-659.50 | $2,545.50 | +10.45% |
| 15 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=60 | 1.21 | 0.67 | 5 | $-652.50 | $6,340.00 | +0.18% |
| 16 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=2.0, No new entries after (minutes from open)=60 | 1.22 | 1.45 | 7 | $1,183.50 | $4,990.50 | -7.36% |
| 17 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Stop (points, above-HVL size)=30.0, Target (reward:risk)=1.0, No new entries after (minutes from open)=240 | 2.58 | 0.48 | 3 | $-1,023.50 | $-2,609.00 | +3.28% |
| 18 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=2.5, No new entries after (minutes from open)=120 | 1.46 | 1.24 | 3 | $301.50 | $-1,283.50 | +4.46% |
| 19 | 2026-06-01 to 2026-10-01 | 2026-10-01 to 2026-11-01 | Stop (points, above-HVL size)=20.0, Target (reward:risk)=2.0, No new entries after (minutes from open)=60 | 1.56 | 0.00 | 0 | $0.00 | $0.00 | +0.36% |

## Noise test

Each noise run keeps every bar's size and place in time but flips its direction with a fair coin (method `signflip-v1`), then runs the same tune, pick and test procedure. If the real result is not better than almost all of them, luck explains it.

Not run: the basic checks failed.

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-07-01 to 2026-10-31):

- Stop (points, above-HVL size): **20.0**
- Target (reward:risk): **1.0**
- No new entries after (minutes from open): **240**

Saved to `finalist.json`. The holdout check only accepts it if the verdict above is **holds up** (with the noise test). It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
