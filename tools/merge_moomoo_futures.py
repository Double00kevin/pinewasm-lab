"""Merge MooMoo connector kline dumps for a continuous futures contract into one engine bar file, with checks.
time_key is the bar END; bars are stored by bar START (UTC ms). Adds contract specs for the engine.
Usage: python merge_moomoo_futures.py <out.json> <name-substring> <minutes> <mintick> <pointvalue> <glob> [<glob> ...]"""
import json, glob, sys, collections, datetime as dt
from zoneinfo import ZoneInfo
ET = ZoneInfo("America/New_York")
out, name_sub, mins, mintick, pv = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
files = sorted({f for g in sys.argv[6:] for f in glob.glob(g)})
bars, used = {}, 0
for f in files:
    try: d = json.load(open(f))
    except Exception: continue
    kl = (d.get("data") or {}).get("kline_list") or []
    if d.get("ret_code") != 0 or not kl or name_sub not in kl[0].get("name", ""): continue
    if len(kl) > 1 and kl[1]["time_key"] - kl[0]["time_key"] != mins * 60_000: continue   # other timeframe
    used += 1
    if len(kl) >= 1000: print("WARN possible truncation", f)
    for k in kl: bars[k["time_key"] - mins * 60_000] = (k["open"], k["high"], k["low"], k["close"], k["volume"])
ts = sorted(bars); step = mins * 60_000
f = lambda ms: dt.datetime.fromtimestamp(ms / 1000, ET)
# gaps inside the trading week other than the daily 17:00-18:00 ET maintenance break
odd = []
for a, b in zip(ts, ts[1:]):
    if b - a == step: continue
    ea, eb = f(a + step), f(b)
    daily_break = ea.hour == 17 and ea.minute == 0 and eb.hour == 18 and eb.minute == 0 and (b - a - step) == 3_600_000
    if daily_break or (b - a) >= 40 * 3_600_000: continue          # normal break, or weekend/holiday
    odd.append((ea.strftime("%Y-%m-%d %H:%M"), eb.strftime("%Y-%m-%d %H:%M")))
bad_ohlc = sum(1 for t in ts if not (bars[t][1] >= max(bars[t][0], bars[t][3]) and bars[t][2] <= min(bars[t][0], bars[t][3])))
jumps = [(f(b).strftime("%Y-%m-%d %H:%M"), bars[a][3], bars[b][0]) for a, b in zip(ts, ts[1:])
         if abs(bars[b][0] - bars[a][3]) / bars[a][3] > 0.015]
print(f"files used {used}  bars {len(ts)}  {f(ts[0]):%Y-%m-%d %H:%M} -> {f(ts[-1]):%Y-%m-%d %H:%M} ET  bad OHLC {bad_ohlc}")
print(f"unexpected intraweek gaps: {len(odd)}"); [print("  gap", g) for g in odd[:40]]
print(f"open-vs-prior-close jumps >1.5%: {len(jumps)}"); [print("  jump", j) for j in jumps[:20]]
json.dump({"open": [bars[t][0] for t in ts], "high": [bars[t][1] for t in ts], "low": [bars[t][2] for t in ts],
           "close": [bars[t][3] for t in ts], "volume": [bars[t][4] for t in ts], "time": ts,
           "mintick": mintick, "syminfo": {"pointvalue": pv, "mincontract": 1, "timezone": "America/New_York"},
           "meta": {"symbol": name_sub, "source": "MooMoo connector quote_history_kline, continuous front month (main), unadjusted",
                    "timeframe": str(mins), "time_basis": "bar start, UTC ms", "pulled": "2026-11-29"}}, open(out, "w"))
print("wrote", out)
