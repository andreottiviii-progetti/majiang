/* Majiang - punteggio della PARTITA del Mahjong cinese ufficiale (MCR): giri, posti, classifica.
 *
 * Regole (ricerca/mcr.md 2.2, 2.3, 6.5):
 *  - una partita completa = 4 giri x 4 mani = 16 mani; "mezza partita" = 8 mani; "mano singola" = 1;
 *  - il mazziere (Est) passa al giocatore successivo dopo OGNI mano, vinca qualcuno oppure no (nessun rinvio, nessun bonus);
 *  - vento di posto: (p - mazziere + 4) mod 4;  vento prevalente: giro = floor(mano / 4)  (0 Est, 1 Sud, 2 Ovest, 3 Nord);
 *  - classifica finale: punti-tavolo 4, 2, 1, 0 al primo, secondo, terzo e ultimo (ex aequo: si dividono, D14);
 *  - pagamenti di ogni mano: vedi MJ.punti.mcr.pagamenti (la somma dei saldi e' sempre 0).
 *
 * Uso:
 *   var p = MJ.partita.mcr.nuova({mani: 16, nomi: ['A','B','C','D']});
 *   p.mano()                      // {indice, mazziere, ventoPrevalente, ventiPosto:[...], ultima}
 *   p.parametriTavolo()           // {mazziere, ventoPrevalente} da dare a MJ.tavolo.nuovo(...)
 *   p.registra({tipo:'tsumo', vincitore:2, punti:22})            // anche 'ron' con da:, oppure {tipo:'pareggio'}
 *   p.registraDaTavolo(tavolo)    // legge t.risultato e calcola i punti con MJ.punti.mcr
 *   p.classifica()                // [{giocatore, nome, punti, puntiTavolo, posto}] dal primo all'ultimo
 *
 * Script classico: definisce solo MJ.partita.mcr. Richiede punti-mcr.js (solo per registraDaTavolo).
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};
  MJ.partita = MJ.partita || {};

  var PUNTI_TAVOLO = [4, 2, 1, 0];

  function mazziere(h) { return h % 4; }
  function ventoPrevalente(h) { return Math.floor(h / 4) % 4; }
  function ventoDiPosto(p, h) { return (p - mazziere(h) + 4) % 4; }

  /** Classifica da 4 totali di punti: ex aequo dividono i punti-tavolo dei posti occupati. */
  function classificaDa(totali, nomi) {
    var ord = [0, 1, 2, 3].sort(function (a, b) { return (totali[b] - totali[a]) || (a - b); });
    var righe = [], i = 0;
    while (i < 4) {
      var j = i;
      while (j + 1 < 4 && totali[ord[j + 1]] === totali[ord[i]]) j++;
      var somma = 0, q;
      for (q = i; q <= j; q++) somma += PUNTI_TAVOLO[q];
      var pt = somma / (j - i + 1);
      for (q = i; q <= j; q++) {
        righe.push({ giocatore: ord[q], nome: nomi ? nomi[ord[q]] : null, punti: totali[ord[q]], puntiTavolo: pt, posto: i + 1 });
      }
      i = j + 1;
    }
    return righe;
  }

  function nuova(opz) {
    opz = opz || {};
    var mani = opz.mani || 16;
    if (mani !== 16 && mani !== 8 && mani !== 1 && mani !== 4 && mani !== 12) throw new Error('Numero di mani non previsto: ' + mani);
    var nomi = opz.nomi || ['Giocatore 1', 'Giocatore 2', 'Giocatore 3', 'Giocatore 4'];
    var S = { h: 0, totali: [0, 0, 0, 0], storico: [], mani: mani };

    var P = {
      nomi: nomi, mani: mani,
      mano: function () {
        var h = S.h;
        var v = [0, 1, 2, 3].map(function (p) { return ventoDiPosto(p, h); });
        return { indice: h, numero: h + 1, mazziere: mazziere(h), ventoPrevalente: ventoPrevalente(h), ventiPosto: v, ultima: h === mani - 1, finita: h >= mani };
      },
      parametriTavolo: function () { return { mazziere: mazziere(S.h), ventoPrevalente: ventoPrevalente(S.h) }; },
      finita: function () { return S.h >= mani; },
      totali: function () { return S.totali.slice(); },
      storico: function () { return S.storico.slice(); },
      /**
       * esito: {tipo:'tsumo'|'ron'|'pareggio', vincitore, da, punti}   punti = punti della mano (fan + fiori); puntiBase (fan senza fiori) o fiori servono per la soglia di 8
       * Opzionale: penalita: [{tipo:'sottoSoglia'|'errato', giocatore}] (importi in MJ.punti.mcr.penalita).
       */
      registra: function (e) {
        if (S.h >= mani) throw new Error('La partita e\' finita');
        var saldi = [0, 0, 0, 0], i;
        if (e.tipo === 'tsumo' || e.tipo === 'ron') {
          // la soglia dei 8 punti vale senza i fiori: se arriva puntiBase si controlla quello, altrimenti punti - fiori
          var base = e.puntiBase !== undefined ? e.puntiBase : e.punti - (e.fiori || 0);
          if (base < 8) throw new Error('Una mano vincente vale almeno 8 punti (fiori esclusi)');
          saldi = MJ.punti.mcr.pagamenti({ modo: e.tipo, vincitore: e.vincitore, da: e.da, punti: e.punti });
        } else if (e.tipo !== 'pareggio') throw new Error('Tipo di esito sconosciuto: ' + e.tipo);
        if (e.penalita) {
          e.penalita.forEach(function (pn) {
            var s = MJ.punti.mcr.penalita(pn.tipo, pn.giocatore);
            for (i = 0; i < 4; i++) saldi[i] += s[i];
          });
        }
        for (i = 0; i < 4; i++) S.totali[i] += saldi[i];
        S.storico.push({ mano: S.h, mazziere: mazziere(S.h), esito: e, saldi: saldi });
        S.h++;
        return { saldi: saldi, totali: S.totali.slice(), finita: S.h >= mani };
      },
      /** Registra la mano finita su un tavolo del motore (t.risultato); calcola i punti con MJ.punti.mcr. */
      registraDaTavolo: function (tavolo, opzioniPunti) {
        var r = tavolo.risultato;
        if (!r) throw new Error('La mano non e\' finita');
        if (r.tipo === 'tsumo' || r.tipo === 'ron') {
          var v = MJ.punti.mcr.dalRisultato(tavolo, opzioniPunti);
          return P.registra({ tipo: r.tipo, vincitore: v.giocatore, da: v.da, punti: v.punteggio.totale, puntiBase: v.punteggio.puntiBase, fiori: v.punteggio.fiori });
        }
        return P.registra({ tipo: 'pareggio' });
      },
      classifica: function () { return classificaDa(S.totali, nomi); }
    };
    return P;
  }

  MJ.partita.mcr = {
    nuova: nuova, mazziere: mazziere, ventoPrevalente: ventoPrevalente, ventoDiPosto: ventoDiPosto,
    classificaDa: classificaDa, PUNTI_TAVOLO: PUNTI_TAVOLO
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
