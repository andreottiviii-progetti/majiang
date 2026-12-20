// ===== Componenti comuni: mani disegnate, tastiera di tessere, le sette prove =====
// Le sette prove (riconosci, tocca, scarta, attese, completa, punti, scelta) servono alle lezioni, a Oggi e ai riquadri
// "Riconosci le tessere" e "Quale ti manca?". La risposta si controlla col motore (MJ.mano) e, per i punti, con i moduli (MJ.calcolo).
window.MJ = window.MJ || {};
MJ.comp = (function () {
  const T = MJ.tessere, M = MJ.mano, UI = MJ.ui;
  const PROFILO = { riichi: 'riichi', hk: 'hongkong', mcr: 'mcr' };
  const cod = id => T.str(id);
  const num = n => (typeof n === 'number' ? MJ.calcolo.num(n) : String(n));
  const VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];

  function opzioni(reg, k) { return M.opzioni({ profilo: PROFILO[reg] || 'riichi', scoperte: k || 0 }); }

  // ---------- testo con paragrafi ----------
  function testo(t) {
    return String(t || '').split(/\n\n+/).map(par => h('p', { class: 'par' }, par));
  }

  // ---------- una combinazione scoperta ----------
  function codiciCombinazione(m) {
    if (m.tipo === 'chow') return [cod(m.t), cod(m.t + 1), cod(m.t + 2)];
    const c = cod(m.t);
    if (m.tipo === 'kong') return m.stato === 'nascosto' ? ['dorso', c, c, 'dorso'] : [c, c, c, c];
    return [c, c, c];
  }
  function elCombinazione(m, cls) {
    return h('span', { class: 'comb' + (cls ? ' ' + cls : ''), 'data-tipo': m.tipo }, ...codiciCombinazione(m).map(c => UI.tessera(c)));
  }

  // ---------- una mano da guardare ----------
  // mano: testo ("123m 456p [555z^] 77z") o {nascoste, combinazioni, fiori}; vincente: codice da evidenziare
  function vediMano(mano, opt) {
    opt = opt || {};
    const pm = typeof mano === 'string' ? M.parse(mano) : mano;
    const ids = T.daContatori(pm.nascoste);
    let marcata = false;
    const riga = h('div', { class: 'mano-v' + (opt.cls ? ' ' + opt.cls : '') });
    const gruppo = h('span', { class: 'nasc' });
    ids.forEach(id => {
      const c = cod(id), vince = !marcata && opt.vincente && c === opt.vincente;
      if (vince) marcata = true;
      gruppo.append(UI.tessera(c, { cls: vince ? 'vince' : '' }));
    });
    riga.append(gruppo);
    (pm.combinazioni || []).forEach(m => riga.append(elCombinazione(m)));
    if (opt.fiori && opt.fiori.length) riga.append(h('span', { class: 'fiori-v', 'aria-label': 'Fiori e stagioni' }, ...opt.fiori.map(f => UI.tessera(typeof f === 'number' ? cod(f) : f))));
    return riga;
  }

  // ---------- tastiera di tessere ----------
  // opt: {onori:true, fiori:false, onTap(code), sel:fn(code)->bool, conta:fn(code)->n, off:fn(code)->bool, soloSemi:false}
  function tastiera(opt) {
    opt = opt || {};
    const el = h('div', { class: 'tastiera', role: 'group', 'aria-label': 'Tessere' });
    const righe = [];
    for (const s of 'mps') righe.push(Array.from({ length: 9 }, (_, i) => (i + 1) + s));
    if (opt.onori !== false) righe.push(['1z', '2z', '3z', '4z', '5z', '6z', '7z']);
    if (opt.fiori) righe.push(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']);
    const bt = {};
    righe.forEach(r => {
      const riga = h('div', { class: 'tast-riga' });
      r.forEach(c => {
        const b = UI.tessera(c, { tag: 'button' });
        b.addEventListener('click', () => opt.onTap && opt.onTap(c));
        const badge = h('i', { class: 'conta' });
        b.append(badge);
        bt[c] = [b, badge];
        riga.append(b);
      });
      el.append(riga);
    });
    function aggiorna() {
      for (const c in bt) {
        const [b, badge] = bt[c];
        const sel = opt.sel ? !!opt.sel(c) : false, n = opt.conta ? opt.conta(c) : 0, off = opt.off ? !!opt.off(c) : false;
        b.classList.toggle('sel', sel); b.setAttribute('aria-pressed', String(sel)); b.disabled = off;
        badge.textContent = n > 0 ? String(n) : ''; badge.hidden = !(n > 0);
      }
    }
    aggiorna();
    return { el, aggiorna };
  }

  // ---------- le sette prove ----------
  function chips(lista) { return h('p', { class: 'chips' }, ...lista.filter(Boolean).map(x => h('span', {}, x))); }

  // opt: {reg, onFine(esito), avanti:'Avanti', ultimo:false}
  function prova(passo, opt) {
    opt = opt || {};
    const reg = opt.reg || 'riichi';
    const wrap = h('div', { class: 'prova', 'data-tipo': passo.tipo });
    const esito = h('div', { class: 'esito', 'aria-live': 'polite', hidden: true });
    let risolta = false;
    const aiuto = passo.aiuto ? h('p', { class: 'aiuto', hidden: true }, passo.aiuto) : null;
    const bAiuto = passo.aiuto ? btn('Aiuto', () => { aiuto.hidden = !aiuto.hidden; }, 'alt piccolo') : null;
    const disabilita = [];   // elementi da spegnere a risposta data

    wrap.append(h('h2', { class: 'domanda' }, passo.domanda || ''));

    // chiude la prova: punti 2 = ottimo, 1 = va bene, 0 = sbagliato
    function chiudi(punti, titolo, extra, spiegazione) {
      if (risolta) return;
      risolta = true;
      disabilita.forEach(x => { x.disabled = true; });
      if (bAiuto) bAiuto.disabled = true;
      if (aiuto) aiuto.hidden = true;
      esito.hidden = false; esito.className = 'esito e' + punti;
      esito.replaceChildren(h('b', {}, titolo));
      if (extra) esito.append(...[].concat(extra));
      const sp = spiegazione !== undefined ? spiegazione : passo.spiegazione;
      if (sp) esito.append(...testo(sp));
      const info = { tipo: passo.tipo, punti, ok: punti > 0, id: passo.id };
      esito.append(h('div', { class: 'azioni' }, btn(opt.avanti || 'Avanti', () => opt.onFine && opt.onFine(info), 'primary')));
      const b = esito.querySelector('.btn'); if (b && opt.focus !== false) b.focus({ preventScroll: true });
      if (opt.onRisposta) opt.onRisposta(info);
      esito.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    const T_ = passo.tipo;
    if (T_ === 'riconosci') {
      wrap.append(h('div', { class: 'grande-tess' }, UI.tessera(passo.tessera)));
      const lista = h('div', { class: 'opzioni' });
      passo.opzioni.forEach(c => {
        const b = btn(UI.nome(c), () => {
          lista.querySelectorAll('.btn').forEach(x => { x.classList.toggle('giusta', x.dataset.c === passo.risposta); });
          b.classList.add(c === passo.risposta ? 'giusta' : 'sbagliata');
          chiudi(c === passo.risposta ? 2 : 0, c === passo.risposta ? 'Giusto' : 'Non è questa', null,
            (c === passo.risposta ? '' : `Era: ${UI.nome(passo.risposta)}.\n\n`) + (passo.spiegazione || ''));
        }, 'alt opz', { 'data-c': c });
        disabilita.push(b); lista.append(b);
      });
      wrap.append(lista);
    } else if (T_ === 'tocca') {
      const codici = UI.analizza(passo.tessere), giuste = new Set(passo.risposta);
      const sel = new Set();
      const griglia = h('div', { class: 'mano scelta-t', role: 'group' });
      const els = codici.map((c, i) => {
        const b = UI.tessera(c, { tag: 'button' });
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          if (risolta) return;
          if (!passo.tutte) { fine(new Set([i])); return; }
          if (sel.has(i)) sel.delete(i); else sel.add(i);
          b.classList.toggle('sel', sel.has(i)); b.setAttribute('aria-pressed', String(sel.has(i)));
          conferma.disabled = !sel.size;
        });
        disabilita.push(b); griglia.append(b); return b;
      });
      function fine(scelte) {
        const buone = codici.map((c, i) => i).filter(i => giuste.has(codici[i]));
        let ok;
        if (passo.tutte) ok = buone.length === scelte.size && buone.every(i => scelte.has(i));
        else ok = [...scelte].every(i => giuste.has(codici[i]));
        els.forEach((b, i) => { if (giuste.has(codici[i])) b.classList.add('migliore'); if (scelte.has(i)) b.classList.add(ok ? 'sel' : 'scartata'); });
        chiudi(ok ? 2 : 0, ok ? 'Giusto' : (passo.tutte && scelte.size && [...scelte].every(i => giuste.has(codici[i])) ? 'Ne mancava qualcuna' : 'Non è giusto'));
      }
      const conferma = btn('Conferma', () => fine(sel), 'primary', { disabled: true });
      wrap.append(griglia);
      if (passo.tutte) { wrap.append(h('div', { class: 'azioni' }, conferma)); disabilita.push(conferma); }
    } else if (T_ === 'scarta') {
      const pm = M.parse(passo.mano), ids = T.daContatori(pm.nascoste), pesca = passo.pesca;
      const tutte = ids.map(cod).concat([pesca]);
      let scelta = -1;
      const bScarta = btn('Scarta', () => conferma(), 'primary', { disabled: true });
      const els = tutte.map((c, i) => {
        const b = UI.tessera(c, { tag: 'button', cls: i === tutte.length - 1 ? 'pescata' : '' });
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          if (risolta) return;
          if (scelta === i) { conferma(); return; }
          scelta = i;
          els.forEach((x, j) => { x.classList.toggle('sel', j === scelta); x.setAttribute('aria-pressed', String(j === scelta)); });
          bScarta.disabled = false;
        });
        disabilita.push(b); return b;
      });
      function conferma() {
        if (scelta < 0 || risolta) return;
        const c = tutte[scelta];
        const punti = passo.ottimo.includes(c) ? 2 : (passo.buono || []).includes(c) ? 1 : 0;
        els.forEach((x, j) => { if (j === scelta) x.classList.add('scartata'); if (passo.ottimo.includes(tutte[j])) x.classList.add('migliore'); x.classList.remove('sel'); });
        // analisi del motore: quanti passi mancano alla mano pronta dopo lo scarto
        const mano14 = new Int8Array(pm.nascoste); mano14[T.id(pesca)]++;
        const rows = M.consigliaScarto(mano14, opzioni(reg, pm.combinazioni.length), null);
        const mia = rows.find(r => cod(r.scarto) === c), meglio = rows[0];
        const parole = r => r.shanten === 0 ? 'sei pronto' : r.shanten === 1 ? 'ti manca un passo per essere pronto' : `ti mancano ${r.shanten} passi per essere pronto`;
        const extra = [];
        if (mia) {
          extra.push(h('p', { class: 'analisi' }, `Scartando ${UI.nome(c)} ${parole(mia)}${mia.tessere.length ? `: ti aiutano ${mia.ukeire} tessere` : ''}.`));
          if (mia.tessere.length) extra.push(h('div', { class: 'riga-tessere piccola' }, ...mia.tessere.map(x => UI.tessera(cod(x.t)))));
        }
        if (mia && punti < 2 && meglio && cod(meglio.scarto) !== c) extra.push(h('p', { class: 'analisi' }, `Con ${UI.nome(passo.ottimo[0] || cod(meglio.scarto))} ${parole(meglio)}${meglio.tessere.length ? `: ti aiutano ${meglio.ukeire} tessere` : ''}.`));
        chiudi(punti, punti === 2 ? 'Ottima scelta' : punti === 1 ? 'Va bene' : 'Non è la scelta migliore', extra,
          (punti === 2 ? '' : 'La migliore era ' + UI.nome(passo.ottimo[0]) + '.\n\n') + (passo.spiegazione || passo.perche || ''));
      }
      wrap.append(h('div', { class: 'mano', role: 'group', 'aria-label': 'La tua mano' }, ...els));
      if ((pm.combinazioni || []).length) wrap.append(h('div', { class: 'mano-v scoperte' }, ...pm.combinazioni.map(m => elCombinazione(m))));
      wrap.append(h('p', { class: 'legenda' }, h('span', {}, `${ids.length} in mano`), h('b', {}, '▲ pescata')));
      wrap.append(h('div', { class: 'azioni due' + (bAiuto ? '' : ' una') }, ...[bScarta, bAiuto].filter(Boolean)));
      disabilita.push(bScarta);
    } else if (T_ === 'attese') {
      const pm = M.parse(passo.mano), opz = opzioni(reg, pm.combinazioni.length);
      const vere = new Set(M.attese(pm.nascoste, opz).map(cod));
      const sel = new Set();
      const tast = tastiera({ onori: true, fiori: false, sel: c => sel.has(c), onTap: c => { if (risolta) return; if (sel.has(c)) sel.delete(c); else sel.add(c); tast.aggiorna(); conf.disabled = !sel.size; } });
      const conf = btn('Conferma', () => {
        const ok = sel.size === vere.size && [...sel].every(c => vere.has(c));
        const giuste = [...sel].filter(c => vere.has(c)).length;
        const titolo = ok ? 'Giusto, le hai trovate tutte' : giuste === sel.size && sel.size ? 'Ne manca qualcuna' : 'Non è giusto';
        chiudi(ok ? 2 : 0, titolo, [h('p', { class: 'analisi' }, `Aspetti: ${[...vere].map(UI.nome).join(', ')}.`), h('div', { class: 'riga-tessere piccola' }, ...[...vere].map(c => UI.tessera(c)))]);
      }, 'primary', { disabled: true });
      disabilita.push(conf);
      wrap.append(vediMano(passo.mano), h('p', { class: 'etichetta' }, 'Tocca le tessere che ti fanno vincere'), tast.el, h('div', { class: 'azioni due' + (bAiuto ? '' : ' una') }, ...[conf, bAiuto].filter(Boolean)));
      const spegni = tast.el.querySelectorAll('button'); spegni.forEach(b => disabilita.push(b));
    } else if (T_ === 'completa') {
      const pm = M.parse(passo.mano), vero = M.completa(pm.nascoste, opzioni(reg, pm.combinazioni.length));
      wrap.append(vediMano(passo.mano));
      const si = btn('Sì, è completa', () => risp(true), 'alt opz'), no = btn('No, manca qualcosa', () => risp(false), 'alt opz');
      function risp(v) {
        const ok = v === vero;
        (v ? si : no).classList.add(ok ? 'giusta' : 'sbagliata');
        if (!ok) (vero ? si : no).classList.add('giusta');
        chiudi(v === vero ? 2 : 0, v === vero ? 'Giusto' : 'Non è così');
      }
      disabilita.push(si, no);
      wrap.append(h('div', { class: 'opzioni' }, si, no));
    } else if (T_ === 'punti') {
      const posto = MJ.calcolo.ventoDi(passo.posto), giro = MJ.calcolo.ventoDi(passo.giro);
      wrap.append(vediMano(passo.mano, { vincente: passo.vincente, fiori: passo.fiori }));
      const cond = [];
      cond.push(`Sei ${VENTI[posto]}`, `Giro di ${VENTI[giro]}`, passo.modo === 'pesca' ? 'Vinci pescando' : 'Vinci sullo scarto');
      (passo.condizioni || []).forEach(c => cond.push(c.charAt(0).toUpperCase() + c.slice(1)));
      wrap.append(chips(cond));
      if (passo.dora && passo.dora.length) wrap.append(h('div', { class: 'dora-v' }, h('span', {}, 'Indicatore del dora'), ...passo.dora.map(d => UI.tessera(d))));
      const giusta = passo.risposta;
      const lista = h('div', { class: 'opzioni numeri' });
      passo.opzioni.forEach(v => {
        const b = btn(num(v), () => {
          lista.querySelectorAll('.btn').forEach(x => { if (+x.dataset.v === giusta) x.classList.add('giusta'); });
          if (v !== giusta) b.classList.add('sbagliata');
          const calc = MJ.calcolo.valuta(MJ.calcolo.specDaPasso(reg, passo));
          const conto = contoPunti(calc);
          chiudi(v === giusta ? 2 : 0, v === giusta ? 'Giusto' : `Non è ${num(v)}`, conto, passo.spiegazione);
        }, 'alt opz', { 'data-v': v });
        disabilita.push(b); lista.append(b);
      });
      wrap.append(lista);
    } else if (T_ === 'scelta') {
      if (passo.mano) wrap.append(vediMano(passo.mano));
      if (passo.tessere) wrap.append(h('div', { class: 'riga-tessere' }, ...UI.analizza(passo.tessere).map(c => UI.tessera(c))));
      if (passo.scarti) wrap.append(h('div', { class: 'scarti-v' }, h('span', {}, 'Scarti'), ...UI.analizza(passo.scarti).map(c => UI.tessera(c))));
      const lista = h('div', { class: 'opzioni testi' });
      passo.opzioni.forEach((o, i) => {
        const b = btn(o, () => {
          lista.querySelectorAll('.btn')[passo.risposta].classList.add('giusta');
          if (i !== passo.risposta) b.classList.add('sbagliata');
          chiudi(i === passo.risposta ? 2 : 0, i === passo.risposta ? 'Giusto' : 'Non è così');
        }, 'alt opz');
        disabilita.push(b); lista.append(b);
      });
      wrap.append(lista);
    } else {
      wrap.append(h('p', {}, 'Prova non riconosciuta.'));
    }
    if (bAiuto && !['scarta', 'attese'].includes(T_)) wrap.append(h('div', { class: 'azioni' }, bAiuto));
    if (aiuto) wrap.append(aiuto);
    wrap.append(esito);
    return wrap;
  }

  // il conto dei punti calcolato dal programma, come elenco voce per voce
  function contoPunti(calc) {
    if (!calc || !calc.voci || !calc.voci.length) return null;
    // il nome di ogni voce apre la sua scheda del prontuario (in una finestra: la partita resta dov'è)
    const nome = v => (MJ.prontuarioUI ? MJ.prontuarioUI.nomeVoce(calc.reg, v) : h('span', {}, v.nome));
    const rows = calc.voci.map(v => h('div', { class: 'riga' }, nome(v), h('span', {}, v.val)));
    const out = [h('div', { class: 'conto' }, ...rows, h('div', { class: 'riga tot' }, h('span', {}, 'Totale'), h('span', {}, calc.totale || '')))];
    if (calc.pagam && calc.pagam.length) out.push(h('p', { class: 'analisi' }, calc.pagam.join(' ')));
    return out;
  }

  return { prova, vediMano, tastiera, testo, elCombinazione, codiciCombinazione, contoPunti, opzioni, PROFILO, VENTI, chips };
})();
