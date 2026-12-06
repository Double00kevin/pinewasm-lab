# NQ opening-range breakout, split by HVL (Dec 6, 2026)

**Bottom line: no tradeable edge yet.** Above-HVL days are the only version that made money, and even that one fails the coin-flip noise test. Below-HVL days broke even at best.

## The rules tested

- Opening range = 8:30 to 9:00 CT high and low.
- After 9:00 CT, a 5-min close above the high goes long; a close below the low goes short. At most one long and one short a day. Flat before the close.
- Stop = 40 points on normal days, 1.6x (64 points) on below-HVL days. Target = 2x the stop. No new entries after 10:30 CT.
- HVL = the prior day's MenthorQ EOD HVL. "Above" means NQ opened more than 0.15% above it (about 30-40 points), "below" more than 0.15% under it. Days in between are "near".
- 1 NQ contract, $2.25 commission a side and 1 tick slippage a side (CME fees not included).
- Data: 5-min NQ bars, Jan 2025 to Sep 30 2026. Holdout (Oct to Nov 2026) not touched.

## Default settings, no tuning

| Version | Trades | Win % | Avg win | Avg loss | Profit factor | Net | Months up |
|---|---|---|---|---|---|---|---|
| Every day | 385 | 37% | 88 pts / $1,745 | 48 pts / $963 | 1.08 | +$19,182 | 52% |
| Above HVL only | 231 | 40% | 74 pts / $1,477 | 40 pts / $806 | 1.23 | +$26,100 | 67% |
| Below HVL only | 118 | 35% | 122 pts / $2,425 | 65 pts / $1,297 | 1.00 | -$466 | 55% |
| Every day, same 40-pt stop both regimes | 385 | 38% | 76 pts / $1,507 | 40 pts / $809 | 1.13 | +$24,312 | 57% |

Profit factor = dollars won ÷ dollars lost. 1.0 is break-even.

Also: "near HVL" days lost money (PF 0.69, 36 trades). Longs made money (PF 1.24); shorts lost (PF 0.92). NQ rose about 60% over this stretch, so the long side had a tailwind.

## Walk-forward and noise test (the repo's real verdict)

Re-tuned every month on the prior 4 months, then tested on the next month (19 test months).

| Version | Out-of-sample net | PF | Months up | Noise test | Verdict |
|---|---|---|---|---|---|
| Every day | -$27,806 | 0.79 | 7 of 19 | not run | Doesn't hold up |
| Above HVL | +$16,597 | 1.29 | 12 of 19 | **fail** (5 of 71 coin-flip runs did as well) | Doesn't hold up |
| Below HVL | -$7,298 | 0.81 | 7 of 19 | not run | Doesn't hold up |

In every version the plain defaults beat the re-tuned settings. Tuning only fit noise.

## VIX check

- **The range finding survives VIX.** With VIX held constant, below-HVL days are still about 30% wider (likely 18% to 43%). Within each VIX band (low under 16.4, mid, high over 18.6), below-HVL days are wider than above-HVL days.
- **The ORB result does not clearly survive.** Above-HVL profits came mostly from mid-VIX days (PF 1.53). Low VIX was flat (PF 1.01). Below-HVL lost on high-VIX days (PF 0.89), and most below-HVL days are high-VIX days.

## Known vs guessed

**Known**
- Below-HVL days are wider, and VIX doesn't explain it away.
- A plain 30-minute ORB on NQ is roughly break-even here after costs.
- Giving below-HVL trades 1.6x wider stops made results worse, not better (PF 1.00 vs 1.08 with normal stops).

**Guessed**
- Above-HVL days may suit breakouts a little better. The noise test says luck could explain it, so treat it as a lead, not a rule.
- The long-only lean probably reflects the up-market, not the setup.

## Notes

- Ran on 5-min bars, not 1-min. Only a 1-min spot-check file exists locally; the 5-min engine matched TradingView trade for trade in earlier parity checks.
- Holdout not opened. No version qualifies for it.

Files: `stats.csv`, `monthly.csv`, `by_regime_vix.csv`, `vix_range_check.csv`, `vix_meta.json` here; walk-forward reports in `runs/mq_orb_hvl_{all,above,below}_nq_wf1/report.md`.

_Backtests only. Past results don't predict future ones._
