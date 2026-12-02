"""Coin-flip noise bars for the walk-forward noise test (method "signflip-v1").

Every bar keeps its size and its place in time, but its direction is a fair coin flip. That keeps the real
volatility pattern (busy open, quiet lunch, wild days, gap sizes) and removes anything a strategy could use to
predict direction. The file's average drift is put back, so a strategy gets no credit for simply being long
while the market rose. Standard library only.
"""
from __future__ import annotations

import copy
import math
import random
from collections import Counter
from pathlib import Path

from . import common as c

METHOD = "signflip-v1"


def usual_step(times: list[int]) -> int | None:
    """The most common time step between bars (ties: the smaller step)."""
    steps = Counter(b - a for a, b in zip(times, times[1:]))
    if not steps:
        return None
    top = max(steps.values())
    return min(s for s, n in steps.items() if n == top)


def _decimals(tick: float) -> int:
    s = f"{tick:.10f}".rstrip("0")
    return len(s.split(".")[1]) if "." in s else 0


def make_noise(bars: dict, seed: int, path: Path | str | None = None) -> dict:
    """Return a copy of `bars` whose bar directions are fair coin flips (see the module docstring)."""
    if c.is_holdout(Path(path) if path else Path(""), bars):
        raise c.HoldoutRefused("REFUSED: noise bars are never made from the locked holdout set.")
    o, h, l, cl, t = bars["open"], bars["high"], bars["low"], bars["close"], bars["time"]
    n = len(cl)
    if not n:
        raise ValueError("bar file has no bars")
    tick = float(bars.get("mintick") or 0.01)
    step = usual_step(t)

    g, cb, hb, lb, brk = [], [], [], [], []
    for i in range(n):
        pc = o[0] if i == 0 else cl[i - 1]
        g.append(math.log(o[i] / pc))
        cb.append(math.log(cl[i] / o[i]))
        hb.append(math.log(h[i] / o[i]))
        lb.append(math.log(l[i] / o[i]))
        brk.append(i > 0 and step is not None and t[i] - t[i - 1] > step)
    mu_c = sum(cb) / n
    gaps = [g[i] for i in range(n) if brk[i]]
    mu_g = sum(gaps) / len(gaps) if gaps else 0.0

    rng = random.Random(seed)
    dec = _decimals(tick)
    snap = lambda x: round(round(x / tick) * tick, dec)  # noqa: E731
    out_o, out_h, out_l, out_c = [], [], [], []
    prev_close = None  # unrounded, carried forward
    for i in range(n):
        s = 1 if rng.random() < 0.5 else -1
        if s == 1:
            c2, h2, l2 = cb[i], hb[i], lb[i]
        else:
            c2, h2, l2 = 2 * mu_c - cb[i], 2 * mu_c - lb[i], 2 * mu_c - hb[i]
        h2, l2 = max(h2, 0.0, c2), min(l2, 0.0, c2)
        if brk[i]:
            tt = 1 if rng.random() < 0.5 else -1
            g2 = mu_g + tt * (g[i] - mu_g)
        else:
            g2 = s * g[i]
        op = o[0] if i == 0 else prev_close * math.exp(g2)
        cp = op * math.exp(c2)
        ro, rc = snap(op), snap(cp)
        rh, rl = snap(op * math.exp(h2)), snap(op * math.exp(l2))
        rh, rl = max(rh, ro, rc), min(rl, ro, rc)
        if rl <= 0:
            raise ValueError(f"noise bar {i} has a price at or below zero; this file is too volatile for {METHOD}")
        out_o.append(ro); out_h.append(rh); out_l.append(rl); out_c.append(rc)
        prev_close = cp

    out = {k: copy.deepcopy(v) for k, v in bars.items() if k not in ("open", "high", "low", "close")}
    out.update(open=out_o, high=out_h, low=out_l, close=out_c)
    meta = dict(out.get("meta") or {})
    meta["noise"] = {"method": METHOD, "seed": seed}
    out["meta"] = meta
    return out
