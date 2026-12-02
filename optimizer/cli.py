"""Command line: search, walkforward, and search --final (the one-time holdout check)."""
from __future__ import annotations

import argparse
import signal
import time
from pathlib import Path

from . import common as c
from . import final as final_mod
from . import plateau
from . import space as sp
from . import walkforward as wf
from .pool import ROOT, SHUTTING_DOWN, Pool, default_pool_size
from .search import describe, pf_value, run_one, run_search


def _common(ap):
    ap.add_argument("--strategy", required=True, type=Path, help="Pine v6 strategy file")
    ap.add_argument("--bars", required=True, type=Path, help="bar JSON file (dev set; the holdout is refused)")
    ap.add_argument("--study", required=True, help="name; output goes to <runs-dir>/<study>/")
    ap.add_argument("--min-trades", type=int, default=10, help="fewer trades than this = infeasible (default 10)")
    ap.add_argument("--slippage-ticks", type=int, default=None, help="override the strategy's slippage (stress test)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--workers", type=int, default=None, help=f"worker processes (default CPU count - 1 = {default_pool_size()})")
    ap.add_argument("--timeout", type=float, default=30.0, help="seconds per trial before the worker is killed (default 30)")
    ap.add_argument("--runs-dir", type=Path, default=ROOT / "runs")


def parser():
    ap = argparse.ArgumentParser(prog="python -m optimizer", description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search", help="multi-objective settings search")
    _common(s)
    s.add_argument("--trials", type=int, default=1000)
    s.add_argument("--final", action="store_true", help="one-time holdout check of ONE settings set (no search)")
    s.add_argument("--set", action="append", metavar="ID_OR_TITLE=VALUE", help="refused with --final (kept so the refusal is plain)")
    s.add_argument("--set-from", metavar="FILE", help="with --final: runs/<study>/finalist.json of a walk-forward that holds up")
    w = sub.add_parser("walkforward", help="rolling tune/test windows over the dev set")
    _common(w)
    w.add_argument("--trials", type=int, default=300, help="trials per fold (default 300)")
    w.add_argument("--tune-months", type=int, default=4)
    w.add_argument("--test-months", type=int, default=1)
    w.add_argument("--step-months", type=int, default=1)
    w.add_argument("--noise-runs", type=wf.noise_runs_arg, default=wf.NOISE_RUNS_DEFAULT, metavar="N",
                   help=f"coin-flip noise versions to test against (default {wf.NOISE_RUNS_DEFAULT}; 0, or "
                        f"{wf.NOISE_RUNS_MIN} to {wf.NOISE_RUNS_MAX}). 0 means the verdict can't be 'holds up'")
    return ap


def _sigterm(signum, frame):
    # Stop (dashboard) sends SIGTERM: exit through the normal path so temp noise files are removed and workers closed.
    SHUTTING_DOWN.set()
    raise SystemExit(143)


def main(argv=None) -> int:
    args = parser().parse_args(argv)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _sigterm)
    strategy, bars_path = args.strategy.resolve(), args.bars.resolve()
    for p in (strategy, bars_path):
        if not p.exists():
            raise SystemExit(f"not found: {p}")
    bars = c.load_bars(bars_path)
    final = getattr(args, "final", False)
    c.guard_holdout(bars_path, bars, final)  # exits non-zero for a holdout file unless --final
    runs_dir = args.runs_dir.resolve()
    study_dir = runs_dir / args.study

    with Pool(args.workers, args.timeout) as pool:
        d = describe(pool, strategy)
        if final:
            out = final_mod.run(pool, strategy, bars_path, bars, study_dir, runs_dir, args, d)
            m = out["metrics"]
            print(f"FINAL holdout: {m['trades']} trades, PF {m['profitFactor']}, net {m['netProfit']:.2f}, "
                  f"max DD {m['maxDrawdownPct']:.2f}%, buy-and-hold {m['buyHoldReturn']:+.2f}%  -> {c.rel(study_dir / 'final.json')}")
            return 0
        if args.cmd == "search":
            return _search(pool, args, strategy, bars_path, bars, runs_dir, study_dir, d)
        return _walkforward(pool, args, strategy, bars_path, bars, runs_dir, study_dir, d)


def _study_base(args, strategy, bars_path, bars, d, pool, overrides):
    si = d.get("strategyInfo") or {}
    return {"study": args.study, "strategy": c.rel(strategy), "strategySha256": c.sha256(strategy),
            "bars": c.rel(bars_path), "barsSha256": c.sha256(bars_path), "barsCount": len(bars["time"]),
            "range": {"from": c.iso(bars["time"][0]), "to": c.iso(bars["time"][-1]), "fromMs": bars["time"][0], "toMs": bars["time"][-1]},
            "engineCommit": c.engine_commit(), "workers": pool.size, "timeoutS": args.timeout,
            "costs": {"commissionType": si.get("commission_type"), "commissionValue": si.get("commission_value"),
                      "slippageTicks": (overrides or {}).get("slippage", si.get("slippage")),
                      "slippageSource": "--slippage-ticks override" if overrides else "strategy's own setting"},
            "initialCapital": si.get("initial_capital")}


