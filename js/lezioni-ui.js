// ===== Lezioni: il corso a parti e la lezione a schermate =====
// I contenuti stanno in js/lezioni-dati.js (lezioni comuni) e in js/lezioni-riichi.js, js/lezioni-hongkong.js, js/lezioni-mcr.js:
// MJ.lezioniDati[regolamento] = [ PARTE { parte, sommario, lezioni: [LEZIONE | {comune, aggiungi}] } ].
// Qui: elenco per parti, avanzamento salvato in Store (chiave = id della lezione), schermate con le prove.
const LEZ = {
  chiave: r => (r === 'hk' ? 'hongkong' : r),
  _cache: {},
  // le parti del corso, con le lezioni già unite (lezione comune + aggiunte) e numerate da 1 in tutto il corso
  parti(reg) {
    const k = LEZ.chiave(reg);
    if (LEZ._cache[k]) return LEZ._cache[k];
    const D = MJ.lezioniDati, grezzo = D[k] || [];
    // vecchio formato (elenco di lezioni senza parti): una parte sola
    const parti = grezzo.length && !grezzo[0].lezioni ? [{ parte: 'Lezioni', sommario: '', lezioni: grezzo }] : grezzo;
    let n = 0;
    const out = parti.map((p, ip) => {
      const P = { np: ip + 1, titolo: p.parte, sommario: p.sommario || '', lezioni: [] };
      P.lezioni = p.lezioni.map(l => {
        n++;
        let x;
        if (l.comune) {
          const c = D.comuni.find(y => y.id === l.comune);
          x = { id: l.comune, titolo: l.titolo || c.titolo, sommario: l.sommario || c.sommario, voci: (c.voci || []).concat(l.voci || []), passi: c.passi.concat(l.aggiungi || []) };
        } else x = { id: l.id, titolo: l.titolo, sommario: l.sommario, voci: l.voci || [], passi: l.passi };
        x.n = n; x.parte = P;
        return x;
      });
      return P;
    });
    LEZ._cache[k] = out;
    return out;
  },
  // tutte le lezioni del regolamento in fila
  percorso(reg) {
    LEZ.migra(reg);
    return LEZ.parti(reg).reduce((a, p) => a.concat(p.lezioni), []);
  },
  chiaveStato: l => l.id,
  fatta: (l, reg) => !!Store.unita(LEZ.chiaveStato(l), reg).lezione,
  prossima(reg) {
    const p = LEZ.percorso(reg);
    return p.find(l => !LEZ.fatta(l, reg)) || null;
  },
  fatte(reg) { return LEZ.percorso(reg).filter(l => LEZ.fatta(l, reg)).length; },
  // progressi vecchi (fino al 19/12/2026 la chiave era "numero:id"): passano alla chiave nuova se la lezione esiste ancora
  _migrati: {},
  migra(reg) {
    const k = LEZ.chiave(reg);
    if (LEZ._migrati[k] || typeof Store === 'undefined' || !Store.data || !Store.data.reg) return;
    LEZ._migrati[k] = true;
    const R = Store.data.reg[reg === 'hongkong' ? 'hk' : reg];
    if (!R || !R.unita) return;
    const ids = new Set(LEZ.parti(reg).reduce((a, p) => a.concat(p.lezioni.map(l => l.id)), []));
    let cambiato = false;
    for (const key of Object.keys(R.unita)) {
      const m = /^\d+:(.+)$/.exec(key);
      if (!m) continue;
      const u = R.unita[key], id = m[1];
      if (ids.has(id)) {
        const v = R.unita[id] || (R.unita[id] = { lezione: false, ok: 0, provati: 0 });
        if (u.lezione && !v.lezione) { v.lezione = true; v.ok = u.ok || 0; v.provati = u.provati || 0; }
      }
      delete R.unita[key];
      cambiato = true;
    }
    if (cambiato) Store.save(true);
  },
};

