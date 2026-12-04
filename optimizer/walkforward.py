"""Walk-forward: tune on N months, test on the next month, step forward, then stitch the test months together."""
from __future__ import annotations

import argparse
import json
import time
from fractions import Fraction
from pathlib import Path

from . import common as c
from . import plateau
from . import space as sp
from .noise import METHOD as NOISE_METHOD, make_noise
from .search import pf_value, run_one, run_search

# Verdict thresholds (plain, fixed in advance so the verdict can't be tuned after the fact).
MIN_OOS_TRADES = 30       # fewer out-of-sample trades than this: "not enough trades"
MIN_OOS_PF = 1.10         # combined out-of-sample profit factor must reach this
MIN_PROFITABLE_FOLDS = 0.5  # at least half the test months must make money
NOISE_ALPHA = 0.05        # the real result must beat coin-flip versions of the same bars: p <= this
VERDICT_VERSION = 2

NOISE_RUNS_DEFAULT = 99
NOISE_RUNS_MIN, NOISE_RUNS_MAX = 39, 999  # or 0 (no noise test: the verdict can then never be "holds up")
NOISE_SEED_STRIDE = 100_000  # noise run i uses seed --seed * stride + i


def noise_runs_arg(text: str) -> int:
    """argparse type for --noise-runs: 0, or 39 to 999."""
    try:
        n = int(text)
    except ValueError:
        raise argparse.ArgumentTypeError(f"must be a whole number, got {text!r}")
    if n != 0 and not NOISE_RUNS_MIN <= n <= NOISE_RUNS_MAX:
        raise argparse.ArgumentTypeError(f"must be 0, or {NOISE_RUNS_MIN} to {NOISE_RUNS_MAX}, got {n}")
    return n


def max_as_good_to_pass(n_runs: int) -> int:
    """Largest b (noise runs as good or better) with p = (1 + b) / (1 + N) <= NOISE_ALPHA. -1: no pass possible."""
    return int(Fraction(str(NOISE_ALPHA)) * (n_runs + 1)) - 1


def make_folds(times: list[int], tune_m: int, test_m: int, step_m: int) -> list[dict]:
    first, last = c.month_start_ms(times[0]), c.month_start_ms(times[-1])
    end = c.add_months(last, 1)
    folds, k = [], 0
    while True:
        t0 = c.add_months(first, k * step_m)
        t1 = c.add_months(t0, tune_m)
        t2 = c.add_months(t1, test_m)
        if t2 > end:
            break
        folds.append({"fold": len(folds) + 1,
                      "tuneWindow": {"fromMs": c.date_ms(t0), "toMs": c.date_ms(t1), "from": t0.isoformat(), "to": t1.isoformat()},
                      "testWindow": {"fromMs": c.date_ms(t1), "toMs": c.date_ms(t2), "from": t1.isoformat(), "to": t2.isoformat()}})
        k += 1
    return folds


def _brief(m: dict | None) -> dict | None:
    if m is None:
        return None
    keys = ("trades", "wins", "netProfit", "grossProfit", "grossLoss", "profitFactor", "maxDrawdown", "maxDrawdownPct",
            "avgTrade", "expectancy", "buyHoldReturn", "initialCapital")
    return {k: m.get(k) for k in keys}


def _stitch(parts: list[tuple[list[int], list[float], float]]):
    """Chain each window's equity as growth from its own start, so the curve is one account over time."""
    times, eq, level = [], [], None
    for t, e, cap in parts:
        if not e:
            continue
        if level is None:
            level = cap
        base = level
        for ti, ei in zip(t, e):
            times.append(ti)
            eq.append(round(base * ei / cap, 2))
        level = eq[-1]
    return times, eq


class NoiseRunFailed(SystemExit):
    pass


