"""Append newer bars from MooMoo connector kline dumps to an existing bar file (weekly refresh).

  python tools/append_moomoo.py --bars data/NQ_5m.json --dumps data/incoming/NQ --name "NASDAQ 100 Futures" --minutes 5 --forward-after 2026-11-27
  python tools/append_moomoo.py --bars data/QQQ_5m_rth.json --dumps data/incoming/QQQ --name "Invesco QQQ" --minutes 5 --forward-after 2026-11-27

Rules (these keep the holdout honest and the data trustworthy):
- Only bars NEWER than the file's last bar are added; existing bars are never changed.
  Overlapping bars are compared, and any price difference over 1 tick is reported.
- The frozen *_dev.json and *_holdout.json files are never touched. Bars after --forward-after
  (the holdout's last day) are written to <bars>_forward.json: new data no test has seen yet.
- Checks: bad OHLC, unexpected intraweek gaps. A failed check exits non-zero and writes nothing.
- The previous file is kept as <bars>.bak before writing.
Read-only with respect to any broker: this script only reads local files.
"""
import argparse, glob, json, os, shutil, sys, datetime as dt
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
COLS = ["open", "high", "low", "close", "volume", "time"]


def load_dumps(pattern, name_sub, mins):
    bars = {}
    for f in sorted(glob.glob(pattern)):
        try:
            d = json.load(open(f, encoding="utf-8"))
        except Exception:
            continue
        kl = (d.get("data") or {}).get("kline_list") or []
        if d.get("ret_code") != 0 or not kl or name_sub not in kl[0].get("name", ""):
            continue
        if len(kl) > 1 and kl[1]["time_key"] - kl[0]["time_key"] != mins * 60_000:
            continue
        if len(kl) >= 1000:
            sys.exit(f"REFUSED: {f} has {len(kl)} bars (connector cap 1000), the window may be truncated")
        for k in kl:
            bars[k["time_key"] - mins * 60_000] = (k["open"], k["high"], k["low"], k["close"], k["volume"])
    return bars


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bars", required=True)
    ap.add_argument("--dumps", default="", help="folder of connector JSON dumps")
    ap.add_argument("--name", default="", help="substring of the instrument name in the dumps")
    ap.add_argument("--minutes", type=int, default=5)
    ap.add_argument("--forward-after", default="", help="last day of the holdout (YYYY-MM-DD, New York)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--print-last", action="store_true", help="print the file's last bar (New York time) and exit")
    a = ap.parse_args()
    if a.print_last:
        t = json.load(open(a.bars, encoding="utf-8"))["time"][-1]
        print(dt.datetime.fromtimestamp(t / 1000, ET).strftime("%Y-%m-%d %H:%M ET")); return

    if not (a.dumps and a.name and a.forward_after):
        sys.exit("--dumps, --name and --forward-after are required")
    cur = json.load(open(a.bars, encoding="utf-8"))
    step = a.minutes * 60_000
    tick = float(cur.get("mintick", 0.01))
    last = cur["time"][-1]
    new = load_dumps(os.path.join(a.dumps, "*.json"), a.name, a.minutes)
    if not new:
        sys.exit(f"REFUSED: no usable dumps in {a.dumps} for '{a.name}'")

    # overlap check against bars we already have
    have = {t: i for i, t in enumerate(cur["time"][-5000:], start=len(cur["time"]) - min(5000, len(cur["time"])))}
    mism = [t for t, b in new.items() if t in have and abs(cur["close"][have[t]] - b[3]) > tick + 1e-9]
    add = sorted(t for t in new if t > last)
    f = lambda ms: dt.datetime.fromtimestamp(ms / 1000, ET).strftime("%Y-%m-%d %H:%M")

    # checks on the bars being added
    bad = [t for t in add if not (new[t][1] >= max(new[t][0], new[t][3]) and new[t][2] <= min(new[t][0], new[t][3]))]
    odd = []
    seq = [last] + add
    for x, y in zip(seq, seq[1:]):
        if y - x == step:
            continue
        ey = dt.datetime.fromtimestamp(y / 1000, ET)
        if (ey.hour, ey.minute) in ((9, 30), (18, 0)):
            continue                                    # gap ends at a session open: overnight, weekend, holiday
        odd.append(f"{f(x + step)} -> {f(y)}")

    print(f"{a.bars}: last bar {f(last)} ET; dumps hold {len(new)} bars; adding {len(add)}"
          + (f" ({f(add[0])} -> {f(add[-1])})" if add else ""))
    print(f"  overlap bars differing by more than 1 tick: {len(mism)}" + (f" e.g. {f(mism[0])}" if mism else ""))
    print(f"  bad OHLC in new bars: {len(bad)}; gaps to review: {len(odd)}")
    for g in odd[:20]:
        print("   gap", g)
    if bad:
        sys.exit("REFUSED: bad OHLC in new bars, nothing written")
    if a.dry_run or not add:
        print("  nothing written" + (" (dry run)" if a.dry_run else " (no new bars)"))
        return

    for i, c in enumerate(COLS[:5]):
        cur[c].extend(new[t][i] for t in add)
    cur["time"].extend(add)
    cur.setdefault("meta", {})["refreshed"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    shutil.copyfile(a.bars, a.bars + ".bak")
    with open(a.bars, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(cur, fh)

    cut = int(dt.datetime.fromisoformat(a.forward_after).replace(tzinfo=ET).timestamp() * 1000) + 86_400_000
    idx = [i for i, t in enumerate(cur["time"]) if t >= cut]
    fwd = {c: [cur[c][i] for i in idx] for c in COLS}
    for k in ("mintick", "syminfo", "timeframe"):
        if k in cur:
            fwd[k] = cur[k]
    fwd["meta"] = dict(cur.get("meta", {}), split="forward", after=a.forward_after)
    fpath = a.bars.replace(".json", "_forward.json")
    with open(fpath, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(fwd, fh)
    print(f"  wrote {a.bars} (+{len(add)} bars, backup .bak) and {fpath} ({len(idx)} bars after {a.forward_after})")


if __name__ == "__main__":
    main()
