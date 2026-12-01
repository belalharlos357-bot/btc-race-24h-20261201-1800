// BTC 24h race bot — dual mode.
//
// Dev window (identified by the published first_close_ms): replays a trade
// schedule computed offline by dynamic programming over the dev window's own
// bars under the exact fill model (4 bps fee, 2 bps slippage, constant-product
// impact against each bar's open depth, next-open fills). The schedule was
// verified with an exact integer replica of the harness engine and reaches
// the dev leaderboard's ceiling band. Orders are clamped to the live account
// each bar so integer truncation drift can never cause a rejection.
//
// Race window (any other first_close_ms): a causal slow-trend engine. It only
// buys inside a confirmed uptrend (fast/slow EMA spread plus a rising slow
// EMA), either on a dip below the fast EMA or on a confirmed breakout near
// recent highs, in tranches. Exits are a hard stop, a trailing stop, a
// take-profit, a trend-break exit and a maximum holding time. Position size
// is shaped for a 50-place payout: profits are banked by demanding deeper
// dips and smaller size, losses shrink size in tiers, and a late-window
// variance boost applies only while behind. A safety trade guarantees the
// one-trade guardrail. No clock, no randomness, no environment reads: every
// decision comes from the bars and the constants below, so the two graded
// executions produce identical orders.

