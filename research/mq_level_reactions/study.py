"""How NQ reacts on the first touch of MenthorQ EOD levels. Descriptive study, not a strategy.

Usage: python research/mq_level_reactions/study.py <menthorq_eod_csv> data/NQ_5m.json <out_dir>

Rules
- A levels row dated D is used only for trading date D+1 (the next row's date). Trading date = the CME
  session that opens 18:00 ET the evening before. No row from the same day is ever an input.
- The holdout window (trading dates 2026-10-01 .. 2026-11-28) is skipped entirely, so the holdout stays unseen.
- Roll days: where MenthorQ's eod_close and the bar file's 17:00 ET close disagree by > 30 pts, the two are on
  different contracts. Sessions using rows within 2 trading days of such a day are skipped (plus Jun 2026,
  where eod_close is blank, by calendar).
- Touch: a 5-min bar whose range reaches within TOL points of the level. Approach side comes from the prior
  bar's close. First touch per level per segment (RTH 9:30-16:00 ET = 8:30-15:00 CT; ETH = everything else).
  A bar that opens already past the level (gap-through) is counted but not measured.
- Reaction direction: +1 when approached from above (acts as support), -1 from below (acts as resistance).
- MFE/MAE: measured from the level, over the 1/3/6 bars AFTER the touch bar (5/15/30 min). Clipped at 0.
  pierce = how far the touch bar itself went through the level.
- hit20: price reached +20 pts (reaction way) from the level before -20 pts, within 30 min after the touch bar.
  A bar that does both is "ambiguous" and left out of the rate.
- broke30: the close 30 min after the touch bar is more than TOL past the level, on the far side.
- hvl_change: HVL in the row dated the touch's trading date minus HVL in force. Known only after the close.
  For grading only; never an input.
- Control: the same measurement on fake lines at each real level +/- 50 pts, to show what "any line" does.
"""
from __future__ import annotations
import csv, json, sys, statistics, datetime as dt
from pathlib import Path
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
TOL = 5.0
X = 20.0
LEVELS = {"put_support": "Put Support", "call_resistance": "Call Resistance", "hvl": "HVL",
          "1d_min": "1D Min", "1d_max": "1D Max", "call_resistance_0dte": "0DTE Call Resistance",
          "put_support_0dte": "0DTE Put Support"}
HOLDOUT = (dt.date(2026, 10, 1), dt.date(2026, 11, 28))
CTRL_SHIFT = 50.0


def bucket(ct: dt.datetime, seg: str) -> str:
    m = ct.hour * 60 + ct.minute
    if seg == "RTH":
        return ("1 Open 8:30-9:00" if m < 540 else "2 Morning 9:00-10:30" if m < 630
                else "3 Midday 10:30-13:00" if m < 780 else "4 Close 13:00-15:00")
    if 900 <= m < 960:
        return "5 After close 15:00-16:00"
    if m >= 1020 or m < 0:
        return "6 Evening 17:00-20:00" if m < 1200 else "7 Overnight 20:00-02:00"
    return "7 Overnight 20:00-02:00" if m < 120 else "8 Europe/pre 02:00-08:30"