const nomeCorso = reg => (reg === 'riichi' ? 'giapponese (riichi)' : reg === 'hk' ? 'di Hong Kong' : 'cinese ufficiale');

// riga di quadratini: una casella per lezione, piena se fatta
function celleLezioni(lezioni, reg, prossima) {
  return h('div', { class: 'celle', 'aria-hidden': 'true', style: { gridTemplateColumns: `repeat(${Math.max(lezioni.length, 1)}, minmax(0, 1fr))` } },
    ...lezioni.map(x => h('i', { class: LEZ.fatta(x, reg) ? 'fatta' : (prossima && prossima.id === x.id ? 'ora' : '') })));
}

function rigaLezione(x, reg, prossima) {
  const u = Store.unita(LEZ.chiaveStato(x), reg), nProve = x.passi.filter(p => p.tipo !== 'testo').length;
  const stato = u.lezione ? `Fatta · ${u.ok} su ${u.provati}` : (u.pos ? `Passo ${u.pos + 1} di ${x.passi.length}` : `${x.passi.length} schermate`);
  return h('a', { class: 'lez' + (u.lezione ? ' fatta' : '') + (prossima && prossima.id === x.id ? ' ora' : ''), href: '#lezioni/' + x.n },
    h('span', { class: 'lez-n' }, String(x.n).padStart(2, '0')),
    h('span', { class: 'lez-c' }, h('span', { class: 'lez-t' }, x.titolo), h('span', { class: 'lez-s' }, x.sommario), h('span', { class: 'lez-st' }, u.lezione ? '✓ ' + stato : stato + (nProve ? ` · ${nProve} prove` : ''))));
}

function vistaLezioni(view, n) {
  const reg = Store.data.regola, R = regolaAttuale();
  const percorso = LEZ.percorso(reg), parti = LEZ.parti(reg);
  const l = n ? percorso[+n - 1] : null;
  if (l) return vistaLezione(view, l, percorso, reg, R);
  const fatte = LEZ.fatte(reg), prossima = LEZ.prossima(reg);
  view.append(intestazione(R.nome, 'Lezioni', `Il corso completo di mahjong ${nomeCorso(reg)}: ${percorso.length} lezioni in ${parti.length} parti, da zero alla partita vera.`));
  // percorso: una riga per parte, con le sue caselle
  const righeParti = parti.map(P => {
    const f = P.lezioni.filter(x => LEZ.fatta(x, reg)).length, qui = prossima && prossima.parte === P;
    return h('a', { class: 'parte-r' + (qui ? ' ora' : '') + (f === P.lezioni.length ? ' fatta' : ''), href: '#lezioni/' + P.lezioni[0].n },
      h('span', { class: 'parte-n' }, String(P.np)), h('span', { class: 'parte-t' }, P.titolo), h('span', { class: 'parte-c' }, `${f}/${P.lezioni.length}`),
      celleLezioni(P.lezioni, reg, prossima));
  });
  view.append(blocco('PERCORSO', tag('Il tuo percorso', `${fatte} / ${percorso.length}`),
    h('div', { class: 'parti-r' }, ...righeParti),
    prossima ? h('div', { class: 'azioni' }, btn(Store.unita(LEZ.chiaveStato(prossima), reg).pos ? `Riprendi la lezione ${prossima.n}` : `Comincia la lezione ${prossima.n}`, () => go('lezioni/' + prossima.n), 'primary')) : h('p', {}, 'Hai finito tutto il corso. Puoi rifare le lezioni quando vuoi.')));
  // le parti, ognuna con le sue lezioni (sul telefono si apre quella in corso)
  const largo = typeof matchMedia === 'function' && matchMedia('(min-width: 1024px)').matches;
  parti.forEach(P => {
    const f = P.lezioni.filter(x => LEZ.fatta(x, reg)).length, qui = prossima ? prossima.parte === P : P.np === 1;
    const lista = h('div', { class: 'lez-lista' }, ...P.lezioni.map(x => rigaLezione(x, reg, prossima)));
    const det = h('details', { class: 'parte-d', open: largo || qui ? '' : null },
      h('summary', {}, h('span', { class: 'parte-som' }, f === P.lezioni.length ? `✓ Tutte fatte · ${P.lezioni.length} lezioni` : `${P.lezioni.length} lezioni · ${f} fatte`), h('span', { class: 'parte-fr', 'aria-hidden': 'true' })),
      lista);
    const b = blocco('PARTE ' + P.np, tag(`Parte ${P.np} di ${parti.length}`, `${f} / ${P.lezioni.length}`), h('h2', { class: 'parte-h' }, P.titolo), P.sommario ? h('p', { class: 'parte-s' }, P.sommario) : null, det);
    b.classList.add('blocco-parte');
    view.append(b);
  });
  if (MJ.prontuario) {
    const nComb = MJ.prontuario.di(reg).filter(x => x.tipo !== 'scheda').length;
    view.append(blocco('PRONTUARIO', tag('Il prontuario', `${nComb} combinazioni`),
      h('p', {}, 'Tutte le combinazioni che danno punti, con il valore, la spiegazione e una mano d\'esempio calcolata dal programma. Più le tabelle dei punti.'),
      h('div', { class: 'azioni' }, h('a', { href: '#prontuario', class: 'btn primary' }, 'Apri il prontuario'))));
  }
  view.append(piede());
}

