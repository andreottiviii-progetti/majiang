// ===== Schermate =====
// Ogni schermata è una funzione vista(view, ...argomenti) che riempie l'elemento <div class="view">.
// Gli stessi elementi (blocco, tag, mano, btn...) vestono tre divise diverse: lo stile sta in css/app.css.

const LEZIONI_PREVISTE = 12;   // solo se lezioni-ui.js manca: il numero vero viene da LEZ.percorso

// Un blocco della pagina: etichetta (in Lacca diventa la colonna verticale numerata) e contenuto
function blocco(etichetta, ...kids) {
  return h('section', { class: 'blocco', 'data-n': etichetta }, h('div', { class: 'blocco-c' }, ...kids));
}
// La riga che dice che cosa è il blocco: a sinistra il nome, a destra un dettaglio (es. 1 / 3)
function tag(a, b) { return h('div', { class: 'tag' }, h('span', { class: 'tag-a' }, a), b ? h('span', { class: 'tag-b' }, b) : null); }
function intestazione(kicker, titolo, lede) {
  return h('header', { class: 'pagina' }, kicker ? h('p', { class: 'kicker' }, kicker) : null, h('h1', {}, titolo), lede ? h('p', { class: 'lede' }, lede) : null);
}
function esempio(codici) { return h('div', { class: 'riga-tessere' }, ...codici.map(c => MJ.ui.tessera(c))); }
const regolaAttuale = () => REGOLE[Store.data.regola] || REGOLE.riichi;
function piede() {
  return h('nav', { class: 'piede altre', 'aria-label': 'Altre schermate' },
    ...[['catalogo', 'Esercizi'], ['sfida', 'Sfida'], ['progressi', 'Progressi'], ['impostazioni', 'Impostazioni']].map(([id, t]) => h('a', { href: '#' + id, 'data-v': id }, t)));
}

