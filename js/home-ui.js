// ===== Home: il mobiletto a cassetti =====
// Pagina d'ingresso. Il corso ha 8 tappe (le 8 parti, uguali nei tre regolamenti; nomi e numero di lezioni si leggono dai dati veri, via LEZ).
// Ogni tappa è un cassetto di un mobiletto da farmacia cinese, numerato 一 二 三 ... 八 con una tessera sul davanti.
// I cassetti già fatti hanno il bollo "Fatto"; quello in corso è aperto e mostra le sue lezioni una per una
// (fatte barrate, "Sei qui" sulla prossima); toccando un altro cassetto si apre quello. Niente animazioni: l'interno si ridisegna.
// Sotto, tre scatole, una per regolamento (Hong Kong, riichi, cinese), con numeri, tempi e il bottone per cominciare.
// Chi ha già scelto vede "Riprendi" e il suo cassetto aperto; chi arriva la prima volta vede il primo cassetto aperto e nessun "Sei qui".
// Divisa: la sala da gioco (feltro verde, legno, giallo), la stessa del riichi (vedi divisaAttuale in app.js e il blocco HOME di css/app.css).
// Testi e numeri delle strade: js/config.js (REGOLE[id].home). Tempi: calcolati dal numero vero di lezioni (una al giorno).
const vistaHome = (function () {
  const TRONCO = 3;   // le prime tre tappe sono uguali per tutti
  const HN = ['一', '二', '三', '四', '五', '六', '七', '八'];   // i numeri sui cassetti
  const CAMPIONE = ['1m', '1z', '7z', 'f1', '9p', '5s', '5z', '4z'];   // la tessera sul davanti di ogni cassetto
  const LIV = { hk: 'Per cominciare', riichi: 'Il secondo', mcr: 'Per ultimo' };
  // che cosa si sa fare alla fine di ogni tappa (il nome e il numero di lezioni vengono dai dati del corso)
  const SAI = [
    'Riconosci tutte le tessere, sai com\'è fatta una mano che vince e dici quale tessera le manca.',
    'Prepari il tavolo col set vero: muro, dadi, posti. Sai chi comincia e come gira un turno.',
    'Prendi gli scarti, fai i gruppi di quattro e dichiari la vittoria. Il minimo per vincere cambia da un regolamento all\'altro.',
    'Riconosci le combinazioni che danno punti, una per una, con una mano d\'esempio e una prova. Qui i tre regolamenti sono diversi davvero.',
    'Conti i punti di una mano e sai chi paga quanto, anche con le asticelle.',
    'Scegli cosa scartare con un piano: quanti passi mancano, quali forme tenere, se chiamare o no.',
    'Riconosci le tessere meno pericolose e sai quando lasciare la mano per non pagare.',
    'Conosci il galateo e le parole del gioco, e hai seguito una mano vera dall\'inizio alla fine.',
  ];
  const rng = (a, b) => a === b ? String(a) : `${a}-${b}`;
  const somma = a => a.reduce((x, y) => x + y, 0);
  // una lezione al giorno: settimane = lezioni / 7, detto senza finta precisione
  function tempo(tot) {
    const w = tot / 7, r = Math.round(w), d = w - r;
    return (Math.abs(d) < .12 ? 'circa ' : d > 0 ? 'poco più di ' : 'quasi ') + r + ' settimane';
  }
  // le 8 tappe: nome, lezioni per regolamento (nell'ordine di ORDINE_HOME), minimo e massimo
  const tappe = () => SAI.map((sai, i) => {
    const per = ORDINE_HOME.map(id => LEZ.parti(id)[i].lezioni.length);
    return { np: i + 1, h: LEZ.parti(ORDINE_HOME[0])[i].titolo, sai, per, min: Math.min(...per), max: Math.max(...per) };
  });
  const strade = () => ORDINE_HOME.map((id, i) => {
    const parti = LEZ.parti(id), cnt = parti.slice(TRONCO).map(p => p.lezioni.length);
    return { id, n: i + 1, R: REGOLE[id], H: REGOLE[id].home, cnt, tot: somma(cnt), tutte: somma(parti.map(p => p.lezioni.length)), liv: LIV[id] };
  });

  // ---------- dati di chi ha già scelto ----------
  function statoUtente() {
    const reg = Store.data.regola;
    if (!reg || !REGOLE[reg]) return null;
    const perc = LEZ.percorso(reg), prossima = LEZ.prossima(reg), fatte = LEZ.fatte(reg), parti = LEZ.parti(reg);
    const np = prossima ? prossima.parte.np : parti.length;
    return { reg, tot: perc.length, prossima, fatte, n: prossima ? prossima.n : perc.length, finito: !prossima, strada: ORDINE_HOME.indexOf(reg) + 1,
      np, tappa: parti[np - 1].titolo };
  }
  // dove portano i bottoni: la prossima lezione di quel regolamento (la prima, per chi comincia); a corso finito, Oggi
  function destinazione(id) { const p = LEZ.prossima(id); return p ? 'lezioni/' + p.n : 'oggi'; }
  function entra(id) {
    Store.data.regola = id; Store.data.seen.scelta = true; Store.save();
    go(destinazione(id));
  }

  // ---------- pezzi di pagina ----------
  function apertura() {
    return h('section', { class: 'hm-apre' },
      h('p', { class: 'hm-k' }, 'Il corso'),
      h('h1', {}, 'Otto cassetti, ', h('em', {}, 'uno dopo l\'altro.')),
      h('p', { class: 'hm-lede' }, `Ogni cassetto è una tappa del corso. Si apre il primo, si impara quello che c'è dentro una lezione al giorno, poi si passa al successivo. Per tutti e otto ci vogliono ${tempoTutti()}. Poi, per giocare bene, serve giocare.`));
  }
  // chi ha già scelto: Riprendi. Chi arriva la prima volta: il primo cassetto e le tre strade.
  function biglietto(U) {
    const R = REGOLE[U.reg];
    return h('section', { class: 'hm-biglietto', id: 'hm-biglietto' },
      h('div', { class: 'hm-sig', 'aria-hidden': 'true' }, HN[U.np - 1]),
      h('div', { class: 'hm-biglietto-c' },
        h('p', { class: 'hm-k' }, `Riprendi · ${R.nome}`),
        h('h2', {}, U.prossima ? U.prossima.titolo : 'Percorso finito'),
        h('p', { class: 'hm-sub' }, U.prossima ? `Lezione ${U.n} di ${U.tot} · cassetto ${U.np}, ${U.tappa}` : `${U.tot} lezioni su ${U.tot}`)),
      h('div', { class: 'hm-az' },
        h('a', { class: 'hm-vai', href: '#' + destinazione(U.reg) }, 'Continua', h('span', { 'aria-hidden': 'true' }, '→')),
        h('a', { class: 'hm-oggi', href: '#oggi' }, 'Esercizi di oggi')));
  }
  function inizio(S) {
    const hk = S.find(s => s.id === 'hk');
    return h('section', { class: 'hm-inizio', id: 'hm-inizio' },
      h('div', { class: 'hm-sig', 'aria-hidden': 'true' }, HN[0]),
      h('div', { class: 'hm-biglietto-c' },
        h('p', { class: 'hm-k' }, 'Il primo cassetto'),
        h('h2', {}, LEZ.parti('hk')[0].titolo),
        h('p', { class: 'hm-sub' }, 'Uguale nei tre regolamenti. Per cominciare consigliamo Hong Kong.')),
      h('div', { class: 'hm-az' },
        h('button', { type: 'button', class: 'hm-vai hm-parti', 'data-r': hk.id, onclick: () => entra(hk.id) }, 'Comincia da Hong Kong', h('span', { 'aria-hidden': 'true' }, '→')),
        h('button', { type: 'button', class: 'hm-oggi hm-strade', onclick: () => { const e = document.getElementById('hm-scat'); if (e) e.scrollIntoView({ block: 'start' }); } }, 'I tre regolamenti')));
  }
  // una scatola per regolamento: sigillo, numeri, tempi, bottone
  function scatola(S, U) {
    const mia = !!U && U.reg === S.id;
    return h('div', { class: 'hm-scatola ' + S.id + (mia ? ' mia' : ''), 'data-r': S.id },
      h('div', { class: 'hm-sig', 'aria-hidden': 'true' }, S.R.han),
      h('div', { class: 'hm-scatola-c' },
        h('p', { class: 'hm-liv' }, `${S.n} · ${S.liv}`, mia ? h('span', { class: 'hm-tua' }, 'il tuo') : null),
        h('h3', {}, S.R.nome),
        h('dl', {}, h('div', {}, h('dt', {}, S.H.combT), h('dd', {}, 'combinazioni')), h('div', {}, h('dt', {}, S.H.soglia), h('dd', {}, 'per vincere')), h('div', {}, h('dt', {}, S.tutte), h('dd', {}, 'lezioni'))),
        h('p', { class: 'hm-txt' }, S.H.testo),
        h('p', { class: 'hm-tempo' }, h('b', {}, `${S.tutte} lezioni`), `, di cui ${S.cnt[0]} sulle combinazioni. Una al giorno: ${tempo(S.tutte)}.`)),
      h('button', { type: 'button', class: 'hm-entra', 'data-r': S.id, onclick: () => entra(S.id) }, mia ? 'Continua' : S.H.entra, h('span', { 'aria-hidden': 'true' }, '→')));
  }
  function scatole(S, U) {
    const d = h('section', { class: 'hm-scat', id: 'hm-scat' },
      h('h2', {}, 'Tre mobiletti'),
      h('p', { class: 'hm-lede' }, 'Gli stessi otto cassetti, ma dal quarto in poi il contenuto cambia. Si comincia da uno.'),
      h('div', { class: 'hm-scatole' }, S.map(s => scatola(s, U))));
    return d;
  }
  function bloccoGo() {
    return h('section', { class: 'hm-go' },
      h('div', { class: 'hm-pietre', 'aria-hidden': 'true' }, h('i', { class: 'n' }), h('i'), h('i'), h('i', { class: 'n' })),
      h('div', {}, h('h2', {}, 'Non è il go. ', h('em', {}, 'C\'è la fortuna.')),
        h('p', {}, 'Nel go vince quasi sempre chi è più bravo. Nel mahjong conta anche la fortuna delle tessere: qualche mano si vince anche all\'inizio. Ma giocare bene chiede tempo e tante partite.')));
  }
  function piede() {
    if (!Sync.on) return null;
    if (Sync.logged) return h('footer', { class: 'hm-piede' }, h('p', {}, `Sei dentro come ${Sync.who}: i progressi sono salvati online.`));
    return h('footer', { class: 'hm-piede' },
      h('p', {}, 'Hai già una password? Con la password i progressi passano dal computer al telefono.'),
      h('details', { class: 'hm-pw' }, h('summary', {}, 'Ho una password'),
        h('div', { class: 'hm-pw-box' }, loginForm(() => render()))));
  }

  // ---------- il mobiletto ----------
  // sul computer l'area che scorre è #main, sul telefono la pagina
  const larga = () => window.matchMedia('(min-width: 1024px)').matches;
  const scorre = () => larga() ? document.getElementById('main') : null;
  const sopra = () => { const m = scorre(); return m ? m.scrollTop : window.scrollY; };
  const vai = y => { const m = scorre(); if (m) m.scrollTop = y; else window.scrollTo(0, y); };

  function interno(T, mia, S, U) {
    const P = mia.parti[T.np - 1];
    const d = h('div', { class: 'hm-dentro', id: 'hm-dentro' });
    const c1 = h('div', { class: 'hm-col1' }, h('p', { class: 'hm-k' }, `Cassetto ${T.np} aperto · ${P.lezioni.length} lezioni`), h('p', { class: 'hm-sai' }, 'Alla fine: ' + SAI[T.np - 1].charAt(0).toLowerCase() + SAI[T.np - 1].slice(1)));
    if (T.np === 1) c1.append(h('div', { class: 'hm-mano', 'aria-hidden': 'true' }, ['234m', '777p', '567s', '777z', '11z'].map(g => h('div', { class: 'hm-g' }, MJ.ui.analizza(g).map(c => MJ.ui.tessera(c))))));
    if (T.np === 4) c1.append(h('div', { class: 'hm-per3' }, S.map(s => h('span', {}, h('b', {}, s.cnt[0]), `lezioni ${s.R.nome}`))));
    d.append(c1, h('ol', { class: 'hm-lezioni' }, P.lezioni.map(L => {
      const f = !!U && (U.finito || L.n < U.n), q = U ? (!U.finito && L.n === U.n) : L.n === 1;
      return h('li', { class: f ? 'f' : q ? 'q' : '' }, h('span', { class: 'n' }, L.n), h('span', { class: 't' }, L.titolo), h('span', { class: 's' }, f ? 'fatta' : q ? (U ? 'sei qui' : 'si parte') : ''));
    })));
    return d;
  }

  // costruisce il mobiletto; "aperto" è il cassetto aperto, "due" = due colonne (computer)
  function mobiletto(T, S, U, mia, aperto, due, apri) {
    const box = h('div', { class: 'hm-mobile' });
    const cassetti = T.map((t, i) => {
      const fatta = !!U && (U.finito || t.np < U.np), ap = t.np === aperto;
      return h('button', { type: 'button', class: 'hm-cass' + (fatta ? ' fatta' : '') + (ap ? ' aperta' : ''), 'data-np': t.np, 'aria-expanded': ap ? 'true' : 'false', 'aria-controls': ap ? 'hm-dentro' : null, onclick: () => apri(t.np) },
        h('span', { class: 'hn', 'aria-hidden': 'true' }, HN[i]), MJ.ui.tessera(CAMPIONE[i]),
        h('span', { class: 'eti' }, h('b', {}, t.h), h('small', {}, `Tappa ${t.np} · ${rng(t.min, t.max)} lezioni`)),
        fatta ? h('span', { class: 'bollo' }, 'Fatto') : null,
        h('span', { class: 'pomo', 'aria-hidden': 'true' }));
    });
    // sul telefono l'interno segue il suo cassetto; sul computer (due colonne) segue la sua fila
    const dopoDi = due ? (aperto % 2 ? aperto + 1 : aperto) : aperto;
    cassetti.forEach((c, i) => {
      if (i === TRONCO && !due) box.append(h('div', { class: 'hm-divide' }, 'Dal quarto cassetto ogni regolamento ha il suo contenuto'));
      box.append(c);
      if (i + 1 === dopoDi) box.append(interno(T[aperto - 1], mia, S, U));
    });
    return box;
  }

  // il tempo detto in testa alla pagina: dal regolamento più corto al più lungo
  function tempoTutti() {
    const t = strade().map(r => r.tutte), a = Math.round(Math.min(...t) / 7), b = Math.round(Math.max(...t) / 7);
    return a === b ? `circa ${a} settimane` : `da ${a} a ${b} settimane`;
  }

  let ascolto = null;
  return function vistaHome(view) {
    const U = statoUtente(), T = tappe(), S = strade();
    const mia = LEZ.parti(U ? U.reg : 'hk'), mioId = U ? U.reg : 'hk';
    const mioReg = { nome: REGOLE[mioId].nome, parti: mia, tot: somma(mia.map(p => p.lezioni.length)) };
    let aperto = U ? U.np : 1, due = larga();
    const mob = h('section', { class: 'hm-mob', id: 'hm-mob' });
    // ridisegna solo l'interno del mobiletto; il punto della pagina dove si sta guardando non si muove
    function disegna(ancora) {
      const prima = ancora ? document.querySelector(`.hm-cass[data-np="${ancora}"]`) : null, y0 = prima ? prima.getBoundingClientRect().top : 0, s0 = sopra();
      due = larga();
      mob.replaceChildren(
        h('div', { class: 'hm-mob-t' }, h('h2', {}, 'Il mobiletto'), h('p', {}, `Cassetti di ${mioReg.nome}:`, h('br'), `${mioReg.tot} lezioni in tutto`)),
        mobiletto(T, S, U, mioReg, aperto, due, np => { aperto = np; disegna(np); const b = mob.querySelector(`.hm-cass[data-np="${np}"]`); if (b) b.focus({ preventScroll: true }); }),
        h('p', { class: 'hm-dopo' }, h('b', {}, 'E quando sono tutti aperti? '), 'Il corso è finito, il gioco no: per giocare bene serve giocare. Partite contro il computer con gli aiuti, poi senza, poi al tavolo vero.'));
      if (ancora) {   // il cassetto toccato resta dov'era sullo schermo, anche se quello aperto prima, più su, si è chiuso
        const dopo = mob.querySelector(`.hm-cass[data-np="${ancora}"]`);
        if (dopo) vai(s0 + dopo.getBoundingClientRect().top - y0);
      }
    }
    view.append(h('div', { class: 'hm' }, apertura(), U ? biglietto(U) : inizio(S), mob, scatole(S, U), bloccoGo(), piede()));
    disegna(0);
    // si ridisegna solo se si passa da telefono a computer (o viceversa): un resize qualunque (la barra di Safari che si ritira) non tocca niente
    if (ascolto) window.removeEventListener('resize', ascolto);
    ascolto = () => { if (!mob.isConnected) return; if (larga() !== due) { const m = document.getElementById('main'), s = Math.max(window.scrollY, m.scrollTop); disegna(0); vai(s); } };
    window.addEventListener('resize', ascolto);
  };
})();
