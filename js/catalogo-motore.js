/* Majiang - catalogo degli esercizi: lettura dei dati, spiegazioni e controllo.
 *
 * MJ.catalogo.decodifica(reg, rec)  -> "passo" nella forma delle prove di MJ.comp.prova (js/prove-ui.js)
 * MJ.catalogo.verifica(reg, rec)    -> elenco dei problemi trovati (vuoto = esercizio giusto), ricalcolando TUTTO da zero
 * MJ.catalogo.id(rec)               -> codice stabile dell'esercizio (dipende solo dal contenuto)
 *
 * Regolamenti (reg): 'riichi' | 'hk' | 'mcr' (come nell'app; 'hongkong' e' accettato).
 *
 * UN ESERCIZIO E' UN ARRAY COMPATTO:  [tipo, livello, tema, ...dati]
 *   tipo     r riconosci   t tocca   m forma   c completa   a attese   s scarta   p punti (anche fu)
 *            v puo' vincere?   k quale combinazione   u furiten   d difesa
 *   livello  1 (primi passi) ... 10 (esperto)
 *   tema     tes for fin att spe sca ape pun val fu fur dif fio  (vedi TEMI)
 * Dati di ogni tipo (le mani sono scritte come in MJ.mano.parse):
 *   r  tessera, "opzioni separate da spazio"
 *   t  tipo di domanda ('n:7p', 'T', 'O', ...; vedi provaTocca), "tessere mostrate"
 *   m  "tessere" (2-4)
 *   c  mano (14-3k tessere nascoste + combinazioni scoperte)
 *   a  mano (13-3k tessere nascoste + combinazioni scoperte)
 *   s  mano (13-3k), tessera pescata, "scarti ottimi", "scarti accettabili"
 *   p  mano (con la tessera vincente), vincente, ctx, chiede ('han'|'faan'|'punti'|'incasso'|'fu'), risposta, [opzioni]
 *   v  mano, vincente, ctx, 1 = si puo' vincere / 0 = no
 *   k  mano, vincente, ctx, [opzioni testo], indice giusta
 *   u  mano (13), "scarti"
 *   d  sotto-tipo ('g' 'm' 'o' 's'), "tessere (14)", "scarti del riichi", "scarti dell'altro riichi o ''", "altre tessere viste"
 *   ctx = [modo 0 scarto/1 pesca, posto 0-3, giro 0-3, "condizioni", "indicatori dora", "fiori"]
 *         condizioni: r riichi, i ippatsu (con riichi), h ultima tessera (muro o scarto), k kong rubato, x rimpiazzo del kong
 *
 * Script classico: definisce solo MJ.catalogo. Richiede tessere.js, mano.js, tavolo.js, punti-*.js, calcolo-ui.js.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  var T = MJ.tessere, M = MJ.mano;

  var PROFILO = { riichi: 'riichi', hk: 'hongkong', hongkong: 'hongkong', mcr: 'mcr' };
  var REGAPP = { riichi: 'riichi', hk: 'hk', hongkong: 'hk', mcr: 'mcr' };
  function reg3(r) { return REGAPP[r] || r; }

  var TIPI = { r: 'riconosci', t: 'tocca', m: 'forma', c: 'completa', a: 'attese', s: 'scarta', p: 'punti', v: 'vincere', k: 'combinazione', u: 'furiten', d: 'difesa' };

  // temi (per le vie "per tema"): nome per ogni regolamento
  var TEMI = {
    tes: ['Le tessere', 'Riconoscere ogni tessera e le sue famiglie'],
    for: ['Sequenze, tris e coppie', 'Che cosa è una combinazione'],
    fin: ['Mano completa?', 'Riconoscere una mano chiusa'],
    att: ['Che cosa aspetti?', 'Tutte le tessere che ti fanno vincere'],
    spe: ['Forme speciali', 'Sette coppie, tredici orfani, nove porte e le altre'],
    sca: ['Che tessera scarti?', 'La mossa più efficiente'],
    ape: ['Con combinazioni scoperte', 'Mani con chii, pon o kan già fatti'],
    val: ['Le combinazioni di punti', 'Quali yaku, faan o fan ha la mano'],
    pun: ['Quanto vale?', 'Contare i punti della mano'],
    fu: ['Contare i fu', 'I fu del riichi voce per voce'],
    fur: ['Furiten', 'Quando non puoi vincere sullo scarto'],
    dif: ['Difendersi', 'Scarti sicuri contro il riichi'],
    fio: ['Fiori e stagioni', 'Le otto tessere speciali del set']
  };
  var TEMI_REG = {
    riichi: { val: ['Gli yaku', 'Quali yaku ha la mano'] },
    hk: { val: ['Le combinazioni (faan)', 'Quali combinazioni valgono faan'] },
    mcr: { val: ['Le combinazioni (fan)', 'Quali delle 81 combinazioni ha la mano'] }
  };
  var ORDINE_TEMI = {
    riichi: ['tes', 'for', 'fin', 'att', 'spe', 'sca', 'ape', 'val', 'pun', 'fu', 'fur', 'dif'],
    hk: ['tes', 'fio', 'for', 'fin', 'att', 'sca', 'ape', 'val', 'pun'],
    mcr: ['tes', 'fio', 'for', 'fin', 'att', 'spe', 'sca', 'ape', 'val', 'pun']
  };
  function nomeTema(reg, t) { var r = TEMI_REG[reg3(reg)] || {}; return (r[t] || TEMI[t] || [t, ''])[0]; }
  function descTema(reg, t) { var r = TEMI_REG[reg3(reg)] || {}; return (r[t] || TEMI[t] || [t, ''])[1]; }

  // ------------------------------------------------------------------ piccoli aiuti
  var VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];
  var CODVENTO = ['1z', '2z', '3z', '4z'];
  function nm(code) { return T.nome(T.id(code)); }
  // nome con articolo: "il 7 di cerchi", "il vento Ovest", "il drago rosso", "la Primavera"
  function art(code) {
    var t = T.id(code);
    if (t < 27) { var n = (t % 9) + 1; return (n === 1 || n === 8 ? "l'" : 'il ') + T.nome(t); }
    if (t < 31) return 'il vento ' + T.nome(t);
    if (t < 34) return 'il ' + T.nome(t).toLowerCase();
    if (t < 38) return 'la stagione ' + T.nome(t);
    return 'il fiore ' + T.nome(t);
  }
  function nomi(codes) { return codes.map(nm); }
  function elenco(v) { v = v.slice(); if (v.length < 2) return v.join(''); return v.slice(0, -1).join(', ') + ' e ' + v[v.length - 1]; }
  function ids(str) { return str ? T.parse(str) : []; }
  function codes(str) { return ids(str).map(T.str); }
  function fmt(idsArr) { return T.formatta(idsArr); }
  function opt(reg, k) { return M.opzioni({ profilo: PROFILO[reg] || 'riichi', scoperte: k || 0 }); }
  function conta(str) { return M.parse(str); }
  function numeroSeme(t) { return t < 27 ? (t % 9) + 1 : 0; }
  var SEMI = ['caratteri', 'cerchi', 'bambù'];
  function testoChow(t) { var n = (t % 9) + 1; return n + '-' + (n + 1) + '-' + (n + 2) + ' di ' + SEMI[(t / 9) | 0]; }
  function parole(shanten) {
    return shanten <= 0 ? 'sei pronto (aspetti una tessera per vincere)' : shanten === 1 ? 'ti manca un passo per essere pronto' : 'ti mancano ' + shanten + ' passi per essere pronto';
  }
  function hash(str) {   // due impronte a 32 bit (FNV-1a con due punti di partenza): collisioni impossibili in pratica
    var a = 0x811c9dc5, b = 0x9747b28c;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      a ^= c; a = Math.imul(a, 0x01000193) >>> 0;
      b ^= c; b = Math.imul(b, 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0;
    }
    return a.toString(36) + b.toString(36);
  }
  function idRec(rec) { return hash(JSON.stringify(rec)); }
  function senzaDoppi(a) { var v = {}, o = []; a.forEach(function (x) { if (!v[x]) { v[x] = 1; o.push(x); } }); return o; }

  // ------------------------------------------------------------------ contesto di una vincita
  var CONDIZIONI = { r: 'riichi', i: 'ippatsu', k: 'kong rubato', x: 'rimpiazzo del kong' };
  function condizioniDi(ctx) {
    var s = ctx[3] || '', out = [];
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === 'h') out.push(ctx[0] ? 'ultima tessera del muro' : 'ultimo scarto');
      else if (CONDIZIONI[ch]) out.push(CONDIZIONI[ch]);
    }
    return out;
  }
  // l'oggetto "passo" (specifica della vincita) che capiscono MJ.comp e MJ.calcolo
  function specPunti(rec) {
    var ctx = rec[5];
    return { mano: rec[3], vincente: rec[4], modo: ctx[0] ? 'pesca' : 'scarto', posto: CODVENTO[ctx[1]], giro: CODVENTO[ctx[2]],
      condizioni: condizioniDi(ctx), dora: ids(ctx[4]).map(T.str), fiori: ids(ctx[5]).map(T.str) };
  }
  function calcolaPunti(reg, rec) {
    var p = specPunti(rec);
    return MJ.calcolo.valuta(MJ.calcolo.specDaPasso(reg3(reg), p));
  }
  // frase che descrive la situazione di una vincita
  function situazione(reg, rec) {
    var ctx = rec[5], parts = [];
    parts.push('Sei ' + VENTI[ctx[1]] + ' nel giro di ' + VENTI[ctx[2]] + '.');
    parts.push(ctx[0] ? 'La tessera vincente è ' + art(rec[4]) + ', pescata dal muro.' : 'La tessera vincente è ' + art(rec[4]) + ', presa dallo scarto di un avversario.');
    var c = condizioniDi(ctx);
    if (c.length) parts.push(c.map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }).join(', ') + '.');
    if (ctx[4]) parts.push('Indicatori del dora: ' + elenco(ids(ctx[4]).map(function (t) { return T.nome(t); })) + '.');
    if (ctx[5]) parts.push('Fuori dalla mano hai ' + elenco(ids(ctx[5]).map(function (t) { return T.nome(t); })) + '.');
    return parts.join(' ');
  }
  function riepilogoVoci(reg, calc) {
    var sum = 0, parti = [], ok = true;
    calc.voci.forEach(function (v) {
      var pezzi = String(v.nome).split(' · '), nome = (reg3(reg) === 'hk' && pezzi.length > 1 ? pezzi[1] : pezzi[0]).replace(/ \(.*\)$/, '');
      var n = parseInt(v.val, 10);
      if (!(n >= 0) || /limite|yakuman/.test(v.val)) { ok = false; parti.push(nome); return; }
      // MCR: "valore × volte"
      var m = /^(\d+) × (\d+)$/.exec(v.val);
      if (m) n = (+m[1]) * (+m[2]);
      sum += n; parti.push(nome + ' ' + n);
    });
    return { testo: parti.join(' + '), somma: sum, esatto: ok };
  }

  // ------------------------------------------------------------------ lettura di una mano completa (per le spiegazioni)
  function testoCombinazione(c) {
    if (c.tipo === 'chow') return 'sequenza ' + testoChow(c.t);
    if (c.tipo === 'pung') return 'tris di ' + T.nome(c.t);
    return 'kong di ' + T.nome(c.t);
  }
  function leggiMano(reg, nascoste, comb) {
    var o = opt(reg, comb.length), sc = M.scomponi(nascoste, o);
    if (!sc.length) return '';
    var s = sc[0], parts = comb.map(testoCombinazione);
    if (s.forma === 'base') {
      s.combinazioni.forEach(function (c) { parts.push(testoCombinazione(c)); });
      parts.push('coppia di ' + T.nome(s.coppia));
      var altra = sc.filter(function (x) { return x.forma === 'settecoppie'; })[0];
      return parts.join('; ') + (altra ? ' (la mano si legge anche come sette coppie)' : '');
    }
    if (s.forma === 'settecoppie') return 'sette coppie: ' + s.coppie.map(function (t) { return T.nome(t); }).join(', ');
    if (s.forma === 'orfani') return 'tredici orfani, con la coppia di ' + T.nome(s.coppia);
    if (s.forma === 'annodate') return s.maggiore ? 'onori e tessere annodate (maggiore)' : 'onori e tessere annodate';
    if (s.forma === 'annodata') {
      var p = ['la scala annodata'];
      s.combinazioni.forEach(function (c) { p.push(testoCombinazione(c)); });
      parts = parts.concat(p);
      parts.push('coppia di ' + T.nome(s.coppia));
      return parts.join('; ');
    }
    return '';
  }
  // come una tessera completa la mano in attesa
  function comeCompleta(reg, nascoste, comb, w) {
    var o = opt(reg, comb.length), c = new Int8Array(nascoste); c[w]++;
    var sc = M.scomponi(c, o);
    if (!sc.length) return '';
    var pref = null, i;
    // si preferisce la lettura in cui la tessera completa una sequenza, poi un tris, poi la coppia
    function ruolo(s) {
      if (s.forma !== 'base') return 3;
      for (var j = 0; j < s.combinazioni.length; j++) { var x = s.combinazioni[j]; if (x.tipo === 'chow' && w >= x.t && w <= x.t + 2) return 0; }
      for (var j2 = 0; j2 < s.combinazioni.length; j2++) { var y = s.combinazioni[j2]; if (y.tipo === 'pung' && y.t === w) return 1; }
      return s.coppia === w ? 2 : 4;
    }
    sc.forEach(function (s) { if (!pref || ruolo(s) < ruolo(pref)) pref = s; });
    var r = ruolo(pref);
    if (pref.forma === 'settecoppie') return 'fa la settima coppia';
    if (pref.forma === 'orfani') return 'completa i tredici orfani';
    if (pref.forma === 'annodate') return 'completa le tessere annodate';
    if (pref.forma === 'annodata') return 'completa la scala annodata';
    if (r === 0) { for (i = 0; i < pref.combinazioni.length; i++) { var x = pref.combinazioni[i]; if (x.tipo === 'chow' && w >= x.t && w <= x.t + 2) return 'completa la ' + testoCombinazione(x); } }
    if (r === 1) return 'fa il tris di ' + T.nome(w);
    if (r === 2) return 'fa la coppia di ' + T.nome(w);
    return 'completa la mano';
  }

  // ------------------------------------------------------------------ riconosci
  function spiegaTessera(code) {
    var t = T.id(code), n = T.nome(t), han = T.cinese(t), sc = T.scrittaSet(t);
    if (t < 27) {
      var s = (t / 9) | 0, num = (t % 9) + 1;
      if (s === 0) return n + ': il segno rosso 萬 dice «caratteri», il numero nell\'angolo è ' + num + '.';
      if (s === 1) return n + ': sono monete viste dall\'alto, il numero nell\'angolo è ' + num + '.';
      return n + ': ' + (num === 1 ? 'l\'1 di bambù è un uccello, non un bastoncino.' : 'bastoncini di bambù, il numero nell\'angolo è ' + num + '.');
    }
    if (t < 31) return n + ' (' + han + '): sul tuo set c\'è la scritta ' + sc + '.';
    if (t === 31) return 'Drago bianco: la tessera quasi vuota, con la scritta WHITE.';
    if (t === 32) return 'Drago verde (' + han + '): carattere verde e scritta GREEN.';
    if (t === 33) return 'Drago rosso (' + han + '): carattere rosso e scritta RED.';
    var posto = VENTI[T.postoFiore(t)];
    return n + ' (' + han + '): è ' + (t < 38 ? 'una stagione' : 'un fiore') + ' e corrisponde al posto ' + posto + '. Sul set c\'è la scritta ' + sc + '.';
  }
  function passoRiconosci(rec) {
    return { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: rec[3], opzioni: rec[4].split(' '), risposta: rec[3], spiegazione: spiegaTessera(rec[3]) };
  }

  // ------------------------------------------------------------------ tocca
  // kind: 'n:CODICE' una tessera; 'T' terminali; 'O' onori; 'D' draghi; 'V' venti; 'S' semplici; 'Pa' pari; 'Di' dispari;
  //       'Z:m|p|s' un seme; 'F' fiori e stagioni; 'G' tessere verdi; 'q:CODICE CODICE' completa una sequenza con le due tessere date;
  //       'd:CODICE' dora (indicatore); 'fp:N' fiori del posto N (0-3).
  var TOCCA = {
    T: { dom: 'Tocca tutte le tessere terminali.', f: function (t) { return T.isTerminale(t); }, sp: 'I terminali sono gli 1 e i 9 dei tre semi: ' },
    O: { dom: 'Tocca tutti gli onori.', f: function (t) { return T.isOnore(t); }, sp: 'Gli onori sono i quattro venti e i tre draghi: ' },
    D: { dom: 'Tocca tutti i draghi.', f: function (t) { return T.isDrago(t); }, sp: 'I draghi sono bianco, verde e rosso: ' },
    V: { dom: 'Tocca tutti i venti.', f: function (t) { return T.isVento(t); }, sp: 'I venti sono Est, Sud, Ovest e Nord: ' },
    S: { dom: 'Tocca tutte le tessere semplici.', f: function (t) { return T.isSemplice(t); }, sp: 'Le semplici sono i numeri da 2 a 8 dei tre semi (1, 9 e onori no): ' },
    Pa: { dom: 'Tocca tutte le tessere con un numero pari.', f: function (t) { return t < 27 && (t % 9) % 2 === 1; }, sp: 'Pari: 2, 4, 6 e 8 dei semi: ' },
    Di: { dom: 'Tocca tutte le tessere con un numero dispari.', f: function (t) { return t < 27 && (t % 9) % 2 === 0; }, sp: 'Dispari: 1, 3, 5, 7 e 9 dei semi: ' },
    'Z:m': { dom: 'Tocca tutti i caratteri.', f: function (t) { return t < 9; }, sp: 'I caratteri portano il segno rosso 萬: ' },
    'Z:p': { dom: 'Tocca tutti i cerchi.', f: function (t) { return t >= 9 && t < 18; }, sp: 'I cerchi sono le monete: ' },
    'Z:s': { dom: 'Tocca tutti i bambù.', f: function (t) { return t >= 18 && t < 27; }, sp: 'I bambù sono i bastoncini (e l\'uccello dell\'1): ' },
    F: { dom: 'Tocca tutti i fiori e le stagioni.', f: function (t) { return t >= 34; }, sp: 'Fiori e stagioni sono le otto tessere speciali del set: ' },
    G: { dom: 'Tocca tutte le tessere interamente verdi.', f: function (t) { return T.isVerde(t); }, sp: 'Sono verdi solo 2, 3, 4, 6 e 8 di bambù e il drago verde: ' }
  };
  function rispostaTocca(kind, tessere) {
    var cs = codes(tessere);
    if (kind.indexOf('n:') === 0) return cs.filter(function (c) { return c === kind.slice(2); });
    if (TOCCA[kind]) return cs.filter(function (c) { return TOCCA[kind].f(T.id(c)); });
    if (kind.indexOf('q:') === 0) {
      var d = ids(kind.slice(2).replace(/ /g, '')).sort(function (a, b) { return a - b; });
      return cs.filter(function (c) {
        var t = T.id(c);
        if (t >= 27 || t >= 34) return false;
        var tri = [d[0], d[1], t].sort(function (a, b) { return a - b; });
        return tri[1] === tri[0] + 1 && tri[2] === tri[1] + 1 && ((tri[0] / 9) | 0) === ((tri[2] / 9) | 0);
      });
    }
    if (kind.indexOf('d:') === 0) { var dd = T.successiva(T.id(kind.slice(2))); return cs.filter(function (c) { return T.id(c) === dd; }); }
    if (kind.indexOf('fp:') === 0) { var p = +kind.slice(3); return cs.filter(function (c) { return T.postoFiore(T.id(c)) === p; }); }
    return [];
  }
  function passoTocca(rec) {
    var kind = rec[3], tess = rec[4], risp = rispostaTocca(kind, tess), dom, sp, tutte = false;
    if (kind.indexOf('n:') === 0) {
      var cod = kind.slice(2);
      dom = 'Tocca ' + art(cod) + '.'; sp = spiegaTessera(cod);
    } else if (TOCCA[kind]) {
      dom = TOCCA[kind].dom; tutte = true;
      sp = TOCCA[kind].sp + (risp.length ? elenco(nomi(senzaDoppi(risp))) + '.' : 'qui non ce n\'è nessuna.');
    } else if (kind.indexOf('q:') === 0) {
      var dc = codes(kind.slice(2).replace(/ /g, ''));
      dom = 'Hai ' + nm(dc[0]) + ' e ' + nm(dc[1]) + '. Tocca tutte le tessere che ci fanno una sequenza.'; tutte = true;
      sp = 'Una sequenza ha tre numeri di fila dello stesso seme: ' + (risp.length ? 'ti servono ' + elenco(nomi(senzaDoppi(risp))) + '.' : 'qui nessuna va bene.');
    } else if (kind.indexOf('d:') === 0) {
      var ind = kind.slice(2);
      dom = 'L\'indicatore del dora è ' + nm(ind) + '. Tocca il dora.';
      var dd = T.str(T.successiva(T.id(ind)));
      sp = 'Il dora è la tessera dopo l\'indicatore: ' + nm(dd) + '. Dopo il 9 si torna all\'1; i venti vanno Est, Sud, Ovest, Nord; i draghi bianco, verde, rosso.';
    } else if (kind.indexOf('fp:') === 0) {
      var po = +kind.slice(3);
      dom = 'Sei ' + VENTI[po] + '. Tocca i due fiori del tuo posto.'; tutte = true;
      sp = 'Ogni fiore e ogni stagione ha un numero da 1 a 4: 1 Est, 2 Sud, 3 Ovest, 4 Nord. Per ' + VENTI[po] + ' sono ' + elenco(nomi(risp)) + '.';
    }
    return { tipo: 'tocca', domanda: dom, tessere: tess, risposta: senzaDoppi(risp), tutte: tutte, spiegazione: sp, _risp: risp };
  }

  // ------------------------------------------------------------------ forma (sequenza, tris, kong, coppia?)
  var NOMI_FORMA = {
    riichi: ['Sequenza (chii)', 'Tris (pon)', 'Quadrupla (kan)', 'Coppia', 'Non è una combinazione'],
    hk: ['Sequenza (chow)', 'Tris (pung)', 'Quadrupla (kong)', 'Coppia', 'Non è una combinazione'],
    mcr: ['Sequenza (chow)', 'Tris (pung)', 'Quadrupla (kong)', 'Coppia', 'Non è una combinazione']
  };
  function classificaForma(tess) {
    var v = ids(tess).sort(function (a, b) { return a - b; }), n = v.length, tutti = v.every(function (x) { return x === v[0]; });
    if (n === 4 && tutti) return 2;
    if (n === 3 && tutti) return 1;
    if (n === 2 && tutti) return 3;
    if (n === 3 && v[2] < 27 && v[1] === v[0] + 1 && v[2] === v[1] + 1 && ((v[0] / 9) | 0) === ((v[2] / 9) | 0)) return 0;
    return 4;
  }
  function passoForma(reg, rec) {
    var risp = classificaForma(rec[3]), v = ids(rec[3]).sort(function (a, b) { return a - b; }), sp;
    var n = v.length;
    if (risp === 0) sp = 'Tre numeri di fila dello stesso seme: una sequenza, ' + testoChow(v[0]) + '.';
    else if (risp === 1) sp = 'Tre tessere uguali: un tris di ' + T.nome(v[0]) + '.';
    else if (risp === 2) sp = 'Quattro tessere uguali: una quadrupla (kong) di ' + T.nome(v[0]) + '.';
    else if (risp === 3) sp = 'Due tessere uguali: una coppia. Serve a chiudere la mano, ma non è una combinazione da tre.';
    else {
      var semi = senzaDoppi(v.map(function (x) { return T.seme(x); }));
      if (v.some(function (x) { return x >= 27; }) && n === 3 && v.every(function (x) { return x >= 27; }) && senzaDoppi(v).length === 3) sp = 'Gli onori non fanno sequenze: vanno solo in tris, quadruple e coppie.';
      else if (semi.length > 1) sp = 'Le tessere sono di semi diversi: una sequenza deve stare tutta in un seme.';
      else if (n === 3 && senzaDoppi(v).length === 3) sp = 'I numeri non sono di fila: ' + v.map(function (x) { return (x % 9) + 1; }).join(', ') + ' non è una sequenza.';
      else sp = 'Non sono né tre uguali né tre di fila: non è una combinazione.';
    }
    return { tipo: 'scelta', domanda: 'Che cosa formano queste tessere?', tessere: rec[3], opzioni: NOMI_FORMA[reg3(reg)].slice(), risposta: risp, spiegazione: sp };
  }

  // ------------------------------------------------------------------ completa, attese
  function passoCompleta(reg, rec) {
    var pm = conta(rec[3]), o = opt(reg, pm.combinazioni.length), vero = M.completa(pm.nascoste, o), sp;
    if (vero) sp = 'Sì: ' + leggiMano(reg, pm.nascoste, pm.combinazioni) + '.';
    else {
      var s = M.shanten(pm.nascoste, o);
      sp = 'No. ' + (s <= 0 ? 'Con uno scarto saresti già in attesa, ma la mano non è ancora completa.' : 'Per arrivare in attesa ti servirebbero ancora ' + s + (s === 1 ? ' tessera giusta' : ' tessere giuste') + '.');
      sp += ' Una mano completa ha quattro combinazioni e una coppia' + (o.settecoppie ? ', oppure è una forma speciale (sette coppie, tredici orfani...)' : ', oppure i tredici orfani') + '.';
    }
    return { tipo: 'completa', domanda: 'Questa mano è completa?', mano: rec[3], risposta: vero, spiegazione: sp };
  }
  function passoAttese(reg, rec) {
    var pm = conta(rec[3]), o = opt(reg, pm.combinazioni.length), w = M.attese(pm.nascoste, o);
    var righe = w.map(function (t) { var c = comeCompleta(reg, pm.nascoste, pm.combinazioni, t); return nm(T.str(t)) + (c ? ': ' + c : ''); });
    var sp = (w.length === 1 ? 'Aspetti una sola tessera. ' : 'Aspetti ' + w.length + ' tessere diverse. ') + righe.join('. ') + '.';
    return { tipo: 'attese', domanda: 'Quali tessere ti fanno vincere?', mano: rec[3], risposta: w.map(T.str), spiegazione: sp };
  }

  // ------------------------------------------------------------------ scarta
  var MOTIVI_SCARTO = {
    isolata: 'è una tessera isolata: non fa parte di nessuna combinazione e non ne aiuta nessuna',
    onore: 'è un onore solo: non fa sequenze e per fare un tris ne servirebbero ancora due',
    terminale: 'è un terminale lontano dalle altre tue tessere: serve a poco',
    sola: 'è la tessera che serve meno alla mano'
  };
  function motivoScarto(c, t) {
    var n = c[t];
    if (n > 1) return '';
    if (T.isOnore(t)) return MOTIVI_SCARTO.onore;
    var num = (t % 9) + 1, vic = false;
    for (var d = -2; d <= 2; d++) { if (d && num + d >= 1 && num + d <= 9 && c[t + d]) vic = true; }
    if (!vic) return (num === 1 || num === 9) ? MOTIVI_SCARTO.terminale : MOTIVI_SCARTO.isolata;
    return MOTIVI_SCARTO.sola;
  }
  function passoScarta(reg, rec) {
    var pm = conta(rec[3]), pesca = rec[4], c14 = new Int8Array(pm.nascoste); c14[T.id(pesca)]++;
    var o = opt(reg, pm.combinazioni.length);
    var ott = rec[5] ? rec[5].split(' ') : [], buo = rec[6] ? rec[6].split(' ') : [];
    var dom = 'Hai pescato ' + art(pesca) + '. Quale scarti?';
    if (pm.combinazioni.length) dom = 'Hai già ' + (pm.combinazioni.length === 1 ? 'una combinazione scoperta' : pm.combinazioni.length + ' combinazioni scoperte') + '. Hai pescato ' + art(pesca) + '. Quale scarti?';
    var o1 = null;
    return {
      tipo: 'scarta', domanda: dom, mano: rec[3], pesca: pesca, ottimo: ott, buono: buo,
      get spiegazione() {
        // la prova mostra gia' "scartando X ... ti aiutano N tessere"; qui il perche', le alternative e gli errori da evitare
        var rows = M.consigliaScarto(c14, o, null), r0 = rows.filter(function (r) { return T.str(r.scarto) === ott[0]; })[0] || rows[0];
        var m = motivoScarto(c14, r0.scarto), sp = '';
        if (m) sp += nm(ott[0]) + ' ' + m + '. ';
        else sp += 'Scartando ' + nm(ott[0]) + ' ' + parole(r0.shanten) + (r0.tessere.length ? ' con ' + r0.ukeire + ' tessere utili' : '') + '. ';
        if (ott.length > 1) sp += 'Vanno bene allo stesso modo ' + elenco(ott.slice(1).map(nm)) + '. ';
        if (buo.length) sp += 'Accettabili: ' + elenco(buo.map(nm)) + ' (stessa distanza, meno tessere utili). ';
        var peggiore = rows.filter(function (r) { return r.shanten > r0.shanten; })[0];
        if (peggiore) sp += 'Con altri scarti, come ' + nm(T.str(peggiore.scarto)) + ', ti allontani dalla mano pronta.';
        return sp.trim();
      }
    };
  }

  // ------------------------------------------------------------------ punti, vincere, combinazioni
  var DOMANDE_PUNTI = {
    han: 'Quanti han vale questa mano?', faan: 'Quanti faan vale questa mano?', punti: 'Quanti punti vale questa mano?',
    incasso: 'Quanto incassi in tutto?', fu: 'Quanti fu ha questa mano?'
  };
  function spiegaPunti(reg, calc, chiede) {
    var r = reg3(reg), rv = riepilogoVoci(reg, calc), sp = '';
    if (chiede === 'fu' && calc.raw) {
      var vv = (calc.raw.fuVoci || []).map(function (f) { return String(f.voce).replace(/\.$/, '') + ' ' + (f.fu > 0 ? '+' : '') + f.fu; });
      return 'Fu: ' + vv.join(', ') + '. Totale ' + calc.raw.fuGrezzi + ', arrotondato a ' + calc.raw.fu + '.';
    }
    var somma = rv.testo + (calc.voci.length > 1 && rv.esatto ? ' = ' + rv.somma : '');
    sp = somma + (r === 'riichi' ? '. Totale: ' + calc.totale : '') + '.';
    if (r === 'riichi' && (chiede === 'incasso' || chiede === 'punti')) sp += ' ' + calc.pagam.join(' ');
    return sp.replace(/\s+/g, ' ').trim();
  }
  function passoPunti(reg, rec) {
    var sp = specPunti(rec), chiede = rec[6], r = reg3(reg);
    var dom = DOMANDE_PUNTI[chiede] || 'Quanto vale?';
    var out = { tipo: 'punti', domanda: dom, mano: sp.mano, vincente: sp.vincente, modo: sp.modo, posto: sp.posto, giro: sp.giro,
      fiori: sp.fiori, dora: sp.dora, condizioni: sp.condizioni, chiede: chiede, opzioni: rec[8].slice(), risposta: rec[7] };
    if (!out.dora.length) delete out.dora;
    Object.defineProperty(out, 'spiegazione', { enumerable: true, get: function () { return spiegaPunti(r, calcolaPunti(reg, rec), chiede); } });
    return out;
  }
  var NOME_UNITA = { riichi: 'han', hk: 'faan', mcr: 'punti' };
  function passoVincere(reg, rec) {
    var r = reg3(reg), calc = calcolaPunti(reg, rec), risp = rec[6] ? 0 : 1, dom;
    var sit = situazione(reg, rec);
    if (r === 'riichi') dom = sit + ' Puoi vincere con questa mano?';
    else if (r === 'hk') dom = sit + ' Puoi vincere? (servono almeno 3 faan)';
    else dom = sit + ' Puoi vincere? (servono almeno 8 punti, senza contare i fiori)';
    var sp;
    if (rec[6]) {
      sp = 'Sì. ' + (calc.voci.length ? riepilogoVoci(reg, calc).testo + '. ' : '') + calc.totale + '.';
    } else sp = 'No. ' + (calc.motivo || 'Non basta.');
    return { tipo: 'scelta', domanda: dom, mano: rec[3], opzioni: ['Sì, posso vincere', 'No, non posso vincere'], risposta: risp, spiegazione: sp.replace(/\s+/g, ' ').trim() };
  }
  function passoCombinazione(reg, rec) {
    var sit = situazione(reg, rec), dom = sit + ' Quale di queste combinazioni ha la mano?';
    var ok = rec[7], nome = rec[6][ok], r = reg3(reg);
    var out = { tipo: 'scelta', domanda: dom, mano: rec[3], opzioni: rec[6].slice(), risposta: ok };
    Object.defineProperty(out, 'spiegazione', { enumerable: true, get: function () {
      var calc = calcolaPunti(reg, rec), voce = calc.voci.filter(function (v) { return String(v.nome).split(' (')[0] === String(nome).split(' (')[0] || v.nome === nome; })[0];
      var sp = nome.split(' · ')[r === 'hk' ? 1 : 0] + ': ' + (voce ? (/limite|yakuman/.test(voce.val) ? 'la mano la ha ed è una mano limite.' : 'la mano la ha e vale ' + voce.val + '.') : 'la mano la ha.');
      rec[6].forEach(function (o, i) {
        if (i === ok) return;
        var motivo = MJ.catalogo.refuta ? MJ.catalogo.refuta(r, o, rec) : '';
        sp += ' ' + o.split(' · ')[r === 'hk' ? 1 : 0] + ': no' + (motivo ? ', ' + motivo : '') + '.';
      });
      return sp;
    } });
    return out;
  }

  // ------------------------------------------------------------------ furiten
  function attesePerFuriten(reg, mano) { var pm = conta(mano); return M.attese(pm.nascoste, opt(reg, pm.combinazioni.length)); }
  function furitenVero(reg, rec) {
    var w = attesePerFuriten(reg, rec[3]), sc = ids(rec[4]);
    return w.some(function (t) { return sc.indexOf(t) >= 0; });
  }
  function passoFuriten(reg, rec) {
    var w = attesePerFuriten(reg, rec[3]), sc = ids(rec[4]), dentro = w.filter(function (t) { return sc.indexOf(t) >= 0; });
    var fur = dentro.length > 0;
    var sp = 'Aspetti ' + elenco(w.map(function (t) { return nm(T.str(t)); })) + '. ';
    sp += fur ? 'Tra i tuoi scarti c\'è ' + elenco(dentro.map(function (t) { return nm(T.str(t)); })) + ': basta una sola attesa scartata per essere in furiten su tutte. Puoi vincere solo pescando (tsumo).'
      : 'Nessuna delle tue attese è tra i tuoi scarti: non sei in furiten e puoi vincere anche sullo scarto di un avversario (ron).';
    return { tipo: 'scelta', domanda: 'Sei in attesa. Un avversario scarta una tessera che ti farebbe vincere. Puoi dichiarare ron?', mano: rec[3], scarti: rec[4],
      opzioni: ['Sì, posso fare ron', 'No: sono in furiten'], risposta: fur ? 1 : 0, spiegazione: sp };
  }

  // ------------------------------------------------------------------ difesa (riichi)
  // Un avversario ha dichiarato riichi (due, nel livello piu' alto). Sicure al 100%:
  //  'g' = genbutsu: gia' scartata da chi ha dichiarato riichi (con due riichi: da tutti e due)
  //  'o' = onore di cui si vedono gia' tutte le altre tre copie
  //  's' = "suji": non e' sicura al 100%, ma protegge dalle attese a due lati (livello 'nessuna e' sicura')
  function copieViste(rec) {
    var v = new Int8Array(34);
    [rec[5], rec[6], rec[7]].forEach(function (s) { ids(s).forEach(function (t) { v[t]++; }); });
    return v;
  }
  function sicureDifesa(rec) {
    var sub = rec[3], mano = codes(rec[4]), a = ids(rec[5]), b = ids(rec[6]), vis = copieViste(rec), own = T.contatori(rec[4]), out = [];
    mano.forEach(function (c) {
      var t = T.id(c);
      // un onore di cui tutte le copie sono viste o in mano tua non puo' essere atteso da nessuno
      var morta = t >= 27 && t < 34 && vis[t] + own[t] >= 4;
      if (sub === 'g' || sub === 'o') { if (a.indexOf(t) >= 0 || morta) out.push(c); }
      else if (sub === 'm') { if ((a.indexOf(t) >= 0 && b.indexOf(t) >= 0) || morta) out.push(c); }
      else if (sub === 's') {
        if (t < 27 && !morta) {
          var n = t % 9, ok = true;
          // suji: i numeri a distanza 3 dello stesso seme (tutti e due per 4-5-6) sono negli scarti del riichi
          if (n >= 3 && a.indexOf(t - 3) < 0) ok = false;
          if (n <= 5 && a.indexOf(t + 3) < 0) ok = false;
          if (ok) out.push(c);
        }
      }
    });
    return out;
  }
  // tessere della mano sicure al 100% (genbutsu o onori morti), qualunque sia il tipo di esercizio
  function sicureAssolute(rec) {
    var mano = codes(rec[4]), a = ids(rec[5]), vis = copieViste(rec), own = T.contatori(rec[4]);
    return mano.filter(function (c) { var t = T.id(c); return a.indexOf(t) >= 0 || (t >= 27 && vis[t] + own[t] >= 4); });
  }
  function passoDifesa(reg, rec) {
    var sub = rec[3], a = rec[5], b = rec[6], vis = rec[7], risp = sicureDifesa(rec), sp, dom;
    var avv = [{ chi: b ? 'Riichi del giocatore a destra' : 'Ha dichiarato riichi', scarti: a }];
    if (b) avv.push({ chi: 'Riichi del giocatore di fronte', scarti: b });
    if (sub === 'g') {
      dom = 'Un avversario ha dichiarato riichi. Quale tessera è sicura al 100% contro di lui?';
      sp = 'Una tessera già scartata da chi ha dichiarato riichi è sicura al 100% (si dice genbutsu): lui non può vincere su ciò che ha già scartato (sarebbe furiten). Qui: ' + elenco(nomi(senzaDoppi(risp))) + '.';
    } else if (sub === 'm') {
      dom = 'Due avversari hanno dichiarato riichi. Quale tessera è sicura contro tutti e due?';
      sp = 'Serve una tessera che entrambi hanno già scartato. Una tessera scartata solo da uno dei due è sicura contro di lui ma non contro l\'altro. Qui: ' + elenco(nomi(senzaDoppi(risp))) + '.';
    } else if (sub === 'o') {
      dom = 'Un avversario ha dichiarato riichi. Quali tessere sono sicure al 100%?';
      sp = 'Sicure: quelle che ha già scartato e gli onori di cui sono già uscite tutte le altre tre copie (nessuno può aspettarli). Qui: ' + elenco(nomi(senzaDoppi(risp))) + '.';
      avv.push({ chi: 'Altre tessere già uscite', scarti: vis });
    } else {
      dom = 'Un avversario ha dichiarato riichi e nessuna tua tessera è sicura al 100%. Quale è sicura contro le attese a due lati («suji»)?';
      sp = 'Se chi ha dichiarato riichi ha scartato il 4, l\'1 e il 7 sono suji: non possono completare una sua attesa a due lati. Non è una garanzia (restano attese a buco e coppie), ma è molto meglio di niente. Qui: ' + elenco(nomi(senzaDoppi(risp))) + '.';
    }
    return { tipo: 'tocca', domanda: dom, tessere: rec[4], risposta: senzaDoppi(risp), tutte: false, scartiAvv: avv, spiegazione: sp };
  }

  // ------------------------------------------------------------------ decodifica e verifica
  // ids del prontuario (MJ.prontuario) delle combinazioni che la mano ha davvero, calcolate dai moduli dei punti
  function vociProntuarioDi(reg, rec) {
    var P = MJ.prontuario;
    if (!P || !P.calcola || !P.daChiave) return [];
    try {
      var ctx = rec[5], cond = ctx[3] || '', r = reg3(reg);
      var out = P.calcola({ reg: r, mano: rec[3], vince: rec[4], modo: ctx[0] ? 'tsumo' : 'ron', posto: ctx[1], giro: ctx[2],
        cond: { riichi: /[ri]/.test(cond), ippatsu: cond.indexOf('i') >= 0, ultimaTessera: cond.indexOf('h') >= 0, rubaKong: cond.indexOf('k') >= 0, rimpiazzoKong: cond.indexOf('x') >= 0 },
        dora: ids(ctx[4]).map(T.str), fiori: ids(ctx[5]).map(T.str) });
      var res = [];
      (out.chiavi || []).forEach(function (k) {
        var id = P.daChiave(r, k) || P.daChiave(r, String(k).replace('@2', ''));
        if (id && res.indexOf(id) < 0) res.push(id);
      });
      return res;
    } catch (e) { return []; }
  }
  function decodifica(reg, rec) {
    var tp = rec[0], p;
    if (tp === 'r') p = passoRiconosci(rec);
    else if (tp === 't') p = passoTocca(rec);
    else if (tp === 'm') p = passoForma(reg, rec);
    else if (tp === 'c') p = passoCompleta(reg, rec);
    else if (tp === 'a') p = passoAttese(reg, rec);
    else if (tp === 's') p = passoScarta(reg, rec);
    else if (tp === 'p') p = passoPunti(reg, rec);
    else if (tp === 'v') p = passoVincere(reg, rec);
    else if (tp === 'k') p = passoCombinazione(reg, rec);
    else if (tp === 'u') p = passoFuriten(reg, rec);
    else if (tp === 'd') p = passoDifesa(reg, rec);
    else throw new Error('Tipo di esercizio sconosciuto: ' + tp);
    p.id = idRec(rec); p.lv = rec[1]; p.tema = rec[2]; p.tipoCat = tp;
    // le combinazioni della mano si aprono nel prontuario (come nelle lezioni): MJ.comp.prova le mostra dopo la risposta
    if ((tp === 'p' || tp === 'v' || tp === 'k') && !('voci' in p)) Object.defineProperty(p, 'voci', { enumerable: true, get: function () { return vociProntuarioDi(reg, rec); } });
    return p;
  }

  function contaTessere(str) {
    var pm = conta(str), c = new Int8Array(pm.nascoste), n = 0, i;
    pm.combinazioni.forEach(function (m) { M.tessereDi(m).forEach(function (t) { c[t]++; }); });
    var bad = false; for (i = 0; i < 34; i++) { if (c[i] > 4) bad = true; n += pm.nascoste[i]; }
    return { pm: pm, c: c, nascoste: n, troppe: bad };
  }

  // controllo indipendente: ricalcola ogni risposta con i moduli e la confronta con i dati
  function verifica(reg, rec) {
    var err = [], r = reg3(reg), tp = rec[0];
    function ko(m) { err.push(m); }
    try {
      if (!(rec[1] >= 1 && rec[1] <= 10)) ko('livello fuori scala');
      if (!TEMI[rec[2]]) ko('tema sconosciuto ' + rec[2]);
      var passo = decodifica(reg, rec);
      if (!passo || !passo.tipo) { ko('decodifica vuota'); return err; }
      if (tp === 'r') {
        var o = passo.opzioni;
        if (o.length !== 4 || senzaDoppi(o).length !== 4) ko('opzioni non distinte');
        if (o.indexOf(passo.risposta) < 0) ko('risposta non tra le opzioni');
        if (o.some(function (x) { return T.id(x) < 0; })) ko('tessera non valida');
        if (r === 'riichi' && o.some(function (x) { return T.id(x) >= 34; })) ko('fiori nel riichi');
      } else if (tp === 't') {
        var show = codes(rec[4]), ris = passo._risp;
        if (!ris.length) ko('nessuna risposta');
        if (!passo.tutte && senzaDoppi(ris).length !== 1) ko('risposta singola non unica');
        // ricontrollo semplice, scritto in altro modo
        if (rec[3] === 'T' && show.some(function (c) { return (T.isTerminale(T.id(c)) ? 1 : 0) !== (/^[19][mps]$/.test(c) ? 1 : 0); })) ko('terminali');
        if (rec[3] === 'S' && show.some(function (c) { return (T.isSemplice(T.id(c)) ? 1 : 0) !== (/^[2-8][mps]$/.test(c) ? 1 : 0); })) ko('semplici');
        if (r === 'riichi' && show.some(function (c) { return T.id(c) >= 34; })) ko('fiori nel riichi');
      } else if (tp === 'm') {
        var f = classificaForma(rec[3]);
        if (passo.risposta !== f) ko('forma');
      } else if (tp === 'c') {
        var pm = conta(rec[3]), k = pm.combinazioni.length, ct = contaTessere(rec[3]);
        if (ct.troppe) ko('più di 4 copie');
        if (ct.nascoste !== 14 - 3 * k) ko('numero di tessere nascoste ' + ct.nascoste);
        var v2 = M.completa(pm.nascoste, M.opzioni({ profilo: PROFILO[r], scoperte: k }));
        if (v2 !== passo.risposta) ko('completa diverso');
        var scomp = M.scomponi(pm.nascoste, M.opzioni({ profilo: PROFILO[r], scoperte: k })).length > 0;
        if (scomp !== v2) ko('completa e scomponi non concordano');
      } else if (tp === 'a') {
        var pa = conta(rec[3]), ka = pa.combinazioni.length, ca = contaTessere(rec[3]);
        if (ca.troppe) ko('più di 4 copie');
        if (ca.nascoste !== 13 - 3 * ka) ko('numero di tessere ' + ca.nascoste);
        var oa = M.opzioni({ profilo: PROFILO[r], scoperte: ka });
        if (M.shanten(pa.nascoste, oa) !== 0) ko('la mano non è in attesa');
        // controllo a forza bruta: ogni tessera aggiunta
        var vere = [];
        for (var t = 0; t < 34; t++) {
          if (pa.nascoste[t] >= 4) continue;
          var cc = new Int8Array(pa.nascoste); cc[t]++;
          var comp = M.completa(cc, oa);
          // seconda strada: la mano completata si scompone davvero (e senza la tessera giusta non si scompone)
          if (comp !== (M.scomponi(cc, oa).length > 0)) ko('completa e scomponi non concordano per ' + T.str(t));
          if (comp) vere.push(T.str(t));
        }
        if (vere.join() !== passo.risposta.join()) ko('attese diverse: ' + vere.join(' ') + ' contro ' + passo.risposta.join(' '));
        if (!vere.length) ko('nessuna attesa');
        var fua = new Int8Array(34); pa.combinazioni.forEach(function (m) { M.tessereDi(m).forEach(function (t) { fua[t]++; }); });
        vere.forEach(function (c) { var tt = T.id(c); if (pa.nascoste[tt] + fua[tt] >= 4) ko('attesa morta ' + c); });
      } else if (tp === 's') {
        var ps = conta(rec[3]), ks = ps.combinazioni.length, cs = contaTessere(rec[3]);
        if (cs.troppe) ko('più di 4 copie');
        if (cs.nascoste !== 13 - 3 * ks) ko('numero di tessere ' + cs.nascoste);
        var os = M.opzioni({ profilo: PROFILO[r], scoperte: ks }), c14 = new Int8Array(ps.nascoste), pe = T.id(rec[4]);
        c14[pe]++; if (c14[pe] > 4) ko('pescata oltre 4 copie');
        if (M.shanten(c14, os) < 0) ko('la mano è già completa');
        // si ricalcola ogni scarto da zero
        var best = null, righe = [];
        for (var d = 0; d < 34; d++) {
          if (!c14[d]) continue;
          c14[d]--;
          var u = M.ukeire(c14, os, null);
          c14[d]++;
          righe.push({ c: T.str(d), s: u.shanten, u: u.totale });
        }
        righe.sort(function (a, b) { return (a.s - b.s) || (b.u - a.u); });
        best = righe[0];
        var ottimi = righe.filter(function (x) { return x.s === best.s && x.u === best.u; }).map(function (x) { return x.c; });
        var buoni = righe.filter(function (x) { return x.s === best.s && x.u < best.u && x.u >= 0.8 * best.u; }).map(function (x) { return x.c; });
        if (ottimi.slice().sort().join() !== passo.ottimo.slice().sort().join()) ko('scarti ottimi diversi: ' + ottimi.join(' ') + ' contro ' + passo.ottimo.join(' '));
        if (buoni.slice().sort().join() !== passo.buono.slice().sort().join()) ko('scarti accettabili diversi');
        if (!passo.ottimo.length) ko('nessuno scarto ottimo');
      } else if (tp === 'p') {
        var calc = calcolaPunti(reg, rec), chiede = rec[6], val;
        if (!calc.completa) ko('la mano non è completa: ' + (calc.motivo || ''));
        if (!calc.ok) ko('la mano non vince: ' + (calc.motivo || ''));
        var spc = specPunti(rec);
        var rp = MJ.calcolo.rispostaPasso(r, Object.assign({}, spc, { chiede: chiede }));
        val = rp.valore;
        if (val !== rec[7]) ko('punti ' + val + ' contro ' + rec[7]);
        if (rec[8].indexOf(rec[7]) < 0) ko('risposta non tra le opzioni');
        if (senzaDoppi(rec[8]).length !== rec[8].length) ko('opzioni ripetute');
        var ctp = contaTessere(rec[3]);
        if (ctp.troppe) ko('più di 4 copie');
        if (!conta(rec[3]).nascoste[T.id(rec[4])]) ko('la vincente non è nella mano nascosta');
        var s1 = passo.spiegazione; if (!s1 || s1.length < 5) ko('spiegazione vuota');
      } else if (tp === 'v') {
        var cv = calcolaPunti(reg, rec);
        if (!cv.completa) ko('mano non completa');
        if ((cv.ok ? 1 : 0) !== rec[6]) ko('vincere: il motore dice ' + (cv.ok ? 'sì' : 'no'));
      } else if (tp === 'k') {
        var ck = calcolaPunti(reg, rec);
        if (!ck.ok) ko('mano senza vittoria');
        var nomiVoci = ck.voci.map(function (v) { return v.nome; });
        var giusta = rec[6][rec[7]];
        if (nomiVoci.indexOf(giusta) < 0) ko('la risposta giusta non è tra le combinazioni della mano');
        rec[6].forEach(function (x, i2) { if (i2 !== rec[7] && nomiVoci.indexOf(x) >= 0) ko('un\'opzione sbagliata è invece una combinazione della mano: ' + x); });
        if (senzaDoppi(rec[6]).length !== rec[6].length) ko('opzioni ripetute');
        if (MJ.catalogo.refuta) rec[6].forEach(function (x, i3) { if (i3 !== rec[7] && !MJ.catalogo.refuta(r, x, rec)) ko('opzione sbagliata non dimostrabile: ' + x); });
      } else if (tp === 'u') {
        var pu = conta(rec[3]);
        if (M.shanten(pu.nascoste, opt(r, pu.combinazioni.length)) !== 0) ko('la mano non è in attesa');
        var fv = furitenVero(reg, rec);
        if (passo.risposta !== (fv ? 1 : 0)) ko('furiten diverso');
        if (r !== 'riichi') ko('furiten solo nel riichi');
      } else if (tp === 'd') {
        if (r !== 'riichi') ko('difesa solo nel riichi');
        var man = codes(rec[4]);
        if (man.length !== 14) ko('la mano deve avere 14 tessere');
        var tot2 = new Int8Array(34); ids(rec[4]).forEach(function (t) { tot2[t]++; });
        // mano + tessere uscite (scarti del riichi e altre) non superano 4 copie per tessera
        [rec[5], rec[7]].forEach(function (sx) { ids(sx).forEach(function (t) { tot2[t]++; }); });
        for (var q = 0; q < 34; q++) { if (tot2[q] > 4) ko('più di 4 copie di ' + T.str(q)); }
        var sic = sicureDifesa(rec);
        if (!sic.length) ko('nessuna tessera sicura');
        if (sic.length === man.length) ko('tutte le tessere sono sicure');
        if (JSON.stringify(senzaDoppi(sic).sort()) !== JSON.stringify(passo.risposta.slice().sort())) ko('difesa diversa');
        var assolute = sicureAssolute(rec);
        // controllo indipendente della definizione
        var sa = ids(rec[5]), sb = ids(rec[6]);
        sic.forEach(function (c3) {
          var t3 = T.id(c3);
          if (rec[3] === 'g' && sa.indexOf(t3) < 0 && !(t3 >= 27)) ko('sicura non scartata dal riichi');
          if (rec[3] === 'm' && !(sa.indexOf(t3) >= 0 && sb.indexOf(t3) >= 0) && !(t3 >= 27)) ko('sicura non scartata da entrambi');
        });
        if (rec[3] === 's') {
          if (assolute.length) ko('premessa falsa: c\'è una tessera sicura al 100%');
          sic.forEach(function (c4) { var t4 = T.id(c4), n4 = t4 % 9; if (t4 >= 27) ko('suji su onore'); if (n4 >= 3 && sa.indexOf(t4 - 3) < 0) ko('suji senza il -3'); if (n4 <= 5 && sa.indexOf(t4 + 3) < 0) ko('suji senza il +3'); });
        }
        if (rec[3] !== 'o' && ids(rec[7]).length) ko('altre tessere viste solo nel tipo o');
        if (rec[3] !== 'm' && rec[6]) ko('secondo riichi solo nel tipo m');
        if (rec[3] !== 'o' && rec[3] !== 's') { /* nessun onore morto atteso */ }
      } else ko('tipo sconosciuto');
    } catch (e) { ko('eccezione: ' + e.message); }
    return err;
  }

  MJ.catalogo = {
    TIPI: TIPI, TEMI: TEMI, ORDINE_TEMI: ORDINE_TEMI, nomeTema: nomeTema, descTema: descTema,
    decodifica: decodifica, verifica: verifica, id: idRec, hash: hash,
    PROFILO: PROFILO, reg3: reg3,
    // aiuti condivisi con il generatore
    h: { nm: nm, art: art, nomi: nomi, elenco: elenco, ids: ids, codes: codes, fmt: fmt, opt: opt, conta: conta, VENTI: VENTI, CODVENTO: CODVENTO,
      specPunti: specPunti, calcolaPunti: calcolaPunti, riepilogoVoci: riepilogoVoci, rispostaTocca: rispostaTocca, classificaForma: classificaForma,
      sicureDifesa: sicureDifesa, sicureAssolute: sicureAssolute, furitenVero: furitenVero, senzaDoppi: senzaDoppi, NOME_UNITA: NOME_UNITA, TOCCA: TOCCA }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
