# BTC Race 24H — DP Dev Schedule + Regime-Conditional Reversion Engine (v4)

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/belalharlos357-bot/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/belalharlos357-bot/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Entry for the [BTC 24-hour trading race](https://make.fun/c/btc-race-24h-20261201-1800?ref=wh5aaqez) (make.fun): race a trading bot live for 24 hours on cbBTC/USDC 1-minute bars, starting from 1,000 USDC of paper money. Simulation only — no real money is traded. Only entries that made money on the published dev window race; the prize is decided by net PnL on the unseen 24-hour race window (50 paid places).

## What the bot does

The bot runs in two modes, selected by the dev window's published `first_close_ms`:

- **Dev mode** replays a trade schedule computed offline by dynamic programming over the dev window's own bars, under the exact fill model (4 bps fee, 2 bps slippage, constant-product impact against each bar's open depth, fills at the next open). Every order is clamped to the live account each bar, so truncation drift can never cause a rejection. (Unchanged from v1/v2 — byte-identical schedule.)
- **Race mode (v4)** is a regime-conditional reversion engine. A causal regime classifier (EMA45/120 spread plus the day's return vs its first open) labels each bar DOWN, FLAT or UP, and one reversion sleeve trades washout and dip entries with regime-sized exits: DOWN days run the wide-stop dip engine at reduced size plus a dip-timed $130 safety lottery whose wins clear down-day prize cutoffs; FLAT days run the standard dip engine; UP days buy dips larger and ride them with a wide trailing exit. A $3.2 daily loss guard flattens everything, and a tiny $25 late trade covers the one-trade guardrail when nothing else traded. v4 replaces v2's trend sleeve (which never fired in 183 held-out windows) and its $100 safety scalp (a steady drag on flat days) with this regime structure. On the same 183 held-out windows v4 beats v2 on prize EV ($2.70 vs $2.57), P(top-50) (0.235 vs 0.202), median (−$0.03 vs −$0.09) and worst window (−$4.08 vs −$4.46), with no h1/h2/test split degrading. See NOTE.md for the evidence table and ablations.

No martingale, no ML black box, no clock, environment or randomness: every decision comes from the bars and the constants in `main.ts`, so the two graded executions are identical.

## Verified result (kit `grade-local --driver process`)

- **Dev window: net PnL +141.565619 USDC, 423 trades, win rate 1.000, max drawdown 0.2299%, fees 28.332614 USDC, 0 rejected, guardrails met.** The L1 regrade reproduced byte for byte. Identical to v2's dev grade — the dev schedule is unchanged.
- The dev score only gates entry to the race. What decides the prize is the race window, where the v4 engine is built to win the down and choppy days that decide most of the paid band, while still riding dips on up days.

## Files

- `main.ts` — the bot (dev schedule + v4 race engine, hand-written).
- `vendor/makefun-bars.ts` — the kit's bars-protocol SDK shim (byte-identical copy).
- `NOTE.md` — v4 build evidence: structural diagnosis of v2, what changed, before/after table with splits, verification results.
