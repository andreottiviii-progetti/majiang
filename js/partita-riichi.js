/* Majiang - partita di riichi: dalla mano ai punti della partita.
 *
 * Tiene il conto di: mazziere e sua rotazione, giro (Est/Sud/Ovest) e numero della mano, honba (ripetizioni),
 * bastoncini di riichi sul tavolo, punti dei quattro giocatori, fine della partita (ultima mano, stop del mazziere,
 * fallimento, prolungamento a Ovest), classifica e punteggio finale (uma e oka). Regole: ricerca/riichi.md 2.3, 2.4, 2.7, 5.
 *
 * I giocatori restano seduti al loro posto (indici 0-3): cambia solo chi e' mazziere. Il mazziere e' (mazziereIniziale + mano) % 4.
 *
 * Script classico: definisce solo MJ.partita.riichi. Richiede punti-riichi.js (e tavolo.js per nuovoTavolo / chiudiMano).
 *
 * INTERFACCIA
 *   var s = MJ.partita.riichi.nuova('online' | 'ema' | 'wrc', {mazziereIniziale:0, nomi:[...], partita:{...modifiche}, tavolo:{...}})
 *   var t = MJ.partita.riichi.nuovoTavolo(s, seme)          tavolo gia' pronto per la mano corrente
 *   ... si gioca col tavolo ...
 *   var d = MJ.partita.riichi.chiudiMano(s, t)              applica t.risultato: aggiorna s e ritorna il dettaglio
 *   d = {tipo, delta:[4], punti:[4], vincitori:[{g, valutazione, incasso}], pagamenti:[{da, a, importo, motivo}],
 *        ripete, honba, mazziere, finita, motivoFine, finale, testo:[...]}
 *   MJ.partita.riichi.applica(s, esito)                     lo stesso partendo da un esito scritto a mano (contapunti sul set vero):
 *        esito = {tipo:'tsumo'|'ron'|'pareggioMuro'|'pareggioAnticipato', vincitori:[{g, valutazione, combinazioni?, responsabile?}],
 *                 da, riichi:[g...], tenpai:[4 bool], nagashi:[4 bool]}
 *   MJ.partita.riichi.etichetta(s) "Est 1, 2 honba";  classifica(s);  controllaSomma(s)
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  MJ.partita = MJ.partita || {};
  var VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];

  function PR() { return MJ.punti.riichi; }
  function copia(o) { var r = {}; for (var k in o) r[k] = (o[k] instanceof Array) ? o[k].slice() : o[k]; return r; }
  function fmt(n) { return PR().formatta(n); }

  // ------------------------------------------------------------------ partita
  function nuova(preset, opz) {
    opz = opz || {};
    var p = PR().PRESET[preset || 'online'];
    if (!p) throw new Error('Preset sconosciuto: ' + preset);
    var part = copia(p.partita);
    if (opz.partita) for (var k in opz.partita) part[k] = opz.partita[k];
    var inizio = opz.mazziereIniziale | 0;
    return {
      preset: p.nome,
      opz: part,
      opzTavolo: opz.tavolo || null,
      puntiRegole: PR().regolePunti(p.punti, opz.punti),
      nomi: opz.nomi || ['Giocatore 1', 'Giocatore 2', 'Giocatore 3', 'Giocatore 4'],
      mazziereIniziale: inizio,
      kyoku: 0,                           // mano numero (0-based), senza contare le ripetizioni
      mazziere: inizio, giro: 0, numero: 1,
      honba: 0, bastoncini: 0,
      punti: [part.puntiIniziali, part.puntiIniziali, part.puntiIniziali, part.puntiIniziali],
      storia: [], finita: false, motivoFine: null, finale: null
    };
  }

  function posiziona(s) {
    s.giro = (s.kyoku / 4) | 0; s.numero = (s.kyoku % 4) + 1;
    s.mazziere = (s.mazziereIniziale + s.kyoku) % 4;
  }

  function etichetta(s) {
    return VENTI[s.giro] + ' ' + s.numero + (s.honba ? ', ' + s.honba + ' honba' : '');
  }

  /** Regole per il tavolo della mano corrente (con i punteggi collegati). */
  function regoleTavolo(s) {
    var r = PR().regole(s.preset, s.opzTavolo);
    r.punti = copia(s.puntiRegole);
    var h = PR().collega(s.puntiRegole);
    r.puoVincere = h.puoVincere; r.valoreVittoria = h.valoreVittoria;
    r.puntiIniziali = s.opz.puntiIniziali;
    return r;
  }

  function nuovoTavolo(s, seme) {
    return MJ.tavolo.nuovo(regoleTavolo(s), { seme: seme, mazziere: s.mazziere, ventoPrevalente: s.giro, punti: s.punti.slice() });
  }

  // ------------------------------------------------------------------ classifica e punteggio finale
  function distPosto(s, g) { return (g - s.mazziereIniziale + 4) % 4; }

  /** Classifica per punti; a pari punti sopra chi era piu' vicino al primo mazziere ('posto') oppure pari merito ('dividi'). */
  function classifica(s, punti) {
    punti = punti || s.punti;
    var ord = [0, 1, 2, 3].sort(function (a, b) { return (punti[b] - punti[a]) || (distPosto(s, a) - distPosto(s, b)); });
    var out = [], i;
    for (i = 0; i < 4; i++) out.push({ g: ord[i], punti: punti[ord[i]], posto: i + 1 });
    if (s.opz.parita === 'dividi') {
      for (i = 0; i < 4; i++) {
        var j = i; while (j > 0 && out[j - 1].punti === out[i].punti) j--;
        out[i].posto = j + 1;
      }
    }
    return out;
  }

  function punteggioFinale(s) {
    var op = s.opz, punti = s.punti.slice();
    var cl0 = classifica(s, punti);
    // bastoncini rimasti sul tavolo: al primo (o divisi tra i pari merito del primo)
    if (op.bastonciniFine === 'primo' && s.bastoncini > 0) {
      var primi = cl0.filter(function (c) { return c.posto === 1; });
      if (op.parita === 'dividi') primi.forEach(function (c) { punti[c.g] += 1000 * s.bastoncini / primi.length; });
      else punti[cl0[0].g] += 1000 * s.bastoncini;
    }
    var cl = classifica(s, punti);
    var oka = op.oka === null || op.oka === undefined ? (op.ritorno - op.puntiIniziali) * 4 / 1000 : op.oka;
    var premi = op.uma.map(function (u, i) { return u + (i === 0 ? oka : 0); });
    var res = [];
    cl.forEach(function (c, idx) {
      // pari merito: media dei premi dei posti occupati dal gruppo
      var gruppo = cl.filter(function (x) { return x.posto === c.posto; });
      var somma = 0, base = c.posto - 1;
      for (var q = 0; q < gruppo.length; q++) somma += premi[base + q];
      var premio = somma / gruppo.length;
      var tot = Math.round(((c.punti - op.ritorno) / 1000 + premio) * 10) / 10;
      res.push({ g: c.g, posto: c.posto, punti: c.punti, punteggio: tot });
    });
    return res;
  }

  function controllaSomma(s) {
    var tot = 0; for (var i = 0; i < 4; i++) tot += s.punti[i];
    return tot + 1000 * s.bastoncini === 4 * s.opz.puntiIniziali;
  }

  // ------------------------------------------------------------------ applicare l'esito di una mano
  function distanza(da, a) { return (a - da + 4) % 4; }

  function applica(s, e) {
    if (s.finita) throw new Error('La partita e\' finita');
    var op = s.opz, R = s.puntiRegole, delta = [0, 0, 0, 0], pagamenti = [], testo = [], i;
    var k = s.kyoku, mazz = s.mazziere;
    var etichettaMano = etichetta(s);
    function paga(da, a, importo, motivo) {
      if (!importo) return;
      delta[da] -= importo; delta[a] += importo;
      pagamenti.push({ da: da, a: a, importo: importo, motivo: motivo });
    }
    var N = function (g) { return s.nomi[g]; };

    // bastoncini di riichi di questa mano
    (e.riichi || []).forEach(function (g) { delta[g] -= 1000; s.bastoncini++; });
    if ((e.riichi || []).length) testo.push('Riichi dichiarato da: ' + e.riichi.map(N).join(', ') + ' (1.000 punti ciascuno sul tavolo).');

    var ripete = false, vittoria = false, vincitori = [], i2;
    if (e.tipo === 'tsumo' || e.tipo === 'ron') {
      vittoria = true;
      var ws = e.vincitori.slice();
      if (e.tipo === 'ron') ws.sort(function (a, b) { return distanza(e.da, a.g) - distanza(e.da, b.g); });
      var bast = s.bastoncini;
      ws.forEach(function (w, idx) {
        var val = w.valutazione, p = val.pagamenti;
        var conHonba = (e.tipo === 'tsumo') || idx === 0 || op.honbaDoppioRon === 'tutti';
        var h = conHonba ? s.honba : 0;
        var resp = w.responsabile !== undefined ? w.responsabile : PR().responsabile(w, val, R);
        var parte = 0;
        if (resp && val.yakuman) {
          var nPao = 0;
          (val.yakumanDettaglio || []).forEach(function (y) { if (y.id === resp.yaku) nPao += y.yakuman; });
          parte = Math.min(nPao, val.yakuman) / val.yakuman;
        }
        var wMazz = w.g === mazz;
        var incasso = 0;
        if (e.tipo === 'tsumo') {
          var imp = {};
          for (i = 0; i < 4; i++) if (i !== w.g) imp[i] = wMazz ? p.tsumoAltri : (i === mazz ? p.tsumoMazziere : p.tsumoAltri);
          if (parte > 0 && resp.g !== w.g) {
            var A = resp.g, extra = 0;
            for (i = 0; i < 4; i++) {
              if (i === w.g || i === A) continue;
              var por = Math.round(imp[i] * parte / 100) * 100;
              imp[i] -= por; extra += por;
            }
            imp[A] += extra;
            // se tutto lo yakuman e' in responsabilita', il responsabile paga anche tutte le honba
            for (i = 0; i < 4; i++) {
              if (i === w.g) continue;
              var hh = (parte === 1) ? (i === A ? 3 * 100 * h : 0) : 100 * h;
              if (imp[i] + hh) paga(i, w.g, imp[i] + hh, i === A ? 'tsumo (responsabile)' : 'tsumo');
              incasso += imp[i] + hh;
            }
          } else {
            for (i = 0; i < 4; i++) {
              if (i === w.g) continue;
              paga(i, w.g, imp[i] + 100 * h, 'tsumo'); incasso += imp[i] + 100 * h;
            }
          }
        } else {
          var da = e.da;
          if (parte > 0 && resp.g !== da && resp.g !== w.g) {
            var P = Math.round(p.ron * parte / 100) * 100, meta = Math.round(P / 2 / 100) * 100;
            paga(resp.g, w.g, meta, 'ron (responsabile)'); incasso += meta;
            paga(da, w.g, p.ron - meta + 300 * h, 'ron'); incasso += p.ron - meta + 300 * h;
          } else {
            paga(da, w.g, p.ron + 300 * h, 'ron'); incasso += p.ron + 300 * h;
          }
        }
        vincitori.push({ g: w.g, valutazione: val, incasso: incasso, responsabile: parte > 0 ? resp : null });
        if (w.g === mazz) ripete = true;
      });
      // bastoncini sul tavolo
      var primo = ws[0].g;
      if (e.tipo === 'ron' && ws.length > 1 && op.bastonciniDoppioRon === 'propri') {
        var resto = bast;
        ws.forEach(function (w, idx) {
          if (idx > 0 && (e.riichi || []).indexOf(w.g) >= 0) { delta[w.g] += 1000; resto--; vincitori[idx].incasso += 1000; }
        });
        delta[primo] += 1000 * resto; vincitori[0].incasso += 1000 * resto;
      } else {
        delta[primo] += 1000 * bast; vincitori[0].incasso += 1000 * bast;
      }
      s.bastoncini = 0;
      // testo
      vincitori.forEach(function (v) {
        var vv = v.valutazione;
        testo.push(N(v.g) + ' vince per ' + (e.tipo === 'tsumo' ? 'tsumo' : 'ron su ' + N(e.da)) + ': ' + vv.han + ' han' + (vv.yakuman ? ' (yakuman)' : ', ' + vv.fu + ' fu') + (vv.limite ? ' - ' + vv.limite : '') + ', incassa ' + fmt(v.incasso) + '.');
        if (v.responsabile) testo.push(N(v.responsabile.g) + ' e\' responsabile (pao) per ' + v.responsabile.yaku + '.');
      });
    } else if (e.tipo === 'pareggioMuro') {
      var tenpai = e.tenpai || [false, false, false, false];
      var nagashi = op.nagashi ? (e.nagashi || [false, false, false, false]) : [false, false, false, false];
      var haNagashi = nagashi.some(Boolean);
      if (haNagashi) {
        for (i = 0; i < 4; i++) {
          if (!nagashi[i]) continue;
          testo.push(N(i) + ' ha il nagashi mangan (tutti scarti terminali/onori e mai chiamati).');
          for (var j = 0; j < 4; j++) {
            if (j === i) continue;
            paga(j, i, (i === mazz || j === mazz) ? 4000 : 2000, 'nagashi mangan');
          }
        }
      } else {
        var nt = tenpai.filter(Boolean).length;
        if (nt > 0 && nt < 4) {
          var ric = 3000 / nt, pag = 3000 / (4 - nt);
          for (i = 0; i < 4; i++) if (!tenpai[i]) for (i2 = 0; i2 < 4; i2++) if (tenpai[i2]) paga(i, i2, pag / nt, 'tenpai/noten');
          testo.push('Pareggio per fine muro: ' + nt + ' in tenpai, i noten pagano ' + fmt(pag) + ' ciascuno (' + fmt(ric) + ' a testa per chi e\' in tenpai).');
        } else testo.push('Pareggio per fine muro: ' + (nt === 0 ? 'nessuno in tenpai' : 'tutti in tenpai') + ', nessun pagamento.');
      }
      ripete = !!tenpai[mazz];
    } else if (e.tipo === 'pareggioAnticipato') {
      ripete = true;
      testo.push('Pareggio anticipato' + (e.motivo ? ' (' + e.motivo + ')' : '') + ': nessun pagamento, il mazziere resta.');
    } else throw new Error('Esito sconosciuto: ' + e.tipo);

    for (i = 0; i < 4; i++) s.punti[i] += delta[i];

    // dopo la mano: honba, mazziere
    var honbaPrima = s.honba;
    if (vittoria) s.honba = ripete ? s.honba + 1 : 0;
    else s.honba = s.honba + 1;
    var kPrima = k;
    var fine = controllaFine(s, kPrima, ripete);
    var d = {
      tipo: e.tipo, mano: etichettaMano, delta: delta, punti: s.punti.slice(), vincitori: vincitori, pagamenti: pagamenti,
      ripete: ripete, honbaPrima: honbaPrima, honba: s.honba, mazziereCambia: !ripete, testo: testo, finita: false, motivoFine: null, finale: null
    };
    if (fine) {
      s.finita = true; s.motivoFine = fine; s.finale = punteggioFinale(s);
      d.finita = true; d.motivoFine = fine; d.finale = s.finale;
      testo.push('La partita finisce: ' + motivoTesto(fine) + '.');
    } else {
      if (!ripete) s.kyoku++;
      posiziona(s);
      d.prossima = etichetta(s);
    }
    s.storia.push({ mano: etichettaMano, tipo: e.tipo, delta: delta.slice(), punti: s.punti.slice() });
    return d;
  }

  function motivoTesto(m) {
    return { tobi: 'un giocatore e\' sotto zero (tobi)', agariyame: 'il mazziere vince o e\' in tenpai all\'ultima mano ed e\' primo (stop del mazziere)',
      ritorno: 'qualcuno ha raggiunto i punti di ritorno nel prolungamento', ultima: 'e\' stata giocata l\'ultima mano', ovest: 'e\' finito il giro di Ovest' }[m] || m;
  }

  /** Controlla se la partita finisce dopo la mano k (indice, prima di avanzare). Ritorna il motivo o null. */
  function controllaFine(s, k, ripete) {
    var op = s.opz;
    if (op.tobi && s.punti.some(function (p) { return p < 0; })) return 'tobi';
    var giriBase = op.lunghezza === 'tonpuusen' ? 1 : 2;
    var ultimoBase = 4 * giriBase - 1;
    if (k < ultimoBase) return null;
    var maxPt = Math.max.apply(null, s.punti);
    if (k > ultimoBase) {                       // prolungamento
      if (maxPt >= op.ritorno) return 'ritorno';
      if (k === ultimoBase + 4 && !ripete) return 'ovest';
      return null;
    }
    // ultima mano del tempo normale
    if (ripete) {
      var primo = classifica(s)[0].g === s.mazziere;
      if (op.agariYame && primo && (!op.estensione || maxPt >= op.ritorno)) return 'agariyame';
      return null;
    }
    if (op.estensione && maxPt < op.ritorno) return null;
    return 'ultima';
  }

  /** Applica t.risultato (tavolo finito) alla partita. */
  function chiudiMano(s, t) {
    var r = t.risultato;
    if (!r) throw new Error('La mano non e\' finita');
    var R = s.puntiRegole;
    var riichi = [];
    for (var g = 0; g < 4; g++) if (t.g[g].riichi && t.g[g].riichi.stabilito) riichi.push(g);
    var e = { tipo: r.tipo, riichi: riichi, da: r.da, motivo: r.motivo, tenpai: r.tenpai, nagashi: r.nagashi, vincitori: [] };
    (r.vincitori || []).forEach(function (v) {
      var val = PR().valuta({ mano: v.mano, combinazioni: v.combinazioni, contesto: v.contesto }, R);
      if (!val.vince) throw new Error('Vittoria senza yaku al giocatore ' + v.g + ': ' + val.motivo);
      e.vincitori.push({ g: v.g, valutazione: val, combinazioni: v.combinazioni });
    });
    return applica(s, e);
  }

  MJ.partita.riichi = {
    nuova: nuova, nuovoTavolo: nuovoTavolo, regoleTavolo: regoleTavolo,
    applica: applica, chiudiMano: chiudiMano,
    etichetta: etichetta, classifica: classifica, punteggioFinale: punteggioFinale, controllaSomma: controllaSomma
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