// ---------- Sfida della settimana ----------
function vistaSfida(view) {
  const d = Store.data, riv = d.rival, ws = weekStart();
  const mine = Store.perleWeek(d.days, ws), theirs = riv ? Store.perleWeek(riv.d, ws) : 0;
  const me = d.name || 'Tu', her = riv ? riv.n : 'Avversario';
  view.append(intestazione(weekLabel(ws), 'La sfida', 'Chi si allena di più in settimana, da lunedì a domenica.'));
  const noRival = Sync.logged ? 'non è ancora entrata' : conPassword() ? 'entra per vederle' : 'manca il suo codice';
  view.append(blocco('SFIDA', h('div', { class: 'punteggio' },
    h('div', { class: 'lato' }, h('span', { class: 'chi' }, me), h('span', { class: 'enorme' }, String(mine)), h('span', { class: 'sotto' }, `perle · serie ${plural(Store.streak(), 'giorno', 'giorni')}`)),
    h('span', { class: 'contro' }, 'contro'),
    h('div', { class: 'lato' }, h('span', { class: 'chi' }, her), h('span', { class: 'enorme' }, riv ? String(theirs) : '·'), h('span', { class: 'sotto' }, riv ? `perle · serie ${plural(riv.s || 0, 'giorno', 'giorni')}` : noRival)))));
  if (riv) {
    const at = riv.at ? `${shortDate(dayKey(new Date(riv.at)))} alle ${new Date(riv.at).toTimeString().slice(0, 5)}` : '';
    view.append(blocco('STATO', h('p', {}, mine === theirs ? 'Siete pari.' : `${mine > theirs ? me : her} è avanti di ${Math.abs(mine - theirs)} perle.`),
      h('p', { class: 'dim' }, riv.online ? `Perle di ${her} aggiornate da sole (ultima volta: ${at}).` : `Perle di ${her} aggiornate il ${at}, dal suo codice.`)));
  }
  view.append(blocco('PERLE', h('h2', {}, 'Come funzionano le perle'), h('ul', { class: 'elenco' },
    h('li', {}, h('b', {}, 'Si guadagnano'), ' negli esercizi di Oggi: due perle per la scelta migliore, una per una scelta buona.'),
    h('li', {}, h('b', {}, `${CONFIG.perleFilo} perle in un giorno`), ' chiudono il filo di oggi. I giorni di fila con il filo chiuso sono la ', h('b', {}, 'serie'), '.'),
    h('li', {}, h('b', {}, 'La sfida'), ' confronta le perle della settimana, da lunedì a domenica.'))));
  if (conPassword() && !Sync.logged) view.append(blocco('ACCOUNT', accountCard()));
  if (!Sync.logged) {
    const code = Store.makeCode();
    const ta = h('textarea', { class: 'code', readonly: true, rows: 3, 'aria-label': 'Il tuo codice' }, code);
    const paste = h('textarea', { class: 'code', rows: 3, placeholder: 'Incolla qui il codice ricevuto (comincia con MJ1-)', 'aria-label': 'Codice ricevuto' });
    const msg = h('p', { class: 'feedback', 'aria-live': 'polite' });
    const share = async () => {
      const text = `Le mie perle di Majiang. Incolla questo codice nella Sfida: ${code}`;
      try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); msg.className = 'feedback good'; msg.textContent = 'Copiato: incollalo in un messaggio.'; } catch (e) { ta.select(); msg.textContent = 'Seleziona il codice e copialo.'; }
    };
    view.append(blocco('CODICE', h('h2', {}, 'Le perle a mano'),
      h('p', { class: 'dim' }, 'Ogni telefono conta le sue perle. Per confrontarle vi mandate un codice: è solo un riassunto delle ultime settimane.'),
      h('ol', { class: 'elenco' },
        h('li', {}, 'Tocca ', h('b', {}, 'Manda le tue perle'), ' e mandalo a chi gioca con te.'),
        h('li', {}, 'L\'altro fa lo stesso e ti manda il suo.'),
        h('li', {}, 'Incolla il suo codice nel riquadro e tocca ', h('b', {}, 'Aggiorna la sfida'), '.')),
      h('p', { class: 'etichetta' }, 'Il tuo codice'), ta, h('div', { class: 'azioni' }, btn('Manda le tue perle', share, 'primary')),
      h('p', { class: 'etichetta' }, riv ? `Il codice di ${riv.n}` : 'Il codice dell\'altro'), paste,
      h('div', { class: 'azioni' }, btn('Aggiorna la sfida', () => {
        try { const p = Store.importCode(paste.value); msg.className = 'feedback good'; msg.textContent = `Fatto: ${p.n}, ${p.t} perle in tutto.`; setTimeout(render, 900); }
        catch (e) { msg.className = 'feedback bad'; msg.textContent = e.message || 'Codice non valido.'; }
      }, 'alt')), msg));
  }
  view.append(piede());
}

