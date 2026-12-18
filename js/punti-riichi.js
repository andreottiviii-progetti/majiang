/* Majiang - punteggio del riichi (mahjong giapponese).
 *
 * Dalla mano vincente e dal modo di vincere calcola yaku (anche yakuman), dora/ura/kan-dora, fu, han, punti base e
 * pagamenti per ron e tsumo, scegliendo la lettura della mano che da' piu' punti. Spiega tutto in italiano.
 * Fonti e regole: ricerca/riichi.md (EMA 2025, WRC 2022, Tenhou). Confronto automatico con la libreria Python `mahjong`
 * (MIT): vedi prove/punti-riichi.html e tools/genera_dati_riichi.py.
 *
 * Script classico (niente moduli): definisce solo MJ.punti.riichi. Richiede tessere.js e mano.js
 * (tavolo.js serve solo per MJ.punti.riichi.regole() e per i ganci).
 *
 * INTERFACCIA
 *   MJ.punti.riichi.valuta(ingresso, regolePunti)  ->  risultato
 *     ingresso = { mano: Int8Array(34) con la tessera vincente GIA' dentro (14-3k nascoste),
 *                  combinazioni: [{tipo:'chow'|'pung'|'kong', t, stato:'nascosto'|'scoperto'|'aggiunto', daG, ordine}],
 *                  contesto: quello di tavolo.contesto(g, modo, tessera) oppure MJ.punti.riichi.contesto({...}),
 *                  honba: 0, bastoncini: 0 }          (honba e bastoncini: facoltativi, solo per il totale incassato)
 *     regolePunti = nome del preset ('online' | 'ema' | 'wrc') oppure oggetto (vedi PRESET); predefinito 'online'.
 *   risultato = { vince, motivo (se non vince), yaku:[{id, nome, italiano, han, yakuman}], han, hanYaku, dora:{dora,kan,ura,rossi},
 *                 yakuman (n. di yakuman, 0 se non e' yakuman), fu, fuVoci:[{voce, fu}], fuGrezzi, limite, base,
 *                 pagamenti:{tipo, mazziere, ron, tsumoMazziere, tsumoAltri, totale, main, add},
 *                 incasso (con honba e bastoncini), lettura:{...}, testo:[righe in italiano] }
 *   MJ.punti.riichi.valutaStringa('234m567p..  [123m<]', {tsumo:true, riichi:true, ...}, preset)
 *   MJ.punti.riichi.contesto({tsumo, tessera, ventoPosto, ventoPrevalente, riichi, ippatsu, ...})  contesto "a mano" (contapunti)
 *   MJ.punti.riichi.regole(preset, modifiche)  regole per MJ.tavolo.nuovo() con i ganci puoVincere e valoreVittoria collegati
 *   MJ.punti.riichi.PRESET  i tre preset (punti, tavolo, partita); MJ.punti.riichi.regolePunti(nome, modifiche)
 *   MJ.punti.riichi.spiega(risultato)   righe di testo
 *   MJ.punti.riichi.responsabile(vincitore, risultato)   giocatore responsabile (pao) o null
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  var T = MJ.tessere, M = MJ.mano;
  MJ.punti = MJ.punti || {};

  // ------------------------------------------------------------------ preset
  // punti: regole del calcolo. tavolo: modifiche per MJ.tavolo.regole('riichi', ...). partita: vedi partita-riichi.js
  var PRESET = {
    // Stile Tenhou / Mahjong Soul senza cinque rossi (ricerca/riichi.md 1.3)
    online: {
      nome: 'online',
      punti: {
        nome: 'online',
        kuitan: true,            // tanyao anche a mano aperta
        kiriage: false,          // 4 han 30 fu e 3 han 60 fu NON diventano mangan
        kazoe: 'yakuman',        // 13+ han senza yakuman = yakuman ('sanbaiman': 11+ han = sanbaiman)
        yakumanDoppi: true,      // attesa a 13 tessere, suuankou tanki, junsei chuuren, daisuushii = doppio yakuman
        yakumanSomma: true,      // piu' yakuman diversi si sommano (false: ne vale uno solo)
        doppioVentoFu: 4,        // coppia che e' vento del posto e vento prevalente
        fuAperto30: true,        // mano aperta con 20 fu = 30 fu
        renhou: null,            // null | 'mangan' (WRC) | 5 (EMA, 5 han)
        pao: ['daisangen', 'daisuushii']
      },
      tavolo: {},
      partita: {
        puntiIniziali: 25000, ritorno: 30000, uma: [20, 10, -10, -20], oka: null,
        lunghezza: 'hanchan', estensione: true, agariYame: true, tobi: true,
        nagashi: true, honbaDoppioRon: 'primo', bastonciniDoppioRon: 'primo',
        bastonciniFine: 'primo', parita: 'posto'
      }
    },
    // Regolamento europeo EMA 2025
    ema: {
      nome: 'ema',
      punti: {
        nome: 'ema', kuitan: true, kiriage: true, kazoe: 'sanbaiman', yakumanDoppi: false, yakumanSomma: false,
        doppioVentoFu: 2, fuAperto30: true, renhou: 5, pao: ['daisangen', 'daisuushii']
      },
      tavolo: {
        pareggiAnticipati: [], riichiMuroMin: 1, riichiPuntiMin: 0, kandora: 'subito',
        vittorieMultiple: 'tutte', triploRonPareggio: false, kongNascostoRubabile: 'orfani', puntiIniziali: 30000
      },
      partita: {
        puntiIniziali: 30000, ritorno: 30000, uma: [15, 5, -5, -15], oka: 0,
        lunghezza: 'hanchan', estensione: false, agariYame: false, tobi: false,
        nagashi: false, honbaDoppioRon: 'tutti', bastonciniDoppioRon: 'propri',
        bastonciniFine: 'primo', parita: 'dividi'
      }
    },
    // World Riichi Championship 2022
    wrc: {
      nome: 'wrc',
      punti: {
        nome: 'wrc', kuitan: true, kiriage: true, kazoe: 'sanbaiman', yakumanDoppi: false, yakumanSomma: true,
        doppioVentoFu: 2, fuAperto30: true, renhou: 'mangan', pao: ['daisangen', 'daisuushii', 'suukantsu']
      },
      tavolo: {
        pareggiAnticipati: [], riichiMuroMin: 4, riichiPuntiMin: 0, kandora: 'subito',
        vittorieMultiple: 'primo', triploRonPareggio: false, kongNascostoRubabile: 'nessuno', puntiIniziali: 30000
      },
      partita: {
        puntiIniziali: 30000, ritorno: 30000, uma: [15, 5, -5, -15], oka: 0,
        lunghezza: 'hanchan', estensione: false, agariYame: false, tobi: false,
        nagashi: false, honbaDoppioRon: 'primo', bastonciniDoppioRon: 'primo',
        bastonciniFine: 'perdono', parita: 'dividi'
      }
    }
  };

  function copia(o) { var r = {}; for (var k in o) r[k] = (o[k] instanceof Array) ? o[k].slice() : o[k]; return r; }

  /** Regole di punteggio: nome del preset (o oggetto) piu' eventuali modifiche. */
  function regolePunti(nome, modifiche) {
    var base;
    if (nome && typeof nome === 'object') base = nome;
    else {
      var p = PRESET[nome || 'online'];
      if (!p) throw new Error('Preset sconosciuto: ' + nome);
      base = p.punti;
    }
    var r = copia(base);
    if (modifiche) for (var k in modifiche) r[k] = modifiche[k];
    return r;
  }

  // ------------------------------------------------------------------ nomi degli yaku
  var YAKU = {
    riichi: ['Riichi', 'Dichiarazione di attesa'],
    daburu: ['Daburu riichi', 'Doppio riichi'],
    ippatsu: ['Ippatsu', 'Un colpo solo'],
    tsumo: ['Menzen tsumo', 'Pescata a mano chiusa'],
    pinfu: ['Pinfu', 'Mano piatta (tutte sequenze)'],
    iipeikou: ['Iipeikou', 'Doppia sequenza identica'],
    tanyao: ['Tanyao', 'Tutte semplici'],
    haku: ['Yakuhai: Haku', 'Tris del Drago bianco'],
    hatsu: ['Yakuhai: Hatsu', 'Tris del Drago verde'],
    chun: ['Yakuhai: Chun', 'Tris del Drago rosso'],
    jikaze: ['Yakuhai: Jikaze', 'Tris del vento del posto'],
    bakaze: ['Yakuhai: Bakaze', 'Tris del vento prevalente'],
    rinshan: ['Rinshan kaihou', 'Fiore sul kan (vittoria sulla tessera di rimpiazzo)'],
    chankan: ['Chankan', 'Rubare il kan'],
    haitei: ['Haitei raoyue', 'Luna dal fondo del mare (ultima tessera del muro)'],
    houtei: ['Houtei raoyui', 'Pesce dal fondo del fiume (ultimo scarto)'],
    chiitoitsu: ['Chiitoitsu', 'Sette coppie'],
    sanshoku: ['Sanshoku doujun', 'Tre colori (stessa sequenza nei tre semi)'],
    ittsu: ['Ittsuu', 'Scala completa (123 456 789)'],
    chanta: ['Chantaiyao', 'Terminali o onori in ogni gruppo'],
    doukou: ['Sanshoku doukou', 'Tre colori (stesso tris nei tre semi)'],
    sanankou: ['Sanankou', 'Tre tris chiusi'],
    sankantsu: ['Sankantsu', 'Tre kan'],
    toitoi: ['Toitoi', 'Tutti tris'],
    shousangen: ['Shousangen', 'Piccoli tre draghi'],
    honroutou: ['Honroutou', 'Solo terminali e onori'],
    ryanpeikou: ['Ryanpeikou', 'Due doppie sequenze identiche'],
    honitsu: ['Honitsu', 'Un seme solo e onori'],
    junchan: ['Junchantaiyao', 'Terminali in ogni gruppo (senza onori)'],
    chinitsu: ['Chinitsu', 'Un seme solo'],
    renhou: ['Renhou', 'Benedizione dell\'uomo'],
    // yakuman
    kokushi: ['Kokushi musou', 'Tredici orfani'],
    suuankou: ['Suuankou', 'Quattro tris chiusi'],
    daisangen: ['Daisangen', 'Grandi tre draghi'],
    shousuushii: ['Shousuushii', 'Piccoli quattro venti'],
    daisuushii: ['Daisuushii', 'Grandi quattro venti'],
    tsuuiisou: ['Tsuuiisou', 'Tutti onori'],
    chinroutou: ['Chinroutou', 'Tutti terminali'],
    ryuuiisou: ['Ryuuiisou', 'Tutto verde'],
    chuuren: ['Chuuren poutou', 'Nove porte'],
    suukantsu: ['Suukantsu', 'Quattro kan'],
    tenhou: ['Tenhou', 'Benedizione del cielo'],
    chiihou: ['Chiihou', 'Benedizione della terra']
  };
  var NOMI_VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];

  function voce(id, han, yakuman, extra) {
    var n = YAKU[id] || [id, id];
    var v = { id: id, nome: n[0], italiano: n[1], han: han, yakuman: yakuman || 0 };
    if (extra) { v.nome += ' (' + extra + ')'; }
    return v;
  }

  // ------------------------------------------------------------------ utilita'
  function ceil10(x) { return Math.ceil(x / 10) * 10; }
  function ceil100(x) { return Math.ceil(x / 100) * 100; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function isTris(g) { return g.tipo !== 'chow'; }
  function yaochuuGruppo(g) { return g.tipo === 'chow' ? (g.t % 9 === 0 || g.t % 9 === 6) : T.isOrfano(g.t); }
  function tessereGruppo(g) {
    if (g.tipo === 'chow') return [g.t, g.t + 1, g.t + 2];
    var a = []; for (var i = 0; i < (g.tipo === 'kong' ? 4 : 3); i++) a.push(g.t);
    return a;
  }
  function gruppoTesto(g) { return T.formatta(tessereGruppo(g)); }

  // ------------------------------------------------------------------ pagamenti
  /** Valore base (kihon-ten), nome del limite. yakuman = numero di yakuman (0 = nessuno). */
  function valoreBase(han, fu, yakuman, R) {
    var base, limite = '';
    if (yakuman > 0) {
      base = 8000 * yakuman;
      limite = yakuman === 1 ? 'yakuman' : (yakuman === 2 ? 'doppio yakuman' : (yakuman === 3 ? 'triplo yakuman' : yakuman + ' yakuman'));
    } else if (han >= 13 && R.kazoe === 'yakuman') { base = 8000; limite = 'yakuman contato (kazoe)'; }
    else if (han >= 11) { base = 6000; limite = 'sanbaiman'; }
    else if (han >= 8) { base = 4000; limite = 'baiman'; }
    else if (han >= 6) { base = 3000; limite = 'haneman'; }
    else if (han >= 5) { base = 2000; limite = 'mangan'; }
    else {
      base = fu * Math.pow(2, han + 2);
      if (R.kiriage && ((han === 4 && fu === 30) || (han === 3 && fu === 60))) { base = 2000; limite = 'mangan (kiriage)'; }
      else if (base > 2000) { base = 2000; limite = 'mangan'; }
      else if (base === 2000) limite = 'mangan';
    }
    return { base: base, limite: limite };
  }

  /** Pagamenti di una vittoria: ogni importo arrotondato per eccesso a 100. */
  function pagamentiDa(base, mazziere, tsumo) {
    var p = { tipo: tsumo ? 'tsumo' : 'ron', mazziere: mazziere, ron: null, tsumoMazziere: null, tsumoAltri: null, totale: 0, main: 0, add: 0 };
    if (tsumo) {
      if (mazziere) { p.tsumoAltri = ceil100(2 * base); p.tsumoMazziere = null; p.totale = 3 * p.tsumoAltri; p.main = p.tsumoAltri; p.add = p.tsumoAltri; }
      else { p.tsumoMazziere = ceil100(2 * base); p.tsumoAltri = ceil100(base); p.totale = p.tsumoMazziere + 2 * p.tsumoAltri; p.main = p.tsumoMazziere; p.add = p.tsumoAltri; }
    } else {
      p.ron = ceil100((mazziere ? 6 : 4) * base); p.totale = p.ron; p.main = p.ron;
    }
    return p;
  }

  /**
   * Tabella dei punti per han (1-4) e fu, come nella ricerca (6.7), e dei limiti (mangan e oltre).
   * righe[han-1][i] = null se la combinazione non esiste, altrimenti
   *   {fu, base, nonMazziere:{ron, tsumoMazziere, tsumoAltri}, mazziere:{ron, tsumo}} (ron null dove non esiste).
   * Impossibili: 1 han con 20/25 fu; 20 fu solo a tsumo; 25 fu (sette coppie) ron da 2 han e tsumo da 3 han.
   */
  function tabellaPunti(preset) {
    var R = (preset && typeof preset === 'object') ? preset : regolePunti(preset || 'online');
    var fus = [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110], righe = [];
    for (var han = 1; han <= 4; han++) {
      righe.push(fus.map(function (fu) {
        if (han === 1 && fu < 30) return null;
        var vb = valoreBase(han, fu, 0, R).base;
        var nm = pagamentiDa(vb, false, false), nt = pagamentiDa(vb, false, true), mm = pagamentiDa(vb, true, false), mt = pagamentiDa(vb, true, true);
        var ron = fu !== 20, tsumo = fu !== 25 || han >= 3;
        return {
          fu: fu, base: vb,
          nonMazziere: { ron: ron ? nm.ron : null, tsumoMazziere: tsumo ? nt.tsumoMazziere : null, tsumoAltri: tsumo ? nt.tsumoAltri : null },
          mazziere: { ron: ron ? mm.ron : null, tsumo: tsumo ? mt.tsumoAltri : null }
        };
      }));
    }
    var limiti = [['mangan', 5], ['haneman', 6], ['baiman', 8], ['sanbaiman', 11], ['yakuman', 13]].map(function (x) {
      var vb = valoreBase(x[1], 30, x[0] === 'yakuman' ? 1 : 0, R).base;
      return { nome: x[0], han: x[1], base: vb, nonMazziere: { ron: pagamentiDa(vb, false, false).ron, tsumoMazziere: pagamentiDa(vb, false, true).tsumoMazziere, tsumoAltri: pagamentiDa(vb, false, true).tsumoAltri },
        mazziere: { ron: pagamentiDa(vb, true, false).ron, tsumo: pagamentiDa(vb, true, true).tsumoAltri } };
    });
    return { fu: fus, righe: righe, limiti: limiti };
  }

  // ------------------------------------------------------------------ contesto "a mano"
  /**
   * Contesto della vittoria costruito a mano (contapunti sul set vero, prove). Tutto facoltativo.
   *  tsumo (bool), tessera (indice), ventoPosto/ventoPrevalente (0 Est .. 3 Nord), riichi, doppioRiichi, ippatsu,
   *  rimpiazzoKong, rubaKong ('aggiunto'|'nascosto'), ultimaPesca (haitei), ultimoScarto (houtei), tenhou, chiihou, renhou,
   *  doraIndicatori[], uraIndicatori[] (indici di tessera), rossi (n. di cinque rossi in mano).
   */
  function contesto(o) {
    o = o || {};
    var tsumo = !!o.tsumo || o.modo === 'tsumo';
    var vp = o.ventoPosto !== undefined ? o.ventoPosto : 1;
    return {
      modo: tsumo ? 'tsumo' : 'ron', giocatore: o.giocatore !== undefined ? o.giocatore : null, tessera: o.tessera,
      da: o.da !== undefined ? o.da : null,
      ventoPosto: vp, ventoPrevalente: o.ventoPrevalente || 0, mazziere: o.mazziere !== undefined ? !!o.mazziere : vp === 0,
      rubaKong: o.rubaKong || null,
      ultimaPesca: !!o.ultimaPesca, ultimoScarto: !!o.ultimoScarto,
      rimpiazzoKong: !!o.rimpiazzoKong,
      riichi: !!(o.riichi || o.doppioRiichi), doppioRiichi: !!o.doppioRiichi, ippatsu: !!o.ippatsu,
      tenhou: !!o.tenhou, chiihou: !!o.chiihou, renhou: !!o.renhou,
      doraIndicatori: (o.doraIndicatori || []).slice(),
      uraIndicatori: (o.riichi || o.doppioRiichi) ? (o.uraIndicatori || []).slice() : [],
      rossi: o.rossi | 0
    };
  }

  // ------------------------------------------------------------------ letture della mano
  function gruppiDaCombinazioni(comb) {
    return (comb || []).map(function (m) {
      return {
        tipo: m.tipo, t: m.t, aperto: !(m.tipo === 'kong' && m.stato === 'nascosto'), meld: true,
        daG: m.daG === undefined ? null : m.daG, ordine: m.ordine || 0
      };
    });
  }

  function tipoAttesaChow(g, w) {
    var n = g.t % 9;
    if (w === g.t + 1) return 'kanchan';
    if (w === g.t) return n === 6 ? 'penchan' : 'ryanmen';
    return n === 0 ? 'penchan' : 'ryanmen';
  }

  // Tutte le letture {forma, gruppi (compresi i kong dichiarati), coppia, coppie, attesa} della mano completa.
  function letture(nascoste, meldG, w, tsumo) {
    var k = meldG.length, out = [];
    var decs = M.scomponi(nascoste, { profilo: 'riichi', scoperte: k });
    for (var d = 0; d < decs.length; d++) {
      var dec = decs[d];
      if (dec.forma === 'base') {
        var hand = dec.combinazioni.map(function (g) { return { tipo: g.tipo, t: g.t, aperto: false, meld: false }; });
        var visti = {};
        var aggiungi = function (idx, attesa) {
          var gr = hand.map(function (g) { return { tipo: g.tipo, t: g.t, aperto: g.aperto, meld: false }; });
          if (idx >= 0 && attesa === 'shanpon' && !tsumo) gr[idx].aperto = true;   // il tris preso con ron conta come aperto
          out.push({ forma: 'base', gruppi: meldG.concat(gr), coppia: dec.coppia, attesa: attesa, ancora: idx >= 0 ? gr[idx] : null });
        };
        if (dec.coppia === w) aggiungi(-1, 'tanki');
        for (var i = 0; i < hand.length; i++) {
          var g = hand[i], key, att;
          if (g.tipo === 'pung') {
            if (g.t !== w) continue;
            att = 'shanpon';
          } else {
            if (w < g.t || w > g.t + 2) continue;
            att = tipoAttesaChow(g, w);
          }
          key = g.tipo + g.t + att;
          if (visti[key]) continue;
          visti[key] = true;
          aggiungi(i, att);
        }
      } else if (dec.forma === 'settecoppie') {
        out.push({ forma: 'settecoppie', gruppi: [], coppie: dec.coppie, attesa: 'tanki' });
      } else if (dec.forma === 'orfani') {
        out.push({ forma: 'orfani', gruppi: [], coppia: dec.coppia, attesa: dec.coppia === w ? 'tredici' : 'singola' });
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ valutazione di una lettura
  function valutaLettura(L, X) {
    var R = X.R, ctx = X.ctx, menzen = X.menzen, tsumo = X.tsumo, tot = X.tot;
    var yaku = [], ym = [];      // yaku normali / yakuman
    var G = L.gruppi, i;
    var chows = G.filter(function (g) { return g.tipo === 'chow'; });
    var triss = G.filter(isTris);
    var kongs = G.filter(function (g) { return g.tipo === 'kong'; });
    var chiuseTris = triss.filter(function (g) { return !g.aperto; });
    var vp = 27 + ctx.ventoPosto, vw = 27 + ctx.ventoPrevalente;

    // --- proprieta' di tessere (valgono per tutte le forme)
    var haOnori = false, haTerminali = false, haSemplici = false, suitUsed = [false, false, false], tutteVerdi = true;
    for (var t = 0; t < 34; t++) {
      if (!tot[t]) continue;
      if (t >= 27) haOnori = true;
      else { suitUsed[(t / 9) | 0] = true; if (t % 9 === 0 || t % 9 === 8) haTerminali = true; else haSemplici = true; }
      if (!T.isVerde(t)) tutteVerdi = false;
    }
    var nSemi = suitUsed.filter(Boolean).length;
    var soloOnori = nSemi === 0;
    var senzaYao = !haOnori && !haTerminali;     // tanyao
    var tuttiYao = !haSemplici;                  // solo terminali e onori

    // --- yakuman
    if (L.forma === 'orfani') {
      ym.push(voce('kokushi', 13, (L.attesa === 'tredici' && R.yakumanDoppi) ? 2 : 1, L.attesa === 'tredici' ? 'attesa a 13 tessere' : null));
    }
    if (L.forma === 'base') {
      if (menzen && chiuseTris.length === 4) {
        ym.push(voce('suuankou', 13, (L.attesa === 'tanki' && R.yakumanDoppi) ? 2 : 1, L.attesa === 'tanki' ? 'attesa sulla coppia' : null));
      }
      var dr = triss.filter(function (g) { return g.t >= 31; }).length;
      if (dr === 3) ym.push(voce('daisangen', 13, 1));
      var vt = triss.filter(function (g) { return g.t >= 27 && g.t < 31; }).length;
      if (vt === 4) ym.push(voce('daisuushii', 13, R.yakumanDoppi ? 2 : 1));
      else if (vt === 3 && L.coppia >= 27 && L.coppia < 31) ym.push(voce('shousuushii', 13, 1));
      if (kongs.length === 4) ym.push(voce('suukantsu', 13, 1));
      if (triss.length === 4 && !haOnori && !haSemplici) ym.push(voce('chinroutou', 13, 1));
      if (X.chuuren) ym.push(voce('chuuren', 13, (X.chuuren === 'junsei' && R.yakumanDoppi) ? 2 : 1, X.chuuren === 'junsei' ? 'attesa a 9 tessere' : null));
    }
    if (soloOnori && (L.forma === 'base' || L.forma === 'settecoppie')) ym.push(voce('tsuuiisou', 13, 1));
    if (tutteVerdi && (L.forma === 'base' || L.forma === 'settecoppie')) ym.push(voce('ryuuiisou', 13, 1));
    if (ctx.tenhou && tsumo) ym.push(voce('tenhou', 13, 1));
    if (ctx.chiihou && tsumo) ym.push(voce('chiihou', 13, 1));

    if (ym.length) {
      var nYm = 0;
      for (i = 0; i < ym.length; i++) nYm += ym[i].yakuman;
      if (!R.yakumanSomma) nYm = Math.min(nYm, 1);
      return { L: L, yaku: ym, han: 13 * nYm, hanYaku: 13 * nYm, yakuman: nYm, fu: 0, fuVoci: [], fuGrezzi: 0, pinfu: false, dora: { dora: 0, kan: 0, ura: 0, rossi: 0 }, yakumanDettaglio: ym };
    }

    // --- yaku normali: situazione
    if (ctx.riichi && menzen) yaku.push(ctx.doppioRiichi ? voce('daburu', 2) : voce('riichi', 1));
    if (ctx.riichi && menzen && ctx.ippatsu) yaku.push(voce('ippatsu', 1));
    if (tsumo && menzen) yaku.push(voce('tsumo', 1));
    if (tsumo && ctx.rimpiazzoKong) yaku.push(voce('rinshan', 1));
    if (!tsumo && ctx.rubaKong) yaku.push(voce('chankan', 1));
    if (tsumo && ctx.ultimaPesca && !ctx.rimpiazzoKong) yaku.push(voce('haitei', 1));
    if (!tsumo && ctx.ultimoScarto && !ctx.rubaKong) yaku.push(voce('houtei', 1));

    // --- yaku di forma
    var pinfu = false;
    if (L.forma === 'settecoppie') {
      yaku.push(voce('chiitoitsu', 2));
    } else if (L.forma === 'base') {
      var parValore = L.coppia >= 31 || L.coppia === vp || L.coppia === vw;
      pinfu = menzen && chows.length === 4 && !parValore && L.attesa === 'ryanmen';
      if (pinfu) yaku.push(voce('pinfu', 1));

      // sequenze identiche
      if (menzen) {
        var cnt = {}, paia = 0;
        chows.forEach(function (g) { cnt[g.t] = (cnt[g.t] || 0) + 1; });
        for (var kk in cnt) paia += Math.floor(cnt[kk] / 2);
        if (paia >= 2) yaku.push(voce('ryanpeikou', 3));
        else if (paia === 1) yaku.push(voce('iipeikou', 1));
      }
      // tre colori, scala
      var st = {};
      chows.forEach(function (g) { st[g.t] = true; });
      for (var n = 0; n < 7; n++) if (st[n] && st[9 + n] && st[18 + n]) { yaku.push(voce('sanshoku', menzen ? 2 : 1)); break; }
      for (var s = 0; s < 3; s++) if (st[s * 9] && st[s * 9 + 3] && st[s * 9 + 6]) { yaku.push(voce('ittsu', menzen ? 2 : 1)); break; }
      // tre tris dello stesso numero
      var tn = {};
      triss.forEach(function (g) { if (g.t < 27) { tn[g.t % 9] = tn[g.t % 9] || {}; tn[g.t % 9][(g.t / 9) | 0] = true; } });
      for (var nn in tn) if (tn[nn][0] && tn[nn][1] && tn[nn][2]) { yaku.push(voce('doukou', 2)); break; }
      if (chiuseTris.length === 3) yaku.push(voce('sanankou', 2));
      if (kongs.length === 3) yaku.push(voce('sankantsu', 2));
      if (triss.length === 4) yaku.push(voce('toitoi', 2));
      // yakuhai
      triss.forEach(function (g) {
        if (g.t === 31) yaku.push(voce('haku', 1));
        else if (g.t === 32) yaku.push(voce('hatsu', 1));
        else if (g.t === 33) yaku.push(voce('chun', 1));
        else if (g.t >= 27) {
          if (g.t === vp) yaku.push(voce('jikaze', 1, 0, NOMI_VENTI[g.t - 27]));
          if (g.t === vw) yaku.push(voce('bakaze', 1, 0, NOMI_VENTI[g.t - 27]));
        }
      });
      var dTris = triss.filter(function (g) { return g.t >= 31; }).length;
      if (dTris === 2 && L.coppia >= 31) yaku.push(voce('shousangen', 2));
      // terminali in ogni gruppo
      var tuttiYaoGr = G.every(yaochuuGruppo) && L.coppia !== undefined && T.isOrfano(L.coppia);
      if (tuttiYaoGr) {
        if (chows.length > 0) yaku.push(haOnori ? voce('chanta', menzen ? 2 : 1) : voce('junchan', menzen ? 3 : 2));
      }
    }
    // yaku di tessere (tutte le forme)
    if (L.forma === 'base' || L.forma === 'settecoppie') {
      if (senzaYao && (R.kuitan || menzen)) yaku.push(voce('tanyao', 1));
      if (tuttiYao && (L.forma === 'settecoppie' || chows.length === 0) && haOnori) yaku.push(voce('honroutou', 2));
      if (nSemi === 1) yaku.push(haOnori ? voce('honitsu', menzen ? 3 : 2) : voce('chinitsu', menzen ? 6 : 5));
    }

    var hanYaku = 0;
    for (i = 0; i < yaku.length; i++) hanYaku += yaku[i].han;
    if (hanYaku === 0) return { L: L, yaku: [], han: 0, hanYaku: 0, yakuman: 0, fu: 0, fuVoci: [], fuGrezzi: 0, pinfu: pinfu, dora: { dora: 0, kan: 0, ura: 0, rossi: 0 }, senzaYaku: true };

    // --- dora
    var dora = { dora: 0, kan: 0, ura: 0, rossi: ctx.rossi | 0 };
    var ind = ctx.doraIndicatori || [], ura = ctx.uraIndicatori || [];
    for (i = 0; i < ind.length; i++) { var dd = T.successiva(ind[i]); if (i === 0) dora.dora += tot[dd]; else dora.kan += tot[dd]; }
    if (ctx.riichi) for (i = 0; i < ura.length; i++) dora.ura += tot[T.successiva(ura[i])];
    var han = hanYaku + dora.dora + dora.kan + dora.ura + dora.rossi;

    // --- fu
    var fuVoci = [], fu = 0;
    if (L.forma === 'settecoppie') { fuVoci.push({ voce: 'Sette coppie: fu fissi', fu: 25 }); fu = 25; }
    else {
      fuVoci.push({ voce: 'Base', fu: 20 }); fu = 20;
      if (menzen && !tsumo) { fuVoci.push({ voce: 'Ron a mano chiusa', fu: 10 }); fu += 10; }
      if (tsumo && !pinfu) { fuVoci.push({ voce: 'Tsumo', fu: 2 }); fu += 2; }
      G.forEach(function (g) {
        if (g.tipo === 'chow') return;
        var yao = T.isOrfano(g.t), f;
        if (g.tipo === 'kong') f = yao ? (g.aperto ? 16 : 32) : (g.aperto ? 8 : 16);
        else f = yao ? (g.aperto ? 4 : 8) : (g.aperto ? 2 : 4);
        var nome = (g.tipo === 'kong' ? 'Kan ' : 'Tris ') + (g.aperto ? 'aperto' : 'chiuso') + ' di ' + T.nome(g.t) + (yao ? (g.t >= 27 ? ' (onore: fu doppi)' : ' (terminale: fu doppi)') : '');
        if (g === L.ancora && !g.meld && g.aperto && g.tipo === 'pung') nome += ' (completato con il ron)';
        fuVoci.push({ voce: nome, fu: f }); fu += f;
      });
      var cp = L.coppia;
      var fCp = 0;
      if (cp >= 31) fCp = 2;
      else if (cp >= 27) {
        if (cp === vp && cp === vw) fCp = R.doppioVentoFu;
        else if (cp === vp || cp === vw) fCp = 2;
      }
      if (fCp) { fuVoci.push({ voce: 'Coppia di valore (' + T.nome(cp) + ')', fu: fCp }); fu += fCp; }
      if (L.attesa === 'kanchan') { fuVoci.push({ voce: 'Attesa a buco (kanchan)', fu: 2 }); fu += 2; }
      else if (L.attesa === 'penchan') { fuVoci.push({ voce: 'Attesa di bordo (penchan)', fu: 2 }); fu += 2; }
      else if (L.attesa === 'tanki') { fuVoci.push({ voce: 'Attesa sulla coppia (tanki)', fu: 2 }); fu += 2; }
      if (!menzen && fu === 20 && R.fuAperto30) { fuVoci.push({ voce: 'Mano aperta senza altri fu: si porta a 30', fu: 10 }); fu += 10; }
    }
    var fuGrezzi = fu;
    var fuArr = L.forma === 'settecoppie' ? 25 : ceil10(fu);
    if (fuArr !== fu) fuVoci.push({ voce: 'Arrotondamento alla decina', fu: fuArr - fu });
    return { L: L, yaku: yaku, han: han, hanYaku: hanYaku, yakuman: 0, fu: fuArr, fuVoci: fuVoci, fuGrezzi: fuGrezzi, pinfu: pinfu, dora: dora };
  }

  // ------------------------------------------------------------------ valutazione completa
  function valuta(ingresso, regolePunti_) {
    var R = (typeof regolePunti_ === 'string' || !regolePunti_) ? regolePunti(regolePunti_ || 'online') : regolePunti_;
    var ctx = ingresso.contesto;
    var comb = ingresso.combinazioni || ctx.combinazioni || [];
    var nascoste = new Int8Array(34);
    for (var i = 0; i < 34; i++) nascoste[i] = ingresso.mano[i] | 0;
    var w = ctx.tessera;
    var tsumo = ctx.modo === 'tsumo';
    var k = comb.length;
    var res = { vince: false, motivo: '', yaku: [], han: 0, fu: 0, yakuman: 0, limite: '', base: 0, pagamenti: null, incasso: 0, testo: [] };
    if (T.totale(nascoste) !== 14 - 3 * k) { res.motivo = 'La mano non ha il numero giusto di tessere.'; res.testo = [res.motivo]; return res; }
    if (!nascoste[w]) { res.motivo = 'La tessera vincente non e\' nella mano.'; res.testo = [res.motivo]; return res; }
    var meldG = gruppiDaCombinazioni(comb);
    var menzen = meldG.every(function (g) { return !g.aperto; });
    // tutte le tessere (kong = 4)
    var tot = new Int8Array(nascoste);
    comb.forEach(function (m) { var v = M.tessereDi(m); for (var j = 0; j < v.length; j++) tot[v[j]]++; });

    var forme = letture(nascoste, meldG, w, tsumo);
    if (!forme.length) { res.motivo = 'La mano non e\' completa.'; res.testo = [res.motivo]; return res; }

    // nove porte: mano chiusa di un solo seme 1112345678999 + una
    var chuuren = null;
    if (k === 0) {
      for (var s = 0; s < 3 && !chuuren; s++) {
        var base9 = [3, 1, 1, 1, 1, 1, 1, 1, 3], ok = true, extra = -1;
        for (var q = 0; q < 34 && ok; q++) if (tot[q] && ((q / 9) | 0) !== s) ok = false;
        if (!ok) continue;
        for (var n = 0; n < 9 && ok; n++) {
          var d = tot[s * 9 + n] - base9[n];
          if (d < 0) ok = false; else if (d === 1) extra = s * 9 + n; else if (d > 1) ok = false;
        }
        if (ok && extra >= 0) chuuren = (extra === w) ? 'junsei' : 'normale';
      }
    }

    var X = { R: R, ctx: ctx, menzen: menzen, tsumo: tsumo, tot: tot, chuuren: chuuren };
    var cand = [], senzaYaku = false;
    for (i = 0; i < forme.length; i++) {
      var v = valutaLettura(forme[i], X);
      if (v.han > 0 || v.yakuman > 0) cand.push(v); else senzaYaku = true;
    }
    // renhou (se previsto dal regolamento)
    if (R.renhou && ctx.renhou && !tsumo && menzen && !cand.some(function (c) { return c.yakuman > 0; })) {
      var l0 = forme[0];
      cand.push({ L: l0, yaku: [voce('renhou', 5)], han: 5, hanYaku: 5, yakuman: 0, fu: 30, fuVoci: [{ voce: 'Non conta: il renhou vale un mangan', fu: 0 }], fuGrezzi: 0, pinfu: false, dora: { dora: 0, kan: 0, ura: 0, rossi: 0 } });
    }
    if (!cand.length) {
      res.motivo = 'Nessuno yaku: la mano e\' completa ma non si puo\' vincere.';
      res.completaSenzaYaku = true; res.testo = [res.motivo];
      return res;
    }
    var mazz = !!ctx.mazziere;
    cand.forEach(function (c) {
      var vb = valoreBase(c.han, c.fu, c.yakuman, R);
      c.base = vb.base; c.limite = vb.limite;
      c.pagamenti = pagamentiDa(vb.base, mazz, tsumo);
    });
    cand.sort(function (a, b) {
      if (b.pagamenti.totale !== a.pagamenti.totale) return b.pagamenti.totale - a.pagamenti.totale;
      // a parita' di punti: lo yakuman vero batte il 13+ han contato (kazoe), poi piu' han, poi piu' fu
      if ((b.yakuman > 0) !== (a.yakuman > 0)) return (b.yakuman > 0 ? 1 : 0) - (a.yakuman > 0 ? 1 : 0);
      if (b.han !== a.han) return b.han - a.han;
      return b.fu - a.fu;
    });
    var best = cand[0];
    res.vince = true;
    res.yaku = best.yaku; res.han = best.han; res.hanYaku = best.hanYaku; res.dora = best.dora;
    res.yakuman = best.yakuman; res.yakumanDettaglio = best.yakumanDettaglio || null;
    res.fu = best.fu; res.fuVoci = best.fuVoci; res.fuGrezzi = best.fuGrezzi;
    res.limite = best.limite; res.base = best.base; res.pagamenti = best.pagamenti;
    res.lettura = descriviLettura(best.L, tsumo, w);
    res.valore = best.pagamenti.totale;
    res.mazziere = mazz; res.tsumo = tsumo; res.menzen = menzen;
    var honba = ingresso.honba | 0, bast = ingresso.bastoncini | 0;
    res.incasso = best.pagamenti.totale + 300 * honba + 1000 * bast;
    res.testo = spiega(res);
    return res;
  }

  function descriviLettura(L, tsumo, w) {
    var d = { forma: L.forma, attesa: L.attesa, testo: '' };
    var NOMI_ATTESA = { ryanmen: 'attesa doppia (ryanmen)', kanchan: 'attesa a buco (kanchan)', penchan: 'attesa di bordo (penchan)', shanpon: 'attesa su due coppie (shanpon)', tanki: 'attesa sulla coppia (tanki)', tredici: 'attesa a 13 tessere', singola: 'attesa su una tessera' };
    if (L.forma === 'base') {
      d.gruppi = L.gruppi.map(function (g) { return { tessere: gruppoTesto(g), tipo: g.tipo, aperto: g.aperto, dichiarato: g.meld }; });
      d.coppia = T.formatta([L.coppia, L.coppia]);
      d.testo = 'Gruppi: ' + L.gruppi.map(function (g) { return gruppoTesto(g) + (g.meld ? (g.aperto ? ' (chiamato)' : ' (kan chiuso)') : ''); }).join(', ') +
        '; coppia ' + d.coppia + '; ' + NOMI_ATTESA[L.attesa] + ' su ' + T.nome(w) + '.';
    } else if (L.forma === 'settecoppie') {
      d.testo = 'Sette coppie: ' + T.formatta(L.coppie.reduce(function (a, t) { a.push(t, t); return a; }, [])) + '.';
    } else {
      d.testo = 'Tredici orfani con coppia ' + T.nome(L.coppia) + '; ' + NOMI_ATTESA[L.attesa] + '.';
    }
    return d;
  }

  // ------------------------------------------------------------------ spiegazione in italiano
  function spiega(r) {
    var out = [];
    if (!r.vince) { out.push(r.motivo || 'Non vince.'); return out; }
    out.push((r.menzen ? 'Mano chiusa' : 'Mano aperta') + ', vittoria per ' + (r.tsumo ? 'tsumo (tessera pescata)' : 'ron (tessera scartata da un avversario)') + (r.mazziere ? ', vincitore mazziere' : ', vincitore non mazziere') + '.');
    out.push(r.lettura.testo);
    if (r.yakuman > 0) {
      out.push('Yakuman: ' + r.yaku.map(function (y) { return y.nome + ' - ' + y.italiano + (y.yakuman === 2 ? ' (doppio)' : ''); }).join('; ') + '.');
      out.push('Gli altri yaku e i dora non si contano insieme a uno yakuman.');
    } else {
      out.push('Yaku:');
      r.yaku.forEach(function (y) { out.push('  ' + y.nome + ' - ' + y.italiano + ': ' + y.han + ' han'); });
      var d = r.dora, vd = [];
      if (d.dora) vd.push('dora ' + d.dora);
      if (d.kan) vd.push('kan-dora ' + d.kan);
      if (d.ura) vd.push('ura-dora ' + d.ura);
      if (d.rossi) vd.push('cinque rossi ' + d.rossi);
      if (vd.length) out.push('Bonus (non sono yaku): ' + vd.join(', ') + '.');
      out.push('Totale: ' + r.han + ' han.');
      if (r.han < 5) {
        out.push('Fu:');
        r.fuVoci.forEach(function (f) { out.push('  ' + f.voce + ': ' + (f.fu > 0 ? '+' : '') + f.fu); });
        out.push('Totale: ' + r.fu + ' fu.');
      } else out.push('Con 5 han o piu\' i fu non contano.');
    }
    if (r.limite) out.push('Valore: ' + r.limite + ', punti base ' + fmt(r.base) + '.');
    else out.push('Punti base: ' + r.fu + ' x 2^(' + r.han + '+2) = ' + fmt(r.fu * Math.pow(2, r.han + 2)) + '.');
    var p = r.pagamenti;
    if (p.tipo === 'ron') out.push('Paga chi ha scartato: ' + fmt(p.ron) + ' punti.');
    else if (r.mazziere) out.push('Tsumo: ognuno dei tre avversari paga ' + fmt(p.tsumoAltri) + ' (totale ' + fmt(p.totale) + ').');
    else out.push('Tsumo: il mazziere paga ' + fmt(p.tsumoMazziere) + ', gli altri due ' + fmt(p.tsumoAltri) + ' ciascuno (totale ' + fmt(p.totale) + ').');
    return out;
  }

  // ------------------------------------------------------------------ responsabilita' (pao)
  /**
   * Chi e' responsabile del pagamento (pao) per un daisangen / daisuushii (e suukantsu se previsto)?
   * vincitore = voce di tavolo.risultato.vincitori (con 'combinazioni'); risultato = valuta(...).
   * Ritorna {g, yaku:'daisangen'|...} oppure null. Responsabile e' chi ha scartato la tessera che ha completato il terzo
   * gruppo di draghi (o il quarto di venti, o il quarto kan) con gli altri gruppi gia' in vista.
   */
  function responsabile(vincitore, ris, R) {
    R = R && typeof R === 'object' ? R : regolePunti(R || 'online');
    if (!ris || !ris.vince || !ris.yakuman || !ris.yaku) return null;
    var comb = (vincitore.combinazioni || []).slice().sort(function (a, b) { return (a.ordine || 0) - (b.ordine || 0); });
    function terzo(filtro, n, id) {
      if (R.pao.indexOf(id) < 0) return null;
      if (!ris.yaku.some(function (y) { return y.id === id; })) return null;
      var v = comb.filter(filtro);
      if (v.length < n) return null;
      var u = v[n - 1];
      if (u.daG === null || u.daG === undefined) return null;
      if (u.daG === vincitore.g) return null;
      return { g: u.daG, yaku: id };
    }
    return terzo(function (m) { return m.tipo !== 'chow' && m.t >= 31; }, 3, 'daisangen') ||
      terzo(function (m) { return m.tipo !== 'chow' && m.t >= 27 && m.t < 31; }, 4, 'daisuushii') ||
      terzo(function (m) { return m.tipo === 'kong'; }, 4, 'suukantsu');
  }

  // ------------------------------------------------------------------ comodita'
  /** valutaStringa('234m567p..99s [123m<]', {tsumo:true, ...}, 'online'): mano in notazione di MJ.mano.parse (tessera vincente in mano). */
  function valutaStringa(s, spec, preset) {
    var p = M.parse(s);
    spec = spec || {};
    if (spec.tessera === undefined) throw new Error('Serve la tessera vincente (spec.tessera)');
    var tess = typeof spec.tessera === 'string' ? T.id(spec.tessera) : spec.tessera;
    var sp = {};
    for (var k in spec) sp[k] = spec[k];
    sp.tessera = tess;
    function conv(a) { return (a || []).map(function (x) { return typeof x === 'string' ? T.id(x) : x; }); }
    sp.doraIndicatori = conv(spec.doraIndicatori);
    sp.uraIndicatori = conv(spec.uraIndicatori);
    return valuta({ mano: p.nascoste, combinazioni: p.combinazioni, contesto: contesto(sp), honba: spec.honba, bastoncini: spec.bastoncini }, preset);
  }

  // ------------------------------------------------------------------ ganci per il tavolo
  function collega(punti) {
    var R = typeof punti === 'object' ? punti : regolePunti(punti);
    function calc(tavolo, g, ctx) {
      var p = tavolo.g[g];
      var m = new Int8Array(p.mano);
      if (ctx.modo === 'ron') m[ctx.tessera]++;
      return valuta({ mano: m, combinazioni: p.combinazioni, contesto: ctx }, R);
    }
    return {
      puoVincere: function (tavolo, g, ctx) { return calc(tavolo, g, ctx).vince; },
      valoreVittoria: function (tavolo, g, ctx) { var v = calc(tavolo, g, ctx); return v.vince ? v.valore : 0; }
    };
  }

  /** Regole per MJ.tavolo.nuovo(): preset ('online'|'ema'|'wrc') con i ganci dei punteggi collegati. */
  function regole(nomePreset, modifiche) {
    var p = PRESET[nomePreset || 'online'];
    if (!p) throw new Error('Preset sconosciuto: ' + nomePreset);
    var r = MJ.tavolo.regole('riichi', p.tavolo);
    var h = collega(p.punti);
    r.puoVincere = h.puoVincere; r.valoreVittoria = h.valoreVittoria;
    r.punti = copia(p.punti); r.preset = p.nome;
    if (modifiche) for (var k in modifiche) r[k] = modifiche[k];
    return r;
  }

  MJ.punti.riichi = {
    PRESET: PRESET, YAKU: YAKU,
    regolePunti: regolePunti, regole: regole, collega: collega,
    valuta: valuta, valutaStringa: valutaStringa, contesto: contesto,
    valoreBase: valoreBase, pagamentiDa: pagamentiDa, tabellaPunti: tabellaPunti, spiega: spiega, responsabile: responsabile,
    formatta: fmt
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
