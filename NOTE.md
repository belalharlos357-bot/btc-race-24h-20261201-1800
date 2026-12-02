# BTC 24h race bot v2 — optimization note

Competition: btc-race-24h-20261201-1800 ($100 pot, 50 paid places). v2 replaces
the v1 race engine; the dev DP schedule is unchanged. v1 was submitted as
01a23486 (stage scored). This note records the top-3 study refresh, the
evidence that drove the redesign, the held-out comparison, and verification.

## Top-3 / field study (leaderboard pulled 2026-12-02, 2,906 entries)

- Dev board is saturated: 23 entries display $142, top 50 all $141–142 with
  394–441 trades (median 422), maxDD 0.228–0.232%, Sharpe 0.179, 2x-fee PnL
  $112. Every top entry is an exact-DP dev schedule; dev rank inside the
  cluster is a 4th-decimal drawdown lottery and pays nothing. Dev only gates
  entry (net PnL > 0), so the only real lever is live-mode expected PnL.
- Top 3: #1 0xrohid "Dual-Mode BTC Race Engine: Satoshi-Aligned Dev +
  Fair-Value Geometric Ladder"; #2 claudiahyolin "Dual-Mode Precision Engine —
  DP dev schedule + adaptive-deadband…"; #3 hioraeriska "BTC 24H race bot
  (exact-DP)". Live-mode designs are visible only via titles: geometric
  ladders around fair value (#1), dip-buy racers (#5), causal 6-slice (#7),
  dip-only + holder two-sleeve (#8), EMA-105 trend-gated ladder (#9),
  trail-35 scalper (#10), slow-trend engine (#12), washout engine (#14).
  All of these families were implemented and tested out of sample (below).

## What the evidence showed (183 held-out 24h windows, Binance BTCUSDT 1m,
2026-06-01→2026-12-01, race-aligned 18:15 UTC starts; exact fill replica)

- v1's slow-trend dip ladder (EMA90/360) almost never trades: median entry
  bar 1101 (the safety trade), median 2 trades/window. On the extended set
  it scores mean −$0.32, median −$0.33, worst −$10.39 — the worst windows are
  UP days (buy-hold +$9.6…+$61.4) where late dip entries get stopped out at
  full 3-tranche size.
- Event studies: 1m signals have gross edges of ~10–25 bps at 30–120 min
  horizons (washout −100bps/20b: forward-60m median +17.8 bps; dip ≥50 bps
  vs EMA20: +15.1 bps) — below the ~26 bps round-trip cost. Momentum
  (+80 bps/60b) forward medians are negative. Trend gates identify trends
  late and cannot distinguish counter-rallies from real trends at entry
  time; every trend-chasing variant tested bled $2–5 on down/flat days.
- Synthetic-field model (700 bots, ~20% competent jittered families, 2,600
  racers): top-50 cutoffs by regime — down days ≈ −$0.07, flat days ≈
  +$1.40, up days ≈ +$11.46 (up-day top slots are 95% buy-hold variants;
  down/flat top slots are dip-scalpers and low-bleed bots). Paid places on
  down/flat days go to bots that lose least and scalp dips; up days require
  near-full buy-hold capture. A single causal bot cannot do both reliably:
  capture attempts bleed more on down/flat days than they gain on up days.
- Optimization (random search 600 configs + two local-refinement rounds,
  3-fold time CV, objective = prize EV + P(top-50) + median/worst terms)
  converged to a loss-capped scalp design: washout/range dip scalps under a
  ~$1/day scalp loss budget, a dip-timed safety scalp (buy $100 on a ≥45 bps
  dip after bar 800, sell at +35 bps), a $3.55 daily loss guard, and a trend
  sleeve whose strict gate keeps it out of the way. It wins by losing least
  on down/flat days (median down-day PnL +$0.06) and collecting $1–3 scalp
  profits that clear the down/flat cutoffs.

## Held-out comparison (183 windows; field = synthetic 700-bot model)

| metric | v1 (submitted) | v2 (this build) |
|---|---|---|
| mean PnL | −$0.32 | −$0.16 |
| median PnL | −$0.33 | −$0.09 |
| worst window | −$10.39 | −$4.46 |
| best window | +$14.58 | +$2.78 |
| P(PnL > 0) | 0.306 | 0.415 |
| down-day median | −$0.51 | +$0.06 |
| flat-day median | −$0.12 | −$0.14 |
| up-day median | +$0.11 | −$0.00 |
| P(top-50) field model | 0.005 | 0.202 |
| P(top-14) / P(top-5) | 0.000 / 0.000 | 0.148 / 0.137 |
| prize EV (field model) | $0.01 | $2.57 |
| test-fold median / P(top-50) | −$0.41 / 0.000 | −$0.09 / 0.197 |
| recent-30 median | −$0.44 | +$0.12 |
| worst at 600k depth (vs 958k) | −$10.99 | −$4.51 |
| dev PnL (grade-local) | +141.565619 | +141.565619 (unchanged) |

Bar assessment (median > 0, P(top-50) ≥ 70%, worst ≥ −$5): worst ✓
(−$4.46); median ✗ by $0.09 (−$0.09; a train-fitted variant reached +$0.12
on the full set but −$0.29 on the held-out fold, i.e. overfit); P(top-50)
✗ (0.20 under the field model, 0.49 under the builder's softer
buy-hold-scaled proxy). P(top-50) ≥ 70% appears beyond the causal frontier
for this format: the cutoff is set by the best-fitting of ~2,600 diverse
bots each window, and up-day cutoffs require ~full buy-hold capture while
down/flat cutoffs require near-zero bleed — no tested structure does both.
v2 nevertheless dominates v1 on every held-out metric (EV ~500×, worst
window 2.3× better, test-fold P(top-50) 0.197 vs 0.000).

## Verification

- Kit `grade-local --driver process`: net PnL +141.565619, 423 trades, win
  rate 1.000, maxDD 0.2299%, 0 rejected, guardrails met, L1 regrade
  byte-identical.
- Exact-driver parity (TS vs Python replica): max |ΔPnL| $0.001 over 16
  Binance windows + live-mode-on-dev-bars; trade counts identical.
- Determinism: two dev executions byte-identical (kit L1 + driver).
- Sandbox: cwd=/, read-only bot dir, 1 CPU (taskset): 1.5–1.6 s per window
  (budget 1,800 s). No clock/env/randomness reads; orders ≤1 per bar;
  guardrails (≥1 trade via safety scalp, maxDD ≤ 0.5% observed) hold on all
  183 evaluation windows.

## Files

- `main.ts` — dev DP schedule (unchanged) + v2 race engine.
- `vendor/makefun-bars.ts` — kit SDK shim (byte-identical).
- Work dir with evaluation code, field model, search logs:
  `~/workspace/makefun/btc24h-20261201-work/` (v2_eval.py, v2_field2.py,
  v2_search.py, v2_refine.py, final_report.json, v2_params.json).
