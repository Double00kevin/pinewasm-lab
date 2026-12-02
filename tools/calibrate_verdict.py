"""Calibrate the walk-forward verdict with synthetic data whose answer is known.

Controls (each dataset is a fresh synthetic dev file, 5-min regular hours):
  A  pure random walk                          no edge: "holds up" should be rare (about 1 in 20 at most)
  B  --volcluster (persistent daily volatility) no edge
  D  --drift (constant upward drift)            no timing edge
  C  --trend 0.0004 (planted intraday momentum) real edge: "holds up" should be common

Every dataset gets one real walk-forward (the normal CLI, with the noise test). From it, two verdicts are recorded:
the old rule (v1 thresholds only) and v2 (thresholds plus the noise test).

PASS needs both bars:
  no-edge bar: v2 "holds up" across A + B + D together <= k, the smallest k with P(Binomial(n, 0.05) > k) < 0.02
  edge bar:    v2 "holds up" on at least 75% of the C datasets

Usage (cloud size):
  uv run python tools/calibrate_verdict.py --datasets 10 --trials 60 --noise-runs 39
Works in a temp folder by default; writes nothing to runs/ or data/. Exit code 1 on FAIL.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from optimizer.walkforward import NOISE_ALPHA, noise_runs_arg  # noqa: E402

CONTROLS = {  # name -> (description, make_synthetic flags, has an edge)
    "A": ("pure random walk", [], False),
    "B": ("random walk, volatility clusters", ["--volcluster"], False),
    "D": ("random walk, constant drift", ["--drift", "0.0000127"], False),
    "C": ("planted edge, --trend 0.0004", ["--trend", "0.0004"], True),
}
NO_EDGE_TAIL = 0.02  # P(Binomial(n, alpha) > k) must be below this
EDGE_SHARE = 0.75


def binom_k(n: int, p: float, tail: float) -> int:
    """Smallest k with P(Binomial(n, p) > k) < tail."""
    cdf = 0.0
    for k in range(n + 1):
        cdf += math.comb(n, k) * p ** k * (1 - p) ** (n - k)
        if 1 - cdf < tail:
            return k
    return n


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--datasets", type=int, default=10, help="datasets per no-edge control (C uses max(4, N // 5))")
    ap.add_argument("--months", type=int, default=12)
    ap.add_argument("--trials", type=int, default=60, help="trials per fold")
    ap.add_argument("--noise-runs", type=noise_runs_arg, default=39)
    ap.add_argument("--min-trades", type=int, default=30, help="as the app's default (30)")
    ap.add_argument("--strategy", type=Path, default=ROOT / "strategies" / "orb.pine")
    ap.add_argument("--seed", type=int, default=1, help="base seed for the datasets and the optimizer")
    ap.add_argument("--workers", type=int, default=None)
    ap.add_argument("--controls", default="A,B,D,C", help="subset to run, e.g. A,C (the PASS line needs all four)")
    ap.add_argument("--out", type=Path, default=None, help="work folder (default: a temp folder, deleted afterwards)")
    a = ap.parse_args()
    if a.datasets < 1:
        raise SystemExit("--datasets must be at least 1")
    controls = [x.strip().upper() for x in a.controls.split(",") if x.strip()]
    if any(x not in CONTROLS for x in controls):
        raise SystemExit(f"--controls: pick from {', '.join(CONTROLS)}")

    tmp = None
    if a.out is None:
        tmp = tempfile.TemporaryDirectory(prefix="calibrate_verdict_")
        out = Path(tmp.name)
    else:
        out = a.out.resolve()
        for locked in (ROOT / "runs", ROOT / "data"):
            if out == locked.resolve() or locked.resolve() in out.parents:
                raise SystemExit(f"REFUSED: --out must not be inside {locked.relative_to(ROOT)}/ (calibration writes nothing there)")
        out.mkdir(parents=True, exist_ok=True)
    data_dir, runs_dir, logs = out / "bars", out / "runs", out / "logs"
    for d in (data_dir, runs_dir, logs):
        d.mkdir(parents=True, exist_ok=True)
    results_path = out / "results.jsonl"
    strategy = a.strategy.resolve()

    plan = [(ctl, j) for ctl in controls for j in range(1, (max(4, a.datasets // 5) if ctl == "C" else a.datasets) + 1)]
    print(f"calibration: {len(plan)} walk-forwards ({', '.join(f'{c} x {sum(1 for x, _ in plan if x == c)}' for c in controls)}), "
          f"{a.trials} trials per fold, noise test up to {a.noise_runs} runs, strategy {strategy.name}, work folder {out}", flush=True)
    rows = []
    t_all = time.time()
    for n, (ctl, j) in enumerate(plan, 1):
        desc, flags, _ = CONTROLS[ctl]
        data_seed = a.seed * 10_000 + "ABDC".index(ctl) * 1_000 + j
        bars = data_dir / f"cal_{ctl}{j:02d}_dev.json"
        subprocess.run([sys.executable, str(ROOT / "tools" / "make_synthetic.py"), str(bars), "--months", str(a.months),
                        "--seed", str(data_seed), *flags], check=True, capture_output=True, text=True)
        study = f"cal_{ctl.lower()}{j:02d}"
        cmd = [sys.executable, "-m", "optimizer", "walkforward", "--strategy", str(strategy), "--bars", str(bars),
               "--study", study, "--trials", str(a.trials), "--min-trades", str(a.min_trades),
               "--noise-runs", str(a.noise_runs), "--seed", str(a.seed), "--runs-dir", str(runs_dir)]
        if a.workers:
            cmd += ["--workers", str(a.workers)]
        t0 = time.time()
        p = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                           env=dict(os.environ, PYTHONUNBUFFERED="1", PYTHONUTF8="1"))
        (logs / f"{study}.log").write_text(p.stdout + p.stderr, encoding="utf-8")
        if p.returncode != 0:
            print(f"walk-forward {study} failed (exit {p.returncode}); see {logs / (study + '.log')}\n{(p.stdout + p.stderr)[-2000:]}")
            return 2
        wf = json.loads((runs_dir / study / "walkforward.json").read_text(encoding="utf-8"))
        nz = wf["noise"]
        row = {"control": ctl, "dataset": j, "dataSeed": data_seed, "study": study, "oldRule": wf["oldRuleVerdict"],
               "v2": wf["verdict"], "basicChecks": wf["basicChecks"], "oosNetProfit": round(wf["combined"]["netProfit"], 2),
               "oosTrades": wf["combined"]["trades"], "noiseDone": nz["done"], "noisePlanned": nz["planned"],
               "stoppedEarly": nz["stoppedEarly"], "asGoodOrBetter": nz["asGoodOrBetter"], "pValue": nz["pValue"],
               "seconds": round(time.time() - t0, 1)}
        rows.append(row)
        with open(results_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(row) + "\n")
        noise_txt = (f"noise {nz['done']}/{nz['planned']}, {nz['asGoodOrBetter']} as good"
                     + (" (stopped early)" if nz["stoppedEarly"] else f", p={nz['pValue']:.3f}" if nz["pValue"] is not None else "")
                     if nz["done"] else "noise not run")
        print(f"[{n}/{len(plan)}] {ctl}{j:02d} seed {data_seed}: old rule '{row['oldRule']}', v2 '{row['v2']}' "
              f"(OOS net ${row['oosNetProfit']:,.0f}, {row['oosTrades']} trades; {noise_txt}) {row['seconds']:.0f} s", flush=True)

    print(f"\nall done in {(time.time() - t_all) / 60:.1f} min. Results: {results_path if tmp is None else '(temp folder, removed)'}\n")
    print(f"{'Control':<44} {'Datasets':>8} {'Old rule holds up':>18} {'v2 holds up':>12}")
    for ctl in controls:
        rs = [r for r in rows if r["control"] == ctl]
        print(f"{ctl + ' ' + CONTROLS[ctl][0]:<44} {len(rs):>8} {sum(r['oldRule'] == 'holds up' for r in rs):>18} "
              f"{sum(r['v2'] == 'holds up' for r in rs):>12}")
    early = [r for r in rows if r["basicChecks"] == "pass" and r["stoppedEarly"]]
    if early:
        print("\nearly stops (basic checks passed, noise test failed, done < planned): "
              + ", ".join(f"{r['control']}{r['dataset']:02d} (seed {r['dataSeed']}, {r['noiseDone']}/{r['noisePlanned']})" for r in early))

    if set(controls) != set(CONTROLS):
        print("\nPARTIAL: not every control was run, so there is no PASS/FAIL line.")
        return 0
    no_edge = [r for r in rows if not CONTROLS[r["control"]][2]]
    edge = [r for r in rows if CONTROLS[r["control"]][2]]
    k = binom_k(len(no_edge), NOISE_ALPHA, NO_EDGE_TAIL)
    ne_hold = sum(r["v2"] == "holds up" for r in no_edge)
    e_hold = sum(r["v2"] == "holds up" for r in edge)
    e_need = math.ceil(EDGE_SHARE * len(edge))
    ok_ne, ok_e = ne_hold <= k, e_hold >= e_need
    print(f"\nno-edge bar: v2 'holds up' on A + B + D = {ne_hold} of {len(no_edge)}; allowed at most k = {k} "
          f"(smallest k with P(Binomial({len(no_edge)}, {NOISE_ALPHA}) > k) < {NO_EDGE_TAIL}): {'pass' if ok_ne else 'FAIL'}")
    print(f"edge bar:    v2 'holds up' on C = {e_hold} of {len(edge)}; needs at least {e_need} ({EDGE_SHARE:.0%}): {'pass' if ok_e else 'FAIL'}")
    print("CALIBRATION PASS" if ok_ne and ok_e else "CALIBRATION FAIL")
    if tmp:
        tmp.cleanup()
    return 0 if ok_ne and ok_e else 1


if __name__ == "__main__":
    raise SystemExit(main())