// ---------- Progressi ----------
function vistaProgressi(view) {
  const d = Store.data;
  view.append(intestazione('Progressi', 'I tuoi progressi'));
  const k14 = []; for (let i = 13; i >= 0; i--) k14.push(addDays(today(), -i));
  const max = Math.max(CONFIG.perleFilo * 1.5, ...k14.map(k => d.days[k] || 0));
  view.append(blocco('PERLE', h('h2', {}, 'Perle degli ultimi 14 giorni'),
    h('div', { class: 'grafico', role: 'img', 'aria-label': 'Perle degli ultimi 14 giorni' },
      h('div', { class: 'meta', style: { bottom: (CONFIG.perleFilo / max * 100) + '%' } }, h('span', {}, 'filo')),
      ...k14.map(k => { const v = d.days[k] || 0; return h('div', { class: 'colonna', title: `${shortDate(k)}: ${v} perle` }, h('div', { class: 'barra-v' + (v >= CONFIG.perleFilo ? ' piena' : ''), style: { height: (v / max * 100) + '%' } }), h('span', {}, keyDate(k).getDate())); }))));
  const righe = [
    ['Perle in tutto', `${Store.perleTot()} (oggi ${Store.perleToday()}, questa settimana ${Store.perleWeek(d.days)})`],
    ['Serie', `${plural(Store.streak(), 'giorno', 'giorni')} di fila; la più lunga ${plural(Store.bestStreak(), 'giorno', 'giorni')}`],
  ];
  view.append(blocco('TOTALI', h('div', { class: 'tabella' }, ...righe.map(([k, v]) => h('div', { class: 'riga' }, h('span', { class: 'dim' }, k), h('span', {}, v))))));
  for (const id of ORDINE_REGOLE) {
    const R = REGOLE[id], D = d.reg[id];
    view.append(blocco(R.nome.toUpperCase(), h('h2', {}, R.nome),
      h('div', { class: 'tabella' },
        h('div', { class: 'riga' }, h('span', { class: 'dim' }, 'Esercizi'), h('span', {}, `${D.esercizi.giusti} giusti su ${D.esercizi.fatti}`)),
        h('div', { class: 'riga' }, h('span', { class: 'dim' }, 'Tessere note'), h('span', {}, `${Store.tessereNote(id)} su ${R.tessere}`)),
        typeof CAT !== 'undefined' && CAT.indice(id).items.length ? h('div', { class: 'riga' }, h('span', { class: 'dim' }, 'Catalogo'), h('span', {}, `${CAT.indice(id).items.filter(it => CAT.risolto(id, it.id)).length} risolti su ${MJ.calcolo.num(CAT.indice(id).items.length)}`)) : null,
        h('div', { class: 'riga' }, h('span', { class: 'dim' }, 'Lezioni'), h('span', {}, `${typeof LEZ !== 'undefined' ? LEZ.fatte(id) : Object.values(D.unita).filter(u => u.lezione).length} su ${typeof LEZ !== 'undefined' ? LEZ.percorso(id).length : LEZIONI_PREVISTE}`)),
        h('div', { class: 'riga' }, h('span', { class: 'dim' }, 'Partite col computer'), h('span', {}, `${D.partite.vinte} vinte su ${D.partite.giocate}`)))));
  }
  view.append(piede());
}

