"""Walk-forward: tune on N months, test on the next month, step forward, then stitch the test months together."""
from __future__ import annotations

import time
from pathlib import Path

from . import common as c
from . import plateau
from . import space as sp
from .search import pf_value, run_one, run_search

# Verdict thresholds (plain, fixed in advance so the verdict can't be tuned after the fact).
MIN_OOS_TRADES = 30       # fewer out-of-sample trades than this: "not enough trades"
MIN_OOS_PF = 1.10         # combined out-of-sample profit factor must reach this
MIN_PROFITABLE_FOLDS = 0.5  # at least half the test months must make money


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


def run(pool, strategy: Path, bars_path: Path, bars: dict, study_dir: Path, args, describe_r: dict, log) -> dict:
    space = sp.build_space(describe_r["inputs"])
    dflt = sp.defaults(space)
    overrides = {"slippage": args.slippage_ticks} if args.slippage_ticks is not None else None
    if args.test_months > args.step_months:
        raise SystemExit(f"--test-months ({args.test_months}) can't be larger than --step-months ({args.step_months}): "
                         "test windows would overlap and the same months would be counted twice")
    folds = make_folds(bars["time"], args.tune_months, args.test_months, args.step_months)
    if not folds:
        raise SystemExit(f"not enough data for one fold: need {args.tune_months + args.test_months} months")
    trials_path = study_dir / "wf_trials.jsonl"
    started = c.now_iso()
    results = []
    for f in folds:
        print(f"fold {f['fold']}/{len(folds)}: tune {f['tuneWindow']['from']} .. {f['tuneWindow']['to']}  test {f['testWindow']['from']} .. {f['testWindow']['to']}", flush=True)
        recs = run_search(pool, strategy, bars_path, space, args.trials, window={k: f["tuneWindow"][k] for k in ("fromMs", "toMs")},
                          overrides=overrides, min_trades=args.min_trades, seed=args.seed + f["fold"],
                          trials_path=trials_path, extra={"fold": f["fold"]}, progress=False)
        errors = sum(1 for r in recs if r["error"])
        chosen = plateau.pick(recs, space)
        test_w = {k: f["testWindow"][k] for k in ("fromMs", "toMs")}
        dr = run_one(pool, strategy, bars_path, space, dflt, test_w, overrides, wantBuyHold=True, wantFullEquity=True)
        if not dr.get("ok"):
            raise SystemExit(f"fold {f['fold']}: defaults failed on test window: {dr.get('error')}")
        row = dict(f, trials=len(recs), errors=errors, feasible=sum(1 for r in recs if r["feasible"]),
                   defaultsTest=_brief(dr["metrics"]), buyHoldTestPct=dr["metrics"]["buyHoldReturn"],
                   _dEq=(dr["metrics"]["timeFull"], dr["metrics"]["equityFull"], dr["metrics"]["initialCapital"]),
                   _bhEq=(dr["metrics"]["timeFull"], dr["metrics"]["buyHoldFull"], dr["metrics"]["initialCapital"]))
        if chosen is None:
            # Sit-out month: no trades, flat equity. It still counts in every total and in the month count.
            cap = dr["metrics"]["initialCapital"]
            row.update(picked=None, tune=None, test=None, satOut=True,
                       _tEq=(dr["metrics"]["timeFull"], [cap] * len(dr["metrics"]["timeFull"]), cap))
            print("  no feasible settings in the tune window (too few trades); fold sits out (flat, counted)", flush=True)
        else:
            tr = run_one(pool, strategy, bars_path, space, chosen["inputs"], test_w, overrides, wantFullEquity=True)
            if not tr.get("ok"):
                raise SystemExit(f"fold {f['fold']}: picked settings failed on test window: {tr.get('error')}")
            tm = tr["metrics"]
            row.update(picked={"trial": chosen["trial"], "inputs": chosen["inputs"], "plateauScore": chosen["plateauScore"],
                               "neighbors": chosen["neighbors"]},
                       tune=_brief(chosen["metrics"]), test=_brief(tm),
                       satOut=False, _tEq=(tm["timeFull"], tm["equityFull"], tm["initialCapital"]))
            print(f"  picked trial {chosen['trial']} {chosen['inputs']}  tune PF {_fmt(chosen['metrics']['profitFactor'])}"
                  f"  ->  test PF {_fmt(tm['profitFactor'])}, {tm['trades']} trades, net {tm['netProfit']:.2f}", flush=True)
        results.append(row)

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
    used = [r for r in results if r["test"] is not None]
    gp = sum(r["test"]["grossProfit"] for r in used)
    gl = sum(abs(r["test"]["grossLoss"]) for r in used)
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
    verdict, reasons = _verdict(combined, len(results))
    for r in results:
        for k in ("_tEq", "_dEq", "_bhEq"):
            r.pop(k, None)
    out = {
        "study": study_dir.name, "strategy": c.rel(strategy), "strategySha256": c.sha256(strategy),
        "bars": c.rel(bars_path), "barsSha256": c.sha256(bars_path),
        "range": {"from": c.iso(bars["time"][0]), "to": c.iso(bars["time"][-1])},
        "settings": {"trials": args.trials, "tuneMonths": args.tune_months, "testMonths": args.test_months,
                     "stepMonths": args.step_months, "minTrades": args.min_trades, "seed": args.seed,
                     "slippageTicks": args.slippage_ticks, "costs": _costs(describe_r, overrides),
                     "picker": "plateau: median score of nearest trials in input space, among the first 3 Pareto fronts",
                     "thresholds": {"minOosTrades": MIN_OOS_TRADES, "minOosProfitFactor": MIN_OOS_PF,
                                    "minProfitableFoldShare": MIN_PROFITABLE_FOLDS}},
        "space": space, "defaults": dflt, "engineCommit": c.engine_commit(),
        "started": started, "ended": c.now_iso(),
        "folds": results, "combined": combined,
        "stitched": {"time": st_t, "equity": st_eq, "defaults": st_d, "buyHold": st_bh},
        "verdict": verdict, "reasons": reasons,
        "finalist": None if finalist is None else {"inputs": finalist["inputs"], "window": {"from": c.iso(fin_w["fromMs"]), "to": c.iso(fin_w["toMs"] - 1)},
                                                  "tune": _brief(finalist["metrics"]), "plateauScore": finalist["plateauScore"]},
    }
    c.write_json(study_dir / "walkforward.json", out)
    if finalist is not None:
        c.write_json(study_dir / "finalist.json", {"strategy": out["strategy"], "inputs": finalist["inputs"],
                                                   "titles": {str(p["id"]): p["title"] for p in space},
                                                   "fromWalkforward": out["ended"], "verdict": verdict})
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


