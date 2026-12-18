/* Majiang - motore comune: mano.
 *
 * Funzioni sulla mano nascosta (array di 34 contatori, vedi tessere.js):
 *   scomponi, completa, shanten, attese, ukeire, consigliaScarto, parse/formatta (con combinazioni scoperte).
 *
 * OPZIONI (ultimo argomento di quasi tutte le funzioni; stringa col nome del profilo oppure oggetto):
 *   profilo        'riichi' | 'hongkong' | 'mcr'   (valori di partenza per le forme speciali)
 *   scoperte       numero di combinazioni gia' fatte fuori dalla mano nascosta (chow, pung, kong, anche kong nascosti).
 *                  La mano nascosta ha allora 13-3*scoperte tessere (14-3*scoperte con la tessera da scartare).
 *   settecoppie    ammette le sette coppie (solo senza scoperte)
 *   coppieIdentiche  4 tessere uguali valgono due coppie (MCR si', riichi no)
 *   orfani         ammette i tredici orfani (solo senza scoperte)
 *   annodate       ammette le forme annodate del MCR: "onori e annodate" (14 tessere diverse) e
 *                  "scala annodata" (9 tessere annodate + 1 combinazione + coppia, ammessa con al piu' 1 scoperta)
 * Si puo' sovrascrivere un singolo valore: {profilo:'mcr', scoperte:1, annodate:false}.
 *
 * Script classico: definisce solo MJ.mano. Richiede tessere.js.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  var T = MJ.tessere;

  // ------------------------------------------------------------------ opzioni
  var PROFILI = {
    riichi:   { settecoppie: true,  coppieIdentiche: false, orfani: true, annodate: false },
    hongkong: { settecoppie: false, coppieIdentiche: false, orfani: true, annodate: false },
    mcr:      { settecoppie: true,  coppieIdentiche: true,  orfani: true, annodate: true }
  };

  function opz(o) {
    if (o && o._n) return o;
    if (typeof o === 'string') o = { profilo: o };
    o = o || {};
    var p = PROFILI[o.profilo || 'riichi'];
    if (!p) throw new Error('Profilo sconosciuto: ' + o.profilo);
    return {
      _n: true,
      profilo: o.profilo || 'riichi',
      scoperte: o.scoperte | 0,
      settecoppie: o.settecoppie !== undefined ? !!o.settecoppie : p.settecoppie,
      coppieIdentiche: o.coppieIdentiche !== undefined ? !!o.coppieIdentiche : p.coppieIdentiche,
      orfani: o.orfani !== undefined ? !!o.orfani : p.orfani,
      annodate: o.annodate !== undefined ? !!o.annodate : p.annodate
    };
  }

  // ------------------------------------------------------------------ costanti annodate
  // Una permutazione assegna a ogni seme (m, p, s) uno dei tre gruppi: 0 = 1-4-7, 1 = 2-5-8, 2 = 3-6-9.
  var PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  var KNIT = PERMS.map(function (p) {
    var v = [];
    for (var s = 0; s < 3; s++) v.push(s * 9 + p[s], s * 9 + p[s] + 3, s * 9 + p[s] + 6);
    return v;
  });
  var KNIT_OK = KNIT.map(function (v) {
    var a = new Uint8Array(34);
    v.forEach(function (t) { a[t] = 1; });
    for (var t = 27; t < 34; t++) a[t] = 1;
    return a;
  });

  // ------------------------------------------------------------------ tabelle per lo shanten
  // Una tabella ha 10 posti: indice m*2+p = (m combinazioni complete, p coppia-testa 0/1) -> massimo numero
  // di "quasi-combinazioni" (taatsu), -1 se non raggiungibile.
  var memo = new Map();
  var VUOTA = new Int8Array(10).fill(-1); VUOTA[0] = 0;
  var A9 = new Int8Array(9);

  function aggiungi(res, sub, dm, dp, dt) {
    for (var j = 0; j < 10; j++) {
      var v = sub[j];
      if (v < 0) continue;
      var nm = (j >> 1) + dm, np = (j & 1) + dp;
      if (nm > 4 || np > 1) continue;
      var k = nm * 2 + np;
      if (v + dt > res[k]) res[k] = v + dt;
    }
  }

  // Tabella di un seme (9 contatori). 'a' viene modificato e ripristinato.
  // nop = 1: sulla tessera piu' bassa non si puo' piu' formare una coppia (servirebbero 5 copie: vedi sotto).
  function F(a, nop) {
    var i = 0;
    while (i < 9 && a[i] === 0) i++;
    if (i === 9) return VUOTA;
    if (a[i] < 2) nop = 0;
    var key = 0;
    for (var q = 8; q >= 0; q--) key = key * 5 + a[q];
    key = key * 2 + nop;
    var hit = memo.get(key);
    if (hit) return hit;
    var res = new Int8Array(10).fill(-1);
    var sub;
    if (a[i] >= 3) { a[i] -= 3; sub = F(a, 0); a[i] += 3; aggiungi(res, sub, 1, 0, 0); }
    if (i <= 6 && a[i + 1] > 0 && a[i + 2] > 0) {
      a[i]--; a[i + 1]--; a[i + 2]--; sub = F(a, 0); a[i]++; a[i + 1]++; a[i + 2]++;
      aggiungi(res, sub, 1, 0, 0);
    }
    if (a[i] >= 2 && !nop) {
      // Con 4 copie in mano una sola coppia e' possibile (testa + quasi-combinazione servirebbero 5 copie):
      // dopo la coppia le altre 2 copie non possono formare un'altra coppia.
      var dopo = a[i] === 4 ? 1 : 0;
      a[i] -= 2; sub = F(a, dopo); a[i] += 2;
      aggiungi(res, sub, 0, 1, 0);   // coppia come testa
      aggiungi(res, sub, 0, 0, 1);   // coppia come quasi-combinazione
    }
    if (i <= 7 && a[i + 1] > 0) {
      a[i]--; a[i + 1]--; sub = F(a, nop); a[i]++; a[i + 1]++;
      aggiungi(res, sub, 0, 0, 1);
    }
    if (i <= 6 && a[i + 2] > 0) {
      a[i]--; a[i + 2]--; sub = F(a, nop); a[i]++; a[i + 2]++;
      aggiungi(res, sub, 0, 0, 1);
    }
    a[i]--; sub = F(a, nop); a[i]++;      // tessera isolata
    aggiungi(res, sub, 0, 0, 0);
    if (memo.size > 400000) memo.clear();
    memo.set(key, res);
    return res;
  }

  // tabelle per un onore con n copie
  var TAB_ONORE = [VUOTA, VUOTA];
  (function () {
    function mk(arr) { var t = new Int8Array(10).fill(-1); for (var k in arr) t[+k] = arr[k]; return t; }
    TAB_ONORE[2] = mk({ 0: 1, 1: 0 });
    TAB_ONORE[3] = mk({ 0: 1, 1: 0, 2: 0 });
    TAB_ONORE[4] = mk({ 0: 1, 1: 0, 2: 0 });  // con 4 copie una sola coppia (la 5a copia non esiste)
  })();

  function unisci(A, B, mMax, out) {
    out.fill(-1);
    for (var i = 0; i < 10; i++) {
      var a = A[i];
      if (a < 0) continue;
      var m1 = i >> 1, p1 = i & 1;
      for (var j = 0; j < 10; j++) {
        var b = B[j];
        if (b < 0) continue;
        var m = m1 + (j >> 1), p = p1 + (j & 1);
        if (m > mMax || p > 1) continue;
        var k = m * 2 + p, v = a + b;
        if (v > out[k]) out[k] = v;
      }
    }
    return out;
  }

  var BUF1 = new Int8Array(10), BUF2 = new Int8Array(10);

  // Tabella completa (semi + onori) per i contatori c, con al piu' mMax combinazioni.
  function tabellaTotale(c, mMax) {
    var acc = VUOTA, buf = BUF1, other = BUF2, tmp;
    for (var s = 0; s < 3; s++) {
      var o = s * 9;
      var any = false;
      for (var i = 0; i < 9; i++) { A9[i] = c[o + i]; if (c[o + i]) any = true; }
      if (!any) continue;
      acc = unisci(acc, F(A9, 0), mMax, buf);
      tmp = buf; buf = other; other = tmp;
    }
    for (var h = 27; h < 34; h++) {
      if (c[h] >= 2) {
        acc = unisci(acc, TAB_ONORE[c[h]], mMax, buf);
        tmp = buf; buf = other; other = tmp;
      }
    }
    return acc;
  }

  // Shanten della forma base con k combinazioni gia' fatte.
  function shantenBase(c, k) {
    var tab = tabellaTotale(c, 4 - k), best = 99;
    for (var j = 0; j < 10; j++) {
      var t = tab[j];
      if (t < 0) continue;
      var S = (j >> 1) + k, lim = 4 - S;
      var v = 8 - 2 * S - (t < lim ? t : lim) - (j & 1);
      if (v < best) best = v;
    }
    if (best === 0) {
      // Caso raro: con 4 copie di una tessera (tris + una sola) la formula puo' dire "pronta" quando la tessera che
      // servirebbe non esiste piu'. Solo allora si controlla davvero che ci sia almeno un'attesa possibile.
      var q = 0;
      while (q < 34 && c[q] < 4) q++;
      if (q < 34 && !esistePronta(c)) best = 1;
    }
    return best;
  }

  // Controllo esatto (solo forma base): la mano di 3n+1 tessere ha almeno un'attesa, oppure
  // la mano di 3n+2 tessere ha uno scarto dopo il quale ha un'attesa.
  var PR = new Int8Array(34);
  function esistePronta(c) {
    var n = 0, i, t, d;
    for (i = 0; i < 34; i++) { PR[i] = c[i]; n += c[i]; }
    if (n % 3 === 1) {
      for (t = 0; t < 34; t++) { if (PR[t] >= 4) continue; PR[t]++; if (baseCompleta(PR)) return true; PR[t]--; }
      return false;
    }
    for (d = 0; d < 34; d++) {
      if (PR[d] === 0) continue;
      PR[d]--;
      for (t = 0; t < 34; t++) { if (PR[t] >= 4) continue; PR[t]++; if (baseCompleta(PR)) return true; PR[t]--; }
      PR[d]++;
    }
    return false;
  }

  function shantenSetteCoppie(c, identiche) {
    var coppie = 0, generi = 0;
    for (var t = 0; t < 34; t++) {
      if (c[t] >= 1) generi++;
      coppie += identiche ? (c[t] >> 1) : (c[t] >= 2 ? 1 : 0);
    }
    if (identiche) return 6 - Math.min(7, coppie);
    return 6 - coppie + Math.max(0, 7 - generi);
  }

  function shantenOrfani(c) {
    var generi = 0, coppia = 0;
    for (var i = 0; i < 13; i++) {
      var n = c[T.ORFANI[i]];
      if (n >= 1) generi++;
      if (n >= 2) coppia = 1;
    }
    return 13 - generi - coppia;
  }

  // "Onori e annodate" (14 tessere diverse). maggiore=true: servono tutti e 7 gli onori.
  function shantenAnnodateSparse(c, maggiore) {
    var best = 99;
    for (var p = 0; p < 6; p++) {
      var kn = 0, on = 0, i;
      for (i = 0; i < 9; i++) if (c[KNIT[p][i]] >= 1) kn++;
      for (i = 27; i < 34; i++) if (c[i] >= 1) on++;
      var util = maggiore ? on + Math.min(7, kn) : Math.min(14, kn + on);
      var v = 13 - util;
      if (v < best) best = v;
    }
    return best;
  }

  // Scala annodata + 1 combinazione + coppia.
  var RES = new Int8Array(34);
  function shantenScalaAnnodata(c, k) {
    if (k > 1) return 99;
    var n = 1 - k, best = 99;
    for (var p = 0; p < 6; p++) {
      var present = 0, i;
      for (i = 0; i < 34; i++) RES[i] = c[i];
      for (i = 0; i < 9; i++) { var t = KNIT[p][i]; if (RES[t] >= 1) { present++; RES[t]--; } }
      var tab = tabellaTotale(RES, n), sub = 99;
      for (var j = 0; j < 10; j++) {
        var tt = tab[j];
        if (tt < 0) continue;
        var S = j >> 1, lim = n - S;
        var v = 2 * n - 2 * S - (tt < lim ? tt : lim) - (j & 1);
        if (v < sub) sub = v;
      }
      var tot = (9 - present) + sub;
      if (tot < best) best = tot;
    }
    return best;
  }

  /** Shanten dettagliato per forma: {base, settecoppie, orfani, annodate, scalaAnnodata, min} (99 = forma non ammessa). */
  function shantenDettaglio(c, o) {
    o = opz(o);
    var r = { base: shantenBase(c, o.scoperte), settecoppie: 99, orfani: 99, annodate: 99, scalaAnnodata: 99 };
    if (o.scoperte === 0) {
      if (o.settecoppie) r.settecoppie = shantenSetteCoppie(c, o.coppieIdentiche);
      if (o.orfani) r.orfani = shantenOrfani(c);
      if (o.annodate) r.annodate = shantenAnnodateSparse(c, false);
    }
    if (o.annodate && o.scoperte <= 1) r.scalaAnnodata = shantenScalaAnnodata(c, o.scoperte);
    r.min = Math.min(r.base, r.settecoppie, r.orfani, r.annodate, r.scalaAnnodata);
    return r;
  }

  /**
   * Shanten: numero di tessere che mancano alla mano pronta. 0 = pronta (attende), -1 = completa.
   * Vale per mani di 13-3k tessere (da pescare) e 14-3k (da scartare); k = opzioni.scoperte.
   */
  function shanten(c, o) {
    o = opz(o);
    var best = shantenBase(c, o.scoperte);
    if (o.scoperte === 0) {
      var v;
      if (o.settecoppie) { v = shantenSetteCoppie(c, o.coppieIdentiche); if (v < best) best = v; }
      if (o.orfani) { v = shantenOrfani(c); if (v < best) best = v; }
      if (o.annodate) { v = shantenAnnodateSparse(c, false); if (v < best) best = v; }
    }
    if (o.annodate && o.scoperte <= 1) {
      var w = shantenScalaAnnodata(c, o.scoperte);
      if (w < best) best = w;
    }
    return best;
  }

  // ------------------------------------------------------------------ mano completa
  var SC = new Int8Array(34);

  // true se i contatori c (con 3n+2 tessere) si scompongono in n combinazioni + coppia
  function baseCompleta(c) {
    for (var p = 0; p < 34; p++) {
      if (c[p] < 2) continue;
      var i;
      for (i = 0; i < 34; i++) SC[i] = c[i];
      SC[p] -= 2;
      var ok = true;
      for (i = 0; i < 34 && ok; i++) {
        while (SC[i] > 0) {
          if (SC[i] >= 3) SC[i] -= 3;
          else if (i < 27 && (i % 9) <= 6 && SC[i + 1] > 0 && SC[i + 2] > 0) { SC[i]--; SC[i + 1]--; SC[i + 2]--; }
          else { ok = false; break; }
        }
      }
      if (ok) return true;
    }
    return false;
  }

  function setteCoppieOk(c, identiche) {
    var n = 0;
    for (var t = 0; t < 34; t++) {
      var x = c[t];
      if (x === 0) continue;
      if (x === 2) n++;
      else if (x === 4 && identiche) n += 2;
      else return false;
    }
    return n === 7;
  }

  function orfaniOk(c) {
    var coppia = false;
    for (var t = 0; t < 34; t++) {
      var x = c[t];
      if (T.isOrfano(t)) {
        if (x === 0 || x > 2) return false;
        if (x === 2) coppia = true;
      } else if (x !== 0) return false;
    }
    return coppia;
  }

  function annodateSparseOk(c) {
    var p, i;
    for (i = 0; i < 34; i++) if (c[i] > 1) return false;
    for (p = 0; p < 6; p++) {
      var ok = true;
      for (i = 0; i < 34 && ok; i++) if (c[i] && !KNIT_OK[p][i]) ok = false;
      if (ok) return true;
    }
    return false;
  }

  function scalaAnnodataOk(c, k) {
    var n = 1 - k;
    for (var p = 0; p < 6; p++) {
      var i, ok = true;
      for (i = 0; i < 34; i++) RES[i] = c[i];
      for (i = 0; i < 9 && ok; i++) { var t = KNIT[p][i]; if (RES[t] >= 1) RES[t]--; else ok = false; }
      if (!ok) continue;
      if (n === 0) { // resta solo la coppia
        var tot = 0, uno = true;
        for (i = 0; i < 34; i++) { tot += RES[i]; }
        if (tot === 2) { for (i = 0; i < 34; i++) if (RES[i] === 1) uno = false; if (uno) return true; }
      } else if (baseCompleta(RES)) return true;
    }
    return false;
  }

  /** true se la mano (3n+2 tessere nascoste, n = 4 - scoperte) e' completa in una qualsiasi forma ammessa. */
  function completa(c, o) {
    o = opz(o);
    var k = o.scoperte;
    if (T.totale(c) !== 14 - 3 * k) return false;
    if (baseCompleta(c)) return true;
    if (k === 0) {
      if (o.settecoppie && setteCoppieOk(c, o.coppieIdentiche)) return true;
      if (o.orfani && orfaniOk(c)) return true;
      if (o.annodate && annodateSparseOk(c)) return true;
    }
    if (o.annodate && k <= 1 && scalaAnnodataOk(c, k)) return true;
    return false;
  }

  // ------------------------------------------------------------------ scomposizioni
  // Tutte le scomposizioni in 'n' combinazioni + coppia di c (modificato e ripristinato).
  function scomponiBase(c, n, extra) {
    var res = [], sets = [];
    // chowAt: indice dell'ultima sequenza iniziata; sulla stessa tessera niente tris dopo una sequenza
    // (altrimenti la stessa lettura uscirebbe due volte, in ordine diverso)
    function rec(i, left, coppia, chowAt) {
      while (i < 34 && c[i] === 0) i++;
      if (i >= 34) {
        if (left === 0) {
          var d = { forma: extra ? 'annodata' : 'base', combinazioni: sets.slice(), coppia: coppia };
          res.push(d);
        }
        return;
      }
      if (left === 0) return;
      if (c[i] >= 3 && chowAt !== i) {
        c[i] -= 3; sets.push({ tipo: 'pung', t: i });
        rec(i, left - 1, coppia, -1);
        sets.pop(); c[i] += 3;
      }
      if (i < 27 && (i % 9) <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
        c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ tipo: 'chow', t: i });
        rec(i, left - 1, coppia, i);
        sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
      }
    }
    for (var p = 0; p < 34; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2;
      rec(0, n, p, -1);
      c[p] += 2;
    }
    return res;
  }

  /**
   * Tutte le scomposizioni della mano completa c (nascoste), una per ogni modo diverso di leggerla.
   * Ogni elemento ha 'forma':
   *   'base'         {combinazioni:[{tipo:'chow'|'pung', t}], coppia}      (t = tessera piu' bassa; escluse le scoperte)
   *   'settecoppie'  {coppie:[t...]}  (con coppieIdentiche una tessera puo' comparire due volte)
   *   'orfani'       {coppia:t}
   *   'annodate'     {maggiore:bool, perm, tessere}   onori e annodate (maggiore = tutti e 7 gli onori)
   *   'annodata'     {perm, annodate:[9 tessere], combinazioni:[0 o 1], coppia}   scala annodata
   * perm = [g_m, g_p, g_s] con gruppo 0 = 1-4-7, 1 = 2-5-8, 2 = 3-6-9.
   * Lista vuota se la mano non e' completa.
   */
  function scomponi(c, o) {
    o = opz(o);
    var k = o.scoperte, out = [], i;
    if (T.totale(c) !== 14 - 3 * k) return out;
    var w = new Int8Array(c);
    out = scomponiBase(w, 4 - k, false);
    if (k === 0) {
      if (o.settecoppie && setteCoppieOk(c, o.coppieIdentiche)) {
        var cp = [];
        for (i = 0; i < 34; i++) for (var q = 0; q < (c[i] >> 1); q++) cp.push(i);
        out.push({ forma: 'settecoppie', coppie: cp });
      }
      if (o.orfani && orfaniOk(c)) {
        var cop = -1;
        for (i = 0; i < 13; i++) if (c[T.ORFANI[i]] === 2) cop = T.ORFANI[i];
        out.push({ forma: 'orfani', coppia: cop });
      }
      if (o.annodate && annodateSparseOk(c)) {
        var onori = 0;
        for (i = 27; i < 34; i++) if (c[i]) onori++;
        for (var p = 0; p < 6; p++) {
          var ok = true;
          for (i = 0; i < 34 && ok; i++) if (c[i] && !KNIT_OK[p][i]) ok = false;
          if (ok) out.push({ forma: 'annodate', maggiore: onori === 7, perm: PERMS[p].slice(), tessere: T.daContatori(c) });
        }
      }
    }
    if (o.annodate && k <= 1) {
      for (var pp = 0; pp < 6; pp++) {
        var ok2 = true;
        w = new Int8Array(c);
        for (i = 0; i < 9 && ok2; i++) { var t = KNIT[pp][i]; if (w[t] >= 1) w[t]--; else ok2 = false; }
        if (!ok2) continue;
        var sub = scomponiBase(w, 1 - k, true);
        for (i = 0; i < sub.length; i++) {
          sub[i].perm = PERMS[pp].slice();
          sub[i].annodate = KNIT[pp].slice();
          out.push(sub[i]);
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ attese e ukeire
  /**
   * Tessere che completano la mano (di 13-3k tessere nascoste). Non conta le tessere di cui si hanno gia' 4 copie.
   * Restituisce un array di indici in ordine crescente.
   */
  function attese(c, o) {
    o = opz(o);
    var out = [];
    for (var t = 0; t < 34; t++) {
      if (c[t] >= 4) continue;
      c[t]++;
      if (completa(c, o)) out.push(t);
      c[t]--;
    }
    return out;
  }

  /**
   * Ukeire di una mano di 13-3k tessere: le tessere che la avvicinano alla mano pronta.
   * vis = contatori (34) delle tessere gia' viste fuori dalla propria mano (scarti, combinazioni altrui, indicatori dora);
   * senza vis si contano tutte le copie non in mano.
   * Risultato: {shanten, tessere:[{t, n}], totale}  con n = copie ancora disponibili.
   */
  function ukeire(c, o, vis) {
    o = opz(o);
    var base = shanten(c, o), tess = [], tot = 0;
    for (var t = 0; t < 34; t++) {
      var rim = 4 - c[t] - (vis ? vis[t] : 0);
      if (rim <= 0 || c[t] >= 4) continue;
      c[t]++;
      var s = shanten(c, o);
      c[t]--;
      if (s < base) { tess.push({ t: t, n: rim }); tot += rim; }
    }
    return { shanten: base, tessere: tess, totale: tot };
  }

  // Piu' basso = piu' conviene scartarla a parita' di tutto il resto.
  function pesoTenuta(t, c) {
    var n = c[t], v;
    if (T.isOnore(t)) return n >= 3 ? 20 : (n === 2 ? 12 : 0);
    var num = (t % 9) + 1, base = t - (t % 9);
    v = 4 - Math.abs(num - 5) + 2 * (n - 1) * 3;
    var vic = 0;
    if (num > 1 && c[t - 1]) vic++;
    if (num < 9 && c[t + 1]) vic++;
    if (num > 2 && c[t - 2]) vic++;
    if (num < 8 && c[t + 2]) vic++;
    return v + vic * 2 + (base >= 0 ? 0 : 0);
  }

  /**
   * Consiglio di scarto per una mano di 14-3k tessere nascoste: una riga per ogni tessera scartabile,
   * ordinate dalla migliore: {scarto, shanten, ukeire, tessere:[{t,n}]}.  vis come in ukeire().
   * Ordine: meno shanten, poi piu' ukeire, poi la tessera meno utile da tenere.
   */
  function consigliaScarto(c, o, vis) {
    o = opz(o);
    var v2 = new Int8Array(34);
    if (vis) for (var q = 0; q < 34; q++) v2[q] = vis[q];
    var res = [];
    for (var t = 0; t < 34; t++) {
      if (c[t] === 0) continue;
      var peso = pesoTenuta(t, c);
      c[t]--; v2[t]++;
      var u = ukeire(c, o, v2);
      c[t]++; v2[t]--;
      res.push({ scarto: t, shanten: u.shanten, ukeire: u.totale, tessere: u.tessere, peso: peso });
    }
    res.sort(function (a, b) {
      return (a.shanten - b.shanten) || (b.ukeire - a.ukeire) || (a.peso - b.peso) || (a.scarto - b.scarto);
    });
    return res;
  }

  // ------------------------------------------------------------------ mano con combinazioni scoperte
  // Combinazione: {tipo:'chow'|'pung'|'kong', t (la piu' bassa per il chow), stato:'nascosto'|'scoperto'|'aggiunto',
  //                da:'<'|'^'|'>'|null, presa:tessera chiamata o null, daG:giocatore (indice) o null}
  function tessereDi(m) {
    if (m.tipo === 'chow') return [m.t, m.t + 1, m.t + 2];
    var n = m.tipo === 'kong' ? 4 : 3, a = [];
    for (var i = 0; i < n; i++) a.push(m.t);
    return a;
  }

  /**
   * Legge una mano scritta come in ricerca/mcr.md 0.1:
   *   "123m 456p 77z [123m<] [555p^] [3333z] [7777z+] [2222s*] f1f2"
   * [123m<] chow dal giocatore precedente, [555p^] pung da quello di fronte, [555p>] dal successivo,
   * [3333z] kong nascosto, [7777z+] kong scoperto (preso da scarto), [2222s*] kong aggiunto a un pung.
   * Risultato {nascoste:Int8Array(34), combinazioni:[...], fiori:[...]}.
   */
  function parse(s) {
    var comb = [], resto = String(s).replace(/\[([^\]]*)\]/g, function (_, dentro) {
      var flag = '', txt = dentro.replace(/[<^>+*]/g, function (ch) { flag += ch; return ''; });
      var ids = T.parse(txt);
      if (ids.length !== 3 && ids.length !== 4) throw new Error('Combinazione non valida: [' + dentro + ']');
      ids = T.ordina(ids);
      var m = { stato: 'scoperto', da: null, presa: null, daG: null };
      if (ids.length === 4) {
        if (!(ids[0] === ids[3])) throw new Error('Kong non valido: [' + dentro + ']');
        m.tipo = 'kong'; m.t = ids[0];
        m.stato = flag.indexOf('*') >= 0 ? 'aggiunto' : (flag.indexOf('+') >= 0 ? 'scoperto' : 'nascosto');
      } else if (ids[0] === ids[2]) {
        m.tipo = 'pung'; m.t = ids[0];
      } else if (ids[0] < 27 && ids[1] === ids[0] + 1 && ids[2] === ids[0] + 2 && T.seme(ids[0]) === T.seme(ids[2])) {
        m.tipo = 'chow'; m.t = ids[0];
      } else throw new Error('Combinazione non valida: [' + dentro + ']');
      var da = flag.replace(/[+*]/g, '');
      if (da.length) m.da = da.charAt(0);
      comb.push(m);
      return ' ';
    });
    var ids = T.parse(resto), nasc = new Int8Array(34), fiori = [];
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] >= 34) fiori.push(ids[i]); else nasc[ids[i]]++;
    }
    return { nascoste: nasc, combinazioni: comb, fiori: fiori };
  }

  /** Inverso di parse(): "123m456p77z [123m<] [3333z]" */
  function formatta(mano) {
    var out = T.formatta(T.daContatori(mano.nascoste));
    var comb = mano.combinazioni || [];
    for (var i = 0; i < comb.length; i++) {
      var m = comb[i], f = '';
      if (m.tipo === 'kong') f = m.stato === 'aggiunto' ? '*' : (m.stato === 'scoperto' ? '+' : '');
      if (m.da) f += m.da;
      out += ' [' + T.formatta(tessereDi(m)) + f + ']';
    }
    if (mano.fiori && mano.fiori.length) out += ' ' + T.formatta(mano.fiori);
    return out;
  }

  /** Contatori di TUTTE le tessere della mano (nascoste + combinazioni; i kong contano 4). */
  function contatoriTotali(mano) {
    var c = new Int8Array(mano.nascoste), comb = mano.combinazioni || [];
    for (var i = 0; i < comb.length; i++) {
      var v = tessereDi(comb[i]);
      for (var j = 0; j < v.length; j++) c[v[j]]++;
    }
    return c;
  }

  MJ.mano = {
    PROFILI: PROFILI, PERMS: PERMS, KNIT: KNIT,
    opzioni: opz,
    shanten: shanten, shantenDettaglio: shantenDettaglio,
    completa: completa, scomponi: scomponi,
    attese: attese, ukeire: ukeire, consigliaScarto: consigliaScarto,
    parse: parse, formatta: formatta, tessereDi: tessereDi, contatoriTotali: contatoriTotali,
    svuotaCache: function () { memo.clear(); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
