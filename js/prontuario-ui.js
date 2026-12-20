// ===== Prontuario: elenco con ricerca e filtri, scheda di ogni voce, finestra sopra il gioco =====
// Indirizzi: #prontuario (elenco del regolamento scelto) e #prontuario/<id> (scheda, es. #prontuario/riichi:pinfu).
// I dati stanno in js/prontuario-*.js; la mano d'esempio si calcola con i moduli dei punti (MJ.prontuario.calcola).
window.MJ = window.MJ || {};
MJ.prontuarioUI = (function () {
  const P = () => MJ.prontuario;
  const VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];
  const filtri = {};   // per regolamento: { q, fam, freq }
  const CHIUSA = {
    chiusa: 'Solo chiusa',
    aperta: 'Anche aperta',
    meno1: 'Aperta: 1 han in meno',
    scoperta: 'Anche con combinazioni scoperte',
  };
  const nomeFam = (reg, f) => ((P().FAMIGLIE[reg] || []).find(x => x[0] === f) || [f, f])[1];
  const nomeFreq = f => (P().FREQ.find(x => x[0] === f) || [f, ''])[1];
  const link = id => '#prontuario/' + encodeURIComponent(id);

  // ---------------------------------------------------------------- pezzi
  // nell'elenco il valore corto (la parte fra parentesi resta nella scheda)
  function valoreTag(v) { return h('span', { class: 'pr-val' }, String(v.valore || '').split(' (')[0]); }

  function riga(v, aperta) {
    return h('a', { class: 'pr-riga' + (aperta ? ' aperta' : '') + (v.tipo === 'scheda' ? ' pr-rif' : ''), href: link(v.id), 'data-id': v.id, 'aria-current': aperta ? 'page' : null },
      h('span', { class: 'pr-nomi' }, h('span', { class: 'pr-nome' }, v.nome),
        h('span', { class: 'pr-orig' }, [v.orig, v.han].filter(Boolean).join(' · '))),
      v.tipo === 'scheda' ? h('span', { class: 'pr-val pr-val-rif', 'aria-hidden': 'true' }, '→') : valoreTag(v));
  }

  // le condizioni della mano d'esempio, in parole
  function condizioni(v) {
    const e = v.es, c = e.cond || {}, out = [];
    if (e.fioriVittoria) out.push('Vittoria immediata con i fiori');
    else out.push(e.modo === 'tsumo' ? 'Vince pescando (tsumo)' : 'Vince sullo scarto di un altro (ron)');
    if (v.reg !== 'mcr' || e.posto !== undefined) {
      const posto = e.posto === undefined ? 1 : e.posto;
      out.push(`Posto: ${VENTI[posto]}${posto === 0 ? ' (mazziere)' : ''}`);
      out.push(`Vento prevalente: ${VENTI[e.giro || 0]}`);
    }
    const nomi = {
      riichi: 'riichi dichiarato', doppioRiichi: 'doppio riichi', ippatsu: 'entro il primo giro dopo il riichi (ippatsu)',
      rimpiazzoKong: 'sulla tessera di rimpiazzo di un kong', rubaKong: 'sulla tessera aggiunta a un kong (kong rubato)',
      ultimaTessera: e.modo === 'tsumo' ? 'con l\'ultima tessera del muro' : 'sull\'ultimo scarto della mano',
      rimpiazzoFiore: 'sulla tessera di rimpiazzo di un fiore', kongConsecutivo: 'sul rimpiazzo di due kong di fila',
      tenhou: 'il mazziere vince con le tessere iniziali', chiihou: 'alla prima pescata, senza chiamate di nessuno', renhou: 'al primo giro, prima della propria prima pescata',
      cielo: 'il mazziere vince con le tessere iniziali', terra: 'sul primo scarto del mazziere', uomo: 'alla prima pescata, senza chiamate',
      ultimaCopia: 'la tessera vincente è l\'ultima copia (le altre tre sono già in vista)',
    };
    for (const k in c) if (c[k] && nomi[k]) out.push(nomi[k][0].toUpperCase() + nomi[k].slice(1));
    if (e.preset && e.preset !== 'online') out.push('Regolamento ' + ({ ema: 'europeo EMA', wrc: 'WRC' })[e.preset]);
    return out;
  }

  // la mano disegnata: tessere nascoste, tessera vincente staccata, combinazioni chiamate, fiori; indicatori dei dora
  function manoDisegnata(v) {
    const e = v.es, T = MJ.tessere, M = MJ.mano, UI = MJ.ui;
    const wrap = h('div', { class: 'pr-mano' });
    if (e.fioriVittoria) {
      wrap.append(h('div', { class: 'pr-gruppo' }, h('span', { class: 'pr-et' }, 'Fiori e stagioni'), h('span', { class: 'riga-tessere' }, ...e.fiori.map(f => UI.tessera(f)))));
      return wrap;
    }
    const pm = P().leggiMano(e), cnt = new Int8Array(pm.nascoste), w = T.id(e.vince);
    cnt[w]--;
    const ids = T.daContatori(cnt);
    wrap.append(h('div', { class: 'pr-gruppo pr-nasc' }, h('span', { class: 'pr-et' }, pm.combinazioni.length ? 'In mano' : 'La mano'),
      h('span', { class: 'riga-tessere' }, ...ids.map(id => UI.tessera(T.str(id))))));
    wrap.append(h('div', { class: 'pr-gruppo pr-vince' }, h('span', { class: 'pr-et' }, e.modo === 'tsumo' ? 'Pescata' : 'Scartata'),
      h('span', { class: 'riga-tessere' }, UI.tessera(e.vince, { cls: 'vince' }))));
    pm.combinazioni.forEach(m => {
      const et = m.tipo === 'kong' ? (m.stato === 'nascosto' ? 'Kong nascosto' : 'Kong scoperto') : (m.tipo === 'chow' ? 'Chiamata' : 'Chiamato');
      wrap.append(h('div', { class: 'pr-gruppo pr-comb' }, h('span', { class: 'pr-et' }, et), MJ.comp.elCombinazione(m)));
    });
    if (e.fiori && e.fiori.length) wrap.append(h('div', { class: 'pr-gruppo' }, h('span', { class: 'pr-et' }, 'Fiori'), h('span', { class: 'riga-tessere' }, ...e.fiori.map(f => UI.tessera(f)))));
    const ind = (lista, nome) => lista && lista.length ? h('div', { class: 'pr-gruppo pr-ind' }, h('span', { class: 'pr-et' }, nome), h('span', { class: 'riga-tessere' }, ...lista.map(c => UI.tessera(c)))) : null;
    [ind(e.dora, (e.dora || []).length > 1 ? 'Indicatori dei dora' : 'Indicatore del dora'), ind(e.ura, 'Indicatore dell\'ura-dora')].forEach(x => { if (x) wrap.append(x); });
    if (e.rossi) wrap.append(h('div', { class: 'pr-gruppo' }, h('span', { class: 'pr-et' }, 'Cinque rossi'), h('span', { class: 'pr-nota-t' }, `${e.rossi} dei cinque in mano è rosso`)));
    return wrap;
  }

  // il conto del programma, con la voce illustrata in evidenza e le altre voci che portano alla loro scheda
  function conto(v, out, inDialogo) {
    const righe = out.voci.map(x => {
      const id = x.chiave ? (P().daChiave(v.reg, x.chiave) || P().daChiave(v.reg, String(x.chiave).replace('@2', ''))) : null;
      const questa = id === v.id || (v.motore && [].concat(v.motore).indexOf(x.chiave) >= 0);
      const nome = id && !questa && !inDialogo ? h('a', { href: link(id) }, x.nome) : h('span', {}, x.nome);
      return h('div', { class: 'riga' + (questa ? ' pr-questa' : '') }, nome, h('span', {}, x.val));
    });
    const limite = [].concat(v.motore || []).some(k => /^limite:/.test(k));
    return h('div', { class: 'conto pr-conto' }, ...righe, h('div', { class: 'riga tot' + (limite ? ' pr-questa' : '') }, h('span', {}, 'Totale'), h('span', { class: 'pr-totale' }, out.totale || '')));
  }

  function esempio(v) {
    if (!v.es) return null;
    const out = P().calcola(v);
    const kids = [tag('Esempio', out.ok ? out.totale : 'da controllare'),
      h('p', { class: 'chips pr-cond' }, ...condizioni(v).map(x => h('span', {}, x))),
      manoDisegnata(v)];
    if (v.es.testo) kids.push(h('p', { class: 'pr-spiega' }, v.es.testo));
    if (!out.ok) kids.push(h('p', { class: 'feedback bad' }, out.motivo || 'Il programma non riconosce la mano.'));
    else {
      kids.push(h('p', { class: 'etichetta' }, 'Il conto del programma'), conto(v, out));
      if (out.dettaglio && out.dettaglio.length) kids.push(h('details', { class: 'dett' }, h('summary', {}, out.dettaglioTitolo || 'Dettaglio'),
        h('div', { class: 'conto' }, ...out.dettaglio.map(x => h('div', { class: 'riga' }, h('span', {}, x.nome), h('span', {}, x.val))))));
      if (out.pagam && out.pagam.length) kids.push(h('p', { class: 'etichetta' }, 'Chi paga'), ...out.pagam.map(x => h('p', { class: 'pr-pag' }, MJ.calcolo.acc(x))));
    }
    return { el: blocco('ESEMPIO', ...kids), out };
  }

  // parti di una scheda di riferimento: testo, tabella, esempio calcolato, tabelle generate dai moduli
  function parte(x, v) {
    if (x.p) return h('p', {}, x.p);
    if (x.h) return h('h3', { class: 'pr-h3' }, x.h);
    if (x.elenco) return h('ul', { class: 'elenco' }, ...x.elenco.map(t => h('li', {}, t)));
    if (x.tabella) return tabella(x.tabella);
    if (x.gen) return tabella(TABELLE[x.gen]());
    if (x.es) { const vv = Object.assign({ reg: v.reg, id: v.id + '#' + (x.titolo || ''), motore: x.motore }, { es: x.es }); const e = esempio(vv); return h('div', { class: 'pr-es-rif' }, x.titolo ? h('h3', { class: 'pr-h3' }, x.titolo) : null, ...[...e.el.querySelector('.blocco-c').childNodes].slice(1)); }
    return null;
  }
  function tabella(t) {
    return h('div', { class: 'pr-tab-wrap' }, h('table', { class: 'pr-tab' },
      t.titolo ? h('caption', {}, t.titolo) : null,
      h('thead', {}, h('tr', {}, ...t.intest.map(c => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, ...t.righe.map(r => h('tr', {}, ...r.map((c, i) => i === 0 ? h('th', { scope: 'row' }, c) : h('td', {}, c)))))));
  }
  const num = n => MJ.calcolo.num(n);
  const TABELLE = {
    // riichi: punti per han e fu (dal modulo: MJ.punti.riichi.tabellaPunti)
    riichiNonMazziere: () => tabPunti(false), riichiMazziere: () => tabPunti(true),
    riichiLimiti: () => {
      const L = MJ.punti.riichi.tabellaPunti('online').limiti, han = { mangan: '5 (o meno, se i punti base superano 2.000)', haneman: '6-7', baiman: '8-10', sanbaiman: '11-12', yakuman: '13 o più (contato) o uno yakuman' };
      return { intest: ['Limite', 'Han', 'Ron', 'Tsumo', 'Ron mazziere', 'Tsumo mazziere'], righe: L.map(l => [l.nome[0].toUpperCase() + l.nome.slice(1), han[l.nome], num(l.nonMazziere.ron), `${num(l.nonMazziere.tsumoMazziere)} / ${num(l.nonMazziere.tsumoAltri)}`, num(l.mazziere.ron), `${num(l.mazziere.tsumo)} a testa`]) };
    },
    // Hong Kong: faan -> valore in tabella e pagamenti (dal modulo: MJ.punti.hongkong.valore)
    hkValori: () => {
      const HK = MJ.punti.hongkong, o = HK.opzioni('casa'), righe = [];
      for (let f = 3; f <= 10; f++) { const V = HK.valore(f, o); righe.push([String(f), num(V), num(V), `${num(V / 2)} a testa`, num(V * 1.5)]); }
      return { intest: ['Faan', 'Valore', 'Su scarto: paga chi scarta', 'Pescando: paga ognuno', 'Pescando: incassi'], righe };
    },
  };
  function tabPunti(mazz) {
    const t = MJ.punti.riichi.tabellaPunti('online'), fus = t.fu;
    return {
      titolo: mazz ? 'Vince il mazziere: ron · tsumo (ognuno paga)' : 'Vince un altro: ron · tsumo (mazziere / gli altri due)',
      intest: ['Fu', '1 han', '2 han', '3 han', '4 han'],
      righe: fus.map((fu, i) => [String(fu), ...t.righe.map(r => {
        const c = r[i];
        if (!c) return '—';
        const p = mazz ? c.mazziere : c.nonMazziere;
        const ron = p.ron === null ? '—' : num(p.ron);
        const ts = mazz ? (p.tsumo === null ? '—' : num(p.tsumo)) : (p.tsumoMazziere === null ? '—' : `${num(p.tsumoMazziere)}/${num(p.tsumoAltri)}`);
        return `${ron} · ${ts}`;
      })]),
    };
  }

  // ---------------------------------------------------------------- scheda di una voce
  function scheda(v, inDialogo) {
    const frag = [];
    const kicker = `${P().NOMI_REG[v.reg]} · ${nomeFam(v.reg, v.fam)}`;
    frag.push(h('header', { class: 'pagina pr-testa' }, h('p', { class: 'kicker' }, kicker), h(inDialogo ? 'h2' : 'h1', {}, v.nome),
      h('p', { class: 'pr-originale' }, v.orig ? h('span', {}, v.orig) : null, v.han ? h('span', { class: 'pr-han', lang: v.reg === 'riichi' ? 'ja' : 'zh' }, v.han) : null, v.altri ? h('span', { class: 'pr-altri' }, v.altri) : null)));
    if (v.tipo === 'scheda') {
      frag.push(blocco('REGOLE', ...(v.parti || []).map(x => parte(x, v)).filter(Boolean)));
      return frag;
    }
    const fatti = [['Valore', v.valore]];
    if (v.chiusa) fatti.push(['Mano', CHIUSA[v.chiusa] || v.chiusa]);
    if (v.freq) fatti.push(['Quanto capita', nomeFreq(v.freq)]);
    const kids = [tag('La voce', nomeFam(v.reg, v.fam)),
      h('dl', { class: 'pr-fatti' }, ...fatti.map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', {}, x)))),
      ...String(v.testo || '').split(/\n\n+/).map(t => h('p', {}, t))];
    if (v.non && v.non.length) {
      kids.push(h('p', { class: 'etichetta' }, 'Non si somma con'), h('p', { class: 'pr-non' }, ...v.non.map(s => {
        const x = P().voce(v.reg + ':' + s);
        return x ? (inDialogo ? h('span', {}, x.nome) : h('a', { href: link(x.id) }, x.nome)) : h('span', {}, s);
      })));
    }
    if (v.nota) kids.push(h('p', { class: 'pr-nota' }, v.nota));
    if (v.predef === false) kids.push(h('p', { class: 'pr-nota pr-spenta' }, 'Nel regolamento dell\'app questa voce è spenta: l\'esempio usa la variante che la accende.'));
    frag.push(blocco('VOCE', ...kids));
    const e = esempio(v);
    if (e) frag.push(e.el);
    return frag;
  }

  // ---------------------------------------------------------------- elenco
  function elenco(reg, aperto, onVai) {
    const F = filtri[reg] = filtri[reg] || { q: '', fam: '', freq: '' };
    const lista = h('div', { class: 'pr-lista' });
    const conta = h('span', { class: 'tag-b' });
    function disegna() {
      lista.innerHTML = '';
      const trovate = P().cerca(reg, F.q, F.fam, F.freq);
      conta.textContent = trovate.length === P().di(reg).length ? `${trovate.length} voci` : `${trovate.length} di ${P().di(reg).length}`;
      if (!trovate.length) { lista.append(h('p', { class: 'dim pr-vuoto' }, 'Nessuna voce con questo nome. Prova con il nome originale o con un pezzo di parola.')); return; }
      for (const [f, nome] of P().FAMIGLIE[reg]) {
        const qui = trovate.filter(v => v.fam === f);
        if (!qui.length) continue;
        lista.append(h('section', { class: 'pr-fam' }, h('h2', { class: 'pr-fam-t' }, h('span', {}, nome), h('span', { class: 'pr-fam-n' }, String(qui.length))),
          ...qui.map(v => riga(v, v.id === aperto))));
      }
    }
    const campo = h('input', { type: 'search', id: 'pr-q', placeholder: 'Cerca: pinfu, tutti tris, 清一色…', value: F.q, autocomplete: 'off', spellcheck: 'false',
      oninput: e => { F.q = e.target.value; disegna(); } });
    const chip = (lista0, chiave, tutte) => h('div', { class: 'pr-chip', role: 'group' },
      ...[['', tutte]].concat(lista0).map(([id, nome]) => h('button', { type: 'button', class: 'pr-c' + (F[chiave] === id ? ' on' : ''), 'aria-pressed': String(F[chiave] === id),
        onclick: ev => { F[chiave] = id; ev.target.parentNode.querySelectorAll('.pr-c').forEach(b => { const on = b === ev.target; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); disegna(); } }, nome)));
    disegna();
    return h('div', { class: 'pr-elenco' },
      blocco('CERCA', (() => { const t = tag('Cerca'); t.append(conta); return t; })(), h('label', { class: 'sr-only', for: 'pr-q' }, 'Cerca una voce'), campo,
        h('p', { class: 'etichetta' }, 'Famiglia'), chip(P().FAMIGLIE[reg].map(x => [x[0], x[1]]), 'fam', 'Tutte'),
        h('p', { class: 'etichetta' }, 'Quanto capita'), chip(P().FREQ, 'freq', 'Tutte')),
      blocco('VOCI', lista));
  }

  // ---------------------------------------------------------------- la schermata
  function vista(view, id) {
    const reg = Store.data.regola || 'riichi', R = regolaAttuale();
    const tutte = P().di(reg), comb = tutte.filter(x => x.tipo !== 'scheda').length;
    // 'primo' e 'regole': la prima combinazione e la prima scheda del regolamento (servono al collaudo e ai link generici)
    if (id === 'primo') id = (tutte.find(x => x.tipo !== 'scheda') || {}).id;
    else if (id === 'regole') id = (tutte.find(x => x.tipo === 'scheda') || {}).id;
    const v = id ? P().voce(id) : null;
    view.classList.toggle('pr-con-scheda', !!v);
    const lato = h('div', { class: 'pr-lato' },
      intestazione(R.nome, 'Prontuario', `Tutte le ${comb} combinazioni che danno punti nel ${reg === 'riichi' ? 'riichi giapponese' : reg === 'hk' ? 'mahjong di Hong Kong' : 'mahjong cinese ufficiale'}, con le tabelle dei punti. Per ognuna una mano d'esempio calcolata dal programma.`),
      elenco(reg, v && v.id));
    const destra = h('div', { class: 'pr-destra' });
    if (v) {
      destra.append(...scheda(v));
      const fra = P().di(v.reg), i = fra.indexOf(v);
      const prev = fra[i - 1], next = fra[i + 1];
      destra.append(h('nav', { class: 'pr-scorri', 'aria-label': 'Altre voci' },
        prev ? h('a', { href: link(prev.id), class: 'btn alt' }, '← ' + prev.nome) : h('span'),
        next ? h('a', { href: link(next.id), class: 'btn alt' }, next.nome + ' →') : h('span')),
        h('nav', { class: 'piede', 'aria-label': 'Torna' }, h('a', { href: '#prontuario' }, 'Tutto il prontuario'), h('a', { href: '#lezioni' }, 'Lezioni')));
      if (v.reg !== reg) destra.prepend(h('p', { class: 'pr-altro-reg' }, `Questa voce è del regolamento ${P().NOMI_REG[v.reg]}.`));
    } else {
      const primi = tutte.filter(x => x.tipo === 'scheda');
      destra.append(blocco('INIZIA', tag('Da dove cominciare', R.nome), h('p', {}, 'Scegli una voce a sinistra, oppure parti dalle tabelle:'),
        h('div', { class: 'pr-inizio' }, ...primi.map(x => h('a', { href: link(x.id), class: 'btn alt' }, x.nome)))));
    }
    view.append(lato, destra, piede());
    if (v) requestAnimationFrame(() => { const a = view.querySelector('.pr-riga.aperta'); if (a && window.innerWidth >= 1024) a.scrollIntoView({ block: 'center' }); });
  }

  // ---------------------------------------------------------------- finestra sopra il gioco o il contapunti
  function apri(id) {
    const v = P().voce(id);
    if (!v) return;
    let d = document.getElementById('pr-dialogo');
    if (d) d.remove();
    d = h('dialog', { id: 'pr-dialogo', class: 'pr-dialogo', 'aria-label': v.nome });
    const chiudi = h('button', { type: 'button', class: 'btn alt pr-chiudi', onclick: () => d.close() }, 'Chiudi');
    d.append(h('div', { class: 'pr-dialogo-c view' }, h('div', { class: 'pr-dialogo-testa' }, chiudi, h('a', { href: link(v.id), class: 'btn alt', onclick: () => d.close() }, 'Apri nel prontuario')), ...scheda(v, true)));
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', ev => { if (ev.target === d) d.close(); });
    document.body.append(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  // il nome di una voce del conto dei punti come link al prontuario (contoPunti in prove-ui.js)
  function nomeVoce(reg, x) {
    if (!reg || !x.chiave || !P()) return h('span', {}, x.nome);
    const id = P().daChiave(reg, x.chiave) || P().daChiave(reg, String(x.chiave).replace('@2', ''));
    if (!id) return h('span', {}, x.nome);
    return h('button', { type: 'button', class: 'pr-link', title: 'Apri nel prontuario', onclick: () => apri(id) }, x.nome);
  }

  return { vista, scheda, elenco, apri, nomeVoce, calcolaEsempio: v => P().calcola(v), condizioni };
})();
function vistaProntuario(view, id) { MJ.prontuarioUI.vista(view, id); }
