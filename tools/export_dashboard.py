"""Turn walk-forward results into the three data files the results dashboard reads.
Usage: python tools/export_dashboard.py <out_dir> <runs/<study>/walkforward.json> [...]"""
import json, sys, datetime as dt, pathlib
NAMES = {"strategies/orb.pine": "ORB", "strategies/ema_atr.pine": "EMA/ATR", "strategies/vwap_pullback.pine": "VWAP pullback"}
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
code = pathlib.Path(__file__).read_text(encoding="utf-8")
summary, folds, equity = [], [], []
for f in sys.argv[2:]:
    d = json.load(open(f, encoding="utf-8")); name = NAMES.get(d["strategy"], d["strategy"]); c = d["combined"]
    titles = {str(s["id"]): s["title"] for s in d["space"]}
    summary.append(dict(strategy=name, study=d["study"], verdict=d["verdict"], tunedPF=round(c["profitFactor"], 3),
        tunedNet=round(c["netProfit"], 2), tunedReturnPct=round(c["stitchedReturnPct"], 2), tunedTrades=c["trades"],
        defaultsPF=round(c["defaultsProfitFactor"], 3), defaultsNet=round(c["defaultsNetProfit"], 2),
        defaultsReturnPct=round(c["defaultsStitchedReturnPct"], 2), buyHoldReturnPct=round(c["buyHoldStitchedReturnPct"], 2),
        profitableFolds=c["profitableFolds"], folds=c["folds"], minTrades=d["settings"]["minTrades"],
        trialsPerFold=d["settings"]["trials"], dataFrom=d["range"]["from"], dataTo=d["range"]["to"]))
    for fo in d["folds"]:
        p = fo.get("picked") or {}; t = fo.get("test") or {}; tu = fo.get("tune") or {}
        folds.append(dict(strategy=name, fold=fo["fold"], tuneFrom=fo["tuneWindow"]["from"], tuneTo=fo["tuneWindow"]["to"],
            testFrom=fo["testWindow"]["from"], testTo=fo["testWindow"]["to"],
            tunePF=round(min(tu.get("profitFactor") or 0, 99), 2), testPF=round(t.get("profitFactor") or 0, 2),
            testTrades=t.get("trades", 0), testNet=round(t.get("netProfit") or 0, 2),
            defaultsTestNet=round((fo.get("defaultsTest") or {}).get("netProfit") or 0, 2),
            buyHoldTestPct=round(fo.get("buyHoldTestPct") or 0, 2),
            picked="; ".join(f"{titles.get(k, k)}={v}" for k, v in (p.get("inputs") or {}).items())))
    s = d["stitched"]; base = 25000.0
    for i, ms in enumerate(s["time"]):
        equity.append(dict(strategy=name, date=dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
            tunedPct=round((s["equity"][i] / base - 1) * 100, 3), defaultsPct=round((s["defaults"][i] / base - 1) * 100, 3),
            buyHoldPct=round((s["buyHold"][i] / base - 1) * 100, 3)))
srcs = ", ".join(sys.argv[2:])
meta = lambda extra: [{"label": "export_dashboard.py", "value": code, "type": "code", "lang": "python"},
                      {"label": "Input", "value": srcs}, {"label": "Note", "value": extra}]
for name, rows, note in (("summary", summary, "One row per strategy: out-of-sample results of the walk-forward, all test months together."),
                         ("folds", folds, "One row per walk-forward fold: settings picked on the 4-month tune window, then run blind on the next month."),
                         ("equity", equity, "Out-of-sample equity stitched across test months, as % change from $25,000.")):
    (out / f"{name}.json").write_text(json.dumps({"rows": rows, "meta": meta(note)}), encoding="utf-8", newline="\n")
    print(name, len(rows))
