// ===== Oggi: tre esercizi al giorno, "Riconosci le tessere", "Quale ti manca?", percorso, dati =====
// Gli esercizi vengono da MJ.eserciziDati (js/esercizi-dati.js). La scelta di ogni giorno è decisa dalla data e dal livello
// raggiunto: la stessa data e lo stesso livello danno sempre gli stessi tre esercizi, e una volta scelti restano quelli.
const OGGI_N = 3;
const OGGI = {
  banco: reg => MJ.eserciziDati[LEZ.chiave(reg)] || [],
  // un esercizio per codice: prima quelli fatti a mano, poi il catalogo (js/catalogo-ui.js)
  trova(reg, id) { return OGGI.banco(reg).find(e => e.id === id) || (typeof CAT !== 'undefined' ? CAT.trova(reg, id) : null); },
  livello(reg) { return Math.max(1, Math.min(5, 1 + Math.floor(Store.r(reg).esercizi.giusti / 9))); },
  // sceglie n esercizi: livelli L-1 e L, tipi diversi, quelli non ancora visti prima.
  // Uno su tre viene dal catalogo (js/catalogo-ui.js), ai livelli corrispondenti (un livello di Oggi = due del catalogo);
  // quando gli esercizi fatti a mano di questo livello sono finiti, il catalogo prende tutto il posto.
  scegli(reg, seme, n, livello, escludi) {
    const rnd = MJ.tavolo.rng(seme), R = Store.r(reg), visti = new Set(R.visti || []);
    escludi = new Set(escludi || []);
    const haCat = typeof CAT !== 'undefined' && CAT.indice(reg).items.length > 0;
    const catPool = haCat ? CAT.meta(reg).filter(e => e.livello <= livello && e.livello >= Math.max(1, livello - 1) && !escludi.has(e.id) && !visti.has(e.id) && !CAT.risolto(reg, e.id)) : [];
    let pool = OGGI.banco(reg).filter(e => e.livello <= livello && e.livello >= Math.max(1, livello - 1) && !escludi.has(e.id));
    if (pool.length < n * 2) pool = OGGI.banco(reg).filter(e => e.livello <= livello + 1 && !escludi.has(e.id));
    let nuovi = pool.filter(e => !visti.has(e.id));
    let daCat = n >= 3 && catPool.length >= 3 ? 1 : 0;
    if (nuovi.length < n * 2 && catPool.length >= n) { pool = catPool; nuovi = catPool; daCat = 0; }
    const usa = nuovi.length >= n - daCat ? nuovi : pool;
    const mescolati = MJ.tavolo.mescola(usa, rnd), scelti = [], tipi = new Set(), voglio = n - daCat;
    for (const e of mescolati) { if (scelti.length < voglio && !tipi.has(e.tipo)) { scelti.push(e); tipi.add(e.tipo); } }
    for (const e of mescolati) { if (scelti.length < voglio && !scelti.includes(e)) scelti.push(e); }
    if (daCat) {
      const m = MJ.tavolo.mescola(catPool, rnd), diverso = m.find(e => !tipi.has(e.tipo)) || m[0];
      scelti.push(diverso);
    }
    return scelti.map(e => e.id);
  },
  ricorda(reg, id) {
    const R = Store.r(reg); R.visti = (R.visti || []).filter(x => x !== id); R.visti.push(id);
    if (R.visti.length > 90) R.visti = R.visti.slice(-90);
  },
};

function statoOggi() {
  const d = Store.data, reg = d.regola;
  if (!d.daily || d.daily.date !== today()) d.daily = { date: today() };
  if (!d.daily[reg]) d.daily[reg] = { pos: 0, esiti: [], ids: null, ric: { giri: 0, perle: 0, tot: 0, ok: 0 }, manca: { giri: 0, perle: 0, tot: 0, ok: 0 }, extra: { ids: null, pos: 0 } };
  const st = d.daily[reg];
  if (!st.ids || st.ids.length !== OGGI_N) { st.ids = OGGI.scegli(reg, `oggi-${reg}-${today()}-L${OGGI.livello(reg)}`, OGGI_N, OGGI.livello(reg)); st.pos = 0; st.esiti = []; Store.save(); }
  for (const k of ['ric', 'manca']) if (!st[k]) st[k] = { giri: 0, perle: 0, tot: 0, ok: 0 };
  if (!st.extra) st.extra = { ids: null, pos: 0 };
  return st;
}

