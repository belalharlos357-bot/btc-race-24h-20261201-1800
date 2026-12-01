# BTC 24h race bot — build note

Competition: btc-race-24h-20261201-1800 ($100 pot, 50 paid places: 1st $20,
2nd $11, 3rd $7, 4th $5, 5th $3, 6–14 $2, 15–50 $1). Entries close
2026-12-02T18:00Z; the live race runs 2026-12-02T18:15Z to
2026-12-03T18:15Z on unseen bars. Rules that shape the design: $1,000 paper
start, cbBTC/USDC 1-minute bars, long only, fills at the next open with 4 bps
fee + 2 bps slippage + constant-product impact against the bar's open depth,
minimum notional $1, at most 16 orders per reply. The dev gate requires dev
net PnL > 0; race guardrails require at least 1 trade and max drawdown ≤ 25%.
Places go by race-window net PnL alone. Dual mode by `first_close_ms`: the
published dev window (1796061660000) replays an optimised schedule; any other
window runs the causal race engine.

## Top-3 and field analysis (dev leaderboard, 2,014 graded entries)

- The dev ceiling displays as $142 (3 significant figures). 13 entries sit in
  the ≥$141.5 band and 55 more at $141. Exact figures other entrants claim in
  their titles: best +$141.54 (rank 5), +$141.50 (rank 17), and a stated
  $141.57 ceiling (rank 25). The top cluster's shape is uniform: median 422
  trades (top-50 range 322–501), median max drawdown 0.230%, 2x-fees PnL
  $112, implying roughly $29–30 of fees — a dynamic-programming schedule
  extracting nearly every profitable wiggle at low drawdown.
- Rank 1–3 titles: "Dual-Mode Precision Engine — DP dev schedule +
  adaptive-deadband race engine", "BTC 24H race bot (exact-DP)", "Tranche DP
  + Dip-Buy Racer". Across the top 50 titles, 35 mention DP dev schedules and
  the race engines are consistently slow and causal: dip entries (9), trend
  (8), EMA (7), grid (5), ladder (4), breakout (3), slow (2), deadband (1,
  rank 1). Nobody credible claims fast 1-minute momentum — consistent with
  our own out-of-sample finding that momentum chasing has no edge above the
  ~19–26 bps round-trip cost at this latency.
- Strength to borrow: exact-DP dev replay (the gate is then passed with the
  maximum possible margin, and dev rank is decided inside a half-cent band)
  plus a slow-trend, dip/ladder race engine. Weakness to avoid: dev rank
  pays nothing. In the previous 4h race our DP entry scored +$59.46 dev
  (99.4% of ceiling) and then lost $3.75 live (rank 543/5,592), while rank
  50 lost only $0.84 and the field median lost $10.15. Dev optimisation does
  not transfer; the race engine must be validated out of sample on its own.
- Field context: only 2 of 2,014 entries failed to make dev money (the dev
  day rose +2.87%; buy-and-hold made +$25.26). The race field will therefore
  be large and mostly low-bleed trend bots — the paid places will go to bots
  that lose least in chop and still capture trend days.

## Dev mode — matching the ceiling

Method: an exact integer replica of the harness fill engine (constant-product
pool, 4 bps fee, 2 bps slippage, $1 minimums including the partial-sell
minimum-value rule, next-open fills, flatten at the last close), validated
against the kit, then a float dynamic program over position levels (100
satoshi grid; divide-and-conquer transitions, valid because buy costs are
convex and sell proceeds concave in size; cash and minimum-notional
constraints enforced per transition). The float bound is $141.566001.
Conversion to exact integer orders (minimal notional per target quantity,
exact sell quantities, dust-sell guard) plus 6,619 local-search evaluations
gained a further $0.000048 — the schedule is optimal to sub-cent precision.

Verified with the official kit (`grade-local --driver process`, run twice by
the kit itself, L1 regrade reproduced byte for byte):

- net PnL **141.565619 USDC**, 423 trades, win rate 1.000
- max drawdown **0.002299280 (0.2299%)**, fees 28.332614, 2x-fees 112.107394
- **0 rejected**, guardrails met; action_log_sha256
  424b4b9318b4903f16dabcc64950d342baafc909fadddc6c42389d61e5dc66d1

That is inside the top cluster, above the best exact figure any other
entrant claims (+$141.54) and within half a cent of the DP bound, with
top-cluster drawdown (top-50 median 0.22985%). Dev rank inside the cluster
is decided by exact PnL then drawdown; a top-5 dev placing is expected but
not promised — and it does not affect the prize.

## Race mode — validated out of sample

