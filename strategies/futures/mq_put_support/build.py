"""Build the two MenthorQ Put Support reclaim strategies (NQ, 5-min) from a MenthorQ EOD levels CSV.

Usage: python strategies/futures/mq_put_support/build.py <menthorq_csv> data/NQ_5m_dev.json

How the level gets into Pine: PineWASM can't read files, so each MenthorQ row is written into the
.pine file as (date, offset). offset = Put Support minus that day's last regular-hours close in the
bar file. In the strategy, level = prior session's close + offset. On the real bars that is exactly
Put Support. On the coin-flip noise bars it becomes "a line the same distance below yesterday's close",
which is the fair control (absolute prices would never be touched once the noise path wanders off).

No peeking: a row dated D is used only in the next regular session after D.
Only dates inside the bar file (the dev set) are written. The holdout is never read.
"""
from __future__ import annotations
import csv, json, sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
# Same lists as strategies/futures/orb.pine
EARLY = {20241129, 20241224, 20250703, 20251128, 20251224, 20261127, 20261224, 20271126, 20271224}
HOLI = {20250101, 20250109, 20250120, 20250217, 20250418, 20250526, 20250619, 20250704, 20250901, 20251127,
        20251225, 20260101, 20260119, 20260216, 20260403, 20260525, 20260619, 20260703, 20260907, 20261126, 20261225}


def rth_closes(bars):
    out = {}
    for t, c in zip(bars["time"], bars["close"]):
        dt = datetime.fromtimestamp(t / 1000, NY)
        ymd = dt.year * 10000 + dt.month * 100 + dt.day
        m = dt.hour * 60 + dt.minute - 570
        if ymd in HOLI:
            continue
        if 0 <= m < (210 if ymd in EARLY else 390):
            out[ymd] = c  # bars are in time order: the last one wins
    return out


def main(csv_path, bars_path):
    bars = json.loads(Path(bars_path).read_text(encoding="utf-8"))
    closes = rth_closes(bars)
    rows, skipped = [], []
    for r in csv.DictReader(open(csv_path, newline="", encoding="utf-8")):
        ymd = int(r["date"].replace("-", ""))
        if ymd not in closes:
            skipped.append(r["date"]); continue
        rows.append((ymd, float(r["put_support"]) - closes[ymd], float(r["put_support"])))
    here = Path(__file__).parent
    tmpl = (here / "template.pine.txt").read_text(encoding="utf-8")
    # PineWASM's compiler caps one call at 255 arguments, so the arrays are built in chunks.
    lines = ["var array<int> lvDates = array.new<int>()", "var array<float> lvOffs = array.new<float>()", "if barstate.isfirst"]
    for i in range(0, len(rows), 200):
        ch = rows[i:i + 200]
        lines.append("    lvDates := array.concat(lvDates, array.from(" + ", ".join(str(d) for d, _, _ in ch) + "))")
        lines.append("    lvOffs := array.concat(lvOffs, array.from(" + ", ".join(f"{o:.2f}" for _, o, _ in ch) + "))")
    arrays = "\n".join(lines)
    for name, fast, title in (("put_support_reclaim_5m.pine", "false", "MQ Put Support reclaim (5m close)"),
                              ("put_support_reclaim_fast.pine", "true", "MQ Put Support reclaim (fast stop entry)")):
        src = tmpl.replace("__TITLE__", title).replace("__FAST__", fast).replace("__ARRAYS__", arrays)
        src = src.replace("__SRC__", Path(csv_path).name).replace("__N__", str(len(rows)))
        (here / name).write_text(src, encoding="utf-8", newline="\n")
    (here / "levels_used.json").write_text(json.dumps({"csv": Path(csv_path).name, "bars": Path(bars_path).name,
        "rows": [{"date": d, "offset": o, "putSupport": p} for d, o, p in rows], "skippedNotInBars": skipped}, indent=1), encoding="utf-8")
    print(f"{len(rows)} level rows written ({rows[0][0]} to {rows[-1][0]}); {len(skipped)} CSV rows skipped (not in this bar file)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
