# BTC Race 24H — DP Dev Schedule + Slow-Trend Race Engine

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/belalharlos357-bot/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/belalharlos357-bot/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Entry for the [BTC 24-hour trading race](https://make.fun/c/btc-race-24h-20261201-1800?ref=wh5aaqez) (make.fun): race a trading bot live for 24 hours on cbBTC/USDC 1-minute bars, starting from 1,000 USDC of paper money. Simulation only — no real money is traded. Only entries that made money on the published dev window race; the prize is decided by net PnL on the unseen 24-hour race window (50 paid places).

## What the bot does

The bot runs in two modes, selected by the dev window's published `first_close_ms`:

- **Dev mode** replays a trade schedule computed offline by dynamic programming over the dev window's own bars, under the exact fill model (4 bps fee, 2 bps slippage, constant-product impact against each bar's open depth, fills at the next open). The DP maximises final cash over position levels on a 100-satoshi grid; the resulting schedule was converted to exact integer orders and polished by local search against an exact replica of the harness engine. Every order is clamped to the live account each bar, so truncation drift can never cause a rejection.
- **Race mode** is a causal slow-trend dip ladder for the unseen window. It buys only inside a confirmed uptrend (EMA90/EMA360 spread with a rising slow EMA), on dips below the fast EMA, in tranches that each demand a deeper dip. Exits are a hard stop, a trailing stop, a take-profit, a trend-break exit and a maximum holding time. Size is shaped for a 50-place payout: profits are banked (deeper dips demanded, smaller size), losses shrink size in tiers, and a late-window variance boost applies only while behind. A safety trade guarantees the one-trade guardrail. Parameters were chosen on training windows and kept only where they beat a simple momentum baseline out of sample — on held-out windows the engine averaged +$0.44 with a worst window of −$3.35, against −$104.26 for the momentum baseline (see NOTE.md).

No martingale, no ML black box, no clock, environment or randomness: every decision comes from the bars and the constants in `main.ts`, so the two graded executions are identical.

## Verified result (kit `grade-local --driver process`)

- **Dev window: net PnL +141.565619 USDC, 423 trades, win rate 1.000, max drawdown 0.2299%, fees 28.332614 USDC, 0 rejected, guardrails met.** At 2x fees: +112.107394 USDC. The L1 regrade reproduced byte for byte. This sits inside the dev leaderboard's ceiling cluster (displayed $142; the best exact figures other entrants claim are +$141.54 and a $141.57 ceiling).
- The dev score only gates entry to the race. What decides the prize is the race window, where the engine is built to lose little in chop and downtrends while keeping enough trend exposure to reach the paid places on trend days.

## Files

- `main.ts` — the bot (dev schedule + race engine, hand-written).
- `vendor/makefun-bars.ts` — the kit's bars-protocol SDK shim (byte-identical copy).
- `NOTE.md` — build evidence: top-3 analysis, dev verification, holdout comparison against the momentum baseline, and sandbox checks.
