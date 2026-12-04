"""A pool of long-lived Node workers (optimizer/worker.mjs), each with a per-trial timeout.

A worker that hangs past the timeout is killed and replaced, and that trial is reported as an error.
"""
from __future__ import annotations

import itertools
import json
import os
import queue
import shutil
import subprocess
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKER = ROOT / "optimizer" / "worker.mjs"
SHUTTING_DOWN = threading.Event()  # set on Stop/SIGTERM: a worker that dies then is not restarted


def default_pool_size() -> int:
    return max(1, (os.cpu_count() or 2) - 1)


class Worker:
    def __init__(self, node: str):
        self.node = node
        self._start()

    def _start(self):
        self.proc = subprocess.Popen(
            [self.node, str(WORKER)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=None,
            text=True, encoding="utf-8", bufsize=1, cwd=str(ROOT),
        )
        self.lines: queue.Queue = queue.Queue()
        threading.Thread(target=self._read, args=(self.proc, self.lines), daemon=True).start()

    @staticmethod
    def _read(proc, q):
        for line in proc.stdout:
            q.put(line)
        q.put(None)  # EOF: the process exited

    def kill(self):
        try:
            self.proc.kill()
            self.proc.wait(timeout=5)
        except Exception:
            pass

    def restart(self):
        self.kill()
        if not SHUTTING_DOWN.is_set():
            self._start()

    def request(self, req: dict, timeout: float) -> dict:
        if SHUTTING_DOWN.is_set():
            return {"id": req.get("id"), "ok": False, "error": "shutting down"}
        try:
            self.proc.stdin.write(json.dumps(req) + "\n")
            self.proc.stdin.flush()
        except (BrokenPipeError, OSError) as e:
            self.restart()
            return {"id": req.get("id"), "ok": False, "error": f"worker pipe broken ({e}); worker restarted"}
        while True:
            try:
                line = self.lines.get(timeout=timeout)
            except queue.Empty:
                self.restart()
                return {"id": req.get("id"), "ok": False, "error": f"timeout after {timeout:g} s; worker killed and restarted"}
            if line is None:
                self.restart()
                return {"id": req.get("id"), "ok": False, "error": "worker exited; restarted"}
            try:
                out = json.loads(line)
            except json.JSONDecodeError:
                continue  # stray non-protocol output; keep waiting
            if out.get("id") == req.get("id"):
                return out


class Pool:
    def __init__(self, size: int | None = None, timeout: float = 30.0):
        node = shutil.which("node")
        if not node:
            raise SystemExit("node not found on PATH (Node.js 22.18+ is required)")
        self.size = size or default_pool_size()
        self.timeout = timeout
        self._ids = itertools.count(1)
        self._idle: queue.Queue = queue.Queue()
        self.workers = [Worker(node) for _ in range(self.size)]
        for w in self.workers:
            self._idle.put(w)

    def run(self, req: dict, timeout: float | None = None) -> dict:
        req = dict(req, id=next(self._ids))
        w = self._idle.get()
        try:
            return w.request(req, timeout or self.timeout)
        finally:
            self._idle.put(w)

    def broadcast(self, req: dict, timeout: float | None = None) -> list[dict]:
        """Send one request to every worker (e.g. "forget" a bar file). Waits until each worker is idle."""
        taken = [self._idle.get() for _ in range(self.size)]
        try:
            return [w.request(dict(req, id=next(self._ids)), timeout or self.timeout) for w in taken]
        finally:
            for w in taken:
                self._idle.put(w)

    def close(self):
        for w in self.workers:
            try:
                w.proc.stdin.close()
            except Exception:
                pass
            w.kill()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
