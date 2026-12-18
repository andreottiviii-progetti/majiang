/* Majiang - partita di Hong Kong: rotazione del mazziere, giri, punti tra una mano e l'altra, registro.
 *
 * Definisce solo MJ.partita.hongkong. Richiede punti-hongkong.js (e tavolo.js se si usa registraTavolo).
 * La partita e' un oggetto semplice (si puo' salvare con JSON.stringify): le funzioni lo modificano.
 *
 *   nuova({giocatori:[4 nomi], opzioni, mazziere})   partita nuova
 *   parametriTavolo(p)       {mazziere, ventoPrevalente, punti} da dare a MJ.tavolo.nuovo(...)
 *   regolePerTavolo(p)       regole del motore con i ganci dei punteggi
 *   registraTavolo(p, t)     chiude la mano dal tavolo finito (t.risultato), ritorna il record
 *   registraManuale(p, e)    chiude la mano dal contapunti, e = {tipo:'tsumo'|'ron'|'rob'|'nulla'|'falsa'|'annullata',
 *                            vincitori:[{g, faan}] (o {g, limite:true}), da, responsabile:{g}, giocatoreFalso}
 *   annullaUltima(p)         toglie l'ultima mano del registro
 *   stato(p)                 {giro, ventoPrevalente, manoNelGiro, mazziere, ripetizioni, finita...}
 *   classifica(p)            giocatori in ordine di punti
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  MJ.partita = MJ.partita || {};
  var P = function () { return MJ.punti.hongkong; };
  var VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];

  function opz(p) { return P().opzioni(p.opz); }

  function nuova(cfg) {
    cfg = cfg || {};
    var o = P().opzioni(cfg.opzioni);
    var plain = JSON.parse(JSON.stringify(o)); delete plain._pronto;
    var m = cfg.mazziere | 0;
    return {
      versione: 1, opz: plain,
      giocatori: (cfg.giocatori || ['Giocatore 1', 'Giocatore 2', 'Giocatore 3', 'Giocatore 4']).slice(0, 4),
      mazziereIniziale: m, mazziere: m, passaggi: 0, ventoPrevalente: 0, ripetizioni: 0,
      mani: 0, punti: [o.puntiIniziali, o.puntiIniziali, o.puntiIniziali, o.puntiIniziali],
      registro: [], storia: [], finita: false
    };
  }

  function parametriTavolo(p) { return { mazziere: p.mazziere, ventoPrevalente: p.ventoPrevalente, punti: p.punti.slice() }; }
  function regolePerTavolo(p) { return P().regolePerTavolo(opz(p)); }

  function stato(p) {
    var o = opz(p);
    return {
      giro: VENTI[p.ventoPrevalente], ventoPrevalente: p.ventoPrevalente,
      manoNelGiro: (p.passaggi % 4) + 1, numeroMano: p.mani + 1, mazziere: p.mazziere,
      nomeMazziere: p.giocatori[p.mazziere], ripetizioni: p.ripetizioni,
      giriTotali: o.giri, finita: p.finita,
      ventiPosto: [0, 1, 2, 3].map(function (g) { return VENTI[(g - p.mazziere + 4) % 4]; })
    };
  }

  function snapshot(p) { var c = {}; for (var k in p) if (k !== 'storia') c[k] = p[k]; return JSON.stringify(c); }

  function passaMazziere(p, o) {
    p.mazziere = (p.mazziere + 1) % 4; p.passaggi++; p.ripetizioni = 0;
    p.ventoPrevalente = Math.floor(p.passaggi / 4) % 4;
    if (p.passaggi >= 4 * o.giri) p.finita = true;
  }

  /** Chiude una mano: aggiorna punti, mazziere, giro e registro. Ritorna il record o {errore}. */
  function chiudi(p, e) {
    var o = opz(p);
    if (p.finita) return { errore: 'La partita e\' finita.' };
    var delta = [0, 0, 0, 0], dettaglio = null, tipo = e.tipo, vincitori = [];
    if (tipo === 'tsumo' || tipo === 'ron' || tipo === 'rob') {
      if (!e.vincitori || !e.vincitori.length) return { errore: 'Manca il vincitore.' };
      if ((tipo === 'ron' || tipo === 'rob') && (e.da === undefined || e.da === null)) return { errore: 'Manca chi ha scartato (o fatto il kong).' };
      for (var i = 0; i < e.vincitori.length; i++) {
        var w = e.vincitori[i], faan = w.limite ? o.tetto : Math.min(w.faan, o.tetto);
        if (!w.limite && !(faan >= o.minimo)) return { errore: 'Meno di ' + o.minimo + ' faan: la vittoria non e\' valida.' };
        if (tipo !== 'tsumo' && w.g === e.da) return { errore: 'Il vincitore non puo\' essere chi ha scartato.' };
        vincitori.push({ g: w.g, faan: faan });
      }
      dettaglio = P().pagamenti({ tipo: tipo, vincitori: vincitori, da: e.da, responsabile: e.responsabile || null }, o);
      delta = dettaglio.delta;
    } else if (tipo === 'falsa') {
      if (e.giocatoreFalso === undefined) return { errore: 'Manca chi ha sbagliato.' };
      dettaglio = P().penalitaFalsa(e.giocatoreFalso, o); delta = dettaglio.delta;
    } else if (tipo !== 'nulla' && tipo !== 'annullata') return { errore: 'Esito sconosciuto: ' + tipo };

    p.storia.push(snapshot(p));
    var rec = {
      n: p.mani + 1, giro: VENTI[p.ventoPrevalente], manoNelGiro: (p.passaggi % 4) + 1, mazziere: p.mazziere, ripetizione: p.ripetizioni,
      tipo: tipo, vincitori: vincitori, da: e.da === undefined ? null : e.da,
      responsabile: e.responsabile || null, giocatoreFalso: e.giocatoreFalso === undefined ? null : e.giocatoreFalso,
      delta: delta, testo: e.testo || null
    };
    for (var g = 0; g < 4; g++) p.punti[g] += delta[g];
    p.registro.push(rec);

    // rotazione del mazziere
    if (tipo === 'tsumo' || tipo === 'ron' || tipo === 'rob') {
      p.mani++;
      if (vincitori.some(function (w) { return w.g === p.mazziere; })) p.ripetizioni++;
      else passaMazziere(p, o);
    } else if (tipo === 'nulla') {
      p.mani++;
      if (o.mazziereNulla === 'resta') p.ripetizioni++; else passaMazziere(p, o);
    }
    // 'falsa' e 'annullata': la mano si rifa' con lo stesso mazziere (non conta come mano giocata)
    rec.dopo = { mazziere: p.mazziere, giro: VENTI[p.ventoPrevalente], finita: p.finita };
    return rec;
  }

  function registraManuale(p, e) { return chiudi(p, e); }

  /** Chiude la mano dal tavolo finito del motore (t.fase === 'fine'). */
  function registraTavolo(p, t) {
    var o = opz(p), r = P().risolvi(t, o, p.giocatori), ris = t.risultato;
    if (r.nulla) return chiudi(p, { tipo: 'nulla', testo: r.testo });
    var tipo = r.tipoPagamento;
    var vinc = r.vincitori.map(function (w) { return { g: w.g, faan: w.faan, limite: w.calcolo.limite }; });
    var e = { tipo: tipo, vincitori: vinc, da: ris.da, responsabile: r.vincitori[0].responsabile, testo: r.testo };
    var rec = chiudi(p, e);
    if (rec && !rec.errore) rec.calcoli = r.vincitori.map(function (w) { return { g: w.g, voci: w.calcolo.voci.map(function (v) { return v.id + ':' + v.faan; }), faan: w.faan }; });
    return rec;
  }

  function annullaUltima(p) {
    if (!p.storia.length) return false;
    var s = JSON.parse(p.storia.pop()), st = p.storia, k;
    for (k in p) delete p[k];
    for (k in s) p[k] = s[k];
    p.storia = st;
    return true;
  }

  function classifica(p) {
    var l = p.giocatori.map(function (n, g) { return { g: g, nome: n, punti: p.punti[g] }; });
    l.sort(function (a, b) { return (b.punti - a.punti) || (a.g - b.g); });
    l.forEach(function (x, i) { x.posizione = (i > 0 && l[i - 1].punti === x.punti) ? l[i - 1].posizione : i + 1; });
    return l;
  }

  MJ.partita.hongkong = {
    nuova: nuova, parametriTavolo: parametriTavolo, regolePerTavolo: regolePerTavolo, stato: stato,
    registraTavolo: registraTavolo, registraManuale: registraManuale, annullaUltima: annullaUltima, classifica: classifica
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
