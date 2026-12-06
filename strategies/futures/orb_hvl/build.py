"""Build the NQ opening-range breakout strategies split by MenthorQ HVL (5-min) from a MenthorQ EOD levels CSV.

Usage: python strategies/futures/orb_hvl/build.py <menthorq_csv> data/NQ_5m_dev.json

Same level trick as strategies/futures/mq_put_support/build.py: PineWASM can't read files, so each row is written
into the .pine as (date, offset), offset = HVL minus that day's last regular-hours close in the bar file. In the
strategy HVL = prior session's close + offset: exactly HVL on the real bars, and "a line the same distance from
yesterday's close" on the coin-flip noise bars (the fair control).

Rows near contract rolls (MenthorQ eod_close vs the bar file's 17:00 ET close differ by > 30 pts, +/- 2 rows, and
2026-06-10..17 where eod_close is blank) are left out, so those days don't trade.
Only dates inside the bar file (the dev set) are written. The holdout is never read.

Writes four strategies:
  orb_hvl_all.pine        every day, stops 1.6x on below-HVL days
  orb_hvl_all_flat.pine   every day, same stop size every day (control: does the scaling help?)
  orb_hvl_above.pine      above-HVL days only
  orb_hvl_below.pine      below-HVL days only, stops 1.6x
"""
from __future__ import annotations
import csv, json, sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "mq_put_support"))
from build import rth_closes  # noqa: E402  same holiday / early-close lists

NY = ZoneInfo("America/New_York")
VERSIONS = (
    ("orb_hvl_all.pine", 0, "1.6", "every day", "ORB 30m x HVL: every day (scaled stops)"),
    ("orb_hvl_all_flat.pine", 0, "1.0", "every day", "ORB 30m x HVL: every day (same stops)"),
    ("orb_hvl_above.pine", 1, "1.6", "above-HVL days only", "ORB 30m x HVL: above HVL only"),
    ("orb_hvl_below.pine", 2, "1.6", "below-HVL days only", "ORB 30m x HVL: below HVL only"),
)


def main(csv_path, bars_path):
    bars = json.loads(Path(bars_path).read_text(encoding="utf-8"))
    closes = rth_closes(bars)
    c17 = {}
    for t, c in zip(bars["time"], bars["close"]):
        d = datetime.fromtimestamp(t / 1000, NY)
        if d.hour == 16 and d.minute == 55:
            c17[d.date().isoformat()] = c
    raw = list(csv.DictReader(open(csv_path, newline="", encoding="utf-8")))
    bad = set()
    for i, r in enumerate(raw):
        if r["eod_close"] and r["date"] in c17 and abs(float(r["eod_close"]) - c17[r["date"]]) > 30:
            bad.update(range(i - 2, i + 3))
        if "2026-06-10" <= r["date"] <= "2026-06-17":
            bad.add(i)
    rows, skipped, roll = [], [], []
    for i, r in enumerate(raw):
        ymd = int(r["date"].replace("-", ""))
        if ymd not in closes:
            skipped.append(r["date"]); continue
        if i in bad:
            roll.append(r["date"]); continue
        rows.append((ymd, float(r["hvl"]) - closes[ymd], float(r["hvl"])))
    here = Path(__file__).parent
    tmpl = (here / "template.pine.txt").read_text(encoding="utf-8")
    lines = ["var array<int> lvDates = array.new<int>()", "var array<float> lvOffs = array.new<float>()", "if barstate.isfirst"]
    for i in range(0, len(rows), 200):  # PineWASM caps one call at 255 arguments
        ch = rows[i:i + 200]
        lines.append("    lvDates := array.concat(lvDates, array.from(" + ", ".join(str(d) for d, _, _ in ch) + "))")
        lines.append("    lvOffs := array.concat(lvOffs, array.from(" + ", ".join(f"{o:.2f}" for _, o, _ in ch) + "))")
    arrays = "\n".join(lines)
    for name, regime, mult, days, title in VERSIONS:
        src = (tmpl.replace("__TITLE__", title).replace("__REGIME__", str(regime)).replace("__MULT__", mult)
               .replace("__DAYS__", days).replace("__ARRAYS__", arrays)
               .replace("__SRC__", Path(csv_path).name).replace("__N__", str(len(rows))))
        (here / name).write_text(src, encoding="utf-8", newline="\n")
    (here / "levels_used.json").write_text(json.dumps({"csv": Path(csv_path).name, "bars": Path(bars_path).name,
        "rows": [{"date": d, "offset": o, "hvl": h} for d, o, h in rows], "skippedNotInBars": skipped,
        "skippedRoll": roll}, indent=1), encoding="utf-8")
    print(f"{len(rows)} HVL rows written ({rows[0][0]} to {rows[-1][0]}); {len(roll)} roll rows and "
          f"{len(skipped)} rows outside this bar file skipped")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
