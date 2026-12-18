/* Majiang - punteggio del Mahjong cinese ufficiale (MCR, 国标麻将).
 *
 * Questo file e' una RISCRITTURA IN JAVASCRIPT della logica di calcolo dei fan di "mahjong-algorithm"
 * (fan_calculator.cpp / fan_calculator.h / tile.h / standard_tiles.h) di Jeff Wang, licenza MIT:
 * https://github.com/summerinsects/ChineseOfficialMahjongHelper/tree/master/Classes/mahjong-algorithm
 * La struttura dell'algoritmo (ordine dei passi, esclusioni, "conto una volta sola", gestione di kong e attese,
 * forme speciali) segue quel sorgente; le scomposizioni della mano usano il motore comune (MJ.mano.scomponi),
 * e gli interruttori delle divergenze D1-D15 (ricerca/mcr.md 6.6) permettono di scegliere tra le regole di
 * W06+errata e il comportamento del calcolatore.
 *
 * Copyright (c) 2016-2023 Jeff Wang <summer_insects@163.com>
 *
 * MIT License
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * ---------------------------------------------------------------------------------------------------------
 * USO
 *   var r = MJ.punti.mcr.calcola({
 *     nascoste: '123m456p77z 5m',      // mano nascosta CON la tessera vincente (14-3k tessere), stringa o Int8Array(34)
 *     combinazioni: [...],            // combinazioni fuori mano nel formato del motore (MJ.mano.parse)
 *     tessera: '5m',                  // tessera vincente (stringa o indice)
 *     modo: 'tsumo' | 'ron',
 *     ventoPosto: 1, ventoPrevalente: 0,   // 0 Est, 1 Sud, 2 Ovest, 3 Nord
 *     fiori: 0,                       // numero di fiori (o array di fiori)
 *     ultimaTessera: false,           // tsumo: pescata l'ultima tessera del muro (anche rimpiazzo); ron: ultimo scarto
 *     rimpiazzoKong: false,           // tsumo: la tessera e' il rimpiazzo di un kong
 *     rubaKong: false,                // ron: la tessera e' quella aggiunta a un kong (kong rubato)
 *     copieVisibili: 0 | ultimaCopia: bool   // quante altre copie della tessera sono visibili sul tavolo (3 = ultima copia)
 *   }, 'ricerca' | 'cal' | {interruttori});
 *   r.puoVincere  (>= 8 punti senza fiori)   r.puntiBase   r.fiori   r.totale   r.fan[]   r.spiegazione
 *   Comodo per le prove: MJ.punti.mcr.daStringa('[123m<] 234m 34m 789m 77z', '5m', {modo:'ron', ventoPosto:1})
 *   Per il tavolo: MJ.punti.mcr.regole() = MJ.tavolo.regole('mcr') con regole.puoVincere (>= 8 punti) e regole.valoreVittoria collegati
 *   (oppure MJ.tavolo.regole('mcr', MJ.punti.mcr.ganci(opzioni))).
 *   Pagamenti: MJ.punti.mcr.pagamenti({modo, vincitore, da, punti}) -> saldi dei 4 posti (somma 0).
 *
 * Script classico: definisce solo MJ.punti.mcr. Richiede tessere.js e mano.js.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  MJ.punti = MJ.punti || {};
  var T = MJ.tessere, M = MJ.mano;

  // ===================================================================================================
  // 1. Tabella dei fan (numerazione cinese ufficiale = quella del calcolatore). 82 = kong scoperto + nascosto.
  // ===================================================================================================
  var BIG_FOUR_WINDS = 1, BIG_THREE_DRAGONS = 2, ALL_GREEN = 3, NINE_GATES = 4, FOUR_KONGS = 5, SEVEN_SHIFTED_PAIRS = 6,
    THIRTEEN_ORPHANS = 7, ALL_TERMINALS = 8, LITTLE_FOUR_WINDS = 9, LITTLE_THREE_DRAGONS = 10, ALL_HONORS = 11,
    FOUR_CONCEALED_PUNGS = 12, PURE_TERMINAL_CHOWS = 13, QUADRUPLE_CHOW = 14, FOUR_PURE_SHIFTED_PUNGS = 15,
    FOUR_PURE_SHIFTED_CHOWS = 16, THREE_KONGS = 17, ALL_TERMINALS_AND_HONORS = 18, SEVEN_PAIRS = 19,
    GREATER_HONORS_AND_KNITTED_TILES = 20, ALL_EVEN_PUNGS = 21, FULL_FLUSH = 22, PURE_TRIPLE_CHOW = 23,
    PURE_SHIFTED_PUNGS = 24, UPPER_TILES = 25, MIDDLE_TILES = 26, LOWER_TILES = 27, PURE_STRAIGHT = 28,
    THREE_SUITED_TERMINAL_CHOWS = 29, PURE_SHIFTED_CHOWS = 30, ALL_FIVE = 31, TRIPLE_PUNG = 32, THREE_CONCEALED_PUNGS = 33,
    LESSER_HONORS_AND_KNITTED_TILES = 34, KNITTED_STRAIGHT = 35, UPPER_FOUR = 36, LOWER_FOUR = 37, BIG_THREE_WINDS = 38,
    MIXED_STRAIGHT = 39, REVERSIBLE_TILES = 40, MIXED_TRIPLE_CHOW = 41, MIXED_SHIFTED_PUNGS = 42, CHICKEN_HAND = 43,
    LAST_TILE_DRAW = 44, LAST_TILE_CLAIM = 45, OUT_WITH_REPLACEMENT_TILE = 46, ROBBING_THE_KONG = 47, ALL_PUNGS = 48,
    HALF_FLUSH = 49, MIXED_SHIFTED_CHOWS = 50, ALL_TYPES = 51, MELDED_HAND = 52, TWO_CONCEALED_KONGS = 53,
    TWO_DRAGONS_PUNGS = 54, OUTSIDE_HAND = 55, FULLY_CONCEALED_HAND = 56, TWO_MELDED_KONGS = 57, LAST_TILE = 58,
    DRAGON_PUNG = 59, PREVALENT_WIND = 60, SEAT_WIND = 61, CONCEALED_HAND = 62, ALL_CHOWS = 63, TILE_HOG = 64,
    DOUBLE_PUNG = 65, TWO_CONCEALED_PUNGS = 66, CONCEALED_KONG = 67, ALL_SIMPLES = 68, PURE_DOUBLE_CHOW = 69,
    MIXED_DOUBLE_CHOW = 70, SHORT_STRAIGHT = 71, TWO_TERMINAL_CHOWS = 72, PUNG_OF_TERMINALS_OR_HONORS = 73,
    MELDED_KONG = 74, ONE_VOIDED_SUIT = 75, NO_HONORS = 76, EDGE_WAIT = 77, CLOSED_WAIT = 78, SINGLE_WAIT = 79,
    SELF_DRAWN = 80, FLOWER_TILES = 81, CONCEALED_KONG_AND_MELDED_KONG = 82;
  var FAN_N = 83;

  // [numero, cinese, pinyin, nome inglese EMA, nome italiano, punti]
  var FAN_DATI = [
    [1, "大四喜", "dà sì xǐ", "Big Four Winds", "Grande quattro venti", 88],
    [2, "大三元", "dà sān yuán", "Big Three Dragons", "Grande tre draghi", 88],
    [3, "绿一色", "lǜ yī sè", "All Green", "Tutto verde", 88],
    [4, "九莲宝灯", "jiǔ lián bǎo dēng", "Nine Gates", "Nove porte", 88],
    [5, "四杠", "sì gàng", "Four Kongs", "Quattro kong", 88],
    [6, "连七对", "lián qī duì", "Seven Shifted Pairs", "Sette coppie consecutive", 88],
    [7, "十三幺", "shí sān yāo", "Thirteen Orphans", "Tredici orfani", 88],
    [8, "清幺九", "qīng yāo jiǔ", "All Terminals", "Tutti terminali", 64],
    [9, "小四喜", "xiǎo sì xǐ", "Little Four Winds", "Piccolo quattro venti", 64],
    [10, "小三元", "xiǎo sān yuán", "Little Three Dragons", "Piccolo tre draghi", 64],
    [11, "字一色", "zì yī sè", "All Honors", "Tutti onori", 64],
    [12, "四暗刻", "sì àn kè", "Four Concealed Pungs", "Quattro pung nascosti", 64],
    [13, "一色双龙会", "yī sè shuāng lóng huì", "Pure Terminal Chows", "Doppio drago puro", 64],
    [14, "一色四同顺", "yī sè sì tóng shùn", "Quadruple Chow", "Quadruplo chow", 48],
    [15, "一色四节高", "yī sè sì jié gāo", "Four Pure Shifted Pungs", "Quattro pung puri a scala", 48],
    [16, "一色四步高", "yī sè sì bù gāo", "Four Pure Shifted Chows", "Quattro chow puri a scala", 32],
    [17, "三杠", "sān gàng", "Three Kongs", "Tre kong", 32],
    [18, "混幺九", "hùn yāo jiǔ", "All Terminals and Honors", "Tutti terminali e onori", 32],
    [19, "七对", "qī duì", "Seven Pairs", "Sette coppie", 24],
    [20, "七星不靠", "qī xīng bù kào", "Greater Honors and Knitted Tiles", "Onori maggiori e tessere annodate", 24],
    [21, "全双刻", "quán shuāng kè", "All Even Pungs", "Tutti pung pari", 24],
    [22, "清一色", "qīng yī sè", "Full Flush", "Tutto un seme", 24],
    [23, "一色三同顺", "yī sè sān tóng shùn", "Pure Triple Chow", "Triplo chow puro", 24],
    [24, "一色三节高", "yī sè sān jié gāo", "Pure Shifted Pungs", "Tre pung puri a scala", 24],
    [25, "全大", "quán dà", "Upper Tiles", "Tutte alte", 24],
    [26, "全中", "quán zhōng", "Middle Tiles", "Tutte centrali", 24],
    [27, "全小", "quán xiǎo", "Lower Tiles", "Tutte basse", 24],
    [28, "清龙", "qīng lóng", "Pure Straight", "Scala pura", 16],
    [29, "三色双龙会", "sān sè shuāng lóng huì", "Three-Suited Terminal Chows", "Doppio drago a tre semi", 16],
    [30, "一色三步高", "yī sè sān bù gāo", "Pure Shifted Chows", "Tre chow puri a scala", 16],
    [31, "全带五", "quán dài wǔ", "All Fives", "Tutte con il 5", 16],
    [32, "三同刻", "sān tóng kè", "Triple Pung", "Tre pung uguali", 16],
    [33, "三暗刻", "sān àn kè", "Three Concealed Pungs", "Tre pung nascosti", 16],
    [34, "全不靠", "quán bù kào", "Lesser Honors and Knitted Tiles", "Onori minori e tessere annodate", 12],
    [35, "组合龙", "zǔ hé lóng", "Knitted Straight", "Scala annodata", 12],
    [36, "大于五", "dà yú wǔ", "Upper Four", "Alte", 12],
    [37, "小于五", "xiǎo yú wǔ", "Lower Four", "Basse", 12],
    [38, "三风刻", "sān fēng kè", "Big Three Winds", "Tre venti", 12],
    [39, "花龙", "huā lóng", "Mixed Straight", "Scala mista", 8],
    [40, "推不倒", "tuī bù dǎo", "Reversible Tiles", "Tessere simmetriche", 8],
    [41, "三色三同顺", "sān sè sān tóng shùn", "Mixed Triple Chow", "Triplo chow misto", 8],
    [42, "三色三节高", "sān sè sān jié gāo", "Mixed Shifted Pungs", "Tre pung misti a scala", 8],
    [43, "无番和", "wú fān hú", "Chicken Hand", "Mano senza fan", 8],
    [44, "妙手回春", "miào shǒu huí chūn", "Last Tile Draw", "Ultima tessera pescata", 8],
    [45, "海底捞月", "hǎi dǐ lāo yuè", "Last Tile Claim", "Ultimo scarto", 8],
    [46, "杠上开花", "gàng shàng kāi huā", "Out with Replacement Tile", "Vincita sul rimpiazzo", 8],
    [47, "抢杠和", "qiǎng gàng hú", "Robbing the Kong", "Kong rubato", 8],
    [48, "碰碰和", "pèng pèng hú", "All Pungs", "Tutti pung", 6],
    [49, "混一色", "hùn yī sè", "Half Flush", "Un seme più onori", 6],
    [50, "三色三步高", "sān sè sān bù gāo", "Mixed Shifted Chows", "Tre chow misti a scala", 6],
    [51, "五门齐", "wǔ mén qí", "All Types", "Cinque tipi", 6],
    [52, "全求人", "quán qiú rén", "Melded Hand", "Mano tutta chiamata", 6],
    [53, "双暗杠", "shuāng àn gàng", "Two Concealed Kongs", "Due kong nascosti", 6],
    [54, "双箭刻", "shuāng jiàn kè", "Two Dragon Pungs", "Due pung di draghi", 6],
    [55, "全带幺", "quán dài yāo", "Outside Hand", "Tutto con terminali/onori", 4],
    [56, "不求人", "bù qiú rén", "Fully Concealed Hand", "Tutto nascosto", 4],
    [57, "双明杠", "shuāng míng gàng", "Two Melded Kongs", "Due kong scoperti", 4],
    [58, "和绝张", "hú jué zhāng", "Last Tile", "Ultima copia", 4],
    [59, "箭刻", "jiàn kè", "Dragon Pung", "Pung di drago", 2],
    [60, "圈风刻", "quān fēng kè", "Prevalent Wind", "Pung del vento prevalente", 2],
    [61, "门风刻", "mén fēng kè", "Seat Wind", "Pung del vento di posto", 2],
    [62, "门前清", "mén qián qīng", "Concealed Hand", "Mano nascosta", 2],
    [63, "平和", "píng hú", "All Chows", "Tutti chow", 2],
    [64, "四归一", "sì guī yī", "Tile Hog", "Quattro in uno", 2],
    [65, "双同刻", "shuāng tóng kè", "Double Pung", "Due pung uguali", 2],
    [66, "双暗刻", "shuāng àn kè", "Two Concealed Pungs", "Due pung nascosti", 2],
    [67, "暗杠", "àn gàng", "Concealed Kong", "Kong nascosto", 2],
    [68, "断幺", "duàn yāo", "All Simples", "Tutte semplici", 2],
    [69, "一般高", "yī bān gāo", "Pure Double Chow", "Chow uguale puro", 1],
    [70, "喜相逢", "xǐ xiāng féng", "Mixed Double Chow", "Chow uguale misto", 1],
    [71, "连六", "lián liù", "Short Straight", "Scala corta", 1],
    [72, "老少副", "lǎo shào fù", "Two Terminal Chows", "Chow di estremi", 1],
    [73, "幺九刻", "yāo jiǔ kè", "Pung of Terminals or Honors", "Pung di terminali/venti", 1],
    [74, "明杠", "míng gàng", "Melded Kong", "Kong scoperto", 1],
    [75, "缺一门", "quē yī mén", "One Voided Suit", "Un seme mancante", 1],
    [76, "无字", "wú zì", "No Honors", "Niente onori", 1],
    [77, "边张", "biān zhāng", "Edge Wait", "Attesa di bordo", 1],
    [78, "坎张", "kǎn zhāng", "Closed Wait", "Attesa a incastro", 1],
    [79, "单钓将", "dān diào jiàng", "Single Wait", "Attesa sulla coppia", 1],
    [80, "自摸", "zì mō", "Self-Drawn", "Autopescata", 1],
    [81, "花牌", "huā pái", "Flower Tiles", "Fiori", 1],
    [82, "明暗杠", "míng àn gàng", "Melded and Concealed Kongs", "Kong scoperto più kong nascosto", 5]
  ];
  var FAN = [null];
  FAN_DATI.forEach(function (r) {
    FAN[r[0]] = { n: r[0], cn: r[1], pinyin: r[2], en: r[3], it: r[4], valore: r[5] };
  });

  // ===================================================================================================
  // 2. Interruttori (registro delle divergenze, ricerca/mcr.md 6.6) e profili
  // ===================================================================================================
  // 'ricerca' = scelte della ricerca (W06 + errata, dove il calcolatore diverge); 'cal' = come il calcolatore MIT.
  var PROFILI = {
    ricerca: {
      twoConcealedKongs: 6,                  // D1 (6; W06 stampa 8)
      meldedAndConcealedKong: 5,             // D2 (5; W06 nota: 6)
      allGreenExcludesHalfFlush: true,       // D3
      fullyConcealedWithSpecials: 'sum',     // D4 'sum' | 'selfDrawnOnly'
      allTerminalsWithDoubleTriplePung: true,// D5
      accountOnce: 'strict',                 // D6 ('sloper2022' non implementato: vale come 'strict')
      nineGatesExtras: 'cal',                // D7 'cal' | 'solo88'
      lastTileCountsOwnHand: false,          // D8
      lastTileDrawPlusReplacement: true,     // D9
      sevenPairsTileHog: 'tranneVerdeTerminali', // D10 'tranneVerdeTerminali' | 'sempre' | 'mai'
      kongConcealedPungTable: 'cal',         // D11
      knittedStraightWaits: false,           // D12
      oneVoidedWithBigThree: true,           // D13
      tablePointTies: 'share',               // D14 (usato da partita-mcr.js)
      windPungAddsTerminalPung: false,       // D15
      waitOnExhaustedTile: 'cal'             // D16 'cal' | 'impossibile' (default 'cal', decisione del 18/12/2026)
    },
    cal: {
      twoConcealedKongs: 6,
      meldedAndConcealedKong: 5,
      allGreenExcludesHalfFlush: true,
      fullyConcealedWithSpecials: 'selfDrawnOnly',
      allTerminalsWithDoubleTriplePung: false,
      accountOnce: 'strict',
      nineGatesExtras: 'cal',
      lastTileCountsOwnHand: false,
      lastTileDrawPlusReplacement: true,
      sevenPairsTileHog: 'sempre',
      kongConcealedPungTable: 'cal',
      knittedStraightWaits: true,
      oneVoidedWithBigThree: true,
      tablePointTies: 'share',
      windPungAddsTerminalPung: false,
      waitOnExhaustedTile: 'cal'
    }
  };

  function risolviOpzioni(op) {
    if (op && op._r) return op;
    var nome = 'ricerca', ov = null;
    if (typeof op === 'string') nome = op;
    else if (op) { nome = op.profilo || 'ricerca'; ov = op; }
    var base = PROFILI[nome];
    if (!base) throw new Error('Profilo MCR sconosciuto: ' + nome);
    var o = { _r: true, profilo: nome }, k;
    for (k in base) o[k] = base[k];
    if (ov) for (k in ov) if (k !== 'profilo' && k in base) o[k] = ov[k];
    return o;
  }

  function valoreFan(n, o) {
    if (n === TWO_CONCEALED_KONGS) return o.twoConcealedKongs;
    if (n === CONCEALED_KONG_AND_MELDED_KONG) return o.meldedAndConcealedKong;
    return FAN[n].valore;
  }

  // ===================================================================================================
  // 3. Codici interni delle tessere (come nel calcolatore): 0x11-0x19 caratteri, 0x21-0x29 bambu', 0x31-0x39 cerchi,
  //    0x41 Est 0x42 Sud 0x43 Ovest 0x44 Nord 0x45 Rosso 0x46 Verde 0x47 Bianco.
  //    Gli indici del motore (MJ.tessere) si convertono solo ai bordi: toCc / fromCc.
  // ===================================================================================================
  var TE = 0x41, TS = 0x42, TW = 0x43, TN = 0x44, TC = 0x45, TF = 0x46, TP = 0x47;
  var CC_SIZE = 0x48;
  var ALL = [], TO_CC = new Array(34), FROM_CC = new Array(CC_SIZE);
  (function () {
    var s, r, i;
    for (s = 1; s <= 3; s++) for (r = 1; r <= 9; r++) ALL.push(s * 16 + r);
    for (i = 0x41; i <= 0x47; i++) ALL.push(i);
    for (i = 0; i < 34; i++) {
      var c;
      if (i < 9) c = 0x11 + i;
      else if (i < 18) c = 0x31 + (i - 9);
      else if (i < 27) c = 0x21 + (i - 18);
      else if (i < 31) c = 0x41 + (i - 27);
      else if (i === 31) c = TP;
      else if (i === 32) c = TF;
      else c = TC;
      TO_CC[i] = c; FROM_CC[c] = i;
    }
  })();
  function toCc(t) { return TO_CC[t]; }
  function fromCc(c) { return FROM_CC[c]; }

  function suitOf(t) { return (t >> 4) & 0xF; }      // 1 caratteri 2 bambu' 3 cerchi 4 onori
  function rankOf(t) { return t & 0xF; }
  function isNumQ(t) { return (t & 0xC0) === 0; }
  function isTerm(t) { return (t & 0xC7) === 1; }
  function isWinds(t) { return t > 0x40 && t < 0x45; }
  function isDragons(t) { return t > 0x44 && t < 0x48; }
  function isHonor(t) { return t > 0x40 && t < 0x48; }
  function isTermOrHonor(t) { return isTerm(t) || isHonor(t); }
  var GREEN = [0x22, 0x23, 0x24, 0x26, 0x28, TF];
  var REVERSIBLE = [0x22, 0x24, 0x25, 0x26, 0x28, 0x29, 0x31, 0x32, 0x33, 0x34, 0x35, 0x38, 0x39, TP];
  function isGreen(t) { return GREEN.indexOf(t) >= 0; }
  function isReversible(t) { return REVERSIBLE.indexOf(t) >= 0; }
  function isRankEq(a, b) { return (a & 0xCF) === (b & 0xCF); }
  function isSuitEq(a, b) { return (a & 0xF0) === (b & 0xF0); }

  // Le 6 scale annodate (9 tessere), in ordine crescente di codice.
  var STD_KNIT = [
    [0x11, 0x14, 0x17, 0x22, 0x25, 0x28, 0x33, 0x36, 0x39],
    [0x11, 0x14, 0x17, 0x23, 0x26, 0x29, 0x32, 0x35, 0x38],
    [0x12, 0x15, 0x18, 0x21, 0x24, 0x27, 0x33, 0x36, 0x39],
    [0x12, 0x15, 0x18, 0x23, 0x26, 0x29, 0x31, 0x34, 0x37],
    [0x13, 0x16, 0x19, 0x21, 0x24, 0x27, 0x32, 0x35, 0x38],
    [0x13, 0x16, 0x19, 0x22, 0x25, 0x28, 0x31, 0x34, 0x37]
  ];
  var STD_ORPHANS = [0x11, 0x19, 0x21, 0x29, 0x31, 0x39, TE, TS, TW, TN, TC, TF, TP];

  function nuovaTab() { return new Int16Array(FAN_N); }
  function nuovaTabTessere() { return new Int16Array(CC_SIZE); }

  // Gruppi (pack): {tp: 1 chow | 2 pung | 3 kong | 4 coppia, t: codice (per il chow la tessera di mezzo), mel: scoperto}
  function pk(tp, t, mel) { return { tp: tp, t: t, mel: !!mel }; }

  function mapPacks(packs, tab) {
    for (var i = 0; i < packs.length; i++) {
      var p = packs[i], t = p.t;
      if (p.tp === 1) { tab[t - 1]++; tab[t]++; tab[t + 1]++; }
      else if (p.tp === 2) tab[t] += 3;
      else if (p.tp === 3) tab[t] += 4;
      else tab[t] += 2;
    }
  }

  function hasPair(tab) {
    for (var i = 0; i < 34; i++) if (tab[ALL[i]] > 1) return true;
    return false;
  }

  // ===================================================================================================
  // 4. Fan dei gruppi (porting di get_*_fan / calculate_* del calcolatore)
  // ===================================================================================================
  function isShifted1(r0, r1, r2) { return r0 + 1 === r1 && r1 + 1 === r2; }
  function isShifted2(r0, r1, r2) { return r0 + 2 === r1 && r1 + 2 === r2; }
  function isMixed(s0, s1, s2) { return s0 !== s1 && s0 !== s2 && s1 !== s2; }
  function isShifted1Unordered(a, b, c) {
    var v = [a, b, c].sort(function (x, y) { return x - y; });
    return isShifted1(v[0], v[1], v[2]);
  }

  function get4ChowsFan(t0, t1, t2, t3) {
    if (t0 + 2 === t1 && t1 + 2 === t2 && t2 + 2 === t3) return FOUR_PURE_SHIFTED_CHOWS;
    if (t0 + 1 === t1 && t1 + 1 === t2 && t2 + 1 === t3) return FOUR_PURE_SHIFTED_CHOWS;
    if (t0 === t1 && t0 === t2 && t0 === t3) return QUADRUPLE_CHOW;
    return 0;
  }

  function get3ChowsFan(t0, t1, t2) {
    var s0 = suitOf(t0), s1 = suitOf(t1), s2 = suitOf(t2);
    var r0 = rankOf(t0), r1 = rankOf(t1), r2 = rankOf(t2);
    if (isMixed(s0, s1, s2)) {
      if (isShifted1Unordered(r0, r1, r2)) return MIXED_SHIFTED_CHOWS;
      if (r0 === r1 && r1 === r2) return MIXED_TRIPLE_CHOW;
      var v = [r0, r1, r2].sort(function (x, y) { return x - y; });
      if (v[0] === 2 && v[1] === 5 && v[2] === 8) return MIXED_STRAIGHT;
    } else {
      if (t0 + 3 === t1 && t1 + 3 === t2) return PURE_STRAIGHT;
      if (t0 + 2 === t1 && t1 + 2 === t2) return PURE_SHIFTED_CHOWS;
      if (t0 + 1 === t1 && t1 + 1 === t2) return PURE_SHIFTED_CHOWS;
      if (t0 === t1 && t0 === t2) return PURE_TRIPLE_CHOW;
    }
    return 0;
  }

  function get2ChowsFanUnordered(t0, t1) {
    if (!isSuitEq(t0, t1)) {
      if (isRankEq(t0, t1)) return MIXED_DOUBLE_CHOW;
    } else {
      if (t0 + 3 === t1 || t1 + 3 === t0) return SHORT_STRAIGHT;
      var r0 = rankOf(t0), r1 = rankOf(t1);
      if ((r0 === 2 && r1 === 8) || (r0 === 8 && r1 === 2)) return TWO_TERMINAL_CHOWS;
      if (t0 === t1) return PURE_DOUBLE_CHOW;
    }
    return 0;
  }

  function get4PungsFan(t0, t1, t2, t3) {
    if (isNumQ(t0) && t0 + 1 === t1 && t1 + 1 === t2 && t2 + 1 === t3) return FOUR_PURE_SHIFTED_PUNGS;
    if (t0 === TE && t1 === TS && t2 === TW && t3 === TN) return BIG_FOUR_WINDS;
    return 0;
  }

  function get3PungsFan(t0, t1, t2) {
    if (isNumQ(t0) && isNumQ(t1) && isNumQ(t2)) {
      var s0 = suitOf(t0), s1 = suitOf(t1), s2 = suitOf(t2);
      var r0 = rankOf(t0), r1 = rankOf(t1), r2 = rankOf(t2);
      if (isMixed(s0, s1, s2)) {
        if (isShifted1Unordered(r0, r1, r2)) return MIXED_SHIFTED_PUNGS;
        if (r0 === r1 && r1 === r2) return TRIPLE_PUNG;
      } else {
        if (t0 + 1 === t1 && t1 + 1 === t2) return PURE_SHIFTED_PUNGS;
      }
    } else {
      if ((t0 === TE && t1 === TS && t2 === TW) || (t0 === TE && t1 === TS && t2 === TN) ||
          (t0 === TE && t1 === TW && t2 === TN) || (t0 === TS && t1 === TW && t2 === TN)) return BIG_THREE_WINDS;
      if (t0 === TC && t1 === TF && t2 === TP) return BIG_THREE_DRAGONS;
    }
    return 0;
  }

  function get2PungsFanUnordered(t0, t1) {
    if (isNumQ(t0) && isNumQ(t1)) {
      if (isRankEq(t0, t1)) return DOUBLE_PUNG;
    } else {
      if (isDragons(t0) && isDragons(t1)) return TWO_DRAGONS_PUNGS;
    }
    return 0;
  }

  function get1PungFan(t) {
    if (isDragons(t)) return DRAGON_PUNG;
    if (isTerm(t) || isWinds(t)) return PUNG_OF_TERMINALS_OR_HONORS;
    return 0;
  }

  // Con un fan di 3 chow, il quarto chow puo' dare al massimo 1 punto.
  function get1ChowExtraFan(t0, t1, t2, tx) {
    var f0 = get2ChowsFanUnordered(t0, tx), f1 = get2ChowsFanUnordered(t1, tx), f2 = get2ChowsFanUnordered(t2, tx);
    if (f0 === PURE_DOUBLE_CHOW || f1 === PURE_DOUBLE_CHOW || f2 === PURE_DOUBLE_CHOW) return PURE_DOUBLE_CHOW;
    if (f0 === MIXED_DOUBLE_CHOW || f1 === MIXED_DOUBLE_CHOW || f2 === MIXED_DOUBLE_CHOW) return MIXED_DOUBLE_CHOW;
    if (f0 === SHORT_STRAIGHT || f1 === SHORT_STRAIGHT || f2 === SHORT_STRAIGHT) return SHORT_STRAIGHT;
    if (f0 === TWO_TERMINAL_CHOWS || f1 === TWO_TERMINAL_CHOWS || f2 === TWO_TERMINAL_CHOWS) return TWO_TERMINAL_CHOWS;
    return 0;
  }

  // "Conto una volta sola" (P5) e "non identico" (P3): si contano i fan dei chow e poi, se sono troppi,
  // si tolgono a partire dai ripetuti (vedi il commento del calcolatore).
  function exclusionaryRule(allFans, maxCnt, ft) {
    var table = [0, 0, 0, 0], cnt = 0, i;
    for (i = 0; i < allFans.length; i++) {
      if (allFans[i]) { cnt++; table[allFans[i] - PURE_DOUBLE_CHOW]++; }
    }
    var limit = 1;
    while (cnt > maxCnt && limit >= 0) {
      var idx = 4;
      while (cnt > maxCnt && idx-- > 0) {
        while (table[idx] > limit && cnt > maxCnt) { table[idx]--; cnt--; }
      }
      limit--;
    }
    ft[PURE_DOUBLE_CHOW] = table[0];
    ft[MIXED_DOUBLE_CHOW] = table[1];
    ft[SHORT_STRAIGHT] = table[2];
    ft[TWO_TERMINAL_CHOWS] = table[3];
  }

  function calc3Of4Chows(t0, t1, t2, tx, ft) {
    var f = get3ChowsFan(t0, t1, t2);
    if (f) {
      ft[f] = 1;
      var e = get1ChowExtraFan(t0, t1, t2, tx);
      if (e) ft[e] = 1;
      return true;
    }
    return false;
  }

  function calc4Chows(m, ft) {
    var f = get4ChowsFan(m[0], m[1], m[2], m[3]);
    if (f) { ft[f] = 1; return; }
    if (calc3Of4Chows(m[0], m[1], m[2], m[3], ft) || calc3Of4Chows(m[0], m[1], m[3], m[2], ft) ||
        calc3Of4Chows(m[0], m[2], m[3], m[1], ft) || calc3Of4Chows(m[1], m[2], m[3], m[0], ft)) return;
    var all = [
      get2ChowsFanUnordered(m[0], m[1]), get2ChowsFanUnordered(m[0], m[2]), get2ChowsFanUnordered(m[0], m[3]),
      get2ChowsFanUnordered(m[1], m[2]), get2ChowsFanUnordered(m[1], m[3]), get2ChowsFanUnordered(m[2], m[3])
    ];
    var maxCnt = 3;
    if (!all[0] && !all[1] && !all[2]) maxCnt--;
    if (!all[0] && !all[3] && !all[4]) maxCnt--;
    if (!all[1] && !all[3] && !all[5]) maxCnt--;
    if (!all[2] && !all[4] && !all[5]) maxCnt--;
    if (maxCnt > 0) exclusionaryRule(all, maxCnt, ft);
  }

  function calc3Chows(m, ft) {
    var f = get3ChowsFan(m[0], m[1], m[2]);
    if (f) { ft[f] = 1; return; }
    exclusionaryRule([get2ChowsFanUnordered(m[0], m[1]), get2ChowsFanUnordered(m[0], m[2]), get2ChowsFanUnordered(m[1], m[2])], 2, ft);
  }

  function calc2ChowsUnordered(m, ft) {
    var f = get2ChowsFanUnordered(m[0], m[1]);
    if (f) ft[f]++;
  }

  // Kong e pung nascosti (tabella 6.3.4 della ricerca = calculate_kongs del calcolatore)
  function calcKongs(cpc, mk, ck, ft) {
    var kc = mk + ck;
    switch (kc) {
      case 0:
        if (cpc === 2) ft[TWO_CONCEALED_PUNGS] = 1; else if (cpc === 3) ft[THREE_CONCEALED_PUNGS] = 1; else if (cpc === 4) ft[FOUR_CONCEALED_PUNGS] = 1;
        break;
      case 1:
        if (mk === 1) {
          ft[MELDED_KONG] = 1;
          if (cpc === 2) ft[TWO_CONCEALED_PUNGS] = 1; else if (cpc === 3) ft[THREE_CONCEALED_PUNGS] = 1;
        } else {
          ft[CONCEALED_KONG] = 1;
          if (cpc === 1) ft[TWO_CONCEALED_PUNGS] = 1; else if (cpc === 2) ft[THREE_CONCEALED_PUNGS] = 1; else if (cpc === 3) ft[FOUR_CONCEALED_PUNGS] = 1;
        }
        break;
      case 2:
        if (ck === 0) {
          ft[TWO_MELDED_KONGS] = 1;
          if (cpc === 2) ft[TWO_CONCEALED_PUNGS] = 1;
        } else if (ck === 1) {
          ft[CONCEALED_KONG_AND_MELDED_KONG] = 1;
          if (cpc === 1) ft[TWO_CONCEALED_PUNGS] = 1; else if (cpc === 2) ft[THREE_CONCEALED_PUNGS] = 1;
        } else {
          ft[TWO_CONCEALED_KONGS] = 1;
          if (cpc === 1) ft[THREE_CONCEALED_PUNGS] = 1; else if (cpc === 2) ft[FOUR_CONCEALED_PUNGS] = 1;
        }
        break;
      case 3:
        ft[THREE_KONGS] = 1;
        if (ck === 1) {
          if (cpc > 0) ft[TWO_CONCEALED_PUNGS] = 1;
        } else if (ck === 2) {
          if (cpc === 0) ft[TWO_CONCEALED_PUNGS] = 1; else ft[THREE_CONCEALED_PUNGS] = 1;
        } else if (ck === 3) {
          if (cpc === 0) ft[THREE_CONCEALED_PUNGS] = 1; else ft[FOUR_CONCEALED_PUNGS] = 1;
        }
        break;
      case 4:
        ft[FOUR_KONGS] = 1;
        if (ck === 2) ft[TWO_CONCEALED_PUNGS] = 1; else if (ck === 3) ft[THREE_CONCEALED_PUNGS] = 1; else if (ck === 4) ft[FOUR_CONCEALED_PUNGS] = 1;
        break;
    }
  }

  function calc4Pungs(m, ft) {
    var f = get4PungsFan(m[0], m[1], m[2], m[3]);
    if (f) { ft[f] = 1; return; }
    var has3 = false, free = -1;
    if ((f = get3PungsFan(m[0], m[1], m[2]))) { ft[f] = 1; free = 3; has3 = true; }
    else if ((f = get3PungsFan(m[0], m[1], m[3]))) { ft[f] = 1; free = 2; has3 = true; }
    else if ((f = get3PungsFan(m[0], m[2], m[3]))) { ft[f] = 1; free = 1; has3 = true; }
    else if ((f = get3PungsFan(m[1], m[2], m[3]))) { ft[f] = 1; free = 0; has3 = true; }
    if (has3) {
      for (var i = 0; i < 4; i++) {
        if (i === free) continue;
        if ((f = get2PungsFanUnordered(m[i], m[free]))) { ft[f]++; break; }
      }
      return;
    }
    var pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    for (var j = 0; j < pairs.length; j++) {
      if ((f = get2PungsFanUnordered(m[pairs[j][0]], m[pairs[j][1]]))) ft[f]++;
    }
  }

  function calc3Pungs(m, ft) {
    var f = get3PungsFan(m[0], m[1], m[2]);
    if (f) { ft[f] = 1; return; }
    if ((f = get2PungsFanUnordered(m[0], m[1]))) ft[f]++;
    if ((f = get2PungsFanUnordered(m[0], m[2]))) ft[f]++;
    if ((f = get2PungsFanUnordered(m[1], m[2]))) ft[f]++;
  }

  function calc2PungsUnordered(m, ft) {
    var f = get2PungsFanUnordered(m[0], m[1]);
    if (f) ft[f]++;
  }

  // Doppio drago puro: 123 123 789 789 + coppia di 5, tutto nello stesso seme
  function isPureTerminalChows(chows, pair) {
    if (!isNumQ(pair.t) || rankOf(pair.t) !== 5) return false;   // la coppia deve essere una tessera numerata (il Drago rosso ha rango interno 5)
    var c123 = 0, c789 = 0, ps = suitOf(pair.t);
    for (var i = 0; i < 4; i++) {
      if (suitOf(chows[i].t) !== ps) return false;
      var r = rankOf(chows[i].t);
      if (r === 2) c123++; else if (r === 8) c789++; else return false;
    }
    return c123 === 2 && c789 === 2;
  }

  // Doppio drago a tre semi: 123 e 789 in due semi, coppia di 5 nel terzo
  function isThreeSuitedTerminalChows(chows, pair) {
    if (!isNumQ(pair.t) || rankOf(pair.t) !== 5) return false;   // idem: niente Drago rosso come "coppia di 5"
    var a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0], ps = suitOf(pair.t);
    for (var i = 0; i < 4; i++) {
      var s = suitOf(chows[i].t);
      if (s === ps) return false;
      var r = rankOf(chows[i].t);
      if (r === 2) a[s]++; else if (r === 8) b[s]++; else return false;
    }
    var altri = [1, 2, 3].filter(function (s) { return s !== ps; });
    return !!(a[altri[0]] && a[altri[1]] && b[altri[0]] && b[altri[1]]);
  }

  // ===================================================================================================
  // 5. Attese uniche (边张 坎张 单钓将): il calcolatore conta se la mano di 13-3k tessere aspettava una sola tessera.
  //    Forma base (e sette coppie se la mano e' tutta nascosta).
  //    D16: con waitOnExhaustedTile 'cal' (predefinito) una tessera conta come attesa anche se ne hai gia' 4 copie in mano
  //    (come il calcolatore MIT); con 'impossibile' una tessera di cui hai tutte e 4 le copie (mano + combinazioni) non e' un'attesa.
  // ===================================================================================================
  function attesaUnica(c14, winId, k, o, copie) {
    // c14: contatori (34, indici motore) della mano nascosta con la vincente; k = combinazioni fuori mano
    // o (facoltativo): opzioni risolte; copie (facoltativo): contatori (34) di tutte le tessere in mano, combinazioni comprese
    var c = new Int8Array(c14);
    var escludi5 = !!(o && o.waitOnExhaustedTile === 'impossibile');
    var tutte = copie || c14;
    c[winId]--;
    var n = 0;
    var oc = { profilo: 'mcr', scoperte: k, orfani: false, annodate: false, settecoppie: k === 0, coppieIdentiche: true };
    for (var t = 0; t < 34; t++) {
      if (escludi5 && t !== winId && tutte[t] >= 4) continue;
      c[t]++;
      if (M.completa(c, oc)) n++;
      c[t]--;
      if (n > 1) return false;
    }
    return n === 1;
  }

  // ===================================================================================================
  // 6. Passi di aggiustamento (porting di adjust_by_* e final_adjust)
  // ===================================================================================================
  function adjustBySelfDrawn(packs, fixedCnt, self, ft) {
    var melded = 0, i;
    for (i = 0; i < fixedCnt; i++) if (packs[i].mel) melded++;
    if (melded === 0) ft[self ? FULLY_CONCEALED_HAND : CONCEALED_HAND] = 1;
    else if (melded === 4) ft[self ? SELF_DRAWN : MELDED_HAND] = 1;
    else if (self) ft[SELF_DRAWN] = 1;
  }

  function adjustByPairTile(pairTile, chowCnt, ft) {
    if (chowCnt === 4) {
      if (isNumQ(pairTile)) ft[ALL_CHOWS] = 1;
      return;
    }
    if (ft[TWO_DRAGONS_PUNGS]) {
      if (isDragons(pairTile)) { ft[LITTLE_THREE_DRAGONS] = 1; ft[TWO_DRAGONS_PUNGS] = 0; }
      return;
    }
    if (ft[BIG_THREE_WINDS]) {
      if (isWinds(pairTile)) { ft[LITTLE_FOUR_WINDS] = 1; ft[BIG_THREE_WINDS] = 0; }
    }
  }

  function adjustBySuits(uniq, ft) {
    var flag = 0, i;
    for (i = 0; i < uniq.length; i++) flag |= (1 << suitOf(uniq[i]));
    if (!(flag & 0xF1)) ft[NO_HONORS] = 1;
    if (!(flag & 0xE3)) ft[ONE_VOIDED_SUIT]++;
    if (!(flag & 0xE5)) ft[ONE_VOIDED_SUIT]++;
    if (!(flag & 0xE9)) ft[ONE_VOIDED_SUIT]++;
    if (ft[ONE_VOIDED_SUIT] === 2) {
      ft[ONE_VOIDED_SUIT] = 0;
      if (ft[NO_HONORS] === 0) ft[HALF_FLUSH] = 1;
      else { ft[FULL_FLUSH] = 1; ft[NO_HONORS] = 0; }
    }
    if (flag === 0x1E) {
      if (uniq.some(isWinds) && uniq.some(isDragons)) ft[ALL_TYPES] = 1;
    }
  }

  function adjustByRankRange(uniq, ft) {
    var flag = 0, i;
    for (i = 0; i < uniq.length; i++) {
      if (!isNumQ(uniq[i])) return;
      flag |= (1 << rankOf(uniq[i]));
    }
    if (!(flag & 0xFFE1)) { ft[(flag & 0x0010) ? LOWER_FOUR : LOWER_TILES] = 1; return; }
    if (!(flag & 0xFC3F)) { ft[(flag & 0x0040) ? UPPER_FOUR : UPPER_TILES] = 1; return; }
    if (!(flag & 0xFF8F)) ft[MIDDLE_TILES] = 1;
  }

  function adjustByPacksTraits(packs, ft) {
    var term = 0, honor = 0, five = 0, even = 0;
    for (var i = 0; i < 5; i++) {
      var t = packs[i].t;
      if (isNumQ(t)) {
        var r = rankOf(t);
        if (packs[i].tp === 1) {
          if (r === 2 || r === 8) term++;
          else if (r === 4 || r === 5 || r === 6) five++;
        } else {
          if (r === 1 || r === 9) term++;
          else if (r === 5) five++;
          else if (r === 2 || r === 4 || r === 6 || r === 8) even++;
        }
      } else honor++;
    }
    if (term + honor === 5) { ft[OUTSIDE_HAND] = 1; return; }
    if (five === 5) { ft[ALL_FIVE] = 1; return; }
    if (even === 5) ft[ALL_EVEN_PUNGS] = 1;
  }

  function adjustByTilesTraits(uniq, ft) {
    if (!uniq.some(isTermOrHonor)) ft[ALL_SIMPLES] = 1;
    if (uniq.every(isReversible)) ft[REVERSIBLE_TILES] = 1;
    if (uniq.every(isGreen)) ft[ALL_GREEN] = 1;
    if (ft[ALL_SIMPLES] !== 0) return;
    if (uniq.every(isHonor)) { ft[ALL_HONORS] = 1; return; }
    if (uniq.every(isTerm)) { ft[ALL_TERMINALS] = 1; return; }
    if (uniq.every(isTermOrHonor)) ft[ALL_TERMINALS_AND_HONORS] = 1;
  }

  function adjustByTilesHog(tab, kongCnt, ft) {
    var n = 0;
    for (var i = 0; i < CC_SIZE; i++) if (tab[i] === 4) n++;
    ft[TILE_HOG] = n - kongCnt;
  }

  function adjustByWaitingForm(cpacks, win, ft) {
    if (ft[MELDED_HAND] || ft[FOUR_KONGS]) return;
    var flag = 0;
    for (var i = 0; i < cpacks.length; i++) {
      var p = cpacks[i];
      if (p.tp === 1) {
        if (p.t === win) flag |= 2;
        else if ((p.t + 1 === win && rankOf(p.t) === 2) || (p.t - 1 === win && rankOf(p.t) === 8)) flag |= 1;   // bordo vero: 3 in 12-3 o 7 in 89-7 (con D16 'impossibile' una tessera come 5 in 67-5 non e' bordo)
      } else if (p.tp === 4) {
        if (p.t === win) flag |= 4;
      }
    }
    if (flag & 1) ft[EDGE_WAIT] = 1;
    else if (flag & 2) ft[CLOSED_WAIT] = 1;
    else if (flag & 4) ft[SINGLE_WAIT] = 1;
  }

  function finalAdjust(ft, o) {
    if (ft[BIG_FOUR_WINDS]) { ft[ALL_PUNGS] = 0; ft[PUNG_OF_TERMINALS_OR_HONORS] = 0; }
    if (ft[BIG_THREE_DRAGONS]) {
      ft[DRAGON_PUNG] = 0;
      if (!o.oneVoidedWithBigThree) ft[ONE_VOIDED_SUIT] = 0;
    }
    if (ft[ALL_GREEN]) {
      if (o.allGreenExcludesHalfFlush) ft[HALF_FLUSH] = 0;
      ft[ONE_VOIDED_SUIT] = 0;
    }
    if (ft[FOUR_KONGS]) ft[SINGLE_WAIT] = 0;
    if (ft[ALL_TERMINALS]) {
      ft[ALL_PUNGS] = 0; ft[OUTSIDE_HAND] = 0; ft[PUNG_OF_TERMINALS_OR_HONORS] = 0; ft[NO_HONORS] = 0;
      if (!o.allTerminalsWithDoubleTriplePung) ft[DOUBLE_PUNG] = 0;
    }
    if (ft[LITTLE_FOUR_WINDS]) ft[PUNG_OF_TERMINALS_OR_HONORS] = 0;
    if (ft[LITTLE_THREE_DRAGONS]) {
      ft[DRAGON_PUNG] = 0;
      if (!o.oneVoidedWithBigThree) ft[ONE_VOIDED_SUIT] = 0;
    }
    if (ft[ALL_HONORS]) {
      ft[ALL_PUNGS] = 0; ft[OUTSIDE_HAND] = 0; ft[PUNG_OF_TERMINALS_OR_HONORS] = 0; ft[ONE_VOIDED_SUIT] = 0;
    }
    if (ft[FOUR_CONCEALED_PUNGS]) {
      ft[ALL_PUNGS] = 0; ft[CONCEALED_HAND] = 0;
      if (o.fullyConcealedWithSpecials === 'selfDrawnOnly' && ft[FULLY_CONCEALED_HAND]) {
        ft[FULLY_CONCEALED_HAND] = 0; ft[SELF_DRAWN] = 1;
      }
    }
    if (ft[PURE_TERMINAL_CHOWS]) { ft[FULL_FLUSH] = 0; ft[ALL_CHOWS] = 0; ft[NO_HONORS] = 0; }
    if (ft[FOUR_PURE_SHIFTED_PUNGS]) ft[ALL_PUNGS] = 0;
    if (ft[ALL_TERMINALS_AND_HONORS]) { ft[ALL_PUNGS] = 0; ft[OUTSIDE_HAND] = 0; ft[PUNG_OF_TERMINALS_OR_HONORS] = 0; }
    if (ft[ALL_EVEN_PUNGS]) { ft[ALL_PUNGS] = 0; ft[ALL_SIMPLES] = 0; ft[NO_HONORS] = 0; }
    if (ft[UPPER_TILES]) ft[NO_HONORS] = 0;
    if (ft[MIDDLE_TILES]) { ft[ALL_SIMPLES] = 0; ft[NO_HONORS] = 0; }
    if (ft[LOWER_TILES]) ft[NO_HONORS] = 0;
    if (ft[THREE_SUITED_TERMINAL_CHOWS]) { ft[ALL_CHOWS] = 0; ft[NO_HONORS] = 0; }
    if (ft[ALL_FIVE]) { ft[ALL_SIMPLES] = 0; ft[NO_HONORS] = 0; }
    if (ft[UPPER_FOUR]) ft[NO_HONORS] = 0;
    if (ft[LOWER_FOUR]) ft[NO_HONORS] = 0;
    if (ft[BIG_THREE_WINDS]) {
      if (!ft[ALL_HONORS] && !ft[ALL_TERMINALS_AND_HONORS]) ft[PUNG_OF_TERMINALS_OR_HONORS] = Math.max(0, ft[PUNG_OF_TERMINALS_OR_HONORS] - 3);
      if (!o.oneVoidedWithBigThree) ft[ONE_VOIDED_SUIT] = 0;
    }
    if (ft[REVERSIBLE_TILES]) ft[ONE_VOIDED_SUIT] = 0;
    if (ft[LAST_TILE_DRAW]) ft[SELF_DRAWN] = 0;
    if (ft[OUT_WITH_REPLACEMENT_TILE]) ft[SELF_DRAWN] = 0;
    if (ft[MELDED_HAND]) ft[SINGLE_WAIT] = 0;
    if (ft[TWO_DRAGONS_PUNGS]) ft[DRAGON_PUNG] = 0;
    if (ft[FULLY_CONCEALED_HAND]) ft[SELF_DRAWN] = 0;
    if (ft[ALL_CHOWS]) ft[NO_HONORS] = 0;
    if (ft[ALL_SIMPLES]) ft[NO_HONORS] = 0;
  }

  function adjustByWinds(tile, vp, vs, ft, o) {
    var deducted = ft[BIG_THREE_WINDS] || ft[ALL_TERMINALS_AND_HONORS] || ft[ALL_HONORS] || ft[LITTLE_FOUR_WINDS];
    var delta = tile - TE;
    if (delta === vp) {
      ft[PREVALENT_WIND] = 1;
      if (!deducted && !o.windPungAddsTerminalPung) ft[PUNG_OF_TERMINALS_OR_HONORS] = Math.max(0, ft[PUNG_OF_TERMINALS_OR_HONORS] - 1);
    }
    if (delta === vs) {
      ft[SEAT_WIND] = 1;
      if (vs !== vp && !deducted && !o.windPungAddsTerminalPung) ft[PUNG_OF_TERMINALS_OR_HONORS] = Math.max(0, ft[PUNG_OF_TERMINALS_OR_HONORS] - 1);
    }
  }

  // wf: {self, lastTile, kong, wall}
  function adjustByWinFlag(wf, ft, o) {
    if (wf.lastTile) ft[LAST_TILE] = 1;
    if (wf.self) {
      ft[SELF_DRAWN] = 1;
      if (wf.wall) { ft[LAST_TILE_DRAW] = 1; ft[SELF_DRAWN] = 0; }
      if (wf.kong) {
        ft[OUT_WITH_REPLACEMENT_TILE] = 1; ft[SELF_DRAWN] = 0;
        if (wf.wall && !o.lastTileDrawPlusReplacement) ft[LAST_TILE_DRAW] = 0;
      }
    } else {
      if (wf.wall) ft[LAST_TILE_CLAIM] = 1;
      if (wf.kong) { ft[ROBBING_THE_KONG] = 1; ft[LAST_TILE] = 0; }
    }
  }

  function adjustByWinFlag4Special(wf, ft, o) {
    adjustByWinFlag(wf, ft, o);
    // D4: nelle forme speciali (tutte nascoste) l'autopescata puo' valere "Tutto nascosto" (4) invece di 1
    if (wf.self && o.fullyConcealedWithSpecials === 'sum') { ft[FULLY_CONCEALED_HAND] = 1; ft[SELF_DRAWN] = 0; }
  }

  // ===================================================================================================
  // 7. Gruppi della scomposizione: fan di una lettura "4 combinazioni + coppia"
  // ===================================================================================================
  function calcolaRegolare(packs, fixedTab, standingTab, uniq, ctx, uniqueWaiting, o) {
    var ft = nuovaTab();
    var chows = [], pungs = [], pair = null, cpc = 0, mk = 0, ck = 0, i;
    for (i = 0; i < 5; i++) {
      var p = packs[i];
      if (p.tp === 1) chows.push(p);
      else if (p.tp === 2) { pungs.push(p); if (!p.mel) cpc++; }
      else if (p.tp === 3) { pungs.push(p); if (p.mel) mk++; else ck++; }
      else pair = p;
    }
    if (!pair || chows.length + pungs.length !== 4) return ft;
    var win = ctx.win, wf = ctx.wf, fixedCnt = ctx.fixedCnt;

    adjustByWinFlag(wf, ft, o);

    // la tessera vincente presa da uno scarto e che non puo' stare in un chow chiude un pung scoperto
    if (!wf.self) {
      var inChow = chows.some(function (cp) { return !cp.mel && (cp.t - 1 === win || cp.t === win || cp.t + 1 === win); });
      if (!inChow) {
        for (i = 0; i < pungs.length; i++) if (pungs[i].t === win && !pungs[i].mel) cpc--;
      }
    }

    if (pungs.length !== 0) {
      calcKongs(cpc, mk, ck, ft);
      if (pungs.length === 4) {
        if (ft[FOUR_KONGS] === 0 && ft[FOUR_CONCEALED_PUNGS] === 0) ft[ALL_PUNGS] = 1;
      }
      for (i = 0; i < pungs.length; i++) {
        var f = get1PungFan(pungs[i].t);
        if (f) ft[f]++;
      }
    }

    var mid;
    switch (chows.length) {
      case 4:
        if (isThreeSuitedTerminalChows(chows, pair)) { ft[THREE_SUITED_TERMINAL_CHOWS] = 1; break; }
        if (isPureTerminalChows(chows, pair)) { ft[PURE_TERMINAL_CHOWS] = 1; break; }
        mid = chows.map(function (x) { return x.t; }).sort(function (a, b) { return a - b; });
        calc4Chows(mid, ft);
        break;
      case 3:
        mid = chows.map(function (x) { return x.t; }).sort(function (a, b) { return a - b; });
        calc3Chows(mid, ft);
        break;
      case 2:
        calc2ChowsUnordered([chows[0].t, chows[1].t], ft);
        calc2PungsUnordered([pungs[0].t, pungs[1].t], ft);
        break;
      case 1:
        mid = pungs.map(function (x) { return x.t; }).sort(function (a, b) { return a - b; });
        calc3Pungs(mid, ft);
        break;
      default:
        mid = pungs.map(function (x) { return x.t; }).sort(function (a, b) { return a - b; });
        calc4Pungs(mid, ft);
        break;
    }

    adjustBySelfDrawn(packs, fixedCnt, wf.self, ft);
    adjustByPairTile(pair.t, chows.length, ft);
    adjustByPacksTraits(packs, ft);

    var merged = nuovaTabTessere();
    for (i = 0; i < CC_SIZE; i++) merged[i] = standingTab[i] + fixedTab[i];

    adjustBySuits(uniq, ft);
    adjustByTilesTraits(uniq, ft);
    adjustByRankRange(uniq, ft);
    if (ft[QUADRUPLE_CHOW] === 0) adjustByTilesHog(merged, mk + ck, ft);

    if (uniqueWaiting) adjustByWaitingForm(packs.slice(fixedCnt), win, ft);

    finalAdjust(ft, o);

    if (ft[BIG_FOUR_WINDS] === 0) {
      for (i = 0; i < pungs.length; i++) if (isWinds(pungs[i].t)) adjustByWinds(pungs[i].t, ctx.vp, ctx.vs, ft, o);
    }

    var tutti0 = true;
    for (i = 1; i < FAN_N; i++) if (ft[i]) { tutti0 = false; break; }
    if (tutti0) ft[CHICKEN_HAND] = 1;
    return ft;
  }

  // ===================================================================================================
  // 8. Forme speciali: sette coppie, onori e annodate, tredici orfani, scala annodata, nove porte
  // ===================================================================================================
  function isSevenPairs(tab) {
    for (var i = 0; i < 34; i++) if (tab[ALL[i]] & 1) return false;
    return true;
  }

  function isSevenShiftedPairs(tab, suit) {
    if (suit === 4) return false;
    var t3 = suit * 16 + 3;
    if (tab[t3] === 2 && tab[t3 + 1] === 2 && tab[t3 + 2] === 2 && tab[t3 + 3] === 2 && tab[t3 + 4] === 2) {
      if (tab[t3 - 1] === 2) return tab[t3 - 2] === 2 || tab[t3 + 5] === 2;
      return tab[t3 + 5] === 2 && tab[t3 + 6] === 2;
    }
    return false;
  }

  function calcolaSpeciali(ctx, standingTab, uniq, o) {
    var ft = nuovaTab(), win = ctx.win, wf = ctx.wf;
    if (isSevenPairs(standingTab)) {
      var s = suitOf(win);
      if (isSevenShiftedPairs(standingTab, s)) {
        ft[SEVEN_SHIFTED_PAIRS] = 1;
        if (standingTab[s * 16 + 1] === 0 && standingTab[s * 16 + 9] === 0) ft[ALL_SIMPLES] = 1;
        adjustByWinFlag4Special(wf, ft, o);
        return { tab: ft, lettura: 'sette coppie consecutive' };
      }
      ft[SEVEN_PAIRS] = 1;
      adjustBySuits(uniq, ft);
      adjustByTilesTraits(uniq, ft);
      adjustByRankRange(uniq, ft);
      adjustByTilesHog(standingTab, 0, ft);
      if (ft[TILE_HOG] && ((o.sevenPairsTileHog === 'mai') ||
          (o.sevenPairsTileHog === 'tranneVerdeTerminali' && (ft[ALL_GREEN] || ft[ALL_TERMINALS])))) ft[TILE_HOG] = 0;
      adjustByWinFlag4Special(wf, ft, o);
      finalAdjust(ft, o);
      return { tab: ft, lettura: 'sette coppie' };
    }
    // onori minori / maggiori e tessere annodate: 14 tessere diverse
    if (uniq.length === 14) {
      var numbered = uniq.filter(isNumQ), honors = uniq.filter(isHonor);
      var nn = numbered.length;
      if (nn >= 7 && nn <= 9) {
        var inSeq = STD_KNIT.some(function (seq) { return numbered.every(function (t) { return seq.indexOf(t) >= 0; }); });
        if (inSeq) {
          if (nn === 7 && honors.length === 7) {
            ft[GREATER_HONORS_AND_KNITTED_TILES] = 1;
            adjustByWinFlag4Special(wf, ft, o);
            return { tab: ft, lettura: 'onori maggiori e tessere annodate' };
          }
          ft[LESSER_HONORS_AND_KNITTED_TILES] = 1;
          if (nn === 9) ft[KNITTED_STRAIGHT] = 1;
          adjustByWinFlag4Special(wf, ft, o);
          return { tab: ft, lettura: 'onori minori e tessere annodate' };
        }
      }
    }
    // tredici orfani
    if (uniq.length === 13 && STD_ORPHANS.every(function (t, i) { return uniq[i] === t; })) {
      ft[THIRTEEN_ORPHANS] = 1;
      adjustByWinFlag4Special(wf, ft, o);
      return { tab: ft, lettura: 'tredici orfani' };
    }
    return null;
  }

  // Nove porte: la mano senza la vincente era 1112345678999 in un seme e la vincente e' la 14a
  function calcolaNoveporte(ctx, standingTab, o) {
    var win = ctx.win, s = suitOf(win), r = rankOf(win), ft = nuovaTab(), i;
    if (s === 4) return null;
    function n(rank) { return standingTab[s * 16 + rank]; }
    function tuttiUno(da, a) { for (var q = da; q <= a; q++) if (n(q) !== 1) return false; return true; }
    if (r === 1) {
      if (n(1) !== 4 || n(9) !== 3 || !tuttiUno(2, 8)) return null;
    } else if (r === 9) {
      if (n(9) !== 4 || n(1) !== 3 || !tuttiUno(2, 8)) return null;
    } else {
      if (n(r) !== 2 || n(1) !== 3 || n(9) !== 3) return null;
      for (i = 2; i <= 8; i++) if (i !== r && n(i) !== 1) return null;
    }
    ft[NINE_GATES] = 1;
    if (o.nineGatesExtras === 'cal') {
      switch (r) {
        case 1: case 9: ft[PURE_STRAIGHT] = 1; ft[TILE_HOG] = 1; break;
        // niente "Pung di terminali" (W06 fan 4 e errata WMO 2007): corretto il 18/12/2026 dopo la revisione indipendente
        case 2: case 8: ft[TWO_CONCEALED_PUNGS] = 1; ft[SHORT_STRAIGHT] = 1; break;
        case 5: ft[TWO_CONCEALED_PUNGS] = 1; break;
        default: ft[SHORT_STRAIGHT] = 1; break;
      }
    }
    adjustByWinFlag4Special(ctx.wf, ft, o);
    return { tab: ft, lettura: 'nove porte' };
  }

  // Scala annodata + 1 combinazione + coppia (组合龙). rd = lettura 'annodata' del motore.
  function calcolaAnnodata(rd, fixedPacks, fixedTab, standingTab, ctx, o) {
    var ft = nuovaTab(), win = ctx.win, wf = ctx.wf, k = fixedPacks.length;
    var seq = rd.annodate.map(toCc);                       // le 9 tessere annodate
    var restTab = new Int16Array(standingTab);
    seq.forEach(function (t) { restTab[t]--; });
    var involved, pair = pk(4, toCc(rd.coppia), false);
    if (k === 1) {
      involved = fixedPacks[0];
    } else {
      var comb = rd.combinazioni[0];
      involved = comb.tipo === 'chow' ? pk(1, toCc(comb.t + 1), false) : pk(2, toCc(comb.t), false);
    }
    var pairTile = pair.t;
    ft[KNITTED_STRAIGHT] = 1;
    if (involved.tp === 1) {
      if (isNumQ(pairTile)) ft[ALL_CHOWS] = 1;
      if (fixedTab[pairTile] + standingTab[pairTile] === 4) ft[TILE_HOG] = 1;
    } else {
      var it = involved.t;
      if (isHonor(it)) {
        if (isWinds(it)) {
          ft[PUNG_OF_TERMINALS_OR_HONORS] = 1;
          adjustByWinds(it, ctx.vp, ctx.vs, ft, o);
          if (isDragons(pairTile)) ft[ALL_TYPES] = 1;
        } else {
          ft[DRAGON_PUNG] = 1;
          if (isWinds(pairTile)) ft[ALL_TYPES] = 1;
        }
      } else {
        if (isTerm(it)) ft[PUNG_OF_TERMINALS_OR_HONORS] = 1;
        if (!isHonor(pairTile)) ft[NO_HONORS] = 1;
        if (involved.tp !== 3 && fixedTab[it] + standingTab[it] === 4) ft[TILE_HOG] = 1;
      }
    }
    adjustByWinFlag(wf, ft, o);
    if (involved.mel) {
      if (involved.tp === 3) ft[MELDED_KONG] = 1;
    } else {
      if (involved.tp === 3) ft[CONCEALED_KONG] = 1;
      if (wf.self) { ft[FULLY_CONCEALED_HAND] = 1; ft[SELF_DRAWN] = 0; }
      else ft[CONCEALED_HAND] = 1;
    }
    // attese: la scala annodata con attese sul corpo (D12) oppure solo su quarta combinazione e coppia
    var inBody = seq.indexOf(win) >= 0;
    var rest5 = new Int8Array(34);                         // 5 tessere (combinazione + coppia) o 2 (coppia) in indici motore
    for (var q2 = 0; q2 < CC_SIZE; q2++) if (restTab[q2] > 0) rest5[fromCc(q2)] = restTab[q2];
    var attesaSuResto = false;
    if (k === 0 && restTab[win] > 0) {
      attesaSuResto = attesaUnica(rest5, fromCc(win), 3, o, ctx.copie);
      if (attesaSuResto) {
        var cp = involved.tp === 1 || involved.tp === 2 ? [involved, pair] : [pair];
        adjustByWaitingForm(cp, win, ft);
      }
    }
    if (k === 1) {
      if (!inBody) ft[SINGLE_WAIT] = 1;
      else if (o.knittedStraightWaits && standingTab[win] === 3) ft[SINGLE_WAIT] = 1;
    } else if (!o.knittedStraightWaits && inBody) {
      // D12 (ricerca): nessuna attesa se la vincente puo' essere letta come parte del corpo annodato
      ft[EDGE_WAIT] = 0; ft[CLOSED_WAIT] = 0; ft[SINGLE_WAIT] = 0;
    }
    finalAdjust(ft, o);
    return { tab: ft, lettura: 'scala annodata' };
  }

  // ===================================================================================================
  // 9. Calcolo completo
  // ===================================================================================================
  function sommaTab(ft, o) {
    var s = 0;
    for (var i = 1; i < FAN_N; i++) if (ft[i] && i !== FLOWER_TILES) s += valoreFan(i, o) * ft[i];
    return s;
  }

  function descrivi(packs) {
    return packs.map(function (p) {
      var id = fromCc(p.t);
      if (p.tp === 1) return T.formatta([id - 1, id, id + 1]);
      var n = p.tp === 2 ? 3 : (p.tp === 3 ? 4 : 2), v = [];
      for (var i = 0; i < n; i++) v.push(id);
      return (p.tp === 3 ? '[' : '') + T.formatta(v) + (p.tp === 3 ? ']' : '');
    }).join(' ');
  }

  function tesseraId(x) {
    var id = T.id(x);
    if (id < 0 || id > 33) throw new Error('Tessera vincente non valida: ' + x);
    return id;
  }

  function normalizza(inp) {
    var nasc, comb, nFiori = 0, win = tesseraId(inp.tessera), i;
    if (typeof inp.mano === 'string' || (inp.mano && inp.mano.nascoste)) {
      var pm = typeof inp.mano === 'string' ? M.parse(inp.mano) : inp.mano;
      nasc = new Int8Array(pm.nascoste); nasc[win]++;
      comb = pm.combinazioni; nFiori = pm.fiori ? pm.fiori.length : 0;
    } else {
      nasc = typeof inp.nascoste === 'string' ? T.contatori(inp.nascoste) : new Int8Array(inp.nascoste);
      comb = inp.combinazioni || [];
    }
    if (inp.fiori !== undefined) nFiori = typeof inp.fiori === 'number' ? inp.fiori : inp.fiori.length;
    var k = comb.length, tot = 0;
    for (i = 0; i < 34; i++) tot += nasc[i];
    return { nasc: nasc, comb: comb, win: win, fiori: nFiori, k: k, tot: tot };
  }

  /**
   * Punteggio di una mano vincente. Vedi l'intestazione per i campi. Restituisce sempre un oggetto:
   * valido=false (errore: 'conteggio'|'quattro'|'nonCompleta') se non e' una mano completa.
   */
  function calcola(input, opzioni) {
    var o = risolviOpzioni(opzioni);
    var inp = normalizza(input), k = inp.k, i;
    var res = { valido: false, puoVincere: false, errore: null, puntiBase: 0, fiori: inp.fiori, totale: 0, fan: [], lettura: null, spiegazione: '', opzioni: o.profilo };
    var tsumo = input.modo === 'tsumo';
    if (input.modo !== 'tsumo' && input.modo !== 'ron') throw new Error("modo deve essere 'tsumo' o 'ron'");
    if (inp.tot !== 14 - 3 * k || k > 4) { res.errore = 'conteggio'; res.spiegazione = 'La mano non ha il numero giusto di tessere.'; return res; }

    // tabelle (codici interni)
    var standingTab = nuovaTabTessere(), fixedTab = nuovaTabTessere();
    for (i = 0; i < 34; i++) if (inp.nasc[i]) standingTab[toCc(i)] = inp.nasc[i];
    var fixedPacks = inp.comb.map(function (m) {
      var mel = m.stato !== 'nascosto';
      if (m.tipo === 'chow') return pk(1, toCc(m.t + 1), true);
      return pk(m.tipo === 'kong' ? 3 : 2, toCc(m.t), mel);
    });
    mapPacks(fixedPacks, fixedTab);
    var copieMano = new Int8Array(34);                      // D16: tutte le tessere in mano (nascoste + combinazioni), indici motore
    for (i = 0; i < 34; i++) copieMano[i] = inp.nasc[i];
    inp.comb.forEach(function (m) {
      if (m.tipo === 'chow') { copieMano[m.t]++; copieMano[m.t + 1]++; copieMano[m.t + 2]++; }
      else copieMano[m.t] += (m.tipo === 'kong' ? 4 : 3);
    });
    var uniq = [];
    for (i = 0; i < 34; i++) {
      var tc = ALL[i];
      if (standingTab[tc] + fixedTab[tc] > 4) { res.errore = 'quattro'; res.spiegazione = 'Una tessera compare piu\' di 4 volte.'; return res; }
      if (standingTab[tc] || fixedTab[tc]) uniq.push(tc);
    }
    var win = toCc(inp.win);
    if (!standingTab[win]) { res.errore = 'nonCompleta'; res.spiegazione = 'La tessera vincente non e\' nella mano.'; return res; }

    // bandiere di vittoria con le correzioni del calcolatore
    var lastTile = false;
    if (input.ultimaCopia !== undefined) lastTile = !!input.ultimaCopia;
    else if (input.copieVisibili !== undefined) {
      var vis = input.copieVisibili + (o.lastTileCountsOwnHand ? standingTab[win] - 1 : 0);
      lastTile = vis >= 3;
    }
    if (!o.lastTileCountsOwnHand && standingTab[win] !== 1) lastTile = false;
    if (fixedTab[win] === 3) lastTile = true;
    var kong = false;
    if (tsumo) kong = !!input.rimpiazzoKong && fixedPacks.some(function (p) { return p.tp === 3; });
    else kong = !!input.rubaKong && fixedTab[win] === 0 && standingTab[win] === 1;
    var wf = { self: tsumo, lastTile: lastTile, kong: kong, wall: !!input.ultimaTessera };
    var ctx = { win: win, wf: wf, vp: input.ventoPrevalente | 0, vs: input.ventoPosto | 0, fixedCnt: k, copie: copieMano };

    var best = null, bestVal = 0;

    function prova(r) {
      var v = sommaTab(r.tab, o);
      if (v > bestVal) { bestVal = v; best = r; }
      return v;
    }

    if (k === 0) {
      var sp = calcolaSpeciali(ctx, standingTab, uniq, o);
      if (sp) prova(sp);
    }
    if (!best && k <= 1) {
      var rd = M.scomponi(inp.nasc, { profilo: 'mcr', scoperte: k }).filter(function (d) { return d.forma === 'annodata'; });
      for (i = 0; i < rd.length; i++) prova(calcolaAnnodata(rd[i], fixedPacks, fixedTab, standingTab, ctx, o));
    }
    if (!best && k === 0) {
      var ng = calcolaNoveporte(ctx, standingTab, o);
      if (ng) prova(ng);
    }

    // lettura in 4 combinazioni + coppia (anche per le sette coppie: un'altra lettura puo' valere di piu')
    if (!best || best.tab[SEVEN_PAIRS] === 1) {
      var uw = attesaUnica(inp.nasc, inp.win, k, o, copieMano);
      var divs = M.scomponi(inp.nasc, { profilo: 'mcr', scoperte: k, settecoppie: false, orfani: false, annodate: false })
        .filter(function (d) { return d.forma === 'base'; });
      var sette = !!(best && best.tab[SEVEN_PAIRS] === 1);
      var scelto = null, maxv = best ? bestVal : 0;
      for (i = 0; i < divs.length; i++) {
        var d = divs[i], cp = [];
        d.combinazioni.forEach(function (c) { cp.push(c.tipo === 'chow' ? pk(1, toCc(c.t + 1), false) : pk(2, toCc(c.t), false)); });
        cp.sort(function (a, b) { return (a.tp * 256 + a.t) - (b.tp * 256 + b.t); });
        var packs = fixedPacks.concat(cp, [pk(4, toCc(d.coppia), false)]);
        var tab = calcolaRegolare(packs, fixedTab, standingTab, uniq, ctx, uw, o);
        var v = sommaTab(tab, o);
        if (v > maxv) { maxv = v; scelto = { tab: tab, lettura: descrivi(packs) }; }
        else if (v === maxv && (tab[PURE_TRIPLE_CHOW] === 1 || sette || tab[TRIPLE_PUNG])) {
          scelto = { tab: tab, lettura: descrivi(packs) };
        }
      }
      if (scelto) { best = scelto; bestVal = sommaTab(scelto.tab, o); }
    }

    if (!best || bestVal === 0) { res.errore = 'nonCompleta'; res.spiegazione = 'La mano non e\' completa.'; return res; }

    // risultato
    res.valido = true;
    res.lettura = best.lettura;
    res.puntiBase = bestVal;
    res.puoVincere = bestVal >= 8;
    res.totale = bestVal + inp.fiori;
    var ft = best.tab;
    for (i = 1; i < FAN_N; i++) {
      if (!ft[i] || i === FLOWER_TILES) continue;
      var f = FAN[i], val = valoreFan(i, o);
      res.fan.push({ n: i, cn: f.cn, pinyin: f.pinyin, en: f.en, it: f.it, valore: val, volte: ft[i], punti: val * ft[i] });
    }
    res.fan.sort(function (a, b) { return (b.punti - a.punti) || (a.n - b.n); });
    res.tabella = ft;
    res.spiegazione = spiega(res, inp, o);
    return res;
  }

  // ===================================================================================================
  // 10. Spiegazione in italiano
  // ===================================================================================================
  function spiega(r, inp, o) {
    var righe = [];
    if (!r.valido) return r.spiegazione;
    righe.push('Lettura: ' + r.lettura + '.');
    r.fan.forEach(function (f) {
      righe.push(f.it + ' (' + f.pinyin + ', "' + f.en + '"): ' + f.valore + (f.volte > 1 ? ' x ' + f.volte + ' = ' + f.punti : '') + (f.volte === 1 ? '' : '') + ' punti.');
    });
    righe.push('Totale senza fiori: ' + r.puntiBase + ' punti.');
    if (r.puntiBase < 8) righe.push('Sotto la soglia di 8 punti (i fiori non contano per la soglia): non si puo\' vincere.');
    if (r.fiori > 0) righe.push('Fiori: ' + r.fiori + ' x 1 = ' + r.fiori + ' punti.');
    righe.push('Totale della mano: ' + r.totale + ' punti.');
    return righe.join('\n');
  }

  // ===================================================================================================
  // 11. Comodita': da stringa, dal tavolo, ganci, pagamenti
  // ===================================================================================================
  /** daStringa('[123m<] 234m 34m 789m 77z', '5m', {modo:'ron', ventoPosto:1}, 'ricerca'): la mano e' SENZA la tessera vincente. */
  function daStringa(mano, tessera, extra, opzioni) {
    var inp = { mano: mano, tessera: tessera, modo: 'ron', ventoPosto: 0, ventoPrevalente: 0 };
    if (extra) for (var k in extra) inp[k] = extra[k];
    return calcola(inp, opzioni);
  }

  /** Input di calcola() a partire da un tavolo e dal contesto di vittoria (t.contesto(g, modo, tessera)). */
  function daTavolo(tavolo, g, ctx) {
    var p = tavolo.g[g], c = new Int8Array(p.mano), t = ctx.tessera, tsumo = ctx.modo === 'tsumo';
    if (!tsumo) c[t]++;
    var vis = tavolo.visibili ? tavolo.visibili(g) : null;
    var altre = vis ? vis[t] - (!tsumo && !ctx.rubaKong ? 1 : 0) : 0;
    return {
      nascoste: c, combinazioni: ctx.combinazioni || p.combinazioni, tessera: t, modo: ctx.modo,
      ventoPosto: ctx.ventoPosto, ventoPrevalente: ctx.ventoPrevalente,
      fiori: ctx.fiori ? ctx.fiori.length : 0,
      ultimaTessera: tsumo ? !!ctx.ultimaTessera : !!ctx.ultimoScarto,
      rimpiazzoKong: !!ctx.rimpiazzoKong, rubaKong: !!ctx.rubaKong,
      copieVisibili: Math.max(0, altre)
    };
  }

  /** Ganci per MJ.tavolo.regole('mcr', ganci()): puoVincere = forma completa e almeno 8 punti senza fiori. */
  function ganci(opzioni) {
    var o = risolviOpzioni(opzioni);
    return {
      puoVincere: function (tavolo, g, ctx) { return calcola(daTavolo(tavolo, g, ctx), o).puoVincere; },
      valoreVittoria: function (tavolo, g, ctx) { var r = calcola(daTavolo(tavolo, g, ctx), o); return r.valido ? r.totale : 0; }
    };
  }

  /** Punteggio della vittoria in t.risultato (un solo vincitore nel MCR). Ritorna null se la mano e' pareggiata. */
  function dalRisultato(tavolo, opzioni) {
    var r = tavolo.risultato;
    if (!r || (r.tipo !== 'tsumo' && r.tipo !== 'ron') || !r.vincitori || !r.vincitori.length) return null;
    var v = r.vincitori[0], c = v.contesto;
    var ris = calcola(daTavolo(tavolo, v.g, c), opzioni);
    return {
      giocatore: v.g, modo: r.tipo, da: r.da, punteggio: ris,
      saldi: ris.valido ? pagamenti({ modo: r.tipo, vincitore: v.g, da: r.da, punti: ris.totale }) : [0, 0, 0, 0]
    };
  }

  /**
   * Pagamenti (ricerca 6.5): punti base 8 piu' i punti della mano P (fan + fiori).
   * tsumo: ogni avversario paga 8+P. ron: chi ha scartato paga 8+P, gli altri due 8. Somma dei saldi = 0.
   * Per il kong rubato 'da' e' chi ha fatto il kong.
   */
  function pagamenti(p) {
    var s = [0, 0, 0, 0], P = p.punti, i;
    if (p.modo === 'tsumo') {
      for (i = 0; i < 4; i++) if (i !== p.vincitore) { s[i] = -(8 + P); s[p.vincitore] += 8 + P; }
    } else {
      for (i = 0; i < 4; i++) {
        if (i === p.vincitore) continue;
        var q = (i === p.da) ? 8 + P : 8;
        s[i] = -q; s[p.vincitore] += q;
      }
    }
    return s;
  }

  /** Penalita' (4.6): 'sottoSoglia' = 10 a testa agli altri tre; 'errato' = 20 a testa. Saldi dei 4 posti. */
  function penalita(tipo, giocatore) {
    var q = tipo === 'sottoSoglia' ? 10 : (tipo === 'errato' ? 20 : 0), s = [0, 0, 0, 0];
    for (var i = 0; i < 4; i++) if (i !== giocatore) { s[i] = q; s[giocatore] -= q; }
    return s;
  }

  /** Regole per MJ.tavolo.nuovo(): preset 'mcr' con i ganci del punteggio collegati. */
  function regole(modifiche, opzioni) {
    var m = ganci(opzioni);
    if (modifiche) for (var k in modifiche) m[k] = modifiche[k];
    return MJ.tavolo.regole('mcr', m);
  }

  MJ.punti.mcr = {
    FAN: FAN, PROFILI: PROFILI, opzioni: risolviOpzioni,
    calcola: calcola, daStringa: daStringa, daTavolo: daTavolo, ganci: ganci, regole: regole, dalRisultato: dalRisultato,
    pagamenti: pagamenti, penalita: penalita, spiega: spiega, attesaUnica: attesaUnica,
    SOGLIA: 8, valoreFan: valoreFan
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
