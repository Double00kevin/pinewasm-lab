"""Pick settings from a plateau, not a lone peak.

1. Score every feasible trial: the average of its percentile rank on profit factor (higher is better)
   and on max drawdown % (lower is better). Infeasible or failed trials score 0.
2. Candidates: feasible trials on the first few Pareto fronts (near the front).
3. For each candidate, take its k nearest trials in input space (inputs scaled to 0..1, itself included).
   Its plateau score is the median score of those neighbors.
4. Pick the candidate with the best plateau score (ties: better own score).
"""
from __future__ import annotations

import math
import statistics

from .search import pf_value

FRONTS = 3


def _ranks(vals: list[float], higher_better: bool) -> list[float]:
    n = len(vals)
    if n == 1:
        return [1.0]
    order = sorted(range(n), key=lambda i: vals[i], reverse=not higher_better)  # worst first
    out = [0.0] * n
    i = 0
    while i < n:  # average ranks for ties
        j = i
        while j + 1 < n and vals[order[j + 1]] == vals[order[i]]:
            j += 1
        r = ((i + j) / 2) / (n - 1)
        for k in range(i, j + 1):
            out[order[k]] = r
        i = j + 1
    return out


def _fronts(points: list[tuple[float, float]]) -> list[int]:
    """Non-dominated sorting for (maximize a, minimize b). Returns the front number (0 = Pareto front)."""
    n = len(points)
    front = [-1] * n
    remaining = set(range(n))
    level = 0
    while remaining:
        cur = [i for i in remaining if not any(
            points[j][0] >= points[i][0] and points[j][1] <= points[i][1] and points[j] != points[i]
            for j in remaining)]
        for i in cur:
            front[i] = level
        remaining -= set(cur)
        level += 1
    return front


def _vector(space, values):
    v = []
    for p in space:
        x = values[str(p["id"])]
        if p["type"] == "choice":
            v.append(p["choices"].index(x) / max(1, len(p["choices"]) - 1))
        else:
            span = (p["hi"] - p["lo"]) or 1
            v.append((x - p["lo"]) / span)
    return v


def pick(records: list[dict], space: list[dict], k: int | None = None) -> dict | None:
    valid = [r for r in records if r.get("metrics") is not None]
    feas = [r for r in valid if r["feasible"]]
    if not feas:
        return None
    pf = [pf_value(r["metrics"]) for r in feas]
    dd = [float(r["metrics"]["maxDrawdownPct"]) for r in feas]
    rp, rd = _ranks(pf, True), _ranks(dd, False)
    score = {id(r): (a + b) / 2 for r, a, b in zip(feas, rp, rd)}
    fronts = _fronts(list(zip(pf, dd)))
    cands = [r for r, f in zip(feas, fronts) if f < FRONTS]
    k = k or max(5, round(math.sqrt(len(valid))))
    vecs = {id(r): _vector(space, r["inputs"]) for r in valid}
    best = None
    for c in cands:
        cv = vecs[id(c)]
        near = sorted(valid, key=lambda r: math.dist(cv, vecs[id(r)]))[:k]
        plateau = statistics.median(score.get(id(r), 0.0) for r in near)
        key = (plateau, score[id(c)])
        if best is None or key > best[0]:
            best = (key, c, len(near))
    (plateau, own), rec, n = best
    return {"trial": rec["trial"], "inputs": rec["inputs"], "metrics": rec["metrics"], "plateauScore": round(plateau, 4),
            "ownScore": round(own, 4), "neighbors": n, "candidates": len(cands), "feasibleTrials": len(feas)}