def run_folds(pool, strategy: Path, bars_path: Path, space: list[dict], dflt: dict, folds: list[dict], args, overrides,
              *, trials_path: Path | None, full: bool, label: str = "") -> list[dict]:
    """Tune, pick and test every fold. The SAME procedure for the real bars and for every noise version:
    same windows, trials, --min-trades, cost overrides and optimizer seeds.

    full=True (the real bars): also runs the defaults and buy-and-hold on each test month, keeps full-resolution
    equity for stitching, writes trials to trials_path and prints progress.
    full=False (a noise run): only what the noise statistic needs; any trial error fails the run.
    """
    results = []
    for f in folds:
        if full:
            print(f"fold {f['fold']}/{len(folds)}: tune {f['tuneWindow']['from']} .. {f['tuneWindow']['to']}  test {f['testWindow']['from']} .. {f['testWindow']['to']}", flush=True)
        recs = run_search(pool, strategy, bars_path, space, args.trials, window={k: f["tuneWindow"][k] for k in ("fromMs", "toMs")},
                          overrides=overrides, min_trades=args.min_trades, seed=args.seed + f["fold"],
                          trials_path=trials_path, extra={"fold": f["fold"]}, progress=False)
        errors = sum(1 for r in recs if r["error"])
        if errors and not full:
            first = next(r["error"] for r in recs if r["error"])
            raise NoiseRunFailed(f"{label}fold {f['fold']}: {errors} trial(s) failed (first: {first}). "
                                 "A noise run can't be skipped (that would bias the test), so the walk-forward stops here.")
        chosen = plateau.pick(recs, space)
        test_w = {k: f["testWindow"][k] for k in ("fromMs", "toMs")}
        row = dict(f, trials=len(recs), errors=errors, feasible=sum(1 for r in recs if r["feasible"]))
        dr = None
        if full:
            dr = run_one(pool, strategy, bars_path, space, dflt, test_w, overrides, wantBuyHold=True, wantFullEquity=True)
            if not dr.get("ok"):
                raise SystemExit(f"fold {f['fold']}: defaults failed on test window: {dr.get('error')}")
            row.update(defaultsTest=_brief(dr["metrics"]), buyHoldTestPct=dr["metrics"]["buyHoldReturn"],
                       _dEq=(dr["metrics"]["timeFull"], dr["metrics"]["equityFull"], dr["metrics"]["initialCapital"]),
                       _bhEq=(dr["metrics"]["timeFull"], dr["metrics"]["buyHoldFull"], dr["metrics"]["initialCapital"]))
        if chosen is None:
            # Sit-out month: no trades, flat equity. It still counts in every total and in the month count.
            row.update(picked=None, tune=None, test=None, satOut=True)
            if full:
                cap = dr["metrics"]["initialCapital"]
                row["_tEq"] = (dr["metrics"]["timeFull"], [cap] * len(dr["metrics"]["timeFull"]), cap)
                print("  no feasible settings in the tune window (too few trades); fold sits out (flat, counted)", flush=True)
        else:
            tr = run_one(pool, strategy, bars_path, space, chosen["inputs"], test_w, overrides, wantFullEquity=full)
            if not tr.get("ok"):
                msg = f"{label}fold {f['fold']}: picked settings failed on test window: {tr.get('error')}"
                raise (SystemExit(msg) if full else NoiseRunFailed(msg))
            tm = tr["metrics"]
            row.update(picked={"trial": chosen["trial"], "inputs": chosen["inputs"], "plateauScore": chosen["plateauScore"],
                               "neighbors": chosen["neighbors"]},
                       tune=_brief(chosen["metrics"]), test=_brief(tm), satOut=False)
            if full:
                row["_tEq"] = (tm["timeFull"], tm["equityFull"], tm["initialCapital"])
                print(f"  picked trial {chosen['trial']} {chosen['inputs']}  tune PF {_fmt(chosen['metrics']['profitFactor'])}"
                      f"  ->  test PF {_fmt(tm['profitFactor'])}, {tm['trades']} trades, net {tm['netProfit']:.2f}", flush=True)
        results.append(row)
    return results


def oos_totals(results: list[dict]) -> dict:
    """Combined out-of-sample totals over all test months. A sit-out month counts as 0."""
    used = [r for r in results if r["test"] is not None]
    gp = sum(r["test"]["grossProfit"] for r in used)
    gl = sum(abs(r["test"]["grossLoss"]) for r in used)
    return {"netProfit": sum(r["test"]["netProfit"] for r in used), "trades": sum(r["test"]["trades"] for r in used),
            "profitFactor": (gp / gl) if gl else None, "grossProfit": gp, "grossLoss": gl, "used": used}


