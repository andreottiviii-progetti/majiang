// ===== Home: la mappa del corso, tappa per tappa =====
// Pagina d'ingresso. Il corso ha 8 tappe (le 8 parti, uguali nei tre regolamenti; nomi e numero di lezioni si leggono dai dati veri, via LEZ).
// Le prime tre tappe sono il tronco comune; al bivio la strada si divide in tre (Hong Kong, riichi, cinese) per le tappe 4-8:
// una tacca per lezione, un quadratino numerato dove comincia ogni tappa, e al capolinea la carta del regolamento.
// Chi ha già scelto vede il biglietto "Riprendi" e "Sei qui" sulla tappa in cui si trova la sua prossima lezione (letta da LEZ e Store).
// La mappa è un disegno calcolato in JavaScript (SVG + riquadri posizionati) e si ridisegna quando cambia la larghezza:
// sul telefono (e fino a 1023 px) scende in verticale, dal computer corre da sinistra a destra.
// Testi e numeri delle strade: js/config.js (REGOLE[id].home). Tempi: calcolati dal numero vero di lezioni (una al giorno).
const vistaHome = (function () {
  const ROSSO = '#d4001a';
  const STILE = { hk: 'bianca', riichi: 'nera', mcr: 'binari' };
  const TRONCO = 3;   // le prime tre tappe sono uguali per tutti
  // che cosa si sa fare alla fine di ogni tappa (il nome e il numero di lezioni vengono dai dati del corso)
  const SAI = [
    'Riconosci tutte le tessere, sai com\'è fatta una mano che vince e dici quale tessera le manca.',
    'Prepari il tavolo col set vero: muro, dadi, posti. Sai chi comincia e come gira un turno.',
    'Prendi gli scarti, fai i gruppi di quattro e dichiari la vittoria. Il minimo per vincere cambia da strada a strada.',
    'Riconosci le combinazioni che danno punti, una per una, con una mano d\'esempio e una prova. Qui le strade sono diverse davvero.',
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
    return { id, n: i + 1, R: REGOLE[id], H: REGOLE[id].home, cnt, tot: somma(cnt), tutte: somma(parti.map(p => p.lezioni.length)), tronco: somma(parti.slice(0, TRONCO).map(p => p.lezioni.length)) };
  });

  // ---------- dati di chi ha già scelto ----------
  function statoUtente() {
    const reg = Store.data.regola;
    if (!reg || !REGOLE[reg]) return null;
    const perc = LEZ.percorso(reg), prossima = LEZ.prossima(reg), fatte = LEZ.fatte(reg), parti = LEZ.parti(reg);
    const np = prossima ? prossima.parte.np : parti.length;
    return { reg, tot: perc.length, prossima, fatte, n: prossima ? prossima.n : perc.length, finito: !prossima, strada: ORDINE_HOME.indexOf(reg) + 1,
      np, tappa: parti[np - 1].titolo, tronco: somma(parti.slice(0, TRONCO).map(p => p.lezioni.length)) };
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
        h('p', { class: 'hm-sub' }, U.prossima ? `Lezione ${U.n} di ${U.tot} · tappa ${U.np}, ${U.tappa}` : `${U.tot} lezioni su ${U.tot}`),
        h('a', { class: 'hm-oggi', href: '#oggi' }, 'Esercizi di oggi →')),
      h('a', { class: 'hm-vai', href: '#' + destinazione(U.reg) }, h('b', { 'aria-hidden': 'true' }, '→'), 'Continua'));
  }
  const testoQui = U => U.finito ? 'Sei qui · percorso finito' : `Sei qui · tappa ${U.np} · lezione ${U.n}`;
  // una tappa: etichetta con il numero e le lezioni, nome, che cosa si sa fare alla fine
  function fermata(T, U) {
    const d = h('div', { class: 'hm-ferm' + (U && U.np === T.np ? ' qui' : '') },
      U && U.np === T.np ? h('span', { class: 'hm-quit' }, U.finito ? 'Sei qui · finito' : `Sei qui · lezione ${U.n}`) : null,
      h('p', { class: 'hm-k' }, `Tappa ${T.np}`, h('span', { class: 'hm-nl' }, `${rng(T.min, T.max)} lezioni`)), h('h3', {}, T.h), h('p', {}, T.sai));
    if (T.np === 1) d.append(h('div', { class: 'hm-mano', 'aria-hidden': 'true' }, ['234m', '777p', '567s', '777z', '11z'].map(g => h('div', { class: 'hm-g' }, MJ.ui.analizza(g).map(c => MJ.ui.tessera(c))))));
    return d;
  }
  function carta(S, U) {
    const mia = !!U && U.reg === S.id;
    return h('div', { class: 'hm-carta ' + S.id + (mia ? ' mia' : ''), 'data-r': S.id },
      h('div', { class: 'hm-carta-t' },
        h('p', { class: 'hm-k' }, S.H.kicker, mia ? h('span', { class: 'hm-tua' }, 'la tua') : null),
        h('h3', {}, S.R.nome, h('i', { 'aria-hidden': 'true' }, S.R.han)),
        h('div', { class: 'hm-num' }, h('span', {}, h('b', {}, S.H.combT), 'combinazioni'), h('span', {}, h('b', {}, S.H.soglia), 'per vincere')),
        h('p', { class: 'hm-tempo' }, h('b', {}, `${S.tutte} lezioni`), `, di cui ${S.cnt[0]} sulle combinazioni. Una al giorno: ${tempo(S.tutte)}.`),
        h('p', {}, S.H.testo)),
      h('button', { type: 'button', class: 'hm-entra', 'data-r': S.id, onclick: () => entra(S.id) }, mia ? 'Continua' : S.H.entra, h('span', { 'aria-hidden': 'true' }, '→')));
  }
  function bloccoGo() {
    return h('div', { class: 'hm-go' },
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
  // le tappe 4-8 (dopo il bivio), in un riquadro solo che si dispone da sé
  function dopoBivio(T, U, colonne) {
    const d = h('div', { class: 'hm-dopo' }, T.slice(TRONCO).map(t => fermata(t, U)));
    if (colonne) d.style.gridTemplateColumns = colonne;
    return d;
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
  const etichetta = (testo, x, y, cls) => pos(h('span', { class: 'hm-tag' + (cls ? ' ' + cls : '') }, testo), x, y);

  // il quadratino numerato di una tappa; "qui" = la tappa in cui si trova chi ha già scelto (bianco, bordo nero spesso)
  function numero(svg, x, y, n, l, qui) {
    const r = l / 2 + (qui ? 3 : 0);
    svg.append(s('rect', { x: x - r, y: y - r, width: 2 * r, height: 2 * r, fill: qui ? '#fff' : '#000', stroke: qui ? '#000' : '#fff', 'stroke-width': qui ? 4 : 3 }));
    const t = s('text', { x, y: y + 4.5, 'text-anchor': 'middle', fill: qui ? '#000' : '#fff', 'font-size': 12, 'font-weight': 900 });
    t.textContent = n; svg.append(t);
  }
  // i quadratini 4-8 lungo una strada: uno dove comincia ogni tappa
  function tappeSullaStrada(svg, R, U, punto, l) {
    let cum = 0;
    R.cnt.forEach((c, k) => { const p = punto(cum); numero(svg, p[0], p[1], TRONCO + 1 + k, l, !!U && U.reg === R.id && U.np === TRONCO + 1 + k); cum += c; });
  }

  // ---- telefono e tablet: la mappa scende ----
  function disegnaVerticale(M, W, U) {
    const svg = s('svg', { class: 'hm-linee', width: W, height: 10 });
    M.append(svg);
    const X = { hk: 28, riichi: 54, mcr: 80 }, LX = 104, S = strade(), T = tappe();
    let y = 6;
    const tronco0 = y, staz = [];
    T.slice(0, TRONCO).forEach(t => {
      const f = fermata(t, U);
      pos(f, 60, y, W - 60 - 14); M.append(f);
      staz.push([y + 10, t.np]);
      y += f.offsetHeight + 26;
    });
    // il tronco: dalla prima tappa al bivio, e le tre strade che partono
    const ultima = M.lastChild, bivio = ultima.offsetTop + ultima.offsetHeight + 18, s0 = bivio + 64;
    filo(svg, { x1: X.hk, x2: X.hk, y1: tronco0 - 6, y2: s0 }, 'stroke:#fff;stroke-width:10');
    raccordo(svg, 'nera', X.hk, bivio, X.riichi, s0, true);
    raccordo(svg, 'binari', X.hk, bivio, X.mcr, s0, true);
    M.append(etichetta('Qui la strada si divide', LX, bivio + 14));
    // le tappe 4-8, uguali nei tre regolamenti: a destra delle strade
    const D = dopoBivio(T, U, '1fr');
    pos(D, LX, s0 - 2, W - LX - 14); M.append(D);
    // le strade sono alte quanto le tappe accanto (almeno 16 px per lezione); le carte stanno sotto tutto
    const maxC = Math.max(...S.map(r => r.tot)), u = Math.max(16, Math.floor(D.offsetHeight / (maxC - 2)));
    let fine = Math.max(s0 - 2 + D.offsetHeight, s0 + maxC * u + 50);
    S.forEach((R, i) => {
      const x = X[R.id], y2 = s0 + R.tot * u;
      strada(svg, STILE[R.id], x, s0, x, y2, R.tot);
      capolinea(svg, x, y2);
      // la carta sta sotto le tappe; il filo scende dal capolinea, si sposta a destra e arriva alla carta
      const top = fine + 14, yc = top + 14, g = y2 + 12 + 12 * (2 - i);
      svg.append(s('path', { d: `M${x} ${y2} V${g} H${LX - 10} V${yc} H${LX}`, fill: 'none', stroke: '#000', 'stroke-width': 3 }));
      const c = carta(R, U); pos(c, LX, top, W - LX - 12); M.append(c);
      fine = top + c.offsetHeight;
    });
    // i quadratini si disegnano per ultimi: i fili passano dietro
    staz.forEach(([yy, n]) => numero(svg, X.hk, yy, n, 22, !!U && U.np === n));
    for (const R of S) tappeSullaStrada(svg, R, U, c => [X[R.id], s0 + c * u], 20);
    svg.setAttribute('height', fine + 10);
    M.style.height = (fine + 28) + 'px';
    M.after(bloccoGo());
  }

  // ---- computer: la mappa corre verso destra ----
  // Il tronco (tappe 1-3) sta sopra la linea a sinistra, il bivio a 0,405 W, le strade cominciano a 0,48 W; sopra le strade le tappe 4-8
  // (si dispongono in colonne da sole); la strada più lunga finisce a 51 px dal bordo; le carte stanno sotto i capolinea, da sinistra, senza mai sovrapporsi.
  function disegnaOrizzontale(M, W, U) {
    const svg = s('svg', { class: 'hm-linee', width: W, height: 10 });
    M.append(svg);
    const S = strade(), T = tappe(), s0 = Math.round(W * 0.48), F = Math.round(W * 0.405), maxC = Math.max(...S.map(r => r.tot));
    const u = (W - 51 - s0) / maxC;
    // le tre tappe del tronco, sopra la linea
    const xL = 40, gap = 16, w = Math.floor((s0 - 26 - xL - 2 * gap) / 3);
    const ferme = T.slice(0, TRONCO).map((t, i) => { const f = fermata(t, U); pos(f, xL + i * (w + gap), 0, w); M.append(f); return f; });
    const D = dopoBivio(T, U, W - 40 - s0 >= 660 ? 'repeat(5, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))');
    pos(D, s0, 0, W - 40 - s0); M.append(D);
    const Y = Math.max(...ferme.map(f => f.offsetHeight), D.offsetHeight) + 26 + 14;
    const YS = { hk: Y, riichi: Y + 56, mcr: Y + 112 };
    ferme.forEach(f => { f.style.top = (Y - 26 - f.offsetHeight) + 'px'; });
    D.style.top = (Y - 26 - D.offsetHeight) + 'px';
    filo(svg, { x1: 30, x2: s0, y1: Y, y2: Y }, 'stroke:#fff;stroke-width:10');
    raccordo(svg, 'nera', F, Y, s0, YS.riichi, false);
    raccordo(svg, 'binari', F, Y, s0, YS.mcr, false);
    // le strade, e dove finiscono
    const fine = {};
    for (const R of S) { fine[R.id] = s0 + R.tot * u; strada(svg, STILE[R.id], s0, YS[R.id], fine[R.id], YS[R.id], R.tot); }
    // i quadratini numerati: 1-3 sul tronco (con un gambo che li lega alla tappa), 4-8 sulle strade
    ferme.forEach((f, i) => filo(svg, { x1: xL + i * (w + gap) + 11, x2: xL + i * (w + gap) + 11, y1: Y - 26, y2: Y - 8 }, 'stroke:#000;stroke-width:2'));
    M.append(etichetta('Qui la strada si divide', F - 220, Y + 16));
    // le carte, sotto i capolinea: da sinistra a destra, ognuna il più vicino possibile al suo capolinea senza toccare le altre
    const topC = YS.mcr + 70, grande = W >= 1280, larg = grande ? [300, 270, 240] : [270, 250, 230];
    const sx = [];
    S.forEach((R, i) => { sx.push(Math.max(i ? sx[i - 1] + larg[i - 1] + 20 : 20, fine[R.id] + 20 - larg[i])); });
    for (let i = S.length - 1; i >= 0; i--) {
      const max = i === S.length - 1 ? W - 20 : sx[i + 1] - 20;
      if (sx[i] + larg[i] > max) sx[i] = max - larg[i];
    }
    // il filo parte dal capolinea (spostato a sinistra se due strade finiscono vicine)
    const wx = S.map(R => fine[R.id]);
    for (let i = 0; i < S.length - 1; i++) if (Math.abs(wx[i] - wx[i + 1]) < 20) wx[i] -= 16;
    let fondo = 0;
    S.forEach((R, i) => {
      const c = carta(R, U); pos(c, sx[i], topC, larg[i]); M.append(c);
      fondo = Math.max(fondo, topC + c.offsetHeight);
      // il filo scende dal capolinea; se la carta non sta sotto, fa un gomito
      const ax = Math.max(sx[i] + 14, Math.min(wx[i], sx[i] + larg[i] - 14)), lv = topC - 14 - 10 * (2 - i);
      const d = ax === wx[i] ? `M${ax} ${YS[R.id]} V${topC}` : `M${wx[i]} ${YS[R.id]} V${lv} H${ax} V${topC}`;
      svg.append(s('path', { d, fill: 'none', stroke: '#000', 'stroke-width': 3 }));
    });
    for (const R of S) capolinea(svg, fine[R.id], YS[R.id]);
    // i quadratini si disegnano per ultimi: i fili passano dietro
    ferme.forEach((f, i) => numero(svg, xL + i * (w + gap) + 11, Y, i + 1, 22, !!U && U.np === i + 1));
    for (const R of S) tappeSullaStrada(svg, R, U, c => [s0 + c * u, YS[R.id]], 22);
    // il nome di ogni strada all'inizio dei binari, e "Sei qui" sotto il quadratino della tappa di chi ha già scelto
    let xq = null;
    if (U && U.np > TRONCO) { const R = S.find(r => r.id === U.reg); xq = s0 + somma(R.cnt.slice(0, U.np - TRONCO - 1)) * u; }
    for (const R of S) {
      if (U && xq !== null && U.reg === R.id && xq - 11 < s0 + 150) continue;   // lo spazio serve a "Sei qui"
      M.append(etichetta(`${R.n} · ${R.R.nome}`, s0 - 6, YS[R.id] + 16));
    }
    if (xq !== null) M.append(etichetta(testoQui(U), xq - 11, YS[U.reg] + 16, 'hm-qui'));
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

  // il tempo detto in testa alla pagina: dal regolamento più corto al più lungo
  function tempoTutti() {
    const t = strade().map(r => r.tutte), a = Math.round(Math.min(...t) / 7), b = Math.round(Math.max(...t) / 7);
    return a === b ? `circa ${a} settimane` : `da ${a} a ${b} settimane`;
  }

  return function vistaHome(view) {
    const U = statoUtente();
    const testa = h('div', { class: 'hm-testa' },
      h('div', { class: 'hm-apertura' },
        h('h1', {}, 'Otto tappe. ', h('em', {}, 'Una alla volta.')),
        h('p', {}, `Il corso ha otto tappe, uguali nei tre regolamenti. Le prime tre sono quasi le stesse per tutti; poi la strada si divide, perché cambiano le combinazioni e i punti. A una lezione al giorno ci vogliono ${tempoTutti()}. Poi, per giocare bene, serve giocare.`)),
      U ? biglietto(U) : null);
    view.append(h('div', { class: 'hm' }, testa, h('div', { class: 'hm-mappa', id: 'hm-mappa' }), piede()));
    attuale = view;
    disegna(view);
    // i caratteri possono arrivare dopo il primo disegno: si ricalcola quando tutto è caricato
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (view.isConnected) disegna(view); });
  };
})();