def _search(pool, args, strategy, bars_path, bars, runs_dir, study_dir, d) -> int:
    trials_path = study_dir / "trials.jsonl"
    if trials_path.exists() or (study_dir / "study.json").exists():
        raise SystemExit(f"study '{args.study}' already exists in {c.rel(study_dir)}; pick a new --study name")
    study_dir.mkdir(parents=True, exist_ok=True)
    space = sp.build_space(d["inputs"])
    if not space:
        raise SystemExit("no searchable inputs in this strategy")
    overrides = {"slippage": args.slippage_ticks} if args.slippage_ticks is not None else None
    dflt = sp.defaults(space)
    base = run_one(pool, strategy, bars_path, space, dflt, None, overrides, wantBuyHold=True)
    if not base.get("ok"):
        raise SystemExit(f"default settings failed: {base.get('error')}")
    bm = base["metrics"]
    info = _study_base(args, strategy, bars_path, bars, d, pool, overrides)
    info.update(status="running", started=c.now_iso(), ended=None,
                settings={"trials": args.trials, "minTrades": args.min_trades, "seed": args.seed, "slippageTicks": args.slippage_ticks,
                          "sampler": "optuna NSGAIISampler", "objectives": ["maximize profitFactor", "minimize maxDrawdownPct"]},
                space=space, defaults=dflt, inputs=d["inputs"],
                defaultMetrics={k: v for k, v in bm.items() if k not in ("equity", "equityTime", "buyHoldEquity")},
                buyHold={"returnPct": bm["buyHoldReturn"], "time": bm["equityTime"], "equity": bm["buyHoldEquity"]})
    c.write_json(study_dir / "study.json", info)
    c.append_run_log(runs_dir, f"- **{c.today()}:** search `{args.study}`: `{info['strategy']}` on `{info['bars']}` "
                               f"({info['range']['from']} → {info['range']['to']}), {args.trials} trials, NSGA-II, min {args.min_trades} trades"
                               + (f", slippage {args.slippage_ticks} ticks" if overrides else "") + ".")
    print(f"search {args.study}: {len(space)} inputs, {args.trials} trials, {pool.size} workers  -> {c.rel(trials_path)}", flush=True)
    t0 = time.time()
    recs = run_search(pool, strategy, bars_path, space, args.trials, overrides=overrides, min_trades=args.min_trades,
                      seed=args.seed, trials_path=trials_path)
    feas = [r for r in recs if r["feasible"]]
    errors = [r for r in recs if r["error"]]
    pick = plateau.pick(recs, space)
    info.update(status="done", ended=c.now_iso(), seconds=round(time.time() - t0, 1),
                summary={"trials": len(recs), "feasible": len(feas), "errors": len(errors),
                         "bestProfitFactor": max((pf_value(r["metrics"]) for r in feas), default=None),
                         "plateauPick": pick and {k: pick[k] for k in ("trial", "inputs", "plateauScore", "neighbors")}})
    c.write_json(study_dir / "study.json", info)
    print(f"done: {len(recs)} trials in {info['seconds']} s, {len(feas)} feasible, {len(errors)} errors", flush=True)
    if errors:
        print("first error:", errors[0]["error"])
    if pick:
        print(f"plateau pick (in-sample only, NOT proof): trial {pick['trial']} {pick['inputs']}")
    return 1 if errors else 0


def _walkforward(pool, args, strategy, bars_path, bars, runs_dir, study_dir, d) -> int:
    if (study_dir / "walkforward.json").exists():
        raise SystemExit(f"{c.rel(study_dir / 'walkforward.json')} already exists; pick a new --study name")
    study_dir.mkdir(parents=True, exist_ok=True)
    c.append_run_log(runs_dir, f"- **{c.today()}:** walk-forward `{args.study}`: `{c.rel(strategy)}` on `{c.rel(bars_path)}` "
                               f"({c.iso(bars['time'][0])} → {c.iso(bars['time'][-1])}), tune {args.tune_months} mo / test {args.test_months} mo / "
                               f"step {args.step_months} mo, {args.trials} trials per fold"
                               + (f", slippage {args.slippage_ticks} ticks" if args.slippage_ticks is not None else "")
                               + (f", noise test up to {args.noise_runs} runs" if args.noise_runs else ", no noise test") + ".")
    out = wf.run(pool, strategy, bars_path, bars, study_dir, args, d, print)
    print(f"VERDICT: {out['verdict']}")
    for r in out["reasons"]:
        print("  -", r)
    print(f"-> {c.rel(study_dir / 'walkforward.json')}, {c.rel(study_dir / 'report.md')}")
    return 0