function vistaOggi(view) {
  const R = regolaAttuale(), reg = Store.data.regola;
  const host = h('div', { class: 'oggi-host' });
  view.append(host);
  if (Sync.on && Sync.logged && !Store.data.seen.dedica) Sync.dedica().then(D => {
    if (!D || !D.messaggio || !view.isConnected) return;
    const c = blocco('DEDICA', h('p', { class: 'kicker' }, D.titolo || ''), h('p', {}, D.messaggio), D.firma ? h('p', { class: 'dim' }, D.firma) : null,
      h('div', { class: 'azioni' }, btn('Ok', () => { Store.data.seen.dedica = true; Store.save(); c.remove(); }, 'primary')));
    view.prepend(c);
  });
  // sul computer, sotto l'esercizio: il giro di oggi, la tessera del giorno, una pagina della lezione (sul telefono nascosto)
  const inPiu = h('div', { class: 'oggi-inpiu' });
  const resto = h('div', { class: 'oggi-resto' });
  view.append(resto, inPiu);
  const tornaOggi = () => { disegnaOggi(host); disegnaResto(); suInizio(); };
  function disegnaResto() {
    resto.innerHTML = '';
    const senzaFiori = R.tessere === 34, st = statoOggi(), prossima = LEZ.prossima(reg), fatte = LEZ.fatte(reg), perc = LEZ.percorso(reg);
    resto.append(
      blocco('ANCHE', h('div', { class: 'altri' },
        h('button', { class: 'mini', type: 'button', onclick: () => { host.scrollIntoView(); disegnaRiconosci(host, tornaOggi); suInizio(); } },
          h('h3', {}, 'Riconosci le tessere'),
          h('div', { class: 'riga-tessere' }, ...(senzaFiori ? ['6z', '5z', '4z'] : ['6z', '5z', 'f5']).map(c => MJ.ui.tessera(c))),
          h('small', {}, st.ric.giri ? `GIRI OGGI: ${st.ric.giri}` : 'UN GIRO DA 8')),
        h('button', { class: 'mini', type: 'button', onclick: () => { disegnaManca(host, tornaOggi); suInizio(); } },
          h('h3', {}, 'Quale ti manca?'),
          h('div', { class: 'riga-tessere' }, ...['4s', '5s'].map(c => MJ.ui.tessera(c))),
          h('small', {}, st.manca.giri ? `GIRI OGGI: ${st.manca.giri}` : 'UN GIRO DA 5')))),
      blocco('CATALOGO', h('h3', { class: 'cat-oggi-t' }, 'Catalogo di esercizi'),
        h('p', { class: 'small dim' }, typeof CAT !== 'undefined' && CAT.indice(reg).items.length ? `${MJ.calcolo.num(CAT.indice(reg).items.length)} esercizi in ${CAT.LIVELLI} livelli, per tema, senza fine.` : ''),
        h('div', { class: 'azioni' }, btn('Apri il catalogo', () => go('catalogo'), 'alt'), typeof CAT !== 'undefined' && CAT.dovuti(reg).length ? btn(`Ripasso · ${CAT.dovuti(reg).length}`, () => go('catalogo/ripasso'), 'alt') : null)),
      blocco('PERCORSO', h('div', { class: 'lezione-riga' },
        h('div', { class: 'grande' }, String(prossima ? prossima.n : perc.length).padStart(2, '0'), h('span', {}, '/' + String(perc.length).padStart(2, '0'))),
        h('h3', {}, prossima ? prossima.titolo : 'Percorso finito', h('small', {}, `Lezioni · ${R.nome} · ${fatte} fatte`))),
        h('div', { class: 'celle', 'aria-hidden': 'true' }, ...perc.map(x => h('i', { class: Store.unita(LEZ.chiaveStato(x), reg).lezione ? 'fatta' : (prossima && prossima.n === x.n ? 'ora' : '') }))),
        h('div', { class: 'azioni' }, btn(prossima ? (Store.unita(LEZ.chiaveStato(prossima), reg).pos ? 'Riprendi la lezione' : 'Comincia la lezione') : 'Rivedi le lezioni', () => go(prossima ? 'lezioni/' + prossima.n : 'lezioni'), 'alt'))),
      blocco('TU', h('div', { class: 'dati' },
        h('div', {}, h('div', { class: 'v' }, String(Store.streak())), h('div', { class: 'k' }, 'giorni di fila')),
        h('div', {}, h('div', { class: 'v' }, String(Store.tessereNote()), h('small', {}, '/' + R.tessere)), h('div', { class: 'k' }, 'tessere note')),
        h('div', {}, h('div', { class: 'v' }, String(Store.r().esercizi.fatti)), h('div', { class: 'k' }, 'esercizi')))),
      piede());
    disegnaInPiu(inPiu, reg);
  }
  disegnaOggi(host, disegnaResto);
  disegnaResto();
}