def run(pool, strategy: Path, bars_path: Path, bars: dict, study_dir: Path, args, describe_r: dict, log) -> dict:
    space = sp.build_space(describe_r["inputs"])
    dflt = sp.defaults(space)
    overrides = {"slippage": args.slippage_ticks} if args.slippage_ticks is not None else None
    noise_runs = getattr(args, "noise_runs", NOISE_RUNS_DEFAULT)
    if args.test_months > args.step_months:
        raise SystemExit(f"--test-months ({args.test_months}) can't be larger than --step-months ({args.step_months}): "
                         "test windows would overlap and the same months would be counted twice")
    folds = make_folds(bars["time"], args.tune_months, args.test_months, args.step_months)
    if not folds:
        raise SystemExit(f"not enough data for one fold: need {args.tune_months + args.test_months} months")
    trials_path = study_dir / "wf_trials.jsonl"
    started = c.now_iso()
    strategy_sha = c.sha256(strategy)  # hashed before the run: the holdout gate checks the file wasn't changed since
    t_folds = time.time()
    results = run_folds(pool, strategy, bars_path, space, dflt, folds, args, overrides, trials_path=trials_path, full=True)
    fold_seconds = time.time() - t_folds

    # Finalist: the same picking procedure on the most recent tune-length window (no test month after it).
    last_end = c.add_months(c.month_start_ms(bars["time"][-1]), 1)
    fin_w = {"fromMs": c.date_ms(c.add_months(last_end, -args.tune_months)), "toMs": c.date_ms(last_end)}
    print(f"finalist: tune on the last {args.tune_months} months", flush=True)
    recs = run_search(pool, strategy, bars_path, space, args.trials, window=fin_w, overrides=overrides,
                      min_trades=args.min_trades, seed=args.seed, trials_path=trials_path, extra={"fold": "finalist"}, progress=False)
    finalist = plateau.pick(recs, space)

    # Stitch out-of-sample test months at full resolution (exact drawdown), over ALL folds:
    # a sit-out month is flat for the strategy but still moves the defaults and buy-and-hold.
    st_t, st_eq = _stitch([r["_tEq"] for r in results])
    _, st_d = _stitch([r["_dEq"] for r in results])
    _, st_bh = _stitch([r["_bhEq"] for r in results])
    tot = oos_totals(results)
    used, gp, gl = tot["used"], tot["grossProfit"], tot["grossLoss"]
    d_gp = sum(r["defaultsTest"]["grossProfit"] for r in results)
    d_gl = sum(abs(r["defaultsTest"]["grossLoss"]) for r in results)
    combined = {
        "folds": len(results), "foldsWithPick": len(used), "foldsSatOut": len(results) - len(used),
        "trades": sum(r["test"]["trades"] for r in used), "netProfit": sum(r["test"]["netProfit"] for r in used),
        "profitFactor": (gp / gl) if gl else None, "profitableFolds": sum(1 for r in used if r["test"]["netProfit"] > 0),
        "stitchedReturnPct": (st_eq[-1] / st_eq[0] - 1) * 100 if st_eq else None,
        "defaultsNetProfit": sum(r["defaultsTest"]["netProfit"] for r in results),
        "defaultsProfitFactor": (d_gp / d_gl) if d_gl else None,
        "defaultsStitchedReturnPct": (st_d[-1] / st_d[0] - 1) * 100 if st_d else None,
        "buyHoldStitchedReturnPct": (st_bh[-1] / st_bh[0] - 1) * 100 if st_bh else None,
        "maxDrawdownPct": _maxdd(st_eq),  # full resolution, before downsampling for display
    }
    keep = _down_idx(len(st_t), 600)
    st_t, st_eq, st_d, st_bh = ([x[i] for i in keep] for x in (st_t, st_eq, st_d, st_bh))
    basic, basic_reasons = _basic_checks(combined, len(results))
    if basic == "pass" and noise_runs > 0:
        noise = _noise_test(pool, strategy, bars_path, bars, study_dir, space, dflt, folds, args, overrides,
                            combined["netProfit"], fold_seconds)
    else:
        noise = _noise_block(noise_runs, args.seed, combined["netProfit"])
        noise["notRunReason"] = ("no noise runs asked for (--noise-runs 0)" if basic == "pass"
                                 else "not enough trades" if basic == "not enough trades" else "the basic checks failed")
        print(f"noise test: not run ({noise['notRunReason']})", flush=True)
    wf_num = 1 + _count_walkforwards(study_dir.parent, c.rel(bars_path), exclude=study_dir)
    verdict, reasons = _verdict(combined, basic, basic_reasons, noise, wf_num)
    for r in results:
        for k in ("_tEq", "_dEq", "_bhEq"):
            r.pop(k, None)
    out = {
        "study": study_dir.name, "strategy": c.rel(strategy), "strategySha256": strategy_sha,
        "bars": c.rel(bars_path), "barsSha256": c.sha256(bars_path),
        "range": {"from": c.iso(bars["time"][0]), "to": c.iso(bars["time"][-1])},
        "settings": {"trials": args.trials, "tuneMonths": args.tune_months, "testMonths": args.test_months,
                     "stepMonths": args.step_months, "minTrades": args.min_trades, "seed": args.seed,
                     "slippageTicks": args.slippage_ticks, "costs": _costs(describe_r, overrides),
                     "picker": "plateau: median score of nearest trials in input space, among the first 3 Pareto fronts",
                     "noiseRuns": noise_runs,
                     "thresholds": {"minOosTrades": MIN_OOS_TRADES, "minOosProfitFactor": MIN_OOS_PF,
                                    "minProfitableFoldShare": MIN_PROFITABLE_FOLDS, "noiseAlpha": NOISE_ALPHA}},
        "space": space, "defaults": dflt, "engineCommit": c.engine_commit(),
        "started": started, "ended": c.now_iso(),
        "folds": results, "combined": combined,
        "stitched": {"time": st_t, "equity": st_eq, "defaults": st_d, "buyHold": st_bh},
        "verdict": verdict, "verdictVersion": VERDICT_VERSION, "reasons": reasons,
        "basicChecks": basic, "oldRuleVerdict": _old_rule(basic), "walkforwardNumberOnFile": wf_num,
        "noise": noise,
        "finalist": None if finalist is None else {"inputs": finalist["inputs"], "window": {"from": c.iso(fin_w["fromMs"]), "to": c.iso(fin_w["toMs"] - 1)},
                                                  "tune": _brief(finalist["metrics"]), "plateauScore": finalist["plateauScore"]},
    }
    c.write_json(study_dir / "walkforward.json", out)
    if finalist is not None:
        c.write_json(study_dir / "finalist.json", {"strategy": out["strategy"], "inputs": finalist["inputs"],
                                                   "titles": {str(p["id"]): p["title"] for p in space},
                                                   "fromWalkforward": out["ended"], "verdict": verdict,
                                                   "verdictVersion": VERDICT_VERSION, "strategySha256": out["strategySha256"],
                                                   "study": out["study"]})
    (study_dir / "report.md").write_text(_report(out), encoding="utf-8", newline="\n")
    return out


