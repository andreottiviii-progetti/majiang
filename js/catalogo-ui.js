// ===== Catalogo degli esercizi: per livello, per tema, infinito, ripasso, a caso =====
// I dati stanno in js/catalogo-riichi.js, catalogo-hongkong.js, catalogo-mcr.js (MJ.catalogoDati); la lettura, le spiegazioni
// e il controllo in js/catalogo-motore.js; il generatore (allenamento infinito) in js/catalogo-gen.js.
// Progressi: Store.r(reg).cat.e[id] = [tentativi, giuste, serie di giuste dopo un errore, ultimo giorno, ripasso dal giorno, istante]
// (così viaggiano anche online insieme agli altri progressi). Un esercizio sbagliato torna nel ripasso dopo 1, 3 e 7 giorni,
// finché non lo azzecchi tre volte di fila. Il catalogo non dà perle: serve ad allenarsi (le perle restano a Oggi).
const CAT = (() => {
  const LIVELLI = 10, SERIE = 10, SBLOCCA = 20;
  const chiave = r => (r === 'hk' ? 'hongkong' : r);
  const TIPO_PROVA = { r: 'riconosci', t: 'tocca', m: 'scelta', c: 'completa', a: 'attese', s: 'scarta', p: 'punti', v: 'scelta', k: 'scelta', u: 'scelta', d: 'tocca' };
  const cache = {};
  const dayN = () => { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };

  // indice leggero di tutti gli esercizi di un regolamento (senza ricalcolare niente)
  function indice(reg) {
    if (cache[reg]) return cache[reg];
    const D = MJ.catalogoDati && MJ.catalogoDati[chiave(reg)], lista = D ? D.e : [];
    const items = [], liv = Array.from({ length: LIVELLI + 1 }, () => []), tema = {}, per = new Map();
    lista.forEach((rec, i) => {
      let id = MJ.catalogo.id(rec);
      while (per.has(id)) id += 'x';
      const it = { i, rec, id, lv: rec[1], tema: rec[2], tipo: rec[0] };
      items.push(it); liv[it.lv].push(it); (tema[it.tema] = tema[it.tema] || []).push(it); per.set(id, it);
    });
    return (cache[reg] = { items, liv, tema, per });
  }
  function dati(reg) {
    const r = Store.r(reg);
    if (!r.cat) r.cat = {};
    r.cat.e = r.cat.e || {}; r.cat.x = r.cat.x || {};
    return r.cat;
  }
  const risolto = (reg, id) => { const a = dati(reg).e[id]; return !!(a && a[1] > 0); };
  const provato = (reg, id) => { const a = dati(reg).e[id]; return !!(a && a[0] > 0); };

  // registra un risultato (punti: 2 ottimo, 1 buono, 0 sbagliato)
  function segna(reg, id, punti, rec) {
    const c = dati(reg), oggi = dayN();
    const a = c.e[id] || (c.e[id] = [0, 0, 0, 0, 0, 0]);
    a[0]++; a[3] = oggi; a[5] = Date.now();
    if (punti > 0) {
      a[1]++;
      if (a[4]) {
        a[2]++;
        if (a[2] >= 3) { a[4] = 0; delete c.x[id]; } else a[4] = oggi + (a[2] === 1 ? 3 : 7);
      }
    } else {
      a[2] = 0; a[4] = oggi + 1;
      if (rec && !indice(reg).per.has(id)) {
        c.x[id] = rec;
        const k = Object.keys(c.x); for (let j = 0; j < k.length - 80; j++) delete c.x[k[j]];
      }
    }
  }
  function registra(reg, id, punti, rec, tessere) { segna(reg, id, punti, rec); Store.registraEsercizio(punti, tessere || [], reg); }

  function conteggio(reg, lv) {
    const L = indice(reg).liv[lv] || [], c = dati(reg);
    let ris = 0, fatti = 0;
    L.forEach(it => { const a = c.e[it.id]; if (a && a[0]) { fatti++; if (a[1] > 0) ris++; } });
    return { tot: L.length, ris, fatti };
  }
  function aperto(reg, lv) {
    if (lv <= 1 || dati(reg).tutti) return true;
    return conteggio(reg, lv - 1).ris >= SBLOCCA || conteggio(reg, lv).fatti > 0;
  }
  function livelloAttuale(reg) {
    const ix = indice(reg); let m = 1;
    for (let lv = 1; lv <= LIVELLI; lv++) if (ix.liv[lv].length && aperto(reg, lv)) m = lv;
    return m;
  }
  const nSerie = (reg, lv) => Math.ceil(indice(reg).liv[lv].length / SERIE);
  const voceSerie = (reg, lv, k) => indice(reg).liv[lv].slice(k * SERIE, k * SERIE + SERIE);
  function statoSerie(reg, lv, k) {
    const v = voceSerie(reg, lv, k), c = dati(reg);
    let ris = 0, fatti = 0;
    v.forEach(it => { const a = c.e[it.id]; if (a && a[0]) { fatti++; if (a[1] > 0) ris++; } });
    return { tot: v.length, ris, fatti };
  }
  // la prima serie del livello in cui c'è ancora qualcosa da provare
  function prossimaSerie(reg, lv) {
    for (let k = 0; k < nSerie(reg, lv); k++) if (statoSerie(reg, lv, k).fatti < statoSerie(reg, lv, k).tot) return k;
    return 0;
  }
  function dovuti(reg) {
    const c = dati(reg), oggi = dayN(), ix = indice(reg), out = [];
    for (const id in c.e) {
      const a = c.e[id];
      if (a[4] && a[4] <= oggi) { const it = ix.per.get(id), rec = it ? it.rec : c.x[id]; if (rec) out.push({ id, rec, d: a[4] }); }
    }
    return out.sort((p, q) => p.d - q.d);
  }

  // un esercizio pronto per MJ.comp.prova (con id e rec)
  function passoDi(reg, it) {
    const p = MJ.catalogo.decodifica(reg, it.rec);
    p.id = it.id; p.rec = it.rec;
    return p;
  }
  function trova(reg, id) {
    const it = indice(reg).per.get(id);
    return it ? passoDi(reg, it) : null;
  }
  // per Oggi: lista leggera con il livello da 1 a 5 e il tipo di prova
  function meta(reg) {
    const ix = indice(reg);
    if (!ix.meta) ix.meta = ix.items.map(it => ({ id: it.id, livello: Math.ceil(it.lv / 2), tipo: TIPO_PROVA[it.tipo], cat: true }));
    return ix.meta;
  }

  // ---------- scelte di esercizi ----------
  const rnd = () => MJ.tavolo.rng('cat-' + Date.now() + '-' + Math.random());
  function sceltaTema(reg, t, n) {
    const L = (indice(reg).tema[t] || []).slice().sort((a, b) => (a.lv - b.lv) || (a.i - b.i));
    const nuovi = L.filter(it => !provato(reg, it.id)), restanti = L.filter(it => provato(reg, it.id)).sort((a, b) => dati(reg).e[a.id][3] - dati(reg).e[b.id][3]);
    return nuovi.concat(restanti).slice(0, n);
  }
  function sceltaCaso(reg, n) {
    const ix = indice(reg), max = Math.min(LIVELLI, livelloAttuale(reg) + 1), r = rnd();
    const pool = ix.items.filter(it => it.lv <= max);
    const nuovi = MJ.tavolo.mescola(pool.filter(it => !risolto(reg, it.id)), r), vecchi = MJ.tavolo.mescola(pool.filter(it => risolto(reg, it.id)), r);
    // tipi diversi: si prende prima un esercizio per ogni tipo
    const scelti = [], tipi = new Set();
    for (const it of nuovi.concat(vecchi)) if (scelti.length < n && !tipi.has(it.tipo)) { scelti.push(it); tipi.add(it.tipo); }
    for (const it of nuovi.concat(vecchi)) if (scelti.length < n && !scelti.includes(it)) scelti.push(it);
    return MJ.tavolo.mescola(scelti, r);
  }
  // un esercizio nuovo generato al momento, vicino al livello raggiunto
  function nuovoInfinito(reg) {
    const cur = livelloAttuale(reg), r = rnd();
    for (let k = 0; k < 6; k++) {
      const rec = MJ.catGen.uno(reg, r, { lvMin: Math.max(1, cur - 2), lvMax: Math.min(LIVELLI, cur + 1) });
      if (rec && !MJ.catalogo.verifica(reg, rec).length) return { rec, id: MJ.catalogo.id(rec) };   // mai un esercizio non controllato
    }
    return null;
  }

  return { LIVELLI, SERIE, SBLOCCA, indice, dati, risolto, provato, segna, registra, conteggio, aperto, livelloAttuale, nSerie, voceSerie, statoSerie,
    prossimaSerie, dovuti, passoDi, trova, meta, sceltaTema, sceltaCaso, nuovoInfinito, dayN };
})();

