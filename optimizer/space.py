"""Build the search space from a compiled program's input list, and convert values to engine tags."""
from __future__ import annotations

SEARCHABLE = {"Int", "Float", "Bool", "String"}


def _unwrap(tagged):
    if tagged is None:
        return None
    (k, v), = tagged.items()
    return v


def build_space(inputs: list[dict]) -> list[dict]:
    """One entry per searchable input. Skips inputs without constraints (except Bool) and non-scalar kinds."""
    space = []
    for inp in inputs:
        kind, c = inp["kind"], inp.get("constraints") or {}
        base = {"id": inp["id"], "name": f"i{inp['id']}", "kind": kind, "title": inp.get("title") or f"input {inp['id']}",
                "default": _unwrap(inp.get("defval"))}
        if kind not in SEARCHABLE:
            continue
        if kind == "Bool":
            space.append(dict(base, type="choice", choices=[False, True]))
        elif c.get("options"):
            space.append(dict(base, type="choice", choices=[_unwrap(o) for o in c["options"]]))
        elif kind in ("Int", "Float") and c.get("min") and c.get("max"):
            lo, hi = _unwrap(c["min"]), _unwrap(c["max"])
            step = _unwrap(c.get("step")) if c.get("step") else (1 if kind == "Int" else None)
            space.append(dict(base, type="range", lo=lo, hi=hi, step=step))
    return space


def suggest(trial, p: dict):
    if p["type"] == "choice":
        return trial.suggest_categorical(p["name"], p["choices"])
    if p["kind"] == "Int":
        return trial.suggest_int(p["name"], int(p["lo"]), int(p["hi"]), step=int(p["step"] or 1))
    v = trial.suggest_float(p["name"], float(p["lo"]), float(p["hi"]), step=p["step"])
    return round(v, 10)


def tag(kind: str, value):
    if kind == "Int":
        return {"Int": int(value)}
    if kind == "Float":
        return {"Float": float(value)}
    if kind == "Bool":
        return {"Bool": bool(value)}
    return {"String": str(value)}


def engine_inputs(space: list[dict], values: dict) -> dict:
    """{"<id>": value} -> {"<id>": {"Int": value}} for the worker."""
    kinds = {str(p["id"]): p["kind"] for p in space}
    return {k: tag(kinds[k], v) for k, v in values.items()}


def defaults(space: list[dict]) -> dict:
    return {str(p["id"]): p["default"] for p in space}


def in_space(p: dict, v) -> bool:
    if p["type"] == "choice":
        return v in p["choices"]
    if not (p["lo"] <= v <= p["hi"]):
        return False
    if p["step"]:
        k = (v - p["lo"]) / p["step"]
        return abs(k - round(k)) < 1e-9
    return True


def parse_value(p: dict, text: str):
    if p["kind"] == "Bool":
        t = text.strip().lower()
        if t in ("true", "1", "yes", "on"):
            return True
        if t in ("false", "0", "no", "off"):
            return False
        raise ValueError(f"not a true/false value: {text!r}")
    if p["kind"] == "Int":
        return int(text)
    if p["kind"] == "Float":
        return float(text)
    return text
