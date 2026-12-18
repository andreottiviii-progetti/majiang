/* Majiang - punteggio di Hong Kong (profilo "Casa HK", con interruttori V01-V31 di ricerca/hongkong.md).
 *
 * Definisce solo MJ.punti.hongkong. Richiede tessere.js e mano.js (tavolo.js solo per regolePerTavolo).
 * Script classico, funziona da file://.
 *
 * INTERFACCIA
 *   opzioni(x)                 x = undefined | 'casa' | 'hkma' | oggetto di modifiche  ->  opzioni complete
 *   VARIANTI                   elenco V01-V31 per la schermata delle impostazioni
 *   applicaVariante(o, id, v)  nuove opzioni con la variante cambiata
 *   calcola(ingresso, o)       faan di una mano (lettura migliore, esclusioni, fiori, limiti, minimo, tetto)
 *   valore(faan, o)            valore in tabella (punti) di un totale di faan
 *   pagamenti(esito, o)        4 variazioni di punti a somma zero
 *   penalitaFalsa(g, o)        vittoria falsa (詐糊)
 *   vittoriaFiori(fiori, o)    7 o 8 fiori: vittoria immediata
 *   spiega(calcolo, o)         testo italiano
 *   ingressoDaVincitore(t, v)  ingresso di calcola() dal risultato di un tavolo (t.risultato.vincitori[i])
 *   risolvi(t, o)              dal tavolo finito: faan, responsabilita', pagamenti, testo
 *   collega(regoleTavolo, o)   aggancia regole.puoVincere / regole.valoreVittoria del motore
 *   regolePerTavolo(o)         regole del motore gia' pronte (tessere, acqua passata, sette coppie, ganci)
 *
 * INGRESSO di calcola():
 *   { nascoste: Int8Array(34) (tessere nascoste con la tessera vincente, 14-3k),
 *     combinazioni: [{tipo:'chow'|'pung'|'kong', t, stato:'scoperto'|'nascosto'|'aggiunto', daG?, da?, ordine?}] (k),
 *     fiori: [id 34-41], tessera: id vincente,
 *     modo: 'tsumo' | 'ron' | 'rob' (rob = kong rubato; anche rubaKong:'aggiunto'|'nascosto'),
 *     ventoPosto: 0-3, ventoPrevalente: 0-3, mazziere: bool,
 *     ultimaPesca, ultimoScarto, rimpiazzoKong, rimpiazzoFiore, kongConsecutivo,   (come in t.contesto + log)
 *     cielo, terra, uomo }                                                          (天糊, 地糊, 人糊)
 *
 * FIORI: nel motore f1-f4 sono le stagioni (春夏秋冬) e f5-f8 i fiori (梅蘭菊竹), come sul set vero. Il posto di ogni
 * fiore e' il numero 1-4 del suo gruppo (tabella POSTO_FIORE = T.postoFiore): 1 Est, 2 Sud, 3 Ovest, 4 Nord,
 * quindi 梅 Est, 蘭 Sud, 菊 Ovest, 竹 Nord.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  MJ.punti = MJ.punti || {};
  var T = MJ.tessere, M = MJ.mano;

  // ------------------------------------------------------------------ nomi (cantonese, jyutping, italiano)
  var NOMI = {
    F01: ['平糊', 'ping4 wu4', 'Mano liscia (tutte sequenze)'],
    F02: ['對對糊', 'deoi3 deoi3 wu4', 'Tutti tris'],
    F03: ['混一色', 'wan6 jat1 sik1', 'Un seme più onori'],
    F04: ['清一色', 'cing1 jat1 sik1', 'Un solo seme'],
    F05: ['花么九', 'faa1 jiu1 gau2', 'Solo terminali e onori'],
    F06: ['小三元', 'siu2 saam1 jyun4', 'Piccoli tre draghi'],
    F07: ['大三元', 'daai6 saam1 jyun4', 'Grandi tre draghi'],
    F08: ['小四喜', 'siu2 sei3 hei2', 'Piccoli quattro venti'],
    F09: ['番牌', 'faan1 paai4', 'Tris di drago'],
    F10: ['門風', 'mun4 fung1', 'Tris del vento di posto'],
    F11: ['圈風', 'hyun1 fung1', 'Tris del vento prevalente'],
    F12: ['自摸', 'zi6 mo1', 'Vittoria con pesca'],
    F13: ['門前清', 'mun4 cin4 cing1', 'Mano chiusa'],
    F14: ['搶槓', 'coeng2 gong3', 'Kong rubato'],
    F15: ['槓上開花', 'gong3 soeng6 hoi1 faa1', 'Vittoria sul rimpiazzo di un kong'],
    F16: ['花上自摸', 'faa1 soeng6 zi6 mo1', 'Vittoria sul rimpiazzo di un fiore'],
    F17: ['海底撈月', 'hoi2 dai2 lou1 jyut6', 'Pesca dell\'ultima tessera del muro'],
    F18: ['河底撈魚', 'ho4 dai2 lou1 jyu4', 'Vittoria sull\'ultimo scarto'],
    F19: ['槓上槓自摸', 'gong3 soeng6 gong3 zi6 mo1', 'Kong dopo kong'],
    F20: ['無花', 'mou4 faa1', 'Nessun fiore'],
    F21: ['正花', 'zing3 faa1', 'Fiore del proprio posto'],
    F22: ['一台花', 'jat1 toi4 faa1', 'Serie completa di fiori o di stagioni'],
    F23: ['花糊', 'faa1 wu4', 'Sette fiori'],
    F24: ['大花糊', 'daai6 faa1 wu4', 'Otto fiori'],
    SC:  ['七對子', 'cat1 deoi3 zi2', 'Sette coppie'],
    L01: ['字一色', 'zi6 jat1 sik1', 'Tutti onori'],
    L02: ['清么九', 'cing1 jiu1 gau2', 'Tutti terminali'],
    L03: ['九子連環', 'gau2 zi2 lin4 waan4', 'Nove porte'],
    L04: ['十三么', 'sap6 saam1 jiu1', 'Tredici orfani'],
    L05: ['大四喜', 'daai6 sei3 hei2', 'Grandi quattro venti'],
    L06: ['十八羅漢', 'sap6 baat3 lo4 hon3', 'Quattro kong'],
    L07: ['坎坎糊', 'ham2 ham2 wu4', 'Quattro tris nascosti'],
    L08: ['天糊', 'tin1 wu4', 'Mano del cielo'],
    L09: ['地糊', 'dei6 wu4', 'Mano della terra'],
    L10: ['人糊', 'jan4 wu4', 'Mano dell\'uomo'],
    EXTRA: ['莊家', 'zong1 gaa1', 'Extra del mazziere']
  };
  var LIVELLO13 = { L04: 1, L05: 1, L06: 1, L08: 1, L09: 1, L10: 1 }; // gli altri limiti valgono 10 (con tetto 13)
  var FAAN_FIORI = { F20: 1, F21: 1, F22: 1 };

  // Posto (0 Est ... 3 Nord) di ogni fiore, dall'identita' della tessera (ids del motore, tessere.js):
  // 34 春 35 夏 36 秋 37 冬 (Est Sud Ovest Nord); 38 梅 39 蘭 40 菊 41 竹 (Est Sud Ovest Nord): il numero 1-4 di ogni gruppo.
  var POSTO_FIORE = { 34: 0, 35: 1, 36: 2, 37: 3, 38: 0, 39: 1, 40: 2, 41: 3 };
  var STAGIONI = [34, 35, 36, 37], FIORI_VERI = [38, 39, 40, 41];

  // ------------------------------------------------------------------ opzioni e varianti
  function baseCasa() {
    return {
      nome: 'Casa HK',
      tessere: 144,               // V01 144 con fiori | 136 senza
      minimo: 3,                  // V02
      tetto: 10,                  // V03
      tabella: 'semi',            // V04 'semi' (半辣上) | 'piccante' (辣辣上)
      scarto: 'tutto',            // V05 'tutto' (全銃) | 'meta' (半銃)
      fioriPerMinimo: true,       // V07
      chiusaConFiori: true,       // V08
      kongToglieChiusa: true,     // V09
      limiti: 'livelli',          // V10 'livelli' (10 e 13 se il tetto e' 13) | 'tetto' (tutti valgono il tetto)
      valori: {                   // V11-V15 e valori standard; 'limite' dove ammesso
        F01: 1, F02: 3, F03: 3, F04: 7, F05: 1, F06: 5, F07: 8, F08: 6, F09: 1, F10: 1, F11: 1,
        F12: 1, F13: 1, F14: 1, F15: 1, F16: 1, F17: 1, F18: 1, F19: 8,
        F20: 1, F21: 1, F22: 2, F23: 3, F24: 8, SC: 4, L07: 'limite'
      },
      settecoppie: false,         // V16
      coppiaPinghu: 'qualsiasi',  // V17 'qualsiasi' | 'senzaValore' | 'senzaValoreDueLati'
      maniFiori: 'attive',        // V18 'attive' | 'spente' | 'ottoLimite'
      ultimaTessera: 'pesca',     // V19 'pesca' | 'pescaEScarto'
      fioreRimpiazzo: true,       // V20
      acquaPassata: true,         // V21
      acquaPassataPung: true,     // V21b chi rifiuta un pung/kong non puo' richiamarlo fino alla sua pesca (S3, S4, S9); l'HKMA (S1) lo permette
      vittorieMultiple: 'tutte',  // V22 'tutte' | 'primo'
      mazziereNulla: 'resta',     // V23 'resta' | 'passa'
      extraMazziere: false,       // V24 +1 faan se vince il mazziere
      responsabilita: ['R1', 'R2', 'R3'], // V25
      kuikae: true,               // V26
      penalitaFalsa: 'ciascuno',  // V27 'ciascuno' | 'hkma'
      giri: 1,                    // V28
      puntiIniziali: 1000,        // V29
      manoUomo: 'spenta',         // V30 'spenta' | 'limite' | numero di faan
      scala: 'auto'               // moltiplicatore dei punti: 1, 4 oppure 'auto' (4 se il minimo e' sotto 3)
    };
  }
  function copia(x) { return JSON.parse(JSON.stringify(x)); }

  var PROFILI = {
    casa: {},
    hkma: { // regolamento di torneo HKMA (S1), 136 tessere, scala x4
      nome: 'HKMA (torneo)', tessere: 136, valori: { F08: 'limite', F19: 'limite' },
      mazziereNulla: 'passa', responsabilita: ['R1', 'R2'], penalitaFalsa: 'hkma', acquaPassataPung: false,   // S1: dopo aver rifiutato si puo' ancora fare pung (ricerca/hongkong.md V21, 3.6)
      scala: 4, puntiIniziali: 4000
    }
  };

  /** Opzioni complete. x: nome di un profilo ('casa', 'hkma'), oggetto di modifiche (anche con 'profilo'), o gia' completo. */
  function opzioni(x) {
    if (x && x._pronto) return x;
    var nomeProf = 'casa', mod = {};
    if (typeof x === 'string') nomeProf = x;
    else if (x) { mod = x; if (x.profilo) nomeProf = x.profilo; }
    if (!PROFILI[nomeProf]) throw new Error('Profilo Hong Kong sconosciuto: ' + nomeProf);
    var o = baseCasa();
    [PROFILI[nomeProf], mod].forEach(function (src) {
      for (var k in src) {
        if (k === 'profilo') continue;
        if (k === 'valori') { for (var v in src.valori) o.valori[v] = src.valori[v]; }
        else if (src[k] instanceof Array) o[k] = src[k].slice();
        else o[k] = src[k];
      }
    });
    o.fiori = o.tessere === 144;
    o._pronto = true;
    return o;
  }

  // Elenco delle varianti per la schermata delle impostazioni: chiave = proprieta' di opzioni (o 'valori.X').
  var VARIANTI = [
    { id: 'V01', titolo: 'Tessere', chiave: 'tessere', predefinito: 144, scelte: [[144, '144, con fiori e stagioni'], [136, '136, senza fiori']] },
    { id: 'V02', titolo: 'Faan minimi per vincere', chiave: 'minimo', predefinito: 3, scelte: [[3, '3'], [0, 'nessun minimo'], [1, '1'], [2, '2'], [5, '5']] },
    { id: 'V03', titolo: 'Tetto (massimo di faan)', chiave: 'tetto', predefinito: 10, scelte: [[10, '10'], [8, '8'], [13, '13']] },
    { id: 'V04', titolo: 'Tabella faan-punti', chiave: 'tabella', predefinito: 'semi', scelte: [['semi', 'semi-piccante (半辣上)'], ['piccante', 'piccante (辣辣上)']] },
    { id: 'V05', titolo: 'Chi paga se si vince sullo scarto', chiave: 'scarto', predefinito: 'tutto', scelte: [['tutto', 'chi scarta paga tutto (全銃)'], ['meta', 'chi scarta paga metà (半銃)']] },
    { id: 'V06', titolo: 'Pagamento sulla pesca', fisso: 'ciascuno dei tre avversari paga metà del valore' },
    { id: 'V07', titolo: 'I faan dei fiori contano per il minimo', chiave: 'fioriPerMinimo', predefinito: true, scelte: [[true, 'sì'], [false, 'no']] },
    { id: 'V08', titolo: 'Mano chiusa valida anche con i fiori', chiave: 'chiusaConFiori', predefinito: true, scelte: [[true, 'sì'], [false, 'no']] },
    { id: 'V09', titolo: 'Un kong nascosto toglie la mano chiusa', chiave: 'kongToglieChiusa', predefinito: true, scelte: [[true, 'sì'], [false, 'no']] },
    { id: 'V10', titolo: 'Mani limite', chiave: 'limiti', predefinito: 'livelli', scelte: [['livelli', 'valgono il tetto (a tetto 13: livelli 10 e 13)'], ['tetto', 'sempre il tetto']] },
    { id: 'V11', titolo: 'Piccoli quattro venti', chiave: 'valori.F08', predefinito: 6, scelte: [[6, '6 faan'], ['limite', 'mano limite']] },
    { id: 'V12', titolo: 'Piccoli tre draghi', chiave: 'valori.F06', predefinito: 5, scelte: [[5, '5 faan'], [4, '4 faan'], [3, '3 faan']] },
    { id: 'V13', titolo: 'Tutto un seme', chiave: 'valori.F04', predefinito: 7, scelte: [[7, '7 faan'], [6, '6 faan'], [5, '5 faan'], [4, '4 faan']] },
    { id: 'V14', titolo: 'Kong dopo kong', chiave: 'valori.F19', predefinito: 8, scelte: [[8, '8 faan'], ['limite', 'mano limite'], [6, '6 faan'], [4, '4 faan']] },
    { id: 'V15', titolo: 'Quattro tris nascosti', chiave: 'valori.L07', predefinito: 'limite', scelte: [['limite', 'mano limite'], [8, '8 faan']] },
    { id: 'V16', titolo: 'Sette coppie', chiave: 'settecoppie', predefinito: false, scelte: [[false, 'non ammesse'], [true, 'ammesse (4 faan)']] },
    { id: 'V17', titolo: 'Mano liscia: coppia', chiave: 'coppiaPinghu', predefinito: 'qualsiasi', scelte: [['qualsiasi', 'qualsiasi coppia'], ['senzaValore', 'coppia senza valore'], ['senzaValoreDueLati', 'coppia senza valore e attesa a due lati']] },
    { id: 'V18', titolo: 'Mani dei fiori (7 e 8 fiori)', chiave: 'maniFiori', predefinito: 'attive', scelte: [['attive', 'attive (7 fiori = 3 faan, 8 = 8 faan)'], ['spente', 'spente'], ['ottoLimite', 'solo 8 fiori, mano limite']] },
    { id: 'V19', titolo: 'Ultima tessera', chiave: 'ultimaTessera', predefinito: 'pesca', scelte: [['pesca', 'solo la pesca dell\'ultima tessera'], ['pescaEScarto', 'anche la vittoria sull\'ultimo scarto']] },
    { id: 'V20', titolo: 'Vittoria sul rimpiazzo di un fiore', chiave: 'fioreRimpiazzo', predefinito: true, scelte: [[true, '+1 faan'], [false, 'niente']] },
    { id: 'V21', titolo: 'Acqua passata (過水)', chiave: 'acquaPassata', predefinito: true, scelte: [[true, 'sì'], [false, 'no']] },
    { id: 'V21b', titolo: 'Acqua passata: vale anche per pung e kong', chiave: 'acquaPassataPung', predefinito: true, scelte: [[true, 'sì: chi rifiuta un pung non può rifarlo finché non pesca'], [false, 'no: il pung resta possibile (torneo HKMA)']] },
    { id: 'V22', titolo: 'Più vincitori sullo stesso scarto', chiave: 'vittorieMultiple', predefinito: 'tutte', scelte: [['tutte', 'tutti vincono'], ['primo', 'vince solo il primo']] },
    { id: 'V23', titolo: 'Mano senza vincitore', chiave: 'mazziereNulla', predefinito: 'resta', scelte: [['resta', 'il mazziere resta'], ['passa', 'il mazziere passa']] },
    { id: 'V24', titolo: 'Extra del mazziere', chiave: 'extraMazziere', predefinito: false, scelte: [[false, 'nessuno'], [true, '+1 faan quando vince il mazziere']] },
    { id: 'V25', titolo: 'Responsabilità (包牌)', chiave: 'responsabilita', predefinito: ['R1', 'R2', 'R3'], scelte: [[['R1', 'R2', 'R3'], '12 tessere, tre draghi, kong dopo scarto'], [['R1', 'R2'], '12 tessere e tre draghi'], [[], 'nessuna']] },
    { id: 'V26', titolo: 'Mangia-cambio (食換) vietato', chiave: 'kuikae', predefinito: true, scelte: [[true, 'vietato'], [false, 'libero']] },
    { id: 'V27', titolo: 'Vittoria falsa (詐糊)', chiave: 'penalitaFalsa', predefinito: 'ciascuno', scelte: [['ciascuno', 'paga il tetto a ciascuno'], ['hkma', 'perde il valore del tetto (torneo)']] },
    { id: 'V28', titolo: 'Durata (giri)', chiave: 'giri', predefinito: 1, scelte: [[1, '1 giro'], [2, '2 giri'], [4, '4 giri']] },
    { id: 'V29', titolo: 'Punti iniziali', chiave: 'puntiIniziali', predefinito: 1000, scelte: [[1000, '1000'], [500, '500'], [4000, '4000 (scala ×4)']] },
    { id: 'V30', titolo: 'Mano dell\'uomo (人糊)', chiave: 'manoUomo', predefinito: 'spenta', scelte: [['spenta', 'non attiva'], [3, '3 faan'], ['limite', 'mano limite']] },
    { id: 'V31', titolo: 'Ordine dei turni', fisso: 'antiorario' }
  ];

  function applicaVariante(o, id, valore) {
    o = copia(opzioni(o)); delete o._pronto;
    var v = VARIANTI.filter(function (x) { return x.id === id; })[0];
    if (!v || !v.chiave) throw new Error('Variante non modificabile: ' + id);
    if (v.chiave.indexOf('valori.') === 0) o.valori[v.chiave.slice(7)] = valore;
    else o[v.chiave] = valore;
    return opzioni(o);
  }

  // ------------------------------------------------------------------ tabella faan -> punti
  function tabellaV(faan, o) {
    if (faan < 0) faan = 0;
    if (o.tabella === 'piccante') return Math.pow(2, faan);
    if (faan <= 4) return Math.pow(2, faan);
    if (faan % 2 === 1) return 1.5 * tabellaV(faan - 1, o);       // 5 -> 24, 7 -> 48, 9 -> 96 ...
    return 2 * tabellaV(faan - 2, o);                              // 6 -> 32, 8 -> 64, 10 -> 128 ...
  }
  function scalaDi(o) { return o.scala === 'auto' ? (o.minimo >= 3 ? 1 : 4) : o.scala; }
  /** Valore tabella (punti) di un totale di faan (gia' col tetto). */
  function valore(faan, o) { o = opzioni(o); return tabellaV(faan, o) * scalaDi(o); }

  // ------------------------------------------------------------------ utilita' sulle tessere
  function sem(t) { return t < 27 ? (t / 9) | 0 : 3; }
  function num(t) { return t % 9; }                 // 0-8
  function isTerm(t) { return t < 27 && (num(t) === 0 || num(t) === 8); }
  function isOnore(t) { return t >= 27 && t < 34; }
  function isVento(t) { return t >= 27 && t <= 30; }
  function isDrago(t) { return t >= 31 && t <= 33; }
  function tessereGruppo(g) { return g.tipo === 'chow' ? [g.t, g.t + 1, g.t + 2] : [g.t]; }
  function somma(c) { var s = 0; for (var i = 0; i < c.length; i++) s += c[i]; return s; }

  function daAssoluto(m, j) { // giocatore da cui e' stata presa la combinazione
    if (m.daG !== undefined && m.daG !== null) return m.daG;
    if (m.da === '<') return (j + 3) % 4;
    if (m.da === '^') return (j + 2) % 4;
    if (m.da === '>') return (j + 1) % 4;
    return null;
  }

  // ------------------------------------------------------------------ nove porte
  function novePorte(c, X) {
    // c = 14 tessere tutte nascoste di un solo seme: 1112345678999 + una qualsiasi. Su scarto: le 13 prima devono essere esattamente la forma base.
    var s = -1, i;
    for (i = 0; i < 34; i++) if (c[i]) { if (i >= 27) return false; var q = sem(i); if (s < 0) s = q; else if (q !== s) return false; }
    if (s < 0) return false;
    var base = [3, 1, 1, 1, 1, 1, 1, 1, 3], extra = -1;
    for (i = 0; i < 9; i++) {
      var d = c[s * 9 + i] - base[i];
      if (d < 0) return false;
      if (d > 0) { if (d > 1 || extra >= 0) return false; extra = i; }
    }
    if (extra < 0) return false;
    if (X.tsumo) return true;
    return s * 9 + extra === X.t;     // sullo scarto: la tessera vincente e' proprio quella in piu'
  }

  // ------------------------------------------------------------------ normalizzazione dell'ingresso
  function normalizza(inp, o) {
    var modo = inp.modo === 'tsumo' ? 'tsumo' : ((inp.modo === 'rob' || inp.rubaKong) ? 'rob' : 'ron');
    var X = {
      tsumo: modo === 'tsumo', rob: modo === 'rob', modo: modo, t: inp.tessera,
      posto: inp.ventoPosto | 0, giro: inp.ventoPrevalente | 0,
      fiori: (inp.fiori || []).slice(), mazziere: !!inp.mazziere,
      ultimaPesca: !!inp.ultimaPesca, ultimoScarto: !!inp.ultimoScarto,
      rimpiazzoKong: !!inp.rimpiazzoKong, rimpiazzoFiore: !!inp.rimpiazzoFiore,
      kongConsecutivo: !!inp.kongConsecutivo,
      cielo: !!inp.cielo, terra: !!inp.terra, uomo: !!inp.uomo
    };
    if (!o.fiori) X.fiori = [];
    return X;
  }

  function limiteVoce(id, o, nome) {
    var lv = o.limiti === 'tetto' ? o.tetto : Math.min(LIVELLO13[id] ? 13 : 10, o.tetto);
    return { id: id, faan: lv, limite: true, nota: nome || null };
  }

  function voce(id, faan, nota) {
    var n = NOMI[id] || ['', '', id];
    return { id: id, cant: n[0], jyut: n[1], nome: n[2], faan: faan, nota: nota || null };
  }

  // Voci sulla vittoria (pesca, kong, ultima tessera) e sui fiori, comuni a tutte le forme.
  function vociCondizioni(X, o, forma) {
    var v = [], val = o.valori;
    if (X.tsumo && X.kongConsecutivo && val.F19 !== 'limite') {
      v.push(voce('F19', val.F19));       // include pesca, rimpiazzo, fiore, ultima tessera
    } else {
      if (X.tsumo) v.push(voce('F12', val.F12));
      if (X.rob) v.push(voce('F14', val.F14));
      if (X.tsumo && X.rimpiazzoKong) v.push(voce('F15', val.F15));
      else if (X.tsumo && X.rimpiazzoFiore && o.fioreRimpiazzo) v.push(voce('F16', val.F16));
      if (X.tsumo && X.ultimaPesca) v.push(voce('F17', val.F17));
    }
    if (!X.tsumo && !X.rob && X.ultimoScarto && o.ultimaTessera === 'pescaEScarto') v.push(voce('F18', val.F18));
    return v;
  }
  function vociFiori(X, o) {
    var v = [], val = o.valori, f = X.fiori, i;
    if (!o.fiori) return v;
    if (!f.length) { v.push(voce('F20', val.F20)); return v; }
    var haS = STAGIONI.every(function (t) { return f.indexOf(t) >= 0; });
    var haF = FIORI_VERI.every(function (t) { return f.indexOf(t) >= 0; });
    var inSerie = [];
    if (haS) { v.push(voce('F22', val.F22, 'quattro stagioni')); inSerie = inSerie.concat(STAGIONI); }
    if (haF) { v.push(voce('F22', val.F22, 'quattro fiori')); inSerie = inSerie.concat(FIORI_VERI); }
    for (i = 0; i < f.length; i++) {
      if (inSerie.indexOf(f[i]) >= 0) continue;
      if (POSTO_FIORE[f[i]] === X.posto) v.push(voce('F21', val.F21, T.nome(f[i])));
    }
    return v;
  }

  // ------------------------------------------------------------------ valutazione di una lettura
  // gr: 4 - k gruppi della mano + k combinazioni, ciascuno {tipo, t, aperto, nasc (kong nascosto)}; coppia: tessera
  function valutaBase(gr, coppia, X, o) {
    var val = o.valori, voci = [], i, g;
    var nCh = 0, nKo = 0, nAp = 0, nKoN = 0;
    var semi = [false, false, false], onori = false, tuttiTO = true, tuttiTerm = true;
    var draghi = [], venti = [];
    function tocca(t) {
      if (t < 27) semi[sem(t)] = true; else onori = true;
      if (!(isTerm(t) || isOnore(t))) tuttiTO = false;
      if (!isTerm(t)) tuttiTerm = false;
    }
    for (i = 0; i < gr.length; i++) {
      g = gr[i];
      if (g.tipo === 'chow') nCh++;
      else {
        if (g.tipo === 'kong') { nKo++; if (g.nasc) nKoN++; }
        if (isDrago(g.t)) draghi.push(g.t);
        if (isVento(g.t)) venti.push(g.t);
      }
      if (g.aperto) nAp++;
      tessereGruppo(g).forEach(tocca);
    }
    tocca(coppia);
    var nPu = 4 - nCh;                       // pung + kong
    var nSemi = semi.filter(Boolean).length;
    var chiusa = nAp === 0 && !(o.kongToglieChiusa && nKoN > 0) && !(o.fiori && !o.chiusaConFiori);

    // ---- mani limite
    var lim = [];
    if (nSemi === 0) lim.push(limiteVoce('L01', o));
    if (nCh === 0 && !onori && tuttiTerm) lim.push(limiteVoce('L02', o));
    if (venti.length === 4) lim.push(limiteVoce('L05', o));
    if (nKo === 4) lim.push(limiteVoce('L06', o));
    if (draghi.length === 3 && val.F07 === 'limite') lim.push(limiteVoce('F07', o));
    if (venti.length === 3 && isVento(coppia) && val.F08 === 'limite') lim.push(limiteVoce('F08', o));
    if (X.tsumo && X.kongConsecutivo && val.F19 === 'limite') lim.push(limiteVoce('F19', o));
    var l07 = nCh === 0 && nAp === 0 && !(o.kongToglieChiusa && nKo > 0) && (X.tsumo || coppia === X.t);
    if (l07 && val.L07 === 'limite') lim.push(limiteVoce('L07', o));
    if (lim.length) {
      lim.sort(function (a, b) { return b.faan - a.faan; });
      var best = lim[0], vv = voce(best.id, best.faan, 'mano limite');
      vv.limite = true;
      return { tot: best.faan, voci: [vv], limite: true };
    }
    if (l07) { // valore fisso in faan al posto del limite (V15 = 8)
      return { tot: val.L07, voci: [voce('L07', val.L07, 'valore fisso')], limite: false, fisso: true };
    }

    // ---- somma dei faan
    if (nCh === 4) {
      var okPinghu = true;
      if (o.coppiaPinghu !== 'qualsiasi') {
        if (isDrago(coppia) || (isVento(coppia) && (coppia - 27 === X.posto || coppia - 27 === X.giro))) okPinghu = false;
        if (okPinghu && o.coppiaPinghu === 'senzaValoreDueLati') okPinghu = dueLati(gr, X);
      }
      if (okPinghu) voci.push(voce('F01', val.F01));
    }
    if (nPu === 4) voci.push(voce('F02', val.F02));
    if (nSemi === 1) voci.push(onori ? voce('F03', val.F03) : voce('F04', val.F04));
    if (tuttiTO && nPu === 4) voci.push(voce('F05', val.F05));
    // draghi
    for (i = 0; i < draghi.length; i++) voci.push(voce('F09', val.F09, T.nome(draghi[i])));
    if (draghi.length === 3) voci.push(voce('F07', val.F07 - 3 * val.F09, 'in tutto ' + val.F07 + ' con i tre tris'));
    else if (draghi.length === 2 && isDrago(coppia)) voci.push(voce('F06', val.F06 - 2 * val.F09, 'in tutto ' + val.F06 + ' con i due tris'));
    // venti
    if (venti.length === 3 && isVento(coppia)) {
      voci.push(voce('F08', val.F08));
    } else {
      for (i = 0; i < venti.length; i++) {
        if (venti[i] - 27 === X.posto) voci.push(voce('F10', val.F10, T.nome(venti[i])));
        if (venti[i] - 27 === X.giro) voci.push(voce('F11', val.F11, T.nome(venti[i])));
      }
    }
    // condizioni
    if (chiusa) voci.push(voce('F13', val.F13));
    voci = voci.concat(vociCondizioni(X, o, 'base'));
    voci = voci.concat(vociFiori(X, o));
    return { tot: totale(voci), voci: voci, limite: false };
  }

  function totale(voci) { var s = 0; for (var i = 0; i < voci.length; i++) s += voci[i].faan; return s; }

  // attesa a due lati: la tessera vincente chiude una sequenza della mano (non scoperta) su un'estremita' non di bordo
  function dueLati(gr, X) {
    for (var i = 0; i < gr.length; i++) {
      var g = gr[i];
      if (g.tipo !== 'chow' || g.aperto) continue;
      var n = num(g.t);
      if (X.t === g.t && n <= 5) return true;          // 1..6 (indice 0..5): attende anche t+3
      if (X.t === g.t + 2 && num(X.t) >= 3) return true; // numero 4..9: attende anche t-3... (la coppia e' g.t, g.t+1)
    }
    return false;
  }

  function valutaSettePair(coppie, X, o) {
    var val = o.valori, voci = [], semi = [false, false, false], onori = false, i;
    for (i = 0; i < coppie.length; i++) { var t = coppie[i]; if (t < 27) semi[sem(t)] = true; else onori = true; }
    var nSemi = semi.filter(Boolean).length;
    if (nSemi === 0) { var l = limiteVoce('L01', o); var vv = voce('L01', l.faan, 'mano limite'); vv.limite = true; return { tot: l.faan, voci: [vv], limite: true }; }
    voci.push(voce('SC', val.SC));
    if (nSemi === 1) voci.push(onori ? voce('F03', val.F03) : voce('F04', val.F04));
    voci = voci.concat(vociCondizioni(X, o, 'sette'));
    voci = voci.concat(vociFiori(X, o));
    return { tot: totale(voci), voci: voci, limite: false };
  }

  // ------------------------------------------------------------------ calcolo principale
  function descriviLettura(l) {
    if (l.forma === 'orfani') return 'tredici orfani';
    if (l.forma === 'settecoppie') return 'sette coppie: ' + l.coppie.map(function (t) { return T.str(t) + T.str(t); }).join(' ');
    return l.testo;
  }

  /** Calcola faan e validita' di una mano vincente. Vedi l'intestazione per l'ingresso. */
  function calcola(inp, o) {
    o = opzioni(o);
    var X = normalizza(inp, o), comb = inp.combinazioni || [], k = comb.length;
    var c = new Int8Array(34), i;
    for (i = 0; i < 34; i++) c[i] = (inp.nascoste && inp.nascoste[i]) || 0;
    var res = { formaValida: false, valida: false, limite: false, faanTot: 0, faan: 0, minimo: o.minimo, tetto: o.tetto, voci: [], lettura: null, V: 0, motivo: null };
    if (somma(c) !== 14 - 3 * k) { res.motivo = 'numero di tessere sbagliato'; return res; }

    var meld = comb.map(function (m) {
      return { tipo: m.tipo, t: m.t, aperto: !(m.tipo === 'kong' && m.stato === 'nascosto'), nasc: m.tipo === 'kong' && m.stato === 'nascosto', meld: true };
    });
    var letture = M.scomponi(c, M.opzioni({ profilo: 'hongkong', scoperte: k, settecoppie: !!o.settecoppie }));
    if (!letture.length) { res.motivo = 'la mano non e\' completa'; return res; }
    res.formaValida = true;

    // limiti che non dipendono dalla lettura
    var globali = [];
    if (k === 0 && novePorte(c, X)) globali.push(limiteVoce('L03', o));
    if (X.cielo) globali.push(limiteVoce('L08', o));
    if (X.terra) globali.push(limiteVoce('L09', o));
    var uomoFaan = 0;
    if (X.uomo && o.manoUomo !== 'spenta') { if (o.manoUomo === 'limite') globali.push(limiteVoce('L10', o)); else uomoFaan = +o.manoUomo; }

    var migliore = null;
    function proponi(r, lett) {
      if (uomoFaan && !r.limite && !r.fisso) { r.voci = r.voci.concat([voce('L10', uomoFaan, 'valore in faan')]); r.tot += uomoFaan; }
      var mg = null;
      for (var q = 0; q < globali.length; q++) if (!mg || globali[q].faan > mg.faan) mg = globali[q];
      if (mg && (!r.limite || mg.faan > r.tot)) {
        var vg = voce(mg.id, mg.faan, 'mano limite'); vg.limite = true;
        r = { tot: mg.faan, voci: [vg], limite: true };
      }
      if (X.mazziere && o.extraMazziere && !r.limite && !r.fisso) { r.voci = r.voci.concat([voce('EXTRA', 1)]); r.tot += 1; }
      var cap = r.limite ? r.tot : Math.min(r.tot, o.tetto);
      r.lettura = lett; r.cap = cap;
      if (!migliore || cap > migliore.cap || (cap === migliore.cap && (r.tot > migliore.tot || (r.tot === migliore.tot && r.limite && !migliore.limite)))) migliore = r;
    }
    letture.forEach(function (l) {
      if (l.forma === 'orfani') {
        var lv = limiteVoce('L04', o), vv = voce('L04', lv.faan, 'mano limite'); vv.limite = true;
        proponi({ tot: lv.faan, voci: [vv], limite: true }, l);
      } else if (l.forma === 'settecoppie') {
        proponi(valutaSettePair(l.coppie, X, o), l);
      } else if (l.forma === 'base') {
        var gr = meld.slice();
        l.combinazioni.forEach(function (g) { gr.push({ tipo: g.tipo, t: g.t, aperto: false, nasc: false }); });
        var r = valutaBase(gr, l.coppia, X, o);
        l.testo = testoLettura(l, comb);
        proponi(r, l);
      }
    });
    if (!migliore) { res.motivo = 'nessuna lettura valida'; return res; }

    res.voci = migliore.voci; res.limite = migliore.limite; res.faanTot = migliore.tot;
    res.faan = migliore.limite ? migliore.tot : Math.min(migliore.tot, o.tetto);
    res.lettura = migliore.lettura; res.letturaTesto = descriviLettura(migliore.lettura);
    res.nomeLimite = migliore.limite ? migliore.voci[0].id : null;
    var fiorifaan = 0;
    for (i = 0; i < res.voci.length; i++) if (FAAN_FIORI[res.voci[i].id]) fiorifaan += res.voci[i].faan;
    res.faanFiori = fiorifaan;
    var perMinimo = migliore.limite ? res.faan : Math.min(o.fioriPerMinimo ? migliore.tot : migliore.tot - fiorifaan, o.tetto);
    res.minimoOk = migliore.limite || perMinimo >= o.minimo;
    res.valida = res.minimoOk;
    if (!res.valida) res.motivo = 'sotto il minimo di ' + o.minimo + ' faan';
    res.V = valore(res.faan, o);
    res.modo = X.modo;
    return res;
  }

  function testoLettura(l, comb) {
    var parts = [];
    comb.forEach(function (m) {
      var s = T.formatta(M.tessereDi(m));
      parts.push('[' + s + ']');
    });
    var ordine = l.combinazioni.slice().sort(function (a, b) { return a.t - b.t; });
    ordine.forEach(function (g) { parts.push(T.formatta(M.tessereDi(g))); });
    return parts.join(' ') + ' + ' + T.formatta([l.coppia, l.coppia]);
  }

  // ------------------------------------------------------------------ vittoria con 7 o 8 fiori
  /** Vittoria immediata con 7 o 8 fiori (V18). Ritorna null se non vale, altrimenti {faan, voci, V, valida...}. */
  function vittoriaFiori(fiori, o) {
    o = opzioni(o);
    if (!o.fiori || o.maniFiori === 'spente') return null;
    var n = (fiori || []).length;
    if (n < 7) return null;
    var r;
    if (n >= 8) {
      if (o.maniFiori === 'ottoLimite') { var l = limiteVoce('L10', o); var vl = voce('F24', l.faan, 'mano limite'); r = { faan: l.faan, voci: [vl], limite: true }; }
      else r = { faan: Math.min(o.valori.F24, o.tetto), voci: [voce('F24', o.valori.F24)], limite: false };
    } else {
      if (o.maniFiori === 'ottoLimite') return null;
      r = { faan: Math.min(o.valori.F23, o.tetto), voci: [voce('F23', o.valori.F23)], limite: false };
    }
    r.valida = r.limite || r.faan >= o.minimo;
    r.V = valore(r.faan, o); r.modo = 'tsumo'; r.formaValida = true; r.faanTot = r.faan;
    r.letturaTesto = n + ' tessere bonus';
    return r;
  }

  // ------------------------------------------------------------------ pagamenti
  /**
   * esito: { tipo: 'tsumo'|'ron'|'rob', vincitori: [{g, faan}], da: giocatore (scartante o autore del kong), responsabile: {tipo, g} | null }
   * Ritorna { delta:[4], V:[per vincitore] }; la somma dei delta e' 0.
   */
  function pagamenti(esito, o) {
    o = opzioni(o);
    var delta = [0, 0, 0, 0], Vs = [], i, j;
    var win = esito.vincitori, isWin = {};
    win.forEach(function (w) { isWin[w.g] = true; });
    win.forEach(function (w) {
      var V = valore(w.faan, o); Vs.push(V);
      if (esito.tipo === 'tsumo') {
        if (esito.responsabile && esito.responsabile.g !== w.g) { delta[esito.responsabile.g] -= 1.5 * V; delta[w.g] += 1.5 * V; }
        else for (j = 0; j < 4; j++) if (j !== w.g) { delta[j] -= V / 2; delta[w.g] += V / 2; }
      } else if (esito.tipo === 'rob') {
        delta[esito.da] -= 1.5 * V; delta[w.g] += 1.5 * V;
      } else { // ron
        if (o.scarto === 'tutto') { delta[esito.da] -= V; delta[w.g] += V; }
        else {
          delta[esito.da] -= V / 2; delta[w.g] += V / 2;
          for (j = 0; j < 4; j++) {
            if (j === w.g || j === esito.da) continue;
            var paga = isWin[j] ? esito.da : j;     // la quota di un altro vincitore la paga lo scartante
            delta[paga] -= V / 4; delta[w.g] += V / 4;
          }
        }
      }
    });
    return { delta: delta, V: Vs };
  }

  /** Vittoria falsa (詐糊): chi sbaglia paga il valore del tetto a ciascuno degli altri (o, nel torneo, lo perde soltanto). */
  function penalitaFalsa(g, o) {
    o = opzioni(o);
    var Vt = valore(o.tetto, o), delta = [0, 0, 0, 0], j;
    if (o.penalitaFalsa === 'hkma') { delta[g] = -Vt; return { delta: delta, V: Vt, fuoriSomma: true }; }
    for (j = 0; j < 4; j++) if (j !== g) { delta[j] += Vt; delta[g] -= Vt; }
    return { delta: delta, V: Vt, fuoriSomma: false };
  }

  // ------------------------------------------------------------------ dal tavolo: ingresso, log, responsabilita'
  /** Legge la coda del registro: vittoria dopo kong, kong consecutivi, kong scoperto (per la responsabilita' 3). */
  function analisiLog(log, j) {
    var out = { dopoKong: false, kongConsecutivo: false, scopertoDa: null };
    if (!log) return out;
    var i = log.length - 1, e;
    while (i >= 0 && (log[i].e === 'fine' || log[i].e === 'fiore' || log[i].e === 'rimpiazzoFiore' || log[i].e === 'dora' || log[i].e === 'riichiStabilito')) i--;
    if (i < 0 || log[i].e !== 'rimpiazzoKong' || log[i].g !== j) return out;
    out.dopoKong = true;
    i--;
    while (i >= 0 && log[i].e === 'dora') i--;
    if (i < 0) return out;
    e = log[i];
    if (!((e.e === 'kong' || e.e === 'kongScoperto') && e.g === j)) return out;
    if (e.e === 'kongScoperto') out.scopertoDa = e.da;
    i--;
    if (i >= 0 && log[i].e === 'dichiaraKong') i--;
    if (i >= 0 && log[i].e === 'rimpiazzoKong' && log[i].g === j) {
      out.kongConsecutivo = true;
      var k1 = i - 1;
      while (k1 >= 0 && log[k1].e === 'dora') k1--;
      if (k1 >= 0 && log[k1].e === 'kongScoperto' && log[k1].g === j && out.scopertoDa === null) out.scopertoDa = log[k1].da;
    }
    return out;
  }

  function vistaCombinazioni(comb, j) {
    return comb.map(function (m, i) {
      return { tipo: m.tipo, t: m.t, stato: m.stato, da: m.da || null, daG: daAssoluto(m, j), ordine: (m.ordine !== undefined && m.ordine !== null) ? m.ordine : i };
    });
  }

  /** Individua il responsabile (R1, R2, R3) per una vittoria con pesca. Ritorna {tipo, g} o null. */
  function trovaResponsabile(comb, j, X, an, o) {
    if (!X.tsumo) return null;
    var cand = [], v = vistaCombinazioni(comb, j), ultima = null;
    function maxOrd(arr) { var b = null; arr.forEach(function (m) { if (!b || m.ordine > b.ordine) b = m; }); return b; }
    if (o.responsabilita.indexOf('R1') >= 0 && v.length === 4) {
      ultima = maxOrd(v);
      if (ultima.daG !== null && ultima.daG !== undefined) cand.push({ tipo: 'R1', g: ultima.daG, ordine: ultima.ordine });
    }
    if (o.responsabilita.indexOf('R2') >= 0) {
      var dr = v.filter(function (m) { return m.tipo !== 'chow' && isDrago(m.t); });
      if (dr.length === 3) {
        var u2 = maxOrd(dr);
        if (u2.daG !== null && u2.daG !== undefined) cand.push({ tipo: 'R2', g: u2.daG, ordine: u2.ordine });
      }
    }
    if (o.responsabilita.indexOf('R3') >= 0 && an && an.scopertoDa !== null && an.scopertoDa !== undefined) {
      var ks = v.filter(function (m) { return m.tipo === 'kong' && m.daG === an.scopertoDa && m.stato === 'scoperto'; });
      var ko = maxOrd(ks);
      cand.push({ tipo: 'R3', g: an.scopertoDa, ordine: ko ? ko.ordine : 1e9 });
    }
    if (!cand.length) return null;
    cand.sort(function (a, b) { return b.ordine - a.ordine; });
    return { tipo: cand[0].tipo, g: cand[0].g };
  }

  /** Ingresso di calcola() dal risultato di un tavolo (v = t.risultato.vincitori[i]). */
  function ingressoDaVincitore(t, v) {
    var c = v.contesto, an = analisiLog(t.log, v.g);
    return {
      nascoste: v.mano, combinazioni: v.combinazioni, fiori: v.fiori, tessera: v.tessera,
      modo: c.rubaKong ? 'rob' : c.modo, ventoPosto: c.ventoPosto, ventoPrevalente: c.ventoPrevalente, mazziere: c.mazziere,
      ultimaPesca: c.ultimaPesca, ultimoScarto: c.ultimoScarto, rimpiazzoKong: c.rimpiazzoKong, rimpiazzoFiore: c.rimpiazzoFiore,
      kongConsecutivo: an.kongConsecutivo && c.modo === 'tsumo',
      cielo: !!c.tenhou, terra: !!(c.renhou && !c.rubaKong && c.da === t.mazziere), uomo: !!c.chiihou,
      _analisi: an
    };
  }
  // Ingresso per i ganci del motore (la mano e' ancora quella del tavolo, per il ron senza la tessera vincente).
  function ingressoDaGancio(t, g, c) {
    var p = t.g[g], nasc = new Int8Array(p.mano);
    if (c.modo === 'ron') nasc[c.tessera]++;
    var an = c.modo === 'tsumo' ? analisiLog(t.log, g) : null;
    return {
      nascoste: nasc, combinazioni: p.combinazioni, fiori: p.fiori, tessera: c.tessera,
      modo: c.rubaKong ? 'rob' : c.modo, ventoPosto: c.ventoPosto, ventoPrevalente: c.ventoPrevalente, mazziere: c.mazziere,
      ultimaPesca: c.ultimaPesca, ultimoScarto: c.ultimoScarto, rimpiazzoKong: c.rimpiazzoKong, rimpiazzoFiore: c.rimpiazzoFiore,
      kongConsecutivo: !!(an && an.kongConsecutivo),
      cielo: !!c.tenhou, terra: !!(c.renhou && !c.rubaKong && c.da === t.mazziere), uomo: !!c.chiihou
    };
  }

  /** Aggancia i ganci del motore alle regole (regole.puoVincere, regole.valoreVittoria). */
  function collega(regole, o) {
    o = opzioni(o);
    regole.puoVincere = function (t, g, c) { return calcola(ingressoDaGancio(t, g, c), o).valida; };
    regole.valoreVittoria = function (t, g, c) {
      var r = calcola(ingressoDaGancio(t, g, c), o);
      return r.valida ? r.faan : 0;
    };
    // vittoria con 7/8 fiori (V18): la soglia dei faan minimi vale anche qui
    regole.puoVittoriaFiori = function (t, g) { var r = vittoriaFiori(t.g[g].fiori, o); return !!(r && r.valida); };
    regole.puntiHK = o;
    return regole;
  }
  /** Regole del motore (preset 'hongkong') adattate alle opzioni, con i ganci dei punteggi gia' collegati. */
  function regolePerTavolo(o, modifiche) {
    o = opzioni(o);
    var r = MJ.tavolo.regole('hongkong', {
      tessere: o.tessere, vittorieMultiple: o.vittorieMultiple, kuikae: o.kuikae,
      furiten: o.acquaPassata ? 'acquaPassata' : 'nessuno',
      acquaPassataPung: !!o.acquaPassataPung,
      vittoriaFiori: !!(o.fiori && o.maniFiori !== 'spente'), vittoriaFioriMin: o.maniFiori === 'ottoLimite' ? 8 : 7,
      puntiIniziali: o.puntiIniziali, settecoppie: !!o.settecoppie
    });
    if (modifiche) for (var k in modifiche) r[k] = modifiche[k];
    return collega(r, o);
  }

  // Vittoria con 7/8 fiori (t.risultato.tipo === 'fiori'): pagata come autopesca, nessuna scomposizione, nessuna responsabilita'.
  function risolviFiori(t, o, nomi) {
    var ris = t.risultato, v = ris.vincitori[0], calc = vittoriaFiori(v.fiori, o);
    if (!calc) throw new Error('Vittoria con i fiori non ammessa dalle opzioni');
    var out = { tipo: 'fiori', nulla: false, vincitori: [{ g: v.g, calcolo: calc, faan: calc.faan, responsabile: null, da: null }], delta: [0, 0, 0, 0], testo: '' };
    var pg = pagamenti({ tipo: 'tsumo', vincitori: [{ g: v.g, faan: calc.faan }], da: null, responsabile: null }, o);
    out.delta = pg.delta; out.tipoPagamento = 'tsumo';
    out.testo = spiega(calc, o) + '\n' + testoPagamenti(out, o, nomi);
    return out;
  }

  /** Dal tavolo finito: punteggi di ogni vincitore, responsabilita', pagamenti. t.risultato deve esserci. */
  function risolvi(t, o, nomi) {
    o = opzioni(o);
    var ris = t.risultato, out = { tipo: ris.tipo, nulla: false, vincitori: [], delta: [0, 0, 0, 0], testo: '' };
    if (ris.tipo === 'fiori') return risolviFiori(t, o, nomi);
    if (ris.tipo !== 'tsumo' && ris.tipo !== 'ron') { out.nulla = true; out.motivo = ris.motivo || ris.tipo; out.testo = 'Mano senza vincitore: nessun pagamento.'; return out; }
    var righe = [];
    ris.vincitori.forEach(function (v) {
      var inp = ingressoDaVincitore(t, v), calc = calcola(inp, o);
      var resp = trovaResponsabile(v.combinazioni, v.g, { tsumo: ris.tipo === 'tsumo' }, inp._analisi, o);
      out.vincitori.push({ g: v.g, calcolo: calc, faan: calc.faan, responsabile: resp, da: v.da });
      righe.push(spiega(calc, o));
    });
    var tipo = ris.tipo === 'ron' && ris.rubaKong ? 'rob' : ris.tipo;
    var resp0 = out.vincitori[0].responsabile;
    var pg = pagamenti({ tipo: tipo, vincitori: out.vincitori.map(function (w) { return { g: w.g, faan: w.faan }; }), da: ris.da, responsabile: resp0 }, o);
    out.delta = pg.delta; out.tipoPagamento = tipo;
    out.testo = righe.join('\n') + '\n' + testoPagamenti(out, o, nomi);
    return out;
  }

  // ------------------------------------------------------------------ contapunti: faan dalle voci spuntate
  /** Elenco di tutte le voci con i faan di partenza (per lezioni e per il contapunti). */
  function elencoVoci(o) {
    o = opzioni(o);
    return Object.keys(NOMI).map(function (id) {
      var n = NOMI[id], f = o.valori[id];
      var lim = !!(LIVELLO13[id] || /^L0[1-9]$/.test(id) || f === 'limite');
      return { id: id, cant: n[0], jyut: n[1], nome: n[2], faan: lim ? 'limite' : (f === undefined ? (id === 'EXTRA' ? 1 : null) : f), limite: lim };
    });
  }

  /**
   * Somma le voci spuntate a mano (id come 'F02', ripetibili: 'F09','F09'), applicando le esclusioni di 6.2.
   * F06 sostituisce due 番牌 (F09) e F07 tre: si spunta solo la voce grande. Ritorna come calcola(), piu' avvisi.
   */
  function sommaVoci(lista, o) {
    o = opzioni(o);
    var cnt = {}, avvisi = [], val = o.valori;
    (lista || []).forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; });
    var LIM = ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08', 'L09', 'L10'];
    var voci = [], limite = false, id;
    function aggiungi(id, f, n) { var v = voce(id, f, n); voci.push(v); return v; }
    var res = { formaValida: true, limite: false, voci: voci, avvisi: avvisi, letturaTesto: 'voci spuntate', modo: cnt.F12 ? 'tsumo' : (cnt.F14 ? 'rob' : 'ron') };
    if (cnt.F24 || cnt.F23) {
      var f24 = !!cnt.F24;
      aggiungi(f24 ? 'F24' : 'F23', f24 ? val.F24 : val.F23);
      if (Object.keys(cnt).length > 1) avvisi.push('Le mani dei fiori non si sommano a nient\'altro.');
      res.faanTot = voci[0].faan;
    } else {
      var lims = LIM.filter(function (x) { return cnt[x]; });
      if (cnt.F08 && val.F08 === 'limite') lims.push('F08');
      if (cnt.F07 && val.F07 === 'limite') lims.push('F07');
      if (cnt.F19 && val.F19 === 'limite') lims.push('F19');
      if (lims.length) {
        var best = null;
        lims.forEach(function (x) { var l = limiteVoce(x, o); if (!best || l.faan > best.faan) best = l; });
        var vv = aggiungi(best.id, best.faan, 'mano limite'); vv.limite = true; limite = true;
        if (Object.keys(cnt).length > 1) avvisi.push('Una mano limite non si somma a nient\'altro.');
        res.faanTot = best.faan;
      } else {
        if (cnt.F01 && cnt.F02) { avvisi.push('Mano liscia e tutti tris non vanno insieme: tolta la mano liscia.'); delete cnt.F01; }
        if (cnt.F03 && cnt.F04) { avvisi.push('Un seme più onori e un solo seme non vanno insieme: tolto il primo.'); delete cnt.F03; }
        if (cnt.F05 && !cnt.F02) avvisi.push('Terminali e onori richiede tutti tris.');
        var gr = ['F08', 'F07', 'F06'].filter(function (x) { return cnt[x]; });
        if (gr.length > 1) { avvisi.push('Tre draghi e quattro venti non vanno insieme: tenuta la voce piu\' alta.'); gr.slice(1).forEach(function (x) { delete cnt[x]; }); }
        if (cnt.F08) { delete cnt.F10; delete cnt.F11; }
        if (cnt.F19) { delete cnt.F12; delete cnt.F15; delete cnt.F16; delete cnt.F17; }
        if (cnt.F14) { if (cnt.F12) avvisi.push('Il kong rubato non somma la pesca.'); delete cnt.F12; }
        if (cnt.F15 && cnt.F16) { avvisi.push('Rimpiazzo di kong e di fiore non si sommano: tenuto il kong.'); delete cnt.F16; }
        if (cnt.F17 && !cnt.F12 && !cnt.F19) avvisi.push('L\'ultima tessera del muro richiede la pesca.');
        if (cnt.F20 && (cnt.F21 || cnt.F22)) { avvisi.push('Nessun fiore e fiori insieme non vanno bene: tolto 無花.'); delete cnt.F20; }
        var drag = cnt.F09 || 0;
        if (cnt.F07) { drag = Math.max(0, drag - 3); aggiungi('F07', val.F07, 'comprende i tre tris di drago'); delete cnt.F07; }
        else if (cnt.F06) { drag = Math.max(0, drag - 2); aggiungi('F06', val.F06, 'comprende i due tris di drago'); delete cnt.F06; }
        for (var q = 0; q < drag; q++) aggiungi('F09', val.F09);
        delete cnt.F09;
        Object.keys(cnt).forEach(function (k) {
          if (!NOMI[k]) { avvisi.push('Voce sconosciuta: ' + k); return; }
          var f = val[k]; if (k === 'EXTRA') f = 1;
          if (f === undefined || f === 'limite') return;
          for (var n = 0; n < cnt[k]; n++) aggiungi(k, f);
        });
        res.faanTot = totale(voci);
      }
    }
    res.limite = limite;
    res.faan = limite ? res.faanTot : Math.min(res.faanTot, o.tetto);
    var fiorifaan = 0;
    voci.forEach(function (v) { if (FAAN_FIORI[v.id]) fiorifaan += v.faan; });
    var perMin = limite || o.fioriPerMinimo ? res.faan : Math.min(res.faanTot - fiorifaan, o.tetto);
    res.valida = limite || cnt.F23 !== undefined || perMin >= o.minimo;
    res.minimoOk = res.valida;
    if (!res.valida) res.motivo = 'sotto il minimo di ' + o.minimo + ' faan';
    res.V = valore(res.faan, o);
    return res;
  }

  // ------------------------------------------------------------------ testo in italiano
  var NOMI_POSTO = ['Est', 'Sud', 'Ovest', 'Nord'];
  var NOMI_R = { R1: 'dodici tessere (十二章包): ha dato la tessera del quarto gruppo scoperto', R2: 'tre draghi (大三元包): ha dato il terzo drago', R3: 'kong dopo scarto (槓上包): ha dato la tessera del kong' };
  function testoPagamenti(out, o, nomi) {
    function nome(i) { return (nomi && nomi[i]) || ('G' + (i + 1)); }
    var s = 'Pagamenti: ' + out.delta.map(function (d, i) { return nome(i) + ' ' + (d > 0 ? '+' : '') + d; }).join(', ') + '.';
    out.vincitori.forEach(function (w) { if (w.responsabile) s += ' Responsabile: ' + nome(w.responsabile.g) + ', ' + NOMI_R[w.responsabile.tipo] + ', paga lui da solo.'; });
    return s;
  }
  function spiega(c, o) {
    o = opzioni(o);
    var righe = [];
    if (!c.formaValida) return 'Mano non vincente: ' + (c.motivo || '') + '.';
    righe.push('Mano: ' + c.letturaTesto + (c.modo === 'tsumo' ? ', vinta con la pesca.' : (c.modo === 'rob' ? ', vinta rubando un kong.' : ', vinta su scarto.')));
    c.voci.forEach(function (v) {
      var dett = (v.cant ? v.cant + ' ' + v.jyut + ', ' : '') + v.nome + (v.nota ? ' (' + v.nota + ')' : '');
      righe.push('  ' + dett + ': ' + (v.limite ? 'mano limite, ' : '') + v.faan + ' faan');
    });
    if (c.limite) righe.push('Mano limite: vale ' + c.faan + ' faan (il tetto).');
    else righe.push('Totale ' + c.faanTot + ' faan' + (c.faanTot > o.tetto ? ', tetto ' + o.tetto : '') + '.');
    if (!c.valida) righe.push('Non si può vincere: ' + c.motivo + '.');
    else righe.push('Valore in tabella: ' + c.V + ' punti.');
    return righe.join('\n');
  }

  MJ.punti.hongkong = {
    NOMI: NOMI, POSTO_FIORE: POSTO_FIORE, VARIANTI: VARIANTI, PROFILI: PROFILI,
    opzioni: opzioni, applicaVariante: applicaVariante,
    calcola: calcola, valore: valore, pagamenti: pagamenti, penalitaFalsa: penalitaFalsa, vittoriaFiori: vittoriaFiori,
    spiega: spiega, testoPagamenti: testoPagamenti, sommaVoci: sommaVoci, elencoVoci: elencoVoci,
    ingressoDaVincitore: ingressoDaVincitore, ingressoDaGancio: ingressoDaGancio, analisiLog: analisiLog,
    trovaResponsabile: trovaResponsabile, risolvi: risolvi,
    collega: collega, regolePerTavolo: regolePerTavolo
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
