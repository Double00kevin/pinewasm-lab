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

# EMA/ATR parity check: PASSED (2026-11-29)

**Test:** `strategies/ema_atr.pine` at default settings, NASDAQ:QQQ 5-min, Sep 1–29, 2026 (dev set).

| Run | Trades | Net profit | Profit factor |
| --- | --- | --- | --- |
| TradingView Strategy Tester (Deep Backtesting) | 34 | $79.25 | 1.145 |
| PineWASM on TradingView's bars | 34 | $79.25 | 1.145 |
| PineWASM on MooMoo bars | 34 | $80.29 | 1.147 |

**Trade-by-trade:** 34 of 34 match on both bar sets. The $1.04 gap on MooMoo bars comes from sub-cent price differences between the two data feeds, not from the engine. This covers `ta.ema`, `ta.atr`, `ta.crossover`/`ta.crossunder`, `strategy.close` and the stop/target bracket.

After the check, the "Flat before the close" input was changed to a fixed `intraday = true`, so the optimizer can't switch on overnight holds. Default behavior is unchanged: the re-run still gives 34/34 and $79.25.

# VWAP pullback parity check: ENGINE PASSED, DATA NOTE (2026-11-29)

**Test:** `strategies/vwap_pullback.pine` at default settings, NASDAQ:QQQ 5-min, Jun 1 – Sep 29, 2026 (dev set). The window is 4 months long because the strategy trades rarely.

| Run | Trades | Net profit | Profit factor |
| --- | --- | --- | --- |
| TradingView Strategy Tester (Deep Backtesting) | 17 | -$371.53 | 0.475 |
| PineWASM on TradingView's bars | 17 | -$371.53 | 0.475 |
| PineWASM on MooMoo bars | 16 | -$375.72 | 0.461 |

**Engine:** 17 of 17 trades match on TradingView's bars. That covers the hand-built session VWAP, `ta.ema`, `ta.atr` and the bracket.

**Data:** only 11 of 17 match on MooMoo bars. The cause is **volume**: over the same bars, TradingView's volume is a median 0.845× MooMoo's (10th–90th percentile 0.52–0.91), probably because the two feeds count venues differently. Closes agree to the cent on 98.7% of bars. **Anything that uses volume (VWAP, volume filters) will vary with the data source.** Price-only logic (ORB, EMA/ATR) does not.

# NQ futures ORB parity check: PASSED (2026-11-29)

**Test:** `strategies/futures/orb.pine` at default settings (1 contract, $2.25 per side, 1-tick slippage), CME_MINI:NQ1! 5-min, Jul 15 – Aug 13, 2026. This window has no contract roll, so roll-date differences between the feeds can't affect it.

| Run | Trades | Net profit | Profit factor |
| --- | --- | --- | --- |
| TradingView Strategy Tester (Deep Backtesting, CME_MINI:NQ1!) | 10 | $16,895.00 | 3.655 |
| PineWASM on MooMoo `US.NQmain` bars (`data/NQ_5m.json`) | 10 | $16,895.00 | 3.655 |

**Trade-by-trade:** 10 of 10 match, on MooMoo's own bars. This confirms the $20 point value, the 0.25 tick, per-contract commission, slippage in ticks, and that MooMoo's continuous NQ matches TradingView's NQ1! in this window.

**Engine quirk found while building this (PineWASM d5c6ffa):** calling `strategy.close_all()` while flat, or re-sending a `strategy.exit` bracket on every flat bar, slowly uses up engine memory. On 141k bars of 24-hour data the run hit `vm_memory_limit_exceeded` and stopped partway. TradingView treats both as no-ops. All strategies now send them only while a position is open (or was entered that bar). After the change, the stock parity checks still match exactly: ORB 14/14, EMA/ATR 34/34, VWAP 17/17.
