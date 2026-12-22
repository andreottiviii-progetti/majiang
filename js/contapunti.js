// ===== Contapunti: per le partite sul set vero =====
// Due parti: "Mano" (tocchi le tessere, i moduli dei punti contano voce per voce e dicono chi paga) e "Partita"
// (segnapunti per quattro giocatori, mano per mano, con annulla). Tutto si salva sul dispositivo.
const CONTA_COND = {
  riichi: [['riichi', 'Riichi'], ['doppioRiichi', 'Doppio riichi (alla prima pesca)'], ['ippatsu', 'Ippatsu (entro un giro dal riichi)'], ['rimpiazzoKong', 'Dopo un kong (tessera di rimpiazzo)'],
    ['rubaKong', 'Kong rubato (solo su scarto)'], ['ultimaTessera', 'Ultima tessera del muro (o ultimo scarto)'], ['cielo', 'Prima mano senza chiamate (cielo / terra)']],
  hk: [['rubaKong', 'Kong rubato (solo su scarto)'], ['rimpiazzoKong', 'Dopo un kong (tessera di rimpiazzo)'], ['rimpiazzoFiore', 'Dopo un fiore (tessera di rimpiazzo)'], ['ultimaTessera', 'Ultima tessera del muro (o ultimo scarto)'],
    ['kongConsecutivo', 'Kong dopo kong'], ['cielo', 'Mano del cielo (Est, prima pesca)'], ['terra', 'Mano della terra'], ['uomo', 'Mano dell\'uomo']],
  mcr: [['rubaKong', 'Kong rubato (solo su scarto)'], ['rimpiazzoKong', 'Dopo un kong (tessera di rimpiazzo)'], ['ultimaTessera', 'Ultima tessera del muro (o ultimo scarto)'], ['ultimaCopia', 'Ultima copia: le altre tre sono già visibili']],
};
const CONTA_PRESET = {
  riichi: [['online', 'Online'], ['ema', 'EMA'], ['wrc', 'WRC']],
  hk: [['casa', 'Casa'], ['hkma', 'HKMA']],
  mcr: [['ricerca', 'Ufficiale'], ['cal', 'Calcolatore']],
};
const CONTA_TIPI = [['chow', 'Chow', 'chow', 'scoperto'], ['pung', 'Pung', 'pung', 'scoperto'], ['kongA', 'Kong aperto', 'kong', 'scoperto'], ['kongN', 'Kong chiuso', 'kong', 'nascosto'], ['kongG', 'Kong aggiunto', 'kong', 'aggiunto']];
const CONTA_CHIAVE = reg => 'majiang-conta-' + reg;
const mano0 = () => ({ nasc: [], comb: [], vincente: null, fiori: [], modo: 'ron', posto: 0, giro: 0, cond: {}, dora: [], ura: [], preset: null });
function contaLeggi(reg) {
  let C = null; try { C = JSON.parse(localStorage.getItem(CONTA_CHIAVE(reg))); } catch (e) { }
  if (!C || !C.mano) C = { tab: 'mano', mano: mano0(), seg: null };
  return C;
}
function contaSalva(reg, C) { try { localStorage.setItem(CONTA_CHIAVE(reg), JSON.stringify(C)); } catch (e) { } }

function contaSegm(lista, valore, onPick, cls) {
  const el = h('div', { class: 'scelta-g segm ' + (cls || ''), role: 'radiogroup' });
  lista.forEach(([v, nome]) => el.append(h('button', { type: 'button', role: 'radio', class: 'btn alt' + (valore === v ? ' on' : ''), 'aria-checked': String(valore === v), onclick: () => onPick(v) }, nome)));
  return el;
}

