// ===== Gioca: una partita contro tre avversari del computer =====
// Tu sei il giocatore 0; 1 è alla tua destra, 2 di fronte, 3 alla tua sinistra (si gioca in senso antiorario).
// Il tavolo (MJ.tavolo) fa rispettare le regole, MJ.avversari.decidi sceglie per il computer, i moduli punti-* e partita-* contano i punti.
// La partita in corso si salva a ogni mossa: tavolo = seme + elenco delle azioni (si rigioca da capo, in un attimo).
const GIOCA_NOMI = ['Tu', 'Destra', 'Di fronte', 'Sinistra'];
const GIOCA_LIVELLI = [['facile', 'Facile'], ['medio', 'Medio'], ['forte', 'Forte']];
const GIOCA_DURATE = {
  riichi: [['hanchan', 'Est e Sud', 'Una partita intera: due giri'], ['tonpuusen', 'Solo Est', 'Metà partita: un giro solo']],
  hk: [['1', 'Un giro', 'Quattro mani, più le ripetizioni'], ['2', 'Due giri', 'Una partita più lunga']],
  mcr: [['8', 'Otto mani', 'Mezza partita'], ['16', 'Sedici mani', 'La partita completa'], ['4', 'Quattro mani', 'Una partita veloce']],
};
const GIOCA_TERMINI = {
  riichi: { chow: 'Chii', pung: 'Pon', kong: 'Kan', ron: 'Ron', tsumo: 'Tsumo', riichi: 'Riichi', kongN: 'Kan', kongA: 'Kan' },
  hk: { chow: 'Chow', pung: 'Pung', kong: 'Kong', ron: 'Vinci', tsumo: 'Vinci', riichi: 'Riichi', kongN: 'Kong', kongA: 'Kong' },
  mcr: { chow: 'Chow', pung: 'Pung', kong: 'Kong', ron: 'Vinci', tsumo: 'Vinci', riichi: 'Riichi', kongN: 'Kong', kongA: 'Kong' },
};
const GIOCA_PAREGGI = { muro: 'il muro è finito', 'fiore senza rimpiazzo': 'il muro è finito', kyuushu: 'nove tessere orfane in mano', suufon: 'quattro venti uguali scartati', suukaikan: 'quattro kong', suucha: 'quattro riichi', sanchahou: 'tre giocatori vincono sullo stesso scarto' };

// ---------- adattatori: un'interfaccia sola sui tre moduli di partita ----------
const GIOCA_ADAT = {
  riichi: {
    nuova: (cfg, nomi) => MJ.partita.riichi.nuova('online', { mazziereIniziale: 0, nomi, partita: cfg.durata === 'tonpuusen' ? { lunghezza: 'tonpuusen' } : {} }),
    salva: ps => JSON.parse(JSON.stringify(ps)),
    carica: dati => dati,
    tavolo: (ps, seme) => MJ.partita.riichi.nuovoTavolo(ps, seme),
    punti: ps => ps.punti.slice(),
    etichetta: ps => MJ.partita.riichi.etichetta(ps),
    mazziere: ps => ps.mazziere,
    finita: ps => ps.finita,
    chiudi(ps, t, nomi) {
      const d = MJ.partita.riichi.chiudiMano(ps, t), r = t.risultato;
      return { delta: d.delta, righe: d.testo || [], vinc: (d.vincitori || []).map(v => ({ g: v.g, desc: MJ.calcolo.descriviRiichi(v.valutazione, r.tipo === 'tsumo', v.g === t.mazziere) })) };
    },
    classifica(ps) {
      const f = ps.finale || MJ.partita.riichi.punteggioFinale(ps);
      return f.map(x => ({ g: x.g, posto: x.posto, punti: x.punti, extra: (x.punteggio >= 0 ? '+' : '') + String(x.punteggio).replace('.', ',') }));
    },
  },
  hk: {
    nuova: (cfg, nomi) => MJ.partita.hongkong.nuova({ giocatori: nomi, opzioni: { giri: +cfg.durata || 1 }, mazziere: 0 }),
    salva: ps => JSON.parse(JSON.stringify(ps)),
    carica: dati => dati,
    tavolo(ps, seme) { const A = MJ.partita.hongkong; return MJ.tavolo.nuovo(A.regolePerTavolo(ps), Object.assign({ seme }, A.parametriTavolo(ps))); },
    punti: ps => ps.punti.slice(),
    etichetta(ps) { const s = MJ.partita.hongkong.stato(ps); return `${s.giro} ${s.manoNelGiro}` + (s.ripetizioni ? `, ripete ${s.ripetizioni}` : ''); },
    mazziere: ps => ps.mazziere,
    finita: ps => ps.finita,
    chiudi(ps, t, nomi) {
      const P = MJ.punti.hongkong, o = P.opzioni(ps.opz), res = P.risolvi(t, o, nomi);
      const rec = MJ.partita.hongkong.registraTavolo(ps, t);
      if (rec.errore) throw new Error(rec.errore);
      const righe = [];
      if (res.nulla) righe.push('Mano senza vincitore: nessun pagamento.');
      else if (res.vincitori.some(w => w.responsabile)) righe.push('Responsabilità: paga chi ha dato la tessera decisiva.');
      return { delta: rec.delta, righe, vinc: res.nulla ? [] : res.vincitori.map(w => ({ g: w.g, desc: MJ.calcolo.descriviHk(w.calcolo, res.tipoPagamento === 'rob' ? 'rob' : res.tipoPagamento, o) })) };
    },
    classifica: ps => MJ.partita.hongkong.classifica(ps).map(x => ({ g: x.g, posto: x.posizione, punti: x.punti, extra: '' })),
  },
  mcr: {
    nuova: (cfg, nomi) => MJ.partita.mcr.nuova({ mani: +cfg.durata || 8, nomi }),
    salva: ps => ({ mani: ps.mani, nomi: ps.nomi, esiti: ps.storico().map(x => x.esito) }),
    carica(dati) { const p = MJ.partita.mcr.nuova({ mani: dati.mani, nomi: dati.nomi }); dati.esiti.forEach(e => p.registra(e)); return p; },
    tavolo: (ps, seme) => MJ.tavolo.nuovo(MJ.punti.mcr.regole(), Object.assign({ seme }, ps.parametriTavolo())),
    punti: ps => ps.totali(),
    etichetta(ps) { const m = ps.mano(); return `Mano ${Math.min(m.numero, ps.mani)} di ${ps.mani} · giro di ${MJ.comp.VENTI[m.ventoPrevalente]}`; },
    mazziere: ps => ps.mano().mazziere,
    finita: ps => ps.finita(),
    chiudi(ps, t, nomi) {
      const mc = MJ.punti.mcr.dalRisultato(t), r = ps.registraDaTavolo(t);
      return { delta: r.saldi, righe: mc ? [] : ['Mano pareggiata: nessun pagamento.'], vinc: mc ? [{ g: mc.giocatore, desc: MJ.calcolo.descriviMcr(mc.punteggio, t.risultato.tipo) }] : [] };
    },
    classifica: ps => ps.classifica().map(x => ({ g: x.giocatore, posto: x.posto, punti: x.punti, extra: `${String(x.puntiTavolo).replace('.', ',')} punti-tavolo` })),
  },
};