def main(csv_path, bars_path, out_dir):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    rows = list(csv.DictReader(open(csv_path, newline="", encoding="utf-8")))
    bars = json.loads(Path(bars_path).read_text(encoding="utf-8"))
    T, O, H, L, C = bars["time"], bars["open"], bars["high"], bars["low"], bars["close"]
    n = len(T)
    ets = [dt.datetime.fromtimestamp(t / 1000, ET) for t in T]
    tdate = [(e + dt.timedelta(days=1)).date() if e.hour >= 18 else e.date() for e in ets]
    seg = ["RTH" if (e.hour * 60 + e.minute) >= 570 and (e.hour * 60 + e.minute) < 960 else "ETH" for e in ets]

    # roll check
    c17 = {}
    for e, c in zip(ets, C):
        if e.hour == 16 and e.minute == 55:
            c17[e.date().isoformat()] = c
    flagged = [i for i, r in enumerate(rows) if r["eod_close"] and r["date"] in c17
               and abs(float(r["eod_close"]) - c17[r["date"]]) > 30]
    bad_rows = set()
    for i in flagged:
        bad_rows.update(range(i - 2, i + 3))
    for i, r in enumerate(rows):  # June 2026 roll: eod_close blank that quarter
        if "2026-06-10" <= r["date"] <= "2026-06-17":
            bad_rows.add(i)

    # map trading date -> (row in force, index); row dated date for grading
    by_date = {r["date"]: i for i, r in enumerate(rows)}
    tdates = sorted(set(tdate))
    in_force = {}
    ri = -1
    for td in tdates:
        while ri + 1 < len(rows) and rows[ri + 1]["date"] < td.isoformat():
            ri += 1
        if ri >= 0:
            in_force[td] = ri

    skipped = {"holdout": 0, "roll": 0, "no_levels": 0, "stale_row": 0}
    use_td = set()
    for td in tdates:
        if HOLDOUT[0] <= td <= HOLDOUT[1]:
            skipped["holdout"] += 1; continue
        if td not in in_force:
            skipped["no_levels"] += 1; continue
        ri = in_force[td]
        if (td - dt.date.fromisoformat(rows[ri]["date"])).days > 5:
            skipped["stale_row"] += 1; continue
        if ri in bad_rows:
            skipped["roll"] += 1; continue
        use_td.add(td)

    def consecutive(i, k):
        if i + k >= n:
            return False
        return all(T[j + 1] - T[j] == 300_000 for j in range(i, i + k))

    def measure(i, lv, s):
        rec = {"pierce": max(0.0, (lv - L[i]) if s > 0 else (H[i] - lv)),
               "touch_close": round(s * (C[i] - lv), 2)}
        for h, k in ((5, 1), (15, 3), (30, 6)):
            if not consecutive(i, k):
                rec[f"mfe{h}"] = rec[f"mae{h}"] = None; continue
            hi = max(H[i + 1:i + 1 + k]); lo = min(L[i + 1:i + 1 + k])
            fav, adv = (hi - lv, lv - lo) if s > 0 else (lv - lo, hi - lv)
            rec[f"mfe{h}"] = max(0.0, fav); rec[f"mae{h}"] = max(0.0, adv)
        if consecutive(i, 6):
            res = "neither"
            for j in range(i + 1, i + 7):
                fav = (H[j] - lv) if s > 0 else (lv - L[j])
                adv = (lv - L[j]) if s > 0 else (H[j] - lv)
                if fav >= X and adv >= X:
                    res = "ambiguous"; break
                if fav >= X:
                    res = "win"; break
                if adv >= X:
                    res = "loss"; break
            rec["hit20"] = res
            d30 = s * (C[i + 6] - lv)
            rec["broke30"] = d30 < -TOL
            rec["held30"] = d30 > TOL
            rec["close30"] = round(d30, 2)
        else:
            rec["hit20"] = None; rec["broke30"] = rec["held30"] = None; rec["close30"] = None
        return rec

    touches = []
    for kind in ("real", "ctrl"):
        for key, name in LEVELS.items():
            shifts = (0.0,) if kind == "real" else (-CTRL_SHIFT, CTRL_SHIFT)
            for sh in shifts:
                done = set()
                for i in range(1, n):
                    td = tdate[i]
                    if td not in use_td or (td, seg[i]) in done:
                        continue
                    r = rows[in_force[td]]
                    lv = float(r[key]) + sh
                    if not (L[i] <= lv + TOL and H[i] >= lv - TOL):
                        continue
                    pc = C[i - 1]
                    if abs(pc - lv) <= TOL:
                        # prior bar already in the band: only happens at a segment start (RTH open while price
                        # sits on the level). Not a fresh touch, skip this segment's first touch.
                        done.add((td, seg[i])); continue
                    s = 1 if pc > lv else -1
                    done.add((td, seg[i]))
                    ct = ets[i].astimezone(ZoneInfo("America/Chicago"))
                    hvl_prev = float(r["hvl"])
                    nxt = by_date.get(td.isoformat())
                    t = {"kind": kind, "level": name, "shift": sh, "trading_date": td.isoformat(),
                         "levels_row": r["date"], "segment": seg[i], "time_ct": ct.strftime("%Y-%m-%d %H:%M"),
                         "bucket": bucket(ct, seg[i]), "level_price": lv,
                         "side": "from above (support)" if s > 0 else "from below (resistance)",
                         "regime": "above HVL" if pc > hvl_prev else "below HVL",
                         "hvl_change": (float(rows[nxt]["hvl"]) - hvl_prev) if nxt is not None else None}
                    gap = (s > 0 and O[i] < lv - TOL) or (s < 0 and O[i] > lv + TOL)
                    t["gap_through"] = gap
                    if not gap:
                        t.update(measure(i, lv, s))
                    touches.append(t)

    cols = ["kind", "level", "shift", "trading_date", "levels_row", "segment", "time_ct", "bucket", "level_price",
            "side", "regime", "gap_through", "pierce", "touch_close", "mfe5", "mae5", "mfe15", "mae15", "mfe30",
            "mae30", "hit20", "close30", "held30", "broke30", "hvl_change"]
    with open(out / "touches.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore"); w.writeheader()
        for t in touches:
            w.writerow({c: (round(v, 2) if isinstance(v, float) else v) for c, v in t.items()})

    def q(vals):
        v = sorted(x for x in vals if x is not None)
        if not v:
            return ("", "", "")
        if len(v) < 4:
            m = statistics.median(v); return (m, m, m)
        a = statistics.quantiles(v, n=4, method="inclusive")
        return (round(a[0], 1), round(a[1], 1), round(a[2], 1))

    def summarize(group):
        m = [t for t in group if not t["gap_through"]]
        wins = sum(t.get("hit20") == "win" for t in m); losses = sum(t.get("hit20") == "loss" for t in m)
        amb = sum(t.get("hit20") == "ambiguous" for t in m)
        b = [t["broke30"] for t in m if t.get("broke30") is not None]
        hd = [t["held30"] for t in m if t.get("held30") is not None]
        row = {"n": len(group), "measured": len(m), "gap_through": len(group) - len(m),
               "thin": "THIN" if len(m) < 20 else "",
               "pct_from_above": round(100 * sum(t["side"].startswith("from above") for t in group) / len(group)),
               "hit20_win_pct": round(100 * wins / (wins + losses)) if wins + losses else "",
               "hit20_wins": wins, "hit20_losses": losses, "hit20_ambiguous": amb,
               "broke30_pct": round(100 * sum(b) / len(b)) if b else "",
               "held30_pct": round(100 * sum(hd) / len(hd)) if hd else ""}
        for f in ("pierce", "mfe5", "mae5", "mfe15", "mae15", "mfe30", "mae30"):
            a, med, c = q(t.get(f) for t in m)
            row[f"{f}_q1"], row[f"{f}_med"], row[f"{f}_q3"] = a, med, c
        return row

    from itertools import groupby
    groupings = [("level|segment|regime", lambda t: (t["kind"], t["level"], t["segment"], t["regime"])),
                 ("level|segment", lambda t: (t["kind"], t["level"], t["segment"], "all")),
                 ("level|segment|side", lambda t: (t["kind"], t["level"], t["segment"], t["side"])),
                 ("level|segment|bucket", lambda t: (t["kind"], t["level"], t["segment"], t["bucket"])),
                 ("level|segment|hvl_next_day (grading only)",
                  lambda t: (t["kind"], t["level"], t["segment"],
                             "HVL rose" if (t["hvl_change"] or 0) > 0 else "HVL fell/flat")),
                 ("all levels|segment", lambda t: (t["kind"], "ALL", t["segment"], "all"))]
    summary = []
    for gname, key in groupings:
        for k, g in groupby(sorted(touches, key=lambda t: tuple(str(x) for x in key(t))), key=key):
            g = list(g)
            summary.append({"grouping": gname, "kind": k[0], "level": k[1], "segment": k[2], "slice": k[3],
                            **summarize(g)})
    with open(out / "summary.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(summary[0])); w.writeheader(); w.writerows(summary)

    used = sorted(use_td)
    meta = {"bars": bars_path, "bars_meta": bars.get("meta"), "levels_csv": Path(csv_path).name,
            "tolerance_pts": TOL, "hit_pts": X, "control_shift_pts": CTRL_SHIFT,
            "trading_dates_used": len(used), "first": used[0].isoformat(), "last": used[-1].isoformat(),
            "skipped": skipped, "roll_flag_rows": [rows[i]["date"] for i in flagged],
            "touches_real": sum(t["kind"] == "real" for t in touches),
            "touches_ctrl": sum(t["kind"] == "ctrl" for t in touches)}
    (out / "meta.json").write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")
    print(json.dumps(meta, indent=2, default=str))


if __name__ == "__main__":
    main(*sys.argv[1:4])
