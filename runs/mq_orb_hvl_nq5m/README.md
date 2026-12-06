# NQ 30-min opening-range breakout x MenthorQ HVL (Dec 5-6, 2026)

Start with `cheat_sheet.md`. Dev bars only; holdout (2026-10-01 on) not touched.

- `default_trades.json`: every trade from one default-settings run of each version.
- `stats.csv`, `monthly.csv`: per-version stats and month-by-month net.
- `by_regime_vix.csv`, `vix_range_check.csv`, `vix_meta.json`: VIX check (prior-day VIX close from the Schwab gateway, read-only).

Rerun:
```
python strategies/futures/orb_hvl/build.py data/menthorq/NQ1_menthorq_eod_levels_2025-01-02_to_2026-12-04.csv data/NQ_5m_dev.json
node research/mq_orb_hvl/run_defaults.mjs data/NQ_5m_dev.json runs/mq_orb_hvl_nq5m
python research/mq_orb_hvl/analyze.py runs/mq_orb_hvl_nq5m runs/mq_hvl_regime_nq5m/sessions.csv data/VIX_daily.json
```
Inputs live in git-ignored data/.
