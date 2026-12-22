// ===== Navigazione, testata, divisa =====
const VISTE = {
  home: vistaHome, oggi: vistaOggi, lezioni: vistaLezioni, gioca: vistaGioca, contapunti: vistaContapunti,
  sfida: vistaSfida, progressi: vistaProgressi, impostazioni: vistaImpostazioni, catalogo: vistaCatalogo, prontuario: vistaProntuario,
  benvenuto: vistaBenvenuto,   // fuori dal menu: ci si arriva dal codice sul biglietto
};
// la voce Prontuario c'è solo nella barra laterale del computer: sul telefono si apre da Lezioni
const NAV = [['oggi', 'Oggi', 'i-oggi'], ['lezioni', 'Lezioni', 'i-lezioni'], ['prontuario', 'Prontuario', 'i-prontuario', 'lato'], ['gioca', 'Gioca', 'i-gioca'], ['contapunti', 'Contapunti', 'i-punti']];
const NAV_ALTRE = [['catalogo', 'Esercizi'], ['sfida', 'Sfida'], ['progressi', 'Progressi'], ['impostazioni', 'Impostazioni']];
const GS = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'], MS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

// le schermate che hanno senso solo con un regolamento scelto: senza, si torna alla home
const VISTE_CON_REGOLA = ['oggi', 'lezioni', 'gioca', 'contapunti', 'catalogo', 'prontuario'];

function go(route) { if (location.hash.slice(1) === route) render(); else location.hash = route; }

// La divisa (grafica) segue il regolamento scelto; i regolamenti senza divisa propria vestono Lacca; la home veste la sala da gioco (feltro verde, legno, giallo)
function divisaAttuale(id) {
  if (id === 'home') return DIVISA_HOME;
  if (id === 'benvenuto') return DIVISA_COMUNE;   // il benvenuto resta in Lacca (rosso, nero, bianco)
  const R = REGOLE[Store.data.regola];
  return R ? R.divisa : DIVISA_COMUNE;
}
function applicaDivisa(id) {
  const dv = divisaAttuale(id);
  document.body.dataset.divisa = dv;
  const tc = $('meta[name="theme-color"]');
  if (tc) tc.content = ({ riichi: '#3d1d0c', hk: '#07060e', cinese: '#d4001a' })[dv];
}
function cambiaRegola(id) {
  Store.data.regola = id; Store.save();
  render();
}