function vistaLezione(view, l, percorso, reg, R) {
  view.classList.add('view-lezione');
  const key = LEZ.chiaveStato(l), u = Store.unita(key, reg), tot = l.passi.length;
  let pos = Math.min(u.pos || 0, tot - 1);
  let ok = u.pos ? (u.okRun || 0) : 0, provati = u.pos ? (u.provRun || 0) : 0;   // le prove di questo giro (si riprende da dove eri)
  let prima = !u.lezione;   // perle solo la prima volta
  const host = h('div', { class: 'lezione-host' });
  const parti = LEZ.parti(reg), P = l.parte;
  // sul computer, a sinistra l'elenco delle lezioni diviso in parti (sul telefono è nascosto: si torna con "Tutte le lezioni")
  const prossima = LEZ.prossima(reg);
  const indice = h('nav', { class: 'lez-indice', 'aria-label': 'Le lezioni' },
    h('p', { class: 'etichetta' }, `Lezioni · ${R.nome}`),
    ...parti.map(Q => h('div', { class: 'li-parte' + (Q === P ? ' aperta' : '') },
      h('p', { class: 'li-ph' }, h('span', {}, `Parte ${Q.np}`), ' ', Q.titolo),
      ...Q.lezioni.map(x => h('a', { href: '#lezioni/' + x.n, class: 'li' + (LEZ.fatta(x, reg) ? ' fatta' : '') + (x.n === l.n ? ' aperta' : '') + (prossima && prossima.id === x.id ? ' ora' : ''), 'aria-current': x.n === l.n ? 'page' : null },
        h('span', { class: 'li-n' }, String(x.n).padStart(2, '0')), h('span', { class: 'li-t' }, x.titolo), h('span', { class: 'li-st', 'aria-hidden': 'true' }, LEZ.fatta(x, reg) ? '✓' : ''))))));
  view.append(indice);
  view.append(intestazione(`Parte ${P.np} · ${P.titolo} — Lezione ${l.n} di ${percorso.length}`, l.titolo, l.sommario), host);
  view.append(h('nav', { class: 'piede', 'aria-label': 'Torna' }, h('a', { href: '#lezioni' }, 'Tutte le lezioni')));
  // la lezione aperta resta visibile nell'elenco a sinistra
  setTimeout(() => { const a = indice.querySelector('.li.aperta'); if (a && indice.scrollHeight > indice.clientHeight) indice.scrollTop = Math.max(0, a.offsetTop - indice.clientHeight / 3); }, 0);

  function salva() { u.pos = pos; Store.save(); }
  function celle() {
    return h('div', { class: 'celle prog', 'aria-hidden': 'true', style: { gridTemplateColumns: `repeat(${tot}, minmax(0, 1fr))` } },
      ...l.passi.map((p, i) => h('i', { class: i < pos ? 'fatta' : (i === pos ? 'ora' : '') })));
  }
  function disegna() {
    host.innerHTML = '';
    if (pos >= tot) return fine();
    const p = l.passi[pos], ultimo = pos === tot - 1;
    const avanti = () => { pos++; salva(); disegna(); host.scrollIntoView({ block: 'start' }); suInizio(); };
    if (p.tipo === 'testo') {
      host.append(blocco('PASSO', tag('Schermata', `${pos + 1} / ${tot}`), celle(),
        h('h2', {}, p.titolo || ''),
        ...MJ.comp.testo(p.testo),
        p.mano ? MJ.comp.vediMano(p.mano) : null,
        p.tessere ? h('div', { class: 'riga-tessere grande' }, ...MJ.ui.analizza(p.tessere).map(c => MJ.ui.tessera(c))) : null,
        p.scarti ? MJ.comp.scartiV(p.scarti, p.chiScarta) : null,
        h('div', { class: 'azioni' }, pos > 0 ? btn('Indietro', () => { pos--; salva(); disegna(); suInizio(); }, 'alt') : null, btn(ultimo ? 'Finisci la lezione' : 'Avanti', avanti, 'primary'))));
    } else {
      const el = MJ.comp.prova(p, { reg, avanti: ultimo ? 'Finisci la lezione' : 'Avanti',
        onFine: info => { provati++; if (info.ok) ok++; u.okRun = ok; u.provRun = provati; avanti(); } });
      host.append(blocco('PROVA', tag('Prova', `${pos + 1} / ${tot}`), celle(), el));
    }
  }
  function fine() {
    u.lezione = true; u.pos = 0; u.ok = ok; u.provati = provati; u.okRun = 0; u.provRun = 0;
    let perle = 0;
    if (prima) {
      const q = provati ? ok / provati : 1;
      perle = 1 + (q >= 0.8 ? 2 : q >= 0.5 ? 1 : 0);
      prima = false;
    }
    Store.save();
    if (perle) Store.addPerle(perle);
    const succ = percorso[l.n];
    const nuovaParte = succ && succ.parte !== P;
    host.append(blocco('FINE', tag('Lezione finita', `${l.n} / ${percorso.length}`),
      h('h2', {}, 'Ben fatto'),
      h('p', {}, provati ? `Prove giuste: ${ok} su ${provati}.` : 'Lezione letta.'),
      perle ? h('p', {}, `Hai guadagnato ${perle} ${perle === 1 ? 'perla' : 'perle'}.`) : h('p', { class: 'dim' }, 'Questa lezione l\'avevi già fatta: niente perle, ma ripassare fa bene.'),
      nuovaParte ? h('p', {}, h('b', {}, `Hai chiuso la parte ${P.np}, «${P.titolo}».`), ` Ora comincia la parte ${succ.parte.np}: ${succ.parte.titolo}.`) : null,
      MJ.comp.vociProntuario(l.voci, 'Da ripassare nel prontuario'),
      h('div', { class: 'azioni' },
        succ ? btn(`Lezione ${succ.n}: ${succ.titolo}`, () => go('lezioni/' + succ.n), 'primary') : btn('Vai a giocare', () => go('gioca'), 'primary'),
        btn('Tutte le lezioni', () => go('lezioni'), 'alt'),
        btn('Rifai questa', () => { pos = 0; ok = 0; provati = 0; salva(); disegna(); suInizio(); }, 'alt'))));
  }
  disegna();
}
