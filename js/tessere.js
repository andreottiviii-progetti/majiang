/* Majiang - motore comune: tessere.
 *
 * Indice numerico di ogni tessera (tipo):
 *   0-8   1m-9m   caratteri
 *   9-17  1p-9p   cerchi
 *   18-26 1s-9s   bambu
 *   27-30 1z-4z   venti Est Sud Ovest Nord
 *   31-33 5z-7z   draghi Bianco Verde Rosso
 *   34-41 f1-f8   fiori e stagioni, come sul set vero: f1-f4 stagioni 春夏秋冬 (SPRING SUMMER AUTUMN WINTER),
 *                 f5-f8 fiori 梅蘭菊竹 (PLUM. B, ORCHID, CHRYS, BAMBOO). In ogni gruppo il numero 1-4 e' il posto:
 *                 1 Est, 2 Sud, 3 Ovest, 4 Nord (vedi postoFiore).
 * Una mano e' un array di 34 contatori (Int8Array); i fiori non stanno mai nella mano.
 *
 * Script classico (niente moduli): definisce solo MJ.tessere.
 */
(function (G) {
  'use strict';
  G.MJ = G.MJ || {};

  var N_TIPI = 34;   // tipi giocabili (senza fiori)
  var N_TUTTI = 42;  // con fiori

  var LETTERE = ['m', 'p', 's', 'z'];

  var NOMI_ONORI = ['Est', 'Sud', 'Ovest', 'Nord', 'Drago bianco', 'Drago verde', 'Drago rosso'];
  var NOMI_FIORI = ['Primavera', 'Estate', 'Autunno', 'Inverno', 'Prugno', 'Orchidea', 'Crisantemo', 'Bambù (fiore)'];
  var SCRITTE_FIORI = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER', 'PLUM. B', 'ORCHID', 'CHRYS', 'BAMBOO']; // come sul set vero
  var NOMI_SEMI = ['caratteri', 'cerchi', 'bambù'];
  var SCRITTE_SET = ['EAST', 'SOUTH', 'WEST', 'NORTH', 'WHITE', 'GREEN', 'RED'];
  var CIFRE_CINESI = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var SEGNO_SEME_CINESE = ['萬', '筒', '條'];
  var ONORI_CINESI = ['東', '南', '西', '北', '白', '發', '中'];
  var FIORI_CINESI = ['春', '夏', '秋', '冬', '梅', '蘭', '菊', '竹'];

  // ---- tabelle di appartenenza (indicizzate per tipo) ----
  function tabella(lista, n) {
    var t = new Uint8Array(n || N_TUTTI);
    for (var i = 0; i < lista.length; i++) t[lista[i]] = 1;
    return t;
  }

  var TERMINALI = [0, 8, 9, 17, 18, 26];
  var VENTI = [27, 28, 29, 30];
  var DRAGHI = [31, 32, 33];
  var ONORI = VENTI.concat(DRAGHI);
  var ORFANI = TERMINALI.concat(ONORI);          // le 13 tessere dei tredici orfani
  var SEMPLICI = [];
  for (var s0 = 0; s0 < 3; s0++) for (var n0 = 1; n0 <= 7; n0++) SEMPLICI.push(s0 * 9 + n0);
  var VERDI = [19, 20, 21, 23, 25, 32];           // 2s 3s 4s 6s 8s e Drago verde
  var STAGIONI = [34, 35, 36, 37];
  var FIORI_VERI = [38, 39, 40, 41];
  var TUTTI_FIORI = STAGIONI.concat(FIORI_VERI);

  var T_TERMINALE = tabella(TERMINALI);
  var T_ONORE = tabella(ONORI);
  var T_ORFANO = tabella(ORFANI);
  var T_SEMPLICE = tabella(SEMPLICI);
  var T_VERDE = tabella(VERDI);
  var T_VENTO = tabella(VENTI);
  var T_DRAGO = tabella(DRAGHI);

  function isFiore(t) { return t >= 34; }
  function isSeme(t) { return t < 27; }
  function isOnore(t) { return T_ONORE[t] === 1; }
  function isTerminale(t) { return T_TERMINALE[t] === 1; }
  function isOrfano(t) { return T_ORFANO[t] === 1; }       // terminale o onore
  function isSemplice(t) { return T_SEMPLICE[t] === 1; }
  function isVento(t) { return T_VENTO[t] === 1; }
  function isDrago(t) { return T_DRAGO[t] === 1; }
  function isVerde(t) { return T_VERDE[t] === 1; }

  /** Seme: 0 caratteri, 1 cerchi, 2 bambu, 3 onori, 4 fiori. */
  function seme(t) { return t < 27 ? ((t / 9) | 0) : (t < 34 ? 3 : 4); }
  /** Numero: 1-9 nei semi, 1-7 negli onori (1-4 venti, 5-7 draghi), 1-8 nei fiori. */
  function numero(t) { return t < 27 ? (t % 9) + 1 : (t < 34 ? t - 26 : t - 33); }

  /** Da "5m" / "1z" / "f3" a indice; -1 se non valido. */
  function id(s) {
    if (typeof s === 'number') return s;
    if (typeof s !== 'string') return -1;
    s = s.trim();
    if (s.length !== 2) return -1;
    var a = s.charAt(0), b = s.charAt(1);
    if (a === 'f') {
      var f = +b;
      return (f >= 1 && f <= 8) ? 33 + f : -1;
    }
    var n = +a, k = LETTERE.indexOf(b);
    if (k < 0 || !(n >= 0 && n <= 9)) return -1;
    if (n === 0) n = 5;                       // 0m/0p/0s = cinque rosso: qui e' un normale 5
    if (k === 3) return (n >= 1 && n <= 7) ? 26 + n : -1;
    if (n < 1) return -1;
    return k * 9 + n - 1;
  }

  /** Da indice a "5m". */
  function str(t) {
    if (t < 27) return ((t % 9) + 1) + LETTERE[(t / 9) | 0];
    if (t < 34) return (t - 26) + 'z';
    return 'f' + (t - 33);
  }

  /**
   * Stringa compatta -> array di indici (nell'ordine scritto).
   * "123m456p77z" ; i fiori come "f1f2" oppure "f12"; spazi e parentesi quadre ignorati.
   * Lancia un Error se la stringa e' malformata.
   */
  function parse(s) {
    var out = [], pend = [], inFiori = false, ch, i;
    s = String(s);
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i);
      if (ch >= '0' && ch <= '9') {
        if (inFiori) {
          var f = +ch;
          if (f < 1 || f > 8) throw new Error('Fiore non valido: ' + ch);
          out.push(33 + f);
        } else pend.push(+ch);
      } else if (ch === 'm' || ch === 'p' || ch === 's' || ch === 'z') {
        if (!pend.length) throw new Error('Lettera senza numeri: ' + s);
        for (var j = 0; j < pend.length; j++) {
          var t = id(pend[j] + ch);
          if (t < 0) throw new Error('Tessera non valida: ' + pend[j] + ch);
          out.push(t);
        }
        pend = [];
        inFiori = false;
      } else if (ch === 'f') {
        if (pend.length) throw new Error('Numeri senza lettera prima di f: ' + s);
        inFiori = true;
      } else if (ch === ' ' || ch === '\t' || ch === '[' || ch === ']') {
        if (pend.length) throw new Error('Numeri senza lettera: ' + s);
        inFiori = false;
      } else {
        throw new Error('Carattere non valido "' + ch + '" in: ' + s);
      }
    }
    if (pend.length) throw new Error('Numeri senza lettera alla fine: ' + s);
    return out;
  }

  function ordina(ids) { return ids.slice().sort(function (a, b) { return a - b; }); }

  /** Array di indici -> stringa compatta ordinata ("123m456p77z", fiori in coda come "f1f2"). */
  function formatta(ids) {
    var v = ordina(ids), out = '', i = 0;
    while (i < v.length) {
      var t = v[i];
      if (t >= 34) { out += 'f' + (t - 33); i++; continue; }
      var k = seme(t), buf = '';
      var lettera = k === 3 ? 'z' : LETTERE[k];
      while (i < v.length && v[i] < 34 && seme(v[i]) === k) { buf += (k === 3 ? v[i] - 26 : (v[i] % 9) + 1); i++; }
      out += buf + lettera;
    }
    return out;
  }

  /** Array di indici (o stringa compatta) -> contatori. Di norma 34; con n=42 si contano anche i fiori. */
  function contatori(x, n) {
    var ids = typeof x === 'string' ? parse(x) : x;
    var c = new Int8Array(n || N_TIPI);
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] < c.length) c[ids[i]]++;
    }
    return c;
  }

  /** Contatori -> array di indici in ordine crescente. */
  function daContatori(c) {
    var out = [];
    for (var t = 0; t < c.length; t++) for (var k = 0; k < c[t]; k++) out.push(t);
    return out;
  }

  function totale(c) { var n = 0; for (var i = 0; i < c.length; i++) n += c[i]; return n; }

  /** Nome italiano: "3 di caratteri", "Est", "Drago rosso", "Primavera". */
  function nome(t) {
    if (t < 27) return ((t % 9) + 1) + ' di ' + NOMI_SEMI[(t / 9) | 0];
    if (t < 34) return NOMI_ONORI[t - 27];
    return NOMI_FIORI[t - 34];
  }

  /** Nome corto: "3 car.", "3 cer.", "3 bam.", altrimenti come nome(). */
  function nomeBreve(t) {
    if (t < 27) return ((t % 9) + 1) + ' ' + ['car.', 'cer.', 'bam.'][(t / 9) | 0];
    return nome(t);
  }

  /** Scritta inglese stampata sulle tessere del set vero: EAST, RED... SPRING, PLUM. B... (nei semi il numero). */
  function scrittaSet(t) {
    if (t >= 27 && t < 34) return SCRITTE_SET[t - 27];
    if (t < 27) return String((t % 9) + 1);
    return SCRITTE_FIORI[t - 34];
  }

  /** Posto del fiore o della stagione: 0 Est, 1 Sud, 2 Ovest, 3 Nord (numero 1-4 di ogni gruppo); -1 se non e' un fiore. */
  function postoFiore(t) { return t >= 34 && t < 42 ? (t - 34) % 4 : -1; }

  /** Ideogrammi cinesi della tessera (due caratteri per i semi: numero + seme). */
  function cinese(t) {
    if (t < 27) return CIFRE_CINESI[t % 9] + SEGNO_SEME_CINESE[(t / 9) | 0];
    if (t < 34) return ONORI_CINESI[t - 27];
    return FIORI_CINESI[t - 34];
  }

  /** Tessera "successiva" nell'ordine dei dora: 9->1 dello stesso seme, Nord->Est, Rosso->Bianco, fiori: se stessa. */
  function successiva(t) {
    if (t < 27) return (t % 9 === 8) ? t - 8 : t + 1;
    if (t < 31) return t === 30 ? 27 : t + 1;
    if (t < 34) return t === 33 ? 31 : t + 1;
    return t;
  }

  /** Il set: 136 tessere (riichi, senza fiori) o 144 (con fiori, una copia ciascuno). Ordinato. */
  function set136() {
    var a = [];
    for (var t = 0; t < N_TIPI; t++) for (var k = 0; k < 4; k++) a.push(t);
    return a;
  }
  function set144() {
    var a = set136();
    for (var t = 34; t < N_TUTTI; t++) a.push(t);
    return a;
  }

  G.MJ.tessere = {
    N_TIPI: N_TIPI, N_TUTTI: N_TUTTI,
    TERMINALI: TERMINALI, VENTI: VENTI, DRAGHI: DRAGHI, ONORI: ONORI, ORFANI: ORFANI,
    SEMPLICI: SEMPLICI, VERDI: VERDI, STAGIONI: STAGIONI, FIORI: FIORI_VERI, TUTTI_FIORI: TUTTI_FIORI,
    id: id, str: str, parse: parse, formatta: formatta, ordina: ordina,
    contatori: contatori, daContatori: daContatori, totale: totale,
    seme: seme, numero: numero,
    isFiore: isFiore, isSeme: isSeme, isOnore: isOnore, isTerminale: isTerminale,
    isOrfano: isOrfano, isSemplice: isSemplice, isVento: isVento, isDrago: isDrago, isVerde: isVerde,
    nome: nome, nomeBreve: nomeBreve, scrittaSet: scrittaSet, cinese: cinese, postoFiore: postoFiore,
    successiva: successiva,
    set136: set136, set144: set144
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