const GIOCA_CHIAVE = reg => 'majiang-partita-' + reg;
function giocaLeggi(reg) { try { return JSON.parse(localStorage.getItem(GIOCA_CHIAVE(reg))); } catch (e) { return null; } }
function giocaScrivi(reg, dati) { try { if (dati) localStorage.setItem(GIOCA_CHIAVE(reg), JSON.stringify(dati)); else localStorage.removeItem(GIOCA_CHIAVE(reg)); } catch (e) { } }

function vistaGioca(view) {
  const reg = Store.data.regola, R = regolaAttuale();
  const impost = Store.data.gioco || (Store.data.gioco = { livello: 'medio', aiuti: { consiglio: true, attese: true, pericolo: true }, durata: {} });
  if (!impost.aiuti) impost.aiuti = { consiglio: true, attese: true, pericolo: true };
  if (!impost.durata) impost.durata = {};
  const salvata = giocaLeggi(reg);
  const durate = GIOCA_DURATE[reg];
  if (!impost.durata[reg]) impost.durata[reg] = durate[0][0];
  view.append(intestazione(R.nome, 'Gioca', 'Una partita contro tre avversari del computer, con le regole ' + (reg === 'riichi' ? 'del riichi.' : reg === 'hk' ? 'di Hong Kong.' : 'del cinese ufficiale.')));
  const campo = h('div', { class: 'gioca-setup' });
  if (salvata) {
    let et = '';
    try { const A = GIOCA_ADAT[reg], ps = A.carica(salvata.ps); et = A.etichetta(ps); } catch (e) { }
    campo.append(blocco('IN CORSO', tag('Partita in corso', et), h('p', {}, `Hai una partita a metà (livello ${salvata.cfg.livello}). Puoi riprenderla da dove eri.`),
      h('div', { class: 'azioni' }, btn('Riprendi', () => avviaGioco(view, salvata.cfg, salvata), 'primary'), btn('Abbandona', () => { if (confirm('Abbandonare la partita in corso?')) { giocaScrivi(reg, null); render(); } }, 'alt'))));
  }
  const scelta = (lista, valore, onPick) => h('div', { class: 'scelta-g', role: 'radiogroup' }, ...lista.map(([v, nome, sotto]) => h('button', { type: 'button', role: 'radio', class: 'btn alt' + (valore() === v ? ' on' : ''), 'aria-checked': String(valore() === v),
    onclick: e => { onPick(v); [...e.currentTarget.parentNode.children].forEach(b => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); }); e.currentTarget.classList.add('on'); e.currentTarget.setAttribute('aria-checked', 'true'); Store.save(); } },
    h('span', {}, nome), sotto ? h('small', {}, sotto) : null)));
  const aiutiEl = h('div', { class: 'scelta-g aiuti-g' }, ...[['consiglio', 'Consiglio di scarto'], ['attese', 'Che cosa aspetti'], ['pericolo', 'Tessere pericolose']].map(([k, nome]) =>
    h('button', { type: 'button', class: 'btn alt' + (impost.aiuti[k] ? ' on' : ''), 'aria-pressed': String(!!impost.aiuti[k]),
      onclick: e => { impost.aiuti[k] = !impost.aiuti[k]; e.currentTarget.classList.toggle('on', impost.aiuti[k]); e.currentTarget.setAttribute('aria-pressed', String(impost.aiuti[k])); Store.save(); } }, nome)));
  campo.append(blocco('NUOVA', tag('Nuova partita', R.nome),
    h('p', { class: 'etichetta' }, 'Livello degli avversari'), scelta(GIOCA_LIVELLI.map(([v, n]) => [v, n]), () => impost.livello, v => { impost.livello = v; }),
    h('p', { class: 'etichetta' }, 'Quanto dura'), scelta(durate, () => impost.durata[reg], v => { impost.durata[reg] = v; }),
    h('p', { class: 'etichetta' }, 'Aiuti (si possono cambiare anche durante la partita)'), aiutiEl,
    h('div', { class: 'azioni' }, btn('Comincia la partita', () => {
      if (salvata && !confirm('Hai già una partita in corso: ricominciare da capo?')) return;
      giocaScrivi(reg, null);
      avviaGioco(view, { livello: impost.livello, durata: impost.durata[reg] }, null);
    }, 'primary'))));
  campo.append(blocco('REGOLE', h('p', {}, R.scheda), h('p', { class: 'dim small' }, 'Gli avversari non sbagliano le regole: se non puoi fare una mossa, il pulsante non compare.')));
  view.append(campo, piede());
}

