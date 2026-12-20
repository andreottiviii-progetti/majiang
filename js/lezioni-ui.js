// ===== Lezioni: il percorso di 12 e la lezione a schermate =====
// I contenuti stanno in js/lezioni-dati.js (MJ.lezioniDati). Qui: elenco, avanzamento salvato in Store, schermate con le prove.
const LEZ = {
  chiave: r => (r === 'hk' ? 'hongkong' : r),
  // le 12 lezioni del regolamento, con i passi già uniti (lezione comune + aggiunte)
  percorso(reg) {
    const D = MJ.lezioniDati, lista = D[LEZ.chiave(reg)] || [];
    return lista.map((l, i) => {
      if (l.comune) {
        const c = D.comuni.find(x => x.id === l.comune);
        return { n: i + 1, id: l.comune, titolo: l.titolo || c.titolo, sommario: l.sommario || c.sommario, passi: c.passi.concat(l.aggiungi || []) };
      }
      return { n: i + 1, id: l.id, titolo: l.titolo, sommario: l.sommario, passi: l.passi };
    });
  },
  chiaveStato: l => l.n + ':' + l.id,
  prossima(reg) {
    const p = LEZ.percorso(reg);
    const i = p.findIndex(l => !Store.unita(LEZ.chiaveStato(l), reg).lezione);
    return i < 0 ? null : p[i];
  },
  fatte(reg) { return LEZ.percorso(reg).filter(l => Store.unita(LEZ.chiaveStato(l), reg).lezione).length; },
};

function vistaLezioni(view, n) {
  const reg = Store.data.regola, R = regolaAttuale();
  const percorso = LEZ.percorso(reg);
  const l = n ? percorso[+n - 1] : null;
  if (l) return vistaLezione(view, l, percorso, reg, R);
  const fatte = LEZ.fatte(reg), prossima = LEZ.prossima(reg);
  view.append(intestazione(R.nome, 'Lezioni', `Dodici lezioni per imparare il mahjong ${reg === 'riichi' ? 'giapponese' : reg === 'hk' ? 'di Hong Kong' : 'cinese ufficiale'}, a piccoli passi.`));
  view.append(blocco('PERCORSO', tag('Il tuo percorso', `${fatte} / ${percorso.length}`),
    h('div', { class: 'celle', 'aria-hidden': 'true' }, ...percorso.map((x, i) => h('i', { class: Store.unita(LEZ.chiaveStato(x), reg).lezione ? 'fatta' : (prossima && prossima.n === x.n ? 'ora' : '') }))),
    prossima ? h('div', { class: 'azioni' }, btn(Store.unita(LEZ.chiaveStato(prossima), reg).pos ? `Riprendi la lezione ${prossima.n}` : `Comincia la lezione ${prossima.n}`, () => go('lezioni/' + prossima.n), 'primary')) : h('p', {}, 'Hai finito tutte le lezioni. Puoi rifarne qualcuna quando vuoi.')));
  const righe = percorso.map(x => {
    const u = Store.unita(LEZ.chiaveStato(x), reg), nProve = x.passi.filter(p => p.tipo !== 'testo').length;
    const stato = u.lezione ? `Fatta · ${u.ok} su ${u.provati}` : (u.pos ? `Passo ${u.pos + 1} di ${x.passi.length}` : `${x.passi.length} schermate`);
    return h('a', { class: 'lez' + (u.lezione ? ' fatta' : '') + (prossima && prossima.n === x.n ? ' ora' : ''), href: '#lezioni/' + x.n },
      h('span', { class: 'lez-n' }, String(x.n).padStart(2, '0')),
      h('span', { class: 'lez-c' }, h('span', { class: 'lez-t' }, x.titolo), h('span', { class: 'lez-s' }, x.sommario), h('span', { class: 'lez-st' }, u.lezione ? '✓ ' + stato : stato + (nProve ? ` · ${nProve} prove` : ''))));
  });
  view.append(blocco('LEZIONI', tag('Tutte le lezioni', R.nome), h('div', { class: 'lez-lista' }, ...righe)));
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
  // sul computer, a sinistra l'elenco delle lezioni (sul telefono è nascosto: si torna con "Tutte le lezioni")
  const prossima = LEZ.prossima(reg);
  view.append(h('nav', { class: 'lez-indice', 'aria-label': 'Le lezioni' },
    h('p', { class: 'etichetta' }, `Lezioni · ${R.nome}`),
    ...percorso.map(x => {
      const ux = Store.unita(LEZ.chiaveStato(x), reg);
      return h('a', { href: '#lezioni/' + x.n, class: 'li' + (ux.lezione ? ' fatta' : '') + (x.n === l.n ? ' aperta' : '') + (prossima && prossima.n === x.n ? ' ora' : ''), 'aria-current': x.n === l.n ? 'page' : null },
        h('span', { class: 'li-n' }, String(x.n).padStart(2, '0')), h('span', { class: 'li-t' }, x.titolo), h('span', { class: 'li-st', 'aria-hidden': 'true' }, ux.lezione ? '✓' : ''));
    })));
  view.append(intestazione(`Lezione ${l.n} di ${percorso.length} · ${R.nome}`, l.titolo, l.sommario), host);
  view.append(h('nav', { class: 'piede', 'aria-label': 'Torna' }, h('a', { href: '#lezioni' }, 'Tutte le lezioni')));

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
        p.tessere ? h('div', { class: 'riga-tessere grande' }, ...MJ.ui.analizza(p.tessere).map(c => MJ.ui.tessera(c))) : null,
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
    host.append(blocco('FINE', tag('Lezione finita', `${l.n} / ${percorso.length}`),
      h('h2', {}, 'Ben fatto'),
      h('p', {}, provati ? `Prove giuste: ${ok} su ${provati}.` : 'Lezione letta.'),
      perle ? h('p', {}, `Hai guadagnato ${perle} ${perle === 1 ? 'perla' : 'perle'}.`) : h('p', { class: 'dim' }, 'Questa lezione l\'avevi già fatta: niente perle, ma ripassare fa bene.'),
      h('div', { class: 'azioni' },
        succ ? btn(`Lezione ${succ.n}: ${succ.titolo}`, () => go('lezioni/' + succ.n), 'primary') : btn('Vai a giocare', () => go('gioca'), 'primary'),
        btn('Tutte le lezioni', () => go('lezioni'), 'alt'),
        btn('Rifai questa', () => { pos = 0; ok = 0; provati = 0; salva(); disegna(); suInizio(); }, 'alt'))));
  }
  disegna();
}