function costruisciTestata() {
  const t = $('#testata'); t.innerHTML = '';
  const d = new Date(), R = REGOLE[Store.data.regola];
  const serie = Store.streak();
  t.append(
    h('div', { class: 't-sx' },
      h('h1', { class: 'marchio' }, h('a', { href: '#home', 'aria-label': 'Majiang, la home' }, h('span', {}, 'MA'), h('span', {}, 'JIANG'))),
      h('p', { class: 't-data' },
        h('span', { class: 'gl' }, GIORNI[d.getDay()]),
        h('span', { class: 'dn' }, `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`),
        h('span', { class: 'gs' }, GS[d.getDay()]), h('span', { class: 'ms' }, MS[d.getMonth()]), h('span', { class: 'nn' }, String(d.getDate())),
        serie ? h('span', { class: 'serie' }, plural(serie, 'giorno', 'giorni') + ' di fila') : null)),
    h('div', { class: 't-han', 'aria-hidden': 'true' }, R && !document.body.classList.contains('home') ? R.hanInsegna : '麻將'));
}
function costruisciRegole() {
  const r = $('#regole'); r.innerHTML = '';
  for (const id of ORDINE_REGOLE) {
    const R = REGOLE[id], on = Store.data.regola === id;
    r.append(h('button', { class: 'regola' + (on ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(on), 'data-r': id, onclick: () => cambiaRegola(id) },
      h('b', { 'aria-hidden': 'true' }, R.han), h('span', {}, R.nome)));
  }
}
function costruisciBarra() {
  const b = $('#barra'); b.innerHTML = '';
  for (const [id, label, ic, cls] of NAV) {
    const a = h('a', { href: '#' + id, 'data-v': id, class: cls || null });
    const sv = document.createElementNS(SVGNS, 'svg'); sv.setAttribute('aria-hidden', 'true');
    sv.innerHTML = `<use href="#${ic}"/>`;
    a.append(sv, h('span', {}, label));
    b.append(a);
  }
  // sul computer la barra è laterale e porta anche le altre schermate (sul telefono stanno in fondo alle pagine)
  for (const [id, label] of NAV_ALTRE) b.append(h('a', { href: '#' + id, 'data-v': id, class: 'sec' }, label));
}
function setNav(id) { const tel = window.innerWidth < 1024; $$('#barra a').forEach(a => { const on = a.dataset.v === id || (tel && id === 'prontuario' && a.dataset.v === 'lezioni'); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
function refreshChrome() {
  if (!$('#testata')) return;
  costruisciTestata();
}

function render() {
  const [id0, ...args] = (location.hash.slice(1) || '').split('/');
  // senza indirizzo (o con #scegli, il vecchio indirizzo della scelta) si apre la home
  let id = VISTE[id0] ? id0 : 'home';
  // senza regolamento le schermate che ne hanno bisogno rimandano alla home
  if (!Store.data.regola && VISTE_CON_REGOLA.includes(id)) id = 'home';
  if (id0 && location.hash.slice(1) !== id && (!VISTE[id0] || id === 'home')) history.replaceState(null, '', '#' + id);
  applicaDivisa(id);
  document.body.classList.toggle('home', id === 'home');
  document.body.classList.toggle('benvenuto', id === 'benvenuto');
  document.body.classList.toggle('home-nuova', id === 'home' && !Store.data.regola);
  document.body.classList.remove('in-gioco');
  if (window.MJ_giocoStop) window.MJ_giocoStop();   // chi stava giocando esce dalla partita (resta salvata)
  document.body.dataset.vista = id;
  costruisciTestata(); costruisciRegole();
  const main = $('#main'); main.innerHTML = '';
  const view = h('div', { class: 'view view-' + id });
  main.append(view);
  setNav(id === 'home' ? '' : id);
  VISTE[id](view, ...args.map(decodeURIComponent));
  suInizio();
}

function boot() {
  Store.init(); Sync.load();
  MJ.ui.monta();
  costruisciBarra();
  // online: si scaricano i progressi all'avvio e ogni volta che l'app torna in primo piano.
  // La schermata si rifà solo se serve (ridisegnaDopoPull); se il regolamento è lo stesso si resta dove si era.
  if (Sync.on) {
    const aggiorna = avvio => Sync.logged && Sync.pull().then(r => {
      if (!r || !r.cambiati || !ridisegnaDopoPull(location.hash, r.regolaCambiata, avvio)) return refreshChrome();
      const m = $('#main'), y = window.scrollY, ym = m.scrollTop;
      render();
      if (!r.regolaCambiata) { window.scrollTo(0, y); m.scrollTop = ym; }
    });
    aggiorna(true);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') aggiorna(false); });
  }
  window.addEventListener('hashchange', render);
  render();
  // in locale il service worker si attiva solo con ?sw (altrimenti ogni modifica arriva in ritardo)
  // e non quando la pagina è mostrata dentro un'altra pagina (anteprime, collaudo)
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  let framed = true; try { framed = window.self !== window.top; } catch (e) { }
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !framed && (!local || location.search.includes('sw'))) {
    const hadController = !!navigator.serviceWorker.controller;
    // quando arriva una versione nuova, la pagina si ricarica da sola una volta, ma non a metà di una prova
    // (la risposta non ancora confermata andrebbe persa) né mentre si scrive in un campo
    let reloaded = false;
    const occupato = () => !!document.querySelector('.prova') || !!(document.activeElement && document.activeElement.matches('input, textarea'));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      if (occupato()) toast('C\'è una versione nuova: si aggiorna appena hai finito qui.');
      appenaLibero(occupato, () => location.reload());
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
  }
}
boot();
