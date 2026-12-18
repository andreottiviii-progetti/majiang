/* Majiang - dati delle lezioni (solo dati, nessuna logica).
 *
 * MJ.lezioniDati = { comuni: [...], riichi: [...12], hongkong: [...12], mcr: [...12] }   (alias: hk = hongkong)
 *
 * LEZIONE  { id, titolo, sommario, passi: [PASSO...] }
 *   I percorsi (riichi, hongkong, mcr) hanno 12 voci in ordine ("Lezione N di 12"). Una voce e' una lezione intera
 *   oppure un rimando a una lezione comune: { comune: 'semi', aggiungi: [PASSO...] } -> si mostrano i passi della
 *   lezione comune con quell'id e, in coda, i passi di "aggiungi" (i nomi originali di quel regolamento).
 *
 * PASSO di testo   { tipo: 'testo', titolo, testo, tessere? }
 *   testo: frasi brevi; i paragrafi sono separati da \n\n.  tessere: tessere da disegnare sotto il testo (notazione sotto).
 *
 * PASSO di prova (tutte hanno domanda e spiegazione, mostrata dopo la risposta; aiuto e' facoltativo):
 *   riconosci  { tessera, opzioni: [codici], risposta: codice }            si vede una tessera, si sceglie il nome tra le opzioni
 *   tocca      { tessere, risposta: [codici], tutte? }                     si toccano le tessere giuste tra quelle mostrate;
 *                                                                          tutte: true = vanno toccate tutte (altrimenti ne basta una)
 *   scarta     { mano, pesca, ottimo: [codici], buono: [codici] }          13 tessere + la pescata; ottimo = scarti migliori
 *                                                                          (meno passi dalla vittoria e piu' tessere utili: motore,
 *                                                                          consigliaScarto), buono = accettabili; il resto e' sbagliato
 *   attese     { mano, risposta: [codici] }                                mano in attesa: vanno indicate TUTTE le tessere che la completano
 *                                                                          (motore: MJ.mano.attese)
 *   completa   { mano, risposta: true|false }                              14 tessere: e' una mano completa? (motore: MJ.mano.completa)
 *   punti      { mano, vincente, modo, posto, giro, fiori?, dora?, condizioni?, chiede, opzioni, risposta, dettaglio, fonte }
 *              modo 'scarto' | 'pesca' (riichi: ron | tsumo); posto e giro = vento ('1z' Est ... '4z' Nord);
 *              dora = indicatori del dora (riichi); condizioni = ['riichi', 'ippatsu', ...];
 *              chiede 'han' | 'faan' | 'punti' (punti della mano) | 'incasso' (totale che riceve chi vince);
 *              risposta = numero atteso (una delle opzioni); dettaglio = conto completo da controllare con il modulo dei punti;
 *              fonte = esempio delle ricerche da cui viene (ricerca/*.md) oppure 'costruito'.
 *   scelta     { opzioni: [testi], risposta: indice, mano?, scarti?, tessere? }   domanda a scelta multipla
 *              (mano/tessere = da disegnare; scarti = gli scarti del giocatore, disegnati a parte)
 *
 * Notazione delle tessere: 1m-9m caratteri, 1p-9p cerchi, 1s-9s bambu', 1z-4z venti Est Sud Ovest Nord, 5z drago bianco,
 * 6z drago verde, 7z drago rosso, f1-f4 stagioni (primavera, estate, autunno, inverno), f5-f8 fiori (pruno, orchidea,
 * crisantemo, bambu'). Mani: "123m 456p 77z"; combinazioni scoperte tra quadre come in js/mano.js: [123m<] chow/chii dal
 * giocatore a sinistra, [555p^] pung/pon da quello di fronte, [3333z] kong nascosto, [7777z+] kong da scarto, [2222s*] kong aggiunto.
 * Nelle prove "punti" la mano comprende la tessera vincente.
 *
 * Fonti delle regole: ricerca/riichi.md, ricerca/hongkong.md, ricerca/mcr.md. Mani di attese, scarti e "completa"
 * controllate con js/mano.js (profili riichi, hongkong, mcr). Lezioni e prove: testo originale.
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

  // ===================================================================== RIICHI
  var riichi = [
    { comune: 'semi', aggiungi: [
      { tipo: 'testo', titolo: 'In giapponese', testo: 'Caratteri si dice manzu, cerchi pinzu, bambù sōzu. Nelle mani scritte si usano le iniziali: 5m, 5p, 5s.' } ] },
    { comune: 'onori', aggiungi: [
      { tipo: 'testo', titolo: 'In giapponese', testo: 'Gli onori sono i jihai. I venti si chiamano kazehai; i draghi sono haku (bianco), hatsu (verde) e chun (rosso).' } ] },
    { comune: 'mano', aggiungi: [
      { tipo: 'testo', titolo: 'In giapponese', testo: 'La sequenza è lo shuntsu, il tris il kōtsu, il quadris il kantsu (kan). La coppia si chiama jantō, o atama: «la testa» della mano.' } ] },
    {
      id: 'r-tavolo', titolo: 'Il tavolo, il muro e il dora', sommario: 'Si gioca in quattro, con 136 tessere.',
      passi: [
        { tipo: 'testo', titolo: 'Via fiori e stagioni', testo: 'Nel riichi giapponese si gioca con 136 tessere: togli dal set le otto con fiori e stagioni e rimettile nella valigetta.\n\nOnline vedrai a volte dei 5 rossi: sono un\'aggiunta che il tuo set non ha e che qui non serve.' },
        { tipo: 'testo', titolo: 'Posti e venti', testo: 'Si gioca in quattro e ognuno parte con 25.000 punti. Ognuno ha un vento del posto: chi è Est è il mazziere (oya) e comincia.\n\nSi gira in senso antiorario: dopo Est gioca chi gli siede a destra, che è Sud; poi Ovest, di fronte; poi Nord.', tessere: '1z 2z 3z 4z' },
        { tipo: 'testo', titolo: 'Il muro', testo: 'Le tessere coperte formano un muro quadrato. Ognuno prende 13 tessere; il mazziere pesca per primo e scarta. Poi, a turno: pesca dal muro e scarta una tessera, in file ordinate davanti a te.\n\nLe ultime 14 tessere del muro, il muro morto (wanpai), non si pescano: servono per i kan e per il dora.' },
        { tipo: 'testo', titolo: 'Il dora', testo: 'Nel muro morto si gira una tessera: l\'indicatore. Il dora è la tessera che viene dopo. Se l\'indicatore è il 3 di cerchi, il dora è il 4 di cerchi.\n\nDopo il 9 si torna all\'1. I venti girano Est, Sud, Ovest, Nord, poi di nuovo Est; i draghi bianco, verde, rosso, poi di nuovo bianco. Ogni dora in mano vale un han in più, ma solo se la mano può già vincere da sola.', tessere: '3p 4p' },
        { tipo: 'tocca', domanda: 'L\'indicatore è il 9 di caratteri. Tocca il dora.', tessere: '8m 9m 1m 2m', risposta: ['1m'],
          spiegazione: 'Dopo il 9 si ricomincia dall\'1: il dora è l\'1 di caratteri.' },
        { tipo: 'tocca', domanda: 'L\'indicatore è il vento Nord. Tocca il dora.', tessere: '1z 2z 3z 4z', risposta: ['1z'],
          spiegazione: 'Dopo il Nord si torna all\'Est.' },
        { tipo: 'tocca', domanda: 'L\'indicatore è il drago rosso. Tocca il dora.', tessere: '5z 6z 7z 1z', risposta: ['5z'],
          spiegazione: 'I draghi girano bianco, verde, rosso e poi di nuovo bianco: dopo il rosso viene il bianco.' },
      ],
    },
    { comune: 'attese', aggiungi: [
      { tipo: 'testo', titolo: 'In giapponese', testo: 'Essere in attesa si dice tenpai; il contrario è noten. Le forme hanno un nome: ryanmen (due lati), kanchan (a buco), penchan (di bordo), shanpon (due coppie), tanki (coppia).' } ] },
    {
      id: 'r-yaku', titolo: 'Serve uno yaku', sommario: 'Finire la mano non basta.',
      passi: [
        { tipo: 'testo', titolo: 'La regola d\'oro', testo: 'Nel riichi non basta completare la mano. Per vincere serve anche almeno uno yaku: una combinazione che dà punti.\n\nSenza yaku la mano completa non si può dichiarare. E il dora non è uno yaku: aggiunge valore, ma non basta da solo.' },
        { tipo: 'testo', titolo: 'Tsumo e ron', testo: 'Si vince in due modi. Tsumo: peschi tu la tessera che ti manca. Ron: un altro la scarta e tu la prendi.\n\nIn tutti e due i casi dici la parola ad alta voce e scopri le tessere.' },
        { tipo: 'testo', titolo: 'Quattro yaku facili', testo: 'Riichi: dichiari che sei in attesa, a mano chiusa (lo vedrai più avanti).\n\nMenzen tsumo: vinci pescando, con la mano chiusa, cioè senza aver preso scarti degli altri.\n\nTanyao: solo semplici, niente 1, 9 e onori.\n\nYakuhai: un tris di draghi, oppure del tuo vento o del vento del giro.' },
        { tipo: 'scelta', domanda: 'Vinci per ron con questa mano, senza dichiarare riichi. Ha uno yaku?', mano: '234m 456p 345s 678s 55m',
          opzioni: ['Sì: tanyao, sono tutte semplici', 'No, manca lo yaku'], risposta: 0,
          spiegazione: 'Nessun 1, nessun 9, nessun onore: è tanyao, e basta per vincere.' },
        { tipo: 'scelta', domanda: 'Hai preso dagli altri 1-2-3 di caratteri. Il 9 di caratteri scartato ti completa la mano. Puoi fare ron?', mano: '[123m<] 456p 789s 234s 99m',
          opzioni: ['Sì', 'No, la mano non ha yaku'], risposta: 1,
          spiegazione: 'Ci sono 1 e 9 (niente tanyao), nessun tris di draghi o venti, e la mano è aperta, quindi niente riichi né menzen tsumo. Forma giusta, ma nessuno yaku.' },
        { tipo: 'scelta', domanda: 'Hai un tris di draghi rossi scoperto e vinci per ron. Hai uno yaku?', mano: '[777z^] 234m 567p 11s 789s',
          opzioni: ['Sì: yakuhai, il tris di draghi', 'No, la mano è aperta'], risposta: 0,
          spiegazione: 'Il tris di draghi è yakuhai e vale anche a mano aperta.' },
      ],
    },
    {
      id: 'r-chiamate', titolo: 'Chii, pon e kan', sommario: 'Prendere lo scarto degli altri, e quanto costa.',
      passi: [
        { tipo: 'testo', titolo: 'Prendere uno scarto', testo: 'Pon: hai due tessere uguali e prendi la terza, scartata da chiunque.\n\nChii: completi una sequenza, ma solo con lo scarto di chi gioca subito prima di te, alla tua sinistra (kamicha).\n\nKan: hai tre tessere uguali e prendi la quarta. Peschi una tessera in più dal muro morto e si gira un nuovo indicatore del dora.\n\nIl gruppo preso si mette scoperto sul tavolo, poi scarti.' },
        { tipo: 'testo', titolo: 'Chi ha la precedenza', testo: 'Se più giocatori vogliono la stessa tessera, passa prima chi la usa per vincere (ron). Poi pon e kan. Il chii viene per ultimo. Dopo un pon il turno salta a chi ha chiamato.' },
        { tipo: 'testo', titolo: 'Il prezzo della chiamata', testo: 'Chiamare rende la mano aperta. Una mano aperta non può fare riichi né menzen tsumo, e alcuni yaku valgono meno. Chiama quando hai già uno yaku sicuro, come un tris di draghi o tutte semplici.\n\nDopo una chiamata non puoi scartare subito la tessera che hai preso (kuikae). Un kan fatto con quattro tessere tutte tue, invece, lascia la mano chiusa.' },
        { tipo: 'scelta', domanda: 'Il giocatore alla tua destra scarta il 5 di cerchi. Hai il 4 e il 6 di cerchi. Puoi chiamare chii?', tessere: '4p 6p',
          opzioni: ['Sì', 'No: il chii si fa solo con lo scarto di chi sta alla tua sinistra'], risposta: 1,
          spiegazione: 'Il chii è solo per lo scarto del giocatore che gioca subito prima di te, alla tua sinistra. Quello a destra gioca dopo di te.' },
        { tipo: 'scelta', domanda: 'Chi ti siede di fronte scarta il drago verde. Tu ne hai due. Che cosa puoi chiamare?', tessere: '6z 6z',
          opzioni: ['Pon', 'Chii', 'Niente: non è alla mia sinistra'], risposta: 0,
          spiegazione: 'Il pon si fa sullo scarto di chiunque. E un tris di draghi è anche uno yaku: buona chiamata.' },
        { tipo: 'scelta', domanda: 'Hai appena chiamato pon sul 3 di bambù. Che cosa non puoi scartare subito?',
          opzioni: ['Il quarto 3 di bambù', 'Un 4 di bambù', 'Un onore'], risposta: 0,
          spiegazione: 'Dopo una chiamata non si può buttare subito la stessa tessera presa: è il divieto di kuikae.' },
      ],
    },
    { comune: 'scarti', aggiungi: [
      { tipo: 'testo', titolo: 'Nel riichi', testo: 'Ricorda lo yaku: a volte conviene tenere un drago in coppia, o liberarsi di 1 e 9 per fare tanyao. Ma all\'inizio pensa soprattutto ad arrivare in attesa: con la mano chiusa il riichi ti dà sempre uno yaku.' } ] },
    {
      id: 'r-riichi', titolo: 'Dichiarare riichi', sommario: 'Pronto! Un yaku per ogni mano chiusa.',
      passi: [
        { tipo: 'testo', titolo: 'Che cos\'è', testo: 'Riichi vuol dire più o meno «pronto». Quando la mano è chiusa e ti manca una sola tessera, puoi dichiararlo: dici riichi, scarti la tessera girata di lato e metti 1.000 punti al centro del tavolo.\n\nIl riichi è uno yaku: anche una mano senza altri yaku ora può vincere.' },
        { tipo: 'testo', titolo: 'Che cosa cambia', testo: 'Da quel momento non puoi più cambiare la mano: peschi e, se non vinci, scarti la tessera appena pescata.\n\nSe vinci entro un giro, prima che tocchi di nuovo a te e senza chiamate di nessuno, hai anche l\'ippatsu: un han in più. E quando vinci scopri l\'ura-dora: le tessere sotto gli indicatori, altri dora possibili.' },
        { tipo: 'testo', titolo: 'Quando si può', testo: 'Servono quattro cose: mano chiusa, attesa di una tessera, almeno 1.000 punti e almeno quattro tessere ancora da pescare nel muro.' },
        { tipo: 'scarta', domanda: 'Hai pescato l\'Est: ora hai la coppia. Quale scarto ti mette in attesa, per dire riichi?', mano: '234m 567p 345s 1z 68m 3z', pesca: '1z', ottimo: ['3z'], buono: [],
          spiegazione: 'Via il vento Ovest: restano tre sequenze, la coppia di Est e 6-8 di caratteri, che aspetta il 7. Ora puoi dire riichi.' },
        { tipo: 'scelta', domanda: 'Hai chiamato pon sul 2 di cerchi e sei in attesa. Puoi dichiarare riichi?', mano: '[222p^] 345m 678s 55z 34s',
          opzioni: ['Sì', 'No: la mano è aperta'], risposta: 1,
          spiegazione: 'Il riichi si dichiara solo a mano chiusa. Con un pon la mano è aperta.' },
        { tipo: 'scelta', domanda: 'Hai detto riichi. Peschi una tessera che non ti fa vincere. Che cosa fai?',
          opzioni: ['La scarto', 'La tengo e scarto un\'altra tessera', 'Chiamo pon al prossimo scarto'], risposta: 0,
          spiegazione: 'Dopo il riichi la mano è bloccata: la tessera pescata, se non vince, si scarta. Puoi solo dichiarare un kan chiuso che non cambi l\'attesa.' },
      ],
    },
    {
      id: 'r-furiten', titolo: 'Furiten', sommario: 'Non si vince sullo scarto che hai già buttato.',
      passi: [
        { tipo: 'testo', titolo: 'La regola', testo: 'Non puoi vincere per ron su una tessera che hai già scartato tu. Anzi: se una qualsiasi delle tessere che aspetti è tra i tuoi scarti, non puoi fare ron su nessuna. Si chiama furiten, «attesa sporcata».\n\nPuoi sempre vincere per tsumo, pescando.' },
        { tipo: 'testo', titolo: 'Perché esiste', testo: 'Gli scarti di ognuno restano in vista. Chi gioca contro di te sa che le tessere che hai buttato sono sicure: con quelle non puoi vincere. Per questo gli scarti si mettono in file ordinate, davanti a sé.' },
        { tipo: 'testo', titolo: 'Gli altri due casi', testo: 'Se un altro scarta la tua tessera vincente e non dichiari ron, fino al tuo prossimo turno non puoi fare ron su niente.\n\nSe hai dichiarato riichi e lasci passare la tessera vincente, sei in furiten fino alla fine della mano.' },
        { tipo: 'scelta', domanda: 'Aspetti il 3 o il 6 di caratteri. Questi sono i tuoi scarti. Sei in furiten?', mano: '234m 567p 345s 66s 45m', scarti: '9p 1z 3m 8s',
          opzioni: ['Sì', 'No'], risposta: 0,
          spiegazione: 'Hai scartato il 3 di caratteri, che è una delle tue attese: non puoi fare ron né sul 3 né sul 6. Solo tsumo.' },
        { tipo: 'scelta', domanda: 'Stessa mano, altri scarti. Sei in furiten?', mano: '234m 567p 345s 66s 45m', scarti: '1s 2z 7p 9m',
          opzioni: ['Sì', 'No'], risposta: 1,
          spiegazione: 'Nessuna delle tue attese (3 e 6 di caratteri) è tra i tuoi scarti: puoi fare ron.' },
        { tipo: 'scelta', domanda: 'Sei in furiten. Che cosa puoi ancora fare?',
          opzioni: ['Vincere pescando io la tessera (tsumo)', 'Vincere sullo scarto di un altro (ron)', 'Niente, la mano è persa'], risposta: 0,
          spiegazione: 'Il furiten blocca solo il ron. Il tsumo resta sempre possibile.' },
      ],
    },
    {
      id: 'r-han', titolo: 'Contare gli han', sommario: 'Gli yaku più comuni e quanto valgono.',
      passi: [
        { tipo: 'testo', titolo: 'Gli han', testo: 'Il valore di una mano si misura in han. Ogni yaku vale uno o più han; ogni dora ne aggiunge uno. Ogni han in più raddoppia, più o meno, i punti.' },
        { tipo: 'testo', titolo: 'Da 1 han', testo: 'Riichi; menzen tsumo; tanyao (tutte semplici); yakuhai (tris di draghi, del tuo vento o del vento del giro); pinfu, la «mano piatta»: mano chiusa, quattro sequenze, coppia che non sia di draghi o di vento che valga, e attesa da due lati; iipeikō: due sequenze identiche, a mano chiusa.' },
        { tipo: 'testo', titolo: 'Da 2 han in su', testo: 'Sette coppie (chiitoitsu): 2. Tutti tris (toitoi): 2. Tre colori (sanshoku), la stessa sequenza nei tre semi: 2, 1 se aperta. Scala 1-9 in un seme (ittsū): 2, 1 se aperta. Un seme più onori (honitsu): 3, 2 se aperta. Un seme solo (chinitsu): 6, 5 se aperta.' },
        { tipo: 'testo', titolo: 'Sette coppie', testo: 'Una mano speciale: sette coppie tutte diverse, a mano chiusa. Non ha gruppi ma è completa lo stesso e vale 2 han.', tessere: '3355m 2266p 3344s 66z' },
        { tipo: 'punti', domanda: 'Dichiari riichi e vinci per ron sul 5 di bambù. Quanti han?', mano: '234567m 678p 345s 66s', vincente: '5s', modo: 'scarto', posto: '2z', giro: '1z', condizioni: ['riichi'],
          chiede: 'han', opzioni: [1, 2, 3, 4], risposta: 3, dettaglio: { yaku: ['riichi', 'pinfu', 'tanyao'], han: 3, fu: 30, punti: 3900 }, fonte: 'ricerca/riichi.md 7.3 X-12a',
          spiegazione: 'Riichi 1 + pinfu 1 (tutte sequenze, coppia di 6 di bambù senza valore, attesa 3-4 da due lati) + tanyao 1 (niente 1, 9 e onori) = 3 han.' },
        { tipo: 'punti', domanda: 'Mano aperta: hai chiamato 4-5-6 di bambù. Vinci per ron sul 9 di bambù. L\'indicatore del dora è il 6 di bambù. Quanti han?', mano: '33m 123s 123s 789s [456s<]', vincente: '9s', modo: 'scarto', posto: '2z', giro: '1z', dora: ['6s'],
          chiede: 'han', opzioni: [1, 2, 3, 4], risposta: 2, dettaglio: { yaku: ['ittsu (aperto)', 'dora 1'], han: 2, fu: 30, punti: 2000 }, fonte: 'ricerca/riichi.md 7.3 EMA-3a',
          spiegazione: 'La scala 1-9 di bambù (ittsū) a mano aperta vale 1 han. L\'indicatore 6 dice che il dora è il 7 di bambù, e ne hai uno: +1. Totale 2.' },
        { tipo: 'punti', domanda: 'Sette coppie, vinci per ron sul 4 di bambù. Quanti han?', mano: '3355m 2266p 3344s 66z', vincente: '4s', modo: 'scarto', posto: '2z', giro: '1z',
          chiede: 'han', opzioni: [1, 2, 3, 4], risposta: 2, dettaglio: { yaku: ['chiitoitsu'], han: 2, fu: 25, punti: 1600 }, fonte: 'ricerca/riichi.md 7.3 EMA-7a',
          spiegazione: 'Sette coppie diverse: chiitoitsu, 2 han. Niente tanyao: c\'è una coppia di draghi verdi.' },
      ],
    },
    {
      id: 'r-punti', titolo: 'Dai punti alla partita', sommario: 'Fu, tabella, mangan, e la tua prima partita.',
      passi: [
        { tipo: 'testo', titolo: 'I fu, in breve', testo: 'Oltre agli han ci sono i fu, piccoli punti di forma: tris chiusi, attese difficili, coppie di draghi. Il caso più comune è 30 fu: è quello di quasi ogni mano chiusa vinta per ron.\n\nIl contapunti dell\'app li calcola per te. All\'inizio ricorda solo 30.' },
        { tipo: 'testo', titolo: 'La tabella da ricordare', testo: 'Con 30 fu, se non sei il mazziere e vinci per ron: 1 han 1.000 punti, 2 han 2.000, 3 han 3.900, 4 han 7.700.\n\nDa 5 han in su conta solo il numero di han: 5 è mangan, 8.000. 6-7 haneman, 12.000. 8-10 baiman, 16.000. 11-12 sanbaiman, 24.000. 13 o più, yakuman: 32.000.\n\nIl mazziere prende una volta e mezzo: un mangan gli vale 12.000.' },
        { tipo: 'testo', titolo: 'Chi paga', testo: 'Ron: paga tutto chi ha scartato.\n\nTsumo: pagano tutti e tre. Se non sei il mazziere, lui paga il doppio degli altri: un mangan in tsumo fa 4.000 dal mazziere e 2.000 da ciascuno degli altri due. Se vinci da mazziere, pagano tutti uguale: 4.000 a testa.' },
        { tipo: 'punti', domanda: 'Non sei il mazziere. Riichi, pinfu e tanyao: 3 han, 30 fu, vinti per ron. Quanto ti pagano?', mano: '234567m 678p 345s 66s', vincente: '5s', modo: 'scarto', posto: '2z', giro: '1z', condizioni: ['riichi'],
          chiede: 'punti', opzioni: [2000, 3900, 5800, 8000], risposta: 3900, dettaglio: { yaku: ['riichi', 'pinfu', 'tanyao'], han: 3, fu: 30, punti: 3900 }, fonte: 'ricerca/riichi.md 7.3 X-12a',
          spiegazione: 'Dalla tabella: 3 han e 30 fu per chi non è mazziere fanno 3.900, pagati tutti da chi ha scartato.' },
        { tipo: 'punti', domanda: 'La stessa mano, ma ora sei tu il mazziere (Est). Quanto ti pagano?', mano: '234567m 678p 345s 66s', vincente: '5s', modo: 'scarto', posto: '1z', giro: '1z', condizioni: ['riichi'],
          chiede: 'punti', opzioni: [3900, 5200, 5800, 7700], risposta: 5800, dettaglio: { yaku: ['riichi', 'pinfu', 'tanyao'], han: 3, fu: 30, punti: 5800 }, fonte: 'ricerca/riichi.md 7.3 X-12b',
          spiegazione: 'Il mazziere prende una volta e mezzo: 3.900 diventa 5.800 (arrotondato al centinaio).' },
        { tipo: 'punti', domanda: 'Riichi, vinci al primo giro (ippatsu) pescando: sette coppie di semplici. Sono 6 han. Quanto incassi in tutto, se non sei il mazziere?', mano: '223355m 2266p 3344s', vincente: '4s', modo: 'pesca', posto: '2z', giro: '1z', condizioni: ['riichi', 'ippatsu'],
          chiede: 'incasso', opzioni: [8000, 12000, 16000, 18000], risposta: 12000, dettaglio: { yaku: ['menzen tsumo', 'riichi', 'ippatsu', 'tanyao', 'chiitoitsu'], han: 6, fu: 25, pagamenti: '6.000 dal mazziere, 3.000 da ciascuno degli altri due' }, fonte: 'ricerca/riichi.md 7.3 EMA-6',
          spiegazione: 'Tsumo 1 + riichi 1 + ippatsu 1 + tanyao 1 + sette coppie 2 = 6 han: è un haneman, 12.000. Il mazziere ne paga 6.000, gli altri due 3.000 ciascuno.' },
        { tipo: 'testo', titolo: 'La partita', testo: 'Una partita (hanchan) ha due giri, Est e Sud, di almeno quattro mani ciascuno. Il mazziere resta se vince o se è in attesa quando il muro finisce; altrimenti il ruolo passa a chi gli siede a destra.\n\nSe il muro finisce e nessuno ha vinto, chi è in attesa riceve 3.000 punti in tutto da chi non lo è. Alla fine vince chi ha più punti.\n\nOra prova una partita contro il computer, con gli aiuti accesi: l\'app ti segnala attese, yaku e furiten.' },
      ],
    },
  ];

  // ===================================================================== HONG KONG
  var hongkong = [
    { comune: 'semi', aggiungi: [
      { tipo: 'testo', titolo: 'In cantonese', testo: 'Caratteri: 萬 maan6. Cerchi: 筒 tung4. Bambù: 索 sok3. I numeri dopo le sillabe indicano il tono: aiutano chi vuole pronunciarle bene.' } ] },
    { comune: 'onori', aggiungi: [
      { tipo: 'testo', titolo: 'In cantonese', testo: 'Venti: 東 dung1, 南 naam4, 西 sai1, 北 bak1. Draghi: 白 baak6 (bianco), 發 faat3 (verde), 紅中 hung4 zung1 (rosso).' } ] },
    { comune: 'fiori', aggiungi: [
      { tipo: 'testo', titolo: 'A Hong Kong', testo: 'Qui fiori e stagioni si usano tutti e otto e danno punti, soprattutto quelli con il numero del tuo posto. Lo vedrai nella lezione 10.' } ] },
    { comune: 'mano', aggiungi: [
      { tipo: 'testo', titolo: 'In cantonese', testo: 'Sequenza: chow (順子 seon6 zi2). Tris: pung (刻子 haak1 zi2). Quadris: kong (槓子 gong3 zi2). La coppia si chiama 眼 ngaan5, «gli occhi».' } ] },
    {
      id: 'h-tavolo', titolo: 'Il tavolo e il turno', sommario: 'Posti, muro, pesca e scarto.',
      passi: [
        { tipo: 'testo', titolo: 'Posti e venti', testo: 'Si gioca in quattro con tutte le 144 tessere. Ognuno ha un vento del posto; chi è Est è il mazziere (莊家 zong1 gaa1).\n\nSi gira in senso antiorario: Est, poi Sud alla sua destra, Ovest di fronte, Nord alla sua sinistra. Nel primo giro anche il vento del giro, il vento prevalente (圈風 hyun1 fung1), è l\'Est.', tessere: '1z 2z 3z 4z' },
        { tipo: 'testo', titolo: 'Il muro e la mano', testo: 'Ognuno costruisce davanti a sé un muro di 18 pile da due. Il mazziere tira i dadi per decidere dove aprirlo. Tutti prendono 13 tessere, il mazziere 14.\n\nPoi, a partire da Est, ognuno mostra i fiori che ha e li rimpiazza pescando dalla coda del muro.' },
        { tipo: 'testo', titolo: 'Il turno', testo: 'Il mazziere scarta per primo. Poi, a turno: peschi dalla testa del muro (se è un fiore, lo scopri e peschi dalla coda) e scarti una tessera, scoperta, in mezzo al tavolo.\n\nNon c\'è muro morto: si pesca fino all\'ultima tessera. Se il muro finisce e nessuno ha vinto, la mano è nulla e il mazziere resta.' },
        { tipo: 'testo', titolo: 'Chi resta mazziere', testo: 'Se vince il mazziere, resta mazziere. Se vince un altro, il ruolo passa a chi siede alla destra del mazziere e tutti i venti del posto scalano di uno.' },
        { tipo: 'scelta', domanda: 'Sei Ovest. Chi gioca subito prima di te?',
          opzioni: ['Sud', 'Nord', 'Est'], risposta: 0,
          spiegazione: 'L\'ordine è Est, Sud, Ovest, Nord: prima di Ovest gioca Sud, che ti siede a sinistra.' },
        { tipo: 'tocca', domanda: 'Sei Nord. Tocca il tuo vento del posto.', tessere: '1z 2z 3z 4z', risposta: ['4z'],
          spiegazione: 'N, il vento Nord.' },
        { tipo: 'scelta', domanda: 'Il mazziere vince la mano. Chi fa il mazziere nella mano dopo?',
          opzioni: ['Lo stesso giocatore', 'Il giocatore alla sua destra', 'Chi ha più punti'], risposta: 0,
          spiegazione: 'A Hong Kong il mazziere che vince resta al suo posto.' },
      ],
    },
    { comune: 'attese' },
    {
      id: 'h-chiamate', titolo: 'Chow, pung, kong e la vittoria', sommario: 'Prendere lo scarto: chi, quando e con che precedenza.',
      passi: [
        { tipo: 'testo', titolo: 'Prendere lo scarto', testo: 'Chow (上 soeng5): completi una sequenza con lo scarto di chi gioca subito prima di te, il giocatore alla tua sinistra (上家 soeng6 gaa1). Solo da lui.\n\nPung (碰 pung3): hai due tessere uguali e prendi la terza, da chiunque.\n\nKong (槓 gong3): hai tre uguali e prendi la quarta; poi peschi un rimpiazzo dalla coda.' },
        { tipo: 'testo', titolo: 'Precedenze', testo: 'Vincere (食糊 sik6 wu4) batte tutto, e si può vincere sullo scarto di chiunque. Poi vengono pung e kong. Il chow viene per ultimo.\n\nDopo la chiamata mostri il gruppo e scarti; il turno riparte da chi ti siede a destra.' },
        { tipo: 'testo', titolo: 'Due divieti', testo: 'Dopo una chiamata non puoi scartare subito la tessera che hai preso, né quella che farebbe la stessa sequenza dall\'altra parte (食換).\n\nSe rinunci a vincere su uno scarto, non puoi vincere sugli scarti fino alla tua prossima pesca, salvo per una mano che valga di più (過水 gwo3 seoi2, «acqua passata»).' },
        { tipo: 'scelta', domanda: 'Il giocatore alla tua destra scarta il 5 di cerchi. Hai il 4 e il 6. Puoi chiamare chow?', tessere: '4p 6p',
          opzioni: ['Sì', 'No: il chow si fa solo con lo scarto di chi sta alla tua sinistra'], risposta: 1,
          spiegazione: 'Il chow è solo per lo scarto del 上家, il giocatore subito prima di te, alla tua sinistra.' },
        { tipo: 'scelta', domanda: 'Tre giocatori vogliono lo stesso 5 di bambù: uno per un chow, uno per un pung, uno per vincere. Chi lo prende?',
          opzioni: ['Chi vince', 'Chi fa pung', 'Chi fa chow'], risposta: 0,
          spiegazione: 'La vittoria ha sempre la precedenza, poi il pung, per ultimo il chow.' },
        { tipo: 'scelta', domanda: 'Hai chiamato chow sul 6 di caratteri usando il 4 e il 5. Quali tessere non puoi scartare subito?', tessere: '4m 5m 6m',
          opzioni: ['Il 6 e il 3 di caratteri', 'Solo il 4 di caratteri', 'Il 7 di caratteri'], risposta: 0,
          spiegazione: 'Non puoi buttare la tessera presa (il 6) né quella che con 4-5 farebbe un\'altra sequenza (il 3): sarebbe un cambio, vietato.' },
      ],
    },
    { comune: 'scarti', aggiungi: [
      { tipo: 'testo', titolo: 'A Hong Kong', testo: 'Ricorda i 3 faan che servono per vincere (prossima lezione). Una mano tutta chiusa, senza fiori, ne ha già 2 di bonus: arrivare in fretta conta più di ogni altra cosa.' } ] },
    {
      id: 'h-tre-faan', titolo: 'Servono 3 faan', sommario: 'La soglia per vincere e i faan di ogni giorno.',
      passi: [
        { tipo: 'testo', titolo: 'Il faan', testo: 'A Hong Kong il valore di una mano si conta in faan (番 faan1). Per vincere ne servono almeno 3.\n\nUna mano completa con meno di 3 faan non si dichiara: sarebbe una vittoria falsa.' },
        { tipo: 'testo', titolo: 'I faan di ogni giorno', testo: 'Vincere pescando (自摸 zi6 mo1): 1.\nMano chiusa, senza chiamate e senza kong (門前清 mun4 cin4 cing1): 1.\nNessun fiore e nessuna stagione (無花 mou4 faa1): 1.\nTutte sequenze (平糊 ping4 wu4): 1.\nTutti tris (對對糊 deoi3 deoi3 wu4): 3.\nTris di drago: 1 ciascuno. Tris del tuo vento: 1. Tris del vento del giro: 1.\n\nLa coppia, anche di draghi, non dà faan.' },
        { tipo: 'testo', titolo: 'Fai la somma', testo: 'Una mano di sole sequenze, chiusa, senza fiori, vinta su scarto: 1 + 1 + 1 = 3. Vale!\n\nLa stessa mano con un fiore che non è del tuo vento: 2 faan, non basta. Ma se la vinci pescando torni a 3.' },
        { tipo: 'punti', domanda: 'Sei Sud, nessun fiore. Vinci sullo scarto del 3 di caratteri. Quanti faan?', mano: '123m 456m 789p 234s 66p', vincente: '3m', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'faan', opzioni: [1, 2, 3, 4], risposta: 3, dettaglio: { voci: ['平糊 1', '門前清 1', '無花 1'], faan: 3, valore: 8 }, fonte: 'ricerca/hongkong.md 7.3 T01',
          spiegazione: 'Tutte sequenze 1 + mano chiusa 1 + nessun fiore 1 = 3: proprio il minimo.' },
        { tipo: 'scelta', domanda: 'Stessa mano, stessa vittoria su scarto, ma davanti a te c\'è il crisantemo (fiore 3). Puoi vincere?', mano: '123m 456m 789p 234s 66p', tessere: 'f7',
          opzioni: ['Sì', 'No: i faan sono solo 2'], risposta: 1,
          spiegazione: 'Il fiore 3 è di Ovest, non tuo: non vale niente e ti toglie il faan del «nessun fiore». Restano 2 faan, sotto il minimo.' },
        { tipo: 'punti', domanda: 'Sei Sud. Hai scoperti un tris di draghi rossi e uno di vento Sud; vinci sullo scarto del 4 di caratteri. Nessun fiore. Quanti faan?', mano: '[777z^] [222z^] 555s 999p 44m', vincente: '4m', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'faan', opzioni: [3, 4, 5, 6], risposta: 6, dettaglio: { voci: ['對對糊 3', '番牌 1', '門風 1', '無花 1'], faan: 6, valore: 32 }, fonte: 'ricerca/hongkong.md 7.3 T09',
          spiegazione: 'Tutti tris 3 + drago rosso 1 + vento del posto (Sud) 1 + nessun fiore 1 = 6.' },
      ],
    },
    {
      id: 'h-fiori-punti', titolo: 'Fiori del tuo vento e bonus', sommario: 'Quando fiori, stagioni e vittorie speciali danno faan.',
      passi: [
        { tipo: 'testo', titolo: 'Il fiore del tuo posto', testo: 'Ogni fiore e ogni stagione ha un numero: 1 Est, 2 Sud, 3 Ovest, 4 Nord. Se il numero è quello del tuo vento del posto vale 1 faan (正花 zing3 faa1).\n\nPuoi averne due: la stagione e il fiore con il tuo numero. Gli altri non valgono niente, ma ti tolgono il faan del «nessun fiore».', tessere: 'f2 f6' },
        { tipo: 'testo', titolo: 'Le serie complete', testo: 'Tutte e quattro le stagioni, oppure tutti e quattro i fiori: 2 faan (一台花 jat1 toi4 faa1), al posto dei singoli.\n\nSette tessere tra fiori e stagioni: vinci subito, 3 faan. Tutte e otto: vinci subito, 8 faan.' },
        { tipo: 'testo', titolo: 'Vittorie speciali', testo: 'Vinci con la tessera pescata dopo un kong (槓上開花 gong3 soeng6 hoi1 faa1): 1 faan in più, oltre a quello della pesca. Lo stesso con il rimpiazzo di un fiore (花上自摸).\n\nVinci con l\'ultima tessera del muro (海底撈月 hoi2 dai2 lou1 jyut6): +1.\n\nVinci con la tessera che un altro aggiunge al suo pung per fare kong (搶槓 coeng2 gong3, «rubare il kong»): +1, e paga tutto lui.' },
        { tipo: 'tocca', domanda: 'Sei Sud. Tocca tutte le tessere che ti danno un faan.', tessere: 'f1 f2 f3 f5 f6 f8', risposta: ['f2', 'f6'], tutte: true,
          spiegazione: 'Il 2 è il numero di Sud: la stagione SUMMER e il fiore ORCHID.' },
        { tipo: 'punti', domanda: 'Sei Sud con SUMMER e ORCHID. Mano chiusa di sole sequenze, vinta sullo scarto del 4 di caratteri. Quanti faan?', mano: '234m 567m 123p 789s 33s', vincente: '4m', modo: 'scarto', posto: '2z', giro: '1z', fiori: ['f2', 'f6'],
          chiede: 'faan', opzioni: [2, 3, 4, 5], risposta: 4, dettaglio: { voci: ['平糊 1', '門前清 1', '正花 1', '正花 1'], faan: 4, valore: 16 }, fonte: 'ricerca/hongkong.md 7.3 T05 (fiori nella notazione dell\'app)',
          spiegazione: 'Tutte sequenze 1 + mano chiusa 1 + due fiori del tuo vento 2 = 4. Niente «nessun fiore», perché ne hai.' },
        { tipo: 'punti', domanda: 'Sei Est con tutti e quattro i fiori. Mano chiusa di sole sequenze, vinci pescando. Quanti faan?', mano: '234m 567m 123p 789s 33s', vincente: '4m', modo: 'pesca', posto: '1z', giro: '1z', fiori: ['f5', 'f6', 'f7', 'f8'],
          chiede: 'faan', opzioni: [4, 5, 6, 7], risposta: 5, dettaglio: { voci: ['平糊 1', '自摸 1', '門前清 1', '一台花 2'], faan: 5, valore: 24 }, fonte: 'ricerca/hongkong.md 7.3 T06 (fiori nella notazione dell\'app)',
          spiegazione: 'Tutte sequenze 1 + pesca 1 + mano chiusa 1 + serie dei quattro fiori 2 = 5. Il fiore 1 non si conta a parte: è già dentro la serie.' },
      ],
    },
    {
      id: 'h-mani-grandi', titolo: 'Le mani grandi', sommario: 'Un seme, draghi, venti e mani limite.',
      passi: [
        { tipo: 'testo', titolo: 'Un seme solo', testo: 'Un seme più onori (混一色 wan6 jat1 sik1): 3 faan.\n\nUn solo seme, senza onori (清一色 cing1 jat1 sik1): 7 faan.\n\nSono le mani grandi che si vedono più spesso: se a metà mano hai molte tessere di un seme, puntaci.' },
        { tipo: 'testo', titolo: 'Draghi e venti', testo: 'Piccoli tre draghi (小三元 siu2 saam1 jyun4): due tris di draghi e la coppia del terzo, 5 faan in tutto.\n\nGrandi tre draghi (大三元 daai6 saam1 jyun4): tutti e tre in tris, 8 in tutto.\n\nPiccoli quattro venti (小四喜 siu2 sei3 hei2): tre tris di venti e la coppia del quarto, 6.' },
        { tipo: 'testo', titolo: 'Le mani limite e il tetto', testo: 'Alcune mani valgono subito il massimo, 10 faan: tutti onori, solo 1 e 9, nove porte, tredici orfani (十三么 sap6 saam1 jiu1: un 1 e un 9 di ogni seme, ogni onore, più una copia di uno di questi), grandi quattro venti, quattro kong, quattro tris nascosti, mano del cielo e mano della terra.\n\nIl tetto è 10: anche una mano da 12 faan ne vale 10.', tessere: '19m 19p 19s 1234567z' },
        { tipo: 'punti', domanda: 'Sei Ovest, giro di Sud. Un seme solo più onori, con un tris di draghi bianchi; vinci pescando l\'Est. Nessun fiore. Quanti faan?', mano: '123m 456m 789m 555z 11z', vincente: '1z', modo: 'pesca', posto: '3z', giro: '2z', fiori: [],
          chiede: 'faan', opzioni: [5, 6, 7, 8], risposta: 7, dettaglio: { voci: ['混一色 3', '番牌 1', '自摸 1', '門前清 1', '無花 1'], faan: 7, valore: 48 }, fonte: 'ricerca/hongkong.md 7.3 T10',
          spiegazione: 'Un seme più onori 3 + drago bianco 1 + pesca 1 + mano chiusa 1 + nessun fiore 1 = 7. La coppia di Est non vale: non è il tuo vento né quello del giro.' },
        { tipo: 'punti', domanda: 'Sei Ovest. Due tris di draghi scoperti, coppia di draghi rossi, il resto bambù. Vinci sullo scarto del drago rosso. Nessun fiore. Quanti faan?', mano: '[555z^] [666z^] 234s 567s 77z', vincente: '7z', modo: 'scarto', posto: '3z', giro: '1z', fiori: [],
          chiede: 'faan', opzioni: [6, 7, 8, 9], risposta: 9, dettaglio: { voci: ['混一色 3', '番牌 2', '小三元 +3', '無花 1'], faan: 9, valore: 96 }, fonte: 'ricerca/hongkong.md 7.3 T13',
          spiegazione: 'Piccoli tre draghi 5 (i due tris compresi) + un seme più onori 3 + nessun fiore 1 = 9.' },
        { tipo: 'completa', domanda: 'Questa mano è completa?', mano: '19m 19p 19s 1234567z 1m', risposta: true,
          spiegazione: 'Sono i tredici orfani: un 1 e un 9 per seme, tutti e sette gli onori e un secondo 1 di caratteri. Mano limite: 10 faan.' },
      ],
    },
    {
      id: 'h-pagamenti', titolo: 'Dai faan ai punti, e la partita', sommario: 'La tabella, chi paga, come finisce.',
      passi: [
        { tipo: 'testo', titolo: 'La tabella', testo: 'I faan diventano punti con una tabella. Fino a 4 il valore raddoppia: 3 faan valgono 8, 4 valgono 16. Poi cresce più piano: 5 = 24, 6 = 32, 7 = 48, 8 = 64, 9 = 96, 10 = 128.' },
        { tipo: 'testo', titolo: 'Chi paga', testo: 'Su scarto paga tutto chi ha scartato: il valore intero della tabella.\n\nSe vinci pescando pagano tutti e tre, metà ciascuno: con 3 faan 4 a testa, 12 in tutto.\n\nIl mazziere non paga e non prende di più.' },
        { tipo: 'punti', domanda: 'Mano da 4 faan vinta pescando. Quanto incassi in tutto?', mano: '123m 456m 789p 234s 66p', vincente: '3m', modo: 'pesca', posto: '2z', giro: '1z', fiori: [],
          chiede: 'incasso', opzioni: [12, 16, 24, 32], risposta: 24, dettaglio: { voci: ['平糊 1', '自摸 1', '門前清 1', '無花 1'], faan: 4, valore: 16, pagamenti: '8 da ciascuno dei tre' }, fonte: 'ricerca/hongkong.md 7.3 T02',
          spiegazione: '4 faan valgono 16. Con la pesca ognuno dei tre paga la metà, 8: in tutto 24.' },
        { tipo: 'scelta', domanda: 'Vinci su scarto con una mano da 5 faan. Quanto paga chi ha scartato?',
          opzioni: ['24', '12', '32'], risposta: 0,
          spiegazione: '5 faan valgono 24 e su scarto paga tutto chi ha scartato.' },
        { tipo: 'testo', titolo: 'La partita', testo: 'Ognuno parte con 1.000 punti; le asticelle del set vanno benissimo come segnapunti. La partita più semplice è un giro: finisce quando ognuno è stato mazziere e ha passato la mano. Vince chi ha più punti.\n\nOra prova una partita contro il computer, con gli aiuti accesi.' },
      ],
    },
  ];

  // ===================================================================== CINESE UFFICIALE (MCR)
  var mcr = [
    { comune: 'semi', aggiungi: [
      { tipo: 'testo', titolo: 'In cinese', testo: 'Caratteri: 萬 wàn. Cerchi: 筒 tǒng. Bambù: 條 tiáo. Sono i nomi che sentirai al tavolo e nei tornei.' } ] },
    { comune: 'onori', aggiungi: [
      { tipo: 'testo', titolo: 'In cinese', testo: 'Venti: 東 dōng, 南 nán, 西 xī, 北 běi. Draghi: 中 zhōng (rosso), 發 fā (verde), 白 bái (bianco).' } ] },
    { comune: 'fiori', aggiungi: [
      { tipo: 'testo', titolo: 'Nel cinese ufficiale', testo: 'Qui ogni fiore e ogni stagione vale 1 punto, qualunque sia il numero. Ma i fiori non aiutano a raggiungere il minimo per vincere: lo vedrai nella lezione 8.' } ] },
    { comune: 'mano', aggiungi: [
      { tipo: 'testo', titolo: 'In cinese', testo: 'Sequenza: chow (顺子 shùnzi). Tris: pung (刻子 kèzi). Quadris: kong (杠子 gàngzi). Coppia: 将 jiàng. Nel cinese ufficiale ci sono anche mani di forma speciale, come le sette coppie: arriveranno più avanti.' } ] },
    {
      id: 'm-tavolo', titolo: 'Il turno e le chiamate', sommario: 'Chī, pèng, gàng e hú.',
      passi: [
        { tipo: 'testo', titolo: 'Si comincia', testo: 'Il cinese ufficiale (国标麻将 guóbiāo májiàng) si gioca con tutte le 144 tessere. Est è il mazziere (庄 zhuāng) e comincia con 14 tessere, gli altri con 13. Si gira in senso antiorario.\n\nPrima di cominciare ognuno sostituisce i fiori che ha, pescando dalla coda del muro.' },
        { tipo: 'testo', titolo: 'Le chiamate', testo: 'Chī (吃): completi una sequenza con lo scarto di chi gioca prima di te, alla tua sinistra. Solo da lui.\n\nPèng (碰): due uguali più lo scarto di chiunque.\n\nGàng (杠): tre uguali più lo scarto; poi peschi un rimpiazzo dalla coda.\n\nHú (和): vinci. Batte tutte le altre chiamate; se due vogliono vincere sulla stessa tessera, vince il primo dopo chi l\'ha scartata.' },
        { tipo: 'testo', titolo: 'Che cosa qui non c\'è', testo: 'Non c\'è il furiten: puoi vincere anche su una tessera che hai scartato tu.\n\nNon c\'è il muro morto: si pesca fino all\'ultima tessera.\n\nIl mazziere non ha bonus e dopo ogni mano il ruolo passa a destra, anche se ha vinto.' },
        { tipo: 'scelta', domanda: 'Tre turni fa hai scartato il 4 di cerchi. Ora lo scarta un altro e ti completa la mano. Puoi vincere?', tessere: '4p',
          opzioni: ['Sì', 'No, l\'avevo scartato io'], risposta: 0,
          spiegazione: 'Nel cinese ufficiale il furiten non esiste: puoi fare hú anche su una tessera che hai scartato.' },
        { tipo: 'scelta', domanda: 'Sullo stesso 5 di bambù uno chiama chī e un altro pèng. Chi lo prende?',
          opzioni: ['Chi chiama pèng', 'Chi chiama chī', 'Il primo che ha parlato'], risposta: 0,
          spiegazione: 'Il pèng (e il gàng) passa davanti al chī. Solo l\'hú batte il pèng.' },
        { tipo: 'scelta', domanda: 'Il mazziere ha vinto la mano. Chi fa il mazziere nella mano dopo?',
          opzioni: ['Il giocatore alla sua destra', 'Resta lui', 'Chi ha perso di più'], risposta: 0,
          spiegazione: 'Nel cinese ufficiale il mazziere cambia a ogni mano, chiunque vinca: tocca a chi gli siede a destra.' },
      ],
    },
    { comune: 'attese', aggiungi: [
      { tipo: 'testo', titolo: 'Nel cinese ufficiale', testo: 'Qui l\'attesa dà anche punti: di bordo (边张 biān zhāng), a buco (坎张 kǎn zhāng) e sulla coppia (单钓将 dān diào jiàng) valgono 1 punto ciascuna, ma solo se aspetti quella tessera e nessun\'altra.' } ] },
    { comune: 'scarti', aggiungi: [
      { tipo: 'testo', titolo: 'Nel cinese ufficiale', testo: 'Qui conta anche la meta: servono 8 punti per vincere. Dalla prossima lezione impari a scegliere presto a quale combinazione puntare, e a scartare di conseguenza.' } ] },
    {
      id: 'm-otto', titolo: 'Servono 8 punti', sommario: 'La soglia, la mano senza fān e le strade più facili.',
      passi: [
        { tipo: 'testo', titolo: 'La soglia', testo: 'Nel cinese ufficiale ogni combinazione che dà punti si chiama fān (番). Ce ne sono 81, da 1 a 88 punti.\n\nPer vincere la mano deve valere almeno 8 punti, senza contare i fiori.' },
        { tipo: 'testo', titolo: 'La mano senza fān', testo: 'C\'è un\'eccezione: una mano completa che non ha nessun fān vale 8 da sola (无番和 wú fān hú, la «mano senza fān»).\n\nMa basta un fān piccolo, anche la pesca da 1 punto, e non è più «senza fān»: vale 1 e non può vincere.\n\nAttenzione ai fān che non si vedono: una mano senza venti e senza draghi ha già «nessun onore» (无字 wú zì), 1 punto.' },
        { tipo: 'testo', titolo: 'Le strade per l\'8', testo: 'Scala mista (花龙 huā lóng): 1-2-3, 4-5-6, 7-8-9 in tre semi diversi = 8.\n\nTriplo chow misto (三色三同顺): la stessa sequenza nei tre semi = 8.\n\nScala pura (清龙 qīng lóng): 1-9 in un seme solo = 16.\n\nSeme più onori (混一色 hùn yī sè) 6 + un tris di draghi 2 = 8.\n\nSette coppie (七对 qī duì) = 24.', tessere: '123m 456p 789s' },
        { tipo: 'testo', titolo: 'I fiori', testo: 'Ogni fiore o stagione vale 1 punto in più, ma solo dopo che la mano ha raggiunto 8 senza di loro.' },
        { tipo: 'scelta', domanda: 'Questa mano non ha nessun fān. La vinci sullo scarto del 4 di cerchi. Vale?', mano: '[234m<] 456p 678s 777p 44z',
          opzioni: ['Sì, vale 8: mano senza fān', 'No, vale 0'], risposta: 0,
          spiegazione: 'Una mano completa senza nessun fān vale 8 (无番和): è esattamente il minimo.' },
        { tipo: 'scelta', domanda: 'La stessa mano, ma il 4 di cerchi lo peschi tu. Vale?', mano: '[234m<] 456p 678s 777p 44z',
          opzioni: ['Sì, vale 9', 'No: ora ha un fān da 1 punto e non è più «senza fān»'], risposta: 1,
          spiegazione: 'La pesca (自摸) è un fān da 1 punto. Con un fān la mano non è più «senza fān»: vale 1, sotto la soglia.' },
        { tipo: 'punti', domanda: 'Hai scoperto un tris di draghi verdi. Vinci sullo scarto del 9 di bambù. Quanti punti?', mano: '[666z^] 123m 456p 789s 44z', vincente: '9s', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [8, 10, 14, 16], risposta: 16, dettaglio: { fan: ['Scala mista 8', 'Cinque tipi 6', 'Pung di drago 2'], punti: 16 }, fonte: 'ricerca/mcr.md 7.2 E03',
          spiegazione: 'Scala mista 8 (1-2-3, 4-5-6, 7-8-9 in tre semi) + cinque tipi 6 (caratteri, cerchi, bambù, venti e draghi tutti presenti) + pung di drago 2 = 16.' },
      ],
    },
    {
      id: 'm-fan-chow', titolo: 'I fān delle sequenze', sommario: 'Scale, chow uguali e chow a scala.',
      passi: [
        { tipo: 'testo', titolo: 'Le più comuni', testo: 'Tutti chow (平和 píng hú): quattro sequenze e coppia di numeri, 2.\nDue chow uguali nello stesso seme (一般高 yī bān gāo): 1.\nStessa sequenza in due semi (喜相逢 xǐ xiāng féng): 1.\nScala corta, due chow di fila nello stesso seme come 1-2-3 e 4-5-6 (连六 lián liù): 1.\n1-2-3 e 7-8-9 nello stesso seme (老少副 lǎo shào fù): 1.' },
        { tipo: 'testo', titolo: 'Le grandi', testo: 'Scala mista: 8. Triplo chow misto: 8. Scala pura: 16.\nTre chow a scala in tre semi, come 1-2-3, 2-3-4, 3-4-5 (三色三步高): 6.\nTre chow a scala nello stesso seme (一色三步高): 16.' },
        { tipo: 'testo', titolo: 'Non contare due volte', testo: 'Se un fān ne contiene un altro per forza, conti solo il più grande. La scala pura 1-9 contiene la scala corta 1-6: vale solo la scala pura.\n\nE una sequenza già usata per un fān si può riusare una volta sola per un altro: il contapunti lo fa per te.' },
        { tipo: 'punti', domanda: 'Hai preso 1-2-3 di bambù. Vinci sullo scarto del 5 di cerchi. Quanti punti?', mano: '[123s<] 456s 234m 345p 55m', vincente: '5p', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [6, 8, 9, 11], risposta: 9, dettaglio: { fan: ['Tre chow misti a scala 6', 'Tutti chow 2', 'Scala corta 1'], punti: 9 }, fonte: 'ricerca/mcr.md 7.2 E02',
          spiegazione: '1-2-3 bambù, 2-3-4 caratteri, 3-4-5 cerchi: tre chow a scala in tre semi, 6. Tutti chow 2. 1-2-3 e 4-5-6 di bambù: scala corta 1. Totale 9.' },
        { tipo: 'punti', domanda: 'Mano tutta nascosta, vinta sullo scarto del 4 di cerchi. Quanti punti, fiori esclusi?', mano: '123m 456m 789m 234p 55s', vincente: '4p', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [16, 18, 20, 22], risposta: 20, dettaglio: { fan: ['Scala pura 16', 'Tutti chow 2', 'Mano nascosta 2'], punti: 20 }, fonte: 'ricerca/mcr.md 7.2 E13 (senza i 2 fiori)',
          spiegazione: 'Scala pura 1-9 di caratteri 16 + tutti chow 2 + mano nascosta vinta su scarto 2 = 20.' },
      ],
    },
    {
      id: 'm-fan-pung', titolo: 'Tris, onori e kong', sommario: 'Pung, draghi, venti, pung nascosti.',
      passi: [
        { tipo: 'testo', titolo: 'I pung', testo: 'Tutti pung (碰碰和 pèng pèng hú): 6.\nPung di drago (箭刻 jiàn kè): 2 ciascuno. Due pung di draghi (双箭刻): 6.\nPung del vento del giro (圈风刻): 2. Pung del tuo vento (门风刻): 2.\nPung di 1, di 9 o di un vento che non vale (幺九刻 yāo jiǔ kè): 1. Per i draghi no: hanno già i loro 2.\nStesso numero in due semi, come 5-5-5 di cerchi e di bambù (双同刻): 2.' },
        { tipo: 'testo', titolo: 'Nascosti o no', testo: 'Un pung è nascosto se l\'hai fatto con tessere pescate. Due pung nascosti valgono 2, tre ne valgono 16.\n\nAttenzione: se chiudi un pung con lo scarto di un altro, anche nella vittoria, quel pung conta come scoperto.' },
        { tipo: 'testo', titolo: 'I kong', testo: 'Un kong scoperto vale 1, uno nascosto 2. Ricorda: dopo un kong peschi un rimpiazzo dalla coda, e se con quello vinci (杠上开花 gàng shàng kāi huā) prendi 8 punti.' },
        { tipo: 'punti', domanda: 'Hai scoperto un tris di draghi rossi. Vinci sullo scarto del 9 di caratteri. Quanti punti?', mano: '[777z^] 666z 123m 789m 88s', vincente: '9m', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [6, 8, 10, 12], risposta: 8, dettaglio: { fan: ['Due pung di draghi 6', '1-2-3 e 7-8-9 nello stesso seme 1', 'Un seme mancante 1'], punti: 8 }, fonte: 'ricerca/mcr.md 7.2 E04',
          spiegazione: 'Due pung di draghi 6 (al posto dei due pung singoli) + 1-2-3 e 7-8-9 di caratteri 1 + manca il seme dei cerchi 1 = 8. Proprio il minimo.' },
        { tipo: 'scelta', domanda: 'Hai in mano 5-5 di cerchi e vinci sullo scarto del terzo 5 di cerchi, che chiude il pung. Quel pung è nascosto?', tessere: '5p 5p 5p',
          opzioni: ['No: chiuso da uno scarto conta come scoperto', 'Sì: era in mano'], risposta: 0,
          spiegazione: 'Un pung completato dallo scarto di un altro conta come scoperto, anche quando è la tessera della vittoria. Se il 5 lo peschi tu, invece, resta nascosto.' },
      ],
    },
    {
      id: 'm-fan-semi', titolo: 'Semi e modo di vincere', sommario: 'Un seme, semplici, sette coppie, pesca e attese.',
      passi: [
        { tipo: 'testo', titolo: 'I semi', testo: 'Seme più onori (混一色): 6. Un solo seme (清一色 qīng yī sè): 24.\nManca un seme dei tre (缺一门): 1. Nessun onore (无字): 1. Tutte semplici (断幺 duàn yāo): 2.\nOgni gruppo e la coppia con un 1, un 9 o un onore (全带幺): 4.\nSette coppie (七对 qī duì): 24; qui anche quattro tessere uguali valgono due coppie.' },
        { tipo: 'testo', titolo: 'Come hai vinto', testo: 'Pesca (自摸 zì mō): 1.\nMano nascosta vinta su scarto (门前清 mén qián qīng): 2.\nMano nascosta vinta pescando (不求人 bù qiú rén): 4, al posto di 1 + 2.\nAttesa di bordo, a buco o sulla coppia: 1, se aspettavi una tessera sola.\nUltima copia di una tessera, con le altre tre già in vista (和绝张): 4.\nUltima tessera del muro: 8. Rimpiazzo del kong: 8. Kong rubato: 8.' },
        { tipo: 'punti', domanda: 'Sette coppie: vinci sullo scarto del 4 di bambù. Quanti punti?', mano: '11m 55m 77m 22p 88p 44s 66z', vincente: '4s', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [8, 24, 26, 28], risposta: 24, dettaglio: { fan: ['Sette coppie 24'], punti: 24 }, fonte: 'costruito su ricerca/mcr.md E15 (con una coppia di draghi verdi: senza onori si aggiungerebbe «niente onori», 1 punto)',
          spiegazione: 'Le sette coppie valgono 24. Mano nascosta e attesa sulla coppia sono già comprese: non si aggiungono. Ci sono tutti e tre i semi e un onore, quindi niente «seme mancante» e niente «nessun onore».' },
        { tipo: 'punti', domanda: 'La mano della scala pura (1-9 di caratteri, 2-3-4 di cerchi, coppia di 5 di bambù), tutta nascosta, ma ora il 4 di cerchi lo peschi tu. Quanti punti, fiori esclusi?', mano: '123m 456m 789m 234p 55s', vincente: '4p', modo: 'pesca', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [19, 20, 21, 22], risposta: 22, dettaglio: { fan: ['Scala pura 16', 'Tutto nascosto 4', 'Tutti chow 2'], punti: 22 }, fonte: 'ricerca/mcr.md 7.2 E14',
          spiegazione: 'Scala pura 16 + tutti chow 2 + mano nascosta vinta pescando 4 (che sostituisce pesca 1 e mano nascosta 2) = 22.' },
      ],
    },
    {
      id: 'm-pagamenti', titolo: 'I pagamenti e la partita', sommario: '8 a testa più il valore della mano.',
      passi: [
        { tipo: 'testo', titolo: '8 più i punti', testo: 'Chi vince prende 8 punti da ognuno, più il valore della mano.\n\nSu scarto: chi ha scartato paga 8 + i punti della mano, gli altri due 8 ciascuno.\n\nCon la pesca: tutti e tre pagano 8 + i punti della mano. Il mazziere non paga e non prende di più.' },
        { tipo: 'punti', domanda: 'Mano da 22 punti (fiori compresi) vinta su scarto. Quanto incassi in tutto?', mano: '123m 456m 789m 234p 55s f1 f6', vincente: '4p', modo: 'scarto', posto: '2z', giro: '1z', fiori: ['f1', 'f6'],
          chiede: 'incasso', opzioni: [30, 38, 46, 90], risposta: 46, dettaglio: { fan: ['Scala pura 16', 'Tutti chow 2', 'Mano nascosta 2', 'Fiori 2'], punti: 22, pagamenti: 'chi scarta 30, gli altri due 8 ciascuno' }, fonte: 'ricerca/mcr.md 7.2 E13',
          spiegazione: 'Chi ha scartato paga 8 + 22 = 30, gli altri due 8 ciascuno: 30 + 8 + 8 = 46.' },
        { tipo: 'punti', domanda: 'Mano senza fān (8 punti) vinta su scarto. Quanto paga chi ha scartato?', mano: '[234m<] 456p 678s 777p 44z', vincente: '4p', modo: 'scarto', posto: '2z', giro: '1z', fiori: [],
          chiede: 'punti', opzioni: [8, 16, 24, 32], risposta: 16, dettaglio: { fan: ['Mano senza fān 8'], punti: 8, pagamenti: 'chi scarta 16, gli altri due 8 ciascuno, incasso 32' }, fonte: 'costruito (come ricerca/mcr.md E10, ma con la coppia di Nord: la mano di E10 senza onori ha il fān «niente onori», 1 punto)',
          spiegazione: 'Chi scarta paga 8 + 8 = 16; gli altri due 8 ciascuno. In tutto incassi 32.' },
        { tipo: 'testo', titolo: 'La partita', testo: 'Una partita completa ha 16 mani: quattro giri (Est, Sud, Ovest, Nord) di quattro mani, e il mazziere cambia a ogni mano. Alla fine il primo prende 4 punti-tavolo, il secondo 2, il terzo 1, l\'ultimo 0. Nell\'app puoi giocare anche mezza partita o una mano sola.' },
        { tipo: 'testo', titolo: 'Contare bene', testo: 'Quando una mano si può leggere in due modi, per esempio 1-1-1, 2-2-2, 3-3-3 come tre tris o come tre sequenze 1-2-3, scegli la lettura che vale di più, senza mescolarle.\n\nOra prova una partita contro il computer, con gli aiuti accesi: ti dice anche quanti punti mancano all\'8.' },
      ],
    },
  ];

  MJ.lezioniDati = { comuni: comuni, riichi: riichi, hongkong: hongkong, mcr: mcr };
  MJ.lezioniDati.hk = hongkong;   // l'app chiama Hong Kong 'hk' (config.js)
})(typeof globalThis !== 'undefined' ? globalThis : window);