// ---------- la schermata ----------
const MESSAGGI_SERIE = [[9, 'Quasi perfetto.'], [7, 'Bene: la mano si sta formando.'], [4, 'Si impara anche sbagliando.'], [0, 'Non importa: gli esercizi sbagliati tornano nel ripasso.']];

function vistaCatalogo(view, modo, a, b) {
  const reg = Store.data.regola, R = regolaAttuale(), ix = CAT.indice(reg);
  view.classList.add('view-cat');
  if (!ix.items.length) { view.append(intestazione(R.nome, 'Catalogo di esercizi', 'In arrivo.'), piede()); return; }
  const esci = () => go('catalogo');
  if (modo === 'livello') return catLivello(view, reg, R, Math.max(1, Math.min(CAT.LIVELLI, +a || 1)));
  if (modo === 'serie') {
    const lv = Math.max(1, Math.min(CAT.LIVELLI, +a || 1)), k = Math.max(0, +b || 0), voci = CAT.voceSerie(reg, lv, k);
    if (!voci.length) return go('catalogo/livello/' + lv);
    return catRun(view, reg, { titolo: `Livello ${lv} · serie ${k + 1}`, voci, esci: () => go('catalogo/livello/' + lv),
      fine: (ok, n) => [k + 1 < CAT.nSerie(reg, lv) ? btn('Serie ' + (k + 2), () => go(`catalogo/serie/${lv}/${k + 1}`), 'primary') : null, btn('Rifai la serie', () => render(), 'alt'), btn('Livello ' + lv, () => go('catalogo/livello/' + lv), 'alt')] });
  }
  if (modo === 'tema') {
    const t = a;
    if (!MJ.catalogo.TEMI[t] || !(ix.tema[t] || []).length) return go('catalogo');
    return catRun(view, reg, { titolo: MJ.catalogo.nomeTema(reg, t), voci: CAT.sceltaTema(reg, t, 10), esci,
      fine: () => [btn('Altri dieci', () => render(), 'primary'), btn('Catalogo', esci, 'alt')] });
  }
  if (modo === 'caso') return catRun(view, reg, { titolo: 'A caso', voci: CAT.sceltaCaso(reg, 10), esci, fine: () => [btn('Altri dieci', () => render(), 'primary'), btn('Catalogo', esci, 'alt')] });
  if (modo === 'ripasso') {
    const due = CAT.dovuti(reg).slice(0, 10);
    if (!due.length) return catRipassoVuoto(view, reg, R);
    return catRun(view, reg, { titolo: 'Ripasso', voci: due, esci, fine: () => [CAT.dovuti(reg).length ? btn('Altri da ripassare', () => render(), 'primary') : null, btn('Catalogo', esci, 'alt')] });
  }
  if (modo === 'infinito') {
    return catRun(view, reg, { titolo: 'Infinito', pesca: () => CAT.nuovoInfinito(reg), esci,
      fine: () => [btn('Altri dieci', () => render(), 'primary'), btn('Catalogo', esci, 'alt')] });
  }
  return catHub(view, reg, R, ix);
}

