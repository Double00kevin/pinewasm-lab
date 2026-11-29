"""Split a bar file into dev (tuning) and holdout (final test only) by a cutoff date (New York)."""
import json, sys, datetime as dt
from zoneinfo import ZoneInfo
src, cutoff = sys.argv[1], sys.argv[2]            # cutoff: first holdout day, YYYY-MM-DD
NY = ZoneInfo("America/New_York")
cut_ms = int(dt.datetime.fromisoformat(cutoff).replace(tzinfo=NY).timestamp() * 1000)
d = json.load(open(src)); n = len(d["time"]); i = next(k for k in range(n) if d["time"][k] >= cut_ms)
cols = ["open", "high", "low", "close", "volume", "time"]
for name, sl in (("dev", slice(0, i)), ("holdout", slice(i, n))):
    out = {c: d[c][sl] for c in cols}; out["meta"] = dict(d.get("meta", {}), split=name, cutoff=cutoff)
    for k in ("mintick", "syminfo", "timeframe"):   # keep contract specs (futures point value, tick size)
        if k in d: out[k] = d[k]
    path = src.replace(".json", f"_{name}.json"); json.dump(out, open(path, "w"))
    f = lambda ms: dt.datetime.fromtimestamp(ms / 1000, NY).strftime("%Y-%m-%d")
    print(f"{name}: {len(out['time'])} bars {f(out['time'][0])} -> {f(out['time'][-1])}  -> {path}")