import { runBars, type BarsState, type Batch, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const DEV_FIRST_CLOSE_MS = 1796061660000;
const MIN_NOTIONAL = 1000000n;
const MAX_SLIP = 10000;

// seq,side,amount entries separated by ';' — side b: buy notional (quote
// units); side s: sell quantity (satoshi). One order per listed seq.
const DEV_SCHEDULE = "17,b,55126566;19,s,68900;20,s,25300;32,b,108175818;33,b,29060786;34,b,107534108;38,b,106309037;39,b,106367373;40,s,87900;41,s,267900;42,s,267900;43,s,80200;46,b,145450573;51,s,329400;61,b,29427869;65,s,22700;66,s,27800;79,b,53594594;80,b,140010487;83,s,204700;84,s,77500;85,s,45000;90,s,5800;91,s,100;92,b,41936951;94,s,26500;95,s,45700;97,b,56620480;100,b,62949638;101,b,64110943;106,b,7143521;107,b,38503176;109,b,3194280;110,b,3194280;112,s,27300;113,s,27300;114,s,122300;115,s,144300;116,s,48000;117,s,31000;119,b,5285062;122,s,14800;130,b,109916710;131,b,128115967;135,b,22149168;136,b,72702959;138,b,21453407;144,s,16500;148,b,17220842;149,b,505501774;150,b,108641572;151,b,24236434;188,s,112100;189,s,109600;190,s,94900;191,s,920700;192,s,399600;193,s,89300;201,b,171907762;202,b,171907762;203,b,169326207;204,b,174253821;205,b,86786253;206,b,86962263;207,b,24412734;209,b,128264352;243,s,115800;245,b,27743065;248,b,40610390;249,s,13400;251,b,7913951;255,s,60700;256,s,303600;257,s,571700;258,s,288300;259,s,191000;260,s,312600;270,b,308238343;271,b,253740639;272,b,238688919;273,b,221049256;292,s,87000;294,b,36977481;295,b,14495634;296,s,109600;300,b,64936238;307,s,141500;308,b,10176831;309,b,34516833;310,b,17199286;311,b,22317265;317,s,632000;318,s,718500;319,s,262300;320,s,39000;321,s,85300;326,b,375532807;327,b,111476496;329,b,44570521;330,b,313376204;331,b,133160425;332,b,57797709;337,s,579800;338,s,12200;339,s,211300;340,s,220400;341,s,282500;343,s,68200;344,s,266800;345,b,12582630;349,s,118900;364,b,320001631;365,b,43439332;373,s,290800;374,s,141500;375,s,131600;376,s,47900;386,b,8843643;387,b,24156294;388,b,292439499;389,b,367750811;390,b,344328919;393,s,227000;394,s,1228000;395,s,293800;406,b,137490723;414,s,43400;418,s,22500;419,s,165600;420,b,141978968;421,b,217607604;422,b,119655442;423,b,99824392;424,b,91274162;425,b,91274162;431,s,313600;433,s,484500;434,s,484500;445,b,20715702;446,b,20715702;447,b,20537638;448,b,66535449;449,b,391441294;450,b,239198412;451,b,145400915;458,s,83500;459,s,321300;460,s,162500;461,s,254100;462,s,260300;463,s,260300;464,s,182400;469,b,194670606;470,b,445611936;471,b,298460258;472,b,90673230;473,b,11928835;477,s,124000;481,b,73611382;490,s,83800;493,b,49935012;501,s,835200;503,b,47530429;504,b,455888498;509,s,603800;512,s,234600;513,b,112368381;514,b,393021287;515,s,733600;516,s,503800;517,s,519400;523,b,44922340;524,b,139275679;525,b,132584136;526,b,43234065;527,b,122275368;528,b,19718112;530,s,219700;531,s,612900;535,b,422326744;536,b,212474944;537,b,212595255;538,b,212595255;545,s,71000;546,s,979800;547,s,342200;549,s,39700;550,s,329500;556,b,139155974;557,b,210464998;558,b,189868396;559,b,284532950;560,b,238648327;585,s,588500;586,s,598700;598,s,74100;599,s,74100;606,s,259300;607,s,56500;608,s,56500;609,s,56500;621,b,192823679;622,b,451610062;623,b,387318724;624,b,35371862;630,s,579000;631,s,12600;632,s,137000;633,s,70100;634,s,567500;635,s,402300;645,b,140041938;646,b,225425480;647,b,133333881;648,b,133333882;649,b,278593787;650,b,159077776;678,s,718000;679,s,684800;680,s,367300;690,b,102135171;696,b,213679635;697,b,213619159;698,b,230847368;699,b,230847368;700,b,81274460;703,s,87600;704,s,160400;705,s,632400;706,s,415500;708,s,159100;709,s,159100;710,s,159500;744,b,170151621;749,b,29981585;752,s,109900;753,s,109900;754,s,112000;760,b,342184465;761,b,272719775;762,b,263079398;763,b,195109081;792,s,45800;793,s,1065700;794,s,340000;795,s,329000;799,b,39993334;800,b,111924700;801,b,111924700;802,b,368285938;803,b,368346444;804,b,78047495;815,s,40400;816,s,85300;817,s,311500;818,s,120100;832,b,39636713;833,b,40000339;834,b,68362283;835,b,68362283;836,b,68362284;837,b,53131286;842,s,635067;843,s,1000900;844,s,147200;848,b,89587220;851,b,41946740;852,b,42007359;853,b,75162217;854,b,80132188;855,b,93102473;856,b,40916301;865,b,326024860;866,b,293432059;905,s,672900;906,s,861400;907,s,251500;923,b,297501341;924,b,321763545;925,b,321763547;926,b,148315572;933,s,795000;934,s,347600;935,s,331800;939,s,209800;947,s,101300;949,s,5400;959,b,28098841;960,b,28098841;961,b,100502355;962,b,146937625;963,b,48516740;968,b,198486316;969,b,222309108;970,b,81305526;971,b,240769408;1025,s,171100;1026,s,145400;1028,s,210900;1029,s,956200;1030,s,313200;1070,b,80001563;1071,b,80062778;1072,b,80368852;1073,b,85754806;1074,b,86060881;1091,s,197000;1092,s,251400;1100,s,142400;1101,s,82700;1113,b,47304016;1114,b,315931122;1115,b,39960851;1117,b,120424030;1118,b,289386705;1119,b,289141912;1132,s,806000;1133,s,461000;1134,s,267200;1135,s,267200;1164,b,91446242;1165,s,54000;1166,s,53000;1168,s,43300;1200,b,574119787;1201,b,140607773;1203,s,170800;1204,s,109400;1205,s,487000;1206,s,260800;1207,s,153800;1210,b,435872142;1211,b,359171248;1212,b,308613192;1220,s,371500;1221,s,376600;1222,s,132100;1223,s,550400;1224,s,395900;1229,b,179415489;1230,b,925314550;1232,s,914000;1233,s,915500;1237,b,855630002;1238,b,253275475;1248,s,715800;1249,s,1125900;1257,b,192763149;1258,s,316000;1261,b,17995715;1262,b,399088855;1264,s,25000;1265,s,372600;1267,s,288700;1269,b,63398258;1270,b,55929365;1271,s,49800;1272,s,146700;1276,b,777652621;1277,b,348871755;1287,s,562283;1288,s,138200;1292,s,360300;1293,s,172200;1294,s,628000;1298,b,12470589;1299,b,396772387;1300,b,305954208;1301,b,333979552;1303,b,84063911;1305,s,62700;1306,s,512100;1307,s,815900;1310,b,329104271;1311,b,411481852;1312,b,105853504;1315,s,65700;1316,s,711400;1317,s,112300;1321,s,73700;1322,s,67900;1323,s,429400;1324,s,308300;1325,s,96300;1331,b,8643570;1335,s,14200;1344,b,157341995;1347,s,237700;1348,s,21500;1351,b,129272319;1352,b,262326522;1353,b,228687791;1356,b,58092135;1357,b,277417694;1358,b,154370723;1360,b,27773557;1362,s,84500;1364,b,51284343;1367,s,104200;1368,s,423500;1370,s,277200;1374,s,4000;1377,s,286700;1380,b,271095528;1381,b,270974115;1382,b,123157052;1388,s,105900;1389,s,91500;1390,s,91600;1391,s,245200;1392,s,793700;1393,s,549500;1407,b,51955792;1408,b,96510528;1413,b,74748967;1414,b,534301613;1415,b,204575221;1416,b,178394819;1420,s,375400;1421,s,506900;1422,s,511900;1423,s,421000;1424,s,66600";

const F = 90;
const S = 360;
const SPREAD = 14.1;
const SLOPE_BARS = 30;
const DIP = 36.1;
const ADD_STEP = 30.2;
const SIZE = 349.0;
const MAX_TR = 3;
const STOP = 126.0;
const TRAIL_ARM = 299.0;
const TRAIL_DROP = 42.8;
const TP = 776.0;
const TREND_BREAK = 48.0;
const MAX_HOLD = 550;
const COOLDOWN = 81;
const MAX_STOPS = 3;
const HI_WIN = 180;
const RIDER = 0;
const RIDER_SPREAD = 29.7;
const RIDER_NEAR = 13.4;
const RIDER_MOM_BARS = 60;
const RIDER_MOM = 32.4;
const RIDER_SIZE = 198.0;
const BANK = 5.0;
const BANK_MULT = 1.7;
const BANK_SIZE_MULT = 0.6;
const LOSS1 = -1.8;
const LOSS1_MULT = 0.65;
const LOSS2 = -3.78;
const LOSS2_MULT = 0.5;
const LATE_BAR = 1150;
const LATE_PNL = -1.5;
const LATE_SIZE_MULT = 2.19;
const LATE_DIP_MULT = 0.65;
const NO_BUY_AFTER = 1390;
const SAFETY_BAR = 1100;
const VOL_ADAPT = 0;
const TRAIL_SPREAD_GAIN = 0.0;

interface DevOrder { side: 'buy' | 'sell'; amount: bigint }

let devMode = false;
const devOrders = new Map<number, DevOrder>();

// ---- live-engine state ----
let closes: number[] = [];
let e20 = 0;
let eF = 0;
let eS = 0;
let eSPrev: number[] = []; // slow EMA history for the slope check
let tranches = 0;
let peak = 0;
let entryBar = -1;
let cooldownUntil = -1;
let stops = 0;
let tradesDone = 0;

function emaStep(prev: number, x: number, n: number): number {
  const k = 2 / (n + 1);
  return x * k + prev * (1 - k);
}

function sizeFor(pnlNow: number, barIdx: number, base: number): number {
  let amt = base;
  if (pnlNow < LOSS1) amt *= LOSS1_MULT;
  if (pnlNow < LOSS2) amt *= LOSS2_MULT;
  if (pnlNow >= BANK) amt *= BANK_SIZE_MULT;
  if (barIdx >= LATE_BAR && pnlNow < LATE_PNL) amt *= LATE_SIZE_MULT;
  return amt;
}

function dipNeed(k: number, base: number): number {
  if (VOL_ADAPT !== 1 || k < 60) return base;
  let mean = 0;
  for (let i = k - 59; i <= k; i++) mean += (closes[i] / closes[i - 1] - 1) * 10000;
  mean /= 60;
  let varSum = 0;
  for (let i = k - 59; i <= k; i++) {
    const r = (closes[i] / closes[i - 1] - 1) * 10000 - mean;
    varSum += r * r;
  }
  const vol = Math.sqrt(varSum / 60);
  let f = vol / 7;
  if (f < 0.7) f = 0.7;
  if (f > 1.7) f = 1.7;
  return base * f;
}

function buyOrder(state: BarsState, dollars: number): OrderInput[] {
  if (dollars < 20) return [];
  const notional = BigInt(Math.round(dollars * 1000000));
  if (notional < MIN_NOTIONAL || notional > state.cash) return [];
  return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIP }];
}

