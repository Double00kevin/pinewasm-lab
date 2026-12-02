"""Shared helpers: file hashes, the holdout guard, the run log, and time windows."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
from pathlib import Path

from .pool import ROOT

UTC = dt.timezone.utc


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def engine_commit() -> str:
    try:
        first = (ROOT / "vendor" / "pinewasm" / "PINNED.txt").read_text(encoding="utf-8").split()
        return first[first.index("commit") + 1]
    except Exception:
        return "unknown"


def load_bars(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def is_holdout(path: Path, bars: dict) -> bool:
    meta = bars.get("meta") or {}
    return "holdout" in path.name.lower() or str(meta.get("split", "")).lower() == "holdout"


class HoldoutRefused(SystemExit):
    pass


def guard_holdout(path: Path, bars: dict, final: bool):
    if is_holdout(path, bars) and not final:
        raise HoldoutRefused(
            f"REFUSED: {path.name} is the locked holdout set (name or meta.split says 'holdout').\n"
            "The holdout is never used for searching or tuning. Use the dev file instead.\n"
            "To judge the finalist of a walk-forward that holds up on it, once: search --final --set-from ... (see README)."
        )


def iso(ms: int | None) -> str | None:
    if ms is None:
        return None
    return dt.datetime.fromtimestamp(ms / 1000, UTC).strftime("%Y-%m-%d")


def now_iso() -> str:
    return dt.datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def month_start_ms(ms: int) -> dt.date:
    d = dt.datetime.fromtimestamp(ms / 1000, UTC).date()
    return d.replace(day=1)


def add_months(d: dt.date, n: int) -> dt.date:
    y, m = divmod(d.month - 1 + n, 12)
    return dt.date(d.year + y, m + 1, 1)


def date_ms(d: dt.date) -> int:
    # Regular-hours US bars never cross UTC midnight, so UTC month edges equal New York month edges.
    return int(dt.datetime(d.year, d.month, d.day, tzinfo=UTC).timestamp() * 1000)


def rel(path: Path) -> str:
    try:
        return path.resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def append_run_log(runs_dir: Path, line: str):
    """Add one line to the Log section of <runs-dir>/README.md (the record that keeps the holdout honest)."""
    readme = runs_dir / "README.md"
    runs_dir.mkdir(parents=True, exist_ok=True)
    if not readme.exists():
        readme.write_text("# Run log\n\n## Log\n\n", encoding="utf-8", newline="\n")
    text = readme.read_text(encoding="utf-8")
    if not text.endswith("\n"):
        text += "\n"
    readme.write_text(text + line.rstrip("\n") + "\n", encoding="utf-8", newline="\n")


def today() -> str:
    return dt.date.today().isoformat()


def write_json(path: Path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2), encoding="utf-8", newline="\n")
    tmp.replace(path)
