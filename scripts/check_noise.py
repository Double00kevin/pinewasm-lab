"""Acceptance check for optimizer/noise.py (coin-flip noise bars). Plain script, standard library only.

Usage: python scripts/check_noise.py
Makes its own synthetic files in a temp folder; touches nothing in data/ or runs/.
"""
from __future__ import annotations

import math
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from optimizer import common as c  # noqa: E402
from optimizer.noise import make_noise  # noqa: E402

FAILS: list[str] = []


def check(ok: bool, what: str):
    print(f"{'pass' if ok else 'FAIL'}  {what}")
    if not ok:
        FAILS.append(what)


def synth(out: Path, *extra: str) -> dict:
    subprocess.run([sys.executable, str(ROOT / "tools" / "make_synthetic.py"), str(out), "--months", "12", *extra],
                   check=True, capture_output=True)
    return c.load_bars(out)


def total_log_return(b: dict) -> float:
    return math.log(b["close"][-1] / b["open"][0])


def abs_body_sum(b: dict) -> float:
    return sum(abs(math.log(cl / op)) for op, cl in zip(b["open"], b["close"]))


def day_corr(b: dict) -> float:
    """Correlation between each day's first-hour return and its rest-of-day return."""
    days: dict[str, list[int]] = {}
    for i, t in enumerate(b["time"]):
        days.setdefault(c.iso(t), []).append(i)
    xs, ys = [], []
    for idx in days.values():
        if len(idx) < 24:
            continue
        o0, c11, cl = b["open"][idx[0]], b["close"][idx[11]], b["close"][idx[-1]]
        xs.append(math.log(c11 / o0))
        ys.append(math.log(cl / c11))
    return statistics.correlation(xs, ys)


def main() -> int:
    with tempfile.TemporaryDirectory(prefix="check_noise_") as tmp:
        tmp = Path(tmp)
        src = synth(tmp / "rw_dev.json", "--seed", "11")
        tick = float(src.get("mintick") or 0.01)
        nz = make_noise(src, 1)

        n = len(src["close"])
        check(all(len(nz[k]) == n for k in ("open", "high", "low", "close", "volume", "time")), f"same bar count ({n})")
        check(nz["time"] == src["time"] and nz["volume"] == src["volume"], "time and volume identical to the input")
        check(nz["meta"].get("noise") == {"method": "signflip-v1", "seed": 1}, "meta.noise records method and seed")
        check({k: v for k, v in nz["meta"].items() if k != "noise"} == src["meta"], "other meta keys copied unchanged")

        bad = []
        for i in range(n):
            o, h, l, cl = nz["open"][i], nz["high"][i], nz["low"][i], nz["close"][i]
            on_grid = all(abs(x / tick - round(x / tick)) < 1e-6 for x in (o, h, l, cl))
            if not (l <= min(o, cl) and h >= max(o, cl) and min(o, h, l, cl) > 0 and on_grid):
                bad.append(i)
        check(not bad, f"every bar valid: low <= min(open, close), high >= max(open, close), prices > 0, on the {tick} tick grid"
                       + (f" (bad bars: {bad[:5]})" if bad else ""))

        check(make_noise(src, 1) == nz, "same seed gives the same file")
        nz2 = make_noise(src, 2)
        check(nz2["close"] != nz["close"], "different seeds give different files")

        a_in, a_nz = abs_body_sum(src), abs_body_sum(nz)
        rel = abs(a_nz / a_in - 1)
        check(rel < 0.01, f"sum of |ln(close/open)| within 1% of the input ({a_nz:.4f} vs {a_in:.4f}, {rel * 100:.3f}%)")

        tr_in = total_log_return(src)
        trs = [total_log_return(make_noise(src, s)) for s in range(1, 201)]
        m, se = statistics.mean(trs), statistics.stdev(trs) / math.sqrt(len(trs))
        check(abs(m - tr_in) < 4 * se, f"drift kept: mean total log return over 200 seeds {m:+.4f} vs input {tr_in:+.4f} (4 SE = {4 * se:.4f})")

        trend = synth(tmp / "trend_dev.json", "--seed", "12", "--trend", "0.0004")
        r_in = day_corr(trend)
        rs = [day_corr(make_noise(trend, s)) for s in range(1, 21)]
        r_nz = statistics.mean(rs)
        check(r_in > 0.2, f"--trend 0.0004 file: first-hour vs rest-of-day correlation clearly positive in the input ({r_in:+.3f})")
        check(abs(r_nz) < 0.05, f"--trend 0.0004 file: near zero in the noise version (mean of 20 seeds {r_nz:+.3f}, "
                                f"range {min(rs):+.3f} .. {max(rs):+.3f})")

        ho = synth(tmp / "rw_holdout.json", "--seed", "13", "--split", "holdout")
        for label, bars, path in (("meta.split", ho, None), ("file name", src, tmp / "X_holdout.json")):
            try:
                make_noise(bars, 1, path)
                check(False, f"holdout refused (by {label})")
            except c.HoldoutRefused as e:
                check("REFUSED" in str(e), f"holdout refused (by {label}): {e}")

    print("NOISE CHECK PASS" if not FAILS else f"NOISE CHECK FAIL ({len(FAILS)} failed)")
    return 1 if FAILS else 0


if __name__ == "__main__":
    raise SystemExit(main())