def _down_idx(n, m):
    if n <= m:
        return list(range(n))
    return [round(k * (n - 1) / (m - 1)) for k in range(m)]


def _costs(describe_r, overrides):
    si = describe_r.get("strategyInfo") or {}
    return {"commissionType": si.get("commission_type"), "commissionValue": si.get("commission_value"),
            "slippageTicks": (overrides or {}).get("slippage", si.get("slippage")),
            "slippageSource": "--slippage-ticks override" if overrides else "strategy's own setting"}


def _maxdd(eq):
    peak, dd = None, 0.0
    for e in eq:
        peak = e if peak is None else max(peak, e)
        if peak > 0:
            dd = max(dd, (peak - e) / peak * 100)
    return dd


def _fmt(pf):
    return "inf (no losses)" if pf is None else f"{pf:.2f}"


def _money(x: float) -> str:
    return f"-${abs(x):,.2f}" if x < 0 else f"${x:,.2f}"


def _basic_checks(cmb, n_folds):
    """The v1 thresholds, unchanged. Returns ("not enough trades" | "pass" | "fail", reasons)."""
    reasons = []
    if cmb["trades"] < MIN_OOS_TRADES:
        reasons.append(f"Only {cmb['trades']} trades across all test months; at least {MIN_OOS_TRADES} are needed to judge.")
        if cmb["foldsWithPick"] < n_folds:
            reasons.append(f"{n_folds - cmb['foldsWithPick']} of {n_folds} tune windows had no settings with enough trades.")
        return "not enough trades", reasons
    pf, prof, used = cmb["profitFactor"], cmb["profitableFolds"], cmb["folds"]  # sit-out months count as not profitable
    ok_pf = pf is None or pf >= MIN_OOS_PF
    ok_net = cmb["netProfit"] > 0
    ok_folds = used > 0 and prof / used >= MIN_PROFITABLE_FOLDS
    reasons.append(f"Out-of-sample profit factor {_fmt(pf)} (needs {MIN_OOS_PF:.2f} or more): {'pass' if ok_pf else 'fail'}.")
    reasons.append(f"Out-of-sample net profit {_money(cmb['netProfit'])} (needs to be above $0): {'pass' if ok_net else 'fail'}.")
    reasons.append(f"{prof} of {used} test months made money (needs at least half): {'pass' if ok_folds else 'fail'}."
                   + (f" {cmb['foldsSatOut']} of them sat out (no settings with enough trades) and count as not profitable." if cmb["foldsSatOut"] else ""))
    return ("pass" if ok_pf and ok_net and ok_folds else "fail"), reasons


