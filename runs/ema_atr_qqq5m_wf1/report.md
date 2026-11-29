# Walk-forward report: ema_atr_qqq5m_wf1

**Verdict: DOESN'T HOLD UP**

- Out-of-sample profit factor 0.65 (needs 1.10 or more): fail.
- Out-of-sample net profit $-515.84 (needs to be above $0): fail.
- 4 of 6 test months made money (needs at least half): pass.
- For comparison, the default settings made $495.56 in the same test months (tuning did not beat the defaults).
- Buy-and-hold over the same months: +29.70% vs strategy -2.06%.

## What was tested

- Strategy: `strategies/ema_atr.pine` (SHA-256 `16de494716a8…`)
- Bars: `data/QQQ_5m_rth_dev.json` (2025-12-01 to 2026-09-30, SHA-256 `fc8c7500db66…`)
- Each fold: search 500 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 30 trades to count.
- Costs: commission cash_per_order 0, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | -2.06% | +1.81% | +29.70% |
| Net profit | $-515.84 | $495.56 | |
| Profit factor | 0.65 | 1.08 | |
| Trades | 79 | | |
| Max drawdown (stitched) | 3.28% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Fast EMA=47, Slow EMA=49, ATR length=38, Stop (x ATR)=0.75, Target (x stop distance)=1.0 | 1.61 | 1.04 | 8 | $4.34 | $976.51 | +14.83% |
| 2 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Fast EMA=7, Slow EMA=169, ATR length=29, Stop (x ATR)=0.5, Target (x stop distance)=1.5 | 1.55 | 1.36 | 4 | $16.10 | $710.33 | +10.33% |
| 3 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Fast EMA=4, Slow EMA=172, ATR length=15, Stop (x ATR)=1.0, Target (x stop distance)=0.75 | 1.85 | 0.43 | 23 | $-472.60 | $120.55 | -0.09% |
| 4 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Fast EMA=19, Slow EMA=43, ATR length=40, Stop (x ATR)=0.5, Target (x stop distance)=2.25 | 1.44 | 0.55 | 18 | $-164.37 | $-721.96 | -5.65% |
| 5 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Fast EMA=9, Slow EMA=150, ATR length=13, Stop (x ATR)=0.5, Target (x stop distance)=0.5 | 2.08 | 1.68 | 13 | $30.61 | $-620.33 | +4.13% |
| 6 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Fast EMA=8, Slow EMA=106, ATR length=21, Stop (x ATR)=0.5, Target (x stop distance)=1.25 | 1.80 | 1.86 | 13 | $70.08 | $30.46 | +4.58% |

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-06-01 to 2026-09-30):

- Fast EMA: **7**
- Slow EMA: **89**
- ATR length: **11**
- Stop (x ATR): **1.0**
- Target (x stop distance): **0.5**

Saved to `finalist.json`. Only run the holdout check if the verdict above is **holds up**. It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