// ---------- la partita ----------
function avviaGioco(view, cfg, ripresa) {
  const reg = Store.data.regola, A = GIOCA_ADAT[reg], T_ = GIOCA_TERMINI[reg], impost = Store.data.gioco;
  const nomi = GIOCA_NOMI.slice(); nomi[0] = Store.data.name || 'Tu';
  document.body.classList.add('in-gioco');
  view.innerHTML = '';
  const area = h('div', { class: 'gioco' });
  view.append(area);
  const G = { vivo: true, ps: null, t: null, seme: null, azioni: [], sel: -1, modoRiichi: false, esito: null, finito: false, mostraAiuti: false, occupato: false, animato: -1, cons: null };
  window.MJ_giocoStop = () => { G.vivo = false; window.MJ_giocoStop = null; };
  const vivo = () => G.vivo && area.isConnected;

  function nuovoSeme() { return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`; }
  function salva() {
    if (G.finito) { giocaScrivi(reg, null); return; }
    giocaScrivi(reg, { v: 1, cfg, ps: A.salva(G.ps), seme: G.seme, azioni: G.azioni });
  }

  // avvio: partita nuova o ripresa
  if (ripresa) {
    try {
      G.ps = A.carica(ripresa.ps); G.seme = ripresa.seme; G.t = A.tavolo(G.ps, G.seme);
      for (const [g, a] of ripresa.azioni) { G.t.agisci(g, a); G.azioni.push([g, a]); }
    } catch (e) { giocaScrivi(reg, null); G.ps = null; }
  }
  if (!G.ps) { G.ps = A.nuova(cfg, nomi); G.seme = nuovoSeme(); G.t = A.tavolo(G.ps, G.seme); G.azioni = []; }
  salva();

  const pausa = ms => new Promise(r => setTimeout(r, ms * (window.MJ_ritmo === undefined ? 1 : window.MJ_ritmo)));
  const nomeT = id => MJ.ui.nome(MJ.tessere.str(id));
  const cd = id => MJ.tessere.str(id);
  function opzTavolo(g) {
    const r = G.t.regole;
    return MJ.mano.opzioni({ profilo: r.profilo, scoperte: G.t.g[g].combinazioni.length, settecoppie: r.settecoppie, coppieIdentiche: r.coppieIdentiche, orfani: r.orfani, annodate: r.annodate });
  }

  function agisci(g, a) {
    G.t.agisci(g, a); G.azioni.push([g, a]);
    if (g === 0) { G.sel = -1; G.modoRiichi = false; G.cons = null; }
    salva();
  }

  // ---- il ciclo: i computer giocano da soli, si ferma quando tocca a te
  async function ciclo() {
    if (G.occupato) return;
    G.occupato = true;
    try {
      while (vivo()) {
        const t = G.t;
        if (t.fase === 'fine') { fineMano(); return; }
        const att = t.inAttesa(), ai = att.filter(g => g !== 0);
        if (ai.length) {
          if (t.fase === 'azione') { disegna(); await pausa(G.azioni.length < 2 ? 250 : 420); if (!vivo()) return; }
          const g = ai[0];
          agisci(g, MJ.avversari.decidi(t, g, cfg.livello));
          if (t.fase === 'azione' || t.fase === 'fine') disegna();
          continue;
        }
        if (att.includes(0)) { disegna(); return; }
        return;
      }
    } finally { G.occupato = false; }
  }

  function umano(a) {
    if (G.occupato || G.esito || !vivo()) return;
    try { agisci(0, a); } catch (e) { console.error(e); return; }
    disegna();
    ciclo();
  }

  // ---- fine mano
  function fineMano() {
    const t = G.t, r = t.risultato;
    let out; const etich = A.etichetta(G.ps);
    try { out = A.chiudi(G.ps, t, nomi); } catch (e) { console.error(e); out = { delta: [0, 0, 0, 0], righe: ['Non riesco a contare i punti di questa mano.'], vinc: [] }; }
    G.esito = { out, r, etich };
    G.finito = !!A.finita(G.ps);
    if (G.finito) {
      const R_ = Store.r(reg); R_.partite.giocate++;
      const cl = A.classifica(G.ps); G.classifica = cl;
      if (cl.find(x => x.g === 0).posto === 1) R_.partite.vinte++;
      Store.save();
      const perle = 2 + (cl.find(x => x.g === 0).posto === 1 ? 2 : 0);
      Store.addPerle(perle); G.perle = perle;
    } else { G.seme = nuovoSeme(); G.azioni = []; }
    salva();
    disegna();
  }
  function prossimaMano() {
    G.t = A.tavolo(G.ps, G.seme); G.esito = null; G.sel = -1; G.azioni = []; G.cons = null; G.animato = -1;
    salva(); disegna(); suInizio(); ciclo();
  }

  // ---- disegno
  function puntiVisti() {
    const p = A.punti(G.ps);
    if (reg === 'riichi' && !G.esito) for (let g = 0; g < 4; g++) { const rc = G.t.g[g].riichi; if (rc && rc.stabilito) p[g] -= 1000; }
    return p;
  }
  const num = MJ.calcolo.num;
  function pannello(g) {
    const t = G.t, p = t.g[g], punti = puntiVisti()[g], v = t.ventoPosto(g);
    const ultimo = t.scarto && t.scarto.g === g ? t.scarto.idx : -1;
    const scarti = h('div', { class: 'g-scarti' });
    p.scarti.forEach((s, i) => {
      if (s.chiamata) return;
      scarti.append(MJ.ui.tessera(cd(s.t), { cls: (i === ultimo ? 'ultima ' : '') + (s.riichi ? 'riichi-s ' : '') + (i === ultimo && G.animato !== t.nScarti ? 'nuova' : '') }));
    });
    const mel = h('div', { class: 'g-mel' }, ...p.combinazioni.map(m => MJ.comp.elCombinazione(m)),
      p.fiori.length ? h('span', { class: 'fiori-v' }, ...p.fiori.map(f => MJ.ui.tessera(cd(f)))) : null);
    // sul computer e sul tablet: le tessere coperte dell'avversario, come sul tavolo vero (sul telefono nascoste)
    let coperte = 0; if (g !== 0) for (let i = 0; i < 34; i++) coperte += p.mano[i];
    const dorsi = g !== 0 ? h('div', { class: 'g-dorsi', 'aria-hidden': 'true' }, ...Array.from({ length: coperte }, () => MJ.ui.tessera('dorso'))) : null;
    return h('div', { class: 'g-pann' + (g === 0 ? ' io' : '') + (t.turno === g && t.fase !== 'fine' ? ' turno' : ''), 'data-g': g },
      h('div', { class: 'g-chi' },
        h('b', { class: 'vento' + (v === 0 ? ' mazz' : '') }, MJ.comp.VENTI[v].charAt(0)),
        h('span', { class: 'nome' }, nomi[g]),
        p.riichi && p.riichi.stabilito ? h('i', { class: 'asta', title: 'Riichi' }, 'R') : null,
        h('span', { class: 'pt' }, num(punti))),
      dorsi, mel, scarti);
  }

  // consiglio di scarto del motore (calcolato una volta per turno)
  function consiglio() {
    const t = G.t;
    if (G.cons && G.cons.n === t.log.length) return G.cons;
    const p = t.g[0], c = new Int8Array(p.mano);
    let rows = MJ.mano.consigliaScarto(c, opzTavolo(0), t.visibili(0));
    const legali = new Set(t.azioni(0).filter(a => a.tipo === 'scarta').map(a => a.t));
    rows = rows.filter(r => legali.has(r.scarto));
    const best = rows[0], tutti = best ? [best.scarto] : [];
    const rischi = impost.aiuti.pericolo ? MJ.avversari.rischi(t, 0) : null;
    G.cons = { n: t.log.length, rows, best, tutti, rischi };
    return G.cons;
  }
  function rimaste(id) { const v = G.t.visibili(0); return Math.max(0, 4 - v[id] - G.t.g[0].mano[id]); }

  function disegna() {
    if (!vivo()) return;
    const t = G.t, p = t.g[0], fine = t.fase === 'fine', aiuti = impost.aiuti;
    const mioTurno = !G.esito && t.fase === 'azione' && t.turno === 0;
    const reazione = !G.esito && t.fase === 'reazione' && t.inAttesa().includes(0);
    const azioni = (mioTurno || reazione) ? t.azioni(0) : [];
    const dora = t.doraInd.length ? h('span', { class: 'g-dora' }, h('span', {}, 'Dora'), ...t.doraInd.map(d => MJ.ui.tessera(cd(d)))) : null;

    const barra = h('div', { class: 'g-barra' },
      btn('‹ Esci', () => { go('gioca'); }, 'alt piccolo'),
      h('span', { class: 'g-et' }, h('b', {}, A.etichetta(G.ps)), h('small', {}, `muro ${t.viveRimaste()}`)),
      dora,
      btn('Aiuti', () => { G.mostraAiuti = !G.mostraAiuti; disegna(); }, 'alt piccolo g-btn-aiuti' + (G.mostraAiuti ? ' on' : '')));
    // gli aiuti: sul telefono si aprono col pulsante, sul computer stanno sempre nel pannello laterale
    const pannelloAiuti = h('div', { class: 'g-aiuti' + (G.mostraAiuti ? '' : ' chiuso') }, h('p', { class: 'etichetta' }, 'Aiuti'), ...[['consiglio', 'Consiglio'], ['attese', 'Attese'], ['pericolo', 'Pericolo']].map(([k, n]) =>
      h('button', { type: 'button', class: 'btn alt piccolo' + (aiuti[k] ? ' on' : ''), 'aria-pressed': String(!!aiuti[k]), onclick: () => { aiuti[k] = !aiuti[k]; Store.save(); G.cons = null; disegna(); } }, n)));

    // centro del tavolo (computer e tablet): mano in corso, muro, dora e i venti dei quattro posti
    const HAN_VENTI = ['東', '南', '西', '北'];
    const centro = h('div', { class: 'g-centro' },
      ...[2, 3, 1, 0].map(g => h('span', { class: 'g-cv g-cv' + g + (t.turno === g && !fine ? ' on' : '') + (t.ventoPosto(g) === 0 ? ' mazz' : ''), title: `${nomi[g]}: ${MJ.comp.VENTI[t.ventoPosto(g)]}` }, HAN_VENTI[t.ventoPosto(g)])),
      h('div', { class: 'g-cc' }, ...A.etichetta(G.ps).split(' · ').map((x, i) => h(i ? 'small' : 'b', {}, x)), h('span', {}, `muro ${t.viveRimaste()}`),
        t.doraInd.length ? h('span', { class: 'g-dora' }, h('span', {}, 'Dora'), ...t.doraInd.map(d => MJ.ui.tessera(cd(d)))) : null));
    const tavolo = h('div', { class: 'g-tavolo' }, pannello(3), pannello(2), pannello(1), pannello(0), centro);

    // punteggi (computer: nel pannello laterale)
    const pv = puntiVisti();
    const classif = h('div', { class: 'g-classif' }, h('p', { class: 'etichetta' }, 'Punti'),
      ...[0, 1, 2, 3].map(g => h('div', { class: 'g-cl' + (t.turno === g && !fine && !G.esito ? ' turno' : '') },
        h('b', { class: 'vento' + (t.ventoPosto(g) === 0 ? ' mazz' : '') }, MJ.comp.VENTI[t.ventoPosto(g)].charAt(0)),
        h('span', { class: 'nome' }, nomi[g]),
        t.g[g].riichi && t.g[g].riichi.stabilito ? h('i', { class: 'asta', title: 'Riichi' }, 'R') : null,
        h('span', { class: 'pt' }, num(pv[g])))));
    const tasti = G.finito ? null : h('div', { class: 'g-tasti' }, h('p', { class: 'etichetta' }, 'Tastiera'),
      ...(G.esito ? (G.finito ? [] : [[['Invio'], 'prossima mano']]) : [[['←', '→'], 'scegli la tessera'], [['1', '9'], 'scegli per numero'], [['Invio'], 'scarta'], [['P'], 'passa'], [['Esc'], 'annulla la scelta']]).map(([k, testo]) =>
        [h('span', {}, ...k.map(x => h('kbd', {}, x))), h('span', {}, testo)]));

    // ---- la mia mano
    const manoEl = h('div', { class: 'mano g-mano', role: 'group', 'aria-label': 'La tua mano' });
    const cons = mioTurno && azioni.some(a => a.tipo === 'scarta') ? consiglio() : null;
    let ids = MJ.tessere.daContatori(p.mano), pescata = -1;
    if (mioTurno && t.pescata >= 0 && p.mano[t.pescata] > 0) { pescata = t.pescata; ids.splice(ids.indexOf(pescata), 1); }
    const legaliScarta = new Set(azioni.filter(a => a.tipo === 'scarta').map(a => a.t));
    const riichiScarta = new Set(azioni.filter(a => a.tipo === 'riichi').map(a => a.t));
    const attivi = G.modoRiichi ? riichiScarta : legaliScarta;
    const mettiTessera = (id, idx, isPesc) => {
      const abil = mioTurno && attivi.has(id);
      const b = MJ.ui.tessera(cd(id), { tag: 'button', cls: (isPesc ? 'pescata ' : '') + (G.sel === idx ? 'sel ' : '') +
        (cons && aiuti.consiglio && !G.modoRiichi && idx === indiceConsigliato ? 'consigliata ' : '') + (cons && cons.rischi && cons.rischi[id] >= 0.2 ? 'pericolo ' : '') + (mioTurno && !abil ? 'spenta ' : '') });
      b.setAttribute('aria-pressed', String(G.sel === idx));
      if (cons && cons.rischi && cons.rischi[id] >= 0.2) b.setAttribute('aria-label', nomeT(id) + ', pericolosa');
      b.disabled = !mioTurno;
      b.addEventListener('click', () => {
        if (!mioTurno || !abil) return;
        if (G.sel === idx) { scartaSel(); return; }
        G.sel = idx; disegna();
      });
      manoEl.append(b);
    };
    const tuttiId = ids.concat(pescata >= 0 ? [pescata] : []);
    const indiceConsigliato = cons && cons.best ? (ids.indexOf(cons.tutti[0]) >= 0 ? ids.indexOf(cons.tutti[0]) : tuttiId.length - 1) : -1;
    ids.forEach((id, i) => mettiTessera(id, i, false));
    if (pescata >= 0) mettiTessera(pescata, ids.length, true);
    function scartaSel() {
      if (G.sel < 0) return;
      const id = tuttiId[G.sel];
      umano(G.modoRiichi ? { tipo: 'riichi', t: id } : { tipo: 'scarta', t: id });
    }
    G.tasti = { mioTurno, reazione, ids: tuttiId, attivi, scarta: scartaSel };

    // ---- messaggio e aiuti
    const msg = h('div', { class: 'g-msg', 'aria-live': 'polite' });
    const nonFinito = !G.esito;
    if (nonFinito) {
      if (mioTurno) {
        if (G.modoRiichi) msg.append(h('p', {}, 'Riichi: scegli la tessera da scartare (solo quelle che ti lasciano pronto).'));
        else msg.append(h('p', { class: 'titolo' }, t.origine === 'chiamata' ? 'Hai chiamato: scarta una tessera.' : 'Tocca a te: scarta una tessera.'));
        if (cons && aiuti.consiglio && cons.best && !G.modoRiichi) {
          const b = cons.best, parole = b.shanten === 0 ? 'resti pronto' : b.shanten < 0 ? 'hai già vinto' : `ti mancano ${b.shanten} ${b.shanten === 1 ? 'passo' : 'passi'}`;
          msg.append(h('p', { class: 'cons' }, h('b', {}, 'Consiglio: '), `scarta ${nomeT(cons.tutti[0])} (${parole}${b.ukeire ? `, ti aiutano ${b.ukeire} tessere` : ''}).`));
        }
        if (cons && cons.rischi && cons.rischi.some(x => x >= 0.2)) msg.append(h('p', { class: 'peric' }, h('b', {}, '! '), 'Le tessere con il segno rosso sono pericolose: un avversario può vincere con loro.'));
        if (aiuti.attese && G.sel >= 0 && !G.modoRiichi) {
          const id = tuttiId[G.sel], c2 = new Int8Array(p.mano); c2[id]--;
          const w = MJ.mano.attese(c2, opzTavolo(0));
          if (w.length) msg.append(h('p', { class: 'att' }, h('b', {}, `Se scarti ${nomeT(id)} aspetti: `), w.map(x => `${nomeT(x)} (${rimaste(x)})`).join(', ') + '.'));
        }
      } else if (reazione) {
        const s = t.scarto;
        msg.append(h('p', { class: 'titolo' }, t.reazione.tipo === 'scarto' ? `${nomi[s.g]} ha scartato ${nomeT(s.t)}.` : `${nomi[t.reazione.da]} sta facendo un kong.`));
      } else if (!fine) {
        msg.append(h('p', { class: 'titolo' }, `Gioca ${nomi[t.turno]}…`));
        if (aiuti.attese && p.mano) {
          const k = p.combinazioni.length;
          let tot = 0; for (let i = 0; i < 34; i++) tot += p.mano[i];
          if (tot === 13 - 3 * k) {
            const w = t.attese(0);
            if (w.length) msg.append(h('p', { class: 'att' }, h('b', {}, 'Aspetti: '), w.map(x => `${nomeT(x)} (${rimaste(x)})`).join(', ') + '.'));
          }
        }
      }
    }

    // ---- pulsanti
    const az = h('div', { class: 'g-az' });
    if (nonFinito && mioTurno) {
      if (azioni.some(a => a.tipo === 'tsumo')) az.append(btn(T_.tsumo + '!', () => umano({ tipo: 'tsumo' }), 'primary vinci'));
      if (azioni.some(a => a.tipo === 'fiori')) az.append(btn('Vinci con i fiori!', () => umano({ tipo: 'fiori' }), 'primary vinci'));
      if (azioni.some(a => a.tipo === 'pareggio')) az.append(btn('Pareggio (nove orfani)', () => umano({ tipo: 'pareggio' }), 'alt'));
      for (const a of azioni) if (a.tipo === 'kongNascosto' || a.tipo === 'kongAggiunto') {
        const b = btn(h('span', { class: 'bt-t' }, T_.kongN, MJ.ui.tessera(cd(a.t))), () => umano(a), 'alt'); b.setAttribute('aria-label', `${T_.kongN} di ${nomeT(a.t)}`); az.append(b);
      }
      if (riichiScarta.size) az.append(btn(G.modoRiichi ? 'Niente riichi' : T_.riichi, () => { G.modoRiichi = !G.modoRiichi; G.sel = -1; disegna(); }, G.modoRiichi ? 'alt' : 'primary'));
      const b = btn(G.modoRiichi ? 'Scarta e dichiara' : 'Scarta', scartaSel, 'primary', { disabled: G.sel < 0 }); az.append(b);
    } else if (nonFinito && reazione) {
      for (const a of azioni) {
        if (a.tipo === 'ron') az.append(btn(T_.ron + '!', () => umano(a), 'primary vinci'));
        else if (a.tipo === 'pung') az.append(btn(T_.pung, () => umano(a), 'primary'));
        else if (a.tipo === 'kong') az.append(btn(T_.kong, () => umano(a), 'primary'));
        else if (a.tipo === 'chow') {
          const b = btn(h('span', { class: 'bt-t' }, T_.chow, ...a.con.concat([t.scarto.t]).sort((x, y) => x - y).map(x => MJ.ui.tessera(cd(x), { cls: x === t.scarto.t ? 'chiam' : '' }))), () => umano(a), 'primary');
          b.setAttribute('aria-label', `${T_.chow} con ${nomeT(a.con[0])} e ${nomeT(a.con[1])}`); az.append(b);
        }
      }
      az.append(btn('Passa', () => umano({ tipo: 'passa' }), 'alt'));
    }

    // ---- fine mano
    const fineEl = G.esito ? riquadroFine() : null;
    area.classList.toggle('con-fine', !!fineEl);
    area.replaceChildren(barra, pannelloAiuti, h('div', { class: 'g-tavolo-w' }, tavolo), ...(fineEl ? [fineEl] : [msg, manoEl, az]), classif, ...(tasti ? [tasti] : []));
    if (t.scarto) G.animato = t.nScarti;
    if (fineEl) fineEl.scrollIntoView({ block: 'start' });
  }

  function riquadroFine() {
    const { out, r, etich } = G.esito, t = G.t;
    const vince = r.vincitori && r.vincitori.length;
    let titolo, sotto = '';
    if (vince) {
      const w = r.vincitori[0].g, io = r.vincitori.some(v => v.g === 0);
      if (r.tipo === 'fiori') titolo = io ? 'Hai vinto con i fiori!' : `${nomi[w]} vince con i fiori`;
      else if (r.tipo === 'tsumo') titolo = io ? 'Hai vinto: tsumo!' : `${nomi[w]} vince pescando`;
      else titolo = io ? `Hai vinto su ${nomi[r.da]}!` : `${r.vincitori.map(v => nomi[v.g]).join(' e ')} ${r.vincitori.length > 1 ? 'vincono' : 'vince'} su ${nomi[r.da]}`;
      if (r.tipo === 'ron' && r.rubaKong) sotto = 'Kong rubato.';
    } else {
      titolo = 'Mano pareggiata';
      sotto = `Motivo: ${GIOCA_PAREGGI[r.motivo] || r.motivo || 'il muro è finito'}.`;
    }
    const el = h('div', { class: 'g-fine' });
    el.append(blocco('FINE MANO', tag('Fine mano', etich), h('h2', {}, titolo), sotto ? h('p', {}, sotto) : null));
    (r.vincitori || []).forEach(v => {
      const d = (out.vinc.find(x => x.g === v.g) || {}).desc;
      const tess = v.tessera >= 0 ? cd(v.tessera) : null;
      const bl = [h('p', { class: 'etichetta' }, `La mano di ${nomi[v.g]}`), MJ.comp.vediMano({ nascoste: v.mano, combinazioni: v.combinazioni }, { vincente: tess, fiori: v.fiori })];
      if (d && d.voci && d.voci.length) {
        bl.push(MJ.comp.contoPunti(Object.assign({}, d, { pagam: [] }))[0]);
        if (d.dettaglio && d.dettaglio.length) bl.push(h('details', { class: 'dett' }, h('summary', {}, d.dettaglioTitolo || 'Dettaglio'), h('div', { class: 'conto' }, ...d.dettaglio.map(x => h('div', { class: 'riga' }, h('span', {}, x.nome), h('span', {}, x.val))))));
      } else if (d && d.motivo) bl.push(h('p', {}, d.motivo));
      el.append(blocco(`MANO ${nomi[v.g].toUpperCase()}`, ...bl));
    });
    const punti = A.punti(G.ps), righe = [0, 1, 2, 3].map(g => h('div', { class: 'riga' + (out.delta[g] > 0 ? ' piu' : '') }, h('span', {}, nomi[g]), h('span', {}, `${out.delta[g] > 0 ? '+' : ''}${num(out.delta[g])} → ${num(punti[g])}`)));
    const extra = (out.righe || []).map(x => h('p', { class: 'dim small' }, MJ.calcolo.acc(x)));
    el.append(blocco('PUNTI', h('h2', {}, 'I punti'), h('div', { class: 'tabella' }, ...righe), ...extra));
    if (G.finito) {
      const cl = G.classifica || [];
      el.append(blocco('CLASSIFICA', tag('Partita finita', 'fine'), h('h2', {}, cl.length && cl[0].g === 0 ? 'Hai vinto la partita!' : `La partita l'ha vinta ${nomi[cl[0].g]}`),
        h('div', { class: 'tabella' }, ...cl.map(x => h('div', { class: 'riga' }, h('span', {}, `${x.posto}. ${nomi[x.g]}`), h('span', {}, `${num(x.punti)}${x.extra ? ' · ' + x.extra : ''}`)))),
        h('p', {}, `Hai guadagnato ${G.perle} perle.`),
        h('div', { class: 'azioni' }, btn('Nuova partita', () => { document.body.classList.remove('in-gioco'); go('gioca'); render(); }, 'primary'), btn('Torna a Oggi', () => go('oggi'), 'alt'))));
    } else {
      el.append(h('div', { class: 'azioni g-prossima' }, btn('Prossima mano', prossimaMano, 'primary')));
    }
    return el;
  }

  // ---- tastiera (computer): frecce o numeri per scegliere, Invio per scartare (o lo stesso numero due volte), P per passare, Esc per annullare
  function tastiera(e) {
    if (!vivo()) { document.removeEventListener('keydown', tastiera); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target && e.target.closest ? e.target : null;
    if (el && el.closest('input, textarea, select, [contenteditable]')) return;
    const K = G.tasti;
    // a fine mano Invio passa alla mano dopo
    if (G.esito && !G.finito && e.key === 'Enter' && !(el && el.closest('button, a, summary'))) { e.preventDefault(); prossimaMano(); return; }
    if (!K || G.occupato || G.esito) return;
    if (K.mioTurno) {
      const ok = K.ids.map((id, i) => (K.attivi.has(id) ? i : -1)).filter(i => i >= 0);
      if (!ok.length) return;
      let nuovo = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const d = e.key === 'ArrowRight' ? 1 : -1, pos = ok.indexOf(G.sel);
        nuovo = pos < 0 ? (d > 0 ? ok[0] : ok[ok.length - 1]) : ok[(pos + d + ok.length) % ok.length];
      } else if (/^[0-9]$/.test(e.key)) {
        const i = e.key === '0' ? 9 : +e.key - 1;
        if (!ok.includes(i)) return;
        if (G.sel === i) { e.preventDefault(); K.scarta(); return; }
        nuovo = i;
      } else if (e.key === 'Enter' && G.sel >= 0 && !(el && el.closest('button, a, summary'))) { e.preventDefault(); K.scarta(); return; }
      else if (e.key === 'Escape' && G.sel >= 0) { e.preventDefault(); G.sel = -1; disegna(); return; }
      if (nuovo !== null) { e.preventDefault(); G.sel = nuovo; disegna(); }
    } else if (K.reazione && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); umano({ tipo: 'passa' }); }
  }
  document.addEventListener('keydown', tastiera);

  disegna();
  ciclo();
}
