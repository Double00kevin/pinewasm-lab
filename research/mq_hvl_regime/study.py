"""Are NQ regular-hours days wider and faster when they open below MenthorQ's HVL? Descriptive study, not a strategy.

Usage: python research/mq_hvl_regime/study.py <menthorq_eod_csv> data/NQ_5m.json <out_dir>

Rules (same data hygiene as research/mq_level_reactions/study.py)
- A levels row dated D is used only for trading date D+1 (the next row's date). Nothing from the same day is an input.
- Holdout trading dates 2026-10-01 .. 2026-11-28 are skipped entirely.
- Roll days: MenthorQ eod_close vs the bar file's 17:00 ET close differ by > 30 pts -> rows within 2 trading days
  skipped; plus 2026-06-10 .. 06-17 by calendar (eod_close blank that quarter).
- Session = RTH 9:30-16:00 ET (8:30-15:00 CT), 5-min bars. Sessions with fewer than 70 of 78 bars are skipped.
- Regime = where the 9:30 ET open sits vs the prior-day EOD HVL:
    above  open > HVL * (1 + NEAR)
    below  open < HVL * (1 - NEAR)
    near   otherwise (NEAR = 0.15%, about 30-40 NQ points)
  crossed = the RTH high/low range contained HVL at some point.
- Measures per session:
    range, up_exc (high - open), dn_exc (open - low), net (close - open)
    rv_pct: realized volatility, sqrt(sum of squared 5-min log returns) in percent (5-min, not 1-min: no full 1-min history)
    m15 / m30: median absolute close-to-close move over non-overlapping 15 / 30-min blocks, in points
    first hour = 9:30-10:30 ET (8:30-9:30 CT). After it, the first bar that trades past the first-hour high or low is
    the break. Follow-through: within 60 min after that bar, price runs another 50% of the first-hour range past the
    break level before trading back to the first-hour midpoint. Reversal: back to the midpoint first. A bar doing
    both is "ambiguous" and left out of the rate. No break all day = "no break".
- hvl_drift = that day's EOD HVL minus the HVL used. Known only after the close; for grading only.
"""
from __future__ import annotations
import csv, json, math, sys, statistics, datetime as dt
from pathlib import Path
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
HOLDOUT = (dt.date(2026, 10, 1), dt.date(2026, 11, 28))
NEAR = 0.0015
THIN = 20


def q(xs):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return (None, None, None)
    if len(xs) < 4:
        m = statistics.median(xs); return (m, m, m)
    a, b, c = statistics.quantiles(xs, n=4, method="inclusive")
    return (round(a, 2), round(b, 2), round(c, 2))