// ---------- sul computer, sotto l'esercizio (solo dati già esistenti: banco degli esercizi, tessere, lezioni) ----------
const OGGI_TIPI = { riconosci: 'Riconosci la tessera', scarta: 'Quale scarti', attese: 'Che cosa aspetti', punti: 'Conta i punti', scelta: 'Domanda', tocca: 'Trova le tessere', completa: 'Mano completa?' };
function disegnaInPiu(el, reg) {
  el.innerHTML = '';
  const st = statoOggi(), T = MJ.tessere;
  // 1. il giro di oggi: i tre esercizi, fatti, in corso, da fare
  const fatti = Math.min(st.pos, st.ids.length);
  const giro = h('div', { class: 'giro-oggi' }, ...st.ids.map((id, i) => {
    const E = OGGI.trova(reg, id) || {}, stato = i < st.pos ? 'fatto' : (i === st.pos ? 'ora' : 'poi');
    const p = st.esiti[i] || 0;
    return h('div', { class: 'go-c ' + stato },
      h('span', { class: 'go-n' }, String(i + 1).padStart(2, '0')),
      h('span', { class: 'go-t' }, OGGI_TIPI[E.tipo] || 'Esercizio'),
      h('span', { class: 'go-s' }, stato === 'fatto' ? (p ? '✓ ' + plural(p, 'perla', 'perle') : '✓ fatto') : stato === 'ora' ? 'adesso' : 'dopo'));
  }));
  const perleOggi = st.esiti.reduce((a, b) => a + b, 0);
  // 2. la tessera del giorno: decisa dalla data, con il nome, gli ideogrammi, la scritta del set e la prima lezione che la mostra
  const tutte = codiciTessere(reg), c = tutte[Math.floor(MJ.tavolo.rng(`tessera-${reg}-${today()}`)() * tutte.length)], id = T.id(c);
  const note = Store.r(reg).note[c] || 0;
  const perc = LEZ.percorso(reg);
  const dove = perc.find(l => l.passi.some(p => ['tessere', 'mano', 'tessera'].some(k => p[k] && MJ.ui.analizza(p[k]).includes(c))));
  const tessera = h('div', { class: 'tg' }, h('div', { class: 'tg-t' }, MJ.ui.tessera(c)),
    h('div', { class: 'tg-c' },
      h('p', { class: 'tg-nome' }, T.nome(id)),
      h('p', { class: 'tg-han', lang: 'zh' }, T.cinese(id)),
      id >= 27 ? h('p', { class: 'dim small' }, `Sul set: ${T.scrittaSet(id)}`) : null,
      h('p', { class: 'small' }, note >= 2 ? `La riconosci: giusta ${note} volte.` : note ? 'Riconosciuta una volta: ancora una per saperla.' : 'Non l\'hai ancora riconosciuta negli esercizi.'),
      dove ? h('a', { class: 'tg-l', href: '#lezioni/' + dove.n }, `Lezione ${dove.n}: ${dove.titolo}`) : null));
  // 3. una pagina della lezione in corso (la prossima schermata di testo con tessere)
  const l = LEZ.prossima(reg) || perc[perc.length - 1], u = Store.unita(LEZ.chiaveStato(l), reg);
  const testi = l.passi.map((p, i) => [p, i]).filter(([p]) => p.tipo === 'testo');
  const scelto = testi.find(([p, i]) => i >= (u.pos || 0) && p.tessere) || testi.find(([p]) => p.tessere) || testi[0];
  let pagina = null;
  if (scelto) {
    const [p] = scelto, tess = p.tessere ? MJ.ui.analizza(p.tessere) : [];
    pagina = h('div', { class: 'lp' }, h('h3', {}, p.titolo || l.titolo), h('p', { class: 'lp-testo' }, String(p.testo || '').split(/\n\n+/)[0]),
      tess.length ? h('div', { class: 'riga-tessere lp-t' + (tess.length > 9 ? ' fitta' : '') }, ...tess.map(x => MJ.ui.tessera(x))) : null,
      h('div', { class: 'azioni' }, btn(u.pos ? 'Riprendi la lezione' : 'Leggi la lezione', () => go('lezioni/' + l.n), 'alt piccolo')));
  }
  el.append(
    blocco('GIRO', tag('Esercizi di oggi', `${fatti} / ${st.ids.length}`), giro, h('p', { class: 'small dim go-p' }, perleOggi ? `Oggi con gli esercizi: ${plural(perleOggi, 'perla', 'perle')}.` : 'Due perle per la scelta migliore, una per una buona.')),
    blocco('TESSERA', tag('Tessera del giorno', shortDate(today())), tessera),
    pagina ? blocco('LEZIONE', tag(`Dalla lezione ${l.n}`, l.titolo), pagina) : null);
}

