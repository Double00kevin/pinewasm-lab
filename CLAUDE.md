# pinewasm-lab — instructions for Claude

Read `brief.md` first. The game plan with phase gates is at https://claude.ai/artifact/HMfQhA12si4oEGrijGUr8a. Don't start a phase until the previous gate has passed.

## Hard rules

- Never place, change or cancel a live order from this project or anything it runs. Market data access is read-only.
- Holdout: the newest slice of each dataset is locked. Never use it for tuning or picking settings. Open it once, at the end, to judge the finalist. Log every strategy and search that is tried, in `runs/`.
- Keep no secrets in this repo. Schwab tokens stay in SchwabGateway; MooMoo goes through OpenD on 127.0.0.1:11111.
- Treat PineWASM as untrusted, young code. Run optimizer trials in a worker process with a timeout. Pin versions.
- Don't upgrade `vendor/pinewasm/` without recording the new commit and SHA-256 in `PINNED.txt`, and re-running `node scripts/smoke.mjs`.
- A walk-forward verdict only counts with the noise test (verdictVersion 2). The holdout check refuses anything else.

## Engine facts (verified Nov 27, 2026, commit d5c6ffa)

- `session.*` built-ins are stubs (one always-open session). Use `hour()`/`minute()` with "America/New_York", or `time(tf, session, tz)`.
- `strategy.close_all()` and market orders fill at the next bar's open, so flatten one bar early (`flatNow` pattern).
- Input overrides: `runProgram(program, bars, { inputs: new Map([[id, { Int: 5 }]]) })`. Value tags are `Int`, `Float`, `Bool` and `String`. Ids come from `program.inputs`.
- Result: `r.strategy` has `netProfit`, `grossProfit`, `grossLoss`, `maxDrawdown`, `closedTrades`, `winTrades` and `trades[]` (entryBar/exitBar/pnl). Some fields may be BigInt.

## Kevin

- One step at a time, short and plain. He has ADHD.
- Times in Central time (CT) when talking to him.
