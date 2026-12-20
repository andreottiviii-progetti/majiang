/* Majiang - dati delle lezioni comuni e formato di tutto il corso (solo dati, nessuna logica).
 *
 * File:  js/lezioni-dati.js     MJ.lezioniDati.comuni = [LEZIONE...]   lezioni che i tre corsi riusano
 *        js/lezioni-riichi.js   MJ.lezioniDati.riichi   = [PARTE...]
 *        js/lezioni-hongkong.js MJ.lezioniDati.hongkong = [PARTE...]   (alias: hk)
 *        js/lezioni-mcr.js      MJ.lezioniDati.mcr      = [PARTE...]
 *
 * PARTE    { parte: 'Primi passi', sommario, lezioni: [LEZIONE | RIMANDO...] }
 *   Le lezioni si numerano di fila in tutto il corso ("Lezione 14 di 42"); l'elenco le mostra divise per parte.
 * LEZIONE  { id, titolo, sommario, voci?: ['riichi:pinfu', ...], passi: [PASSO...] }
 *   id: unico nel corso, con il prefisso del regolamento (r-, h-, m-; le comuni senza): e' la chiave dei progressi salvati,
 *       non va cambiato dopo la pubblicazione. voci: le voci del prontuario spiegate nella lezione
 *       (id '<regola>:<nome-romanizzato>', elenco completo in prove/corso-voci.js).
 * RIMANDO  { comune: 'semi', aggiungi: [PASSO...], voci? } -> i passi della lezione comune con quell'id e, in coda, quelli di "aggiungi".
 *
 * PASSO di testo   { tipo: 'testo', titolo, testo, tessere?, mano?, scarti?, chiScarta? }
 *   testo: frasi brevi; i paragrafi sono separati da \n\n.  tessere: tessere da disegnare sotto il testo (notazione sotto).
 *   mano: una mano con le combinazioni scoperte, disegnata come nelle prove. scarti: una fila di scarti (chiScarta = etichetta).
 *
 * PASSO di prova (tutte hanno domanda e spiegazione, mostrata dopo la risposta; aiuto e' facoltativo;
 *   voci?: le voci del prontuario che la prova mette alla prova: la prova del corso controlla che il modulo dei punti le trovi):
 *   riconosci  { tessera, opzioni: [codici], risposta: codice }            si vede una tessera, si sceglie il nome tra le opzioni
 *   tocca      { tessere, risposta: [codici], tutte?, mano?, scarti?, chiScarta? }
 *                                                                          si toccano le tessere giuste tra quelle mostrate;
 *                                                                          tutte: true = vanno toccate tutte (altrimenti ne basta una);
 *                                                                          mano/scarti: da guardare sopra (difesa: scarti di chi ha dichiarato)
 *   scarta     { mano, pesca, ottimo: [codici], buono: [codici] }          13 tessere + la pescata; ottimo = scarti migliori
 *                                                                          (meno passi dalla vittoria e piu' tessere utili: motore,
 *                                                                          consigliaScarto), buono = accettabili; il resto e' sbagliato
 *   attese     { mano, risposta: [codici] }                                mano in attesa: vanno indicate TUTTE le tessere che la completano
 *                                                                          (motore: MJ.mano.attese)
 *   completa   { mano, risposta: true|false }                              14 tessere: e' una mano completa? (motore: MJ.mano.completa)
 *   punti      { mano, vincente, modo, posto, giro, fiori?, dora?, ura?, condizioni?, chiede, opzioni, risposta, dettaglio, fonte }
 *              modo 'scarto' | 'pesca' (riichi: ron | tsumo); posto e giro = vento ('1z' Est ... '4z' Nord);
 *              dora / ura = indicatori del dora e dell'ura-dora (riichi);
 *              condizioni = tra 'riichi', 'doppio riichi', 'ippatsu', 'ultima tessera del muro', 'ultimo scarto', 'kong rubato',
 *                'rimpiazzo del kong', 'rimpiazzo del fiore', 'kong dopo kong', 'tenhou', 'chiihou', 'mano del cielo',
 *                'mano della terra', 'ultima copia' (vedi MJ.calcolo.specDaPasso);
 *              chiede 'han' | 'fu' | 'faan' | 'punti' (punti della mano; riichi: quanto incassa) | 'incasso' (totale che riceve chi vince)
 *                | 'paga' (quanto paga chi ha scartato; con la pesca quanto paga ciascuno, se pagano uguale);
 *              risposta = numero atteso (una delle opzioni); dettaglio = conto completo da controllare con il modulo dei punti;
 *              fonte = esempio delle ricerche da cui viene (ricerca/*.md) oppure 'costruito'.
 *   combinazioni { mano, vincente, modo, posto, giro, fiori?, dora?, condizioni?, opzioni: [[id voce, etichetta]...], risposta: [id voce] }
 *              "quali combinazioni ha questa mano?": si toccano tutte quelle giuste; il modulo dei punti fa da giudice
 *              (la prova del corso controlla che risposta = voci trovate dal modulo tra le opzioni).
 *   scelta     { opzioni: [testi], risposta: indice, mano?, scarti?, chiScarta?, tessere? }   domanda a scelta multipla
 *              (mano/tessere = da disegnare; scarti = una fila di scarti, disegnata a parte)
 *
 * Notazione delle tessere: 1m-9m caratteri, 1p-9p cerchi, 1s-9s bambu', 1z-4z venti Est Sud Ovest Nord, 5z drago bianco,
 * 6z drago verde, 7z drago rosso, f1-f4 stagioni (primavera, estate, autunno, inverno), f5-f8 fiori (pruno, orchidea,
 * crisantemo, bambu'). Mani: "123m 456p 77z"; combinazioni scoperte tra quadre come in js/mano.js: [123m<] chow/chii dal
 * giocatore a sinistra, [555p^] pung/pon da quello di fronte, [3333z] kong nascosto, [7777z+] kong da scarto, [2222s*] kong aggiunto.
 * Nelle prove "punti" e "combinazioni" la mano comprende la tessera vincente.
 *
 * Fonti delle regole: ricerca/riichi.md, ricerca/hongkong.md, ricerca/mcr.md; strategia, difesa e tavolo: ricerca/corso-fonti.md.
 * Mani di attese, scarti e "completa" controllate con js/mano.js (profili riichi, hongkong, mcr); punti e combinazioni con
 * js/punti-*.js: prove/lancia-punti-lezioni.sh controlla tutto. Lezioni e prove: testo originale.
 */
