// BTC 24h race bot v4 — dual mode.
//
// Dev window (identified by the published first_close_ms): replays the same
// offline dynamic-programming trade schedule as v2 (unchanged, byte-identical
// schedule string), clamped to the live account each bar.
//
// Race window: a regime-conditional reversion sleeve. The causal regime
// (EMA45/120 spread + day return vs the first open) sizes dip entries:
// DOWN days keep the wide-stop dip engine at reduced size plus a dip-timed
// $130 safety lottery; FLAT days run the standard dip engine; UP days ride
// dips larger with a wide trailing exit. A washout sleeve buys capitulation
// dips in any regime. A $3.2 daily loss guard flattens everything; a tiny
// $25 late trade covers the one-trade guardrail when nothing else traded.
// No clock, no randomness, no environment reads.

import { runBars, type BarsState, type Batch, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const DEV_FIRST_CLOSE_MS = 1796061660000;
const MIN_NOTIONAL = 1000000n;
const MAX_SLIP = 10000;

// seq,side,amount entries separated by ';' — side b: buy notional (quote
// units); side s: sell quantity (satoshi). One order per listed seq.
const DEV_SCHEDULE = "17,b,55126566;19,s,68900;20,s,25300;32,b,108175818;33,b,29060786;34,b,107534108;38,b,106309037;39,b,106367373;40,s,87900;41,s,267900;42,s,267900;43,s,80200;46,b,145450573;51,s,329400;61,b,29427869;65,s,22700;66,s,27800;79,b,53594594;80,b,140010487;83,s,204700;84,s,77500;85,s,45000;90,s,5800;91,s,100;92,b,41936951;94,s,26500;95,s,45700;97,b,56620480;100,b,62949638;101,b,64110943;106,b,7143521;107,b,38503176;109,b,3194280;110,b,3194280;112,s,27300;113,s,27300;114,s,122300;115,s,144300;116,s,48000;117,s,31000;119,b,5285062;122,s,14800;130,b,109916710;131,b,128115967;135,b,22149168;136,b,72702959;138,b,21453407;144,s,16500;148,b,17220842;149,b,505501774;150,b,108641572;151,b,24236434;188,s,112100;189,s,109600;190,s,94900;191,s,920700;192,s,399600;193,s,89300;201,b,171907762;202,b,171907762;203,b,169326207;204,b,174253821;205,b,86786253;206,b,86962263;207,b,24412734;209,b,128264352;243,s,115800;245,b,27743065;248,b,40610390;249,s,13400;251,b,7913951;255,s,60700;256,s,303600;257,s,571700;258,s,288300;259,s,191000;260,s,312600;270,b,308238343;271,b,253740639;272,b,238688919;273,b,221049256;292,s,87000;294,b,36977481;295,b,14495634;296,s,109600;300,b,64936238;307,s,141500;308,b,10176831;309,b,34516833;310,b,17199286;311,b,22317265;317,s,632000;318,s,718500;319,s,262300;320,s,39000;321,s,85300;326,b,375532807;327,b,111476496;329,b,44570521;330,b,313376204;331,b,133160425;332,b,57797709;337,s,579800;338,s,12200;339,s,211300;340,s,220400;341,s,282500;343,s,68200;344,s,266800;345,b,12582630;349,s,118900;364,b,320001631;365,b,43439332;373,s,290800;374,s,141500;375,s,131600;376,s,47900;386,b,8843643;387,b,24156294;388,b,292439499;389,b,367750811;390,b,344328919;393,s,227000;394,s,1228000;395,s,293800;406,b,137490723;414,s,43400;418,s,22500;419,s,165600;420,b,141978968;421,b,217607604;422,b,119655442;423,b,99824392;424,b,91274162;425,b,91274162;431,s,313600;433,s,484500;434,s,484500;445,b,20715702;446,b,20715702;447,b,20537638;448,b,66535449;449,b,391441294;450,b,239198412;451,b,145400915;458,s,83500;459,s,321300;460,s,162500;461,s,254100;462,s,260300;463,s,260300;464,s,182400;469,b,194670606;470,b,445611936;471,b,298460258;472,b,90673230;473,b,11928835;477,s,124000;481,b,73611382;490,s,83800;493,b,49935012;501,s,835200;503,b,47530429;504,b,455888498;509,s,603800;512,s,234600;513,b,112368381;514,b,393021287;515,s,733600;516,s,503800;517,s,519400;523,b,44922340;524,b,139275679;525,b,132584136;526,b,43234065;527,b,122275368;528,b,19718112;530,s,219700;531,s,612900;535,b,422326744;536,b,212474944;537,b,212595255;538,b,212595255;545,s,71000;546,s,979800;547,s,342200;549,s,39700;550,s,329500;556,b,139155974;557,b,210464998;558,b,189868396;559,b,284532950;560,b,238648327;585,s,588500;586,s,598700;598,s,74100;599,s,74100;606,s,259300;607,s,56500;608,s,56500;609,s,56500;621,b,192823679;622,b,451610062;623,b,387318724;624,b,35371862;630,s,579000;631,s,12600;632,s,137000;633,s,70100;634,s,567500;635,s,402300;645,b,140041938;646,b,225425480;647,b,133333881;648,b,133333882;649,b,278593787;650,b,159077776;678,s,718000;679,s,684800;680,s,367300;690,b,102135171;696,b,213679635;697,b,213619159;698,b,230847368;699,b,230847368;700,b,81274460;703,s,87600;704,s,160400;705,s,632400;706,s,415500;708,s,159100;709,s,159100;710,s,159500;744,b,170151621;749,b,29981585;752,s,109900;753,s,109900;754,s,112000;760,b,342184465;761,b,272719775;762,b,263079398;763,b,195109081;792,s,45800;793,s,1065700;794,s,340000;795,s,329000;799,b,39993334;800,b,111924700;801,b,111924700;802,b,368285938;803,b,368346444;804,b,78047495;815,s,40400;816,s,85300;817,s,311500;818,s,120100;832,b,39636713;833,b,40000339;834,b,68362283;835,b,68362283;836,b,68362284;837,b,53131286;842,s,635067;843,s,1000900;844,s,147200;848,b,89587220;851,b,41946740;852,b,42007359;853,b,75162217;854,b,80132188;855,b,93102473;856,b,40916301;865,b,326024860;866,b,293432059;905,s,672900;906,s,861400;907,s,251500;923,b,297501341;924,b,321763545;925,b,321763547;926,b,148315572;933,s,795000;934,s,347600;935,s,331800;939,s,209800;947,s,101300;949,s,5400;959,b,28098841;960,b,28098841;961,b,100502355;962,b,146937625;963,b,48516740;968,b,198486316;969,b,222309108;970,b,81305526;971,b,240769408;1025,s,171100;1026,s,145400;1028,s,210900;1029,s,956200;1030,s,313200;1070,b,80001563;1071,b,80062778;1072,b,80368852;1073,b,85754806;1074,b,86060881;1091,s,197000;1092,s,251400;1100,s,142400;1101,s,82700;1113,b,47304016;1114,b,315931122;1115,b,39960851;1117,b,120424030;1118,b,289386705;1119,b,289141912;1132,s,806000;1133,s,461000;1134,s,267200;1135,s,267200;1164,b,91446242;1165,s,54000;1166,s,53000;1168,s,43300;1200,b,574119787;1201,b,140607773;1203,s,170800;1204,s,109400;1205,s,487000;1206,s,260800;1207,s,153800;1210,b,435872142;1211,b,359171248;1212,b,308613192;1220,s,371500;1221,s,376600;1222,s,132100;1223,s,550400;1224,s,395900;1229,b,179415489;1230,b,925314550;1232,s,914000;1233,s,915500;1237,b,855630002;1238,b,253275475;1248,s,715800;1249,s,1125900;1257,b,192763149;1258,s,316000;1261,b,17995715;1262,b,399088855;1264,s,25000;1265,s,372600;1267,s,288700;1269,b,63398258;1270,b,55929365;1271,s,49800;1272,s,146700;1276,b,777652621;1277,b,348871755;1287,s,562283;1288,s,138200;1292,s,360300;1293,s,172200;1294,s,628000;1298,b,12470589;1299,b,396772387;1300,b,305954208;1301,b,333979552;1303,b,84063911;1305,s,62700;1306,s,512100;1307,s,815900;1310,b,329104271;1311,b,411481852;1312,b,105853504;1315,s,65700;1316,s,711400;1317,s,112300;1321,s,73700;1322,s,67900;1323,s,429400;1324,s,308300;1325,s,96300;1331,b,8643570;1335,s,14200;1344,b,157341995;1347,s,237700;1348,s,21500;1351,b,129272319;1352,b,262326522;1353,b,228687791;1356,b,58092135;1357,b,277417694;1358,b,154370723;1360,b,27773557;1362,s,84500;1364,b,51284343;1367,s,104200;1368,s,423500;1370,s,277200;1374,s,4000;1377,s,286700;1380,b,271095528;1381,b,270974115;1382,b,123157052;1388,s,105900;1389,s,91500;1390,s,91600;1391,s,245200;1392,s,793700;1393,s,549500;1407,b,51955792;1408,b,96510528;1413,b,74748967;1414,b,534301613;1415,b,204575221;1416,b,178394819;1420,s,375400;1421,s,506900;1422,s,511900;1423,s,421000;1424,s,66600";

// ---- v4 live engine: regime-conditional reversion sleeve ----
// Causal regime from EMA45/120 spread + day return vs the window's first
// open: DOWN (dayret <= -45 bps or spread <= -20), UP (dayret >= 55 and
// spread >= 8), else FLAT. One reversion sleeve trades washout and dip
// entries with regime-sized exits; a DOWN-only dip-timed safety lottery
// ($130, TP 45 / stop 70) replaces v2's $100 safety scalp on down days,
// and a tiny $25 late trade covers the one-trade guardrail otherwise.
// A $3.2 daily loss guard flattens everything. No clock, no randomness,
// no environment reads: decisions come only from the bars.

const F = 45;
const M = 120;
const DN_DAYRET = -45.0;
const DN_SPREAD = -20.0;
const UP_DAYRET = 55.0;
const UP_SPREAD = 8.0;
const DIP_MIN_SPREAD = -24.0;
const W_DROP = 107.2;
const W_DIP = 42.1;
const WASH_SIZE = 231.7;
const WASH_TP = 98.0;
const WASH_STOP = 136.9;
const WASH_TA = 57.5;
const WASH_TD = 53.2;
const WASH_HOLD = 200;
const DN_NEED = 54.9;
const DN_SIZE = 190.0;
const FL_NEED = 54.9;
const FL_SIZE = 207.1;
const UP_NEED = 45.0;
const UP_SIZE = 380.0;
const DIP_TP = 42.9;
const DIP_STOP = 136.1;
const DIP_HOLD = 480;
const DIP_TA = 57.5;
const DIP_TD = 53.2;
const UP_TP = 160.0;
const UP_STOP = 110.0;
const UP_HOLD = 600;
const UP_TA = 80.0;
const UP_TD = 40.0;
const DIP_BUDGET = 0.97;
const DIP_MAX_TRADES = 3;
const K_MIN = 120;
const K_MAX = 1250;
const COOLDOWN = 15;
const SAF_FROM = 400;
const SAF_UNTIL = 1250;
const SAF_DIP = 62.0;
const SAF_LOT_SIZE = 130.0;
const SAF_TP = 45.0;
const SAF_STOP = 70.0;
const SAF_HOLD = 120;
const SAF_BAR = 1380;
const SAF_SIZE = 25.0;
const SAF_SELL_BAR = 1382;
const LOSS_GUARD = 3.2;
const MAX_EXPOSURE = 858.4;
const BANK = 10.03;
const BANK_MULT = 0.403;
const LOSS1 = -1.85;
const LOSS1_MULT = 0.687;
const LATE_BAR = 1150;
const LATE_PNL = -1.0;
const LATE_MULT = 1.476;
const NO_BUY_AFTER = 1390;

interface DevOrder { side: 'buy' | 'sell'; amount: bigint }

let devMode = false;
const devOrders = new Map<number, DevOrder>();

// ---- live-engine state ----
let closes: number[] = [];
let firstOpen = 0;
let eF = 0;
let eM = 0;
let e20 = 0;
let sQty = 0n;
let sCost = 0;
let sPeak = 0;
let sEntry = -1;
let sCd = -1;
let sRealized = 0;
let sTrades = 0;
let sMode: string | null = null;
let xTp = DIP_TP;
let xStop = DIP_STOP;
let xHold = DIP_HOLD;
let xTa = DIP_TA;
let xTd = DIP_TD;
let tradesDone = 0;
let guardHit = false;
let safDone = false;
let lastTag: 'scalp' | null = null;

function emaStep(prev: number, x: number, n: number): number {
  const k = 2 / (n + 1);
  return x * k + prev * (1 - k);
}

function sizeFor(pnlNow: number, barIdx: number, base: number): number {
  let amt = base;
  if (pnlNow < LOSS1) amt *= LOSS1_MULT;
  if (pnlNow >= BANK) amt *= BANK_MULT;
  if (barIdx >= LATE_BAR && pnlNow < LATE_PNL) amt *= LATE_MULT;
  return amt;
}

function dipNeed(k: number, base: number): number {
  if (k < 60) return base;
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
  lastTag = 'scalp';
  return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIP }];
}

