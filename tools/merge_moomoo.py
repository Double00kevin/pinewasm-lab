"""Merge MooMoo 5-min kline JSON dumps into one engine bar file, with checks."""
import json, glob, sys, collections, datetime as dt
from zoneinfo import ZoneInfo
NY = ZoneInfo("America/New_York")
EXCLUDE = {"qb5996", "iht91q"}  # early probe files (one forward-adjusted, one truncated)
files = [f for f in sorted(glob.glob(sys.argv[1])) if not any(x in f for x in EXCLUDE)]
bars = {}
for f in files:
    d = json.load(open(f)); kl = d["data"]["kline_list"]
    assert d["ret_code"] == 0, f
    if len(kl) >= 1000: print("WARN possible truncation", f, len(kl))
    for k in kl:
        start = k["time_key"] - 5 * 60_000          # MooMoo time_key = bar END; engine wants bar START
        bars[start] = (k["open"], k["high"], k["low"], k["close"], k["volume"])
ts = sorted(bars)
days = collections.defaultdict(list)
for t in ts: days[dt.datetime.fromtimestamp(t/1000, NY).date()].append(t)
bad = []
for day, tl in days.items():
    first = dt.datetime.fromtimestamp(tl[0]/1000, NY).strftime("%H:%M")
    last = dt.datetime.fromtimestamp(tl[-1]/1000, NY).strftime("%H:%M")
    gaps = sum(1 for a, b in zip(tl, tl[1:]) if b - a != 300_000)
    if len(tl) != 78 or first != "09:30" or gaps: bad.append((str(day), len(tl), first, last, gaps))
ohlc_bad = sum(1 for t in ts if not (bars[t][1] >= max(bars[t][0], bars[t][3]) and bars[t][2] <= min(bars[t][0], bars[t][3]) and bars[t][4] >= 0))
print(f"files {len(files)}  bars {len(ts)}  days {len(days)}  {min(days)} -> {max(days)}  bad OHLC {ohlc_bad}")
print("days not 78 bars / gaps:", bad)
# weekday trading days with no data (holidays expected)
d0, d1 = min(days), max(days); missing = []
while d0 <= d1:
    if d0.weekday() < 5 and d0 not in days: missing.append(str(d0))
    d0 += dt.timedelta(days=1)
print("weekdays with no bars:", missing)
out = dict(open=[bars[t][0] for t in ts], high=[bars[t][1] for t in ts], low=[bars[t][2] for t in ts],
           close=[bars[t][3] for t in ts], volume=[bars[t][4] for t in ts], time=ts,
           meta=dict(symbol="QQQ", source="MooMoo connector quote_history_kline ktype=6 autype=0 (unadjusted), RTH only",
                     timeframe="5", time_basis="bar start, UTC ms", pulled="2026-11-27"))
json.dump(out, open(sys.argv[2], "w"))
print("wrote", sys.argv[2])
