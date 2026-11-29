"""The one-time holdout check: one fixed settings set, on the holdout file, once. No search."""
from __future__ import annotations

import json
from pathlib import Path

from . import common as c
from . import space as sp
from .search import run_one


def parse_settings(space: list[dict], sets: list[str], set_from: str | None) -> dict:
    by_id = {str(p["id"]): p for p in space}
    by_title = {p["title"].lower(): p for p in space}
    values = sp.defaults(space)
    given = set()
    if set_from:
        data = json.loads(Path(set_from).read_text(encoding="utf-8"))
        for k, v in (data.get("inputs") or data).items():
            if str(k) not in by_id:
                raise SystemExit(f"--set-from: unknown input id {k}")
            values[str(k)] = v
            given.add(str(k))
    for s in sets:
        if "=" not in s:
            raise SystemExit(f"--set needs id=value or title=value, got {s!r}")
        k, v = s.split("=", 1)
        p = by_id.get(k.strip()) or by_title.get(k.strip().lower())
        if not p:
            raise SystemExit(f"--set: unknown input {k!r}. Inputs: " + ", ".join(f"{p['id']}={p['title']}" for p in space))
        values[str(p["id"])] = sp.parse_value(p, v)
        given.add(str(p["id"]))
    if not given:
        raise SystemExit("--final needs the settings to judge: --set id=value (repeat) or --set-from runs/<study>/finalist.json")
    for p in space:
        if not sp.in_space(p, values[str(p["id"])]):
            print(f"warning: {p['title']}={values[str(p['id'])]} is outside the searched range", flush=True)
    return values


def run(pool, strategy: Path, bars_path: Path, bars: dict, study_dir: Path, runs_dir: Path, args, describe_r: dict) -> dict:
    if not c.is_holdout(bars_path, bars):
        raise SystemExit("REFUSED: --final only runs on the holdout file (name or meta.split must say 'holdout').")
    final_path = study_dir / "final.json"
    if final_path.exists():
        raise SystemExit(f"REFUSED: {c.rel(final_path)} already exists. The holdout check runs once per study.")
    ledger = runs_dir / "holdout_ledger.jsonl"
    key = {"barsSha256": c.sha256(bars_path), "strategySha256": c.sha256(strategy)}
    if ledger.exists():
        for line in ledger.read_text(encoding="utf-8").splitlines():
            e = json.loads(line) if line.strip() else {}
            if e.get("barsSha256") == key["barsSha256"] and e.get("strategySha256") == key["strategySha256"]:
                raise SystemExit(f"REFUSED: this holdout file was already used for this strategy (study '{e.get('study')}', {e.get('date')}). "
                                 "A second look would make it tuning data.")
    space = sp.build_space(describe_r["inputs"])
    values = parse_settings(space, args.set or [], args.set_from)
    overrides = {"slippage": args.slippage_ticks} if args.slippage_ticks is not None else None
    r = run_one(pool, strategy, bars_path, space, values, None, overrides, wantTrades=True, wantBuyHold=True)
    if not r.get("ok"):
        raise SystemExit(f"holdout run failed: {r.get('error')}")
    m = r["metrics"]
    titles = {str(p["id"]): p["title"] for p in space}
    out = {"study": study_dir.name, "strategy": c.rel(strategy), "strategySha256": c.sha256(strategy),
           "bars": c.rel(bars_path), "barsSha256": c.sha256(bars_path),
           "range": {"from": c.iso(bars["time"][0]), "to": c.iso(bars["time"][-1])},
           "inputs": values, "titles": titles, "slippageTicks": args.slippage_ticks, "engineCommit": c.engine_commit(),
           "ran": c.now_iso(), "metrics": m}
    c.write_json(final_path, out)
    with open(ledger, "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(dict(key, study=study_dir.name, bars=out["bars"], strategy=out["strategy"], date=c.today())) + "\n")
    pf = "inf" if m["profitFactor"] is None else f"{m['profitFactor']:.2f}"
    settings = ", ".join(f"{titles[k]}={v}" for k, v in values.items())
    c.append_run_log(runs_dir, f"- **{c.today()}:** FINAL holdout check, study `{study_dir.name}`, `{out['strategy']}` on `{out['bars']}` "
                               f"({out['range']['from']} → {out['range']['to']}). Settings: {settings}. Result: {m['trades']} trades, "
                               f"PF {pf}, net ${m['netProfit']:,.2f}, max DD {m['maxDrawdownPct']:.2f}%, buy-and-hold {m['buyHoldReturn']:+.2f}%. "
                               f"Holdout now used.")
    return out
