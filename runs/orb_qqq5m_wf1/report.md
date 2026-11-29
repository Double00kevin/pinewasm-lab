# Walk-forward report: orb_qqq5m_wf1

**Verdict: NOT ENOUGH TRADES**

- Only 29 trades across all test months; at least 30 are needed to judge.

## What was tested

- Strategy: `strategies/orb.pine` (SHA-256 `d556121ba1ae…`)
- Bars: `data/QQQ_5m_rth_dev.json` (2025-12-01 to 2026-09-30, SHA-256 `fc8c7500db66…`)
- Each fold: search 500 trials on 4 months, pick from a plateau, then run those settings on the next 1 month(s). Step 1 month(s).
- A trial needs at least 10 trades to count.
- Costs: commission cash_per_order 0, slippage 1 tick(s) (strategy's own setting).
- Engine: PineWASM d5c6ffa. Holdout not touched.

## Out-of-sample, all test months together

| | Tuned (picked each fold) | Default settings | Buy and hold |
|---|---|---|---|
| Return (stitched) | -0.46% | +1.48% | +29.70% |
| Net profit | $-115.73 | $406.99 | |
| Profit factor | 0.90 | 1.09 | |
| Trades | 29 | | |
| Max drawdown (stitched) | 1.66% | | |

## Per fold

| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2025-12-01 to 2026-04-01 | 2026-04-01 to 2026-05-01 | Opening range (minutes)=10, Target (multiple of range)=1.5, Stop at range midpoint (else range low)=True, No new entries after (minutes from open)=15, Allow short side=False | 2.10 | 0.82 | 4 | $-30.80 | $734.67 | +14.83% |
| 2 | 2026-01-01 to 2026-05-01 | 2026-05-01 to 2026-06-01 | Opening range (minutes)=30, Target (multiple of range)=3.75, Stop at range midpoint (else range low)=True, No new entries after (minutes from open)=45, Allow short side=False | 3.95 | 0.97 | 7 | $-8.77 | $769.87 | +10.33% |
| 3 | 2026-02-01 to 2026-06-01 | 2026-06-01 to 2026-07-01 | Opening range (minutes)=40, Target (multiple of range)=0.75, Stop at range midpoint (else range low)=False, No new entries after (minutes from open)=45, Allow short side=False | 36.62 | 0.44 | 2 | $-66.82 | $-811.04 | -0.09% |
| 4 | 2026-03-01 to 2026-07-01 | 2026-07-01 to 2026-08-01 | Opening range (minutes)=40, Target (multiple of range)=0.75, Stop at range midpoint (else range low)=False, No new entries after (minutes from open)=45, Allow short side=False | 8.18 | 0.00 | 1 | $-41.82 | $-392.89 | -5.65% |
| 5 | 2026-04-01 to 2026-08-01 | 2026-08-01 to 2026-09-01 | Opening range (minutes)=35, Target (multiple of range)=4.75, Stop at range midpoint (else range low)=False, No new entries after (minutes from open)=45, Allow short side=False | 2.70 | 1.70 | 4 | $119.40 | $87.35 | +4.13% |
| 6 | 2026-05-01 to 2026-09-01 | 2026-09-01 to 2026-10-01 | Opening range (minutes)=10, Target (multiple of range)=0.75, Stop at range midpoint (else range low)=True, No new entries after (minutes from open)=30, Allow short side=False | 1.16 | 0.74 | 11 | $-86.92 | $19.03 | +4.58% |

## Finalist (for the one-time holdout check)

Same picking procedure on the most recent 4 months (2026-06-01 to 2026-09-30):

- Opening range (minutes): **50**
- Target (multiple of range): **1.25**
- Stop at range midpoint (else range low): **False**
- No new entries after (minutes from open): **60**
- Allow short side: **False**

Saved to `finalist.json`. Only run the holdout check if the verdict above is **holds up**. It can be run once.

_Synthetic or real, these are backtests. Past results don't predict future ones._
