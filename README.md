# pinewasm-lab

Local Pine Script v6 backtesting and settings optimization, using PineWASM, the open-source Pine-to-WebAssembly engine.

## Requirements

- Node.js 22.18 or newer (Windows PC has 22.23.2)
- Python 3.13 via `uv`, for the optimizer (Phase 4; not set up yet)

## Layout

| Path | What |
| --- | --- |
| `vendor/pinewasm/` | Prebuilt PineWASM package, pinned; see `PINNED.txt` for the commit and SHA-256 |
| `strategies/` | Starter Pine v6 strategies: `orb.pine`, `vwap_pullback.pine`, `ema_atr.pine` |
| `scripts/smoke.mjs` | Compiles every strategy, runs it, and runs a small ORB sweep |
| `data/` | Bar files (git-ignored, except the synthetic test file) |

## Run the smoke test

```powershell
cd C:\Users\doubl\Projects\pinewasm-lab
node scripts\smoke.mjs
```

It should end with `SMOKE PASS`. `data/synthetic_5m.json` is made-up random data, so its profit numbers mean nothing. It only proves the pipeline works.

## Bar file format

JSON with equal-length arrays: `open`, `high`, `low`, `close`, `volume`, and `time` (bar open, UTC milliseconds).

## Engine limits to remember

- `session.*` built-ins are not modeled. Write session logic with `hour(time, "America/New_York")` / `minute()` or `time(tf, "0930-1600", tz)`.
- Flatten orders fill at the next bar's open, so send them one bar early. The starter strategies already do this with `flatNow`.
- `request.security`, `strategy.exit` and some others are partly supported. Check `docs/pine-v6-coverage.md` in the PineWASM repo before porting a script.

## Updating PineWASM

The package is built from source in a Linux workspace (`cargo xtask wasm`) and copied here. Record the new commit and hashes in `vendor/pinewasm/PINNED.txt`.