def _old_rule(basic: str) -> str:
    """What verdict v1 (thresholds only, no noise test) would have said. Kept for calibration; not the verdict."""
    return {"pass": "holds up", "fail": "doesn't hold up"}.get(basic, basic)


def noise_passed(noise: dict) -> bool:
    return (noise["done"] > 0 and noise["done"] == noise["planned"] and noise["pValue"] is not None
            and noise["pValue"] <= NOISE_ALPHA)


def _verdict(cmb, basic, basic_reasons, noise, k):
    reasons = list(basic_reasons)
    if basic == "not enough trades":
        verdict = "not enough trades"
    elif basic == "fail":
        verdict = "doesn't hold up"
        reasons.append("Noise test: not run, because the basic checks already failed.")
    elif noise["done"] == 0:
        verdict = "needs noise test"
        reasons.append("Noise test: not run (--noise-runs 0). The basic checks passed, but without the noise test "
                       "this can never be called holds up. Run it again with the noise test.")
    else:
        n, b, done = noise["planned"], noise["asGoodOrBetter"], noise["done"]
        need = n - noise["maxAsGoodToPass"]
        real = _money(noise["realNetProfit"])
        if noise["stoppedEarly"]:
            verdict = "doesn't hold up"
            reasons.append(f"Noise test: {b} of the first {done} coin-flip versions did as well or better. "
                           "Luck alone explains this result: fail.")
        else:
            ok = noise_passed(noise)
            verdict = "holds up" if ok else "doesn't hold up"
            reasons.append(f"Noise test: the real result ({real}) beat {n - b} of {n} coin-flip versions of the same bars "
                           f"(needs {need} or more, p = {noise['pValue']:.3f}): {'pass' if ok else 'fail'}.")
    if basic != "not enough trades":
        d_net = cmb["defaultsNetProfit"]
        if d_net > cmb["netProfit"]:
            reasons.append(f"Tuning added nothing here: the default settings did better ({_money(d_net)} vs {_money(cmb['netProfit'])}). "
                           "Prefer the defaults.")
        else:
            reasons.append(f"For comparison, the default settings made {_money(d_net)} in the same test months (tuned did better).")
        if cmb["buyHoldStitchedReturnPct"] is not None and cmb["stitchedReturnPct"] is not None:
            reasons.append(f"Buy-and-hold over the same months: {cmb['buyHoldStitchedReturnPct']:+.2f}% vs strategy {cmb['stitchedReturnPct']:+.2f}%.")
    reasons.append(f"This is walk-forward number {k} on this data file. About 1 in 20 strategies with no edge will still pass.")
    return verdict, reasons


def _count_walkforwards(runs_dir: Path, bars_rel: str, exclude: Path) -> int:
    n = 0
    for f in runs_dir.glob("*/walkforward.json"):
        if f.parent.resolve() == exclude.resolve():
            continue
        try:
            if json.loads(f.read_text(encoding="utf-8")).get("bars") == bars_rel:
                n += 1
        except (OSError, ValueError):
            continue
    return n


def _noise_block(n_runs: int, seed: int, real_net: float) -> dict:
    return {"method": NOISE_METHOD, "alpha": NOISE_ALPHA, "planned": n_runs, "done": 0, "stoppedEarly": False,
            "asGoodOrBetter": 0, "maxAsGoodToPass": max_as_good_to_pass(n_runs) if n_runs else None, "pValue": None,
            "realNetProfit": real_net, "netProfits": [], "seedBase": seed * NOISE_SEED_STRIDE,
            "statistic": "combined out-of-sample net profit over all test months (sit-out month = 0)"}


def _worker_mem(pool) -> dict:
    rs = pool.broadcast({"op": "mem"})
    ok = [r for r in rs if r.get("ok")]
    return {"workers": len(ok), "maxRssMB": max((r["mem"]["rssMB"] for r in ok), default=None),
            "maxHeapUsedMB": max((r["mem"]["heapUsedMB"] for r in ok), default=None),
            "cachedFiles": max((r["cachedFiles"] for r in ok), default=None)}