// ---------- Accesso online: password, poi chi sei ----------
function loginForm(onDone, suggest) {
  const box = h('div', { class: 'login' });
  const msg = h('p', { class: 'feedback', 'aria-live': 'polite' });
  const done = () => { toast(Sync.status === 'ok' ? 'Sei dentro: i progressi ora sono condivisi.' : 'Sei dentro, ma per ora non riesco a salvare online: guarda in Impostazioni.', 'gold'); (onDone || render)(); };
  function chooseStep(players, auto) {
    box.innerHTML = '';
    const nome = h('input', { type: 'text', value: (suggest && suggest()) || Store.data.name || '', placeholder: 'il tuo nome', autocomplete: 'given-name', maxlength: 24, 'aria-label': 'Il tuo nome' });
    const vai = async name => {
      msg.className = 'feedback info'; msg.textContent = 'Scarico i progressi…';
      try { await Sync.choose(name); msg.textContent = ''; done(); } catch (err) { msg.className = 'feedback bad'; msg.textContent = err.message; }
    };
    box.append(h('p', {}, h('b', {}, 'Chi sei?')),
      players.length ? h('div', { class: 'azioni' }, ...players.map(p => btn(p.name, () => vai(p.name), 'primary'))) : null,
      h('form', { class: 'riga-form', onsubmit: e => { e.preventDefault(); if (nome.value.trim()) vai(nome.value.trim()); } }, nome,
        h('button', { class: 'btn' + (players.length ? '' : ' primary'), type: 'submit' }, players.length ? 'Sono un altro' : 'Sono io')),
      players.length ? h('p', { class: 'dim small' }, 'Se è la prima volta che entri, scrivi il tuo nome. Se sei già entrato su un altro dispositivo, tocca il tuo nome.') : null, msg);
    if (auto) vai(auto);
  }
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'la password di Majiang', 'aria-label': 'Password', required: true });
  const sub = h('button', { class: 'btn primary', type: 'submit' }, 'Entra');
  box.append(h('form', { class: 'riga-form', onsubmit: async e => {
    e.preventDefault(); sub.disabled = true; msg.className = 'feedback info'; msg.textContent = 'Apro…';
    try { const players = await Sync.unlock(pw.value); msg.textContent = ''; chooseStep(players, suggest && suggest()); }
    catch (err) { msg.className = 'feedback bad'; msg.textContent = err.message; sub.disabled = false; }
  } }, pw, sub), msg);
  return box;
}
function accountCard() {
  if (!Sync.on) return null;
  const box = h('div', { class: 'account' });
  if (Sync.logged) {
    const t = Sync.lastSync ? new Date(Sync.lastSync).toTimeString().slice(0, 5) : null;
    const st = Sync.status === 'offline' ? 'Sei offline: i progressi restano qui e partono appena torna la rete.' : Sync.status === 'chiave' ? 'La chiave online non funziona più (forse è scaduta) o l\'archivio non si trova: va rifatta, vedi ONLINE.md.' : t ? `Progressi salvati online alle ${t}.` : 'Progressi online attivi.';
    box.append(h('h2', {}, 'Online'),
      h('p', {}, `Sei dentro come ${Sync.who}. Resti dentro su questo dispositivo finché non esci.`),
      h('p', { class: 'dim small' }, st),
      h('div', { class: 'azioni' }, btn('Aggiorna adesso', async () => { await Sync.pull(); render(); }, 'alt'), btn('Esci', () => esciDaQui('Uscire su questo dispositivo? I progressi restano salvati online; qui si riparte da zero.'), 'alt')));
  } else {
    box.append(h('h2', {}, 'Entra'), h('p', { class: 'dim' }, 'Con la password i progressi passano dal computer al telefono, e le perle di tutti e due arrivano da sole nella sfida. Si entra una volta sola per dispositivo.'), loginForm());
  }
  return box;
}

// Uscire dall'account: prima si salva online, poi il dispositivo torna vuoto
async function esciDaQui(domanda) {
  if (!confirm(domanda)) return;
  const r = await Sync.esci();
  if (!r.ok) {
    if (!confirm((r.offline ? 'Sei offline' : 'La chiave online non funziona') + ': gli ultimi progressi non sono ancora salvati online e uscendo si perdono. Uscire lo stesso?')) return;
    await Sync.esci({ forza: true });
  }
  go('home');
}