function vistaContapunti(view) {
  const reg = Store.data.regola, R = regolaAttuale();
  const C = contaLeggi(reg), T = MJ.tessere;
  view.append(intestazione(R.nome, 'Contapunti', 'Per le partite sul set vero: scrivi la mano e i punti li calcola l\'app, voce per voce.'));
  const tabs = h('div', { class: 'conta-tabs' });
  const host = h('div', { class: 'conta-host' });
  view.append(tabs, host, piede());
  function disegna() {
    tabs.replaceChildren(contaSegm([['mano', 'Calcola una mano'], ['partita', 'Segnapunti']], C.tab, v => { C.tab = v; contaSalva(reg, C); disegna(); }));
    host.replaceChildren(); host.className = 'conta-host tab-' + C.tab;   // la classe serve al computer (colonne diverse)
    if (C.tab === 'mano') contaMano(host, C, reg, disegna);
    else contaPartita(host, C, reg, disegna);
  }
  disegna();
}

// ---------------------------------------------------------------- calcolo di una mano
function contaMano(host, C, reg, ridisegna) {
  const T = MJ.tessere, M = MJ.mano, UI = MJ.ui, m = C.mano;
  if (!m.preset) m.preset = CONTA_PRESET[reg][0][0];
  const senzaFiori = REGOLE[reg].tessere === 34;
  const salva = () => { contaSalva(reg, C); };
  const attiva = () => { salva(); ridisegna(); };
  const k = m.comb.length, serve = 14 - 3 * k;
  const conta = new Int8Array(34);
  m.nasc.forEach(c => conta[T.id(c)]++);
  m.comb.forEach(g => { const ids = M.tessereDi({ tipo: g.tipo, t: T.id(g.t) }); ids.forEach(x => conta[x]++); });
  const dentro = c => conta[T.id(c)];

  // ---- la mano
  let apertoPicker = C.picker || null;
  const tast = MJ.comp.tastiera({ onori: true, fiori: false, conta: c => m.nasc.filter(x => x === c).length,
    off: c => m.nasc.length >= serve || dentro(c) >= 4,
    onTap: c => {
      if (m.nasc.length >= serve || dentro(c) >= 4) return;
      m.nasc.push(c); m.nasc.sort((a, b) => T.id(a) - T.id(b));
      if (m.nasc.length === serve && !m.vincente) m.vincente = c;
      attiva();
    } });
  function aggiungiComb(tipoId, c) {
    const [, , tipo, stato] = CONTA_TIPI.find(x => x[0] === tipoId);
    const id = T.id(c);
    if (tipo === 'chow' && (id >= 27 || id % 9 > 6)) { toast('Il chow parte da una tessera da 1 a 7 di un seme.'); return; }
    const g = { tipo, t: c, stato };
    const ids = M.tessereDi({ tipo, t: id });
    const nuovo = new Int8Array(conta); ids.forEach(x => nuovo[x]++);
    if (nuovo.some(v => v > 4)) { toast('Non ci sono abbastanza tessere uguali: ogni tessera è in 4 copie.'); return; }
    if (m.comb.length >= 4) { toast('Al massimo quattro combinazioni.'); return; }
    m.comb.push(g); C.picker = null;
    // la mano nascosta si accorcia di 3 tessere
    const nuovoServe = 14 - 3 * m.comb.length;
    while (m.nasc.length > nuovoServe) { const out = m.nasc.pop(); if (m.vincente === out && !m.nasc.includes(out)) m.vincente = null; }
    if (m.vincente && !m.nasc.includes(m.vincente)) m.vincente = null;
    attiva();
  }

  const manoRiga = h('div', { class: 'mano-v conta-mano' });
  const gruppoN = h('span', { class: 'nasc' });
  m.nasc.forEach((c, i) => {
    const b = UI.tessera(c, { tag: 'button', cls: (m.sel === i ? 'sel ' : '') + (m.vincente === c && m.nasc.indexOf(c) === i ? 'vince' : '') });
    b.addEventListener('click', () => { m.sel = m.sel === i ? -1 : i; ridisegna(); });
    gruppoN.append(b);
  });
  for (let i = m.nasc.length; i < serve; i++) gruppoN.append(h('span', { class: 'vuota', 'aria-hidden': 'true' }));
  manoRiga.append(gruppoN);
  const azSel = m.sel >= 0 && m.nasc[m.sel] ? h('div', { class: 'azioni' },
    btn('È la tessera vincente', () => { m.vincente = m.nasc[m.sel]; m.sel = -1; attiva(); }, 'primary piccolo'),
    btn('Togli', () => { const c = m.nasc.splice(m.sel, 1)[0]; if (m.vincente === c && !m.nasc.includes(c)) m.vincente = null; m.sel = -1; attiva(); }, 'alt piccolo')) : null;
  const combEl = h('div', { class: 'conta-comb' }, ...m.comb.map((g, i) => h('span', { class: 'conta-g' }, MJ.comp.elCombinazione({ tipo: g.tipo, t: T.id(g.t), stato: g.stato }),
    h('button', { type: 'button', class: 'x', 'aria-label': 'Togli la combinazione', onclick: () => { m.comb.splice(i, 1); attiva(); } }, '×'))));

  host.append(blocco('MANO', tag('La tua mano', `${m.nasc.length} / ${serve} tessere`),
    h('p', { class: 'dim' }, `Tocca le tessere qui sotto, come sono sul tavolo. Comprendi la tessera con cui vinci: ${k ? `le combinazioni scoperte si aggiungono a parte (${k}).` : 'le combinazioni scoperte si aggiungono dal riquadro successivo.'}`),
    manoRiga, combEl, azSel,
    m.nasc.length === serve && !m.vincente ? h('p', { class: 'feedback bad' }, 'Tocca la tessera con cui hai vinto e scegli «È la tessera vincente».') : null,
    h('p', { class: 'etichetta' }, 'Aggiungi tessere'), tast.el,
    h('div', { class: 'azioni' }, btn('Svuota tutto', () => { C.mano = mano0(); C.mano.preset = m.preset; C.picker = null; salva(); ridisegna(); }, 'alt piccolo'))));

  // ---- combinazioni scoperte
  const pick = h('div', { class: 'scelta-g' }, ...CONTA_TIPI.map(([id, nome]) => h('button', { type: 'button', class: 'btn alt' + (apertoPicker === id ? ' on' : ''), 'aria-pressed': String(apertoPicker === id),
    onclick: () => { C.picker = apertoPicker === id ? null : id; salva(); ridisegna(); } }, nome)));
  host.append(blocco('SCOPERTE', tag('Combinazioni scoperte', `${k} / 4`),
    h('p', { class: 'dim' }, apertoPicker ? (apertoPicker === 'chow' ? 'Ora tocca la tessera più bassa del chow.' : 'Ora tocca la tessera della combinazione.') : 'Chow, pung e kong fatti prendendo dagli altri (o i kong chiusi). Scegli il tipo, poi tocca la tessera.'),
    pick, apertoPicker ? MJ.comp.tastiera({ onori: apertoPicker !== 'chow', onTap: c => aggiungiComb(apertoPicker, c) }).el : null));

  // ---- come hai vinto
  const cond = m.cond, tsumo = m.modo === 'tsumo';
  const condEl = h('div', { class: 'scelta-g aiuti-g cond-g' }, ...CONTA_COND[reg].filter(([id]) => !(id === 'rubaKong' && tsumo)).map(([id, nome]) =>
    h('button', { type: 'button', class: 'btn alt' + (cond[id] ? ' on' : ''), 'aria-pressed': String(!!cond[id]), onclick: () => { cond[id] = !cond[id]; if (id === 'doppioRiichi' && cond[id]) cond.riichi = true; if (id === 'riichi' && !cond[id]) { cond.doppioRiichi = false; cond.ippatsu = false; } if (id === 'ippatsu' && cond[id]) cond.riichi = true; attiva(); } }, nome)));
  const venti = [[0, 'Est'], [1, 'Sud'], [2, 'Ovest'], [3, 'Nord']];
  const bl = [contaSegm([['ron', 'Su scarto'], ['tsumo', 'Pescando']], m.modo, v => { m.modo = v; if (v === 'tsumo') cond.rubaKong = false; attiva(); }),
    h('p', { class: 'etichetta' }, 'Il tuo vento (posto)'), contaSegm(venti, m.posto, v => { m.posto = v; attiva(); }, 'x4'),
    h('p', { class: 'etichetta' }, 'Vento del giro'), contaSegm(venti, m.giro, v => { m.giro = v; attiva(); }, 'x4'),
    h('p', { class: 'etichetta' }, 'Altre condizioni'), condEl];
  if (!senzaFiori) {
    const fi = h('div', { class: 'riga-tessere fiori-scelta' }, ...['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'].map(c => {
      const b = UI.tessera(c, { tag: 'button', cls: m.fiori.includes(c) ? 'sel' : '' }); b.setAttribute('aria-pressed', String(m.fiori.includes(c)));
      b.addEventListener('click', () => { const i = m.fiori.indexOf(c); if (i >= 0) m.fiori.splice(i, 1); else m.fiori.push(c); attiva(); }); return b;
    }));
    bl.push(h('p', { class: 'etichetta' }, 'Fiori e stagioni che hai davanti'), fi);
  }
  if (reg === 'riichi') {
    const dora = (lista, nome, max) => {
      const el = h('div', { class: 'dora-sel' }, h('span', { class: 'etichetta' }, nome), ...lista.map((c, i) => { const b = UI.tessera(c, { tag: 'button' }); b.setAttribute('aria-label', 'Togli ' + UI.nome(c)); b.addEventListener('click', () => { lista.splice(i, 1); attiva(); }); return b; }));
      if (lista.length < max) el.append(btn('+ aggiungi', () => { C.doraPicker = C.doraPicker === nome ? null : nome; salva(); ridisegna(); }, 'alt piccolo'));
      return el;
    };
    bl.push(dora(m.dora, 'Indicatori del dora', 5));
    if (cond.riichi) bl.push(dora(m.ura, 'Indicatori ura-dora', 5));
    if (C.doraPicker) {
      const lista = C.doraPicker === 'Indicatori del dora' ? m.dora : m.ura;
      bl.push(h('p', { class: 'dim' }, 'Tocca l\'indicatore scoperto:'), MJ.comp.tastiera({ onori: true, onTap: c => { lista.push(c); if (lista.length >= 5) C.doraPicker = null; attiva(); } }).el,
        btn('Fatto', () => { C.doraPicker = null; attiva(); }, 'alt piccolo'));
    }
  }
  bl.push(h('p', { class: 'etichetta' }, 'Regole usate'), contaSegm(CONTA_PRESET[reg], m.preset, v => { m.preset = v; attiva(); }));
  host.append(blocco('COME', tag('Come hai vinto', 'condizioni'), ...bl));

  // ---- risultato
  const risultato = [];
  const piena = m.nasc.length === serve && m.vincente;
  let calc = null;
  if (!piena) risultato.push(h('p', {}, m.nasc.length < serve ? `Mancano ${serve - m.nasc.length} tessere nella mano.` : 'Scegli la tessera vincente.'));
  else {
    const c2 = Object.assign({}, cond);
    if (reg === 'riichi' && c2.cielo) { if (tsumo) { if (m.posto === 0) c2.tenhou = true; else c2.chiihou = true; } else c2.renhou = true; }
    const comb = m.comb.map((g, i) => ({ tipo: g.tipo, t: T.id(g.t), stato: g.stato, da: null, presa: null, daG: null, ordine: i + 1 }));
    calc = MJ.calcolo.valuta({ reg, mano: { nascoste: conta0(m.nasc), combinazioni: comb, fiori: [] }, vincente: m.vincente, modo: m.modo, posto: m.posto, giro: m.giro,
      fiori: m.fiori, dora: m.dora, ura: m.ura, cond: c2, preset: m.preset });
    if (!calc.completa) risultato.push(h('h2', {}, 'Non è una mano completa'), h('p', {}, calc.motivo || 'Con queste tessere non si chiude la mano.'));
    else if (!calc.ok) risultato.push(h('h2', {}, 'Non si può vincere'), h('p', {}, calc.motivo || ''), calc.voci.length ? MJ.comp.contoPunti(calc)[0] : null);
    else {
      risultato.push(h('h2', {}, calc.totale), MJ.comp.contoPunti(calc)[0]);
      if (calc.dettaglio && calc.dettaglio.length) risultato.push(h('details', { class: 'dett' }, h('summary', {}, calc.dettaglioTitolo || 'Dettaglio'), h('div', { class: 'conto' }, ...calc.dettaglio.map(x => h('div', { class: 'riga' }, h('span', {}, x.nome), h('span', {}, x.val))))));
      if (calc.righe && calc.righe[0]) risultato.push(h('p', { class: 'dim small' }, 'Lettura: ' + calc.righe[0]));
      risultato.push(h('p', { class: 'etichetta' }, 'Pagamenti'), ...calc.pagam.map(x => h('p', {}, MJ.calcolo.acc(x))));
      risultato.push(h('div', { class: 'azioni' }, btn('Segna nella partita', () => { C.tab = 'partita'; C.daMano = { reg, unita: calc.unita, valore: calc.valore, modo: m.modo, ura: 0, calcolo: reg === 'riichi' ? { han: calc.raw.han, fu: calc.raw.fu, yakuman: calc.raw.yakuman } : null }; contaSalva(reg, C); ridisegna(); }, 'primary')));
    }
  }
  host.append(blocco('PUNTI', tag('I punti', calc && calc.ok ? calc.unita : 'risultato'), ...risultato));
}
function conta0(nasc) { const c = new Int8Array(34); nasc.forEach(x => c[MJ.tessere.id(x)]++); return c; }