// ---------- i tre esercizi del giorno ----------
function disegnaOggi(host, dopo) {
  host.innerHTML = '';
  const reg = Store.data.regola, st = statoOggi();
  const trova = id => OGGI.trova(reg, id);
  if (st.pos >= st.ids.length) return disegnaFattoOggi(host, st, dopo);
  const E = trova(st.ids[st.pos]);
  if (!E) { st.pos++; Store.save(); return disegnaOggi(host, dopo); }
  const el = MJ.comp.prova(E, { reg, avanti: st.pos + 1 >= st.ids.length ? 'Finito' : 'Avanti', onFine: info => {
    st.esiti.push(info.punti); st.pos++;
    OGGI.ricorda(reg, E.id);
    Store.registraEsercizio(info.punti, E.tipo === 'riconosci' ? [E.tessera] : [], reg);
    if (E.rec) CAT.segna(reg, E.id, info.punti, E.rec);
    if (info.punti) Store.addPerle(info.punti); else Store.save();
    disegnaOggi(host, dopo); if (dopo) dopo();
    suInizio();
  } });
  host.append(blocco('OGGI', tag('Esercizio del giorno', `${st.pos + 1} / ${st.ids.length}`), el));
}
function disegnaFattoOggi(host, st, dopo) {
  const reg = Store.data.regola, tot = st.esiti.reduce((a, b) => a + b, 0);
  const extra = st.extra;
  if (extra.ids && extra.pos < extra.ids.length) return disegnaExtra(host, st, dopo);
  host.append(blocco('OGGI', tag('Esercizio del giorno', 'fatto'),
    h('h2', {}, 'Per oggi basta così'),
    h('p', {}, `Hai fatto tutti e ${st.ids.length} gli esercizi: ${tot} ${tot === 1 ? 'perla' : 'perle'} in tutto. Domani ce ne sono di nuovi.`),
    h('p', { class: 'dim' }, 'Se hai voglia, puoi allenarti ancora: tre esercizi in più, senza perle.'),
    h('div', { class: 'azioni' }, btn('Allenati ancora', () => {
      st.extra = { ids: OGGI.scegli(reg, `extra-${reg}-${today()}-${Date.now()}`, OGGI_N, OGGI.livello(reg), st.ids), pos: 0 }; Store.save();
      disegnaOggi(host, dopo);
    }, 'alt'))));
}
function disegnaExtra(host, st, dopo) {
  const reg = Store.data.regola, ex = st.extra;
  const E = OGGI.trova(reg, ex.ids[ex.pos]);
  if (!E) { ex.pos++; Store.save(); return disegnaOggi(host, dopo); }
  const el = MJ.comp.prova(E, { reg, avanti: ex.pos + 1 >= ex.ids.length ? 'Finito' : 'Avanti', onFine: info => {
    ex.pos++; OGGI.ricorda(reg, E.id);
    Store.registraEsercizio(info.punti, E.tipo === 'riconosci' ? [E.tessera] : [], reg);
    if (E.rec) CAT.segna(reg, E.id, info.punti, E.rec);
    Store.save(); disegnaOggi(host, dopo); suInizio();
  } });
  host.append(blocco('ALLENAMENTO', tag('Senza perle', `${ex.pos + 1} / ${ex.ids.length}`), el));
}

