# NQ regular-hours days above vs below MenthorQ HVL (Dec 5, 2026)

Descriptive study, not a strategy. No tuning; holdout trading dates 2026-10-01 to 2026-11-28 skipped.
Start with `cheat_sheet.md`. `sessions.csv` = one row per session, `summary.csv` = group medians and quartiles.

Rerun:
```
python research/mq_hvl_regime/study.py data/menthorq/NQ1_menthorq_eod_levels_2025-01-02_to_2026-12-04.csv data/NQ_5m.json runs/mq_hvl_regime_nq5m
```
Inputs live in git-ignored data/ (MenthorQ CSV also in project files under menthorq-history/).