// La copia di sicurezza nell'app sulla Home dell'iPhone: il foglio "Condividi" (anche "Salva su File"),
// e se non c'è il testo da copiare
async function copiaSuIPhone(testo, nome, dove) {
  try {
    const file = new File([testo], nome, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  dove.replaceChildren(
    h('p', { class: 'dim' }, 'Tieni premuto sul testo, scegli "Seleziona tutto" e poi "Copia": incollalo in una nota e conservala.'),
    h('textarea', { class: 'code', readonly: true, rows: 6, 'aria-label': 'I tuoi progressi' }, testo));
}

// ---------- Impostazioni ----------
function vistaImpostazioni(view) {
  const d = Store.data;
  view.append(intestazione('Impostazioni', 'Impostazioni'));
  const name = h('input', { type: 'text', value: d.name, placeholder: 'Il tuo nome', autocomplete: 'given-name', maxlength: 24, 'aria-label': 'Il tuo nome' });
  name.addEventListener('change', () => { d.name = name.value.trim(); Store.save(); toast('Nome salvato.'); });
  const regole = h('div', { class: 'scelta-regola', role: 'radiogroup', 'aria-label': 'Regolamento' },
    ...ORDINE_REGOLE.map(id => h('button', { type: 'button', role: 'radio', class: 'btn alt' + (d.regola === id ? ' on' : ''), 'aria-checked': String(d.regola === id), onclick: () => cambiaRegola(id) }, REGOLE[id].nome)));
  view.append(blocco('PROFILO',
    h('label', { class: 'campo' }, h('span', {}, 'Come ti chiami'), name),
    h('div', { class: 'campo' }, h('span', {}, 'Regolamento'), regole)));
  const acc = accountCard();
  if (acc && conPassword()) view.append(blocco('ONLINE', acc));
  view.append(blocco('INSTALLA', h('h2', {}, 'Sul telefono come un\'app'),
    h('p', {}, 'Su iPhone: apri la pagina in Safari, tocca Condividi (il quadrato con la freccia) e poi Aggiungi alla schermata Home. Si apre a tutto schermo e funziona anche senza internet.'),
    h('p', { class: 'dim small' }, 'Attenzione: su iPhone l\'app sulla Home e Safari tengono progressi separati. Usa sempre l\'icona sulla Home.')));
  const msg = h('p', { class: 'feedback', 'aria-live': 'polite' });
  const fuoriCopia = h('div', {});
  const exp = () => {
    const testo = JSON.stringify(Store.data, null, 1), nome = `majiang-${(d.name || 'progressi').toLowerCase()}-${today()}.json`;
    // nell'app sulla Home dell'iPhone il collegamento a un file si apre senza tasto indietro: si passa da "Condividi"
    if (navigator.standalone) return copiaSuIPhone(testo, nome, fuoriCopia);
    const blob = new Blob([testo], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); a.remove();
  };
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', id: 'impFile', onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text()); if (!data || !data.days || !data.reg) throw new Error();
      if (!confirm('Sostituire i progressi di questo dispositivo con quelli del file?')) return;
      const nuovi = Object.assign(DEFAULT_DATA(), data); Store.fix(nuovi); Store.adotta(nuovi); Store.save(); msg.className = 'feedback good'; msg.textContent = 'Progressi caricati.';
    } catch (err) { msg.className = 'feedback bad'; msg.textContent = 'Il file non sembra un salvataggio di Majiang.'; }
  } });
  view.append(blocco('COPIA', h('h2', {}, 'Copia di sicurezza'),
    h('p', { class: 'dim' }, 'I progressi stanno solo su questo dispositivo. Per passarli dal computer al telefono (o viceversa) scarica il file e caricalo dall\'altra parte.'),
    h('div', { class: 'azioni' }, btn('Scarica i progressi', exp, 'alt'), h('label', { class: 'btn alt', for: 'impFile' }, 'Carica da file'), file), fuoriCopia, msg));
  view.append(blocco('ALTRO', h('div', { class: 'azioni' },
    btn('Torna alla home', () => go('home'), 'alt'),
    conPassword() ? btn('Schermata di benvenuto', () => go('benvenuto'), 'alt') : null,
    btn('Rifai gli esercizi di oggi', () => { if (d.daily) delete d.daily[d.regola]; Store.save(); go('oggi'); }, 'alt'),
    btn('Azzera tutto', () => {
      if (Sync.logged) return esciDaQui(`Sei dentro come ${Sync.who}: per azzerare questo dispositivo si esce anche dall'account. I progressi salvati online restano. Continuare?`);
      if (confirm('Cancellare tutti i progressi di questo dispositivo? Non si torna indietro.')) { Store.azzera(); go('home'); }
    }, 'alt pericolo'))));
  // sito neutro: a chi non è arrivato dal biglietto l'accesso resta chiuso in "Ho una password"
  if (acc && !conPassword()) view.append(blocco('PASSWORD', h('details', { class: 'codici' }, h('summary', {}, 'Ho una password'),
    h('p', { class: 'dim' }, 'Serve solo a chi l\'ha ricevuta. Senza, i progressi restano su questo dispositivo.'), loginForm())));
  view.append(piede());
}