// ---------- "Riconosci le tessere": un giro da 8 ----------
const GIRO_RIC = 8, GIRO_MANCA = 5;
function codiciTessere(reg) {
  const out = []; for (const s of 'mps') for (let i = 1; i <= 9; i++) out.push(i + s);
  for (let i = 1; i <= 7; i++) out.push(i + 'z');
  if (REGOLE[reg].tessere > 34) for (let i = 1; i <= 8; i++) out.push('f' + i);
  return out;
}
function distrattori(c, tutte, rnd, n) {
  const ids = new Set(), simili = [];
  const num = /^\d[mps]$/.test(c) ? +c[0] : 0, seme = c[1];
  if (num) {
    for (const s of 'mps') if (s !== seme) simili.push(num + s);
    for (const d of [-2, -1, 1, 2]) if (num + d >= 1 && num + d <= 9) simili.push((num + d) + seme);
  } else if (c[0] === 'f') { for (let i = 1; i <= 8; i++) if ('f' + i !== c) simili.push('f' + i); }
  else for (let i = 1; i <= 7; i++) if (i + 'z' !== c) simili.push(i + 'z');
  const lista = MJ.tavolo.mescola(simili.filter(x => tutte.includes(x)), rnd), out = [];
  for (const x of lista) if (out.length < n) out.push(x);
  for (const x of MJ.tavolo.mescola(tutte, rnd)) if (out.length < n && x !== c && !out.includes(x)) out.push(x);
  return out;
}
function disegnaRiconosci(host, indietro) {
  host.innerHTML = '';
  const reg = Store.data.regola, st = statoOggi(), R = Store.r(reg), rnd = MJ.tavolo.rng(`ric-${reg}-${today()}-${st.ric.giri}-${Math.floor(Math.random() * 1e6)}`);
  const tutte = codiciTessere(reg);
  // si preferiscono le tessere che conosci meno
  const ordine = MJ.tavolo.mescola(tutte, rnd).sort((a, b) => Math.min(2, R.note[a] || 0) - Math.min(2, R.note[b] || 0));
  const scelte = MJ.tavolo.mescola(ordine.slice(0, GIRO_RIC + 6), rnd).slice(0, GIRO_RIC);
  let i = 0, ok = 0;
  function avanti() {
    host.innerHTML = '';
    if (i >= scelte.length) return riepilogo();
    const c = scelte[i], opz = MJ.tavolo.mescola([c].concat(distrattori(c, tutte, rnd, 3)), rnd);
    const passo = { tipo: 'riconosci', domanda: 'Che tessera è?', tessera: c, opzioni: opz, risposta: c, spiegazione: '' };
    const el = MJ.comp.prova(passo, { reg, avanti: i + 1 >= scelte.length ? 'Finito' : 'Avanti', onFine: info => {
      Store.registraEsercizio(info.punti, [c], reg); if (info.ok) ok++; i++; avanti(); suInizio();
    } });
    host.append(blocco('RICONOSCI', tag('Riconosci le tessere', `${i + 1} / ${scelte.length}`), el, h('div', { class: 'azioni' }, btn('Esci', indietro, 'alt piccolo'))));
  }
  function riepilogo() {
    st.ric.giri++; st.ric.tot += scelte.length; st.ric.ok += ok;
    const perle = st.ric.perle >= 2 ? 0 : Math.min(2 - st.ric.perle, ok >= 7 ? 2 : ok >= 4 ? 1 : 0);
    st.ric.perle += perle; Store.save();
    if (perle) Store.addPerle(perle);
    host.append(blocco('RICONOSCI', tag('Riconosci le tessere', 'finito'), h('h2', {}, `${ok} su ${scelte.length}`),
      h('p', {}, ok >= 7 ? 'Le conosci quasi tutte.' : ok >= 4 ? 'Si comincia a vedere la differenza.' : 'Va bene così: più ne guardi, più le riconosci.'),
      perle ? h('p', {}, `Hai guadagnato ${perle} ${perle === 1 ? 'perla' : 'perle'}.`) : h('p', { class: 'dim' }, st.ric.perle >= 2 ? 'Oggi le perle di questo gioco sono finite: continua pure per allenarti.' : ''),
      h('div', { class: 'azioni' }, btn('Un altro giro', () => disegnaRiconosci(host, indietro), 'primary'), btn('Torna a Oggi', indietro, 'alt'))));
  }
  avanti();
}

