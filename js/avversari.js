/* Majiang - avversari del computer.
 *
 * Una sola funzione per l'app:   MJ.avversari.decidi(t, g, livello[, opzioni]) -> azione valida per t.agisci(g, azione)
 *   t        il tavolo (MJ.tavolo.nuovo(...)); g il giocatore che deve agire (uno di t.inAttesa())
 *   livello  'facile' | 'medio' | 'forte'
 *   opzioni  facoltativo: {rnd: funzione che da' numeri tra 0 e 1}  (per partite ripetibili)
 * L'azione ritornata e' sempre una di t.azioni(g). Vale per tutti e tre i regolamenti (riichi, hongkong, mcr):
 * le differenze passano da t.regole (profilo e interruttori), nessun "if" sul nome dell'app.
 *
 * Idee (nessuna IA esterna, tutto euristico, vedi ricerca/riichi.md 8.2, hongkong.md 8.3, mcr.md 8.3):
 *  - FACILE: sceglie lo scarto per efficienza (meno shanten, piu' tessere utili) senza guardare le tessere gia' uscite,
 *    con qualche errore (circa 1 volta su 5 sceglie tra le prime tre); chiamate semplici (draghi e venti buoni,
 *    il resto a caso); non fa kong; il riichi lo dichiara una volta su due.
 *  - MEDIO: efficienza + tessere viste + valore: punta a una mano che superi la soglia del regolamento
 *    (1 yaku nel riichi, 3 faan a Hong Kong, 8 punti nel cinese), chiama solo se la mano resta valida e il
 *    shanten scende, riichi quando conviene, kong quando non peggiora la mano; evita genbutsu/suji di chi
 *    ha dichiarato il riichi.
 *  - FORTE: in piu' difesa vera: rischio per tessera (genbutsu, suji, kabe, onori visti, tessere uscite dopo il
 *    riichi), lettura dei gruppi scoperti (seme unico, tutti tris) a Hong Kong, MCR e anche nel riichi, scelta
 *    tra attaccare e difendere in base al shanten, al valore della mano e alla minaccia; riichi/dama ragionati.
 *  - Se il regolamento ha il gancio regole.puoVincere (moduli dei punteggi), le attese che non permetterebbero
 *    di vincere davvero (soglia non raggiunta) valgono molto meno: non si resta "pronti" su una mano morta.
 *
 * Script classico: definisce solo MJ.avversari. Richiede tessere.js, mano.js (e il tavolo di tavolo.js).
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  var T = MJ.tessere, M = MJ.mano;

  var LIVELLI = ['facile', 'medio', 'forte'];
  // Parametri di taratura (le prove li cambiano con ?par=nome:valore,...)
  var PAR = { tsu: 1, dueMax: 9, dueSim: 0.8, nodi: 14, nodiM: 9, limMs: 25, due: 2, tp: 0, lim: 1, valW: 0.05, valWF: 0.05, restr: 1, meldT: 1, pal: 1 };
  var rndDefault = Math.random;

  // ------------------------------------------------------------------ utilita'
  function copia(c) { return new Int8Array(c); }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }

  var OC = {};
  function opzioni(t, k) {
    var r = t.regole;
    var key = r.profilo + '|' + k + '|' + r.settecoppie + r.coppieIdentiche + r.orfani + r.annodate;
    return OC[key] || (OC[key] = M.opzioni({
      profilo: r.profilo, scoperte: k,
      settecoppie: r.settecoppie, coppieIdentiche: r.coppieIdentiche, orfani: r.orfani, annodate: r.annodate
    }));
  }

  // ------------------------------------------------------------------ memoria per tavolo (scarti in ordine)
  var STATI = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var STATO_UNICO = null;
  function nuovoStato() {
    var S = { n: 0, own: [], post: [], rec: [], rii: [false, false, false, false] };
    for (var j = 0; j < 4; j++) { S.own.push(new Int8Array(34)); S.post.push(new Int8Array(34)); S.rec.push(new Int8Array(34)); }
    return S;
  }
  // own[j][x]: j ha scartato x; post[j][x]: x e' uscita (da chiunque) dopo il riichi di j; rec[j][x]: uscita dopo l'ultimo scarto di j
  function stato(t) {
    var S = STATI ? STATI.get(t) : (STATO_UNICO && STATO_UNICO.t === t ? STATO_UNICO.S : null);
    if (!S) {
      S = nuovoStato();
      if (STATI) STATI.set(t, S); else STATO_UNICO = { t: t, S: S };
    }
    var log = t.log;
    for (; S.n < log.length; S.n++) {
      var e = log[S.n];
      if (e.e !== 'scarta') continue;
      var j = e.g, x = e.t, q;
      S.own[j][x] = 1;
      for (q = 0; q < 4; q++) {
        if (q === j) continue;
        S.rec[q][x] = 1;
        if (S.rii[q]) S.post[q][x] = 1;
      }
      for (q = 0; q < 34; q++) S.rec[j][q] = 0;
      if (e.riichi) S.rii[j] = true;
    }
    return S;
  }

  // ------------------------------------------------------------------ contesto di una decisione
  var SOGLIA = { riichi: 1, hongkong: 3, mcr: 8 };

  function costruisci(t, g, liv, rnd) {
    var p = t.g[g], r = t.regole, k = p.combinazioni.length;
    var X = {
      t: t, g: g, p: p, r: r, reg: r.profilo, liv: liv, rnd: rnd,
      c: p.mano, mel: p.combinazioni, k: k, o: opzioni(t, k),
      vis: liv === 0 ? null : t.visibili(g), S: stato(t),
      seat: t.ventoPosto(g), prev: t.ventoPrevalente | 0,
      soglia: SOGLIA[r.profilo] || 1, fur: r.furiten === 'riichi',
      completo: liv === 2, dora: [], opp: [], T: 0
    };
    if (!X.vis) X.vis = new Int8Array(34);
    if (r.dora) for (var i = 0; i < t.doraInd.length; i++) X.dora.push(T.successiva(t.doraInd[i]));
    return X;
  }

  function restano(X, x) { return 4 - X.vis[x] - X.c[x]; }

  // ------------------------------------------------------------------ minacce e rischio
  function dichiaratoRiichi(X, j) { return X.S.rii[j] || !!X.t.g[j].riichi; }

  function minaccia(X, j) {
    var pj = X.t.g[j];
    if (dichiaratoRiichi(X, j)) return 1;
    if (!X.completo) return 0;
    var mel = pj.combinazioni, nAp = 0, i;
    for (i = 0; i < mel.length; i++) if (mel[i].stato !== 'nascosto') nAp++;
    var n = pj.scarti.length;
    var tbl = X.reg === 'riichi' ? [0, 0.07, 0.3, 0.62] : [0, 0.05, 0.22, 0.52, 0.78];
    var b = PAR.meldT * tbl[Math.min(X.reg === 'riichi' ? nAp : mel.length, tbl.length - 1)];
    var m = b * Math.min(1, 0.35 + n / 10);
    // probabilita' che sia pronto, dal numero di scarti (senza riichi a Hong Kong e nel cinese chiunque puo' esserlo)
    var tp = PAR.tp * clamp((n - 4) / 14, 0, 0.65) * (1 + 0.5 * (X.reg === 'riichi' ? nAp : mel.length));
    if (X.reg === 'riichi' && nAp === 0) tp *= 0.3;
    m = Math.max(m, Math.min(0.85, tp));
    if (X.reg === 'riichi' && b > 0) {      // dora nei gruppi aperti: mano piu' cara, piu' minaccia
      var dr = 0;
      for (i = 0; i < mel.length; i++) {
        var ts = M.tessereDi(mel[i]);
        for (var q = 0; q < ts.length; q++) for (var d = 0; d < X.dora.length; d++) if (ts[q] === X.dora[d]) dr++;
      }
      m = Math.min(0.9, m + 0.08 * dr);
    }
    var ts2 = 0;
    for (i = n - 1; i >= 0 && ts2 < 5; i--) { if (pj.scarti[i].tsumogiri) ts2++; else break; }
    if (PAR.tsu && ts2 >= 3 && n >= 7) m = Math.max(m, 0.18 + 0.05 * (ts2 - 3));
    return Math.min(m, 0.9);
  }

  // Lettura dei gruppi scoperti: seme unico, tutti tris. Ritorna {suit, toitoi}.
  function lettura(X, j) {
    var mel = X.t.g[j].combinazioni, i, suit = -1, ok = true, pungs = 0, n = 0;
    for (i = 0; i < mel.length; i++) {
      if (mel[i].stato === 'nascosto') continue;
      n++;
      var m = mel[i];
      if (m.tipo !== 'chow') pungs++;
      if (m.t >= 27) continue;
      var s = (m.t / 9) | 0;
      if (suit < 0) suit = s; else if (suit !== s) ok = false;
    }
    var out = { suit: -1, toitoi: false };
    if (n >= 2 && ok && suit >= 0) out.suit = suit;
    else if (n === 1 && ok && suit >= 0 && X.t.g[j].scarti.length >= 6) {
      // un solo gruppo scoperto: se in 6 scarti non ha mai buttato quel seme, lo sta raccogliendo
      var sc = X.t.g[j].scarti, visto = false;
      for (i = 0; i < sc.length; i++) if (sc[i].t < 27 && ((sc[i].t / 9) | 0) === suit) visto = true;
      if (!visto) out.suit = suit;
    }
    if (n >= 2 && pungs === n) out.toitoi = true;
    return out;
  }

  function preparaMinacce(X) {
    X.opp = []; X.T = 0;
    for (var j = 0; j < 4; j++) {
      if (j === X.g) continue;
      var m = minaccia(X, j);
      if (m <= 0.02) continue;
      var o = { j: j, m: m, l: X.completo ? lettura(X, j) : null };
      X.opp.push(o);
      if (m > X.T) X.T = m;
    }
  }

  var BASE_NUM = [0.075, 0.10, 0.12, 0.14, 0.15, 0.14, 0.12, 0.10, 0.075];
  var FRAZ_ONORE = [0, 0.25, 0.55, 0.9, 1];

  function peso(X, y) { var r = 4 - X.vis[y] - X.c[y]; return r <= 0 ? 0 : (r >= 2 ? 1 : 0.5); }

  // Livello medio: solo genbutsu (tessere gia' uscite da chi ha dichiarato) e suji, senza kabe ne' conteggio delle copie viste.
  function pericoloMedio(X, j, x) {
    var S = X.S;
    if (S.post[j][x] || S.own[j][x]) return 0;
    if (x >= 27) return 0.07;
    var n = x % 9, f = 1;
    function gen(y) { return S.own[j][y] || S.post[j][y]; }
    if (n <= 2) { if (gen(x + 3)) f = 0.3; }
    else if (n >= 6) { if (gen(x - 3)) f = 0.3; }
    else { var a = gen(x - 3), b = gen(x + 3); f = (a && b) ? 0.3 : ((a || b) ? 0.75 : 1); }
    return f * BASE_NUM[n] * 0.9;
  }

  // Probabilita' grossolana che la tessera x faccia vincere j, se j e' pronto.
  function pericoloVs(X, j, x) {
    if (!X.completo) return pericoloMedio(X, j, x);
    var S = X.S;
    if (S.post[j][x]) return 0;
    var rest = 4 - X.vis[x] - X.c[x];
    if (rest <= 0) return 0;
    var f = 1;
    if (S.own[j][x]) {
      if (dichiaratoRiichi(X, j)) return 0;
      f *= X.fur ? 0.25 : 0.5;
    } else if (X.fur && S.rec[j][x]) f *= 0.35;
    if (x >= 27) return f * 0.08 * FRAZ_ONORE[Math.min(rest, 4)];
    var n = x % 9, low = 0, high = 0, nSides = 0, kan = 0;
    if (n >= 2) {
      nSides++;
      low = peso(X, x - 2) * peso(X, x - 1);
      if (n >= 3 && (S.own[j][x - 3] || S.post[j][x - 3])) low *= 0.15;
    }
    if (n <= 6) {
      nSides++;
      high = peso(X, x + 1) * peso(X, x + 2);
      if (n <= 5 && (S.own[j][x + 3] || S.post[j][x + 3])) high *= 0.15;
    }
    var ryan = nSides ? (low + high) / nSides : 0;
    if (n >= 1 && n <= 7) kan = peso(X, x - 1) * peso(X, x + 1);
    var other = 0.5 * Math.min(1, rest / 2) + 0.5 * kan;
    return f * BASE_NUM[n] * (0.6 * ryan + 0.4 * other);
  }

  function rischio(X, x) {
    if (X.rmemo[x] >= 0) return X.rmemo[x];
    var surv = 1;
    for (var q = 0; q < X.opp.length; q++) {
      var o = X.opp[q], d = pericoloVs(X, o.j, x);
      if (d <= 0) continue;
      if (o.l) {
        if (o.l.suit >= 0) {
          if (x < 27) d *= (((x / 9) | 0) === o.l.suit) ? 1.8 : 0.7; else d *= 1.3;
        }
        if (o.l.toitoi && x < 27) d *= 1.15;
      }
      surv *= 1 - clamp(o.m * d, 0, 0.95);
    }
    return (X.rmemo[x] = 1 - surv);
  }

  function iniziaRischi(X) { X.rmemo = new Float32Array(34).fill(-1); }

  // Limite di rischio accettabile per un candidato con shanten sd (dopo lo scarto).
  function limite(X, sd, ok, v) {
    var L = X.liv === 2 ? [0.17, 0.075, 0.035, 0.02] : [0.22, 0.09, 0.05, 0.03];
    var l = PAR.lim * L[Math.min(Math.max(sd, 0), 3)];
    if (!ok) l *= 0.45;
    else if (v - X.soglia >= 2) l *= 1.3;
    return l;
  }

  // ------------------------------------------------------------------ stima del valore della mano
  function analizza(c, mel) {
    var a = { s: [0, 0, 0], on: 0, orf: 0, orfM: 0, coppie: 0, tris: 0, tot: 0, nAp: 0, pungM: 0, chowM: 0, kongM: 0 };
    var t, n, i;
    for (t = 0; t < 34; t++) {
      n = c[t];
      if (!n) continue;
      a.tot += n;
      if (t < 27) a.s[(t / 9) | 0] += n; else a.on += n;
      if (T.isOrfano(t)) a.orf += n;
      if (n === 2) a.coppie++; else if (n >= 3) a.tris++;
    }
    for (i = 0; i < mel.length; i++) {
      var m = mel[i];
      a.tot += 3;
      if (m.stato !== 'nascosto') a.nAp++;
      if (m.tipo === 'chow') {
        a.chowM++;
        a.s[(m.t / 9) | 0] += 3;
        var o2 = (T.isOrfano(m.t) ? 1 : 0) + (T.isOrfano(m.t + 2) ? 1 : 0);
        a.orf += o2; a.orfM += o2;
      } else {
        a.pungM++;
        if (m.tipo === 'kong') a.kongM++;
        if (m.t < 27) a.s[(m.t / 9) | 0] += 3; else a.on += 3;
        if (T.isOrfano(m.t)) { a.orf += 3; a.orfM += 3; }
      }
    }
    return a;
  }

  function trisDi(c, mel, y) {
    if (c[y] >= 3) return true;
    for (var i = 0; i < mel.length; i++) if (mel[i].tipo !== 'chow' && mel[i].t === y) return true;
    return false;
  }
  function nMel(mel, t) { var n = 0; for (var i = 0; i < mel.length; i++) if (mel[i].tipo !== 'chow' && mel[i].t === t) n++; return n; }

  function venti(X) { var s = 27 + X.seat, p = 27 + X.prev; return [s, p]; }

  // Riichi: {ok, v (han stimati), hanSR (senza riichi)}
  function estR(X, a, c, mel) {
    var chiuso = a.nAp === 0, hanSR = 0, yaku = false, pot = false, i, y;
    var ys = [31, 32, 33], vv = venti(X);
    ys.push(vv[0]); ys.push(vv[1]);
    for (i = 0; i < ys.length; i++) {
      y = ys[i];
      if (trisDi(c, mel, y)) { hanSR++; yaku = true; }
      else if (c[y] === 2 && 4 - c[y] - X.vis[y] >= 1 && !(i === 4 && ys[3] === ys[4])) pot = true;
    }
    if (a.orfM === 0 && a.orf <= 3) { hanSR += 1; yaku = true; }
    for (var s = 0; s < 3; s++) {
      var oth = a.tot - a.s[s] - a.on;
      if (oth <= 2) {
        if (a.on === 0) hanSR += chiuso ? 6 : 5; else hanSR += chiuso ? 3 : 2;
        yaku = true;
        break;
      }
    }
    if (a.chowM === 0 && a.pungM >= 2 && a.pungM + a.tris + a.coppie >= 5) { hanSR += 2; yaku = true; }
    if (chiuso && a.coppie >= 5) { hanSR += 2; yaku = true; }
    var dr = 0;
    for (i = 0; i < X.dora.length; i++) dr += c[X.dora[i]] + nMel(mel, X.dora[i]) * 3;
    return { ok: chiuso || yaku || pot, v: hanSR + dr + (chiuso ? 1 : 0), hanSR: hanSR + dr, yaku: yaku };
  }

  var POSTO_FIORE = [0, 1, 3, 2];   // prugno Est, orchidea Sud, bambu' Nord, crisantemo Ovest (le stagioni: numero = posto)
  // Hong Kong: faan stimati (con un po' di peso per le coppie che possono diventare tris)
  function estH(X, a, c, mel) {
    var f = 0, i, y;
    var ys = [31, 32, 33, 27 + X.seat, 27 + X.prev];
    for (i = 0; i < ys.length; i++) {
      y = ys[i];
      if (trisDi(c, mel, y)) f += 1;
      else if (c[y] === 2 && 4 - c[y] - X.vis[y] >= 1 && !(i === 4 && ys[3] === ys[4])) f += 0.35;
    }
    var fi = X.p.fiori, seat = X.seat;
    for (i = 0; i < fi.length; i++) if (fi[i] < 38 ? (fi[i] - 34) === seat : POSTO_FIORE[fi[i] - 38] === seat) f += 1;
    if (!fi.length) f += 1;
    if (mel.length === 0) f += 1.4; else f += 0.4;     // mano chiusa 1 + pesca (stimata)
    for (var s = 0; s < 3; s++) {
      var oth = a.tot - a.s[s] - a.on;
      if (oth <= 2) { f += a.on === 0 ? 7 : 3; break; }
    }
    if (a.chowM === 0 && a.pungM >= 2 && a.pungM + a.tris + a.coppie >= 5) f += 3;
    return { ok: f >= 2.9, v: f };
  }

  // MCR: punti stimati. sh = shantenDettaglio (solo mano chiusa) per le forme speciali.
  var PERM3 = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  function copre(c, mel, base, len) { // tessere distinte presenti in base..base+len-1 (3 se c'e' un chow esatto)
    for (var i = 0; i < mel.length; i++) if (mel[i].tipo === 'chow' && mel[i].t === base) return 3;
    var n = 0;
    for (var q = 0; q < len; q++) if (c[base + q] > 0) n++;
    return n;
  }
  function estM(X, a, c, mel, sh) {
    var v = 0, line = 0, i, y, s;
    var ys = [31, 32, 33, 27 + X.seat, 27 + X.prev];
    for (i = 0; i < ys.length; i++) if (trisDi(c, mel, ys[i])) v += 2;
    v += a.kongM;
    var cand = a.pungM + a.tris;
    if (a.chowM === 0 && cand >= 1 && a.pungM + a.tris + a.coppie >= 5) line = 6;
    for (s = 0; s < 3; s++) {
      var oth = a.tot - a.s[s] - a.on;
      if (oth <= 2) { line = Math.max(line, a.on === 0 ? 24 : 6); break; }
    }
    // scala pura 16, scala mista 8
    var j, g, sc;
    for (s = 0; s < 3; s++) {
      var okS = true;
      for (i = 0; i < mel.length; i++) if (mel[i].tipo === 'chow' && ((mel[i].t / 9) | 0) === s && (mel[i].t % 9) % 3 !== 0) okS = false;
      if (!okS) continue;
      sc = 0;
      for (g = 0; g < 3; g++) sc += copre(c, mel, s * 9 + 3 * g, 3);
      if (sc >= 7) line = Math.max(line, 16);
    }
    var best = 0;
    for (j = 0; j < 6; j++) {
      sc = 0;
      for (g = 0; g < 3; g++) sc += copre(c, mel, PERM3[j][g] * 9 + 3 * g, 3);
      if (sc > best) best = sc;
    }
    if (best >= 7) line = Math.max(line, 8);
    // tre chow uguali in tre semi
    for (var n0 = 0; n0 <= 6; n0++) {
      sc = copre(c, mel, n0, 3) + copre(c, mel, 9 + n0, 3) + copre(c, mel, 18 + n0, 3);
      if (sc >= 7) { line = Math.max(line, 8); break; }
    }
    if (mel.length === 0 && a.coppie >= 5) line = Math.max(line, 24);
    if (sh) {
      var mn = sh.min;
      if (sh.orfani === mn) line = Math.max(line, 88);
      if (sh.settecoppie === mn) line = Math.max(line, 24);
      if (sh.annodate === mn || sh.scalaAnnodata === mn) line = Math.max(line, 12);
    }
    v += line;
    if (a.orf === 0) v += 2; else if (a.on === 0) v += 1;
    if (a.nAp === 0 && mel.length === 0) v += 2;
    return { ok: v >= 8, v: v };
  }

  function stima(X, c, mel) {
    var a = analizza(c, mel);
    if (X.reg === 'riichi') return estR(X, a, c, mel);
    if (X.reg === 'hongkong') return estH(X, a, c, mel);
    var sh = null;
    if (mel.length === 0) sh = M.shantenDettaglio(c, X.o);
    return estM(X, a, c, mel, sh);
  }

  function moltiplicatore(X, e) {
    if (e.ok) return 1 + (X.liv === 2 ? PAR.valWF : PAR.valW) * clamp(e.v - X.soglia, 0, 6);
    return 0.55 + 0.35 * clamp(e.v / X.soglia, 0, 1);
  }

  // ------------------------------------------------------------------ attese e controllo del valore
  // Copie rimaste (non viste) delle attese di c2 (13-3k tessere) dopo aver scartato d.
  function copieAttese(X, c2, d) {
    var w = M.attese(c2, X.o), tot = 0, fur = false, i, s;
    var sc = X.p.scarti;
    for (i = 0; i < w.length; i++) {
      var x = w[i];
      tot += Math.max(0, 4 - X.vis[x] - c2[x] - (x === d ? 1 : 0));
      if (x === d) fur = true;
      else for (s = 0; s < sc.length; s++) if (sc[s].t === x) { fur = true; break; }
    }
    return { tot: tot, fur: fur, n: w.length, w: w };
  }

  // Con il gancio dei punteggi: copie delle attese che permettono davvero di vincere (ron intero, solo pesca valgono meno).
  // Ritorna -1 se non c'e' il gancio o se non e' utilizzabile. La mano chiusa del riichi conta sempre (riichi = yaku).
  function attesaValida(X, d) {
    var t = X.t, p = X.p, r = t.regole;
    if (!r.puoVincere) return -1;
    if (X.reg === 'riichi' && X.mel.every(function (m) { return m.stato === 'nascosto'; })) return -1;
    var res = 0, w, i;
    p.mano[d]--;
    try {
      w = M.attese(p.mano, X.o);
      for (i = 0; i < w.length; i++) {
        var x = w[i], rest = 4 - X.vis[x] - p.mano[x] - (x === d ? 1 : 0);
        if (rest <= 0) continue;
        if (r.puoVincere(t, X.g, t.contesto(X.g, 'ron', x))) res += rest;
        else {
          var okT = false;
          p.mano[x]++;
          try { okT = r.puoVincere(t, X.g, t.contesto(X.g, 'tsumo', x)); } finally { p.mano[x]--; }
          if (okT) res += rest * 0.35;
        }
      }
    } catch (e) { res = -1; }
    p.mano[d]++;
    return res;
  }

  // ------------------------------------------------------------------ scelta dello scarto
  function legaliScarto(az) {
    var L = new Int8Array(34), n = 0;
    for (var i = 0; i < az.length; i++) if (az[i].tipo === 'scarta') { L[az[i].t] = 1; n++; }
    return n ? L : null;
  }
  function azioneScarto(az, x) {
    for (var i = 0; i < az.length; i++) if (az[i].tipo === 'scarta' && az[i].t === x) return az[i];
    return null;
  }
  function primaAzione(az, tipo) { for (var i = 0; i < az.length; i++) if (az[i].tipo === tipo) return az[i]; return null; }

  function scartoFacile(X, az) {
    var L = legaliScarto(az);
    var rows = M.consigliaScarto(X.c, X.o, null).filter(function (r) { return L[r.scarto]; });
    if (!rows.length) return az[0];
    // il principiante guarda solo la distanza dalla mano (shanten) e tiene le tessere "belle": non conta le tessere utili
    var best = rows[0].shanten;
    rows.sort(function (a, b) { return (a.shanten - b.shanten) || (a.peso - b.peso) || (a.scarto - b.scarto); });
    var x = X.rnd(), i = 0;
    if (x < 0.10) {                     // errore: una tessera qualsiasi che non peggiora piu' di 1 il shanten
      var ok = rows.filter(function (r) { return r.shanten <= best + 1; });
      i = Math.floor(X.rnd() * ok.length);
      return azioneScarto(az, ok[i].scarto);
    }
    if (x < 0.25) i = Math.min(1, rows.length - 1);
    return azioneScarto(az, rows[i].scarto);
  }

  // Media (pesata sulle copie rimaste) del miglior ukeire che si ha dopo aver pescato una tessera utile.
  function dueMosse(X, cand, quante, limite) {
    var vis2 = new Int8Array(X.vis); vis2[cand.d]++;
    var tot = 0, somma = 0, i;
    var tess = cand.tess.slice().sort(function (a, b) { return b.n - a.n; });
    for (i = 0; i < tess.length && i < quante; i++) {
      if (i >= 2 && limite && Date.now() > limite) break;     // freno di sicurezza per i telefoni lenti
      var x = tess[i].t, n = tess[i].n;
      var c3 = copia(cand.c2); c3[x]++;
      var rr = M.consigliaScarto(c3, X.o, vis2);
      somma += n * (rr.length ? rr[0].ukeire : 0);
      tot += n;
    }
    return tot ? somma / tot : 0;
  }

  function scartoMedioForte(X, az, rows) {
    var L = legaliScarto(az);
    rows = rows || M.consigliaScarto(X.c, X.o, X.vis).filter(function (r) { return L[r.scarto]; });
    if (!rows.length) return az[0];
    var best = rows[0].shanten, i, r;
    var difesa = X.T > 0;
    if (difesa) iniziaRischi(X);
    var lista = [];
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      if (r.shanten > best + (best >= 2 ? 1 : 0)) continue;
      var c2 = copia(X.c); c2[r.scarto]--;
      var e = stima(X, c2, X.mel);
      var mult = moltiplicatore(X, e);
      lista.push({
        d: r.scarto, sd: r.shanten, uk: r.ukeire, e: e, tess: r.tessere, mult: mult,
        score: r.ukeire * mult * (r.shanten === best ? 1 : 0.4),
        risk: difesa ? rischio(X, r.scarto) : 0, c2: c2
      });
    }
    // forte: sguardo a due mosse tra i candidati migliori (quanto migliora la mano dopo la pesca)
    if (X.liv === 2 && PAR.due > 0 && best >= 1 && best <= PAR.dueMax && lista.length > 1) {
      var o2 = lista.filter(function (x) { return x.sd === best; }).sort(function (a, b) { return b.score - a.score; });
      var cima = o2.length ? o2[0].uk : 0, nn = 0, cand = [];
      for (i = 0; i < o2.length && cand.length < 3; i++) {
        if (o2[i].uk < PAR.dueSim * cima) break;
        cand.push(o2[i]);
      }
      nn = cand.length;
      var lim = PAR.limMs > 0 ? Date.now() + PAR.limMs : 0, per = Math.max(3, Math.floor((X.reg === 'mcr' ? PAR.nodiM : PAR.nodi) / Math.max(1, nn)));
      if (nn > 1) for (i = 0; i < nn; i++) cand[i].v2 = dueMosse(X, cand[i], per, lim);
      o2 = cand;
      if (nn > 1) for (i = 0; i < nn; i++) o2[i].score = (o2[i].uk + PAR.due * o2[i].v2) * o2[i].mult;
    }
    // mano pronta: le attese che non fanno vincere (gancio dei punteggi) valgono pochissimo
    if (X.t.regole.puoVincere) {
      var ord = lista.slice().sort(function (a, b) { return b.score - a.score; }), nControlli = 0;
      for (i = 0; i < ord.length && nControlli < 4; i++) {
        if (ord[i].sd !== 0) continue;
        nControlli++;
        var av = attesaValida(X, ord[i].d);
        if (av >= 0) {
          ord[i].av = av;
          if (av < 0.5) ord[i].score *= 0.12;
          else if (ord[i].uk > 0) ord[i].score *= clamp(av / ord[i].uk, 0.25, 1);
        }
      }
    }
    lista.sort(function (a, b) { return (b.score - a.score) || (a.risk - b.risk); });
    if (!difesa) return azioneScarto(az, lista[0].d);
    // attacco o difesa: il primo candidato (in ordine di efficienza) sotto il suo limite di rischio
    for (i = 0; i < lista.length; i++) {
      var x = lista[i];
      if (x.risk <= limite(X, x.sd, x.e.ok, x.e.v)) return azioneScarto(az, x.d);
    }
    // nessuno e' accettabile: la piu' sicura (a parita' la piu' efficiente)
    var minR = 9;
    for (i = 0; i < lista.length; i++) if (lista[i].risk < minR) minR = lista[i].risk;
    for (i = 0; i < rows.length; i++) { // anche i candidati scartati per shanten alto
      if (rows[i].shanten <= best + 1) continue;
      var rr = rischio(X, rows[i].scarto);
      if (rr < minR - 0.01) { minR = rr; lista.push({ d: rows[i].scarto, risk: rr, score: -99 }); }
    }
    var scelto = null;
    for (i = 0; i < lista.length; i++) {
      if (lista[i].risk <= minR + 0.012 && (!scelto || lista[i].score > scelto.score)) scelto = lista[i];
    }
    return azioneScarto(az, (scelto || lista[0]).d);
  }

  // ------------------------------------------------------------------ riichi, kong, nove orfani
  function sceltaRiichi(X, az) {
    var ra = [], i;
    for (i = 0; i < az.length; i++) if (az[i].tipo === 'riichi') ra.push(az[i]);
    if (!ra.length) return null;
    var best = null;
    for (i = 0; i < ra.length; i++) {
      var d = ra[i].t, c2 = copia(X.c); c2[d]--;
      var ca = copieAttese(X, c2, d);
      var val = ca.tot * (ca.fur ? 0.2 : 1);
      var rk = X.T > 0 ? rischio(X, d) : 0;
      var punti = val - rk * 10;
      if (!best || punti > best.punti) best = { a: ra[i], ca: ca, punti: punti, c2: c2 };
    }
    return best;
  }

  function decidiRiichi(X, az) {
    var b = sceltaRiichi(X, az);
    if (!b) return null;
    if (X.liv === 0) return X.rnd() < 0.5 ? b.a : null;
    var viv = X.t.viveRimaste();
    if (b.ca.fur) return null;
    if (b.ca.tot < 2) return null;
    if (viv < 6) return null;
    if (X.liv === 1) return b.a;
    // forte
    var e = stima(X, b.c2, X.mel);
    var dama = e.yaku && e.hanSR >= 3 && b.ca.tot >= 4;       // mano gia' cara con yaku: meglio pronta in silenzio
    if (dama && X.T < 1) return null;
    if (X.T >= 1 && b.ca.tot <= 3) return null;
    if (b.ca.tot <= 2 && viv < 10) return null;
    return b.a;
  }

  function decidiKong(X, az) {
    var ks = [], i;
    for (i = 0; i < az.length; i++) if (az[i].tipo === 'kongNascosto' || az[i].tipo === 'kongAggiunto') ks.push(az[i]);
    if (!ks.length || X.liv === 0) return null;
    if (X.T >= (X.liv === 2 ? 0.4 : 0.6)) return null;
    var sPrima = M.shanten(X.c, X.o), e0 = stima(X, X.c, X.mel), best = null;
    for (i = 0; i < ks.length; i++) {
      var k = ks[i], c2 = copia(X.c), mel2, s2;
      if (k.tipo === 'kongNascosto') {
        c2[k.t] -= 4;
        mel2 = X.mel.concat([{ tipo: 'kong', t: k.t, stato: 'nascosto' }]);
        s2 = M.shanten(c2, opzioni(X.t, X.k + 1));
      } else {
        c2[k.t] -= 1;
        mel2 = X.mel.map(function (m) { return (m.tipo === 'pung' && m.t === k.t) ? { tipo: 'kong', t: k.t, stato: 'aggiunto' } : m; });
        s2 = M.shanten(c2, X.o);
      }
      // il kong e' una pesca in piu': va bene se la mano non peggiora
      if (s2 > sPrima) continue;
      var e2 = stima(X, c2, mel2);
      if (e0.ok && !e2.ok) continue;
      if (X.reg === 'riichi' && X.liv === 2 && s2 === 0 && k.tipo === 'kongAggiunto') continue;
      var sc = (sPrima - s2) + (e2.v - e0.v) * 0.1;
      if (!best || sc > best.sc) best = { a: k, sc: sc };
    }
    return best ? best.a : null;
  }

  function nonVarra(X, az) {
    var pa = primaAzione(az, 'pareggio');
    if (!pa) return null;
    var s = M.shanten(X.c, X.o);
    if (X.liv === 0) return X.rnd() < 0.5 ? pa : null;
    return s >= 4 ? pa : null;
  }

  // ------------------------------------------------------------------ nel proprio turno
  function decidiTurno(X, az) {
    var a = primaAzione(az, 'fiori');       // 7-8 fiori a Hong Kong: vittoria immediata, sempre
    if (a) return a;
    a = primaAzione(az, 'tsumo');
    if (a) return a;
    if (X.p.riichi) return azioneScarto(az, X.t.pescata) || primaAzione(az, 'scarta') || az[0];
    a = nonVarra(X, az);
    if (a) return a;
    if (X.liv > 0) preparaMinacce(X);
    if (X.T > 0) iniziaRischi(X);
    a = decidiKong(X, az);
    if (a) return a;
    a = decidiRiichi(X, az);
    if (a) return a;
    if (X.liv === 0) return scartoFacile(X, az);
    return scartoMedioForte(X, az);
  }

  // ------------------------------------------------------------------ sugli scarti (chiamate)
  function eYakuhai(X, x) { return x >= 31 || x === 27 + X.seat || x === 27 + X.prev; }

  function valutaChiamata(X, opt, tt, e0, s0) {
    var usate;
    if (opt.tipo === 'pung') usate = [tt, tt]; else if (opt.tipo === 'kong') usate = [tt, tt, tt]; else usate = opt.con;
    var c2 = copia(X.c), i;
    for (i = 0; i < usate.length; i++) c2[usate[i]]--;
    var m = { tipo: opt.tipo, t: opt.tipo === 'chow' ? Math.min(tt, opt.con[0], opt.con[1]) : tt, stato: 'scoperto' };
    var mel2 = X.mel.concat([m]);
    var s2 = M.shanten(c2, opzioni(X.t, X.k + 1));
    var gain = s0 - s2;
    var e2 = stima(X, c2, mel2);
    return { opt: opt, gain: gain, s2: s2, e2: e2 };
  }

  function decidiChiamata(X, az) {
    var t = X.t, tt = t.reazione.t;
    var opts = [], i, a;
    for (i = 0; i < az.length; i++) if (az[i].tipo === 'pung' || az[i].tipo === 'chow' || az[i].tipo === 'kong') opts.push(az[i]);
    var passa = primaAzione(az, 'passa') || az[0];
    if (!opts.length) return passa;
    // niente chiamate quando il kong e' rubabile ecc.: qui arrivano solo gli scarti
    if (X.liv === 0) {
      for (i = 0; i < opts.length; i++) {
        a = opts[i];
        if (a.tipo === 'kong') continue;
        if (a.tipo === 'pung' && eYakuhai(X, tt) && X.rnd() < 0.9) return a;
        if (X.reg === 'riichi') continue;
        if (X.rnd() < (a.tipo === 'pung' ? 0.3 : 0.2)) {
          var s0 = M.shanten(X.c, X.o);
          var v = valutaChiamata(X, a, tt, null, s0);
          if (v.gain >= 1) return a;
        }
      }
      return passa;
    }
    preparaMinacce(X);
    var s0b = M.shanten(X.c, X.o);
    if (s0b <= 0 && X.reg === 'riichi') return passa;
    var e0 = stima(X, X.c, X.mel);
    var chiusoPrima = X.mel.length === 0;
    var best = null;
    for (i = 0; i < opts.length; i++) {
      var v2 = valutaChiamata(X, opts[i], tt, e0, s0b);
      var gain = v2.gain, e2 = v2.e2;
      if (gain < 1) continue;
      if (!e2.ok) continue;
      if (X.liv === 2 && PAR.restr) {
        if (X.T >= 0.5 && v2.s2 >= 2) continue;
        if (X.T >= 0.9 && v2.s2 >= 1) continue;
        if (chiusoPrima && s0b <= 1) {
          // una mano chiusa quasi pronta perde troppo ad aprirsi, se il valore cala molto
          if (X.reg === 'riichi' && e2.v < e0.v + 0.5 && opts[i].tipo === 'chow') continue;
          if (X.reg === 'riichi' && e2.v < e0.v - 0.5) continue;
          if (X.reg === 'hongkong' && e2.v < e0.v - 1.0) continue;
          if (X.reg === 'mcr' && e2.v < e0.v - 2) continue;
        }
        if (X.reg === 'riichi' && s0b >= 3 && opts[i].tipo === 'chow' && !e2.yaku) continue;
      }
      var sc = gain * 10 + (e2.v - e0.v) + (opts[i].tipo === 'kong' ? (X.liv === 2 && X.T < 0.3 && X.reg !== 'riichi' ? 0.5 : -1.5) : 0);
      if (!best || sc > best.sc) best = { a: opts[i], sc: sc };
    }
    return best ? best.a : passa;
  }

  function decidiReazione(X, az) {
    var a = primaAzione(az, 'ron');
    if (a) return a;
    var tipo = X.t.reazione.tipo;
    if (tipo !== 'scarto') return primaAzione(az, 'passa') || az[0];
    if (X.p.riichi) return primaAzione(az, 'passa') || az[0];
    return decidiChiamata(X, az);
  }

  // ------------------------------------------------------------------ funzione pubblica
  function decidi(t, g, livello, opz) {
    var az = t.azioni(g);
    if (!az.length) throw new Error('Il giocatore ' + g + ' non deve agire');
    if (az.length === 1) return az[0];
    var liv = typeof livello === 'number' ? livello : LIVELLI.indexOf(livello || 'medio');
    if (liv < 0) liv = 1;
    var X = costruisci(t, g, liv, (opz && opz.rnd) || rndDefault);
    var a = t.fase === 'reazione' ? decidiReazione(X, az) : decidiTurno(X, az);
    return a || az[0];
  }

  /** Rischio (0..1) di ogni tessera della mano di g, per l'avviso "tessera pericolosa" dell'app. Array di 34 (0 = non in mano). */
  function rischi(t, g) {
    var X = costruisci(t, g, 2, rndDefault);
    preparaMinacce(X);
    iniziaRischi(X);
    var out = new Float32Array(34);
    for (var x = 0; x < 34; x++) if (X.c[x] > 0) out[x] = X.T > 0 ? rischio(X, x) : 0;
    return out;
  }

  MJ.avversari = {
    LIVELLI: LIVELLI, decidi: decidi, rischi: rischi,
    impostaRng: function (f) { rndDefault = f || Math.random; },
    PAR: PAR,
    stimaMano: function (t, g, c, mel) { var X = costruisci(t, g, 2, rndDefault); return stima(X, c || X.c, mel || X.mel); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
