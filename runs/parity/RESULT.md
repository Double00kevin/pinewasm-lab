# Phase 3 parity check: PASSED (2026-11-27)

**Test:** `strategies/orb.pine` at default settings, NASDAQ:QQQ 5-min, regular hours, Sep 1–29, 2026 (inside the dev set, not the holdout).

| Run | Trades | Net profit | Profit factor |
| --- | --- | --- | --- |
| TradingView Strategy Tester (Deep Backtesting, via the TradingView connector) | 14 | $110.11 | 1.174 |
| PineWASM on MooMoo bars (`data/QQQ_5m_rth.json`) | 14 | $110.11 | 1.174 |
| PineWASM on TradingView's own bars (`tv_QQQ_5m_2026-09.json`, local only) | 14 | $110.11 | 1.174 |

**Trade-by-trade:** 14 of 14 match: same entry bar, same exit bar, prices within $0.02. Stop exits, target exits and the close-out before the session end all agree.

**Note:** TradingView's report ended on Sep 29 even though `date_to` was Sep 30, so PineWASM's Sep 30 trade was left out of the comparison.

**Not covered by this check:** `vwap_pullback.pine` (hand-built VWAP) and `ema_atr.pine` (`ta.ema`, `ta.atr`, `ta.crossover`) were not parity-checked. Neither were the short side, early-close days, or other timeframes. Check each before trusting results from it.

Files: `tv_orb_2026-09.json` (TradingView trades), `tools/parity.mjs` (the comparison).