function catHub(view, reg, R, ix) {
  view.classList.add('view-cat-hub');
  const cur = CAT.livelloAttuale(reg), due = CAT.dovuti(reg).length, tot = ix.items.length;
  const risolti = ix.items.filter(it => CAT.risolto(reg, it.id)).length;
  view.append(intestazione(R.nome, 'Catalogo di esercizi', `${MJ.calcolo.num(tot)} esercizi, in ${CAT.LIVELLI} livelli e per tema. Ogni risposta è calcolata dal programma e spiegata. Sbagliare non costa niente: gli errori tornano nel ripasso.`));
  const prossima = CAT.prossimaSerie(reg, cur), cs = CAT.conteggio(reg, cur);
  view.append(blocco('PERCORSO', tag('Il tuo livello', `Livello ${cur}`),
    h('div', { class: 'cat-grande' }, h('span', { class: 'cat-n' }, String(risolti)), h('span', { class: 'cat-di' }, ` / ${tot}`), h('span', { class: 'cat-k' }, 'esercizi risolti')),
    h('div', { class: 'cat-barra', 'aria-hidden': 'true' }, h('i', { style: { width: Math.round(100 * risolti / tot) + '%' } })),
    h('p', { class: 'small dim' }, `Livello ${cur}: ${cs.ris} risolti su ${cs.tot}.`),
    h('div', { class: 'azioni' }, btn(`Continua: livello ${cur}, serie ${prossima + 1}`, () => go(`catalogo/serie/${cur}/${prossima}`), 'primary'))));
  const vie = h('div', { class: 'cat-vie' },
    h('a', { class: 'cat-via', href: '#catalogo/caso' }, h('b', {}, 'A caso'), h('span', {}, 'dieci esercizi misti, tipi diversi')),
    h('a', { class: 'cat-via', href: '#catalogo/infinito' }, h('b', {}, 'Infinito'), h('span', {}, 'esercizi nuovi, fatti al momento')),
    h('a', { class: 'cat-via' + (due ? ' ora' : ''), href: '#catalogo/ripasso' }, h('b', {}, 'Ripasso'), h('span', {}, due ? `${due} da rifare` : 'niente da ripassare')));
  view.append(blocco('VIE', tag('Altri modi di allenarsi', 'senza fine'), vie));
  const grid = h('div', { class: 'cat-livelli' });
  for (let lv = 1; lv <= CAT.LIVELLI; lv++) {
    const c = CAT.conteggio(reg, lv), op = CAT.aperto(reg, lv);
    if (!c.tot) continue;
    grid.append(h('a', { class: 'cat-lv ' + (!op ? 'chiuso' : c.ris === c.tot ? 'pieno' : lv === cur ? 'ora' : 'aperto'), href: op ? '#catalogo/livello/' + lv : null,
      'aria-disabled': op ? null : 'true', 'aria-label': `Livello ${lv}, ${c.ris} risolti su ${c.tot}${op ? '' : ', chiuso'}`,
      onclick: op ? null : e => { e.preventDefault(); toast(`Il livello ${lv} si apre con ${CAT.SBLOCCA} esercizi risolti nel ${lv - 1}: ne hai ${CAT.conteggio(reg, lv - 1).ris}.`); } },
      h('span', { class: 'cat-lv-n' }, String(lv)), h('span', { class: 'cat-lv-s' }, op ? `${c.ris}/${c.tot}` : 'chiuso'),
      h('span', { class: 'cat-lv-b', 'aria-hidden': 'true' }, h('i', { style: { width: Math.round(100 * c.ris / c.tot) + '%' } }))));
  }
  const apriTutti = CAT.dati(reg).tutti ? null : h('div', { class: 'azioni' }, btn('Apri tutti i livelli', () => { CAT.dati(reg).tutti = true; Store.save(); render(); }, 'alt piccolo'));
  view.append(blocco('LIVELLI', tag('Dal più facile', `${CAT.LIVELLI} livelli`), grid,
    h('p', { class: 'small dim' }, `Un livello si apre con ${CAT.SBLOCCA} esercizi risolti in quello prima. Dentro ogni livello gli esercizi sono in serie da dieci.`), apriTutti));
  const lista = h('div', { class: 'cat-temi' });
  for (const t of MJ.catalogo.ORDINE_TEMI[reg === 'hk' ? 'hk' : reg] || []) {
    const L = ix.tema[t]; if (!L || !L.length) continue;
    const ris = L.filter(it => CAT.risolto(reg, it.id)).length;
    lista.append(h('a', { class: 'cat-tema', href: '#catalogo/tema/' + t },
      h('span', { class: 'cat-tema-c' }, h('span', { class: 'cat-tema-t' }, MJ.catalogo.nomeTema(reg, t)), h('span', { class: 'cat-tema-d' }, MJ.catalogo.descTema(reg, t))),
      h('span', { class: 'cat-tema-n' }, `${ris}/${L.length}`),
      h('span', { class: 'cat-lv-b', 'aria-hidden': 'true' }, h('i', { style: { width: Math.round(100 * ris / L.length) + '%' } }))));
  }
  view.append(blocco('TEMI', tag('Per tema', 'dieci alla volta'), lista));
  view.append(piede());
}