// ---------- "Quale ti manca?": mani pronte, una tessera da trovare ----------
// Si costruisce una mano completa a caso, si toglie una tessera e le attese le calcola il motore.
function generaMano(reg, rnd) {
  const T = MJ.tessere, M = MJ.mano, opz = MJ.comp.opzioni(reg, 0);
  for (let prova = 0; prova < 200; prova++) {
    const c = new Int8Array(34); let ok = true, onori = 0;
    const aggiungi = (t, n) => { c[t] += n; if (c[t] > 4) ok = false; };
    for (let g = 0; g < 4 && ok; g++) {
      if (rnd() < 0.4) { const t = Math.floor(rnd() * (rnd() < 0.15 ? 34 : 27)); if (t >= 27) onori++; aggiungi(t, 3); }
      else { const s = Math.floor(rnd() * 3), n = Math.floor(rnd() * 7); const t = s * 9 + n; aggiungi(t, 1); aggiungi(t + 1, 1); aggiungi(t + 2, 1); }
    }
    aggiungi(Math.floor(rnd() * (rnd() < 0.15 ? 34 : 27)), 2);
    if (!ok || onori > 1) continue;
    const ids = T.daContatori(c), tolta = ids[Math.floor(rnd() * ids.length)];
    c[tolta]--;
    const w = M.attese(c, opz);
    if (w.length < 1 || w.length > 3) continue;
    // la mano non deve essere già completa o una forma speciale strana
    if (M.shanten(c, opz) !== 0) continue;
    return { mano: T.formatta(T.daContatori(c)), attese: w.map(T.str) };
  }
  return { mano: '123m 456p 789s 55z 12m', attese: ['3m'] };
}
function disegnaManca(host, indietro) {
  host.innerHTML = '';
  const reg = Store.data.regola, st = statoOggi(), rnd = MJ.tavolo.rng(`manca-${reg}-${today()}-${st.manca.giri}-${Math.floor(Math.random() * 1e6)}`);
  const tutte = codiciTessere(reg).filter(c => c[0] !== 'f');
  let i = 0, ok = 0;
  function avanti() {
    host.innerHTML = '';
    if (i >= GIRO_MANCA) return riepilogo();
    const q = generaMano(reg, rnd), giuste = q.attese;
    // sei tessere da toccare: 1 o 2 giuste e le altre sbagliate (non in attesa)
    const quante = Math.min(giuste.length, rnd() < 0.5 ? 1 : 2);
    const prese = MJ.tavolo.mescola(giuste, rnd).slice(0, quante);
    const sbagliate = MJ.tavolo.mescola(tutte.filter(c => !giuste.includes(c)), rnd).slice(0, 6 - quante);
    const pool = MJ.tavolo.mescola(prese.concat(sbagliate), rnd);
    const passo = { tipo: 'tocca', domanda: 'Hai la mano pronta: quale tessera ti fa vincere?', tessere: pool.join(' '), risposta: giuste, spiegazione: `Ti fanno vincere: ${giuste.map(MJ.ui.nome).join(', ')}.` };
    const el = MJ.comp.prova(passo, { reg, avanti: i + 1 >= GIRO_MANCA ? 'Finito' : 'Avanti', onFine: info => {
      Store.registraEsercizio(info.punti, info.ok ? giuste : [], reg); if (info.ok) ok++; i++; avanti(); suInizio();
    } });
    const mano = MJ.comp.vediMano(q.mano);
    el.querySelector('.domanda').after(mano);
    host.append(blocco('MANCA', tag('Quale ti manca?', `${i + 1} / ${GIRO_MANCA}`), el, h('div', { class: 'azioni' }, btn('Esci', indietro, 'alt piccolo'))));
  }
  function riepilogo() {
    st.manca.giri++; st.manca.tot += GIRO_MANCA; st.manca.ok += ok;
    const perle = st.manca.perle >= 2 ? 0 : Math.min(2 - st.manca.perle, ok >= 4 ? 2 : ok >= 2 ? 1 : 0);
    st.manca.perle += perle; Store.save();
    if (perle) Store.addPerle(perle);
    host.append(blocco('MANCA', tag('Quale ti manca?', 'finito'), h('h2', {}, `${ok} su ${GIRO_MANCA}`),
      h('p', {}, ok >= 4 ? 'Occhio da giocatore.' : 'Con la pratica le attese si vedono al volo.'),
      perle ? h('p', {}, `Hai guadagnato ${perle} ${perle === 1 ? 'perla' : 'perle'}.`) : h('p', { class: 'dim' }, st.manca.perle >= 2 ? 'Oggi le perle di questo gioco sono finite: continua pure per allenarti.' : ''),
      h('div', { class: 'azioni' }, btn('Un altro giro', () => disegnaManca(host, indietro), 'primary'), btn('Torna a Oggi', indietro, 'alt'))));
  }
  avanti();
}