def _dur(s: float) -> str:
    s = int(round(s))
    return f"{s // 3600} h {s % 3600 // 60} min" if s >= 3600 else f"{s // 60} min {s % 60} s" if s >= 60 else f"{s} s"


def _noise_test(pool, strategy, bars_path, bars, study_dir, space, dflt, folds, args, overrides, real_net, fold_seconds) -> dict:
    n = args.noise_runs
    nb = _noise_block(n, args.seed, real_net)
    bmax = nb["maxAsGoodToPass"]
    print(f"noise test: up to {n} coin-flip versions of the bars, each tuned, picked and tested exactly like the real run. "
          f"One takes about {_dur(fold_seconds)} (like the folds above), so up to about {_dur(fold_seconds * n)} in all. "
          f"It stops early once a pass is impossible (pass: {bmax} or fewer as good or better).", flush=True)
    mem_before = _worker_mem(pool)
    jl = study_dir / "noise.jsonl"
    t_all = time.time()
    with open(jl, "a", encoding="utf-8", newline="\n") as fh:
        for i in range(1, n + 1):
            seed = nb["seedBase"] + i
            tmp = study_dir / f"noise_tmp_{i:03d}.json"
            t0 = time.time()
            try:
                tmp.write_text(json.dumps(make_noise(bars, seed, bars_path), separators=(",", ":")), encoding="utf-8")
                rows = run_folds(pool, strategy, tmp, space, dflt, folds, args, overrides, trials_path=None, full=False,
                                 label=f"noise run {i}: ")
            finally:
                tmp.unlink(missing_ok=True)
                pool.broadcast({"op": "forget", "bars": str(tmp)})
            tot = oos_totals(rows)
            net = tot["netProfit"]
            nb["netProfits"].append(round(net, 2))
            nb["done"] = i
            if net >= real_net:
                nb["asGoodOrBetter"] += 1
            secs = round(time.time() - t0, 2)
            mem = _worker_mem(pool)
            fh.write(json.dumps({"run": i, "seed": seed, "netProfit": round(net, 2), "profitFactor": tot["profitFactor"],
                                 "trades": tot["trades"], "seconds": secs, "workerMaxRssMB": mem["maxRssMB"],
                                 "workerMaxHeapUsedMB": mem["maxHeapUsedMB"], "workerCachedFiles": mem["cachedFiles"]}) + "\n")
            fh.flush()
            print(f"noise run {i}/{n}: net {_money(net)} vs real {_money(real_net)} "
                  f"(as good or better so far: {nb['asGoodOrBetter']})", flush=True)
            if nb["asGoodOrBetter"] > bmax:
                break
    nb["stoppedEarly"] = nb["done"] < n
    nb["pValue"] = None if nb["stoppedEarly"] else (1 + nb["asGoodOrBetter"]) / (1 + n)
    nb["seconds"] = round(time.time() - t_all, 1)
    nb["workerMemory"] = {"before": mem_before, "after": _worker_mem(pool)}
    print(f"noise test: {nb['done']} of {n} runs in {_dur(nb['seconds'])}"
          + (" (stopped early: a pass was no longer possible)" if nb["stoppedEarly"] else f", p = {nb['pValue']:.3f}")
          + f"; worker memory max RSS {mem_before['maxRssMB']} MB before, {nb['workerMemory']['after']['maxRssMB']} MB after", flush=True)
    return nb


