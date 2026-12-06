"""Stats for the ORB x HVL default runs, plus the VIX check. Descriptive; nothing here is tuned.

Usage: python research/mq_orb_hvl/analyze.py <run dir> runs/mq_hvl_regime_nq5m/sessions.csv data/VIX_daily.json

Reads <run dir>/default_trades.json (from run_defaults.mjs). Writes <run dir>/stats.csv, monthly.csv,
by_regime_vix.csv, vix_range_check.csv and vix_meta.json, and prints a summary.
VIX used for a session = the VIX daily close of the previous trading day (known before the open).
"""
import csv, json, math, sys, statistics, datetime as dt
from collections import defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

ET = ZoneInfo("America/New_York")
PV = 20.0


def tstats(ts):
    n = len(ts)
    if not n:
        return {"trades": 0}
    pts = [t["pts"] for t in ts]; pnl = [t["pnl"] for t in ts]
    w = [t for t in ts if t["pnl"] > 0]; l = [t for t in ts if t["pnl"] <= 0]
    gp = sum(t["pnl"] for t in w); gl = -sum(t["pnl"] for t in l)
    eq, peak, dd = 0, 0, 0
    for p in pnl:
        eq += p; peak = max(peak, eq); dd = max(dd, peak - eq)
    return {"trades": n, "win_pct": round(100 * len(w) / n, 1),
            "avg_win_pts": round(statistics.mean(t["pts"] for t in w), 1) if w else None,
            "avg_loss_pts": round(statistics.mean(t["pts"] for t in l), 1) if l else None,
            "avg_win_usd": round(gp / len(w), 0) if w else None, "avg_loss_usd": round(-gl / len(l), 0) if l else None,
            "pf": round(gp / gl, 2) if gl else None, "net_usd": round(sum(pnl), 0),
            "avg_trade_usd": round(sum(pnl) / n, 0), "max_dd_usd": round(dd, 0)}