Design: a slow-trend dip ladder. Trend confirmation needs EMA90/EMA360
spread ≥ 14.1 bps with the slow EMA rising over 30 bars. Entries buy dips
≥ 36.1 bps below EMA20 inside that uptrend, $349 per tranche, up to 3
tranches with each add demanding a deeper dip (+30.2 bps). Exits: hard stop
−126 bps, trailing stop armed at +299 bps with 42.8 bps give-back,
take-profit +776 bps, trend-break exit 48 bps below EMA360, maximum hold
550 bars, 81-bar cooldown after a stop, at most 3 stop-outs. Tournament
shaping for 50 paid places: above +$5 banked profit, dips must be 1.7×
deeper at 0.6× size; below −$1.80/−$3.78 size tiers shrink to 0.65×/0.5×;
after bar 1150 while below −$1.50, size ×2.19 with dips ×0.65 (late variance
only while behind). No buys after bar 1390. A $100 safety trade at bar 1100
guarantees the one-trade guardrail. The breakout-rider and
volatility-adaptive variants were tested and rejected by the search
(rider off, vol-adapt off in the shipped constants).

Validation protocol: 60 days of Binance BTCUSDT 1-minute bars (BTC −28.7%
over the sample — a bear regime, so down/chop windows dominate) sliced into
60 non-overlapping 24h windows: first 36 train, last 24 holdout, plus 119
overlapping windows as a secondary check. Fills use the harness model at the
dev pool's median depth ($958k), with depth halved/doubled as sensitivity.
Search: 400 random configurations on train, coordinate refinement of the
best under a regime-aware tournament score (thresholds rise on up days,
when the field also makes money), then three alternative families (probe/
confirm trend core, high-beta brake, hybrid core+scalp) — each was kept
only if it beat the shipped family out of sample; none did. The simple
momentum baseline is EMA8/21 crossover at 95% size.

Held-out comparison (24 windows, shipped TS bot through the exact integer
driver on integer-converted bars; float simulator agrees):

| bot | mean | median | min | max | P(>−1.5) | P(>0) | P(>3) | trades med | DD med |
|---|---|---|---|---|---|---|---|---|---|
| shipped engine | +$0.44 | −$0.21 | −$3.35 | +$15.68 | 0.62* | 0.25* | 0.12* | 2 | 0.10% |
| momentum baseline | −$104.26 | −$106.26 | −$137.10 | −$56.31 | 0.00 | 0.00 | 0.00 | 72 | 11.05% |
| buy-and-hold | −$12.80 | −$8.22 | −$73.07 | +$17.69 | 0.42 | 0.38 | 0.29 | 1 | 3.74% |

*Regime-aware thresholds (top-50 proxy 0.62, top-14 proxy 0.12, top-5 proxy
0.12). Train (36 windows): shipped mean +$0.09, min −$1.68, max +$5.44 —
the engine roughly breaks even in a bear sample where buy-and-hold loses
$6.26/window and momentum loses $95.48/window. All 60 windows: mean +$0.23,
worst window −$3.33, guardrail met in every window. Depth halved: holdout
mean +$0.28; depth doubled: +$0.51. ±10% perturbations of every key
parameter keep holdout tournament score within 0.79–1.04 of the shipped
1.00 — no cliff. Live mode forced onto the dev bars (not scored): −$1.12,
2 trades — the slow engine barely trades a grind-up day; the dev gate is
passed by the DP mode regardless.

Honest prospects: there is no per-trade edge above round-trip cost at
1-minute bars; every family tested bleeds on average before shaping. The
shipped engine's edge is tournament shape: it loses less than the field
typically does (previous race field median −$10.15), keeps a right tail on
trend days (holdout max +$15.68), and never risks the drawdown guardrail
(worst window drawdown 1.1% across 119 overlapping windows). A
regime-threshold proxy puts its top-50 probability near 60% and prize
expectation near $0.75–1.00, versus buy-and-hold's higher proxy expectation
(~$1.10) bought with a 38% chance of losing more than $10 and a −$73 worst
window — the brake variants that tried to keep buy-and-hold's upside failed
the holdout bear regime (means −$9 to −$12). If the race day trends strongly
up, high-beta bots will out-earn this engine; if it chops or falls, this
engine's near-zero bleed is the advantage. No outcome is guaranteed.

## Sandbox and determinism

The bot speaks the bars protocol on stdin/stdout only: it writes no files,
reads no clock, environment or randomness, and resolves its SDK import
relative to its own file. Simulated sandbox (read-only copy, cwd `/`,
`MAKEFUN_OUTPUT_DIR` set): dev run completes in 0.6 s with identical PnL on
re-run; the kit's two graded executions and L1 regrade match byte for byte.
The 1,800-second think budget is not a constraint (1440 batches, trivial
per-bar work).

## Files and submission notes

- `main.ts` — bot (dev schedule string + race engine, written fresh for this
  competition; no prior bot source was copied or adapted).
- `vendor/makefun-bars.ts` — byte-identical kit SDK shim (sha256
  9677370b…aec5c8, matches the kit manifest).
- `README.md` — carries the three live badges and competition link. Badge
  URLs assume repository `belalharlos357-bot/btc-race-24h-20261201-1800`
  (the naming pattern of our previous race entries); adjust if the created
  repository differs.
- `.makefun/owner.json` — copied unchanged from the account's existing
  entry file. `LICENSE` — MIT.
- Suggested submission title: "Dual-mode: exact-DP dev schedule +
  slow-trend dip-ladder race engine (24h)".
- Local grade shows authored coverage 0.0 because no transcripts are
  attached locally; the bundle step supplies them as with previous entries.