// ---------------------------------------------------------------- segnapunti della partita
function contaPartita(host, C, reg, ridisegna) {
  const A = GIOCA_ADAT[reg], salva = () => contaSalva(reg, C), attiva = () => { salva(); ridisegna(); };
  let S = C.seg;
  const num = MJ.calcolo.num;
  const ventiNome = ['Est', 'Sud', 'Ovest', 'Nord'];
  if (!S) {
    const nomi = ['Giocatore 1', 'Giocatore 2', 'Giocatore 3', 'Giocatore 4'];
    if (Store.data.name) nomi[0] = Store.data.name;
    const campi = nomi.map((n, i) => h('label', { class: 'campo' }, h('span', {}, ['Est (comincia da mazziere)', 'Sud (alla sua destra)', 'Ovest (di fronte)', 'Nord (alla sua sinistra)'][i]), h('input', { type: 'text', value: n, maxlength: 16, autocomplete: 'off', 'aria-label': 'Nome del giocatore ' + (i + 1) })));
    const durata = { v: GIOCA_DURATE[reg][0][0] };
    host.append(blocco('PARTITA', tag('Nuova partita', REGOLE[reg].nome),
      h('p', { class: 'dim' }, 'Scrivi i nomi nell\'ordine dei posti, a partire da chi è Est nella prima mano.'), ...campi,
      h('p', { class: 'etichetta' }, 'Quanto dura'), contaSegm(GIOCA_DURATE[reg].map(([v, n]) => [v, n]), durata.v, v => { durata.v = v; [...host.querySelectorAll('.segm .btn')].forEach(b => { const on = b.textContent === GIOCA_DURATE[reg].find(x => x[0] === v)[1]; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); }),
      h('div', { class: 'azioni' }, btn('Comincia', () => {
        const nm = campi.map((c, i) => c.querySelector('input').value.trim() || `Giocatore ${i + 1}`);
        const ps = A.nuova({ durata: durata.v }, nm);
        C.seg = { nomi: nm, durata: durata.v, ps: A.salva(ps), snaps: [], storia: [], form: null };
        attiva();
      }, 'primary'))));
    return;
  }
  const ps = A.carica(S.ps), nomi = S.nomi, punti = A.punti(ps);
  const mazz = A.mazziere(ps);
  const ventoDi = g => (g - mazz + 4) % 4;
  host.append(blocco('PARTITA', tag(A.etichetta(ps), A.finita(ps) ? 'finita' : 'in corso'),
    h('div', { class: 'tabella segna' }, ...[0, 1, 2, 3].map(g => h('div', { class: 'riga' }, h('span', {}, h('b', { class: 'vento' + (ventoDi(g) === 0 ? ' mazz' : '') }, ventiNome[ventoDi(g)].charAt(0)), ' ' + nomi[g]), h('span', {}, num(punti[g])))))
    , reg === 'riichi' && (ps.bastoncini || ps.honba) ? h('p', { class: 'dim small' }, `${ps.honba ? ps.honba + ' honba' : ''}${ps.honba && ps.bastoncini ? ' · ' : ''}${ps.bastoncini ? ps.bastoncini + ' bastoncini di riichi sul tavolo' : ''}`) : null));

  if (A.finita(ps)) {
    const cl = A.classifica(ps);
    host.append(blocco('CLASSIFICA', tag('Partita finita', 'fine'), h('h2', {}, `Ha vinto ${nomi[cl[0].g]}`),
      h('div', { class: 'tabella' }, ...cl.map(x => h('div', { class: 'riga' }, h('span', {}, `${x.posto}. ${nomi[x.g]}`), h('span', {}, `${num(x.punti)}${x.extra ? ' · ' + x.extra : ''}`))))));
  } else {
    host.append(blocco('MANO', tag('Registra la mano', 'dopo ogni mano'), formMano()));
  }
  if (S.storia.length) host.append(blocco('STORIA', tag('Mani giocate', String(S.storia.length)),
    h('div', { class: 'tabella' }, ...S.storia.slice().reverse().map(x => h('div', { class: 'riga' }, h('span', {}, x.testo), h('span', {}, x.delta.map(d => (d > 0 ? '+' : '') + num(d)).join(' · '))))),
    h('div', { class: 'azioni' }, btn('Annulla l\'ultima mano', () => { const p = S.snaps.pop(); if (p) { S.ps = p; S.storia.pop(); attiva(); toast('Ultima mano annullata.'); } }, 'alt'))));
  host.append(blocco('ALTRO', h('div', { class: 'azioni' }, btn('Nuova partita', () => { if (confirm('Cancellare la partita segnata e ricominciare?')) { C.seg = null; attiva(); } }, 'alt pericolo'))));

  function formMano() {
    const F = S.form || (S.form = { esito: 'ron', vinc: 0, da: 1, riichi: [], tenpai: [false, false, false, false], han: 1, fu: 30, yakuman: 0, faan: 3, limite: false, punti: 8 });
    const dm = C.daMano;
    if (dm && dm.reg === reg) {
      F.esito = dm.modo === 'tsumo' ? 'tsumo' : 'ron';
      if (reg === 'riichi' && dm.calcolo) { F.han = Math.min(13, dm.calcolo.han || 1); F.fu = dm.calcolo.fu || 30; F.yakuman = dm.calcolo.yakuman || 0; }
      if (reg === 'hk') F.faan = Math.max(3, Math.min(13, +dm.valore || 3));
      if (reg === 'mcr') F.punti = +dm.valore || 8;
      C.daMano = null; salva(); toast('Punti presi dalla mano calcolata.');
    }
    const ch = (g, sel, onPick, off) => h('button', { type: 'button', class: 'btn alt' + (sel ? ' on' : ''), 'aria-pressed': String(sel), disabled: off, onclick: () => { onPick(g); salva(); ridisegna(); } }, nomi[g]);
    const el = [];
    const esiti = [['ron', 'Vittoria su scarto'], ['tsumo', 'Vittoria pescando'], ['pareggio', 'Mano pareggiata']];
    el.push(contaSegm(esiti, F.esito, v => { F.esito = v; salva(); ridisegna(); }));
    if (F.esito !== 'pareggio') {
      el.push(h('p', { class: 'etichetta' }, 'Chi ha vinto'), h('div', { class: 'scelta-g' }, ...[0, 1, 2, 3].map(g => ch(g, F.vinc === g, v => { F.vinc = v; if (F.da === v) F.da = (v + 1) % 4; }))));
      if (F.esito === 'ron') el.push(h('p', { class: 'etichetta' }, 'Chi ha scartato'), h('div', { class: 'scelta-g' }, ...[0, 1, 2, 3].map(g => ch(g, F.da === g, v => { F.da = v; }, g === F.vinc))));
      if (reg === 'riichi') {
        const nv = (lbl, k, min, max, step) => h('label', { class: 'campo mezzo' }, h('span', {}, lbl), h('select', { onchange: e => { F[k] = +e.target.value; salva(); } }, ...rangeSel(min, max, step).map(v => h('option', { value: v, selected: F[k] === v }, String(v)))));
        el.push(h('p', { class: 'etichetta' }, 'Punti della mano'), contaSegm([[0, 'Con han e fu'], [1, 'Yakuman']], F.yakuman ? 1 : 0, v => { F.yakuman = v ? 1 : 0; salva(); ridisegna(); }));
        if (F.yakuman) el.push(h('div', { class: 'riga-form' }, nv('Quanti yakuman', 'yakuman', 1, 6, 1)));
        else el.push(h('div', { class: 'riga-form' }, nv('Han', 'han', 1, 13, 1), nv('Fu', 'fu', 20, 110, 5)));
        el.push(h('p', { class: 'etichetta' }, 'Chi ha dichiarato riichi in questa mano'), h('div', { class: 'scelta-g' }, ...[0, 1, 2, 3].map(g => h('button', { type: 'button', class: 'btn alt' + (F.riichi.includes(g) ? ' on' : ''), 'aria-pressed': String(F.riichi.includes(g)), onclick: () => { const i = F.riichi.indexOf(g); if (i >= 0) F.riichi.splice(i, 1); else F.riichi.push(g); salva(); ridisegna(); } }, nomi[g]))));
      } else if (reg === 'hk') {
        el.push(h('p', { class: 'etichetta' }, 'Faan della mano'), h('div', { class: 'riga-form' }, h('label', { class: 'campo mezzo' }, h('span', {}, 'Faan'), h('select', { onchange: e => { F.faan = +e.target.value; salva(); } }, ...rangeSel(3, 13, 1).map(v => h('option', { value: v, selected: F.faan === v }, String(v))))),
          h('label', { class: 'campo mezzo' }, h('span', {}, 'Mano limite'), h('select', { onchange: e => { F.limite = e.target.value === '1'; salva(); } }, h('option', { value: '0', selected: !F.limite }, 'No'), h('option', { value: '1', selected: F.limite }, 'Sì')))));
      } else {
        el.push(h('p', { class: 'etichetta' }, 'Punti della mano (fiori compresi)'), h('div', { class: 'riga-form' }, h('label', { class: 'campo mezzo' }, h('span', {}, 'Punti'), h('select', { onchange: e => { F.punti = +e.target.value; salva(); } }, ...rangeSel(8, Math.max(360, F.punti), 1).map(v => h('option', { value: v, selected: F.punti === v }, String(v)))))));
      }
    } else if (reg === 'riichi') {
      el.push(h('p', { class: 'etichetta' }, 'Chi era pronto (tenpai) alla fine del muro'), h('div', { class: 'scelta-g' }, ...[0, 1, 2, 3].map(g => h('button', { type: 'button', class: 'btn alt' + (F.tenpai[g] ? ' on' : ''), 'aria-pressed': String(F.tenpai[g]), onclick: () => { F.tenpai[g] = !F.tenpai[g]; salva(); ridisegna(); } }, nomi[g]))),
        h('p', { class: 'etichetta' }, 'Chi aveva dichiarato riichi'), h('div', { class: 'scelta-g' }, ...[0, 1, 2, 3].map(g => h('button', { type: 'button', class: 'btn alt' + (F.riichi.includes(g) ? ' on' : ''), 'aria-pressed': String(F.riichi.includes(g)), onclick: () => { const i = F.riichi.indexOf(g); if (i >= 0) F.riichi.splice(i, 1); else F.riichi.push(g); salva(); ridisegna(); } }, nomi[g]))));
    }
    el.push(h('div', { class: 'azioni' }, btn('Registra la mano', registra, 'primary')));
    return h('div', {}, ...el);

    function registra() {
      const prima = A.punti(ps), snap = S.ps;
      let testo = '';
      try {
        const pp = A.carica(snap), tsumo = F.esito === 'tsumo';
        if (reg === 'riichi') {
          const PR = MJ.punti.riichi, Rg = pp.puntiRegole;
          if (F.esito === 'pareggio') { MJ.partita.riichi.applica(pp, { tipo: 'pareggioMuro', vincitori: [], da: null, riichi: F.riichi.slice(), tenpai: F.tenpai.slice(), nagashi: [false, false, false, false] }); testo = `Mano pareggiata (${F.tenpai.filter(Boolean).length} in tenpai)`; }
          else {
            const yak = F.yakuman | 0, han = yak ? 13 : F.han, fu = yak ? 0 : F.fu, vb = PR.valoreBase(han, fu, yak, Rg), pg = PR.pagamentiDa(vb.base, F.vinc === pp.mazziere, tsumo);
            const val = { vince: true, han, fu, yakuman: yak, yakumanDettaglio: [], pagamenti: pg, valore: pg.totale, limite: vb.limite };
            MJ.partita.riichi.applica(pp, { tipo: tsumo ? 'tsumo' : 'ron', vincitori: [{ g: F.vinc, valutazione: val, responsabile: null }], da: tsumo ? null : F.da, riichi: F.riichi.slice(), tenpai: [false, false, false, false], nagashi: [false, false, false, false] });
            testo = `${nomi[F.vinc]} ${tsumo ? 'vince pescando' : 'vince su ' + nomi[F.da]} (${yak ? 'yakuman' : han + ' han, ' + fu + ' fu'})`;
          }
        } else if (reg === 'hk') {
          const e = F.esito === 'pareggio' ? { tipo: 'nulla' } : { tipo: F.esito, vincitori: [F.limite ? { g: F.vinc, limite: true } : { g: F.vinc, faan: F.faan }], da: F.esito === 'ron' ? F.da : null };
          const rec = MJ.partita.hongkong.registraManuale(pp, e);
          if (rec.errore) throw new Error(rec.errore);
          testo = F.esito === 'pareggio' ? 'Mano pareggiata' : `${nomi[F.vinc]} ${tsumo ? 'vince pescando' : 'vince su ' + nomi[F.da]} (${F.limite ? 'limite' : F.faan + ' faan'})`;
        } else {
          const e = F.esito === 'pareggio' ? { tipo: 'pareggio' } : { tipo: F.esito, vincitore: F.vinc, da: F.esito === 'ron' ? F.da : undefined, punti: F.punti };
          pp.registra(e);
          testo = F.esito === 'pareggio' ? 'Mano pareggiata' : `${nomi[F.vinc]} ${tsumo ? 'vince pescando' : 'vince su ' + nomi[F.da]} (${F.punti} punti)`;
        }
        S.snaps.push(snap);
        S.ps = A.salva(pp);
        const dopo = A.punti(pp);
        S.storia.push({ testo, delta: dopo.map((v, i) => v - prima[i]) });
        S.form = null;
        attiva();
      } catch (err) { toast(err.message || 'Non riesco a registrare questa mano.', 'ko'); }
    }
  }
}
function rangeSel(a, b, step) { const o = []; for (let v = a; v <= b; v += step) o.push(v); return o; }