function catLivello(view, reg, R, lv) {
  if (!CAT.aperto(reg, lv)) return go('catalogo');
  const c = CAT.conteggio(reg, lv), n = CAT.nSerie(reg, lv), prossima = CAT.prossimaSerie(reg, lv);
  view.append(intestazione(R.nome, `Livello ${lv}`, `${c.ris} risolti su ${c.tot}. Ogni serie ha dieci esercizi di tipi e temi diversi.`));
  const grid = h('div', { class: 'cat-serie' });
  for (let k = 0; k < n; k++) {
    const s = CAT.statoSerie(reg, lv, k);
    grid.append(h('a', { class: 'cat-sr ' + (s.ris === s.tot ? 'pieno' : s.fatti ? 'parte' : '') + (k === prossima ? ' ora' : ''), href: `#catalogo/serie/${lv}/${k}`,
      'aria-label': `Serie ${k + 1}, ${s.ris} risolti su ${s.tot}` }, h('span', { class: 'cat-sr-n' }, String(k + 1)), h('span', { class: 'cat-sr-s' }, `${s.ris}/${s.tot}`)));
  }
  view.append(blocco('SERIE', tag(`${n} serie`, `livello ${lv}`), grid,
    h('div', { class: 'azioni' }, btn(c.fatti ? `Continua: serie ${prossima + 1}` : 'Comincia', () => go(`catalogo/serie/${lv}/${prossima}`), 'primary'),
      lv < CAT.LIVELLI && CAT.aperto(reg, lv + 1) ? btn(`Livello ${lv + 1}`, () => go('catalogo/livello/' + (lv + 1)), 'alt') : null,
      btn('Catalogo', () => go('catalogo'), 'alt'))));
  view.append(piede());
}