def _report(o):
    cmb, s = o["combined"], o["settings"]
    titles = {str(p["id"]): p["title"] for p in o["space"]}
    L = [f"# Walk-forward report: {o['study']}", "",
         f"**Verdict: {o['verdict'].upper()}**", ""]
    L += [f"- {r}" for r in o["reasons"]]
    L += ["", "## What was tested", "",
          f"- Strategy: `{o['strategy']}` (SHA-256 `{o['strategySha256'][:12]}…`)",
          f"- Bars: `{o['bars']}` ({o['range']['from']} to {o['range']['to']}, SHA-256 `{o['barsSha256'][:12]}…`)",
          f"- Each fold: search {s['trials']} trials on {s['tuneMonths']} months, pick from a plateau, then run those settings on the next {s['testMonths']} month(s). Step {s['stepMonths']} month(s).",
          f"- A trial needs at least {s['minTrades']} trades to count.",
          f"- Costs: commission {s['costs']['commissionType']} {s['costs']['commissionValue']}, slippage {s['costs']['slippageTicks']} tick(s) ({s['costs']['slippageSource']}).",
          f"- Engine: PineWASM {o['engineCommit'][:7]}. Holdout not touched.", "",
          "## Out-of-sample, all test months together", "",
          "| | Tuned (picked each fold) | Default settings | Buy and hold |", "|---|---|---|---|",
          f"| Return (stitched) | {_pct(cmb['stitchedReturnPct'])} | {_pct(cmb['defaultsStitchedReturnPct'])} | {_pct(cmb['buyHoldStitchedReturnPct'])} |",
          f"| Net profit | ${cmb['netProfit']:,.2f} | ${cmb['defaultsNetProfit']:,.2f} | |",
          f"| Profit factor | {_fmt(cmb['profitFactor'])} | {_fmt(cmb['defaultsProfitFactor'])} | |",
          f"| Trades | {cmb['trades']} | | |",
          f"| Max drawdown (stitched) | {cmb['maxDrawdownPct']:.2f}% | | |", "",
          "## Per fold", "",
          "| Fold | Tune | Test | Picked settings | Tune PF | Test PF | Test trades | Test net | Defaults test net | Buy & hold test |",
          "|---|---|---|---|---|---|---|---|---|---|"]
    for f in o["folds"]:
        picked = "none (too few trades)" if not f["picked"] else ", ".join(f"{titles[k]}={v}" for k, v in f["picked"]["inputs"].items())
        L.append(f"| {f['fold']} | {f['tuneWindow']['from']} to {f['tuneWindow']['to']} | {f['testWindow']['from']} to {f['testWindow']['to']} | {picked} | "
                 + (f"{_fmt(f['tune']['profitFactor'])} | {_fmt(f['test']['profitFactor'])} | {f['test']['trades']} | ${f['test']['netProfit']:,.2f}" if f["test"] else "– | – | – | –")
                 + f" | ${f['defaultsTest']['netProfit']:,.2f} | {f['buyHoldTestPct']:+.2f}% |")
    L += ["", "## Noise test", ""] + _noise_report(o)
    L += ["", "## Finalist (for the one-time holdout check)", ""]
    if o["finalist"]:
        fz = o["finalist"]
        L.append(f"Same picking procedure on the most recent {s['tuneMonths']} months ({fz['window']['from']} to {fz['window']['to']}):")
        L.append("")
        L += [f"- {titles[k]}: **{v}**" for k, v in fz["inputs"].items()]
        L += ["", "Saved to `finalist.json`. The holdout check only accepts it if the verdict above is **holds up** "
                  "(with the noise test). It can be run once."]
    else:
        L.append("None: no settings had enough trades in the most recent window.")
    L += ["", "_Synthetic or real, these are backtests. Past results don't predict future ones._", ""]
    return "\n".join(L)


def _noise_report(o) -> list[str]:
    nz = o.get("noise") or {}
    L = ["Each noise run keeps every bar's size and place in time but flips its direction with a fair coin "
         f"(method `{nz.get('method')}`), then runs the same tune, pick and test procedure. "
         "If the real result is not better than almost all of them, luck explains it.", ""]
    if not nz.get("done"):
        L.append(f"Not run: {nz.get('notRunReason', 'n/a')}.")
        return L
    nets = sorted(nz["netProfits"])
    L += [f"- Real out-of-sample net profit: {_money(nz['realNetProfit'])}",
          f"- Noise runs: {nz['done']} of {nz['planned']} planned" + (" (stopped early: a pass was no longer possible)" if nz["stoppedEarly"] else ""),
          f"- As good or better than the real result: {nz['asGoodOrBetter']} (a pass allows at most {nz['maxAsGoodToPass']})",
          f"- p-value: {'not computed (stopped early)' if nz['pValue'] is None else f'{nz['pValue']:.3f}'} (pass if {nz['alpha']} or less)",
          f"- Noise net profit: lowest {_money(nets[0])}, median {_money(nets[len(nets) // 2])}, highest {_money(nets[-1])}",
          f"- Seeds: {nz['seedBase'] + 1} to {nz['seedBase'] + nz['done']}. Every run is in `noise.jsonl`."]
    return L


def _pct(x):
    return "–" if x is None else f"{x:+.2f}%"
