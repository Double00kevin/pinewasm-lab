"""Download continuous front-month futures bars from moomoo OpenD (read-only) into the engine's bar format.

Run with the moomoo venv interpreter (it has moomoo-api and pandas):
  <moomoo venv>\\Scripts\\python.exe tools/fetch_moomoo_futures.py --code US.NQmain --ktype 1m --start 2024-12-01 --end 2026-11-27 --out data/NQ_1m.json

Read-only: opens a quote context only. Never opens a trade context, never unlocks trading.
OpenD must be running and logged in on 127.0.0.1:11111.

Bars are written as {open, high, low, close, volume, time, meta}; time = bar START in UTC ms.
moomoo's time_key marks the bar END in US Eastern time; --check reports what the first bars look like
so that convention can be confirmed before a full pull.
"""
import argparse, json, sys, time, datetime as dt
from zoneinfo import ZoneInfo

from moomoo import OpenQuoteContext, KLType, AuType, RET_OK  # noqa: E402

ET = ZoneInfo("America/New_York")
KT = {"1m": (KLType.K_1M, 1), "5m": (KLType.K_5M, 5)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--code", required=True)
    ap.add_argument("--ktype", default="1m", choices=KT)
    ap.add_argument("--start", required=True)
    ap.add_argument("--end", required=True)
    ap.add_argument("--out")
    ap.add_argument("--check", action="store_true", help="fetch one page and print timestamp convention, write nothing")
    ap.add_argument("--pause", type=float, default=0.7, help="seconds between page requests")
    a = ap.parse_args()
    kt, mins = KT[a.ktype]

    ctx = OpenQuoteContext(host="127.0.0.1", port=11111)
    try:
        ret, q = ctx.get_history_kl_quota(get_detail=False)
        print("history quota (used, remaining):", q if ret == RET_OK else f"error {q}", flush=True)

        rows, key, pages = [], None, 0
        while True:
            ret, data, key = ctx.request_history_kline(a.code, start=a.start, end=a.end, ktype=kt,
                                                       autype=AuType.NONE, max_count=1000, page_req_key=key)
            if ret != RET_OK:
                sys.exit(f"request_history_kline failed: {data}")
            pages += 1
            rows.extend(data[["time_key", "open", "high", "low", "close", "volume"]].itertuples(index=False, name=None))
            if a.check:
                for r in rows[:3]:
                    print("first bars (time_key as given):", r)
                print("name/code:", a.code, "pages:", pages, "rows:", len(rows))
                return
            if pages % 25 == 0:
                print(f"  {pages} pages, {len(rows)} bars, last {rows[-1][0]}", flush=True)
            if key is None:
                break
            time.sleep(a.pause)
    finally:
        ctx.close()

    bars = {}
    for tk, o, h, l, c, v in rows:
        end = dt.datetime.strptime(tk, "%Y-%m-%d %H:%M:%S").replace(tzinfo=ET)
        start_ms = int(end.timestamp() * 1000) - mins * 60_000
        bars[start_ms] = (float(o), float(h), float(l), float(c), float(v))
    ts = sorted(bars)
    out = {
        "open": [bars[t][0] for t in ts], "high": [bars[t][1] for t in ts], "low": [bars[t][2] for t in ts],
        "close": [bars[t][3] for t in ts], "volume": [bars[t][4] for t in ts], "time": ts,
        "meta": {"symbol": a.code, "source": "moomoo OpenD request_history_kline, autype NONE (unadjusted continuous front month)",
                 "timeframe": str(mins), "time_basis": "bar start, UTC ms (time_key is bar end, US/Eastern)",
                 "range": [a.start, a.end], "pulled": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "pages": pages},
    }
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(out, f)
    print(f"wrote {a.out}: {len(ts)} bars, {pages} pages, "
          f"{dt.datetime.fromtimestamp(ts[0]/1000, ET):%Y-%m-%d %H:%M} -> {dt.datetime.fromtimestamp(ts[-1]/1000, ET):%Y-%m-%d %H:%M} ET")


if __name__ == "__main__":
    main()