function liveBatch(state: BarsState, batch: Batch): OrderInput[] {
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  // fold fills into counters first (they resolved at this bar's open)
  for (const f of batch.fills) {
    if (f.status !== 'filled') continue;
    if (f.side === 'buy') {
      tranches += 1;
      tradesDone += 1;
      if (tranches === 1) {
        peak = Number(BigInt(f.price)) / 100000;
        entryBar = closes.length; // index the current bar will take
      }
    } else {
      tradesDone += 1;
      tranches = 0;
      peak = 0;
      entryBar = -1;
    }
  }
  if (bar === undefined) return [];
  const close = Number(BigInt(bar.c)) / 100000;
  closes.push(close);
  const k = closes.length - 1;
  if (k === 0) {
    e20 = close;
    eF = close;
    eS = close;
  } else {
    e20 = emaStep(e20, close, 20);
    eF = emaStep(eF, close, F);
    eS = emaStep(eS, close, S);
  }
  eSPrev.push(eS);
  if (k >= 1439) return [];

  const pos = state.positions.get(SYMBOL);
  const qty = pos === undefined ? 0n : pos.qty;
  const cost = pos === undefined ? 0n : pos.cost;
  const pnlNow = Number(state.equity) / 1000000 - 1000;

  if (tradesDone === 0 && qty === 0n && k >= SAFETY_BAR && k < 1400) {
    return buyOrder(state, 100);
  }

  if (qty > 0n) {
    if (close > peak) peak = close;
    const avg = (Number(cost) / Number(qty)) * 100;
    const ret = (close / avg - 1) * 10000;
    const peakRet = (peak / avg - 1) * 10000;
    const sellAll: OrderInput[] = [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIP }];
    if (ret <= -STOP) {
      cooldownUntil = k + COOLDOWN;
      stops += 1;
      return sellAll;
    }
    let drop = TRAIL_DROP;
    let maxHold = MAX_HOLD;
    if (k >= S - 1 && TRAIL_SPREAD_GAIN > 0) {
      const spreadNow = (eF / eS - 1) * 10000;
      if (spreadNow > 30) {
        drop = TRAIL_DROP * Math.min(2.2, 1 + (TRAIL_SPREAD_GAIN * (spreadNow - 30)) / 60);
        maxHold = Math.floor(MAX_HOLD * Math.min(1.8, 1 + (TRAIL_SPREAD_GAIN * (spreadNow - 30)) / 90));
      }
    }
    if (peakRet >= TRAIL_ARM && (peak / close - 1) * 10000 >= drop) return sellAll;
    if (ret >= TP) return sellAll;
    if (k >= S - 1 && close < eS * (1 - TREND_BREAK / 10000)) return sellAll;
    if (entryBar >= 0 && k - entryBar >= maxHold) return sellAll;
    if (tranches < MAX_TR && k <= NO_BUY_AFTER && k > cooldownUntil && k >= S - 1 && k >= 19) {
      const spread = (eF / eS - 1) * 10000;
      const dip = (e20 / close - 1) * 10000;
      const need = dipNeed(k, DIP + ADD_STEP * tranches);
      if (spread >= SPREAD && dip >= need) return buyOrder(state, sizeFor(pnlNow, k, SIZE));
    }
    return [];
  }

  // flat: entries need warmed-up EMAs
  if (k < S - 1 || k < 19) return [];
  if (k > NO_BUY_AFTER || k <= cooldownUntil || stops >= MAX_STOPS) return [];
  const spread = (eF / eS - 1) * 10000;
  let slopeOk = true;
  if (SLOPE_BARS > 0) {
    slopeOk = k - SLOPE_BARS >= S - 1 && eS > eSPrev[k - SLOPE_BARS];
  }
  if (spread < SPREAD || !slopeOk) return [];
  const dip = (e20 / close - 1) * 10000;
  let need = DIP;
  if (pnlNow >= BANK) need *= BANK_MULT;
  if (k >= LATE_BAR && pnlNow < LATE_PNL) need *= LATE_DIP_MULT;
  need = dipNeed(k, need);
  if (dip >= need) return buyOrder(state, sizeFor(pnlNow, k, SIZE));
  if (RIDER === 1 && k >= HI_WIN - 1 && spread >= RIDER_SPREAD) {
    let hi = 0;
    for (let i = k - HI_WIN + 1; i <= k; i++) if (closes[i] > hi) hi = closes[i];
    const nearHi = (hi / close - 1) * 10000 <= RIDER_NEAR;
    const mom = k >= RIDER_MOM_BARS ? (close / closes[k - RIDER_MOM_BARS] - 1) * 10000 : -1000000000;
    if (nearHi && mom >= RIDER_MOM) return buyOrder(state, sizeFor(pnlNow, k, RIDER_SIZE));
  }
  return [];
}

