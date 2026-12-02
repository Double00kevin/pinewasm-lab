"""Make a synthetic 5-min regular-hours bar file (random walk, made-up prices) for testing the pipeline.

Its profit numbers mean nothing. Weekdays only, 09:30-16:00 New York, no holidays.
Usage: python tools/make_synthetic.py OUT.json --start 2025-12-01 --months 12 [--seed 7] [--trend 0] [--volcluster] [--drift 0]
       [--split dev|holdout]
Default is a pure random walk: a sound pipeline should NOT find settings that hold up on it.
--trend 0.0004 plants a real intraday-momentum edge (a positive control: walk-forward should find it).
--volcluster gives each day a volatility multiplier that persists from day to day (no directional edge).
--drift X adds a constant per-bar log drift, e.g. 0.0000127 (about +25% a year; no timing edge).
Standard library only (no tzdata needed: US DST rules are computed here).
"""
import argparse, datetime as dt, json, math, random


def us_dst(day: dt.date) -> bool:
    """True if New York is on daylight time on this date (2nd Sunday of March to 1st Sunday of November)."""
    def nth_sunday(year, month, n):
        d = dt.date(year, month, 1)
        d += dt.timedelta(days=(6 - d.weekday()) % 7)
        return d + dt.timedelta(weeks=n - 1)
    return nth_sunday(day.year, 3, 2) <= day < nth_sunday(day.year, 11, 1)


def add_months(d: dt.date, n: int) -> dt.date:
    y, m = divmod(d.month - 1 + n, 12)
    return dt.date(d.year + y, m + 1, 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--start", default="2025-12-01")
    ap.add_argument("--months", type=int, default=12)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--price", type=float, default=500.0)
    ap.add_argument("--trend", type=float, default=0.0,
                    help="per-bar std-dev of a random daily drift; 0 = pure random walk (no edge). 0.0004 plants an intraday-momentum edge")
    ap.add_argument("--volcluster", action="store_true",
                    help="daily volatility multiplier exp(AR(1)), persistent from day to day; no directional edge")
    ap.add_argument("--drift", type=float, default=0.0, help="constant per-bar log drift (no timing edge), e.g. 0.0000127")
    ap.add_argument("--split", default=None, help="written to meta.split (e.g. holdout)")
    a = ap.parse_args()
    rng = random.Random(a.seed)
    start = dt.date.fromisoformat(a.start)
    end = add_months(start.replace(day=1), a.months)
    cols = {k: [] for k in ("open", "high", "low", "close", "volume", "time")}
    px, day = a.price, start
    vrng = random.Random(f"volcluster-{a.seed}")  # own stream: the default file for a seed stays the same
    PHI, SD = 0.9, 0.35  # AR(1) of log volatility: day-to-day persistence, and its long-run std-dev
    x = 0.0
    while day < end:
        if day.weekday() < 5:
            utc_open_hour = 13 if us_dst(day) else 14  # 09:30 New York in UTC
            t0 = dt.datetime(day.year, day.month, day.day, utc_open_hour, 30, tzinfo=dt.timezone.utc)
            vm = 1.0
            if a.volcluster:
                x = PHI * x + vrng.gauss(0, SD * math.sqrt(1 - PHI * PHI))
                vm = math.exp(x)
            px *= math.exp(rng.gauss(0, 0.004 * vm))  # overnight gap
            drift = rng.gauss(0, a.trend) if a.trend else 0.0  # optional per-day trend (a planted edge)
            for k in range(78):
                vol = (0.0018 if k < 6 else 0.0011) * vm  # busier first half hour
                o = px
                c = o * math.exp(a.drift + drift + rng.gauss(0, vol))
                h = max(o, c) * math.exp(abs(rng.gauss(0, vol / 2)))
                l = min(o, c) * math.exp(-abs(rng.gauss(0, vol / 2)))
                cols["open"].append(round(o, 2)); cols["close"].append(round(c, 2))
                cols["high"].append(round(max(h, o, c), 2)); cols["low"].append(round(min(l, o, c), 2))
                cols["volume"].append(int(rng.uniform(2e5, 1.2e6) * (2.5 if k < 6 else 1)))
                cols["time"].append(int((t0 + dt.timedelta(minutes=5 * k)).timestamp() * 1000))
                px = c
        day += dt.timedelta(days=1)
    cols["meta"] = {"synthetic": True, "seed": a.seed, "trend": a.trend, "note": "random walk test data; profits mean nothing"}
    if a.volcluster:
        cols["meta"]["volcluster"] = {"phi": PHI, "sd": SD}
    if a.drift:
        cols["meta"]["drift"] = a.drift
    if a.split:
        cols["meta"]["split"] = a.split
    with open(a.out, "w") as f:
        json.dump(cols, f)
    print(f"wrote {len(cols['time'])} bars, {a.start} -> {end - dt.timedelta(days=1)}, to {a.out}")


if __name__ == "__main__":
    main()