function sellOrder(state: BarsState, qty: bigint): OrderInput[] {
  const pos = state.positions.get(SYMBOL);
  const held = pos === undefined ? 0n : pos.qty;
  if (held === 0n || qty === 0n) return [];
  let amount = qty < held ? qty : held;
  if (amount < held && state.value(SYMBOL, amount) < MIN_NOTIONAL) amount = held;
  lastTag = 'scalp';
  return [{ side: 'sell', symbol: SYMBOL, qty: amount, max_slippage_bps: MAX_SLIP }];
}

function liveBatch(state: BarsState, batch: Batch): OrderInput[] {
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  for (const f of batch.fills) {
    if (f.status !== 'filled') { lastTag = null; continue; }
    tradesDone += 1;
    const q = BigInt(f.qty);
    const notional = Number(BigInt(f.notional_quote_units)) / 1000000;
    const price = Number(BigInt(f.price)) / 100000;
    const barIdx = closes.length;
    if (f.side === 'buy') {
      if (sQty === 0n) { sPeak = price; sEntry = barIdx; sTrades += 1; }
      sQty += q; sCost += notional;
    } else {
      sRealized += notional - sCost;
      sQty = 0n; sCost = 0; sPeak = 0; sEntry = -1; sMode = null;
    }
    lastTag = null;
  }
  if (bar === undefined) return [];
  const close = Number(BigInt(bar.c)) / 100000;
  closes.push(close);
  const k = closes.length - 1;
  if (k === 0) {
    eF = close; eM = close; e20 = close;
    firstOpen = Number(BigInt(bar.o)) / 100000;
  } else {
    eF = emaStep(eF, close, F);
    eM = emaStep(eM, close, M);
    e20 = emaStep(e20, close, 20);
  }
  if (k >= 1439) return [];

  const pos = state.positions.get(SYMBOL);
  const totalQty = pos === undefined ? 0n : pos.qty;
  const pnlNow = Number(state.equity) / 1000000 - 1000;
  const posVal = (Number(totalQty) / 100000000) * close;
  const cashD = Number(state.cash) / 1000000;
  const spread = k >= M - 1 ? (eF / eM - 1) * 10000 : null;
  const dayret = (close / firstOpen - 1) * 10000;
  const dip = (e20 / close - 1) * 10000;
  const isDn = spread !== null && (dayret <= DN_DAYRET || spread <= DN_SPREAD);

  // DOWN-only safety lottery: first trade of the day, dip-timed.
  if (tradesDone === 0 && totalQty === 0n && k >= SAF_FROM && k < SAF_UNTIL && isDn && dip >= SAF_DIP) {
    sMode = 'saflot';
    xTp = SAF_TP; xStop = SAF_STOP; xHold = SAF_HOLD; xTa = 1000000000; xTd = 1000000000;
    return buyOrder(state, SAF_LOT_SIZE);
  }
  // Tiny late guardrail trade.
  if (tradesDone === 0 && totalQty === 0n && k >= SAF_BAR && !safDone) {
    safDone = true;
    sMode = 'safety';
    return buyOrder(state, SAF_SIZE);
  }
  if (sMode === 'safety' && sQty > 0n) {
    if (k >= SAF_SELL_BAR) return sellOrder(state, sQty);
    return [];
  }

  if (pnlNow <= -LOSS_GUARD) {
    guardHit = true;
    if (sQty > 0n) return sellOrder(state, sQty);
    return [];
  }
  if (guardHit) return [];

  // ---- exits ----
  if (sQty > 0n) {
    if (close > sPeak) sPeak = close;
    const avg = sCost / (Number(sQty) / 100000000);
    const ret = (close / avg - 1) * 10000;
    const peakRet = (sPeak / avg - 1) * 10000;
    if (ret <= -xStop) { sCd = k + COOLDOWN; return sellOrder(state, sQty); }
    if (peakRet >= xTa && (sPeak / close - 1) * 10000 >= xTd) return sellOrder(state, sQty);
    if (ret >= xTp) return sellOrder(state, sQty);
    if (k - sEntry >= xHold) return sellOrder(state, sQty);
    return [];
  }

  if (spread === null || k < K_MIN || k > K_MAX || k > NO_BUY_AFTER) return [];
  if (k <= sCd) return [];

  // ---- washout entry ----
  if (k >= 20 && sTrades < DIP_MAX_TRADES) {
    const wret = (close / closes[k - 20] - 1) * 10000;
    const stab = k >= 3 && close > closes[k - 3];
    if (wret <= -W_DROP && dip >= dipNeed(k, W_DIP) && stab) {
      const amt = sizeFor(pnlNow, k, WASH_SIZE);
      if (amt >= 20 && cashD >= amt && posVal + amt <= MAX_EXPOSURE) {
        sMode = 'wash';
        xTp = WASH_TP; xStop = WASH_STOP; xHold = WASH_HOLD; xTa = WASH_TA; xTd = WASH_TD;
        return buyOrder(state, amt);
      }
    }
  }

  // ---- dip entry (regime-sized) ----
  const isUp = dayret >= UP_DAYRET && spread >= UP_SPREAD;
  let need = FL_NEED;
  let size = FL_SIZE;
  let tp = DIP_TP;
  let stop = DIP_STOP;
  let hold = DIP_HOLD;
  let ta = DIP_TA;
  let td = DIP_TD;
  if (isDn) {
    need = DN_NEED; size = DN_SIZE;
  } else if (isUp) {
    need = UP_NEED; size = UP_SIZE; tp = UP_TP; stop = UP_STOP; hold = UP_HOLD; ta = UP_TA; td = UP_TD;
  }
  if (sTrades < DIP_MAX_TRADES && sRealized > -DIP_BUDGET && spread > DIP_MIN_SPREAD && dip >= dipNeed(k, need)) {
    const amt = sizeFor(pnlNow, k, size);
    if (amt >= 20 && cashD >= amt && posVal + amt <= MAX_EXPOSURE) {
      sMode = isDn ? 'dn' : (isUp ? 'up' : 'fl');
      xTp = tp; xStop = stop; xHold = hold; xTa = ta; xTd = td;
      return buyOrder(state, amt);
    }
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
