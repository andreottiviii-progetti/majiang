/* Majiang - generatore del catalogo degli esercizi.
 *
 * Usato da tools/genera-catalogo.html (per scrivere js/catalogo-*.js) e dall'app (allenamento infinito).
 * Ogni esercizio nasce da una mano costruita a caso con un seme, poi RISOLTA dal motore (MJ.mano) o dai moduli dei punti
 * (MJ.calcolo): le risposte non sono mai scritte a mano. Formato dei dati: vedi js/catalogo-motore.js.
 *
 * MJ.catGen.genera(reg, seme, tipi?)  -> array di esercizi (stesso seme = stesso risultato)
 * MJ.catGen.uno(reg, rnd, livelloMax)  -> un esercizio nuovo (allenamento infinito)
 *
 * Script classico: definisce solo MJ.catGen. Richiede catalogo-motore.js.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  var T = MJ.tessere, M = MJ.mano, C = MJ.catalogo, H = C.h;

  // ------------------------------------------------------------------ casualita'
  function ri(rnd, n) { return Math.floor(rnd() * n); }
  function pick(rnd, a) { return a[ri(rnd, a.length)]; }
  function mescola(a, rnd) { return MJ.tavolo.mescola(a, rnd); }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function cod(t) { return T.str(t); }
  function senzaDoppi(a) { return H.senzaDoppi(a); }

  // ------------------------------------------------------------------ mani costruite
  var ORF = T.ORFANI;
  function chowIn(rnd, s, lo, hi) { return { tipo: 'chow', t: s * 9 + lo + ri(rnd, hi - lo + 1) }; }
  function pungIn(rnd, s, lo, hi) { return { tipo: 'pung', t: s * 9 + lo + ri(rnd, hi - lo + 1) }; }
  function pungOnore(rnd) { return { tipo: 'pung', t: 27 + ri(rnd, 7) }; }
  function chowAny(rnd) { return chowIn(rnd, ri(rnd, 3), 0, 6); }
  function pungAny(rnd, po) { return rnd() < po ? pungOnore(rnd) : pungIn(rnd, ri(rnd, 3), 0, 8); }
  function tileAny(rnd, po) { return rnd() < po ? 27 + ri(rnd, 7) : ri(rnd, 27); }

  // motivi: ognuno ritorna {ms: 4 combinazioni, pair: tessera}
  var MOTIVI = {
    libera: function (rnd) {
      var ms = [], i;
      for (i = 0; i < 4; i++) ms.push(rnd() < 0.38 ? pungAny(rnd, 0.22) : chowAny(rnd));
      return { ms: ms, pair: tileAny(rnd, 0.2) };
    },
    seme: function (rnd, o) {
      var s = ri(rnd, 3), ms = [], i, onori = o && o.onori, lo = o && o.stretto ? ri(rnd, 3) : 0, hi = o && o.stretto ? lo + 4 : 6;
      for (i = 0; i < 4; i++) {
        var r = rnd();
        if (onori && r < 0.25) ms.push(pungOnore(rnd));
        else if (r < 0.7) ms.push(chowIn(rnd, s, lo, Math.min(6, hi)));
        else ms.push(pungIn(rnd, s, lo, Math.min(8, hi + 2)));
      }
      return { ms: ms, pair: onori && rnd() < 0.3 ? 27 + ri(rnd, 7) : s * 9 + clamp(lo + ri(rnd, 7), 0, 8) };
    },
    semplici: function (rnd) {
      var ms = [], i;
      for (i = 0; i < 4; i++) ms.push(rnd() < 0.3 ? pungIn(rnd, ri(rnd, 3), 1, 7) : chowIn(rnd, ri(rnd, 3), 1, 5));
      return { ms: ms, pair: ri(rnd, 3) * 9 + 1 + ri(rnd, 7) };
    },
    tris: function (rnd, o) {
      var ms = [], i, po = o && o.onori !== undefined ? o.onori : 0.2;
      for (i = 0; i < 4; i++) ms.push(pungAny(rnd, po));
      return { ms: ms, pair: tileAny(rnd, po) };
    },
    seq: function (rnd) {
      var ms = [], i;
      for (i = 0; i < 4; i++) ms.push(chowAny(rnd));
      return { ms: ms, pair: rnd() < 0.15 ? 27 + ri(rnd, 7) : ri(rnd, 27) };
    },
    term: function (rnd) {
      var ms = [], i;
      for (i = 0; i < 4; i++) {
        var r = rnd();
        if (r < 0.35) ms.push(chowIn(rnd, ri(rnd, 3), 0, 0));
        else if (r < 0.7) ms.push(chowIn(rnd, ri(rnd, 3), 6, 6));
        else if (r < 0.85) ms.push(pungOnore(rnd));
        else { var s = ri(rnd, 3); ms.push({ tipo: 'pung', t: s * 9 + (rnd() < 0.5 ? 0 : 8) }); }
      }
      return { ms: ms, pair: rnd() < 0.5 ? 27 + ri(rnd, 7) : ri(rnd, 3) * 9 + (rnd() < 0.5 ? 0 : 8) };
    },
    sanshoku: function (rnd) {
      var n = ri(rnd, 7), ms = [{ tipo: 'chow', t: n }, { tipo: 'chow', t: 9 + n }, { tipo: 'chow', t: 18 + n }];
      ms.push(rnd() < 0.5 ? chowAny(rnd) : pungAny(rnd, 0.3));
      return { ms: ms, pair: tileAny(rnd, 0.2) };
    },
    ittsu: function (rnd) {
      var s = ri(rnd, 3), ms = [{ tipo: 'chow', t: s * 9 }, { tipo: 'chow', t: s * 9 + 3 }, { tipo: 'chow', t: s * 9 + 6 }];
      ms.push(rnd() < 0.5 ? chowAny(rnd) : pungAny(rnd, 0.3));
      return { ms: ms, pair: tileAny(rnd, 0.25) };
    },
    doppia: function (rnd) {
      var s = ri(rnd, 3), n = ri(rnd, 7), a = { tipo: 'chow', t: s * 9 + n }, ms = [a, { tipo: 'chow', t: a.t }];
      if (rnd() < 0.3) { var b = chowAny(rnd); ms.push(b, { tipo: 'chow', t: b.t }); } else ms.push(chowAny(rnd), rnd() < 0.5 ? chowAny(rnd) : pungAny(rnd, 0.3));
      return { ms: ms, pair: tileAny(rnd, 0.2) };
    },
    onori: function (rnd) {
      var q = 2 + ri(rnd, 3), ms = [], i, usati = [];
      var ons = mescola([27, 28, 29, 30, 31, 32, 33], rnd);
      for (i = 0; i < q; i++) ms.push({ tipo: 'pung', t: ons[i] });
      while (ms.length < 4) ms.push(rnd() < 0.5 ? chowAny(rnd) : pungIn(rnd, ri(rnd, 3), 0, 8));
      return { ms: mescola(ms, rnd), pair: q < 4 && rnd() < 0.6 ? ons[q] : tileAny(rnd, 0.3) };
    },
    draghi: function (rnd) {
      var ms = [{ tipo: 'pung', t: 31 }, { tipo: 'pung', t: 32 }, { tipo: 'pung', t: 33 }];
      ms.push(rnd() < 0.5 ? chowAny(rnd) : pungAny(rnd, 0.1));
      var p = rnd() < 0.5 ? ri(rnd, 27) : 27 + ri(rnd, 4);
      return { ms: ms, pair: p };
    },
    piccoliDraghi: function (rnd) {
      var d = mescola([31, 32, 33], rnd), ms = [{ tipo: 'pung', t: d[0] }, { tipo: 'pung', t: d[1] }];
      ms.push(chowAny(rnd), rnd() < 0.5 ? chowAny(rnd) : pungAny(rnd, 0.1));
      return { ms: ms, pair: d[2] };
    },
    venti: function (rnd) {
      var v = mescola([27, 28, 29, 30], rnd), n = 3 + ri(rnd, 2), ms = [], i;
      for (i = 0; i < n; i++) ms.push({ tipo: 'pung', t: v[i] });
      while (ms.length < 4) ms.push(rnd() < 0.5 ? chowAny(rnd) : pungIn(rnd, ri(rnd, 3), 0, 8));
      return { ms: ms, pair: n === 3 ? v[3] : tileAny(rnd, 0.3) };
    },
    verdi: function (rnd) {
      var ms = [], i, ok = [19, 20, 21, 23, 25];
      for (i = 0; i < 4; i++) {
        var r = rnd();
        if (r < 0.35) ms.push({ tipo: 'chow', t: 19 });
        else if (r < 0.45) ms.push({ tipo: 'pung', t: 32 });
        else ms.push({ tipo: 'pung', t: pick(rnd, ok) });
      }
      return { ms: ms, pair: rnd() < 0.3 ? 32 : pick(rnd, ok) };
    },
    pari: function (rnd) {
      var ms = [], i;
      for (i = 0; i < 4; i++) { var s = ri(rnd, 3); ms.push({ tipo: 'pung', t: s * 9 + 1 + 2 * ri(rnd, 4) }); }
      return { ms: ms, pair: ri(rnd, 3) * 9 + 1 + 2 * ri(rnd, 4) };
    },
    tuttiTerminali: function (rnd) {
      var ms = [], i;
      for (i = 0; i < 4; i++) { var s = ri(rnd, 3); ms.push({ tipo: 'pung', t: s * 9 + (rnd() < 0.5 ? 0 : 8) }); }
      return { ms: ms, pair: ri(rnd, 3) * 9 + (rnd() < 0.5 ? 0 : 8) };
    },
    ciclo: function (rnd) {   // quattro pung consecutivi nello stesso seme (MCR) o sequenze scalate
      var s = ri(rnd, 3), n = ri(rnd, 6), ms = [], i;
      for (i = 0; i < 4; i++) ms.push({ tipo: 'pung', t: s * 9 + n + i });
      return { ms: ms, pair: tileAny(rnd, 0.3) };
    }
  };
  var MOTIVI_NOMI = ['libera', 'seme', 'semplici', 'tris', 'seq', 'term', 'sanshoku', 'ittsu', 'doppia', 'onori', 'draghi', 'piccoliDraghi', 'venti', 'verdi', 'pari', 'tuttiTerminali', 'ciclo'];

  function contatori(ms, pair) {
    var c = new Int8Array(34), i, bad = false;
    ms.forEach(function (m) {
      if (m.tipo === 'chow') { c[m.t]++; c[m.t + 1]++; c[m.t + 2]++; } else c[m.t] += 3;
    });
    c[pair] += 2;
    for (i = 0; i < 34; i++) if (c[i] > 4) bad = true;
    return bad ? null : c;
  }
  // costruisce una mano completa (4 combinazioni + coppia) con il motivo dato
  function costruisci(rnd, nome, o) {
    for (var i = 0; i < 40; i++) {
      var s = MOTIVI[nome](rnd, o), c = contatori(s.ms, s.pair);
      if (c) return { ms: s.ms, pair: s.pair, c: c };
    }
    return null;
  }

  // forme speciali
  function manoCoppie(rnd, modo) {
    var pool = [], i;
    if (modo === 'seme') { var s = ri(rnd, 3); for (i = 0; i < 9; i++) pool.push(s * 9 + i); }
    else if (modo === 'semplici') { for (i = 0; i < 27; i++) if (T.isSemplice(i)) pool.push(i); }
    else if (modo === 'orfani') pool = ORF.slice();
    else if (modo === 'semeOnori') { var s2 = ri(rnd, 3); for (i = 0; i < 9; i++) pool.push(s2 * 9 + i); for (i = 27; i < 34; i++) pool.push(i); }
    else for (i = 0; i < 34; i++) pool.push(i);
    var sc = mescola(pool, rnd).slice(0, 7), c = new Int8Array(34);
    if (sc.length < 7) return null;
    sc.forEach(function (t) { c[t] = 2; });
    return c;
  }
  function manoOrfani(rnd) {
    var c = new Int8Array(34);
    ORF.forEach(function (t) { c[t] = 1; });
    c[pick(rnd, ORF)]++;
    return c;
  }
  function manoNovePorte(rnd) {
    var s = ri(rnd, 3), c = new Int8Array(34), i;
    c[s * 9] = 3; c[s * 9 + 8] = 3;
    for (i = 1; i < 8; i++) c[s * 9 + i] = 1;
    c[s * 9 + ri(rnd, 9)]++;
    return c;
  }
  function manoAnnodata(rnd) {
    var p = ri(rnd, 6), c = new Int8Array(34), i;
    M.KNIT[p].forEach(function (t) { c[t]++; });
    for (var tent = 0; tent < 30; tent++) {
      var c2 = new Int8Array(c), m = rnd() < 0.5 ? chowAny(rnd) : pungAny(rnd, 0.3);
      if (m.tipo === 'chow') { c2[m.t]++; c2[m.t + 1]++; c2[m.t + 2]++; } else c2[m.t] += 3;
      var pr = tileAny(rnd, 0.25); c2[pr] += 2;
      var ok = true; for (i = 0; i < 34; i++) if (c2[i] > 4) ok = false;
      if (ok) return c2;
    }
    return null;
  }
  function manoOnoriAnnodate(rnd) {
    var p = ri(rnd, 6), pool = M.KNIT[p].concat([27, 28, 29, 30, 31, 32, 33]), sc = mescola(pool, rnd).slice(0, 14), c = new Int8Array(34);
    sc.forEach(function (t) { c[t] = 1; });
    return c;
  }

  // ------------------------------------------------------------------ combinazioni scoperte
  // Sceglie k combinazioni (indici in ms) da mettere fuori dalla mano. Ritorna {nascoste: Int8Array, comb: [...], c14}.
  function espone(rnd, ms, c, k, o) {
    var nasc = new Int8Array(c), comb = [], idx = mescola([0, 1, 2, 3], rnd).slice(0, k), i;
    o = o || {};
    idx.forEach(function (ix) {
      var m = ms[ix], tess = m.tipo === 'chow' ? [m.t, m.t + 1, m.t + 2] : [m.t, m.t, m.t];
      tess.forEach(function (t) { nasc[t]--; });
      var el = { tipo: m.tipo, t: m.t, stato: 'scoperto', da: m.tipo === 'chow' ? '<' : pick(rnd, ['<', '^', '>']), presa: null, daG: null };
      if (m.tipo === 'pung' && rnd() < (o.kong || 0)) {
        // kong: serve una quarta copia che non e' gia' in mano
        var tot = nasc[m.t] + 3;
        // le copie sono contate fuori dalla mano: la quarta non deve essere tra le tessere nascoste ne' tra le altre combinazioni
        if (nasc[m.t] === 0) { el.tipo = 'kong'; el.stato = rnd() < 0.5 ? 'nascosto' : 'scoperto'; el.da = el.stato === 'nascosto' ? null : el.da; }
      }
      if (el.tipo === 'kong' && el.stato === 'nascosto') el.da = null;
      comb.push(el);
    });
    // controllo copie
    var tot2 = new Int8Array(nasc);
    comb.forEach(function (m) { M.tessereDi(m).forEach(function (t) { tot2[t]++; }); });
    for (i = 0; i < 34; i++) if (tot2[i] > 4) return null;
    return { nascoste: nasc, comb: comb };
  }
  function stringaMano(nasc, comb) { return M.formatta({ nascoste: nasc, combinazioni: comb || [], fiori: [] }); }

  // una mano (completa) con k combinazioni scoperte, pronta per essere scritta
  function manoDa(rnd, motivo, k, o) {
    var b = costruisci(rnd, motivo, o);
    if (!b) return null;
    var e = espone(rnd, b.ms, b.c, k, o);
    if (!e) return null;
    return { b: b, nasc: e.nascoste, comb: e.comb };
  }

  // ------------------------------------------------------------------ riempimento a quote
  // Raccoglie esercizi per livello senza ripetizioni: quote[lv] = quanti ne servono (indice 1..10).
  function Secchio(quote, maxPer) {
    this.q = quote; this.n = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; this.out = []; this.vis = {}; this.maxPer = maxPer || 0;
  }
  Secchio.prototype.pieno = function () { for (var i = 1; i <= 10; i++) if (this.n[i] < (this.q[i] || 0)) return false; return true; };
  Secchio.prototype.libero = function (lv) { return lv >= 1 && lv <= 10 && this.n[lv] < (this.q[lv] || 0); };
  Secchio.prototype.aggiungi = function (rec) {
    var lv = rec[1];
    if (!this.libero(lv)) return false;
    var k = JSON.stringify(rec.slice(3, 5));
    if (this.vis[k]) return false;
    this.vis[k] = 1; this.n[lv]++; this.out.push(rec);
    return true;
  };
  var MODO_UNO = false;   // true mentre si cerca un solo esercizio (allenamento infinito)
  function riempi(sec, rnd, gen, tentativi) {
    for (var i = 0; i < tentativi && !sec.pieno() && !(MODO_UNO && sec.out.length); i++) {
      var r = gen(rnd, sec);
      if (r) sec.aggiungi(r);
    }
    return sec;
  }
  function quote(a) { var q = [0]; for (var i = 0; i < 10; i++) q.push(a[i] || 0); return q; }

  // ------------------------------------------------------------------ riconosci (r)
  function universo(reg) { var u = [], i; for (i = 0; i < 34; i++) u.push(i); if (reg !== 'riichi') for (i = 34; i < 42; i++) u.push(i); return u; }
  function distrattoriRic(rnd, reg, t, liv) {
    var u = universo(reg), out = [], num = t < 27 ? t % 9 : -1, s = t < 27 ? (t / 9) | 0 : -1, pool = [];
    if (liv === 1) {
      pool = u.filter(function (x) {
        if (x === t) return false;
        if (t < 27 && x < 27) return Math.abs((x % 9) - num) >= 3 && ((x / 9) | 0) !== s;
        if (t >= 27 && t < 34) return x >= 27 && x < 34 ? true : (x < 27 ? (x % 9 === 0 || x % 9 === 8 || true) : false);
        return x !== t;
      });
      if (t >= 27 && t < 34) pool = u.filter(function (x) { return x !== t && x < 34 && (x >= 27 || rnd() < 0.15); });
    } else if (liv === 2) {
      if (t < 27) pool = u.filter(function (x) { return x !== t && x < 27 && ((x / 9) | 0) === s; });
      else if (t < 34) pool = u.filter(function (x) { return x !== t && x >= 27 && x < 34; });
      else pool = u.filter(function (x) { return x !== t && x >= 34; });
    } else if (liv === 3) {
      if (t < 27) pool = u.filter(function (x) { return x !== t && x < 27 && (x % 9) === num; });
      else if (t < 34) pool = u.filter(function (x) { return x !== t && x >= 27 && x < 34; });
      else pool = u.filter(function (x) { return x !== t && x >= 34 && (x < 38) === (t < 38); });
      if (pool.length < 3) pool = pool.concat(u.filter(function (x) { return x !== t && x < 27 && Math.abs((x % 9) - (t % 9)) <= 1; }));
    } else {
      if (t < 27) pool = u.filter(function (x) { return x !== t && x < 27 && (((x / 9) | 0) === s ? Math.abs(x - t) <= 2 : (x % 9) === num || Math.abs((x % 9) - num) === 1); });
      else if (t < 34) pool = u.filter(function (x) { return x !== t && x >= 27 && x < 34 && ((x < 31) === (t < 31)); });
      else pool = u.filter(function (x) { return x !== t && x >= 34; });
      if (pool.length < 3) pool = u.filter(function (x) { return x !== t; });
    }
    pool = mescola(senzaDoppi(pool), rnd);
    if (t < 34 && liv <= 2) pool = pool.filter(function (x) { return x < 34; });
    for (var i = 0; i < pool.length && out.length < 3; i++) out.push(pool[i]);
    if (out.length < 3) { var rest = mescola(u.filter(function (x) { return x !== t && out.indexOf(x) < 0 && (t >= 34 || x < 34); }), rnd); while (out.length < 3) out.push(rest.pop()); }
    return out;
  }
  function genRiconosci(reg, rnd) {
    var sec = new Secchio(quote([480, 480, 480, 480]));
    var u = universo(reg);
    for (var giro = 0; giro < 6 && !sec.pieno(); giro++) {
      u.forEach(function (t) {
        for (var liv = 1; liv <= 4; liv++) {
          if (t >= 34 && liv === 1) continue;
          if (t >= 34 && liv === 4) continue;
          var d = distrattoriRic(rnd, reg, t, liv), opz = mescola([t].concat(d), rnd);
          var lvl = t >= 34 ? (liv === 2 ? 3 : 4) : (t >= 27 ? (liv === 1 ? 1 : liv === 4 ? 3 : 2) : liv);
          // al massimo 3 varianti per tessera e livello
          var chiave = cod(t) + ':' + lvl;
          sec.cnt = sec.cnt || {};
          if ((sec.cnt[chiave] || 0) >= 3) continue;
          if (sec.aggiungi(['r', lvl, t >= 34 ? 'fio' : 'tes', cod(t), opz.map(cod).join(' ')])) sec.cnt[chiave] = (sec.cnt[chiave] || 0) + 1;
        }
      });
    }
    return sec.out;
  }

  // ------------------------------------------------------------------ tocca (t)
  function gruppoTocca(rnd, reg, t, n, liv) {
    // n tessere: la tessera t piu' n-1 diverse (tutte diverse), con difficolta' crescente
    var u = universo(reg).filter(function (x) { return x !== t && (x < 34 || t >= 34); }), pool;
    if (liv <= 1) pool = u.filter(function (x) { return t < 27 ? (x >= 27 || (x % 9 !== t % 9 && ((x / 9) | 0) !== ((t / 9) | 0))) : x < 27; });
    else if (liv === 2) pool = u.filter(function (x) { return t < 27 ? ((x % 9 === t % 9) || ((x / 9) | 0) === ((t / 9) | 0)) : (x >= 27 || (x % 9 === 0)); });
    else pool = u.filter(function (x) { return t < 27 ? (x < 27 && ((x % 9 === t % 9) || (((x / 9) | 0) === ((t / 9) | 0) && Math.abs(x - t) <= 2))) : (x >= 27 && x < 34); });
    pool = mescola(senzaDoppi(pool), rnd);
    if (pool.length < n - 1) pool = mescola(u, rnd);
    return mescola([t].concat(pool.slice(0, n - 1)), rnd);
  }
  function genTocca(reg, rnd) {
    var sec = new Secchio(quote([140, 260, 240, 160, 90]));
    var u = universo(reg);
    // 1. "Tocca <tessera>" tra 4-6
    for (var giro = 0; giro < 3 && !sec.pieno(); giro++) {
      u.forEach(function (t) {
        var liv = 1 + ri(rnd, 3), n = 4 + ri(rnd, 2) + (liv === 3 ? 1 : 0);
        var g = gruppoTocca(rnd, reg, t, n, liv);
        sec.aggiungi(['t', liv === 3 ? 3 : liv, t >= 34 ? 'fio' : 'tes', 'n:' + cod(t), g.map(cod).join(' ')]);
      });
    }
    // 2. famiglie di tessere: si mostrano 6-8 tessere diverse con almeno una (e non tutte) giuste
    var kinds = [['T', 2], ['O', 1], ['D', 1], ['V', 1], ['S', 2], ['Pa', 3], ['Di', 3], ['Z:m', 2], ['Z:p', 2], ['Z:s', 2]];
    if (reg !== 'hk') kinds.push(['G', 5]);
    if (reg !== 'riichi') kinds.push(['F', 3]);
    for (var i = 0; i < 4000 && !sec.pieno(); i++) {
      var kd = pick(rnd, kinds), f = H.TOCCA[kd[0]].f, n2 = 6 + ri(rnd, 3);
      var uu = kd[0] === 'F' ? universo(reg) : u.filter(function (x) { return x < 34; });
      var good = uu.filter(function (x) { return f(x); }), bad = uu.filter(function (x) { return !f(x); });
      var ng = 1 + ri(rnd, 3);
      if (kd[0] === 'F') { ng = 2 + ri(rnd, 3); }
      var g2 = mescola(good, rnd).slice(0, ng).concat(mescola(bad, rnd).slice(0, n2 - ng));
      if (kd[0] === 'F') g2 = mescola(good, rnd).slice(0, ng).concat(mescola(bad.filter(function (x) { return x < 34; }), rnd).slice(0, n2 - ng));
      g2 = mescola(g2, rnd);
      var lvl = kd[1] + (ng >= 3 ? 1 : 0);
      sec.aggiungi(['t', clamp(lvl, 1, 5), kd[0] === 'F' ? 'fio' : 'tes', kd[0], g2.map(cod).join(' ')]);
    }
    // 3. sequenze: due tessere in mano, tocca quelle che fanno sequenza
    for (var j = 0; j < 800 && sec.n[2] + sec.n[3] + sec.n[4] < 1000; j++) {
      var s = ri(rnd, 3), a = ri(rnd, 8), gap = rnd() < 0.25, b = gap ? a + 2 : a + 1;
      if (b > 8) continue;
      var due = [s * 9 + a, s * 9 + b], buone = [];
      for (var x = 0; x < 27; x++) {
        var tri = [due[0], due[1], x].sort(function (p, q) { return p - q; });
        if (x !== due[0] && x !== due[1] && tri[1] === tri[0] + 1 && tri[2] === tri[1] + 1 && ((tri[0] / 9) | 0) === ((tri[2] / 9) | 0)) buone.push(x);
      }
      if (!buone.length) continue;
      var cattive = []; for (var y = 0; y < 34; y++) if (buone.indexOf(y) < 0) cattive.push(y);
      var ng2 = Math.min(buone.length, 1 + ri(rnd, 2)), gg = mescola(buone, rnd).slice(0, ng2);
      if (buone.length > 1 && rnd() < 0.5) gg = buone.slice();
      var cc = mescola(cattive.filter(function (z) { return z !== due[0] && z !== due[1]; }), rnd);
      var show = mescola(gg.concat(cc.slice(0, 6 - gg.length)), rnd);
      // il giocatore deve toccare tutte quelle giuste tra le mostrate: tutte quelle in 'buone' presenti
      sec.aggiungi(['t', gap ? 3 : (a === 0 || b === 8 ? 3 : 2), 'tes', 'q:' + due.map(cod).join(' '), show.map(cod).join(' ')]);
    }
    // 4. dora (riichi)
    if (reg === 'riichi') {
      for (var k = 0; k < 34; k++) {
        var ind = k, dd = T.successiva(ind), alt = mescola(u.filter(function (z) { return z !== dd && z < 34; }), rnd).slice(0, 3);
        sec.aggiungi(['t', (ind % 9 === 8 && ind < 27) || ind === 30 || ind === 33 ? 4 : (ind >= 27 ? 3 : 2), 'tes', 'd:' + cod(ind), mescola([dd].concat(alt), rnd).map(cod).join(' ')]);
      }
    }
    // 5. fiori del posto (Hong Kong)
    if (reg !== 'riichi') {
      for (var p = 0; p < 4; p++) for (var v = 0; v < 3; v++) {
        var mio = [34 + p, 38 + p], altri = mescola([34, 35, 36, 37, 38, 39, 40, 41].filter(function (z) { return mio.indexOf(z) < 0; }), rnd).slice(0, 4);
        sec.aggiungi(['t', 4, 'fio', 'fp:' + p, mescola(mio.concat(altri), rnd).map(cod).join(' ')]);
      }
    }
    return sec.out;
  }

  // ------------------------------------------------------------------ forma (m)
  function genForma(reg, rnd) {
    var sec = new Secchio(quote([60, 70, 50, 30]));
    for (var i = 0; i < 4000 && !sec.pieno(); i++) {
      var k = ri(rnd, 12), v, lv;
      if (k === 0) { var t0 = ri(rnd, 34); v = [t0, t0, t0]; lv = 1; }
      else if (k === 1) { var s1 = ri(rnd, 3), n1 = ri(rnd, 7); v = [s1 * 9 + n1, s1 * 9 + n1 + 1, s1 * 9 + n1 + 2]; lv = 1; }
      else if (k === 2) { var t2 = ri(rnd, 34); v = [t2, t2, t2, t2]; lv = 2; }
      else if (k === 3) { var t3 = ri(rnd, 34); v = [t3, t3]; lv = 1; }
      else if (k === 4) { var s4 = ri(rnd, 3), n4 = ri(rnd, 6); v = [s4 * 9 + n4, s4 * 9 + n4 + 1, s4 * 9 + n4 + 3]; lv = 2; }
      else if (k === 5) { var n5 = ri(rnd, 7), a5 = ri(rnd, 3), b5 = (a5 + 1 + ri(rnd, 2)) % 3; v = [a5 * 9 + n5, b5 * 9 + n5 + 1, ((a5 + b5 === 1 ? 2 : (a5 + b5 === 2 ? 1 : 0)) * 9) + n5 + 2]; lv = 3; }
      else if (k === 6) { var h6 = mescola([27, 28, 29, 30, 31, 32, 33], rnd).slice(0, 3); v = h6; lv = 2; }
      else if (k === 7) { var s7 = ri(rnd, 3); v = [s7 * 9 + 7, s7 * 9 + 8, s7 * 9]; lv = 3; }
      else if (k === 8) { var t8 = ri(rnd, 34), o8 = (t8 + 1 + ri(rnd, 30)) % 34; v = [t8, t8, o8]; lv = 3; }
      else if (k === 9) { var t9 = ri(rnd, 34), o9 = (t9 + 1 + ri(rnd, 30)) % 34; v = [t9, o9]; lv = 2; }
      else if (k === 10) { var t10 = ri(rnd, 34), o10 = (t10 + 1 + ri(rnd, 30)) % 34; v = [t10, t10, t10, o10]; lv = 3; }
      else { var s11 = ri(rnd, 3), n11 = ri(rnd, 7), vv = [s11 * 9 + n11, s11 * 9 + n11 + 1, s11 * 9 + n11 + 2]; v = vv; lv = 1; }
      v = mescola(v, rnd).sort(function (a, b) { return a - b; });
      if (v.some(function (x) { return x > 33; })) continue;
      sec.aggiungi(['m', lv, 'for', T.formatta(v)]);
    }
    return sec.out;
  }

  // ------------------------------------------------------------------ completa (c)
  function formaSpeciale(reg, c) {
    var o = H.opt(reg, 0), d = M.shantenDettaglio(c, o);
    return Math.min(d.settecoppie, d.orfani, d.annodate, d.scalaAnnodata) <= d.base && Math.min(d.settecoppie, d.orfani, d.annodate, d.scalaAnnodata) < 99;
  }
  function numSemi(c) { var s = 0; for (var k = 0; k < 3; k++) { var n = 0; for (var i = 0; i < 9; i++) n += c[k * 9 + i]; if (n) s++; } return s; }
  function maxSeme(c) { var m = 0; for (var k = 0; k < 3; k++) { var n = 0; for (var i = 0; i < 9; i++) n += c[k * 9 + i]; if (n > m) m = n; } return m; }
  function haQuattro(c) { for (var i = 0; i < 34; i++) if (c[i] >= 4) return true; return false; }

  // mano completa per i test, di vari motivi
  function manoCompletaVaria(reg, rnd, k) {
    var motivi = ['libera', 'libera', 'libera', 'seme', 'seme', 'semplici', 'tris', 'seq', 'term', 'sanshoku', 'ittsu', 'doppia', 'onori'];
    var r = rnd();
    if (k === 0 && reg !== 'hk' && r < 0.06) { var c0 = manoCoppie(rnd, pick(rnd, ['misto', 'seme', 'semplici', 'orfani'])); if (c0) return { nasc: c0, comb: [], c14: c0, ms: null }; }
    if (k === 0 && r > 0.06 && r < 0.09) return (function () { var c1 = manoOrfani(rnd); return { nasc: c1, comb: [], c14: c1, ms: null }; })();
    if (k === 0 && reg === 'mcr' && r > 0.09 && r < 0.12) { var c2 = rnd() < 0.5 ? manoAnnodata(rnd) : manoOnoriAnnodate(rnd); if (c2) return { nasc: c2, comb: [], c14: c2, ms: null }; }
    if (k <= 1 && reg === 'mcr' && r > 0.17 && r < 0.2) { /* scala annodata con una scoperta: troppo rara, si lascia al caso */ }
    if (k === 0 && r > 0.2 && r < 0.23) { var c3 = manoNovePorte(rnd); return { nasc: c3, comb: [], c14: c3, ms: null }; }
    var m = manoDa(rnd, pick(rnd, motivi), k, { kong: 0.12 });
    if (!m) return null;
    return { nasc: m.nasc, comb: m.comb, c14: m.nasc, ms: m.b.ms };
  }
  // piccole modifiche che spesso rompono la mano
  function fuoriDa(comb) { var f = new Int8Array(34); (comb || []).forEach(function (m) { M.tessereDi(m).forEach(function (t) { f[t]++; }); }); return f; }
  function mutaMano(rnd, c, n, fuori) {
    var d = new Int8Array(c), i, fatti = 0, guardia = 0;
    fuori = fuori || new Int8Array(34);
    while (fatti < n && guardia++ < 40) {
      var ids = T.daContatori(d), t = pick(rnd, ids), nuova;
      var r = rnd();
      if (r < 0.5 && t < 27) { var dd = pick(rnd, [-2, -1, 1, 2]); nuova = t + dd; if (nuova < 0 || nuova > 26 || ((nuova / 9) | 0) !== ((t / 9) | 0)) continue; }
      else if (r < 0.75) nuova = ri(rnd, 34);
      else nuova = t < 27 ? ((t / 9) | 0) * 9 + ri(rnd, 9) : 27 + ri(rnd, 7);
      if (nuova === t || d[nuova] + fuori[nuova] >= 4) continue;
      d[t]--; d[nuova]++; fatti++;
    }
    return fatti === n ? d : null;
  }
  function genCompleta(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([60, 90, 100, 100, 90, 70, 50, 30, 20, 0]));
    var tent = 0;
    function gen() {
      var k = rnd() < 0.7 ? 0 : 1 + ri(rnd, 2), m = manoCompletaVaria(reg, rnd, k);
      if (!m) return null;
      var o = H.opt(reg, k), c = m.nasc;
      var si = rnd() < 0.5;
      var fin = c, cls = 'fin';
      if (!si) {
        fin = mutaMano(rnd, c, 1 + (rnd() < 0.25 ? 1 : 0), fuoriDa(m.comb));
        if (!fin) return null;
      }
      var vero = M.completa(fin, o);
      var sc = vero ? M.scomponi(fin, o).length : 0;
      var score = 0;
      if (formaSpeciale(reg, fin) && k === 0) { var dd = M.shantenDettaglio(fin, o); if (vero ? sc && M.scomponi(fin, o).some(function (x) { return x.forma !== 'base'; }) : Math.min(dd.settecoppie, dd.orfani, dd.annodate) <= 1) { score += 3; cls = 'spe'; } }
      if (vero) { if (sc >= 3) score += 2; else if (sc === 2) score += 1; }
      else { var s = M.shanten(fin, o); if (s === 0) score += 1; else if (s >= 3) score -= 1; }
      if (k > 0) { score += 1; if (cls === 'fin') cls = 'ape'; }
      if (haQuattro(fin)) score += 1;
      if (maxSeme(fin) >= 9) score += 2; else if (maxSeme(fin) >= 7) score += 1;
      var lv = clamp(1 + score, 1, 9);
      if (!vero && lv === 1 && rnd() < 0.6) return null;   // pochi "no" ovvi
      var tema = cls === 'spe' ? 'spe' : (k > 0 ? 'ape' : 'fin');
      return ['c', lv, tema, stringaMano(fin, m.comb)];
    }
    riempi(sec, rnd, gen, opz && opz.tent || 60000);
    return sec.out;
  }

  // ------------------------------------------------------------------ attese (a)
  function manoPronta(reg, rnd, k, o) {
    var motivi = ['libera', 'libera', 'libera', 'seme', 'seme', 'seme', 'semplici', 'tris', 'seq', 'doppia', 'onori', 'sanshoku', 'ittsu'];
    var r = rnd();
    if (k === 0 && reg !== 'hk' && r < 0.1) { var c0 = manoCoppie(rnd, pick(rnd, ['misto', 'seme', 'semplici', 'semeOnori'])); if (c0) { var ids0 = T.daContatori(c0), t0 = pick(rnd, ids0); c0[t0]--; return { nasc: c0, comb: [], special: 'c7' }; } }
    if (k === 0 && r > 0.1 && r < 0.14) { var c1 = manoOrfani(rnd), ids1 = T.daContatori(c1), t1 = pick(rnd, ids1); c1[t1]--; return { nasc: c1, comb: [], special: 'orfani' }; }
    if (k === 0 && reg === 'mcr' && r > 0.14 && r < 0.17) { var c2 = manoAnnodata(rnd); if (c2) { var ids2 = T.daContatori(c2), t2 = pick(rnd, ids2); c2[t2]--; return { nasc: c2, comb: [], special: 'ann' }; } }
    if (k === 0 && r > 0.18 && r < 0.2) { var c3 = manoNovePorte(rnd), ids3 = T.daContatori(c3), t3 = pick(rnd, ids3); c3[t3]--; return { nasc: c3, comb: [], special: 'porte' }; }
    var m = manoDa(rnd, pick(rnd, motivi), k, { kong: 0.1, stretto: rnd() < 0.4 });
    if (!m) return null;
    var c = m.nasc, ids = T.daContatori(c), t = pick(rnd, ids);
    c[t]--;
    return { nasc: c, comb: m.comb, special: null };
  }
  function genAttese(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([60, 90, 90, 90, 80, 70, 60, 45, 30, 20]));
    function gen() {
      var k = rnd() < 0.75 ? 0 : 1 + ri(rnd, 2), m = manoPronta(reg, rnd, k);
      if (!m) return null;
      var o = H.opt(reg, k), c = m.nasc;
      if (M.shanten(c, o) !== 0) return null;
      var w = M.attese(c, o);
      if (!w.length) return null;
      var fu = fuoriDa(m.comb);
      if (w.some(function (t) { return c[t] + fu[t] >= 4; })) return null;   // attesa "morta": le quattro copie sono gia' in mano
      var nw = w.length, denso = 0, usate = {};
      w.forEach(function (t) { if (t < 27) usate[(t / 9) | 0] = 1; });
      for (var s in usate) { for (var i = 0; i < 9; i++) denso += c[(+s) * 9 + i]; }
      var score = 0;
      score += nw === 1 ? 0 : nw === 2 ? 1 : nw === 3 ? 2 : nw === 4 ? 3 : 4;
      score += denso >= 10 ? 3 : denso >= 7 ? 2 : denso >= 4 ? 1 : 0;
      if (m.special === 'c7') score += 2; else if (m.special === 'orfani') score += (nw > 1 ? 4 : 3); else if (m.special === 'ann') score += 3; else if (m.special === 'porte') score += 2;
      if (k > 0) score += 1;
      var lv = clamp(1 + score, 1, 10);
      var tema = m.special ? 'spe' : (k > 0 ? 'ape' : 'att');
      // le forme speciali si vedono anche per caso nella mano normale: se la lettura e' speciale ma la costruzione no, si lascia
      return ['a', lv, tema, stringaMano(c, m.comb)];
    }
    riempi(sec, rnd, gen, opz && opz.tent || 80000);
    return sec.out;
  }

  // ------------------------------------------------------------------ scarta (s)
  function genScarta(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([70, 110, 140, 140, 140, 130, 110, 80, 50, 30]));
    function gen() {
      var k = rnd() < 0.72 ? 0 : 1 + ri(rnd, 2), m = manoCompletaVaria(reg, rnd, k);
      if (!m) return null;
      var o = H.opt(reg, k), c = m.nasc;
      var mut = 1 + ri(rnd, rnd() < 0.5 ? 3 : 5);
      var h14 = mutaMano(rnd, c, mut, fuoriDa(m.comb));
      if (!h14) return null;
      if (M.shanten(h14, o) < 0) return null;
      // si sceglie la tessera "pescata" tra quelle della mano
      var ids = T.daContatori(h14), pe = pick(rnd, ids);
      var rows = M.consigliaScarto(h14, o, null);
      var best = rows[0];
      var ott = rows.filter(function (r) { return r.shanten === best.shanten && r.ukeire === best.ukeire; });
      var buo = rows.filter(function (r) { return r.shanten === best.shanten && r.ukeire < best.ukeire && r.ukeire >= 0.8 * best.ukeire; });
      if (!best.tessere.length && best.shanten >= 0) return null;   // un "passo" senza tessere utili non si insegna
      var stessi = rows.filter(function (r) { return r.shanten === best.shanten; });
      var altri = rows.filter(function (r) { return r.shanten === best.shanten && ott.indexOf(r) < 0; });
      var gap = altri.length ? (best.ukeire - altri[0].ukeire) / Math.max(1, best.ukeire) : 1;
      var score = 0;
      score += stessi.length <= 2 ? 0 : stessi.length <= 4 ? 1 : stessi.length <= 7 ? 2 : 3;
      score += gap >= 0.5 ? 0 : gap >= 0.3 ? 1 : gap >= 0.15 ? 2 : 3;
      if (ott.length > 1) score += 1;
      if (best.shanten === 0 && stessi.length > 2) score += 1;
      if (k > 0) score += 1;
      var d = M.shantenDettaglio(new Int8Array(h14), o), spec = false;
      var cb = new Int8Array(h14); cb[best.scarto]--;
      var dd = M.shantenDettaglio(cb, o);
      if (dd.min < dd.base) spec = true;
      if (spec) score += 2;
      var lv = clamp(1 + score, 1, 10);
      // se la mano e' lontana dalla vittoria, e' piu' facile
      if (best.shanten >= 3) lv = Math.max(1, lv - 1);
      var tema = spec ? 'spe' : (k > 0 ? 'ape' : 'sca');
      var rest = new Int8Array(h14); rest[pe]--;
      var cod2 = function (r) { return cod(r.scarto); };
      return ['s', lv, tema, stringaMano(rest, m.comb), cod(pe), ott.map(cod2).join(' '), buo.map(cod2).join(' ')];
    }
    riempi(sec, rnd, gen, opz && opz.tent || 90000);
    return sec.out;
  }

  // ------------------------------------------------------------------ punti (p), vincere (v), combinazioni (k)
  var LADDER_RIICHI = [300, 400, 500, 700, 800, 1000, 1100, 1300, 1500, 1600, 2000, 2300, 2400, 2600, 2900, 3200, 3600, 3900, 4000, 4500, 5200, 5800, 6000, 6400, 7700, 8000, 9600, 11600, 12000, 16000, 18000, 24000, 32000, 36000, 48000, 64000, 96000];
  var LADDER_MCR = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 40, 44, 48, 52, 56, 64, 72, 76, 88, 96, 104, 120, 128];
  function vicini(ladder, v, n, rnd) {
    var i = ladder.indexOf(v), pool = [];
    if (i < 0) { for (var j = 0; j < ladder.length; j++) if (ladder[j] > v) { i = j - 0.5; break; } if (i < 0) i = ladder.length - 0.5; }
    for (var d = 1; d <= 4; d++) {
      var a = Math.round(i - d + (i % 1 ? 0.5 : 0)), b = Math.round(i + d - (i % 1 ? 0.5 : 0));
      if (i % 1) { a = Math.floor(i) - (d - 1); b = Math.ceil(i) + (d - 1); }
      if (a >= 0 && ladder[a] !== undefined && ladder[a] !== v) pool.push(ladder[a]);
      if (ladder[b] !== undefined && ladder[b] !== v) pool.push(ladder[b]);
    }
    return pool;
  }
  function opzioniNumeri(reg, chiede, risp, alt, rnd) {
    var pool = [], uniq = {}, add = function (x) { if (x !== risp && x >= 0 && !uniq[x]) { uniq[x] = 1; pool.push(x); } };
    // gli errori tipici (valori della stessa mano con una condizione cambiata) vengono prima
    mescola(alt, rnd).forEach(add);
    var base = [];
    if (chiede === 'han' || chiede === 'faan') { [risp - 1, risp + 1, risp + 2, risp - 2, risp + 3].forEach(function (x) { if (x >= 0) base.push(x); }); }
    else if (chiede === 'fu') { [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110].forEach(function (x) { if (Math.abs(x - risp) <= 30) base.push(x); }); base.sort(function (a, b) { return Math.abs(a - risp) - Math.abs(b - risp); }); }
    else if (reg === 'mcr') base = vicini(LADDER_MCR, risp, 4, rnd);
    else base = vicini(LADDER_RIICHI, risp, 4, rnd);
    if (chiede === 'han' || chiede === 'faan' || chiede === 'fu') base.forEach(add); else mescola(base.slice(0, 6), rnd).forEach(add);
    var sc = pool.slice(0, 3);
    // se mancano, si riempie con i piu' vicini
    var k = 1; while (sc.length < 3 && k < 200) { var x = risp + k; if (x >= 0 && sc.indexOf(x) < 0) sc.push(x); k++; }
    var out = [risp].concat(sc.slice(0, 3));
    return out.sort(function (a, b) { return a - b; });
  }

  // un contesto di vincita a caso
  function contestoVincita(reg, rnd, chiusa, haKong, tutteChiuse) {
    var modo = ri(rnd, 2), posto = ri(rnd, 4), giro = ri(rnd, 3 + (reg === 'riichi' ? 0 : 1) > 4 ? 4 : 4), cond = '', dora = [], fiori = [];
    giro = rnd() < 0.7 ? (rnd() < 0.6 ? 0 : 1) : ri(rnd, 4);
    if (reg === 'riichi') {
      if (chiusa && rnd() < 0.4) { cond += 'r'; if (rnd() < 0.12) cond += 'i'; }
      if (rnd() < 0.04) cond += 'h';
      var nd = (function () { var r = rnd(); return r < 0.5 ? 0 : r < 0.8 ? 1 : r < 0.93 ? 2 : 3; })();
      for (var i = 0; i < nd; i++) dora.push(ri(rnd, 34));
    } else {
      if (rnd() < 0.05) cond += 'h';
      if (haKong && rnd() < 0.25) cond += 'x';
      var nf = (function () { var r = rnd(); return r < 0.4 ? 0 : r < 0.65 ? 1 : r < 0.85 ? 2 : r < 0.95 ? 3 : 4; })();
      fiori = mescola([34, 35, 36, 37, 38, 39, 40, 41], rnd).slice(0, nf).sort(function (a, b) { return a - b; });
    }
    return [modo, posto, giro, cond, T.formatta(dora), T.formatta(fiori)];
  }
  // genera la base di una vincita: {mano(14 tessere con la vincente), vincente, ctx}
  function baseVincita(reg, rnd, quale) {
    var k = (function () { var r = rnd(); return reg === 'riichi' ? (r < 0.6 ? 0 : r < 0.85 ? 1 : r < 0.95 ? 2 : 3) : (r < 0.4 ? 0 : r < 0.7 ? 1 : r < 0.9 ? 2 : 3); })();
    var motivo = quale || pick(rnd, MOTIVI_NOMI.concat(['libera', 'libera', 'seme', 'semplici', 'seq', 'seq', 'tris']));
    var speciale = null, nasc, comb = [], ms = null;
    var r = rnd();
    if (!quale && k === 0 && reg !== 'hk' && r < 0.07) { var cc = manoCoppie(rnd, pick(rnd, ['misto', 'misto', 'seme', 'semplici', 'semeOnori'])); if (cc) { nasc = cc; speciale = 'c7'; } }
    else if (!quale && k === 0 && r < 0.1) { nasc = manoOrfani(rnd); speciale = 'orfani'; }
    else if (!quale && k === 0 && reg === 'mcr' && r < 0.14) { nasc = rnd() < 0.5 ? manoAnnodata(rnd) : manoOnoriAnnodate(rnd); speciale = 'ann'; if (!nasc) return null; }
    else if (!quale && k === 0 && r < 0.16) { nasc = manoNovePorte(rnd); speciale = 'porte'; }
    if (!nasc) {
      var m = manoDa(rnd, motivo, k, { kong: 0.25 });
      if (!m) return null;
      nasc = m.nasc; comb = m.comb; ms = m.b.ms;
    }
    var ids = T.daContatori(nasc);
    if (!ids.length) return null;
    var vinc = pick(rnd, ids);
    var chiusa = comb.every(function (x) { return x.stato === 'nascosto'; });
    var haKong = comb.some(function (x) { return x.tipo === 'kong'; });
    var ctx = contestoVincita(reg, rnd, chiusa, haKong);
    // gli indicatori del dora non possono far salire una tessera oltre le 4 copie
    var tot = new Int8Array(nasc); comb.forEach(function (x) { M.tessereDi(x).forEach(function (t) { tot[t]++; }); });
    var dora = H.ids(ctx[4]); dora.forEach(function (d) { tot[d]++; });
    for (var i = 0; i < 34; i++) if (tot[i] > 4) return null;
    return { mano: stringaMano(nasc, comb), vincente: cod(vinc), ctx: ctx, speciale: speciale, k: k, comb: comb, nasc: nasc };
  }
  function valutaRec(reg, rec) { return C.h.calcolaPunti(reg, rec); }

  function livelloPunti(reg, calc, chiede, b) {
    var nv = calc.voci.length, big = false, cx;
    var raw = calc.raw || {};
    if (reg === 'riichi') {
      var yak = raw.yakuman > 0;
      cx = nv + (b.k > 0 ? 1 : 0) + (yak ? 3 : 0) + (raw.dora && (raw.dora.dora || raw.dora.ura) ? 0.5 : 0);
      if (chiede === 'incasso') cx += 2; else if (chiede === 'punti') cx += 1.5; else if (chiede === 'fu') cx += 1.5 + ((raw.fuVoci || []).length >= 4 ? 1 : 0);
      if (raw.han >= 5 && !yak) cx += 1;
      return clamp(Math.round(1 + cx), 2, 10);
    }
    if (reg === 'hk') {
      cx = nv * 0.9 + (b.ctx[5] ? 0.5 : 0) + (b.k > 0 ? 0.5 : 0) + (raw.limite ? 3 : 0);
      return clamp(Math.round(1 + cx), 2, 10);
    }
    cx = nv * 0.8 + (b.ctx[5] ? 0.5 : 0) + (b.k > 0 ? 0.5 : 0) + (calc.valore >= 24 ? 1.5 : 0) + (calc.valore >= 64 ? 1.5 : 0) + (raw.fan && raw.fan.some(function (f) { return f.valore >= 32; }) ? 1 : 0);
    return clamp(Math.round(1 + cx), 2, 10);
  }

  // errori tipici: la stessa mano con una condizione cambiata
  function alternative(reg, rec, chiede, rnd) {
    var out = [], ctx = rec[5];
    function prova(nuovo) {
      try {
        var r2 = ['p', 1, 'pun', rec[3], rec[4], nuovo, chiede, 0, []];
        var calc = valutaRec(reg, r2);
        if (!calc.ok) return;
        var v = MJ.calcolo.rispostaPasso(C.reg3(reg), Object.assign({}, C.h.specPunti(r2), { chiede: chiede })).valore;
        if (typeof v === 'number') out.push(v);
      } catch (e) { }
    }
    prova([1 - ctx[0], ctx[1], ctx[2], ctx[3], ctx[4], ctx[5]]);
    prova([ctx[0], ctx[1], ctx[2], ctx[3].replace(/[ri]/g, ''), ctx[4], ctx[5]]);
    prova([ctx[0], ctx[1], ctx[2], ctx[3], '', ctx[5]]);
    prova([ctx[0], ctx[1] === 0 ? 1 : 0, ctx[2], ctx[3], ctx[4], ctx[5]]);
    prova([ctx[0], ctx[1], ctx[2], ctx[3], ctx[4], '']);
    return senzaDoppi(out);
  }

  function genPunti(reg, rnd, quale, secchioQuote, opz) {
    var sec = new Secchio(opz && opz.q || secchioQuote);
    function gen() {
      var b = baseVincita(reg, rnd);
      if (!b) return null;
      var rec0 = ['p', 1, 'pun', b.mano, b.vincente, b.ctx, 'x', 0, []];
      var calc = valutaRec(reg, rec0);
      if (!calc.ok || !calc.completa) return null;
      var raw = calc.raw || {}, chiede;
      if (reg === 'riichi') {
        if (quale === 'fu') {
          if (raw.yakuman > 0 || !raw.fuVoci || !raw.fuVoci.length || raw.fuVoci.some(function (f) { return /Sette coppie/.test(f.voce); })) return null;
          chiede = 'fu';
        } else {
          var r = rnd(); chiede = raw.yakuman > 0 ? 'punti' : (r < 0.4 ? 'han' : r < 0.75 ? 'punti' : 'incasso');
          if (raw.yakuman > 0 && rnd() < 0.5) chiede = 'incasso';
        }
      } else if (reg === 'hk') chiede = 'faan';
      else chiede = 'punti';
      var rp = MJ.calcolo.rispostaPasso(C.reg3(reg), Object.assign({}, C.h.specPunti(rec0), { chiede: chiede }));
      var v = rp.valore;
      if (typeof v !== 'number' || !(v >= 0)) return null;
      if (reg === 'riichi' && chiede === 'han' && raw.yakuman > 0) return null;
      if (reg === 'hk' && calc.raw && calc.raw.limite && rnd() < 0.5) { /* si tengono, ma meno */ }
      var alt = alternative(reg, rec0, chiede, rnd);
      var opz = opzioniNumeri(reg, chiede, v, alt, rnd);
      var lv = livelloPunti(reg, calc, chiede, b);
      if (quale === 'fu') lv = clamp(lv, 4, 9);
      return ['p', lv, quale === 'fu' ? 'fu' : (b.k > 0 && false ? 'ape' : 'pun'), b.mano, b.vincente, b.ctx, chiede, v, opz];
    }
    riempi(sec, rnd, gen, opz && opz.tent || 40000);
    return sec.out;
  }

  // ------------------------------------------------------------------ puo' vincere? (v)
  function genVincere(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([0, 0, 50, 50, 50, 40, 30, 20, 0, 0])), si = 0, no = 0;
    function gen() {
      var b = baseVincita(reg, rnd, rnd() < 0.5 ? undefined : pick(rnd, ['libera', 'seme', 'semplici', 'seq', 'tris', 'term', 'onori']));
      if (!b) return null;
      var rec0 = ['v', 1, 'val', b.mano, b.vincente, b.ctx, 0];
      var calc = valutaRec(reg, rec0);
      if (!calc.completa) return null;
      var ok = calc.ok ? 1 : 0;
      // equilibrio tra si' e no
      if (ok && si > no + 3) return null;
      if (!ok && no > si + 3) return null;
      var lv = 3;
      if (reg === 'riichi') lv = ok ? 3 + (calc.voci.length === 1 ? 1 : 0) + (b.k > 0 ? 1 : 0) : 3 + (b.k > 0 ? 1 : 0) + (calc.motivo && /yaku/.test(calc.motivo) ? 0 : 1);
      else if (reg === 'hk') lv = 3 + (calc.raw && calc.raw.faanTot === 2 ? 2 : (calc.raw && calc.raw.faanTot === 3 ? 2 : 0)) + (b.k > 0 ? 1 : 0) + (b.ctx[5] ? 1 : 0);
      else lv = 3 + (calc.raw && calc.raw.puntiBase >= 6 && calc.raw.puntiBase <= 9 ? 2 : 0) + (b.k > 0 ? 1 : 0) + (b.ctx[5] ? 1 : 0);
      lv = clamp(lv, 3, 8);
      var rec = ['v', lv, 'val', b.mano, b.vincente, b.ctx, ok];
      if (!sec.libero(lv)) return null;
      if (sec.aggiungi(rec)) { if (ok) si++; else no++; }
      return null;
    }
    riempi(sec, rnd, gen, opz && opz.tent || 60000);
    return sec.out;
  }

  // ------------------------------------------------------------------ furiten (u), difesa (d): solo riichi
  function genFuriten(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([0, 0, 0, 55, 55, 55, 55, 0, 0, 0]));
    function gen() {
      var m = manoPronta(reg, rnd, 0);
      if (!m || m.special === 'orfani' || m.special === 'porte') return null;
      var o = H.opt(reg, 0), c = m.nasc;
      if (M.shanten(c, o) !== 0) return null;
      var w = M.attese(c, o);
      if (!w.length || w.length > 4) return null;
      var fur = rnd() < 0.5, n = 5 + ri(rnd, 8), sc = [], tent = 0;
      var tutte = []; for (var t = 0; t < 34; t++) tutte.push(t);
      var altre = mescola(tutte.filter(function (x) { return w.indexOf(x) < 0; }), rnd);
      for (var i = 0; i < n; i++) sc.push(altre[i]);
      if (fur) sc[ri(rnd, sc.length)] = pick(rnd, w);
      // qualche scarto adiacente alle attese rende la domanda meno scontata
      if (!fur && rnd() < 0.5) { var vic = w.map(function (x) { return x < 27 ? [x - 1, x + 1].filter(function (y) { return y >= 0 && y < 27 && ((y / 9) | 0) === ((x / 9) | 0); }) : []; }).reduce(function (a, b) { return a.concat(b); }, []).filter(function (y) { return w.indexOf(y) < 0; }); if (vic.length) sc[0] = pick(rnd, vic); }
      sc = mescola(sc, rnd);
      var lv = 4 + (w.length >= 2 ? 1 : 0) + (m.special ? 1 : 0) + (fur && sc.length > 9 ? 1 : 0);
      lv = clamp(lv, 4, 7);
      return ['u', lv, 'fur', stringaMano(c, []), T.formatta(sc)];
    }
    riempi(sec, rnd, gen, opz && opz.tent || 40000);
    return sec.out;
  }
  function generaScarti(rnd, n) {
    var tutte = []; for (var t = 0; t < 34; t++) tutte.push(t, t);
    return mescola(tutte, rnd).slice(0, n);
  }
  function genDifesa(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([0, 0, 0, 60, 60, 50, 50, 60, 40, 0]));
    function gen() {
      var sub = pick(rnd, ['g', 'g', 'm', 'o', 's', 's']), n = 5 + ri(rnd, 8), a, b = [], vis = [];
      // mano da 14: parte da una mano qualsiasi (mescolata), niente di speciale
      var pool = mescola((function () { var p = []; for (var t = 0; t < 34; t++) p.push(t, t, t, t); return p; })(), rnd);
      var man = pool.slice(0, 14).sort(function (x, y) { return x - y; });
      var cm = new Int8Array(34); man.forEach(function (t) { cm[t]++; });
      var resto = mescola(pool.slice(14), rnd);
      a = []; var usate = new Int8Array(34);
      function prendi(lista, k, filtro) {
        var q = 0;
        for (var i = 0; i < resto.length && q < k; i++) {
          var t = resto[i];
          if (filtro && !filtro(t)) continue;
          if (cm[t] + usate[t] >= 4) continue;
          lista.push(t); usate[t]++; q++; resto.splice(i, 1); i--;
        }
        return q;
      }
      var lv;
      if (sub === 'g') {
        // alcune tessere della mano compaiono negli scarti del riichi: quelle sono sicure
        var inHand = senzaDoppi(man), nSafe = 1 + ri(rnd, 3), safe = mescola(inHand, rnd).slice(0, nSafe);
        safe.forEach(function (t) { a.push(t); usate[t]++; });
        // il resto degli scarti non contiene tessere della mano
        prendi(a, n - a.length, function (t) { return cm[t] === 0; });
        a = mescola(a, rnd);
        lv = nSafe === 1 ? 4 : 5;
        if (a.length < 5) return null;
      } else if (sub === 'm') {
        var hand = senzaDoppi(man), both = mescola(hand, rnd).slice(0, 1 + ri(rnd, 2));
        var onlyA = mescola(hand.filter(function (t) { return both.indexOf(t) < 0; }), rnd).slice(0, 1 + ri(rnd, 2));
        var onlyB = mescola(hand.filter(function (t) { return both.indexOf(t) < 0 && onlyA.indexOf(t) < 0; }), rnd).slice(0, 1 + ri(rnd, 2));
        both.forEach(function (t) { a.push(t); b.push(t); }); onlyA.forEach(function (t) { a.push(t); }); onlyB.forEach(function (t) { b.push(t); });
        prendi(a, n - a.length, function (t) { return cm[t] === 0 && b.indexOf(t) < 0; });
        prendi(b, n - b.length, function (t) { return cm[t] === 0 && a.indexOf(t) < 0; });
        if (a.length < 5 || b.length < 5) return null;
        a = mescola(a, rnd); b = mescola(b, rnd);
        lv = both.length === 1 ? 6 : 7;
      } else if (sub === 'o') {
        var onor = senzaDoppi(man.filter(function (t) { return t >= 27; }));
        if (!onor.length) return null;
        var dead = pick(rnd, onor);
        // altre tre copie in giro: negli scarti dell'altro riichi non si mettono; si mostrano come "altre tessere uscite"
        if (cm[dead] !== 1) return null;
        vis = [dead, dead, dead]; usate[dead] += 3;
        var hand2 = senzaDoppi(man).filter(function (t) { return t !== dead; }), nSafe2 = rnd() < 0.5 ? 0 : 1;
        mescola(hand2, rnd).slice(0, nSafe2).forEach(function (t) { a.push(t); usate[t]++; });
        prendi(a, n - a.length, function (t) { return cm[t] === 0 && t !== dead; });
        // qualche altra tessera uscita
        prendi(vis, 3 + ri(rnd, 4), function (t) { return cm[t] === 0 && a.indexOf(t) < 0; });
        a = mescola(a, rnd); vis = mescola(vis, rnd);
        lv = nSafe2 ? 7 : 6;
        if (a.length < 5) return null;
      } else {
        // suji: nessuna tessera in mano e' stata scartata; una o due sono suji
        var nums = senzaDoppi(man.filter(function (t) { return t < 27; }));
        var cand = nums.filter(function (t) { var n0 = t % 9; return (n0 >= 3 && true) || (n0 <= 5 && true); });
        if (!cand.length) return null;
        var goal = mescola(cand, rnd)[0], n0 = goal % 9, need = [];
        if (n0 >= 3) need.push(goal - 3);
        if (n0 <= 5) need.push(goal + 3);
        // le tessere necessarie non devono essere in mano (altrimenti sarebbero sicure anche loro)
        if (need.some(function (t) { return cm[t] > 0; })) return null;
        need.forEach(function (t) { a.push(t); usate[t]++; });
        prendi(a, n - a.length, function (t) { return cm[t] === 0; });
        a = mescola(a, rnd);
        lv = 8;
        if (a.length < 5) return null;
      }
      var rec = ['d', lv, 'dif', sub, T.formatta(man), T.formatta(a), T.formatta(b), T.formatta(vis)];
      if (sub !== 'o') { for (var hh = 27; hh < 34; hh++) if (cm[hh] >= 4) return null; }
      if (sub === 's' && C.h.sicureAssolute(rec).length) return null;
      // l'esercizio vale solo se ha almeno una risposta giusta e almeno una sbagliata
      var sic = C.h.sicureDifesa(rec);
      if (!sic.length || sic.length === 14) return null;
      // gli scarti non possono avere piu' di 4 copie in totale con la mano
      var tot = new Int8Array(34); man.forEach(function (t) { tot[t]++; });
      var ok = true;
      [a, vis].forEach(function (l) { l.forEach(function (t) { tot[t]++; }); });
      for (var q = 0; q < 34; q++) if (tot[q] > 4) ok = false;
      // un solo avversario non puo' aver scartato piu' di 4 copie della stessa tessera
      if (!ok) return null;
      // sub 's': nessuna tessera sicura al 100% in mano (le suji non lo sono)
      return rec;
    }
    riempi(sec, rnd, gen, opz && opz.tent || 60000);
    return sec.out;
  }

  // ------------------------------------------------------------------ combinazioni (k)
  // Una combinazione si dice "assente" solo se lo si dimostra con le tessere: per ogni combinazione piu' comune c'e' una
  // condizione necessaria (es. "tutte semplici" richiede solo numeri da 2 a 8). Se la condizione manca, l'opzione e' sbagliata
  // con certezza e la spiegazione dice perche'. Le chiavi sono i nomi italiani (riichi: il nome giapponese) senza note tra parentesi.
  function stripNota(n) { var i = String(n).indexOf(' ('); return i > 0 ? String(n).slice(0, i) : String(n); }
  function ctxRef(reg, rec) {
    var pm = C.h.conta(rec[3]), k = pm.combinazioni.length, c = new Int8Array(pm.nascoste);
    pm.combinazioni.forEach(function (m) { M.tessereDi(m).forEach(function (t) { c[t]++; }); });
    var X = { c: c, k: k, tsumo: !!rec[5][0], posto: rec[5][1], giro: rec[5][2], cond: rec[5][3], fiori: H.ids(rec[5][5]), dora: H.ids(rec[5][4]), comb: pm.combinazioni };
    X.aperta = pm.combinazioni.some(function (m) { return m.stato !== 'nascosto'; });
    var sc = M.scomponi(pm.nascoste, C.h.opt(reg, k));
    X.letture = sc.filter(function (f) { return f.forma === 'base'; }).map(function (f) {
      return { ms: pm.combinazioni.map(function (m) { return { tipo: m.tipo === 'chow' ? 'chow' : 'pung', t: m.t }; }).concat(f.combinazioni), pair: f.coppia };
    });
    var semi = 0, onori = false, i;
    for (var s2 = 0; s2 < 3; s2++) { var n = 0; for (i = 0; i < 9; i++) n += c[s2 * 9 + i]; if (n) semi++; }
    for (i = 27; i < 34; i++) if (c[i]) onori = true;
    X.semi = semi; X.onori = onori;
    return X;
  }
  function tutteLe(X, f) { for (var i = 0; i < 34; i++) if (X.c[i] && !f(i)) return false; return true; }
  function nTris(X, f) { var n = 0; for (var i = 0; i < 34; i++) if (X.c[i] >= 3 && (!f || f(i))) n++; return n; }
  function nCoppie(X, a, b) { var n = 0; for (var i = a; i <= b; i++) if (X.c[i] >= 2) n++; return n; }
  function tuttiPung(l) { return l.ms.every(function (m) { return m.tipo === 'pung'; }); }
  function tuttiChow(l) { return l.ms.every(function (m) { return m.tipo === 'chow'; }); }
  function doppioChow(l) { var v = {}; return l.ms.some(function (m) { if (m.tipo !== 'chow') return false; if (v[m.t]) return true; v[m.t] = 1; return false; }); }
  function stessoChow3(X) { for (var n = 0; n < 7; n++) { if ([0, 9, 18].every(function (b) { return X.c[b + n] && X.c[b + n + 1] && X.c[b + n + 2]; })) return true; } return false; }
  function scalaPura(X) { for (var s = 0; s < 3; s++) { var ok = true; for (var i = 0; i < 9; i++) if (!X.c[s * 9 + i]) ok = false; if (ok) return true; } return false; }
  function sette(X) { if (X.k) return false; for (var i = 0; i < 34; i++) if (X.c[i] % 2) return false; return true; }
  var DR = [31, 32, 33];
  var REF = {
    riichi: {
      'Riichi': [function (X) { return X.cond.indexOf('r') < 0; }, 'non hai dichiarato riichi'],
      'Ippatsu': [function (X) { return X.cond.indexOf('i') < 0; }, 'non hai vinto entro il primo giro dopo il riichi'],
      'Menzen tsumo': [function (X) { return !X.tsumo || X.aperta; }, 'serve una mano chiusa vinta pescando'],
      'Tanyao': [function (X) { return !tutteLe(X, T.isSemplice); }, 'ci sono terminali (1 o 9) o onori'],
      'Pinfu': [function (X) { return X.aperta || !X.letture.some(tuttiChow); }, 'serve una mano chiusa di sole sequenze, e qui non lo è'],
      'Iipeikou': [function (X) { return X.aperta || !X.letture.some(doppioChow); }, 'servono una mano chiusa e due sequenze identiche'],
      'Chiitoitsu': [function (X) { return !sette(X); }, 'non sono sette coppie diverse'],
      'Toitoi': [function (X) { return !X.letture.some(tuttiPung); }, 'ci sono sequenze: servono solo tris'],
      'Honitsu': [function (X) { return X.semi > 1; }, 'ci sono più semi'],
      'Chinitsu': [function (X) { return X.semi > 1 || X.onori; }, 'ci sono più semi oppure onori'],
      'Sanankou': [function (X) { return nTris(X) < 3; }, 'non ci sono tre tris'],
      'Suuankou': [function (X) { return nTris(X) < 4 || X.aperta; }, 'servono quattro tris chiusi'],
      'Shousangen': [function (X) { return nCoppie(X, 31, 33) < 3; }, 'non hai due tris di drago e la coppia del terzo'],
      'Daisangen': [function (X) { return nTris(X, function (i) { return i >= 31; }) < 3; }, 'non hai i tris di tutti e tre i draghi'],
      'Ryuuiisou': [function (X) { return !tutteLe(X, T.isVerde); }, 'ci sono tessere non verdi'],
      'Tsuuiisou': [function (X) { return !tutteLe(X, T.isOnore); }, 'ci sono tessere che non sono onori'],
      'Chinroutou': [function (X) { return !tutteLe(X, T.isTerminale); }, 'ci sono tessere che non sono terminali'],
      'Honroutou': [function (X) { return !tutteLe(X, T.isOrfano); }, 'ci sono tessere che non sono terminali né onori'],
      'Kokushi musou': [function (X) { return !tutteLe(X, T.isOrfano); }, 'ci sono tessere semplici'],
      'Sanshoku doujun': [function (X) { return !stessoChow3(X); }, 'non c\'è la stessa sequenza nei tre semi'],
      'Ittsuu': [function (X) { return !scalaPura(X); }, 'non c\'è il 123 456 789 nello stesso seme'],
      'Haitei raoyue': [function (X) { return !(X.tsumo && X.cond.indexOf('h') >= 0); }, 'non hai pescato l\'ultima tessera del muro'],
      'Houtei raoyui': [function (X) { return X.tsumo || X.cond.indexOf('h') < 0; }, 'non hai vinto sull\'ultimo scarto'],
      'Dora': [function (X) { return X.dora.every(function (d) { return !X.c[T.successiva(d)]; }); }, 'nella mano non ci sono dora']
    },
    hk: {
      'Vittoria con pesca': [function (X) { return !X.tsumo; }, 'hai vinto sullo scarto'],
      'Nessun fiore': [function (X) { return X.fiori.length > 0; }, 'hai dei fiori'],
      'Mano chiusa': [function (X) { return X.aperta; }, 'hai combinazioni scoperte'],
      'Tutti tris': [function (X) { return !X.letture.some(tuttiPung); }, 'ci sono sequenze'],
      'Mano liscia': [function (X) { return !X.letture.some(tuttiChow); }, 'ci sono tris'],
      'Un seme più onori': [function (X) { return X.semi > 1; }, 'ci sono più semi'],
      'Un solo seme': [function (X) { return X.semi > 1 || X.onori; }, 'ci sono più semi oppure onori'],
      'Tris di drago': [function (X) { return nTris(X, function (i) { return i >= 31; }) < 1; }, 'non hai tris di drago'],
      'Quattro tris nascosti': [function (X) { return !X.letture.some(tuttiPung) || X.aperta; }, 'non sono quattro tris chiusi'],
      'Tredici orfani': [function (X) { return !tutteLe(X, T.isOrfano); }, 'ci sono tessere semplici'],
      'Piccoli tre draghi': [function (X) { return nCoppie(X, 31, 33) < 3; }, 'non hai due tris di drago e la coppia del terzo'],
      'Grandi tre draghi': [function (X) { return nTris(X, function (i) { return i >= 31; }) < 3; }, 'non hai i tris di tutti e tre i draghi'],
      'Tutti terminali': [function (X) { return !tutteLe(X, T.isTerminale); }, 'ci sono tessere che non sono terminali'],
      'Fiore del proprio posto': [function (X) { return !X.fiori.some(function (f) { return T.postoFiore(f) === X.posto; }); }, 'nessun fiore è del tuo posto'],
      'Piccoli quattro venti': [function (X) { return nCoppie(X, 27, 30) < 4; }, 'non hai tris di tre venti e la coppia del quarto'],
      'Grandi quattro venti': [function (X) { return nTris(X, function (i) { return i >= 27 && i <= 30; }) < 4; }, 'non hai i tris di tutti e quattro i venti'],
      'Pesca dell\'ultima tessera del muro': [function (X) { return !(X.tsumo && X.cond.indexOf('h') >= 0); }, 'non hai pescato l\'ultima tessera del muro'],
      'Tris del vento prevalente': [function (X) { return X.c[27 + X.giro] < 3; }, 'non hai il tris del vento del giro'],
      'Tris del vento di posto': [function (X) { return X.c[27 + X.posto] < 3; }, 'non hai il tris del tuo vento'],
      'Vittoria sul rimpiazzo di un kong': [function (X) { return X.cond.indexOf('x') < 0; }, 'non hai vinto sul rimpiazzo di un kong'],
      'Solo terminali e onori': [function (X) { return !tutteLe(X, T.isOrfano); }, 'ci sono tessere semplici'],
      'Tutti onori': [function (X) { return !tutteLe(X, T.isOnore); }, 'ci sono tessere che non sono onori'],
      'Serie completa di fiori o di stagioni': [function (X) { return X.fiori.length < 4; }, 'non hai quattro fiori o quattro stagioni']
    },
    mcr: {
      'Autopescata': [function (X) { return !X.tsumo; }, 'hai vinto sullo scarto'],
      'Tutto nascosto': [function (X) { return !X.tsumo || X.aperta; }, 'serve una mano tutta chiusa vinta pescando'],
      'Mano nascosta': [function (X) { return X.aperta; }, 'hai combinazioni scoperte'],
      'Tutti pung': [function (X) { return !X.letture.some(tuttiPung); }, 'ci sono sequenze'],
      'Tutti chow': [function (X) { return !X.letture.some(tuttiChow); }, 'ci sono tris'],
      'Tutte semplici': [function (X) { return !tutteLe(X, T.isSemplice); }, 'ci sono terminali o onori'],
      'Niente onori': [function (X) { return X.onori; }, 'ci sono onori'],
      'Tutto un seme': [function (X) { return X.semi > 1 || X.onori; }, 'ci sono più semi oppure onori'],
      'Un seme più onori': [function (X) { return X.semi > 1 || !X.onori; }, 'ci sono più semi oppure mancano gli onori'],
      'Un seme mancante': [function (X) { return X.semi === 3; }, 'ci sono tutti e tre i semi'],
      'Pung di drago': [function (X) { return nTris(X, function (i) { return i >= 31; }) < 1; }, 'non hai tris di drago'],
      'Pung del vento di posto': [function (X) { return X.c[27 + X.posto] < 3; }, 'non hai il tris del tuo vento'],
      'Pung del vento prevalente': [function (X) { return X.c[27 + X.giro] < 3; }, 'non hai il tris del vento del giro'],
      'Pung di terminali/venti': [function (X) { return nTris(X, function (i) { return T.isTerminale(i) || (i >= 27 && i <= 30); }) < 1; }, 'non hai tris di terminali o di venti'],
      'Tutto verde': [function (X) { return !tutteLe(X, T.isVerde); }, 'ci sono tessere non verdi'],
      'Tutti terminali': [function (X) { return !tutteLe(X, T.isTerminale); }, 'ci sono tessere che non sono terminali'],
      'Tutti terminali e onori': [function (X) { return !tutteLe(X, T.isOrfano); }, 'ci sono tessere semplici'],
      'Tutti onori': [function (X) { return !tutteLe(X, T.isOnore); }, 'ci sono tessere che non sono onori'],
      'Tredici orfani': [function (X) { return !tutteLe(X, T.isOrfano); }, 'ci sono tessere semplici'],
      'Sette coppie': [function (X) { return !sette(X); }, 'non sono sette coppie'],
      'Scala pura': [function (X) { return !scalaPura(X); }, 'non c\'è il 123 456 789 nello stesso seme'],
      'Triplo chow misto': [function (X) { return !stessoChow3(X); }, 'non c\'è la stessa sequenza nei tre semi'],
      'Quattro pung nascosti': [function (X) { return nTris(X) < 4 || X.aperta; }, 'non hai quattro tris chiusi'],
      'Tre pung nascosti': [function (X) { return nTris(X) < 3; }, 'non hai tre tris'],
      'Due pung nascosti': [function (X) { return nTris(X) < 2; }, 'non hai due tris'],
      'Kong nascosto': [function (X) { return !X.comb.some(function (m) { return m.tipo === 'kong' && m.stato === 'nascosto'; }); }, 'non hai kong nascosti'],
      'Kong scoperto': [function (X) { return !X.comb.some(function (m) { return m.tipo === 'kong' && m.stato !== 'nascosto'; }); }, 'non hai kong scoperti'],
      'Piccolo tre draghi': [function (X) { return nCoppie(X, 31, 33) < 3; }, 'non hai due tris di drago e la coppia del terzo'],
      'Grande tre draghi': [function (X) { return nTris(X, function (i) { return i >= 31; }) < 3; }, 'non hai i tris di tutti e tre i draghi'],
      'Piccolo quattro venti': [function (X) { return nCoppie(X, 27, 30) < 4; }, 'non hai tre tris di vento e la coppia del quarto'],
      'Grande quattro venti': [function (X) { return nTris(X, function (i) { return i >= 27 && i <= 30; }) < 4; }, 'non hai i tris di tutti e quattro i venti'],
      'Ultima tessera pescata': [function (X) { return !(X.tsumo && X.cond.indexOf('h') >= 0); }, 'non hai pescato l\'ultima tessera del muro'],
      'Ultimo scarto': [function (X) { return X.tsumo || X.cond.indexOf('h') < 0; }, 'non hai vinto sull\'ultimo scarto'],
      'Vincita sul rimpiazzo': [function (X) { return X.cond.indexOf('x') < 0; }, 'non hai vinto sul rimpiazzo di un kong'],
      'Quattro in uno': [function (X) { return X.c.every(function (n) { return n < 4; }); }, 'non hai quattro tessere uguali'],
      'Chow uguale puro': [function (X) { return !X.letture.some(doppioChow); }, 'non hai due sequenze identiche'],
      'Triplo chow puro': [function (X) { return !X.letture.some(function (l) { var v = {}; l.ms.forEach(function (m) { if (m.tipo === 'chow') v[m.t] = (v[m.t] || 0) + 1; }); return Object.keys(v).some(function (k) { return v[k] >= 3; }); }); }, 'non hai tre sequenze identiche']
    }
  };
  // elenco dei nomi esatti con cui i moduli chiamano ogni combinazione (per costruire le opzioni)
  function nomiModulo(reg) {
    var out = [];
    if (reg === 'riichi') { var Y = MJ.punti.riichi.YAKU; Object.keys(Y).forEach(function (k) { out.push({ chiave: Y[k][0], nome: Y[k][0] + ' · ' + Y[k][1] }); }); }
    else if (reg === 'hk') { var N = MJ.punti.hongkong.NOMI; Object.keys(N).forEach(function (k) { out.push({ chiave: stripNota(N[k][2]), nome: N[k][0] + ' · ' + N[k][2] }); }); }
    else { var F = MJ.punti.mcr.FAN; F.forEach(function (f) { if (f) out.push({ chiave: f.it, nome: f.it + ' · ' + f.pinyin }); }); }
    return out;
  }
  // true se l'opzione (nome completo come esce nelle voci) e' dimostrabilmente assente: ritorna il motivo
  C.refuta = function (reg, nome, rec) {
    var tab = REF[reg] || {}, chiave = nome.split(' · ')[0];
    if (reg === 'hk') chiave = stripNota(nome.split(' · ')[1] || '');
    chiave = stripNota(chiave);
    var e = tab[chiave];
    if (!e) return '';
    return e[0](ctxRef(reg, rec)) ? e[1] : '';
  };
  C.stripNota = stripNota;

  var ESCLUSE_K = { 'Dora': 1, 'Dora da kong': 1, 'Ura-dora': 1, 'Nessun fiore': 1, 'Fiori e stagioni': 1, 'Fiori': 1, 'Mano senza fan': 1, 'Fiore del proprio posto': 0 };
  function genCombinazioni(reg, rnd, opz) {
    var sec = new Secchio(opz && opz.q || quote([0, 0, 0, 55, 55, 55, 50, 40, 25, 15])), pieno = nomiModulo(reg), tab = REF[reg] || {};
    function chiaveDi(nome) { var ch = nome.split(' · ')[0]; if (reg === 'hk') ch = nome.split(' · ')[1] || ''; return stripNota(ch); }
    function gen() {
      var b = baseVincita(reg, rnd);
      if (!b) return null;
      var rec0 = ['k', 1, 'val', b.mano, b.vincente, b.ctx, [], 0];
      var calc = valutaRec(reg, rec0);
      if (!calc.ok) return null;
      var presenti = {}, voci = [];
      calc.voci.forEach(function (v) { var k = stripNota(chiaveDi(v.nome)); presenti[k] = 1; });
      // risposta giusta: una combinazione vera della mano (non i fiori o il dora)
      var cand = calc.voci.filter(function (v) { return !ESCLUSE_K[stripNota(chiaveDi(v.nome))] && !/^Fiori/.test(v.nome); });
      if (!cand.length) return null;
      var giusta = pick(rnd, cand);
      // le sbagliate: dimostrabilmente assenti
      var X = ctxRef(reg, rec0), ok = [];
      pieno.forEach(function (p) {
        var ch = stripNota(p.chiave);
        if (presenti[ch] || ESCLUSE_K[ch] || !tab[ch]) return;
        if (tab[ch][0](X)) ok.push(p.nome);
      });
      if (ok.length < 3) return null;
      var dist = mescola(ok, rnd).slice(0, 3);
      var opz = mescola([giusta.nome].concat(dist), rnd);
      var lv = 3 + clamp(Math.round(calc.voci.length / 2), 0, 3) + (b.k > 0 ? 1 : 0) + ((calc.raw && calc.raw.yakuman > 0) ? 1 : 0) + (ok.length < 6 ? 1 : 0);
      lv = clamp(lv, 3, 9);
      return ['k', lv, 'val', b.mano, b.vincente, b.ctx, opz, opz.indexOf(giusta.nome)];
    }
    riempi(sec, rnd, gen, opz && opz.tent || 40000);
    return sec.out;
  }

  // ------------------------------------------------------------------ orchestrazione
  var TIPI_TUTTI = ['r', 't', 'm', 'c', 'a', 's', 'p', 'v', 'k', 'u', 'd', 'f'];
  function generaTipo(reg, seme, tipo) {
    var rnd = MJ.tavolo.rng('cat-' + seme + '-' + reg + '-' + tipo);
    if (tipo === 'r') return genRiconosci(reg, rnd);
    if (tipo === 't') return genTocca(reg, rnd);
    if (tipo === 'm') return genForma(reg, rnd);
    if (tipo === 'c') return genCompleta(reg, rnd);
    if (tipo === 'a') return genAttese(reg, rnd);
    if (tipo === 's') return genScarta(reg, rnd);
    if (tipo === 'p') return genPunti(reg, rnd, null, quote(reg === 'riichi' ? [0, 60, 70, 70, 70, 60, 50, 40, 30, 20] : [0, 60, 70, 70, 70, 60, 50, 40, 30, 20]));
    if (tipo === 'f') return reg === 'riichi' ? genPunti(reg, rnd, 'fu', quote([0, 0, 0, 30, 40, 40, 40, 30, 20])) : [];
    if (tipo === 'v') return genVincere(reg, rnd);
    if (tipo === 'k') return genCombinazioni(reg, rnd);
    if (tipo === 'u') return reg === 'riichi' ? genFuriten(reg, rnd) : [];
    if (tipo === 'd') return reg === 'riichi' ? genDifesa(reg, rnd) : [];
    return [];
  }
  function genera(reg, seme, tipi) {
    var out = [];
    (tipi || TIPI_TUTTI).forEach(function (t) { generaTipo(reg, seme, t).forEach(function (r) { out.push(r); }); });
    return out;
  }

  // Allenamento infinito: UN esercizio nuovo, di un livello tra lvMin e lvMax (e, se si vuole, di un tipo)
  var INFO_TIPI = { r: [1, 4, 1], t: [1, 5, 2], m: [1, 3, 1], c: [1, 9, 3], a: [1, 10, 3], s: [1, 10, 4], p: [2, 10, 3], v: [3, 8, 1], k: [4, 9, 1], f: [4, 9, 1, 'riichi'], u: [4, 7, 1, 'riichi'], d: [4, 8, 1, 'riichi'] };
  function uno(reg, rnd, o) {
    o = o || {};
    var lo = o.lvMin || 1, hi = o.lvMax || 10, tipi = [];
    Object.keys(INFO_TIPI).forEach(function (t) {
      var i = INFO_TIPI[t];
      if (i[3] && i[3] !== reg) return;
      if (o.tipo && o.tipo !== t) return;
      if (i[1] < lo || i[0] > hi) return;
      for (var k = 0; k < i[2]; k++) tipi.push(t);
    });
    if (!tipi.length) return null;
    MODO_UNO = true;
    try {
      for (var prova = 0; prova < 8; prova++) {
        var t = pick(rnd, tipi), i = INFO_TIPI[t], l0 = Math.max(lo, i[0]), l1 = Math.min(hi, i[1]), q = [0], lv, r = null;
        for (lv = 1; lv <= 10; lv++) q.push(lv >= l0 && lv <= l1 ? 1 : 0);
        var op = { q: q, tent: 1500, uno: true };
        if (t === 'r') r = genRiconosci(reg, rnd);
        else if (t === 't') r = genTocca(reg, rnd);
        else if (t === 'm') r = genForma(reg, rnd);
        else if (t === 'c') r = genCompleta(reg, rnd, op);
        else if (t === 'a') r = genAttese(reg, rnd, op);
        else if (t === 's') r = genScarta(reg, rnd, op);
        else if (t === 'p') r = genPunti(reg, rnd, null, q, op);
        else if (t === 'f') r = genPunti(reg, rnd, 'fu', q, op);
        else if (t === 'v') r = genVincere(reg, rnd, op);
        else if (t === 'k') r = genCombinazioni(reg, rnd, op);
        else if (t === 'u') r = genFuriten(reg, rnd, op);
        else if (t === 'd') r = genDifesa(reg, rnd, op);
        if (r && r.length) {
          var buoni = r.filter(function (x) { return x[1] >= l0 && x[1] <= l1; });
          if (buoni.length) return pick(rnd, buoni);
        }
      }
    } finally { MODO_UNO = false; }
    return null;
  }

  MJ.catGen = {
    uno: uno,
    genera: genera, generaTipo: generaTipo, TIPI_TUTTI: TIPI_TUTTI,
    // interni (per le prove)
    manoPronta: manoPronta, manoCompletaVaria: manoCompletaVaria, baseVincita: baseVincita, mutaMano: mutaMano
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