def _verdict(cmb, n_folds):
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
    reasons.append(f"Out-of-sample net profit ${cmb['netProfit']:,.2f} (needs to be above $0): {'pass' if ok_net else 'fail'}.")
    reasons.append(f"{prof} of {used} test months made money (needs at least half): {'pass' if ok_folds else 'fail'}."
                   + (f" {cmb['foldsSatOut']} of them sat out (no settings with enough trades) and count as not profitable." if cmb["foldsSatOut"] else ""))
    d_net = cmb["defaultsNetProfit"]
    reasons.append(f"For comparison, the default settings made ${d_net:,.2f} in the same test months"
                   f" ({'tuned did better' if cmb['netProfit'] > d_net else 'tuning did not beat the defaults'}).")
    if cmb["buyHoldStitchedReturnPct"] is not None and cmb["stitchedReturnPct"] is not None:
        reasons.append(f"Buy-and-hold over the same months: {cmb['buyHoldStitchedReturnPct']:+.2f}% vs strategy {cmb['stitchedReturnPct']:+.2f}%.")
    return ("holds up" if ok_pf and ok_net and ok_folds else "doesn't hold up"), reasons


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
    L += ["", "## Finalist (for the one-time holdout check)", ""]
    if o["finalist"]:
        fz = o["finalist"]
        L.append(f"Same picking procedure on the most recent {s['tuneMonths']} months ({fz['window']['from']} to {fz['window']['to']}):")
        L.append("")
        L += [f"- {titles[k]}: **{v}**" for k, v in fz["inputs"].items()]
        L += ["", f"Saved to `finalist.json`. Only run the holdout check if the verdict above is **holds up**. It can be run once."]
    else:
        L.append("None: no settings had enough trades in the most recent window.")
    L += ["", "_Synthetic or real, these are backtests. Past results don't predict future ones._", ""]
    return "\n".join(L)


def _pct(x):
    return "–" if x is None else f"{x:+.2f}%"