function catRipassoVuoto(view, reg, R) {
  view.append(intestazione(R.nome, 'Ripasso', 'Qui tornano gli esercizi sbagliati: dopo un giorno, dopo tre, dopo sette, finché non li azzecchi tre volte di fila.'));
  view.append(blocco('RIPASSO', h('h2', {}, 'Niente da ripassare'), h('p', {}, 'Non c\'è nessun esercizio da rifare per oggi.'),
    h('div', { class: 'azioni' }, btn('Allenamento infinito', () => go('catalogo/infinito'), 'primary'), btn('Catalogo', () => go('catalogo'), 'alt'))));
  view.append(piede());
}

// una serie di esercizi uno alla volta. o: {titolo, voci:[{id, rec}] oppure pesca():{id, rec}, esci, fine(ok, n): [bottoni]}
function catRun(view, reg, o) {
  view.classList.add('view-cat-run');
  const host = h('div', { class: 'cat-host' });
  view.append(host);
  const N = o.voci ? o.voci.length : 10;
  let i = 0, ok = 0;
  function mostra() {
    host.innerHTML = '';
    if (i >= N) return fine();
    const it = o.voci ? o.voci[i] : o.pesca();
    if (!it) return fine();
    const passo = CAT.passoDi(reg, it);
    const el = MJ.comp.prova(passo, { reg, avanti: i + 1 >= N ? 'Finito' : 'Avanti',
      onRisposta: info => { if (info.ok) ok++; CAT.registra(reg, it.id, info.punti, it.rec, passo.tipo === 'riconosci' ? [passo.tessera] : []); },
      onFine: () => { i++; mostra(); suInizio(); } });
    const meta = h('p', { class: 'cat-meta' }, /^Livello/.test(o.titolo) ? null : h('span', {}, 'Livello ' + it.rec[1]), h('span', {}, MJ.catalogo.nomeTema(reg, it.rec[2])));
    host.append(blocco('ESERCIZIO', tag(o.titolo, `${i + 1} / ${N}`), meta, el, h('div', { class: 'azioni' }, btn('Esci', o.esci, 'alt piccolo'))));
  }
  function fine() {
    host.innerHTML = '';
    const msg = MESSAGGI_SERIE.find(x => ok >= x[0])[1];
    host.append(blocco('FINE', tag(o.titolo, 'finita'), h('h2', {}, `${ok} su ${N}`), h('p', {}, msg),
      h('p', { class: 'dim small' }, 'Il catalogo non dà perle: serve ad allenarsi. Gli esercizi sbagliati tornano nel ripasso.'),
      h('div', { class: 'azioni' }, ...o.fine(ok, N).filter(Boolean))));
    suInizio();
  }
  mostra();
}
