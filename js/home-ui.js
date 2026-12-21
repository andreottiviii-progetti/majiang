// ===== Home: la mappa delle tre strade =====
// Pagina d'ingresso. Un tronco comune (le tessere in una sera, poi si gioca senza aiuti) che al bivio si divide in tre strade:
// ogni strada è lunga quanto le sue combinazioni (≈20, ≈40, 81) e ha una tacca per ognuna; al capolinea la carta del regolamento.
// Chi ha già scelto vede il biglietto "Riprendi" e "Sei qui · lezione N" sulla sua strada (letti da LEZ e Store).
// La mappa è un disegno calcolato in JavaScript (SVG + riquadri posizionati) e si ridisegna quando cambia la larghezza:
// sul telefono (e fino a 1023 px) scende in verticale, dal computer corre da sinistra a destra.
// Testi e numeri delle strade: js/config.js (REGOLE[id].home).
const vistaHome = (function () {
  const ROSSO = '#d4001a';
  const STILE = { hk: 'bianca', riichi: 'nera', mcr: 'binari' };
  const FERMATE = [
    { k: 'Stasera', h: 'Le tessere e lo scopo', p: 'Chiudere la mano con quattro gruppi da tre e una coppia, come a scala 40.', mano: true },
    { k: 'Dopo 2-3 partite', h: 'Si gioca senza aiuti', p: 'Le regole sono le stesse nei tre regolamenti.' },
    { k: 'Qui si sceglie', h: 'Il tempo va nei punti', p: 'Ogni tacca è una combinazione da imparare: più la strada è lunga, più c\'è da studiare.' },
  ];
  const strade = () => ORDINE_HOME.map((id, i) => ({ id, n: i + 1, R: REGOLE[id], H: REGOLE[id].home }));

  // ---------- dati di chi ha già scelto ----------
  function statoUtente() {
    const reg = Store.data.regola;
    if (!reg || !REGOLE[reg]) return null;
    const perc = LEZ.percorso(reg), prossima = LEZ.prossima(reg), fatte = LEZ.fatte(reg);
    return { reg, tot: perc.length, prossima, fatte, n: prossima ? prossima.n : perc.length, finito: !prossima, strada: ORDINE_HOME.indexOf(reg) + 1 };
  }
  // dove portano i bottoni: la prossima lezione di quel regolamento (la prima, per chi comincia); a corso finito, Oggi
  function destinazione(id) { const p = LEZ.prossima(id); return p ? 'lezioni/' + p.n : 'oggi'; }
  function entra(id) {
    Store.data.regola = id; Store.data.seen.scelta = true; Store.save();
    go(destinazione(id));
  }

  // ---------- pezzi di pagina ----------
  function biglietto(U) {
    const R = REGOLE[U.reg];
    return h('div', { class: 'hm-biglietto', id: 'hm-biglietto' },
      h('div', { class: 'hm-biglietto-c' },
        h('p', { class: 'hm-k' }, `Riprendi · strada ${U.strada} · ${R.nome}`),
        h('h3', {}, U.prossima ? U.prossima.titolo : 'Percorso finito'),
        h('p', { class: 'hm-sub' }, U.prossima ? `Lezione ${U.n} di ${U.tot}` : `${U.tot} lezioni su ${U.tot}`),
        h('a', { class: 'hm-oggi', href: '#oggi' }, 'Esercizi di oggi →')),
      h('a', { class: 'hm-vai', href: '#' + destinazione(U.reg) }, h('b', { 'aria-hidden': 'true' }, '→'), 'Continua'));
  }
  function fermata(F) {
    const d = h('div', { class: 'hm-ferm' }, h('p', { class: 'hm-k' }, F.k), h('h3', {}, F.h), h('p', {}, F.p));
    if (F.mano) d.append(h('div', { class: 'hm-mano', 'aria-hidden': 'true' }, ['234m', '777p', '567s', '777z', '11z'].map(g => h('div', { class: 'hm-g' }, MJ.ui.analizza(g).map(c => MJ.ui.tessera(c))))));
    return d;
  }
  function carta(S, U) {
    const mia = !!U && U.reg === S.id;
    return h('div', { class: 'hm-carta ' + S.id + (mia ? ' mia' : ''), 'data-r': S.id },
      h('div', { class: 'hm-carta-t' },
        h('p', { class: 'hm-k' }, S.H.kicker, mia ? h('span', { class: 'hm-tua' }, 'la tua') : null),
        h('h3', {}, S.R.nome, h('i', { 'aria-hidden': 'true' }, S.R.han)),
        h('div', { class: 'hm-num' }, h('span', {}, h('b', {}, S.H.combT), 'combinazioni'), h('span', {}, h('b', {}, S.H.soglia), 'per vincere')),
        h('p', {}, S.H.testo)),
      h('button', { type: 'button', class: 'hm-entra', 'data-r': S.id, onclick: () => entra(S.id) }, mia ? 'Continua' : S.H.entra, h('span', { 'aria-hidden': 'true' }, '→')));
  }
  function bloccoGo() {
    return h('div', { class: 'hm-go' },
      h('div', { class: 'hm-pietre', 'aria-hidden': 'true' }, h('i', { class: 'n' }), h('i'), h('i'), h('i', { class: 'n' })),
      h('div', {}, h('h2', {}, 'Non è il go. ', h('em', {}, 'Si vince presto.')),
        h('p', {}, 'Nel go si perde per mesi contro chi è più bravo. Nel mahjong c\'è anche la fortuna delle tessere: una mano si può vincere già la prima settimana.')));
  }
  function piede() {
    if (!Sync.on) return null;
    if (Sync.logged) return h('footer', { class: 'hm-piede' }, h('p', {}, `Sei dentro come ${Sync.who}: i progressi sono salvati online.`));
    return h('footer', { class: 'hm-piede' },
      h('p', {}, 'Hai già una password? Con la password i progressi passano dal computer al telefono.'),
      h('details', { class: 'hm-pw' }, h('summary', {}, 'Ho una password'),
        h('div', { class: 'hm-pw-box' }, loginForm(() => render()))));
  }

  // ---------- disegno ----------
  const pos = (e, x, y, w) => { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; return e; };
  const filo = (svg, a, stile) => { const e = s('line', a); e.setAttribute('style', stile); svg.append(e); return e; };
  // una strada: binario dritto con una tacca per combinazione. stile: 'bianca', 'nera', 'binari'
  function strada(svg, stile, x1, y1, x2, y2, n) {
    const vert = x1 === x2, L = vert ? y2 - y1 : x2 - x1, passo = L / n, g = s('g', {});
    svg.append(g);
    if (stile === 'binari') {
      for (let i = 0; i < n; i++) { const t = (i + .5) * passo; filo(g, vert ? { x1: x1 - 8, x2: x1 + 8, y1: y1 + t, y2: y1 + t } : { x1: x1 + t, x2: x1 + t, y1: y1 - 8, y2: y1 + 8 }, 'stroke:#fff;stroke-width:2.5'); }
      for (const o of [-5, 5]) filo(g, vert ? { x1: x1 + o, x2: x2 + o, y1, y2 } : { x1, x2, y1: y1 + o, y2: y2 + o }, 'stroke:#000;stroke-width:3');
    } else {
      filo(g, { x1, y1, x2, y2 }, `stroke:${stile === 'bianca' ? '#fff' : '#000'};stroke-width:10`);
      for (let i = 1; i < n; i++) { const t = i * passo; filo(g, vert ? { x1: x1 - 5, x2: x1 + 5, y1: y1 + t, y2: y1 + t } : { x1: x1 + t, x2: x1 + t, y1: y1 - 5, y2: y1 + 5 }, `stroke:${ROSSO};stroke-width:2`); }
    }
  }
  const capolinea = (svg, x, y) => svg.append(s('rect', { x: x - 9, y: y - 9, width: 18, height: 18, fill: '#fff', stroke: '#000', 'stroke-width': 3 }));
  // il raccordo dal tronco alla strada
  function raccordo(svg, stile, x1, y1, x2, y2, vert) {
    const d = vert ? `M${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}` : `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;
    if (stile === 'binari') { svg.append(s('path', { d, fill: 'none', stroke: '#000', 'stroke-width': 13 }), s('path', { d, fill: 'none', stroke: ROSSO, 'stroke-width': 7 })); }
    else svg.append(s('path', { d, fill: 'none', stroke: stile === 'bianca' ? '#fff' : '#000', 'stroke-width': 10 }));
  }
  const stazione = (svg, x, y, l, cls) => { const r = s('rect', { x: x - l / 2, y: y - l / 2, width: l, height: l, fill: '#000', stroke: '#fff', 'stroke-width': 3 }); if (cls) r.setAttribute('class', cls); svg.append(r); return r; };
  const etichetta = (testo, x, y, cls) => pos(h('span', { class: 'hm-tag' + (cls ? ' ' + cls : '') }, testo), x, y);

  // dove sta chi ha già scelto, lungo la sua strada (0..1): a metà della lezione in cui si trova
  const frazione = U => U ? Math.max(0.02, Math.min(0.98, (U.finito ? U.tot : U.n - 0.5) / U.tot)) : 0;
  const testoQui = U => U.finito ? 'Sei qui · percorso finito' : `Sei qui · lezione ${U.n}`;

  // ---- telefono e tablet: la mappa scende ----
  function disegnaVerticale(M, W, U) {
    const svg = s('svg', { class: 'hm-linee', width: W, height: 10 });
    M.append(svg);
    const X = { hk: 28, riichi: 54, mcr: 80 }, LX = 104, u = 10, S = strade();
    let y = 6;
    const tronco0 = y;
    FERMATE.forEach((F, i) => {
      const f = fermata(F), x = i === 2 ? LX : 60;
      pos(f, x, y, W - x - 14); M.append(f);
      if (i < 2) svg.append(s('rect', { class: 'staz', x: X.hk - 9, y: y + 1, width: 18, height: 18, fill: '#000', stroke: '#fff', 'stroke-width': 3 }));
      y += f.offsetHeight + 26;
    });
    // il tronco: dalla prima fermata al bivio
    const ultima = M.lastChild, bivio = ultima.offsetTop + 8;
    filo(svg, { x1: X.hk, x2: X.hk, y1: tronco0 - 6, y2: bivio }, 'stroke:#fff;stroke-width:10');
    const s0 = bivio + Math.max(70, ultima.offsetHeight + 24);
    raccordo(svg, 'nera', X.hk, bivio, X.riichi, s0, true);
    raccordo(svg, 'binari', X.hk, bivio, X.mcr, s0, true);
    filo(svg, { x1: X.hk, x2: X.hk, y1: bivio, y2: s0 }, 'stroke:#fff;stroke-width:10');
    svg.append(...svg.querySelectorAll('.staz'));
    let fine = 0;
    const occupato = [];   // i riquadri già messi a destra delle strade: [alto, basso]
    for (const R of S) {
      const x = X[R.id], y2 = s0 + R.H.combinazioni * u;
      strada(svg, STILE[R.id], x, s0, x, y2, R.H.combinazioni);
      // la carta sta all'altezza del capolinea; se la carta di sopra è ancora lì, scende e il filo fa un gomito
      const top = Math.max(y2 - 14, fine + 14), yc = top + 14;
      svg.append(s('path', { d: `M${x} ${y2} H${LX - 10} V${yc} H${LX}`, fill: 'none', stroke: '#000', 'stroke-width': 3 }));
      capolinea(svg, x, y2);
      const c = carta(R, U); pos(c, LX, top, W - LX - 12); M.append(c);
      occupato.push([top - 4, top + c.offsetHeight + 4]);
      fine = top + c.offsetHeight;
    }
    // sei qui: il segno sulla strada e, se c'è posto accanto, l'etichetta
    if (U) {
      const R = S.find(r => r.id === U.reg), x = X[U.reg], yq = s0 + R.H.combinazioni * u * frazione(U);
      stazione(svg, x, yq, 14);
      if (!occupato.some(([a, b]) => yq + 10 > a && yq - 10 < b)) {
        M.append(etichetta(testoQui(U), LX, yq - 10, 'hm-qui'));
        filo(svg, { x1: x + 8, x2: LX, y1: yq, y2: yq }, 'stroke:#000;stroke-width:2;stroke-dasharray:3 3');
      }
    }
    svg.setAttribute('height', fine + 10);
    M.style.height = (fine + 28) + 'px';
    M.after(bloccoGo());
  }

  // ---- computer: la mappa corre verso destra ----
  // Le misure sono quelle della bozza a 1440 px, in proporzione alla larghezza: il bivio a 0,417 W, l'inizio delle strade a 0,458 W,
  // la strada più lunga (81 combinazioni) finisce a 51 px dal bordo, e le carte si dispongono da sinistra senza mai sovrapporsi.
  function disegnaOrizzontale(M, W, U) {
    const svg = s('svg', { class: 'hm-linee', width: W, height: 10 });
    M.append(svg);
    const S = strade(), Y = 200, F = Math.round(W * 0.417), s0 = Math.round(W * 0.4583), maxC = Math.max(...S.map(r => r.H.combinazioni));
    const u = (W - 51 - s0) / maxC;
    const YS = { hk: Y, riichi: Y + 56, mcr: Y + 112 };
    // fermate del tronco, sopra la linea
    const w1 = Math.round(W * 0.25), x2 = 40 + w1 + 30, w2 = 160, x3 = Math.max(F + 20, x2 + w2 + 14), w3 = Math.min(400, W - x3 - 40);
    const posF = [[40, w1], [x2, w2], [x3, w3]];
    FERMATE.forEach((Fm, i) => {
      const f = fermata(Fm); pos(f, posF[i][0], 0, posF[i][1]); M.append(f);
      f.style.top = (Y - 26 - f.offsetHeight) + 'px';
      if (i < 2) { svg.append(s('rect', { class: 'staz', x: posF[i][0] - 4, y: Y - 9, width: 18, height: 18, fill: '#000', stroke: '#fff', 'stroke-width': 3 })); filo(svg, { x1: posF[i][0] + 5, x2: posF[i][0] + 5, y1: Y - 20, y2: Y - 8 }, 'stroke:#000;stroke-width:2'); }
    });
    filo(svg, { x1: 30, x2: s0, y1: Y, y2: Y }, 'stroke:#fff;stroke-width:10');
    raccordo(svg, 'nera', F, Y, s0, YS.riichi, false);
    raccordo(svg, 'binari', F, Y, s0, YS.mcr, false);
    svg.append(...svg.querySelectorAll('.staz'));
    // le strade, e dove finiscono
    const fine = {};
    for (const R of S) { fine[R.id] = s0 + R.H.combinazioni * u; strada(svg, STILE[R.id], s0, YS[R.id], fine[R.id], YS[R.id], R.H.combinazioni); }
    // le carte, sotto i capolinea: da sinistra a destra, ognuna il più vicino possibile al suo capolinea senza toccare le altre
    const topC = YS.mcr + 70, grande = W >= 1280, larg = grande ? [300, 270, 240] : [270, 250, 230];
    const sx = [];
    S.forEach((R, i) => { sx.push(Math.max(i ? sx[i - 1] + larg[i - 1] + 20 : 20, fine[R.id] + 20 - larg[i])); });
    for (let i = S.length - 1; i >= 0; i--) {
      const max = i === S.length - 1 ? W - 20 : sx[i + 1] - 20;
      if (sx[i] + larg[i] > max) sx[i] = max - larg[i];
    }
    let fondo = 0;
    S.forEach((R, i) => {
      const c = carta(R, U); pos(c, sx[i], topC, larg[i]); M.append(c);
      fondo = Math.max(fondo, topC + c.offsetHeight);
      // il filo scende dal capolinea; se la carta non sta sotto, fa un gomito
      const ax = Math.max(sx[i] + 14, Math.min(fine[R.id], sx[i] + larg[i] - 14)), lv = topC - 14 - 10 * (2 - i);
      const d = ax === fine[R.id] ? `M${ax} ${YS[R.id]} V${topC}` : `M${fine[R.id]} ${YS[R.id]} V${lv} H${ax} V${topC}`;
      svg.append(s('path', { d, fill: 'none', stroke: '#000', 'stroke-width': 3 }));
    });
    for (const R of S) capolinea(svg, fine[R.id], YS[R.id]);
    // il nome di ogni strada all'inizio dei binari, e "sei qui" sulla strada di chi ha già scelto
    const qui = U ? { x: s0 + S.find(r => r.id === U.reg).H.combinazioni * u * frazione(U), id: U.reg } : null;
    for (const R of S) {
      const nome = etichetta(`${R.n} · ${R.R.nome}`, s0 - 6, YS[R.id] + 12);
      if (qui && qui.id === R.id && qui.x - 8 < s0 + 120) continue;   // lo spazio serve a "Sei qui"
      M.append(nome);
    }
    if (qui) {
      stazione(svg, qui.x, YS[qui.id], 14);
      M.append(etichetta(testoQui(U), qui.x - 8, YS[qui.id] + 12, 'hm-qui'));
    }
    // il go: a sinistra, sotto la mappa, se c'è posto; altrimenti sotto le carte
    const g = bloccoGo(), gw = Math.min(480, sx[0] - 40 - 24);
    if (gw >= 300) { pos(g, 40, topC, gw); M.append(g); fondo = Math.max(fondo, topC + g.offsetHeight); }
    else { pos(g, 40, fondo + 28, Math.min(480, W - 80)); M.append(g); fondo += 28 + g.offsetHeight; }
    svg.setAttribute('height', fondo + 10);
    M.style.height = (fondo + 20) + 'px';
  }

  function disegna(view) {
    const M = view.querySelector('.hm-mappa'); if (!M) return;
    M.innerHTML = ''; M.style.height = ''; view.querySelectorAll('.hm > .hm-go').forEach(e => e.remove());
    const W = M.clientWidth, U = statoUtente();
    if (window.innerWidth >= 1024) disegnaOrizzontale(M, W, U); else disegnaVerticale(M, W, U);
  }

  // la mappa si ridisegna quando cambia la larghezza (una volta sola, a fine ridimensionamento)
  let attuale = null, timer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (attuale && attuale.isConnected) disegna(attuale); }, 120);
  });

  return function vistaHome(view) {
    const U = statoUtente();
    const testa = h('div', { class: 'hm-testa' },
      h('div', { class: 'hm-apertura' },
        h('h1', {}, 'Una sera per le tessere. ', h('em', {}, 'Poi si sceglie la strada.')),
        h('p', {}, 'Le regole del mahjong si imparano in fretta. Quello che chiede tempo sono le combinazioni e i punti, e lì i tre regolamenti sono tre strade di lunghezza diversa.')),
      U ? biglietto(U) : null);
    view.append(h('div', { class: 'hm' }, testa, h('div', { class: 'hm-mappa', id: 'hm-mappa' }), piede()));
    attuale = view;
    disegna(view);
    // i caratteri possono arrivare dopo il primo disegno: si ricalcola quando tutto è caricato
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (view.isConnected) disegna(view); });
  };
})();
