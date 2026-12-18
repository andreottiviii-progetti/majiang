/* Majiang - motore comune: tavolo (una mano di gioco).
 *
 * Gestisce muro, distribuzione, turni, scarti, chiamate (chow/pung/kong scoperto, nascosto e aggiunto), fiori,
 * priorita' delle chiamate, vittorie e pareggi. Le differenze tra i regolamenti passano SOLO dall'oggetto "regole"
 * (interruttori, vedi MJ.tavolo.REGOLE); il punteggio NON e' qui: i moduli dei punteggi leggono lo stato finale
 * (t.risultato e t.contesto(...)) e possono collegarsi con regole.puoVincere / regole.valoreVittoria.
 *
 * Giocatori 0..3 in ordine di turno (antiorario). Il successivo di g e' (g+1)%4; il chow si prende dal giocatore
 * che gioca subito prima (chi chiama = scartante+1).
 *
 * Uso tipico:
 *   var t = MJ.tavolo.nuovo(MJ.tavolo.regole('mcr'), {seme: 'sfida-2026-52', mazziere: 0, ventoPrevalente: 0});
 *   while (t.fase !== 'fine') {
 *     t.inAttesa().forEach(function (g) {
 *       var az = t.azioni(g);       // elenco delle azioni legali di g
 *       t.agisci(g, az[0]);         // sceglie e fa l'azione
 *     });
 *   }
 *   t.risultato  // {tipo:'tsumo'|'ron'|'pareggioMuro'|'pareggioAnticipato', ...}
 *
 * Azioni (oggetti semplici):
 *   nel proprio turno:   {tipo:'scarta', t} {tipo:'riichi', t} {tipo:'tsumo'} {tipo:'kongNascosto', t}
 *                        {tipo:'kongAggiunto', t} {tipo:'pareggio'} (nove tessere orfane)
 *   su uno scarto:       {tipo:'passa'} {tipo:'ron'} {tipo:'pung'} {tipo:'kong'} {tipo:'chow', con:[a,b]}
 *   su un kong aggiunto o nascosto (kong rubato): {tipo:'passa'} {tipo:'ron'}
 *
 * Script classico: definisce solo MJ.tavolo. Richiede tessere.js e mano.js.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  var T = MJ.tessere, M = MJ.mano;

  // ------------------------------------------------------------------ numeri casuali con seme
  function cyrb128(str) {
    var h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (var i = 0, k; i < str.length; i++) {
      k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }
  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      var t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }
  /** Generatore pseudocasuale con seme (numero o testo): stessa sequenza a ogni esecuzione. */
  function rng(seme) {
    var h = cyrb128(typeof seme === 'number' ? 'n' + seme : String(seme));
    var f = sfc32(h[0], h[1], h[2], h[3]);
    for (var i = 0; i < 15; i++) f();
    return f;
  }
  /** Mescola (Fisher-Yates) una copia dell'array con il generatore dato. */
  function mescola(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  // ------------------------------------------------------------------ regole (interruttori)
  var REGOLE = {
    // Riichi giapponese, regolamento "online" (ricerca/riichi.md 1.3)
    riichi: {
      nome: 'riichi', profilo: 'riichi',
      tessere: 136,                 // 136 senza fiori, 144 con fiori
      muroMorto: 14,                // tessere del muro morto (0 = nessun muro morto: i rimpiazzi vengono dalla coda)
      dora: true,                   // indicatori dora e ura-dora
      kandora: 'tenhou',            // 'tenhou' (kong nascosto subito, gli altri dopo lo scarto) | 'subito'
      chow: 'precedente',           // chow solo dal giocatore che gioca subito prima ('qualsiasi' = da tutti)
      vittorieMultiple: 'tutte',    // 'tutte' (doppio/triplo ron) | 'primo' (vince solo il piu' vicino allo scartante)
      triploRonPareggio: true,      // con 3 vincitori la mano e' pareggiata (sanchahou)
      kongNascostoRubabile: 'orfani', // 'orfani' | 'nessuno': chi puo' rubare un kong nascosto
      ultimoScartoSoloVittoria: true, // dopo l'ultima pesca si puo' reclamare lo scarto solo con la vittoria
      limiteKong: 4,                // massimo kong nella mano (0 = nessun limite)
      kuikae: true,                 // dopo chow/pung non si puo' scartare la tessera chiamata (e la "gemella" del chow)
      furiten: 'riichi',            // 'riichi' | 'acquaPassata' | 'nessuno'
      acquaPassataPung: false,      // con furiten 'acquaPassata': chi rifiuta un pung/kong non puo' richiamare quella tessera fino alla sua pesca
      vittoriaFiori: false,         // azione {tipo:'fiori'}: vittoria immediata con 7/8 fiori (solo Hong Kong, V18)
      vittoriaFioriMin: 7,          // quanti fiori servono (7; 8 se la variante ammette solo gli otto fiori)
      riichi: true, riichiMuroMin: 4, riichiPuntiMin: 1000,
      pareggiAnticipati: ['kyuushu', 'suufon', 'suukaikan', 'suucha', 'sanchahou'],
      puntiIniziali: 25000
    },
    // Hong Kong (ricerca/hongkong.md, profilo "Casa HK")
    hongkong: {
      nome: 'hongkong', profilo: 'hongkong',
      tessere: 144, muroMorto: 0, dora: false, kandora: 'subito',
      chow: 'precedente',
      vittorieMultiple: 'tutte',    // V22 predefinito; 'primo' = "testa saltata"
      triploRonPareggio: false,
      kongNascostoRubabile: 'orfani',
      ultimoScartoSoloVittoria: true,
      limiteKong: 0,
      kuikae: true,
      furiten: 'acquaPassata',
      acquaPassataPung: true,       // Casa HK (S3, S4, S9); l'HKMA (S1) permette ancora il pung: false
      vittoriaFiori: true,          // V18 'attive'
      vittoriaFioriMin: 7,
      riichi: false, riichiMuroMin: 0, riichiPuntiMin: 0,
      pareggiAnticipati: [],
      puntiIniziali: 1000
    },
    // Cinese ufficiale (ricerca/mcr.md)
    mcr: {
      nome: 'mcr', profilo: 'mcr',
      tessere: 144, muroMorto: 0, dora: false, kandora: 'subito',
      chow: 'precedente',
      vittorieMultiple: 'primo',    // un solo vincitore: il primo dopo lo scartante
      triploRonPareggio: false,
      kongNascostoRubabile: 'nessuno',
      ultimoScartoSoloVittoria: true,
      limiteKong: 0,
      kuikae: false,
      furiten: 'nessuno',
      acquaPassataPung: false,
      vittoriaFiori: false,
      vittoriaFioriMin: 7,
      riichi: false, riichiMuroMin: 0, riichiPuntiMin: 0,
      pareggiAnticipati: [],
      puntiIniziali: 0
    }
  };

  /** Copia delle regole di un regolamento con eventuali modifiche: MJ.tavolo.regole('hongkong', {vittorieMultiple:'primo'}). */
  function regole(nome, modifiche) {
    var base = REGOLE[nome];
    if (!base) throw new Error('Regolamento sconosciuto: ' + nome);
    var r = {}, k;
    for (k in base) r[k] = (base[k] instanceof Array) ? base[k].slice() : base[k];
    if (modifiche) for (k in modifiche) r[k] = modifiche[k];
    return r;
  }

  // ------------------------------------------------------------------ utilita'
  function distanza(da, a) { return (a - da + 4) % 4; }   // 1 = subito dopo
  function relativo(g, da) { // dove sedeva il giocatore 'da' rispetto a g: '<' prima di lui, '^' di fronte, '>' dopo
    var d = distanza(g, da);
    return d === 3 ? '<' : (d === 2 ? '^' : '>');
  }
  function uguali(a, b) {
    if (a.tipo !== b.tipo) return false;
    if (a.t !== b.t) return false;
    if (a.con || b.con) {
      if (!a.con || !b.con) return false;
      var x = a.con.slice().sort(function (p, q) { return p - q; }), y = b.con.slice().sort(function (p, q) { return p - q; });
      return x[0] === y[0] && x[1] === y[1];
    }
    return true;
  }
  function copiaMeld(m) { return { tipo: m.tipo, t: m.t, stato: m.stato, da: m.da, presa: m.presa, daG: m.daG, ordine: m.ordine }; }

  // ------------------------------------------------------------------ il tavolo
  function Tavolo(reg, opz) {
    opz = opz || {};
    this.regole = reg;
    this.seme = opz.seme !== undefined ? opz.seme : Date.now();
    this.rnd = rng(this.seme);
    this.mazziere = opz.mazziere | 0;
    this.ventoPrevalente = opz.ventoPrevalente | 0;
    this.log = [];
    this.risultato = null;
    this.fase = 'inizio';
    this.nKong = 0; this.kongDa = [];
    this.nChiamate = 0;          // chiamate di qualunque tipo (anche kong nascosti) dall'inizio della mano
    this.nScarti = 0;
    this.primiScarti = [];       // i primi scarti, per i "quattro venti"
    this.nRiichi = 0;            // riichi stabiliti
    this.kandoraPendenti = 0;
    this.suukaikan = false;
    this.nRimpiazzi = 0;         // rimpiazzi presi dal muro morto
    this.turno = -1; this.pescata = -1; this.origine = null; this.vietati = null;
    this.flag = { rimpiazzoKong: false, rimpiazzoFiore: false, ultimaPesca: false };
    this.reazione = null; this.pendente = null;
    this._oc = {};

    var tot = reg.tessere === 144 ? T.set144() : T.set136();
    var muro = opz.muro ? opz.muro.slice() : mescola(tot, this.rnd);
    if (muro.length !== tot.length) throw new Error('Il muro deve avere ' + tot.length + ' tessere');
    this.muro = muro;
    this.morto = reg.muroMorto ? muro.slice(muro.length - reg.muroMorto) : [];
    this.e = muro.length - 1 - reg.muroMorto;      // indice dell'ultima tessera viva
    this.p = 0;                                    // prossima da pescare
    this.doraInd = []; this.uraInd = [];

    var punti = opz.punti || [reg.puntiIniziali, reg.puntiIniziali, reg.puntiIniziali, reg.puntiIniziali];
    this.g = [];
    for (var i = 0; i < 4; i++) {
      this.g.push({
        i: i, mano: new Int8Array(34), combinazioni: [], scarti: [], fiori: [], riichi: null,
        furitenTemp: false, furitenRiichi: false, acqua: { vitt: false, val: 0, pung: {} },
        pesche: 0, fioriRifiutati: 0, punti: punti[i]
      });
    }
    this._distribuisci();
    this._iniziaTurno(this.mazziere, 'pesca');
  }
  var P = Tavolo.prototype;

  P._ev = function (e) { e.n = this.log.length; this.log.push(e); return e; };

  P._o = function (j) {
    var k = this.g[j].combinazioni.length;
    if (!this._oc[k]) {
      var r = this.regole;
      this._oc[k] = M.opzioni({
        profilo: r.profilo, scoperte: k,
        settecoppie: r.settecoppie, coppieIdentiche: r.coppieIdentiche, orfani: r.orfani, annodate: r.annodate
      });
    }
    return this._oc[k];
  };

  P.ventoPosto = function (g) { return (g - this.mazziere + 4) % 4; };
  P.viveRimaste = function () { return Math.max(0, this.e - this.p + 1); };

  P._distribuisci = function () {
    var q, r, k, m = this.mazziere, W = this.muro, pending = [0, 0, 0, 0];
    var self = this;
    function dai(g, t) {
      if (T.isFiore(t)) { self.g[g].fiori.push(t); pending[g]++; self._ev({ e: 'fiore', g: g, t: t, iniziale: true }); }
      else self.g[g].mano[t]++;
    }
    for (r = 0; r < 3; r++) for (q = 0; q < 4; q++) for (k = 0; k < 4; k++) dai((m + q) % 4, W[this.p++]);
    for (q = 0; q < 4; q++) dai((m + q) % 4, W[this.p++]);
    // rimpiazzo dei fiori iniziali: a giri, Est, Sud, Ovest, Nord, finche' nessuno ne ha piu'
    var di_nuovo = true;
    while (di_nuovo) {
      di_nuovo = false;
      for (q = 0; q < 4; q++) {
        var g = (m + q) % 4, n = pending[g];
        pending[g] = 0;
        for (k = 0; k < n; k++) {
          if (this.p > this.e) break;
          var t = this._rimpiazzo();
          dai(g, t);
          if (T.isFiore(t)) di_nuovo = true;
        }
        if (pending[g]) di_nuovo = true;
      }
    }
    if (this.regole.dora) this._rivelaDora();
  };

  // Tessera di rimpiazzo (kong o fiore). Precondizione: c'e' almeno una tessera viva (p <= e).
  P._rimpiazzo = function () {
    var t;
    if (this.regole.muroMorto > 0) { t = this.morto[this.nRimpiazzi++]; this.e--; }
    else { t = this.muro[this.e]; this.e--; }
    return t;
  };

  P._rivelaDora = function () {
    var n = this.doraInd.length;
    if (!this.regole.dora || n >= 5 || !this.morto.length) return;
    this.doraInd.push(this.morto[4 + 2 * n]);
    this.uraInd.push(this.morto[5 + 2 * n]);
    this._ev({ e: 'dora', t: this.morto[4 + 2 * n] });
  };

  // ---- inizio turno / pesca
  P._fine = function (ris) {
    this.fase = 'fine'; this.risultato = ris; this.reazione = null; this.pendente = null;
    this._ev({ e: 'fine', tipo: ris.tipo, motivo: ris.motivo || null });
  };

  P._pareggioMuro = function (motivo) {
    var tenpai = [], nagashi = [];
    for (var j = 0; j < 4; j++) {
      var p = this.g[j], o = this._o(j);
      tenpai.push(M.attese(p.mano, o).length > 0);
      var ok = p.scarti.length > 0;
      for (var s = 0; s < p.scarti.length && ok; s++) if (p.scarti[s].chiamata || !T.isOrfano(p.scarti[s].t)) ok = false;
      nagashi.push(ok);
    }
    this._fine({ tipo: 'pareggioMuro', motivo: motivo || 'muro', tenpai: tenpai, nagashi: nagashi });
  };

  P._pareggioAnticipato = function (motivo, extra) {
    var r = { tipo: 'pareggioAnticipato', motivo: motivo };
    if (extra) for (var k in extra) r[k] = extra[k];
    this._fine(r);
  };

  // Il giocatore g inizia il turno. origine: 'pesca'. Ritorna false se la mano e' finita.
  P._iniziaTurno = function (g, origine) {
    var p = this.g[g];
    if (this.p > this.e) { this._pareggioMuro('muro'); return false; }
    var t = this.muro[this.p++];
    var ultimaPesca = this.p > this.e;
    var viaFiore = false;
    p.furitenTemp = false; p.acqua = { vitt: false, val: 0, pung: {} };
    p.pesche++;
    this._ev({ e: 'pesca', g: g, t: t });
    while (T.isFiore(t)) {
      p.fiori.push(t);
      this._ev({ e: 'fiore', g: g, t: t });
      viaFiore = true; ultimaPesca = false;
      if (this.p > this.e) { this._pareggioMuro('fiore senza rimpiazzo'); return false; }
      t = this._rimpiazzo();
      this._ev({ e: 'rimpiazzoFiore', g: g, t: t });
    }
    p.mano[t]++;
    this.turno = g; this.pescata = t; this.origine = 'pesca'; this.vietati = null;
    this.flag = { rimpiazzoKong: false, rimpiazzoFiore: viaFiore, ultimaPesca: ultimaPesca };
    this.fase = 'azione';
    return true;
  };

  // ------------------------------------------------------------------ contesto della vittoria (per i punteggi)
  /**
   * Informazioni sul modo di vincere del giocatore j, utili ai moduli dei punteggi.
   * modo: 'tsumo' | 'ron'; t: tessera vincente; extra: {da, rubaKong:'aggiunto'|'nascosto'}.
   */
  P.contesto = function (j, modo, t, extra) {
    extra = extra || {};
    var p = this.g[j], tsumo = modo === 'tsumo';
    var c = {
      modo: modo, giocatore: j, tessera: t,
      da: tsumo ? null : (extra.da !== undefined ? extra.da : (this.scarto ? this.scarto.g : null)),
      ventoPosto: this.ventoPosto(j), ventoPrevalente: this.ventoPrevalente, mazziere: j === this.mazziere,
      rubaKong: extra.rubaKong || null,
      ultimaTessera: this.p > this.e,                          // muro vivo vuoto
      ultimaPesca: tsumo ? !!this.flag.ultimaPesca : false,    // pescata l'ultima tessera dalla testa
      ultimoScarto: !tsumo && !extra.rubaKong && this.p > this.e,
      rimpiazzoKong: tsumo ? !!this.flag.rimpiazzoKong : false,
      rimpiazzoFiore: tsumo ? !!this.flag.rimpiazzoFiore : false,
      riichi: !!p.riichi,
      doppioRiichi: !!(p.riichi && p.riichi.doppio),
      ippatsu: !!(p.riichi && p.riichi.ippatsu && p.riichi.stabilito),
      tenhou: tsumo && j === this.mazziere && p.pesche === 1 && this.nChiamate === 0 && p.scarti.length === 0,
      chiihou: tsumo && j !== this.mazziere && p.pesche === 1 && this.nChiamate === 0 && p.scarti.length === 0,
      renhou: !tsumo && p.pesche === 0 && this.nChiamate === 0,
      nChiamate: this.nChiamate,
      fiori: p.fiori.slice(),
      combinazioni: p.combinazioni.map(copiaMeld),
      doraIndicatori: this.doraInd.slice(),
      uraIndicatori: (p.riichi && this.regole.dora) ? this.uraInd.slice() : [],
      kongTotali: this.nKong
    };
    return c;
  };

  // ------------------------------------------------------------------ vittoria
  // Puo' vincere j con la tessera t (modo 'tsumo': t e' gia' nella mano; 'ron': t si aggiunge)?
  P._completaCon = function (j, t, modo, rubaKong) {
    var p = this.g[j], o = this._o(j), ok;
    if (modo === 'ron') {
      if (p.mano[t] >= 4) return false;
      p.mano[t]++;
      ok = M.completa(p.mano, o);
      if (ok && rubaKong === 'nascosto') {
        ok = M.scomponi(p.mano, o).some(function (d) { return d.forma === 'orfani'; });
      }
      p.mano[t]--;
    } else ok = M.completa(p.mano, o);
    return ok;
  };

  /** true se j puo' dichiarare la vittoria adesso (forma completa, non in furiten per il ron, e regole.puoVincere). */
  P.puoVincere = function (j, modo, t, extra) {
    extra = extra || {};
    var p = this.g[j];
    if (!this._completaCon(j, t, modo, extra.rubaKong)) return false;
    if (modo === 'ron') {
      if (this.regole.furiten === 'riichi' && this._furiten(j)) return false;
      var ctx = this.contesto(j, 'ron', t, extra);
      if (this.regole.puoVincere && !this.regole.puoVincere(this, j, ctx)) return false;
      if (this.regole.furiten === 'acquaPassata' && p.acqua.vitt) {
        if (!this.regole.valoreVittoria) return false;
        if (!(this.regole.valoreVittoria(this, j, ctx) > p.acqua.val)) return false;
      }
      return true;
    }
    var c2 = this.contesto(j, 'tsumo', t);
    if (this.regole.puoVincere && !this.regole.puoVincere(this, j, c2)) return false;
    return true;
  };

  // Furiten (solo ron): scarti propri nelle attese, temporaneo o da riichi.
  P._furiten = function (j) {
    var p = this.g[j];
    if (p.furitenTemp || p.furitenRiichi) return true;
    if (!p.scarti.length) return false;
    var w = M.attese(p.mano, this._o(j));
    for (var i = 0; i < w.length; i++) for (var s = 0; s < p.scarti.length; s++) if (p.scarti[s].t === w[i]) return true;
    return false;
  };
  P.inFuriten = function (j) { return this.regole.furiten === 'riichi' && this._furiten(j); };

  P._vinci = function (vincitori, modo, t, da, extra) {
    var self = this;
    var lista = vincitori.map(function (j) {
      var p = self.g[j], m = new Int8Array(p.mano);
      if (modo === 'ron') m[t]++;
      return {
        g: j, tessera: t, da: modo === 'ron' ? da : null, mano: m,
        combinazioni: p.combinazioni.map(copiaMeld), fiori: p.fiori.slice(),
        contesto: self.contesto(j, modo, t, { da: da, rubaKong: extra && extra.rubaKong })
      };
    });
    this._fine({ tipo: modo, vincitori: lista, da: modo === 'ron' ? da : null, rubaKong: (extra && extra.rubaKong) || null });
  };

  // ------------------------------------------------------------------ azioni legali
  P.inAttesa = function () {
    if (this.fase === 'azione') return [this.turno];
    if (this.fase === 'reazione') {
      var out = [];
      for (var k in this.reazione.abilitati) if (!this.reazione.risposte[k]) out.push(+k);
      return out;
    }
    return [];
  };

  P.azioni = function (g) {
    if (this.fase === 'azione' && g === this.turno) return this._azioniTurno(g);
    if (this.fase === 'reazione' && this.reazione.abilitati[g] && !this.reazione.risposte[g]) return this.reazione.abilitati[g].slice();
    return [];
  };

  P._chiuso = function (p) {
    for (var i = 0; i < p.combinazioni.length; i++) if (p.combinazioni[i].stato !== 'nascosto') return false;
    return true;
  };

  P._azioniTurno = function (g) {
    var p = this.g[g], o = this._o(g), r = this.regole, acts = [], t, i;
    var daPesca = this.origine === 'pesca' || this.origine === 'rimpiazzo';
    var tsumo = false;
    if (daPesca && this.puoVincere(g, 'tsumo', this.pescata)) { acts.push({ tipo: 'tsumo' }); tsumo = true; }
    if (this.puoVittoriaFiori(g)) acts.push({ tipo: 'fiori' });
    if (daPesca) {
      // nove tessere orfane
      if (r.pareggiAnticipati.indexOf('kyuushu') >= 0 && p.pesche === 1 && p.scarti.length === 0 && this.nChiamate === 0 && this.origine === 'pesca') {
        var k = 0;
        for (i = 0; i < 13; i++) if (p.mano[T.ORFANI[i]] > 0) k++;
        if (k >= 9) acts.push({ tipo: 'pareggio' });
      }
      // kong
      if (this.p <= this.e && !(r.limiteKong && this.nKong >= r.limiteKong)) {
        for (t = 0; t < 34; t++) {
          if (p.mano[t] === 4 && (!p.riichi || this._kongDopoRiichiOk(g, t))) acts.push({ tipo: 'kongNascosto', t: t });
        }
        if (!p.riichi) {
          for (i = 0; i < p.combinazioni.length; i++) {
            var m = p.combinazioni[i];
            if (m.tipo === 'pung' && p.mano[m.t] >= 1) acts.push({ tipo: 'kongAggiunto', t: m.t });
          }
        }
      }
      // riichi
      if (r.riichi && !p.riichi && this._chiuso(p) && this.viveRimaste() >= r.riichiMuroMin && p.punti >= r.riichiPuntiMin
          && M.shanten(p.mano, o) <= 0) {
        for (t = 0; t < 34; t++) {
          if (p.mano[t] === 0) continue;
          p.mano[t]--;
          var pronta = M.attese(p.mano, o).length > 0;
          p.mano[t]++;
          if (pronta) acts.push({ tipo: 'riichi', t: t });
        }
      }
    }
    // scarto
    if (p.riichi) {
      if (this.pescata >= 0 && p.mano[this.pescata] > 0) acts.push({ tipo: 'scarta', t: this.pescata });
    } else {
      for (t = 0; t < 34; t++) {
        if (p.mano[t] > 0 && !(this.vietati && this.vietati.indexOf(t) >= 0)) acts.push({ tipo: 'scarta', t: t });
      }
    }
    return acts;
  };

  /**
   * Hong Kong, V18 (ricerca/hongkong.md 4.8): vittoria immediata con 7 o 8 fiori/stagioni, pagata come autopesca.
   * Disponibile nella fase d'azione del proprio turno (anche subito, per i fiori arrivati nei rimpiazzi iniziali).
   * Chi la rifiuta (fa qualunque altra azione) non puo' piu' dichiarare con quel numero di fiori: solo se ne arriva uno in piu'.
   */
  P.puoVittoriaFiori = function (g) {
    var r = this.regole, p = this.g[g];
    if (!r.vittoriaFiori || this.fase !== 'azione' || g !== this.turno) return false;
    var n = p.fiori.length;
    if (n < (r.vittoriaFioriMin || 7) || n <= p.fioriRifiutati) return false;
    if (r.puoVittoriaFiori && !r.puoVittoriaFiori(this, g)) return false;
    return true;
  };

  // Kong nascosto dopo il riichi: solo con la tessera appena pescata, senza cambiare le attese ne' le letture.
  P._kongDopoRiichiOk = function (g, t) {
    var p = this.g[g], o = this._o(g);
    if (t !== this.pescata || p.mano[t] !== 4) return false;
    p.mano[t]--;                                     // la mano prima della pescata (13)
    var w0 = M.attese(p.mano, o), ok = w0.length > 0, i;
    if (ok) {
      // ogni lettura di (mano + attesa) deve contenere il tris di t
      for (i = 0; i < w0.length && ok; i++) {
        p.mano[w0[i]]++;
        var ds = M.scomponi(p.mano, o);
        p.mano[w0[i]]--;
        var base = ds.filter(function (d) { return d.forma === 'base'; });
        if (!base.length) ok = false;
        for (var q = 0; q < base.length && ok; q++) {
          var ha = false;
          for (var s = 0; s < base[q].combinazioni.length; s++) if (base[q].combinazioni[s].tipo === 'pung' && base[q].combinazioni[s].t === t) ha = true;
          if (!ha) ok = false;
        }
      }
    }
    p.mano[t]++;
    if (!ok) return false;
    // le attese dopo il kong devono essere le stesse
    p.mano[t] -= 4;
    var o2 = M.opzioni({ profilo: this.regole.profilo, scoperte: p.combinazioni.length + 1 });
    var w1 = M.attese(p.mano, o2);
    p.mano[t] += 4;
    return JSON.stringify(w0) === JSON.stringify(w1);
  };

  // ------------------------------------------------------------------ eseguire un'azione
  P.agisci = function (g, a) {
    if (this.fase === 'fine' || this.fase === 'inizio') throw new Error('La mano e\' finita');
    var legali = this.azioni(g), ok = false, i;
    for (i = 0; i < legali.length; i++) if (uguali(legali[i], a)) { ok = true; break; }
    if (!ok) throw new Error('Azione non valida per il giocatore ' + g + ': ' + JSON.stringify(a));
    var n0 = this.log.length;
    if (this.fase === 'azione') this._faiTurno(g, a);
    else this._rispondi(g, a);
    return this.log.slice(n0);
  };

  P._faiTurno = function (g, a) {
    var p = this.g[g];
    // chi ha 7/8 fiori e fa altro rifiuta la vittoria dei fiori (non si torna indietro, 4.8)
    if (a.tipo !== 'fiori' && a.tipo !== 'tsumo' && this.regole.vittoriaFiori && p.fiori.length >= (this.regole.vittoriaFioriMin || 7)) p.fioriRifiutati = p.fiori.length;
    switch (a.tipo) {
      case 'fiori': this._vinciFiori(g); break;
      case 'scarta': this._scarta(g, a.t, false); break;
      case 'riichi': this._scarta(g, a.t, true); break;
      case 'tsumo': this._vinci([g], 'tsumo', this.pescata, null); break;
      case 'pareggio': this._pareggioAnticipato('kyuushu', { giocatore: g }); break;
      case 'kongNascosto': this._dichiaraKong(g, a.t, 'nascosto'); break;
      case 'kongAggiunto': this._dichiaraKong(g, a.t, 'aggiunto'); break;
      default: throw new Error('Azione sconosciuta: ' + a.tipo);
    }
  };

  // Vittoria con i fiori: risultato di tipo 'fiori' (pagata come tsumo, vedi MJ.punti.hongkong.risolvi); nessuna tessera vincente.
  P._vinciFiori = function (g) {
    var p = this.g[g], n = p.fiori.length;
    this._ev({ e: 'vittoriaFiori', g: g, n: n });
    this._fine({
      tipo: 'fiori', fiori: n, da: null, rubaKong: null,
      vincitori: [{
        g: g, tessera: -1, da: null, mano: new Int8Array(p.mano), combinazioni: p.combinazioni.map(copiaMeld), fiori: p.fiori.slice(),
        contesto: this.contesto(g, 'tsumo', -1)
      }]
    });
  };

  P._scarta = function (g, t, riichi) {
    var p = this.g[g];
    p.mano[t]--;
    var tsumogiri = (t === this.pescata) && this.origine !== 'chiamata';
    p.scarti.push({ t: t, chiamata: false, riichi: !!riichi, tsumogiri: tsumogiri });
    if (riichi) {
      p.riichi = { turno: p.scarti.length, ippatsu: true, doppio: this.nChiamate === 0 && p.scarti.length === 1, stabilito: false };
    } else if (p.riichi) p.riichi.ippatsu = false;
    this.nScarti++;
    if (this.nChiamate === 0 && this.primiScarti.length < 4) this.primiScarti.push(t);
    this.scarto = { t: t, g: g, idx: p.scarti.length - 1 };
    this.pescata = -1; this.vietati = null;
    this._ev({ e: 'scarta', g: g, t: t, riichi: !!riichi, tsumogiri: tsumogiri });
    while (this.kandoraPendenti > 0) { this.kandoraPendenti--; this._rivelaDora(); }
    this._apriReazione('scarto', t, g);
  };

  // ------------------------------------------------------------------ reazioni
  P._apriReazione = function (tipo, t, da) {
    var abil = {}, any = false, j;
    for (j = 0; j < 4; j++) {
      if (j === da) continue;
      var op = this._opzioniReazione(j, tipo, t, da);
      if (op.length) { op.push({ tipo: 'passa' }); abil[j] = op; any = true; }
    }
    this.reazione = { tipo: tipo, t: t, da: da, abilitati: abil, risposte: {} };
    this.fase = 'reazione';
    if (!any) this._risolvi();
  };

  // Chow disponibili per il giocatore j sulla tessera t.
  P._chowPossibili = function (j, t) {
    var out = [];
    if (t >= 27) return out;
    var m = this.g[j].mano, n = t % 9;
    function ok(a, b) { return m[a] > 0 && m[b] > 0; }
    if (n >= 2 && ok(t - 2, t - 1)) out.push([t - 2, t - 1]);
    if (n >= 1 && n <= 7 && ok(t - 1, t + 1)) out.push([t - 1, t + 1]);
    if (n <= 6 && ok(t + 1, t + 2)) out.push([t + 1, t + 2]);
    return out;
  };

  // Tessere che non si possono scartare dopo una chiamata (kuikae).
  P._vietatiDopo = function (tipo, t, a, b) {
    if (!this.regole.kuikae) return [];
    var v = [t];
    if (tipo === 'chow') {
      var n = t % 9;
      if (t < a && t < b && n <= 5) v.push(t + 3);       // la tessera chiamata e' la piu' bassa
      else if (t > a && t > b && n >= 3) v.push(t - 3);   // la piu' alta
    }
    return v;
  };

  // Dopo la chiamata resta almeno una tessera scartabile?
  P._restaScarto = function (j, usate, vietati) {
    var m = this.g[j].mano, i, v;
    for (i = 0; i < usate.length; i++) m[usate[i]]--;
    var ok = false;
    for (var t = 0; t < 34 && !ok; t++) if (m[t] > 0 && (vietati.indexOf(t) < 0)) ok = true;
    for (i = 0; i < usate.length; i++) m[usate[i]]++;
    return ok;
  };

  P._opzioniReazione = function (j, tipo, t, da) {
    var p = this.g[j], r = this.regole, out = [];
    if (this._puoRonRea(j, t, tipo, da)) out.push({ tipo: 'ron' });
    if (tipo !== 'scarto') return out;
    if (p.riichi) return out;
    if (r.ultimoScartoSoloVittoria && this.p > this.e) return out;
    var cnt = p.mano[t];
    var acqua = r.furiten === 'acquaPassata' && r.acquaPassataPung !== false && p.acqua.pung[t];
    if (cnt >= 2 && !acqua) {
      var vp = this._vietatiDopo('pung', t);
      if (this._restaScarto(j, [t, t], vp)) out.push({ tipo: 'pung' });
    }
    if (cnt >= 3 && !acqua && this.p <= this.e && !(r.limiteKong && this.nKong >= r.limiteKong)) out.push({ tipo: 'kong' });
    if (r.chow === 'qualsiasi' || (r.chow === 'precedente' && j === (da + 1) % 4)) {
      var ch = this._chowPossibili(j, t);
      for (var i = 0; i < ch.length; i++) {
        var vc = this._vietatiDopo('chow', t, ch[i][0], ch[i][1]);
        if (this._restaScarto(j, ch[i], vc)) out.push({ tipo: 'chow', con: ch[i] });
      }
    }
    return out;
  };

  P._puoRonRea = function (j, t, tipo, da) {
    var rb = null;
    if (tipo === 'kongAggiunto') rb = 'aggiunto';
    else if (tipo === 'kongNascosto') {
      if (this.regole.kongNascostoRubabile !== 'orfani') return false;
      rb = 'nascosto';
    }
    return this.puoVincere(j, 'ron', t, { da: da, rubaKong: rb });
  };

  P._rispondi = function (g, a) {
    this.reazione.risposte[g] = a;
    for (var k in this.reazione.abilitati) if (!this.reazione.risposte[k]) return;
    this._risolvi();
  };

  /** Fa passare tutti quelli che non hanno ancora risposto (per esempio a tempo scaduto) e risolve la reazione. */
  P.chiudiReazione = function () {
    if (this.fase !== 'reazione') return;
    for (var k in this.reazione.abilitati) if (!this.reazione.risposte[k]) this.reazione.risposte[k] = { tipo: 'passa' };
    this._risolvi();
  };

  P._risolvi = function () {
    var r = this.reazione, self = this, k;
    var tipo = r.tipo, t = r.t, da = r.da;
    var rons = [], claims = [];
    for (k in r.risposte) {
      var a = r.risposte[k];
      if (a.tipo === 'ron') rons.push(+k);
      else if (a.tipo !== 'passa') claims.push({ g: +k, a: a });
    }
    rons.sort(function (x, y) { return distanza(da, x) - distanza(da, y); });
    if (rons.length) {
      var rb = tipo === 'kongAggiunto' ? 'aggiunto' : (tipo === 'kongNascosto' ? 'nascosto' : null);
      if (this.regole.vittorieMultiple === 'primo') rons = [rons[0]];
      else if (rons.length === 3 && this.regole.triploRonPareggio && this.regole.pareggiAnticipati.indexOf('sanchahou') >= 0) {
        this._pareggioAnticipato('sanchahou', { giocatori: rons });
        return;
      }
      this._vinci(rons, 'ron', t, da, { rubaKong: rb });
      return;
    }
    // nessun ron: chi poteva e non l'ha fatto subisce furiten / acqua passata
    var rg = this.regole;
    for (k in r.abilitati) {
      var j = +k, p = this.g[j], eraRon = false;
      for (var i = 0; i < r.abilitati[k].length; i++) if (r.abilitati[k][i].tipo === 'ron') eraRon = true;
      var rsp = r.risposte[k];
      if (eraRon && rsp.tipo !== 'ron') {
        if (rg.furiten === 'riichi') { if (p.riichi) p.furitenRiichi = true; else p.furitenTemp = true; }
        else if (rg.furiten === 'acquaPassata') {
          p.acqua.vitt = true;
          var ctx = this.contesto(j, 'ron', t, { da: da, rubaKong: tipo === 'kongAggiunto' ? 'aggiunto' : (tipo === 'kongNascosto' ? 'nascosto' : null) });
          p.acqua.val = rg.valoreVittoria ? rg.valoreVittoria(this, j, ctx) : 0;
        }
      }
      if (rg.furiten === 'acquaPassata' && rg.acquaPassataPung !== false && rsp.tipo === 'passa') {
        for (var q = 0; q < r.abilitati[k].length; q++) {
          var op = r.abilitati[k][q];
          if (op.tipo === 'pung' || op.tipo === 'kong') p.acqua.pung[t] = true;
        }
      }
    }

    if (tipo === 'kongAggiunto' || tipo === 'kongNascosto') {
      var pe = this.pendente;
      this.reazione = null;
      this._completaKong(pe.g, pe.t, pe.tipo);
      return;
    }

    // scarto senza vittorie
    this.reazione = null;
    var dp = this.g[da];
    if (dp.riichi && dp.scarti[dp.scarti.length - 1].riichi && !dp.riichi.stabilito) {
      dp.riichi.stabilito = true; this.nRiichi++;
      this._ev({ e: 'riichiStabilito', g: da });
    }
    var anticip = this.regole.pareggiAnticipati;
    if (anticip.indexOf('suufon') >= 0 && this.primiScarti.length === 4 && this.nScarti === 4 && this.nChiamate === 0
        && T.isVento(this.primiScarti[0]) && this.primiScarti.every(function (x) { return x === self.primiScarti[0]; })) {
      this._pareggioAnticipato('suufon'); return;
    }
    if (anticip.indexOf('suucha') >= 0 && this.nRiichi === 4) { this._pareggioAnticipato('suucha'); return; }
    if (anticip.indexOf('suukaikan') >= 0 && this.suukaikan) { this._pareggioAnticipato('suukaikan'); return; }

    // chiamate: pung/kong prima del chow
    var best = null;
    for (var c = 0; c < claims.length; c++) {
      var pr = claims[c].a.tipo === 'chow' ? 1 : 2;
      if (!best || pr > best.pr) best = { pr: pr, g: claims[c].g, a: claims[c].a };
    }
    if (best) { this._eseguiChiamata(best.g, best.a, t, da); return; }
    this._iniziaTurno((da + 1) % 4, 'pesca');
  };

  // ------------------------------------------------------------------ chiamate sullo scarto
  P._chiamataFatta = function () {
    this.nChiamate++;
    for (var j = 0; j < 4; j++) if (this.g[j].riichi) this.g[j].riichi.ippatsu = false;
  };

  P._eseguiChiamata = function (j, a, t, da) {
    var p = this.g[j], dp = this.g[da], k;
    dp.scarti[dp.scarti.length - 1].chiamata = true;
    p.furitenTemp = false;
    this._chiamataFatta();
    var m = { stato: 'scoperto', da: relativo(j, da), presa: t, daG: da, ordine: this.nChiamate };
    if (a.tipo === 'pung') {
      p.mano[t] -= 2; m.tipo = 'pung'; m.t = t;
      p.combinazioni.push(m);
      this.turno = j; this.origine = 'chiamata'; this.pescata = -1;
      this.vietati = this._vietatiDopo('pung', t);
      this.fase = 'azione';
      this._ev({ e: 'pung', g: j, t: t, da: da });
    } else if (a.tipo === 'chow') {
      p.mano[a.con[0]]--; p.mano[a.con[1]]--;
      m.tipo = 'chow'; m.t = Math.min(t, a.con[0], a.con[1]);
      p.combinazioni.push(m);
      this.turno = j; this.origine = 'chiamata'; this.pescata = -1;
      this.vietati = this._vietatiDopo('chow', t, a.con[0], a.con[1]);
      this.fase = 'azione';
      this._ev({ e: 'chow', g: j, t: t, da: da, con: a.con });
    } else if (a.tipo === 'kong') {
      p.mano[t] -= 3; m.tipo = 'kong'; m.t = t;
      p.combinazioni.push(m);
      this._ev({ e: 'kongScoperto', g: j, t: t, da: da });
      this._dopoKong(j, 'scoperto');
    }
  };

  // ------------------------------------------------------------------ kong nel proprio turno
  P._dichiaraKong = function (g, t, tipo) {
    this.pendente = { g: g, t: t, tipo: tipo };
    this._ev({ e: 'dichiaraKong', g: g, t: t, tipo: tipo });
    this._apriReazione(tipo === 'aggiunto' ? 'kongAggiunto' : 'kongNascosto', t, g);
  };

  P._completaKong = function (g, t, tipo) {
    var p = this.g[g], i;
    this._chiamataFatta();
    if (tipo === 'aggiunto') {
      for (i = 0; i < p.combinazioni.length; i++) {
        var m = p.combinazioni[i];
        if (m.tipo === 'pung' && m.t === t) { m.tipo = 'kong'; m.stato = 'aggiunto'; break; }
      }
      p.mano[t]--;
    } else {
      p.mano[t] -= 4;
      p.combinazioni.push({ tipo: 'kong', t: t, stato: 'nascosto', da: null, presa: null, daG: null, ordine: this.nChiamate });
    }
    this._ev({ e: 'kong', g: g, t: t, tipo: tipo });
    this.pendente = null;
    this._dopoKong(g, tipo);
  };

  // Comune a tutti i kong: conteggio, kandora, rimpiazzo, il giocatore continua il turno.
  P._dopoKong = function (g, tipo) {
    var p = this.g[g], r = this.regole;
    this.nKong++; this.kongDa.push(g);
    if (this.nKong === 4) {
      var diversi = this.kongDa.some(function (x) { return x !== g; });
      if (diversi) this.suukaikan = true;
    }
    if (r.dora) {
      if (r.kandora === 'subito' || tipo === 'nascosto') this._rivelaDora();
      else this.kandoraPendenti++;
    }
    var t = this._rimpiazzo(), viaFiore = false;
    this._ev({ e: 'rimpiazzoKong', g: g, t: t });
    while (T.isFiore(t)) {
      p.fiori.push(t); viaFiore = true;
      this._ev({ e: 'fiore', g: g, t: t });
      if (this.p > this.e) { this._pareggioMuro('fiore senza rimpiazzo'); return; }
      t = this._rimpiazzo();
      this._ev({ e: 'rimpiazzoFiore', g: g, t: t });
    }
    p.mano[t]++;
    this.turno = g; this.pescata = t; this.origine = 'rimpiazzo'; this.vietati = null;
    this.flag = { rimpiazzoKong: true, rimpiazzoFiore: false, ultimaPesca: false };
    this.fase = 'azione';
  };

  // ------------------------------------------------------------------ informazioni per chi gioca / disegna
  /** Contatori delle tessere viste da g fuori dalla sua mano nascosta (scarti non chiamati, combinazioni di tutti, indicatori dora). */
  P.visibili = function (g) {
    var v = new Int8Array(34), j, i, s;
    for (j = 0; j < 4; j++) {
      var p = this.g[j];
      for (s = 0; s < p.scarti.length; s++) if (!p.scarti[s].chiamata) v[p.scarti[s].t]++;
      for (i = 0; i < p.combinazioni.length; i++) {
        var ts = M.tessereDi(p.combinazioni[i]);
        for (s = 0; s < ts.length; s++) v[ts[s]]++;
      }
    }
    for (i = 0; i < this.doraInd.length; i++) v[this.doraInd[i]]++;
    return v;
  };

  /** Attese del giocatore j (mano di 13-3k tessere nascoste, fuori dal suo turno). */
  P.attese = function (j) { return M.attese(this.g[j].mano, this._o(j)); };

  // ------------------------------------------------------------------ controlli di coerenza (per le prove)
  /** Elenco di errori di coerenza dello stato (vuoto = tutto a posto): conteggi delle tessere e delle mani. */
  P.controlla = function () {
    if (this.fase === 'fine' || this.fase === 'inizio') return this._controllaTessere();
    var err = this._controllaTessere(), j;
    for (j = 0; j < 4; j++) {
      var p = this.g[j], n = 0, t;
      for (t = 0; t < 34; t++) { n += p.mano[t]; if (p.mano[t] < 0) err.push('contatore negativo g' + j); }
      var att = 13 - 3 * p.combinazioni.length;
      if (this.fase === 'azione' && this.turno === j) att++;
      if (this.fase === 'reazione' && this.pendente && this.pendente.g === j) att++;
      if (n !== att) err.push('g' + j + ': ' + n + ' tessere nascoste invece di ' + att + ' (fase ' + this.fase + ')');
    }
    return err;
  };

  P._controllaTessere = function () {
    var err = [], c = new Int8Array(42), t, i, j, s;
    for (j = 0; j < 4; j++) {
      var p = this.g[j];
      for (t = 0; t < 34; t++) c[t] += p.mano[t];
      for (i = 0; i < p.combinazioni.length; i++) {
        var ts = M.tessereDi(p.combinazioni[i]);
        for (s = 0; s < ts.length; s++) c[ts[s]]++;
      }
      for (i = 0; i < p.scarti.length; i++) if (!p.scarti[i].chiamata) c[p.scarti[i].t]++;
      for (i = 0; i < p.fiori.length; i++) c[p.fiori[i]]++;
    }
    for (i = this.p; i <= this.e; i++) c[this.muro[i]]++;
    if (this.regole.muroMorto) {
      for (i = this.nRimpiazzi; i < this.morto.length; i++) c[this.morto[i]]++;
      for (i = 0; i < this.nRimpiazzi; i++) c[this.muro[this.e + 1 + i]]++;
    }
    var ref = T.contatori(this.regole.tessere === 144 ? T.set144() : T.set136(), 42);
    // durante la chiamata di un kong rubabile la tessera e' ancora in mano: nessuna eccezione da fare
    for (t = 0; t < 42; t++) if (c[t] !== ref[t]) err.push('tessera ' + T.str(t) + ': ' + c[t] + ' invece di ' + ref[t]);
    return err;
  };

  MJ.tavolo = {
    REGOLE: REGOLE, regole: regole, rng: rng, mescola: mescola,
    nuovo: function (reg, opz) { return new Tavolo(reg, opz); },
    Tavolo: Tavolo
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