def main(run_dir, sessions_csv, vix_json):
    run = Path(run_dir)
    d = json.load(open(run / "default_trades.json"))
    sess = {r["date"]: r for r in csv.DictReader(open(sessions_csv, encoding="utf-8"))}
    vx = json.load(open(vix_json))
    vdates, vclose = vx["date"], vx["close"]

    def prior_vix(date):
        i = max((k for k, v in enumerate(vdates) if v < date), default=None)
        return vclose[i] if i is not None else None

    # VIX terciles over the sessions used (dev dates in the regime study)
    for r in sess.values():
        r["vix"] = prior_vix(r["date"])
    devs = [r for r in sess.values() if r["date"] < "2026-10-01" and r["vix"] is not None]
    allv = [r for r in sess.values() if r["vix"] is not None]
    t1, t2 = np.percentile([r["vix"] for r in allv], [100 / 3, 200 / 3])
    band = lambda v: "VIX low" if v <= t1 else "VIX mid" if v <= t2 else "VIX high"

    # 1) Range finding vs VIX: within each VIX band, above vs below
    rows = []
    for b in ("VIX low", "VIX mid", "VIX high"):
        for reg in ("above", "near", "below"):
            g = [float(r["range"]) for r in allv if band(r["vix"]) == b and r["regime"] == reg]
            rows.append({"vix_band": b, "regime": reg, "days": len(g), "thin": len(g) < 20,
                         "range_med": round(statistics.median(g), 1) if g else None,
                         "m15_med": round(statistics.median(float(r["m15"]) for r in allv if band(r["vix"]) == b and r["regime"] == reg), 1) if g else None})
    # regression: log(range) = a + b*below + c*near + d*log(prior VIX)
    X, y = [], []
    for r in allv:
        X.append([1, r["regime"] == "below", r["regime"] == "near", math.log(r["vix"])]); y.append(math.log(float(r["range"])))
    X, y = np.array(X, float), np.array(y)
    beta, *_ = np.linalg.lstsq(X, y, rcond=None)
    res = y - X @ beta; s2 = res @ res / (len(y) - X.shape[1])
    se = np.sqrt(np.diag(s2 * np.linalg.inv(X.T @ X)))
    X0 = X[:, [0, 3]]; b0, *_ = np.linalg.lstsq(X0, y, rcond=None)
    r2_vix = 1 - ((y - X0 @ b0) @ (y - X0 @ b0)) / ((y - y.mean()) @ (y - y.mean()))
    r2_both = 1 - (res @ res) / ((y - y.mean()) @ (y - y.mean()))
    reg_out = {"n": len(y), "below_coef": round(beta[1], 3), "below_se": round(se[1], 3),
               "below_effect_pct": round(100 * (math.exp(beta[1]) - 1), 1),
               "below_effect_ci95_pct": [round(100 * (math.exp(beta[1] - 1.96 * se[1]) - 1), 1),
                                         round(100 * (math.exp(beta[1] + 1.96 * se[1]) - 1), 1)],
               "logvix_coef": round(beta[3], 3), "r2_vix_only": round(r2_vix, 3), "r2_vix_plus_hvl": round(r2_both, 3),
               "vix_tercile_cuts": [round(t1, 2), round(t2, 2)],
               "corr_below_vs_vix": round(float(np.corrcoef(X[:, 1], X[:, 3])[0, 1]), 3)}
    with open(run / "vix_range_check.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    json.dump({"vix_source": vx["source"], "regression_log_range": reg_out}, open(run / "vix_meta.json", "w"), indent=2)

    # 2) Trade stats per version
    stats, monthly, byrv = [], [], []
    for name, v in d.items():
        ts = []
        for t in v["trades"]:
            e = dt.datetime.fromtimestamp(t["entryTime"] / 1000, ET)
            date = e.date().isoformat(); s = sess.get(date)
            ts.append({"date": date, "month": date[:7], "pnl": t["pnl"],
                       "pts": round((t["exitPrice"] - t["entryPrice"]) * t["sign"], 2), "side": t["entryId"],
                       "regime": s["regime"] if s else "?", "vix": prior_vix(date)})
        st = {"version": name, **tstats(ts)}
        months = defaultdict(float)
        for t in ts:
            months[t["month"]] += t["pnl"]
        st["months"] = len(months); st["months_up_pct"] = round(100 * sum(x > 0 for x in months.values()) / len(months), 1)
        stats.append(st)
        for m in sorted(months):
            monthly.append({"version": name, "month": m, "net_usd": round(months[m], 0),
                            "trades": sum(t["month"] == m for t in ts)})
        if name in ("orb_hvl_all", "orb_hvl_all_flat"):
            for reg in ("above", "near", "below"):
                for b in ("all VIX", "VIX low", "VIX mid", "VIX high"):
                    g = [t for t in ts if t["regime"] == reg and t["vix"] is not None and (b == "all VIX" or band(t["vix"]) == b)]
                    byrv.append({"version": name, "regime": reg, "vix_band": b, **tstats(g), "thin": len(g) < 20})
            for side in ("L", "S"):
                byrv.append({"version": name, "regime": "side " + side, "vix_band": "all VIX",
                             **tstats([t for t in ts if t["side"] == side]), "thin": False})
    for fn, rs in (("stats.csv", stats), ("monthly.csv", monthly), ("by_regime_vix.csv", byrv)):
        keys = []
        for r in rs:
            keys += [k for k in r if k not in keys]
        with open(run / fn, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=keys); w.writeheader(); w.writerows(rs)
    print(json.dumps(reg_out))
    for r in rows: print(r)
    for s in stats: print(s)
    for r in byrv: print({k: r.get(k) for k in ("version", "regime", "vix_band", "trades", "win_pct", "pf", "avg_trade_usd", "net_usd")})


if __name__ == "__main__":
    main(*sys.argv[1:4])