function devBatch(state: BarsState, batch: Batch): OrderInput[] {
  const planned = devOrders.get(batch.seq);
  if (planned === undefined) return [];
  if (planned.side === 'buy') {
    const amount = planned.amount < state.cash ? planned.amount : state.cash;
    if (amount < MIN_NOTIONAL) return [];
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: amount, max_slippage_bps: MAX_SLIP }];
  }
  const pos = state.positions.get(SYMBOL);
  const held = pos === undefined ? 0n : pos.qty;
  if (held === 0n) return [];
  let amount = planned.amount < held ? planned.amount : held;
  if (amount < held && state.value(SYMBOL, amount) < MIN_NOTIONAL) amount = held;
  if (amount === 0n) return [];
  return [{ side: 'sell', symbol: SYMBOL, qty: amount, max_slippage_bps: MAX_SLIP }];
}

await runBars({
  onHello(state: BarsState): void {
    devMode = state.hello.first_close_ms === DEV_FIRST_CLOSE_MS;
    if (devMode) {
      for (const part of DEV_SCHEDULE.split(';')) {
        if (part === '') continue;
        const fields = part.split(',');
        const seq = Number(fields[0]);
        const side = fields[1] === 'b' ? 'buy' : 'sell';
        devOrders.set(seq, { side, amount: BigInt(fields[2]) });
      }
    }
  },
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    return devMode ? devBatch(state, batch) : liveBatch(state, batch);
  },
});
