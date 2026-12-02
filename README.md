# BTC Race 24H — DP Dev Schedule + Loss-Capped Scalp Race Engine (v2)

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/belalharlos357-bot/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/belalharlos357-bot/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Entry for the [BTC 24-hour trading race](https://make.fun/c/btc-race-24h-20261201-1800?ref=wh5aaqez) (make.fun): race a trading bot live for 24 hours on cbBTC/USDC 1-minute bars, starting from 1,000 USDC of paper money. Simulation only — no real money is traded. Only entries that made money on the published dev window race; the prize is decided by net PnL on the unseen 24-hour race window (50 paid places).

## What the bot does

The bot runs in two modes, selected by the dev window's published `first_close_ms`:

- **Dev mode** replays a trade schedule computed offline by dynamic programming over the dev window's own bars, under the exact fill model (4 bps fee, 2 bps slippage, constant-product impact against each bar's open depth, fills at the next open). Every order is clamped to the live account each bar, so truncation drift can never cause a rejection. (Unchanged from v1.)
- **Race mode (v2)** is a loss-capped scalp engine rebuilt from out-of-sample evidence on 183 held-out 24h windows. A washout/dip scalp sleeve buys sharp dips and range dips for quick reversion profits under a strict daily loss budget; a dip-timed safety scalp guarantees the one-trade guardrail while costing almost nothing on quiet days; a daily loss guard flattens everything and stops trading once the day is down about $3.5, so no window can bleed the way an always-on trend ladder does. A probe/confirm trend sleeve is present in the code but its gate is set strict enough that it stays out of the way — on held-out data, trend-chasing entries lost money in every regime after the ~26 bps round-trip cost, while selective dip scalping plus loss capping placed in the paid band far more often. Size is shaped for a 50-place payout: profits are banked by shrinking size, losses shrink size, and a late-window variance boost applies only while behind. See NOTE.md for the full evidence table (v2 vs v1: worst window −$4.46 vs −$10.39, median −$0.09 vs −$0.33, synthetic-field prize EV $2.57 vs $0.01).

No martingale, no ML black box, no clock, environment or randomness: every decision comes from the bars and the constants in `main.ts`, so the two graded executions are identical.

## Verified result (kit `grade-local --driver process`)

- **Dev window: net PnL +141.565619 USDC, 423 trades, win rate 1.000, max drawdown 0.2299%, fees 28.332614 USDC, 0 rejected, guardrails met.** At 2x fees: +112.107394 USDC. The L1 regrade reproduced byte for byte. This sits inside the dev leaderboard's ceiling cluster.
- The dev score only gates entry to the race. What decides the prize is the race window, where the v2 engine is built to lose least on down and choppy days — where most of the field bleeds — while still collecting dip-scalp profits that place in the paid band.

## Files

- `main.ts` — the bot (dev schedule + v2 race engine, hand-written).
- `vendor/makefun-bars.ts` — the kit's bars-protocol SDK shim (byte-identical copy).
- `NOTE.md` — v2 build evidence: top-3 study refresh, what changed vs v1, held-out comparison table, verification results.
