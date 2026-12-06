# NQ first-touch reactions at MenthorQ EOD levels (Dec 5, 2026)

Descriptive study, not a strategy. No tuning, and the holdout window (trading dates 2026-10-01 to 2026-11-28) was skipped.

Start with `cheat_sheet.md`.

Rerun:
```
python research/mq_level_reactions/study.py data/menthorq/NQ1_menthorq_eod_levels_2025-01-02_to_2026-12-04.csv data/NQ_5m.json runs/mq_level_reactions_nq5m
python research/mq_level_reactions/resolve_1m.py <dir of MooMoo connector 1-min kline dumps> runs/mq_level_reactions_nq5m
```
Inputs are not in git (data/ is ignored): the MenthorQ CSV is in the project files under menthorq-history/, and the 1-minute bars used for the spot check are in data/NQ_1m_spotcheck.json.
