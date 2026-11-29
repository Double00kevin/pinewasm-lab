"""Multi-objective settings search with Optuna NSGA-II: maximize profit factor, minimize max drawdown %.

Hard constraint: at least --min-trades closed trades, otherwise the trial is infeasible.
"""
from __future__ import annotations

import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import optuna

from . import space as sp

BATCH = 50  # = NSGA-II population size
PF_CAP = 10.0  # a trial with no losing trades counts as PF 10 for the search


def pf_value(m: dict) -> float:
    pf = m.get("profitFactor")
    return PF_CAP if pf is None else min(float(pf), PF_CAP)


def describe(pool, strategy: Path) -> dict:
    r = pool.run({"op": "describe", "strategy": str(strategy)})
    if not r.get("ok"):
        raise SystemExit(f"cannot compile {strategy}: {r.get('error')}")
    return r


def run_one(pool, strategy: Path, bars: Path, space: list[dict], values: dict, window=None, overrides=None, **want) -> dict:
    req = {"strategy": str(strategy), "bars": str(bars), "inputs": sp.engine_inputs(space, values)}
    if window:
        req["window"] = window
    if overrides:
        req["strategyOverrides"] = overrides
    req.update({k: True for k, v in want.items() if v})
    return pool.run(req)


def run_search(pool, strategy: Path, bars: Path, space: list[dict], n_trials: int, *, window=None, overrides=None,
               min_trades: int = 10, seed: int = 1, trials_path: Path | None = None, extra: dict | None = None,
               progress: bool = True) -> list[dict]:
    """Run the search. Returns every trial record; also appends each to trials_path as one JSON line."""
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    sampler = optuna.samplers.NSGAIISampler(seed=seed, population_size=BATCH)  # constraints come from trial.set_constraint
    study = optuna.create_study(directions=["maximize", "minimize"], sampler=sampler)
    dflt = sp.defaults(space)
    if all(sp.in_space(p, dflt[str(p["id"])]) for p in space):
        study.enqueue_trial({p["name"]: dflt[str(p["id"])] for p in space})

    lock = threading.Lock()
    records: list[dict] = []
    fh = open(trials_path, "a", encoding="utf-8", newline="\n") if trials_path else None
    t_start = time.time()

    def evaluate(trial, values):
        t0 = time.time()
        r = run_one(pool, strategy, bars, space, values, window, overrides)
        rec = {"trial": trial.number, "inputs": values, "isDefault": values == dflt, "ms": round((time.time() - t0) * 1000, 1)}
        if extra:
            rec.update(extra)
        if r.get("ok"):
            m = {k: v for k, v in r["metrics"].items() if k != "equityTime"}  # same for every trial: stored once in study.json
            rec.update(feasible=m["trades"] >= min_trades, metrics=m, engineMs=round(r.get("ms", 0), 1), error=None)
            obj = (pf_value(m), float(m["maxDrawdownPct"]))
            violation = max(0.0, float(min_trades - m["trades"]))
        else:
            rec.update(feasible=False, metrics=None, error=r.get("error"))
            obj, violation = (0.0, 100.0), float(min_trades)
        with lock:  # written as each trial finishes, so the dashboard updates live
            records.append(rec)
            if fh:
                fh.write(json.dumps(rec, separators=(",", ":")) + "\n")
                fh.flush()
            n = len(records)
            if progress and (n % 25 == 0 or n == n_trials):
                feas = [x for x in records if x["feasible"]]
                best = max((pf_value(x["metrics"]) for x in feas), default=None)
                rate = n / max(time.time() - t_start, 1e-9)
                print(f"  {n}/{n_trials} trials  {rate:.1f}/s  feasible {len(feas)}  best PF {best if best is None else round(best, 3)}"
                      f"  errors {sum(1 for x in records if x['error'])}", flush=True)
        return obj, violation

    # Ask/tell in fixed batches of one NSGA-II generation: trials are asked in order, run in parallel,
    # then told in trial-number order. So the same seed gives the same search, whatever the finish order.
    try:
        with ThreadPoolExecutor(max_workers=pool.size) as ex:
            done = 0
            while done < n_trials:
                batch = [study.ask() for _ in range(min(BATCH, n_trials - done))]
                vals = [{str(p["id"]): sp.suggest(t, p) for p in space} for t in batch]
                results = list(ex.map(evaluate, batch, vals))
                for t, (obj, violation) in zip(batch, results):
                    t.set_constraint("min_trades", violation)
                    study.tell(t, list(obj))
                done += len(batch)
    finally:
        if fh:
            fh.close()
    records.sort(key=lambda x: x["trial"])
    return records
