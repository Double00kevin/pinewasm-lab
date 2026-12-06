# NQ at MenthorQ levels: first-touch cheat sheet

Descriptive study, not a strategy. Built Dec 5, 2026 by `research/mq_level_reactions/study.py`.

**Data:** NQ continuous front month, 5-minute bars (MooMoo, `data/NQ_5m.json`). 1-minute was not possible: OpenD was not running.
MenthorQ EOD levels, Jan 2, 2025 to Dec 4, 2026. A row dated D is used only for the next session.
420 sessions used. Skipped: the locked holdout (Oct 1 to Nov 28, 2026), 36 sessions around contract rolls, and 22 with no levels yet.

**How to read it**
- *Touch:* a 5-minute bar comes within 5 NQ points of the level. Only the first touch per session half (regular hours, overnight) counts.
- *Bounce +20 first:* after the touch bar, price went 20 points the bounce way (off the level) before it went 20 points through it, within 30 minutes. Bars that did both are left out.
- *Fake-line +20 first:* the same test on made-up lines 50 points above and below each real level. This is the "any line" baseline.
- *Typical bounce / heat, 15 min:* median best move away from the level, and median move through it, in the 15 minutes after the touch bar. Heat is roughly "how far a stop at the level gets tested".
- *Through it at 30 min:* the 5-minute close 30 minutes later is more than 5 points past the level.
- *Regime:* price above or below the HVL in force (the prior day's HVL).
- THIN = fewer than 20 touches. Ignore those rows.

### Regular hours (8:30 AM to 3:00 PM CT)

| Level | Regime | Touches | Mostly hit from | Bounce +20 first | Fake-line +20 first | Typical bounce, 15 min | Typical heat, 15 min | Through it at 30 min |
|---|---|---|---|---|---|---|---|---|
| Put Support | All | 73 | above (support) | 45% | 57% | 58.0 pts | 40.5 pts | 26% |
|  | above HVL | 23 | above (support) | 53% |  | 36.5 pts | 31.2 pts | 30% |
|  | below HVL | 50 | above (support) | 42% |  | 71.9 pts | 52.4 pts | 24% |
| 0DTE Put Support | All | 161 | above (support) | 52% | 57% | 42.2 pts | 36.8 pts | 37% |
|  | above HVL | 63 | above (support) | 58% |  | 36.8 pts | 31.2 pts | 32% |
|  | below HVL | 98 | above (support) | 49% |  | 46.1 pts | 38.9 pts | 41% |
| 1D Min | All | 102 | above (support) | 55% | 58% | 42.9 pts | 46.2 pts | 44% |
|  | above HVL | 16 THIN | above (support) | 58% |  | 45.6 pts | 36.0 pts | 50% |
|  | below HVL | 86 | above (support) | 54% |  | 42.9 pts | 47.6 pts | 43% |
| HVL | All | 153 | both | 57% | 59% | 49.0 pts | 33.8 pts | 48% |
|  | above HVL | 90 | above (support) | 56% |  | 44.1 pts | 31.0 pts | 43% |
|  | below HVL | 63 | below (resistance) | 58% |  | 54.2 pts | 35.0 pts | 56% |
| 1D Max | All | 78 | below (resistance) | 57% | 67% | 35.0 pts | 23.1 pts | 47% |
|  | above HVL | 65 | below (resistance) | 61% |  | 30.2 pts | 17.2 pts | 46% |
|  | below HVL | 13 THIN | below (resistance) | 17% |  | 67.5 pts | 50.0 pts | 54% |
| 0DTE Call Resistance | All | 179 | below (resistance) | 53% | 62% | 30.2 pts | 31.0 pts | 46% |
|  | above HVL | 151 | below (resistance) | 52% |  | 29.8 pts | 28.5 pts | 48% |
|  | below HVL | 28 | below (resistance) | 56% |  | 39.6 pts | 58.9 pts | 36% |
| Call Resistance | All | 101 | below (resistance) | 50% | 65% | 28.9 pts | 26.9 pts | 45% |
|  | above HVL | 96 | below (resistance) | 50% |  | 27.5 pts | 26.2 pts | 45% |
|  | below HVL | 5 THIN | below (resistance) | 50% |  | 73.0 pts | 56.2 pts | 40% |
| **All levels** | All | 847 | | **53%** | **61%** | 37.1 pts | 34.5 pts | 43% |

### Overnight and after-hours

| Level | Regime | Touches | Mostly hit from | Bounce +20 first | Fake-line +20 first | Typical bounce, 15 min | Typical heat, 15 min | Through it at 30 min |
|---|---|---|---|---|---|---|---|---|
| Put Support | All | 63 | above (support) | 60% | 67% | 21.5 pts | 13.2 pts | 31% |
|  | above HVL | 23 | above (support) | 58% |  | 11.2 pts | 9.2 pts | 17% |
|  | below HVL | 40 | above (support) | 61% |  | 27.4 pts | 20.2 pts | 38% |
| 0DTE Put Support | All | 157 | above (support) | 60% | 66% | 24.8 pts | 12.5 pts | 33% |
|  | above HVL | 68 | above (support) | 51% |  | 17.1 pts | 10.4 pts | 28% |
|  | below HVL | 89 | above (support) | 65% |  | 28.5 pts | 14.5 pts | 37% |
| 1D Min | All | 71 | above (support) | 61% | 72% | 30.2 pts | 22.0 pts | 49% |
|  | above HVL | 14 THIN | above (support) | 50% |  | 22.4 pts | 19.2 pts | 57% |
|  | below HVL | 57 | above (support) | 64% |  | 32.0 pts | 22.2 pts | 46% |
| HVL | All | 167 | above (support) | 70% | 60% | 24.0 pts | 6.2 pts | 35% |
|  | above HVL | 107 | above (support) | 66% |  | 23.5 pts | 6.2 pts | 37% |
|  | below HVL | 60 | below (resistance) | 77% |  | 25.4 pts | 4.9 pts | 31% |
| 1D Max | All | 51 | below (resistance) | 58% | 62% | 28.0 pts | 13.5 pts | 32% |
|  | above HVL | 41 | below (resistance) | 59% |  | 28.0 pts | 12.0 pts | 25% |
|  | below HVL | 10 THIN | below (resistance) | 50% |  | 26.8 pts | 31.1 pts | 60% |
| 0DTE Call Resistance | All | 165 | below (resistance) | 66% | 68% | 19.2 pts | 4.0 pts | 29% |
|  | above HVL | 143 | below (resistance) | 67% |  | 19.2 pts | 2.8 pts | 27% |
|  | below HVL | 22 | below (resistance) | 59% |  | 18.6 pts | 8.5 pts | 41% |
| Call Resistance | All | 93 | below (resistance) | 61% | 64% | 18.2 pts | 5.4 pts | 21% |
|  | above HVL | 86 | below (resistance) | 62% |  | 17.5 pts | 3.8 pts | 20% |
|  | below HVL | 7 THIN | below (resistance) | 50% |  | 53.5 pts | 37.5 pts | 29% |
| **All levels** | All | 767 | | **63%** | **65%** | 21.6 pts | 8.8 pts | 32% |
## What is known

- On a first touch, MenthorQ levels did **not** bounce more often than fake lines 50 points away. Regular hours: 53% vs 61%. Overnight: 63% vs 65%.
- Regular hours are rough: the median first touch sees about 35 points of heat in 15 minutes. A tight stop right at the level gets hit most of the time.
- Put Support in regular hours bounced +20 first only 45% of the time (37% when hit from above). That matches the earlier Put Support backtest.
- Overnight touches are quieter: smaller heat (median 9 points), and Call Resistance usually holds overnight (only 21% through at 30 min).

## What is a guess

- HVL overnight is the one cell that beat its fake lines (70% vs 60%, 142 decided touches). With 14 level-and-session cells tested, one at that size can be luck. Worth watching, not proven.
- 5-minute bars hide the order of moves inside a bar. 1-minute bars would settle the "did both" bars (about 1 in 6 in regular hours). Results could shift a few points.
- Contract rolls: MenthorQ and MooMoo agreed to within a quarter point on 411 of 417 days checked. The June 2026 roll had no close to check, so a week was skipped by calendar.
- Grading only: the full summary splits each level by whether HVL rose or fell by that day's close. That is hindsight, never a signal.

## Files

- `touches.csv`: one row per touch (real and fake lines), every measure.
- `summary.csv`: medians and quartiles by level, session, regime, side, time-of-day bucket, and the HVL-change grading.
- `meta.json`: settings, dates used and skipped.

## 1-minute spot check (Dec 5, 2026)

Only the regular-hours touches where a 5-minute bar went both +20 and -20 were re-checked, on 1-minute MooMoo bars (195 days pulled; the 1-minute bars rebuild every 5-minute bar exactly).

| Level | Real, 5-min | Real, 1-min | Fake lines, 5-min | Fake lines, 1-min |
|---|---|---|---|---|
| Put Support | 45% | 44% | 57% | 55% |
| 0DTE Put Support | 52% | 53% | 57% | 55% |
| 1D Min | 55% | 55% | 58% | 56% |
| HVL | 57% | 55% | 59% | 56% |
| 1D Max | 57% | 57% | 67% | 65% |
| 0DTE Call Resistance | 53% | 53% | 62% | 62% |
| Call Resistance | 50% | 48% | 65% | 67% |
| **All levels** | 53% | 53% | 61% | 59% |

The unclear real-level touches split almost evenly once seen on 1-minute bars (63 bounced first, 62 broke first, 27 still did both inside one minute). The result does not change: real levels 53%, fake lines 59%.