(function (G) {
  'use strict';
  var MJ = G.MJ = G.MJ || {};

  // ===================================================================== LEZIONI COMUNI
  var comuni = [
    {
      id: 'semi', titolo: 'I tre semi', sommario: 'Caratteri, cerchi e bambù, da 1 a 9.',
      passi: [
        { tipo: 'testo', titolo: 'Apri la valigetta', testo: 'Le tessere si dividono in famiglie. Le prime tre si chiamano semi, come nelle carte: caratteri, cerchi e bambù.\n\nOgni seme va da 1 a 9 e di ogni tessera ci sono quattro copie uguali. In alto a sinistra c\'è sempre il numero: è il modo più veloce per leggerle.', tessere: '5m 5p 5s' },
        { tipo: 'testo', titolo: 'I caratteri', testo: 'Sui caratteri c\'è il numero scritto in cinese, in nero, e sotto il segno rosso 萬, che vuol dire «diecimila».\n\nNon serve leggere il cinese: guarda il numero nell\'angolo. Prova sul tavolo: cerca le tessere con il segno rosso e mettile in fila da 1 a 9.', tessere: '123456789m' },
        { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: '5m', opzioni: ['5m', '5p', '5s', '7m'], risposta: '5m',
          spiegazione: 'Il segno rosso 萬 dice «caratteri», il numero nell\'angolo dice 5. Il 5 cinese sul tuo set è scritto 伍, la forma elegante: non farti ingannare.' },
        { tipo: 'testo', titolo: 'Cerchi e bambù', testo: 'I cerchi sono monete viste dall\'alto: puoi contarle, oppure guardare l\'angolo.\n\nI bambù sono bastoncini verdi, blu e rossi. Attenzione all\'1 di bambù: non è un bastoncino ma un uccello. È la tessera che si sbaglia più spesso.', tessere: '123456789p 123456789s' },
        { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: '1s', opzioni: ['1s', '1p', '1m', '9s'], risposta: '1s',
          spiegazione: 'L\'uccello è l\'1 di bambù. Sul tuo set è rosso con la corona verde.' },
        { tipo: 'tocca', domanda: 'Tocca il 7 di cerchi.', tessere: '7m 7s 7p 1p', risposta: ['7p'],
          spiegazione: 'Sette monete: è il 7 di cerchi. Il numero nell\'angolo lo conferma.' },
      ],
    },
    {
      id: 'onori', titolo: 'Venti e draghi', sommario: 'Le tessere senza numeri: E S W N, RED GREEN WHITE.',
      passi: [
        { tipo: 'testo', titolo: 'Gli onori', testo: 'Le altre tessere non hanno numeri: sono gli onori. Quattro venti e tre draghi, quattro copie ciascuno.' },
        { tipo: 'testo', titolo: 'I venti', testo: 'Sul tuo set hanno una lettera in alto a sinistra: E per Est (東), S per Sud (南), W per Ovest (西, dall\'inglese West), N per Nord (北).\n\nAttenzione alla W: è Ovest, non c\'entra con il bianco. Prendi i quattro venti e mettili in fila: E, S, W, N. È anche l\'ordine in cui si gioca.', tessere: '1z 2z 3z 4z' },
        { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: '3z', opzioni: ['3z', '5z', '2z', '4z'], risposta: '3z',
          spiegazione: 'W sta per West, cioè Ovest.' },
        { tipo: 'testo', titolo: 'I draghi', testo: 'I draghi hanno una parola in alto. RED è il drago rosso, con 中 in rosso. GREEN è il drago verde, con 發 in verde.\n\nWHITE è il drago bianco: è quasi vuoto, c\'è solo la parola. Non è una tessera di scorta: è un drago come gli altri.', tessere: '7z 6z 5z' },
        { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: '5z', opzioni: ['5z', '6z', '7z', '4z'], risposta: '5z',
          spiegazione: 'La tessera quasi vuota, con la sola scritta WHITE, è il drago bianco.' },
        { tipo: 'testo', titolo: 'Terminali e semplici', testo: 'Ancora due parole che ritroverai spesso. Gli 1 e i 9 dei semi si chiamano terminali: stanno ai bordi. Dal 2 all\'8 sono le semplici.\n\nTerminali e onori insieme sono le tessere «estreme»: contano nei punti.', tessere: '1m 9m 1p 9p 1s 9s' },
        { tipo: 'tocca', domanda: 'Tocca la tessera semplice.', tessere: '1m 9p 5s 2z', risposta: ['5s'],
          spiegazione: 'Il 5 di bambù sta tra 2 e 8: è una semplice. 1 e 9 sono terminali, il vento Sud è un onore.' },
      ],
    },
    {
      id: 'fiori', titolo: 'Fiori e stagioni', sommario: 'Otto tessere speciali che non entrano nella mano.',
      passi: [
        { tipo: 'testo', titolo: 'Otto tessere speciali', testo: 'Nel set ci sono otto tessere diverse da tutte le altre, una copia ciascuna.\n\nQuattro stagioni, con il carattere rosso: SPRING, SUMMER, AUTUMN, WINTER. Quattro fiori, con il carattere nero: PLUM. B (il pruno), ORCHID (l\'orchidea), CHRYS (il crisantemo), BAMBOO (il bambù). Ognuna ha un numero da 1 a 4 nell\'angolo.', tessere: 'f1 f2 f3 f4 f5 f6 f7 f8' },
        { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: 'f7', opzioni: ['f7', 'f8', 'f5', 'f6'], risposta: 'f7',
          spiegazione: 'CHRYS è l\'abbreviazione di chrysanthemum: il crisantemo, fiore numero 3.' },
        { tipo: 'testo', titolo: 'Non entrano nella mano', testo: 'Fiori e stagioni non fanno mai parte dei gruppi. Quando ne peschi uno lo metti scoperto davanti a te e peschi un\'altra tessera dalla fine del muro: si chiama rimpiazzo.\n\nCosì in mano hai sempre il numero giusto di tessere. I fiori non si scartano e nessuno può prenderli.' },
        { tipo: 'scelta', domanda: 'Hai pescato la stagione WINTER. Che cosa fai?', tessere: 'f4',
          opzioni: ['La metto scoperta davanti a me e pesco un\'altra tessera dalla fine del muro', 'La tengo in mano per farne un tris', 'La scarto subito'], risposta: 0,
          spiegazione: 'I fiori e le stagioni si mettono sempre da parte, scoperti, e si pesca un rimpiazzo. Danno punti, ma non stanno mai nella mano.' },
        { tipo: 'testo', titolo: 'Il numero conta', testo: 'Il numero da 1 a 4 corrisponde a un vento: 1 Est, 2 Sud, 3 Ovest, 4 Nord. Quanto valgono fiori e stagioni dipende dal regolamento: lo vedrai nelle lezioni dei punti.' },
      ],
    },
    {
      id: 'mano', titolo: 'Quattro gruppi e una coppia', sommario: 'La forma della mano che vince.',
      passi: [
        { tipo: 'testo', titolo: 'La mano che vince', testo: 'Il mahjong somiglia un po\' al ramino. Vince chi per primo mette insieme 14 tessere in questa forma: quattro gruppi da tre e una coppia.\n\n4 × 3 + 2 = 14. Durante il gioco ne hai 13 in mano: la quattordicesima è quella che ti fa vincere.', tessere: '234m 678p 555s 111z 99p' },
        { tipo: 'testo', titolo: 'I gruppi', testo: 'Sequenza: tre numeri di fila dello stesso seme, come 3-4-5 di cerchi. Niente onori e niente giri: 8-9-1 non vale.\n\nTris: tre tessere uguali, anche di onori.\n\nQuadris: quattro tessere uguali. Conta come un gruppo solo, ma va dichiarato: lo vedrai con le chiamate.\n\nCoppia: due tessere uguali.', tessere: '345p 777z 99s' },
        { tipo: 'completa', domanda: 'Questa mano è completa?', mano: '123m 456m 789p 234s 66p', risposta: true,
          spiegazione: 'Quattro sequenze (1-2-3 e 4-5-6 di caratteri, 7-8-9 di cerchi, 2-3-4 di bambù) e la coppia di 6 di cerchi: completa.' },
        { tipo: 'completa', domanda: 'E questa?', mano: '123m 456m 789p 234s 67p', risposta: false,
          spiegazione: 'Le ultime due tessere sono 6 e 7 di cerchi: non sono una coppia. Manca ancora una tessera.' },
        { tipo: 'testo', titolo: 'Prova sul tavolo', testo: 'Prendi dal set: 1-2-3 di caratteri, tre draghi rossi, 7-8-9 di bambù, 4-5-6 di cerchi e due venti Est. Hai appena composto una mano completa.', tessere: '123m 777z 789s 456p 11z' },
        { tipo: 'completa', domanda: 'Ultima: questa mano è completa?', mano: '111222333m 456p 77z', risposta: true,
          spiegazione: 'Sì, e si legge in due modi: tre tris (1-1-1, 2-2-2, 3-3-3) oppure tre sequenze uguali 1-2-3. In tutti e due i casi più 4-5-6 di cerchi e la coppia di draghi rossi.' },
      ],
    },
    {
      id: 'attese', titolo: 'La mano in attesa', sommario: 'Quale tessera ti manca?',
      passi: [
        { tipo: 'testo', titolo: 'Una tessera sola', testo: 'Quando ti manca una sola tessera per vincere, sei in attesa. Da quel momento ogni tessera pescata o scartata dagli altri può essere quella buona.\n\nSapere che cosa aspetti è la cosa più importante del gioco.' },
        { tipo: 'testo', titolo: 'Le forme dell\'attesa', testo: 'Due lati: hai 4-5, va bene il 3 o il 6.\n\nA buco: hai 4-6, ti serve il 5.\n\nDi bordo: hai 1-2, ti serve solo il 3.\n\nDue coppie: una diventa tris, l\'altra resta coppia.\n\nCoppia: hai già quattro gruppi e una tessera sola, ti serve la sua gemella.', tessere: '45m 46m 12m' },
        { tipo: 'attese', domanda: 'Quali tessere ti fanno vincere?', mano: '123m 456p 789s 11z 45m', risposta: ['3m', '6m'],
          aiuto: 'Guarda le due tessere che non sono ancora in un gruppo.',
          spiegazione: '4-5 di caratteri aspetta da due lati: il 3 o il 6. Otto tessere possibili, una bella attesa.' },
        { tipo: 'attese', domanda: 'E qui?', mano: '123m 456p 789s 11z 46m', risposta: ['5m'],
          spiegazione: '4 e 6 hanno un buco in mezzo: serve il 5, e solo quello.' },
        { tipo: 'attese', domanda: 'Qui le coppie sono due.', mano: '123m 456p 789s 55z 99m', risposta: ['9m', '5z'],
          aiuto: 'Una delle due coppie deve diventare un tris.',
          spiegazione: 'Con un altro 9 di caratteri fai il tris di 9 e i draghi bianchi restano la coppia; con un altro drago bianco succede il contrario.' },
        { tipo: 'attese', domanda: 'Ultima: che cosa aspetti?', mano: '123m 456p 789s 234s 7z', risposta: ['7z'],
          spiegazione: 'Quattro gruppi fatti e un drago rosso solo: ti serve il secondo drago rosso per la coppia.' },
      ],
    },
    {
      id: 'scarti', titolo: 'Che tessera scarti?', sommario: 'Tenere le tessere che lavorano.',
      passi: [
        { tipo: 'testo', titolo: 'Pesca e scarta', testo: 'A ogni turno peschi una tessera e ne scarti una. In mano ne hai sempre 13, per un attimo 14. La domanda di ogni turno è sempre la stessa: quale mi serve di meno?' },
        { tipo: 'testo', titolo: 'Tre regole semplici', testo: '1. Le tessere sole, che non si collegano a niente, se ne vanno per prime.\n\n2. Tra le sole, prima gli onori, poi 1 e 9: un 5 trova vicini da tutte e due le parti, un vento solo può diventare utile solo con altri venti uguali.\n\n3. Non rompere i gruppi già fatti, e tieni almeno una coppia.' },
        { tipo: 'scarta', domanda: 'Hai pescato il 4 di cerchi. Quale scarti?', mano: '123s 456s 789m 66z 3p 9p', pesca: '4p', ottimo: ['9p'], buono: [],
          aiuto: 'Il 4 di cerchi si attacca a una tessera che hai già.',
          spiegazione: 'Con il 4, il 3-4 di cerchi aspetta il 2 o il 5. Il 9 di cerchi resta solo: via lui e sei in attesa.' },
        { tipo: 'scarta', domanda: 'Quattro tessere sole. Quale butti?', mano: '234m 567p 11z 35s 9p 5m 4z', pesca: '8s', ottimo: ['4z'], buono: ['9p', '8s'],
          aiuto: 'Quale delle tessere sole ha meno possibilità di trovare compagnia?',
          spiegazione: 'Il vento Nord può servire solo con altri due Nord. I numeri trovano vicini più facilmente: via il Nord.' },
        { tipo: 'testo', titolo: 'Forme buone e cattive', testo: 'Non tutte le coppie di numeri vicini valgono uguale. 4-5 aspetta due numeri (3 e 6): fino a otto tessere. 4-6 ne aspetta uno solo, il 5: quattro tessere. 1-2 solo il 3.\n\nSe devi rompere una forma, rompi la peggiore.', tessere: '45m 46m 12m' },
        { tipo: 'scarta', domanda: 'Sei a un passo: con quale scarto aspetti meglio?', mano: '234m 345s 789p 99s 46m', pesca: '7m', ottimo: ['4m'], buono: ['7m'],
          aiuto: 'Tieni 6-7 oppure 4-6?',
          spiegazione: 'Scartando il 4 tieni 6-7, che aspetta il 5 o l\'8: otto tessere. Scartando il 7 tieni 4-6, che aspetta solo il 5: quattro.' },
      ],
    },
  ];

  MJ.lezioniDati = MJ.lezioniDati || {};
  MJ.lezioniDati.comuni = comuni;
})(typeof globalThis !== 'undefined' ? globalThis : window);
