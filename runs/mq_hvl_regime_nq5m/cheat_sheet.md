# HVL as a regime filter: NQ regular hours (Dec 5, 2026)

**Short answer: yes. Days that open below the prior day's HVL are clearly wider and faster, about 1.5 to 1.7 times a day that opens above it.**

HVL means "high volatility level". It's MenthorQ's line where dealer hedging flips from calming the market (above it) to pushing it around (below it).

## The setup

- **Data:** 402 regular sessions (8:30 to 15:00 CT), Jan 2025 to Dec 4, 2026, on 5-minute NQ bars.
- **Skipped:** the holdout window (Oct 1 to Nov 28, 2026), contract-roll days, and short sessions.
- **HVL used:** the prior day's end-of-day HVL. Nothing from the same day was used to pick the group.
- **Groups:** where the 8:30 CT open sits against that HVL.
  - **Above:** more than 0.15% above it (about 30 to 40 points).
  - **Below:** more than 0.15% below it.
  - **Near:** within that band.

## Main table (medians, with the middle half in brackets)

| Opens... | Days | Day range (pts) | Up from open | Down from open | Typical 15-min move | Typical 30-min move | First-hour range | Realized vol |
|---|---|---|---|---|---|---|---|---|
| Above HVL | 239 | **270** (203–374) | 111 | 132 | **19** | **28** | 168 | 0.66% |
| Near HVL | 41 | 298 (236–372) | 129 | 111 | 18 | 27 | 179 | 0.73% |
| Below HVL | 122 | **431** (317–510) | 210 | 172 | **32** | **44** | 259 | 1.09% |

The "typical 15-minute move" is the median size of a 15-minute close-to-close move during the session. It's a rough feel for how fast price travels.

## Does it hold up?

| Check | Above HVL | Below HVL | Ratio |
|---|---|---|---|
| 2025 only | 231 pts (137 days) | 407 pts (63 days) | 1.8× |
| 2026 only | 314 pts (102 days) | 445 pts (59 days) | 1.4× |
| After a calm day (yesterday's range below median) | 243 (141 days) | 323 (33 days) | 1.3× |
| After a wild day (yesterday's range above median) | 309 (98 days) | 454 (89 days) | 1.5× |

The gap shows up in both years. It also survives the obvious objection that "below HVL" might just mean "yesterday was wild". Even with yesterday's range matched, below-HVL days are about 30 to 50% wider.

## Crossing HVL during the day

| Group | Days | Range | Up from open | Down from open |
|---|---|---|---|---|
| Above, never touched HVL | 171 | 252 | 142 | 87 |
| Above, dropped through HVL | 68 | 366 | 51 | 253 |
| Below, never got back to HVL | 73 | 441 | 150 | 237 |
| Below, climbed back through HVL | 49 | 410 | 309 | 69 |

These rows are sorted using the whole day's high and low. That makes them hindsight, so they describe the days and can't be used as a trigger. Opening above HVL, NQ touched it on about 29% of days.

## First-hour range breaks (8:30 to 9:30 CT)

- **Breaks are nearly universal.** Price trades past the first-hour high or low on 94 to 98% of days in every group.
- **Most breaks were unscored.** I counted a break as having run if it went another half of the first-hour range within 60 minutes, before falling back to the middle of the range. Most breaks did neither within 60 minutes, so only 158 of 402 days were scored.
- **Scored follow-through:** about 49% above HVL (88 days) and about 35% below (51 days). Below-HVL breaks reverse more often. That gap is suggestive but small, and the sample is modest. Treat it as a guess, not a finding.

## Plain takeaway

- **Below HVL:** expect the day to cover roughly 430 points, not 270, and 15-minute swings of about 30 points, not 20. Stops sized for an above-HVL day will get run more often.
- **Above HVL:** calmer, tighter days, and the typical 15-minute move is about 19 points.
- **What this does not say:** which way price will go. Below-HVL days went up from the open about as far as they went down.

## Known vs guessed

**Known (measured on this data):**
- Below-HVL opens are about 1.6× wider by range and realized vol.
- The gap holds in 2025 and 2026 separately, and after both calm and wild prior days.

**Guessed or limited:**
- **Not tested against VIX.** Some of the effect may just be "high-VIX periods", since HVL tends to sit high when the market has been falling.
- **5-minute bars only.** Realized vol uses 5-minute bars, because there's no full 1-minute history.
- **First-hour break rates are thin.** Low sample, and most breaks didn't resolve within 60 minutes.
- **The "near" band is a judgment call.** It's 0.15% and wasn't tuned. The "near" group has only 41 days.
- **Not a strategy.** None of this is a trading rule, and no settings were tuned on it.

**Grading only:** the HVL that MenthorQ printed at that day's close moved about 90 points lower (median) on below-HVL days, and about 50 points higher on above-HVL days. In other words, the line tends to follow price. That's another reason to treat it as context, not a fixed wall.