def main(csv_path, bars_path, out_dir):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    rows = list(csv.DictReader(open(csv_path, newline="", encoding="utf-8")))
    bars = json.loads(Path(bars_path).read_text(encoding="utf-8"))
    T, O, H, L, C = bars["time"], bars["open"], bars["high"], bars["low"], bars["close"]
    ets = [dt.datetime.fromtimestamp(t / 1000, ET) for t in T]

    c17 = {e.date().isoformat(): c for e, c in zip(ets, C) if e.hour == 16 and e.minute == 55}
    bad = set()
    for i, r in enumerate(rows):
        if r["eod_close"] and r["date"] in c17 and abs(float(r["eod_close"]) - c17[r["date"]]) > 30:
            bad.update(range(i - 2, i + 3))
        if "2026-06-10" <= r["date"] <= "2026-06-17":
            bad.add(i)
    by_date = {r["date"]: i for i, r in enumerate(rows)}

    sess = {}
    for i, e in enumerate(ets):
        m = e.hour * 60 + e.minute
        if 570 <= m < 960:
            sess.setdefault(e.date(), []).append(i)

    skipped = {"holdout": 0, "roll": 0, "no_levels": 0, "stale_row": 0, "short_session": 0}
    out_rows = []
    ri = -1
    for d in sorted(sess):
        while ri + 1 < len(rows) and rows[ri + 1]["date"] < d.isoformat():
            ri += 1
        if HOLDOUT[0] <= d <= HOLDOUT[1]:
            skipped["holdout"] += 1; continue
        if ri < 0:
            skipped["no_levels"] += 1; continue
        if (d - dt.date.fromisoformat(rows[ri]["date"])).days > 5:
            skipped["stale_row"] += 1; continue
        if ri in bad:
            skipped["roll"] += 1; continue
        ix = sess[d]
        if len(ix) < 70:
            skipped["short_session"] += 1; continue
        hvl = float(rows[ri]["hvl"])
        op, hi, lo, cl = O[ix[0]], max(H[i] for i in ix), min(L[i] for i in ix), C[ix[-1]]
        reg = "above" if op > hvl * (1 + NEAR) else "below" if op < hvl * (1 - NEAR) else "near"
        lr = [math.log(C[ix[k]] / C[ix[k - 1]]) for k in range(1, len(ix))]
        rv = math.sqrt(sum(x * x for x in lr)) * 100
        closes = [O[ix[0]]] + [C[i] for i in ix]
        m15 = statistics.median(abs(closes[k + 3] - closes[k]) for k in range(0, len(closes) - 3, 3))
        m30 = statistics.median(abs(closes[k + 6] - closes[k]) for k in range(0, len(closes) - 6, 6))

        fh = [i for i in ix if ets[i].hour * 60 + ets[i].minute < 630]
        rest = [i for i in ix if ets[i].hour * 60 + ets[i].minute >= 630]
        fhh, fhl = max(H[i] for i in fh), min(L[i] for i in fh)
        fhr, mid = fhh - fhl, (fhh + fhl) / 2
        brk, res = None, "no break"
        for k, i in enumerate(rest):
            up, dn = H[i] > fhh, L[i] < fhl
            if up and dn:
                brk, res = "both same bar", "ambiguous"; break
            if up or dn:
                s = 1 if up else -1
                brk = "up" if up else "down"
                lvl = fhh if up else fhl
                tgt = lvl + s * 0.5 * fhr
                res = "neither"
                for j in rest[k:k + 13]:  # break bar + next 60 min
                    hit = (H[j] >= tgt) if s > 0 else (L[j] <= tgt)
                    back = (L[j] <= mid) if s > 0 else (H[j] >= mid)
                    if hit and back:
                        res = "ambiguous"; break
                    if hit:
                        res = "follow-through"; break
                    if back:
                        res = "reversal"; break
                break
        nxt = by_date.get(d.isoformat())
        out_rows.append({
            "date": d.isoformat(), "levels_row": rows[ri]["date"], "hvl": hvl, "open": op, "high": hi, "low": lo,
            "close": cl, "regime": reg, "open_vs_hvl_pts": round(op - hvl, 2), "crossed": lo <= hvl <= hi,
            "range": round(hi - lo, 2), "up_exc": round(hi - op, 2), "dn_exc": round(op - lo, 2),
            "net": round(cl - op, 2), "rv_pct": round(rv, 3), "m15": round(m15, 2), "m30": round(m30, 2),
            "fh_range": round(fhr, 2), "fh_break": brk or "none", "fh_result": res,
            "hvl_drift": (float(rows[nxt]["hvl"]) - hvl) if nxt is not None else None})

    with open(out / "sessions.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out_rows[0])); w.writeheader(); w.writerows(out_rows)

    def summarize(group, rs):
        n = len(rs)
        rec = {"group": group, "n": n, "thin": n < THIN}
        for k in ("range", "up_exc", "dn_exc", "net", "rv_pct", "m15", "m30", "fh_range", "hvl_drift"):
            a, b, c = q([r[k] for r in rs])
            rec[f"{k}_q1"], rec[f"{k}_med"], rec[f"{k}_q3"] = a, b, c
        rec["crossed_pct"] = round(100 * sum(r["crossed"] for r in rs) / n, 1) if n else None
        brk = [r for r in rs if r["fh_result"] in ("follow-through", "reversal")]
        rec["fh_broke_pct"] = round(100 * sum(r["fh_break"] in ("up", "down") for r in rs) / n, 1) if n else None
        rec["fh_scored"] = len(brk)
        rec["fh_follow_pct"] = round(100 * sum(r["fh_result"] == "follow-through" for r in brk) / len(brk), 1) if brk else None
        rec["fh_break_down_pct"] = round(100 * sum(r["fh_break"] == "down" for r in rs) /
                                         max(1, sum(r["fh_break"] in ("up", "down") for r in rs)), 1)
        return rec

    groups = [("all", out_rows)]
    for reg in ("above", "near", "below"):
        groups.append((reg, [r for r in out_rows if r["regime"] == reg]))
    for reg in ("above", "near", "below"):
        for cr in (False, True):
            groups.append((f"{reg} / {'crossed' if cr else 'no cross'}",
                           [r for r in out_rows if r["regime"] == reg and r["crossed"] == cr]))
    for yr in ("2025", "2026"):
        for reg in ("above", "below"):
            groups.append((f"{yr} {reg}", [r for r in out_rows if r["regime"] == reg and r["date"].startswith(yr)]))
    # Check: is "below HVL" just "yesterday was wild"? Split by the previous kept session's range (above/below median).
    prev = {out_rows[i]["date"]: out_rows[i - 1]["range"] for i in range(1, len(out_rows))}
    pm = statistics.median(prev.values())
    for lab, f in (("calm prior day", lambda v: v <= pm), ("wild prior day", lambda v: v > pm)):
        for reg in ("above", "below"):
            groups.append((f"{lab} / {reg}", [r for r in out_rows if r["date"] in prev and f(prev[r["date"]])
                                              and r["regime"] == reg]))
    summ = [summarize(g, rs) for g, rs in groups]
    with open(out / "summary.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(summ[0])); w.writeheader(); w.writerows(summ)
    json.dump({"sessions": len(out_rows), "skipped": skipped, "near_band_pct": NEAR * 100,
               "first_date": out_rows[0]["date"], "last_date": out_rows[-1]["date"],
               "holdout_excluded": [str(HOLDOUT[0]), str(HOLDOUT[1])], "bars": "5-min RTH"},
              open(out / "meta.json", "w"), indent=2)
    print(json.dumps({"sessions": len(out_rows), "skipped": skipped}))
    for s in summ:
        print(f'{s["group"]:<22} n={s["n"]:>3} range={s["range_med"]} ({s["range_q1"]}-{s["range_q3"]}) '
              f'up={s["up_exc_med"]} dn={s["dn_exc_med"]} rv={s["rv_pct_med"]} m15={s["m15_med"]} m30={s["m30_med"]} '
              f'fhR={s["fh_range_med"]} cross={s["crossed_pct"]} broke={s["fh_broke_pct"]} '
              f'follow={s["fh_follow_pct"]} (n{s["fh_scored"]}) down={s["fh_break_down_pct"]} drift={s["hvl_drift_med"]}')


if __name__ == "__main__":
    main(*sys.argv[1:4])
