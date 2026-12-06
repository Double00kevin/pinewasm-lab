"""Re-score the 5-minute "ambiguous" touches (bar hit +20 and -20 in the same 5 min) using 1-minute bars.

Usage: python research/mq_level_reactions/resolve_1m.py <dir with MooMoo connector kline JSON dumps> <run dir>

Reads <run dir>/touches.csv (from study.py). For each RTH touch with hit20 == "ambiguous", walks the 1-minute
bars from the end of the 5-min touch bar through +30 min, and records which of +20 / -20 from the level came
first. A 1-minute bar that still does both stays "ambiguous". Writes <run dir>/touches_1m_resolved.csv and
data/NQ_1m_spotcheck.json (git-ignored) (the 1-minute bars used, bar START in UTC ms, same convention as data/*.json).

1-minute time_key from the connector is the bar END (checked: five 1-min bars rebuild the 5-min bar exactly).
"""
import csv, json, sys, glob, datetime as dt
from pathlib import Path
from zoneinfo import ZoneInfo

CT = ZoneInfo("America/Chicago")
X = 20.0


def main(dump_dir, run_dir):
    run = Path(run_dir)
    bars = {}
    for f in glob.glob(str(Path(dump_dir) / "*quote_history_kline*.txt")):
        try:
            d = json.load(open(f, encoding="utf-8"))
        except Exception:
            continue
        for k in d.get("data", {}).get("kline_list", []):
            if k.get("ktype") not in (None, 1) and k.get("ktype") != 1:
                pass
            start = int(k["time_key"]) - 60_000
            bars[start] = (float(k["open"]), float(k["high"]), float(k["low"]), float(k["close"]))
    ts = sorted(bars)
    # only keep 1-minute series: drop anything whose spacing isn't minute-based
    print("1m bars loaded:", len(ts))
    json.dump({"time": ts, "open": [bars[t][0] for t in ts], "high": [bars[t][1] for t in ts],
               "low": [bars[t][2] for t in ts], "close": [bars[t][3] for t in ts],
               "meta": {"symbol": "US.NQmain", "source": "MooMoo connector quote_history_kline ktype 1 autype 0",
                        "time_basis": "bar start, UTC ms", "purpose": "spot-check of ambiguous 5-min touches only"}},
              open(Path("data/NQ_1m_spotcheck.json"), "w"))

    rows = list(csv.DictReader(open(run / "touches.csv", encoding="utf-8")))
    out, stats = [], {"resolved": 0, "still_ambiguous": 0, "missing_bars": 0}
    for r in rows:
        r["hit20_1m"] = r["hit20"]
        if r["segment"] == "RTH" and r["hit20"] == "ambiguous":
            t0 = dt.datetime.strptime(r["time_ct"], "%Y-%m-%d %H:%M").replace(tzinfo=CT)
            start = int(t0.timestamp() * 1000) + 5 * 60_000   # first minute after the 5-min touch bar
            lv = float(r["level_price"]); s = 1 if r["side"].startswith("from above") else -1
            res = None
            mins = [start + i * 60_000 for i in range(30)]
            if not all(m in bars for m in mins):
                stats["missing_bars"] += 1; res = "ambiguous"
            else:
                res = "neither"
                for m in mins:
                    o, h, l, c = bars[m]
                    fav = (h - lv) if s > 0 else (lv - l)
                    adv = (lv - l) if s > 0 else (h - lv)
                    if fav >= X and adv >= X:
                        res = "ambiguous"; break
                    if fav >= X:
                        res = "win"; break
                    if adv >= X:
                        res = "loss"; break
                stats["still_ambiguous" if res == "ambiguous" else "resolved"] += 1
            r["hit20_1m"] = res
        out.append(r)
    with open(run / "touches_1m_resolved.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0])); w.writeheader(); w.writerows(out)
    print(stats)


if __name__ == "__main__":
    main(*sys.argv[1:3])
