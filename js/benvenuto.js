// ===== Benvenuto (#benvenuto) =====
// La pagina a cui porta il codice sul biglietto: fuori dal menu, chi apre il sito in altro modo non la vede.
// Si scrive la password (la stessa dei progressi online) e compare il messaggio di dedica.json, che sta solo
// nel repository privato dei progressi: qui non c'è nessun testo personale. Senza dedica resta il benvenuto semplice.
const BENVENUTO = {
  titolo: 'Impara il mahjong',
  messaggio: 'Tre regolamenti, lezioni passo dopo passo, esercizi ogni giorno e una partita contro il computer.',
};

// "Ho una password" e il benvenuto si mostrano solo a chi è arrivato dal biglietto, è già dentro o usa l'app sulla Home
const conPassword = () => Sync.on && (Sync.logged || !!Store.data.seen.qr || !!navigator.standalone || matchMedia('(display-mode: standalone)').matches);

function vistaBenvenuto(view) {
  if (!Store.data.seen.qr) { Store.data.seen.qr = true; Store.save(true); }
  const chiedi = Sync.on && !Sync.logged;
  const titolo = h('h1', {}, BENVENUTO.titolo);
  const messaggio = h('p', { class: 'bv-msg' }, BENVENUTO.messaggio);
  const firma = h('p', { class: 'bv-firma', hidden: true });
  const foglio = h('section', { class: 'bv-foglio', 'aria-live': 'polite' }, titolo, messaggio, firma);

  // dentro: si cerca la dedica; intanto il foglio resta vuoto, per non far lampeggiare il testo semplice
  if (Sync.logged) {
    foglio.classList.add('attesa');
    Sync.dedica().then(D => {
      if (D && (D.titolo || D.messaggio)) {
        titolo.textContent = D.titolo || BENVENUTO.titolo;
        messaggio.textContent = D.messaggio || '';
        firma.textContent = D.firma || ''; firma.hidden = !D.firma;
        foglio.classList.add('con-dedica');
        // l'ha letta qui: non serve riproporla in Oggi
        if (!Store.data.seen.dedica) { Store.data.seen.dedica = true; Store.save(); }
      }
    }).finally(() => foglio.classList.remove('attesa'));
  }

  const nome = h('input', { type: 'text', value: Store.data.name, placeholder: 'il tuo nome', autocomplete: 'given-name', maxlength: 24, 'aria-label': 'Il tuo nome' });
  const comincia = () => {
    const n = (Sync.logged && Sync.who) || nome.value.trim();
    if (n && !Store.data.name) { Store.data.name = n; Store.save(); }
    go('home');
  };
  // su iPhone, nella scheda di Safari: l'app si mette sulla Home e lì la password va riscritta
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;

  const accesso = chiedi ? h('section', { class: 'bv-entra' },
    h('h2', {}, 'Entra con la password che hai ricevuto'),
    h('label', { class: 'campo' }, h('span', {}, 'Come ti chiami'), nome),
    h('p', { class: 'etichetta' }, 'Password'),
    loginForm(() => render(), () => nome.value.trim())) : null;
  const sullaHome = iphone ? h('section', { class: 'bv-iphone' },
    h('h2', {}, 'Mettilo sulla schermata Home'),
    h('p', {}, 'In Safari tocca Condividi (il quadrato con la freccia), poi Aggiungi alla schermata Home.'),
    Sync.on ? h('p', {}, 'Nell\'app scrivi di nuovo la password (Ho una password): per l\'iPhone è un posto diverso da Safari.') : null) : null;
  const via = h('div', { class: 'bv-via' }, btn(chiedi ? 'Comincia senza entrare' : 'Cominciamo', comincia, chiedi ? 'bv-senza' : 'bv-vai'));
  const tessere = h('div', { class: 'bv-tessere', 'aria-hidden': 'true' }, ...['7z', '6z', '5z', 'f5'].map(c => MJ.ui.tessera(c)));

  view.append(h('div', { class: 'bv' },
    h('div', { class: 'bv-testa' },
      h('p', { class: 'bv-marchio' }, h('span', {}, 'MA'), h('span', {}, 'JIANG')),
      h('p', { class: 'bv-han', lang: 'zh', 'aria-hidden': 'true' }, '麻將')),
    // da fuori: foglio a sinistra e accesso a destra (sul computer); da dentro: una colonna sola
    chiedi ? h('div', { class: 'bv-corpo due' }, h('div', { class: 'bv-sx' }, tessere, foglio), h('div', { class: 'bv-dx' }, accesso, sullaHome, via))
      : h('div', { class: 'bv-corpo' }, h('div', { class: 'bv-sx' }, tessere, foglio, sullaHome, via))));
}
