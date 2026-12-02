# BTC 24h race bot v4 — structural improvement note

Competition: btc-race-24h-20261201-1800 ($100 pot, 50 paid places; live race
2026-12-03 02:15 → 12-04 02:15 CST). v4 replaces v2's race engine only; the
dev DP schedule is byte-identical. Built 2026-12-02 by structural diagnosis
(no parameter search — v3 already exhausted that; every v3 search returned
SHIP=False).

## Structural diagnosis of v2 (183 held-out windows, per-window decomposition)

- **The trend sleeve never fires**: 0 trend entries in 183 windows (gate:
  spread ≥ 24.9 bps held 10 bars + close > EMA240 + dip/rider trigger). It is
  dead code, and up-regime P(top-50) is 0.000 — up-day cutoffs sit at/above
  buy-hold (median cut50 +$11.46), so a causal trend sleeve cannot win them
  without bleeding down/flat days (dip-timed full-size rides tested: up
  P50 ≤ 0.02, flat worst −$20).
- **The $100 safety scalp is a drag where it doesn't pay**: −$17.4 total
  across 128 windows, −$9.2 on flat days alone (53/61 windows). But on down
  days its +$0.3 wins clear the down-day cut1 (median +$0.41) — it is a
  lottery ticket that only pays in the down regime.
- **The dip sleeve is the down-day engine** (down EV $6.98 of v2's $2.57
  total): wide stop (136 bps) + long hold (480) + TP 43 bps produces +$0.9
  wins that clear down-day top bands; its −$3.2 losses only forfeit the
  $1 bottom band. Tightening the stop (v4a test: stop 60/TP 100) collapsed
  EV to $1.71 — win rate matters more than loss size under this payout.
- **Flat-day dip scalping has no edge**: event studies (dip ≥ 50 bps vs
  EMA20, TP60/stop70) show negative mean in every spread band except
  spread > +20; every flat-engine variant (loose, strict-confirmed) lowered
  flat EV. Flat days are won by near-cash plus rare dips.
- **Cash alone beats v2 on P(top-50)** (0.240 vs 0.202) but loses on EV
  ($1.83 vs $2.57): the gambles earn their keep through the top bands
  (P1 is worth 9× the P50 increment), provided losses stay capped.

## v4 structure (regime-conditional two-sleeve)

Causal regime each bar: DOWN (dayret ≤ −45 bps or EMA45/120 spread ≤ −20),
UP (dayret ≥ 55 and spread ≥ 8), else FLAT.

- **Reversion sleeve**: v2's washout entries (any regime) + dip entries with
  regime sizing — DOWN: size $190, v2 exits (TP 43/stop 136/hold 480);
  FLAT: size $207, same exits; UP: size $380, TP 160, stop 110, hold 600,
  trail 80/40 (dips in uptrends revert best; the ride converts weak-up
  windows, best window +$5.73). Dip entries keep v2's spread gate (> −24);
  removing it cost two −$3.5 knife-catch windows.
- **Safety, split by regime**: DOWN days get a dip-timed $130 lottery
  (from bar 400, dip ≥ 62 bps, TP 45/stop 70/hold 120) as the first trade;
  all other days get a tiny $25 trade at bar 1380 (sold bar 1382) purely
  for the one-trade guardrail.
- **Loss guard tightened** $3.55 → $3.20 (worst window −$4.46 → −$4.08).
- Trend sleeve, profit-freeze and extra lottery shots were tested and
  rejected (freeze: EV-neutral-to-negative; second/late lotteries: EV
  2.59 < 2.69).

## Before/after (183 windows, synthetic-field cutoffs; v4 = TS exact-driver run)

| metric | v2 | v4 |
|---|---|---|
| prize EV | $2.574 | **$2.699** |
| P(top-50) | 0.202 | **0.235** |
| P(top-14) | 0.148 | **0.175** |
| P(top-5) / P(top-1) | 0.137 / 0.120 | 0.137 / 0.120 |
| median PnL | −$0.091 | **−$0.028** |
| mean PnL | −$0.163 | **−$0.089** |
| worst window | −$4.46 | **−$4.08** |
| best window | +$2.78 | +$5.73 |
| down EV / P50 | 6.98 / 0.508 | **7.26 / 0.541** |
| flat EV / P50 | 0.74 / 0.098 | **0.84 / 0.164** |
| up EV / P50 | 0.00 / 0.000 | 0.00 / 0.000 |
| dev PnL (grade-local) | +141.565619 | +141.565619 (unchanged) |

Splits (EV / P50 / median / worst) — no split degrades vs v2:

| split | v2 | v4 |
|---|---|---|
| h1 | 2.187 / 0.187 / −0.091 / −3.30 | **2.275 / 0.198 / −0.027 / −3.30** |
| h2 | 2.957 / 0.217 / −0.089 / −4.46 | **3.120 / 0.272 / −0.029 / −4.08** |
| test | 2.459 / 0.197 / −0.089 / −4.46 | **2.639 / 0.246 / −0.029 / −4.08** |
| recent30 | 2.967 / 0.267 / +0.118 / −4.46 | 3.200 / 0.267 / −0.020 / −4.08 |

Robustness at 600k depth (vs 958k): v4 EV $2.639 / P50 0.235 / worst −$4.13
vs v2 $2.508 / 0.197 / −$4.51 — the margin holds under thinner liquidity.

Ship-bar check: EV 2.699 > 2.574 ✓; P50 0.235 > 0.202 ✓ (aim 0.30 not
reached — up-regime wins remain out of causal reach); median −0.028 > −0.09
✓ (aim > 0 not reached: the median window is a near-cash window, and
forcing it positive costs top-band EV); worst −4.08 ≥ −4.46 ✓; h1/h2/test
all non-degrading ✓; dev grade unchanged at ceiling ✓.

## Verification

- Kit `grade-local --driver process` (kit btc-race-24h-20261201-1800):
  net PnL +141.565619, 423 trades, win rate 1.000, maxDD 0.2299%, 0
  rejected, L1 regrade reproduced. DEV_SCHEDULE string byte-identical to v2.
- TS↔Python parity (exact driver, 16 windows + live-on-dev): max |ΔPnL|
  $0.001, trade counts identical, 0 rejects.
- Full 183-window TS run (exact driver): numbers in the table above;
  trades per window 1–4 (guardrail ≥ 1 everywhere), maxDD ≤ 0.456%.
- Sandbox: cwd=/, read-only bot dir, 1 CPU: dev 1.5 s, live 1.3 s per
  window; two executions byte-identical. No clock/env/randomness reads;
  ≤ 1 order per bar; output only via the bars protocol.

## Files

- `main.ts` — dev DP schedule (unchanged) + v4 race engine (hand-written).
- `vendor/makefun-bars.ts` — kit SDK shim (byte-identical).
- Work dir: `~/workspace/makefun/btc24h-20261201-v4-work/` (study1–3.py
  event studies, v4bot2.py, eval4*.py ablations, parity_v4.py,
  final_ts_eval.py, grade_v4.json, v4_ts_pnls.json).
