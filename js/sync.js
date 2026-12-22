// ===== Progressi condivisi online (repository GitHub privato) =====
// Come la classifica del quiz: la chiave GitHub, limitata al solo repository dei progressi, sta in
// js/chiave.js cifrata con una password (PBKDF2-SHA256 → AES-256-GCM). La prima volta si scrive la
// password e si sceglie chi si è; poi si resta dentro su quel dispositivo.
// Ogni giocatore ha il suo file: progressi/<nome>.json. Senza js/chiave.js (ora vuota) l'app funziona in locale.
const SESSION_KEY = 'majiang-online';
const DEDICA_KEY = 'majiang-dedica';
const GH = 'https://api.github.com';
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const toB64 = str => btoa(unescape(encodeURIComponent(str)));
const fromB64 = s => decodeURIComponent(escape(atob(s.replace(/\s/g, ''))));
const statoDa = e => [401, 403, 404].includes(e && e.status) ? 'chiave' : 'offline';   // chiave (o archivio) da rifare, oppure rete
const slugOf = name => (name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'giocatore';

const Sync = {
  session: null, status: 'off', lastSync: null, timer: null, busy: null, others: [], sha: null, pending: null,
  remoto: null,       // come sta il mio file online (testo canonico): se i dati sono uguali non si riscrive
  ritardo: 4000,      // dopo un cambio si aspetta un poco prima di salvare online
  timeout: 15000,     // tempo massimo di una richiesta a GitHub
  get on() { return typeof CHIAVE_ONLINE !== 'undefined' && !!(CHIAVE_ONLINE && CHIAVE_ONLINE.ct); },
  get logged() { return !!(this.session && this.session.token && this.session.slug); },
  get who() { return this.session ? this.session.name : ''; },
  // i dati come vanno nel file online (senza le perle dell'altro) e il loro testo canonico
  daSalvare() { return Object.assign({}, Store.data, { rival: null }); },
  daInviare() { return canon(this.daSalvare()) !== this.remoto; },
  load() { try { this.session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { this.session = null; } },
  keep(s) { this.session = s; try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch (e) { } },
  // ogni richiesta a GitHub ha un tempo massimo: una appesa (app sospesa, rete caduta a metà) non deve fermare tutto
  async entro(lavoro) {
    const ctl = new AbortController(); let t;
    const limite = new Promise((_, no) => { t = setTimeout(() => { ctl.abort(); no(new Error('GitHub non risponde')); }, this.timeout); });
    try { return await Promise.race([lavoro(ctl.signal), limite]); } finally { clearTimeout(t); }
  },
  // una richiesta al repository dei progressi (percorso = quello che segue /repos/<repository>)
  richiesta(method, percorso, body, signal) {
    return fetch(`${GH}/repos/${CHIAVE_ONLINE.repo}${percorso}`, {
      method, cache: 'no-store', signal,
      headers: { Authorization: 'Bearer ' + (this.session || this.pending).token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: body ? JSON.stringify(body) : undefined,
    });
  },
  api(method, path, body) {
    return this.entro(async signal => {
      const r = await this.richiesta(method, '/contents/' + path, body, signal);
      // un 404 in lettura vuol dire "non c'è ancora"; in scrittura che il repository o il permesso non ci sono più
      if (r.status === 404 && method === 'GET') return null;
      if (!r.ok) { const e = new Error('github ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  },
  verificaRepo() {
    return this.entro(async signal => {
      const r = await this.richiesta('GET', '', undefined, signal);
      if (r.status === 404) return false;
      if (!r.ok) { const e = new Error('github ' + r.status); e.status = r.status; throw e; }
      return true;
    });
  },
  // 1) la password apre la chiave; restituisce i giocatori già presenti
  async unlock(password) {
    if (!this.on) throw new Error('La chiave online non è ancora stata preparata.');
    let token;
    const k = CHIAVE_ONLINE, enc = new TextEncoder();
    try {
      const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(k.salt), iterations: k.giri, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      token = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(k.iv) }, key, b64(k.ct)));
    } catch (e) { throw new Error('Password sbagliata.'); }
    this.pending = { token };
    let list, trovato = true;
    try {
      list = await this.api('GET', 'progressi');
      // nessun elenco: o non è ancora entrato nessuno, o il repository non si trova
      if (!list) trovato = await this.verificaRepo();
    } catch (e) { this.pending = null; throw new Error(e.status === 401 || e.status === 403 ? 'La chiave non funziona più: forse è scaduta, va rifatta.' : 'Non riesco a raggiungere GitHub. Sei online?'); }
    if (!trovato) { this.pending = null; throw new Error('Non trovo l\'archivio dei progressi online: la chiave va rifatta.'); }
    const players = [];
    for (const f of list || []) if (f.name.endsWith('.json')) {
      const j = await this.api('GET', f.path).catch(() => null);
      let nome = f.name.replace(/\.json$/, '');
      try { nome = JSON.parse(fromB64(j.content)).name || nome; } catch (e) { }
      players.push({ slug: f.name.replace(/\.json$/, ''), name: nome });
    }
    return players;
  },
  // 2) si sceglie chi si è (un giocatore esistente o uno nuovo)
  async choose(name) {
    if (!this.pending) throw new Error('Prima la password.');
    this.keep({ token: this.pending.token, slug: slugOf(name), name: name.trim() });
    this.pending = null; this.sha = null; this.remoto = null;
    if (!Store.data.name) { Store.data.name = name.trim(); Store.save(true); }
    await this.pull(true);
  },
  // il messaggio personale: sta nel repository privato, si legge solo con la password e si tiene per quando manca la rete
  async dedica() {
    if (!this.on || !this.logged) return null;
    try {
      const j = await this.api('GET', 'dedica.json');
      // il file non c'è (o è stato tolto): niente dedica, e niente copia vecchia
      if (!j) { localStorage.removeItem(DEDICA_KEY); return null; }
      const t = fromB64(j.content).replace(/^\uFEFF/, ''), d = JSON.parse(t);   // il Blocco note può mettere un segno in testa
      localStorage.setItem(DEDICA_KEY, t);
      return d;
    } catch (e) { }
    try { return JSON.parse(localStorage.getItem(DEDICA_KEY) || 'null'); } catch (e) { return null; }
  },
  // uscire: prima si mette al sicuro online quello che manca, poi qui si riparte da zero, così chi entra dopo
  // non si porta dietro perle, lezioni e nome di prima. Se non si riesce a salvare non si tocca niente, salvo forza.
  async esci(opz) {
    if (!this.logged) return { ok: true };
    clearTimeout(this.timer);
    if (!(opz && opz.forza)) {
      if (this.busy) await this.busy;
      await this.pull();
      if (this.status !== 'ok' && this.daInviare()) return { ok: false, offline: this.status === 'offline' };
    }
    clearTimeout(this.timer);
    this.keep(null); this.others = []; this.status = 'off'; this.sha = null; this.remoto = null; this.lastSync = null;
    try { localStorage.removeItem(DEDICA_KEY); } catch (e) { }
    Store.azzera();
    return { ok: true };
  },
  // scarica tutti i file, unisce i miei progressi con quelli dell'altro dispositivo, rimanda su i miei
  async pull() {
    if (!this.on || !this.logged) return;
    if (this.busy) return this.busy;
    this.busy = (async () => {
      // per dire alla pagina se deve ridisegnarsi
      const regolaPrima = Store.data.regola, prima = canon(Object.assign({}, Store.data, { updated: 0 }));
      try {
        const list = (await this.api('GET', 'progressi')) || [];
        const others = [];
        for (const f of list) {
          if (!f.name.endsWith('.json')) continue;
          const j = await this.api('GET', f.path); if (!j) continue;
          let dati; try { dati = JSON.parse(fromB64(j.content)); } catch (e) { continue; }
          if (f.name === this.session.slug + '.json') { this.sha = j.sha; this.remoto = canon(Object.assign({}, dati, { rival: null })); if (dati && dati.v) Store.adotta(mergeData(Store.data, dati)); }
          else others.push({ nome: dati.name, dati, aggiornato: dati.updated ? new Date(dati.updated).toISOString() : null });
        }
        this.others = others;
        if (others.length) Store.data.rival = rivalFrom(others[0]);
        Store.save(true);
        // si scrive solo se c'è qualcosa di nuovo (o il mio file non c'è ancora)
        if (this.sha === null || this.daInviare()) await this.push();
        this.status = 'ok'; this.lastSync = Date.now();
      } catch (e) { this.status = statoDa(e); }
      finally { this.busy = null; if (typeof refreshChrome === 'function') refreshChrome(); }
      return { regolaCambiata: Store.data.regola !== regolaPrima, cambiati: canon(Object.assign({}, Store.data, { updated: 0 })) !== prima };
    })();
    return this.busy;
  },
  async push(retry) {
    if (!this.on || !this.logged) return;
    const path = `progressi/${this.session.slug}.json`;
    const dati = this.daSalvare(), testo = canon(dati);
    const body = { message: `Progressi di ${this.session.name}`, content: toB64(JSON.stringify(dati)) };
    if (this.sha) body.sha = this.sha;
    try {
      const r = await this.api('PUT', path, body);
      this.sha = r && r.content ? r.content.sha : null; this.remoto = testo; this.lastSync = Date.now(); this.status = 'ok';
    } catch (e) {
      // il file è cambiato da un altro dispositivo: si riscarica, si unisce e si riprova una volta
      if ((e.status === 409 || e.status === 422) && !retry) {
        const j = await this.api('GET', path);
        if (j) { this.sha = j.sha; try { Store.adotta(mergeData(Store.data, JSON.parse(fromB64(j.content)))); Store.save(true); } catch (x) { } }
        return this.push(true);
      }
      throw e;
    }
  },
  schedule() {
    if (!this.on || !this.logged) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      // c'è una sincronizzazione in corso: si riprova dopo, il cambio non si perde
      if (this.busy) return this.schedule();
      this.push().catch(e => { this.status = statoDa(e); });
    }, this.ritardo);
  },
};

// Il testo di un oggetto con le chiavi in ordine: due copie uguali danno lo stesso testo
function canon(v) {
  if (v === undefined) return 'null';
  if (!v || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
// Dopo un pull: la schermata va rifatta? Se è cambiato il regolamento sì (anche durante una prova: la prova vecchia non
// conta più); altrimenti solo le schermate da leggere, mai quelle dove si sta rispondendo, giocando o scrivendo.
// avvio = primo pull all'apertura dell'app (Sfida e Impostazioni non hanno ancora niente di scritto)
function ridisegnaDopoPull(hash, regolaCambiata, avvio) {
  const [id, ...args] = (hash || '').replace(/^#/, '').split('/'), vista = id || 'home';
  if (vista === 'benvenuto') return false;
  if (regolaCambiata) return true;
  if (vista === 'home' || vista === 'progressi' || (vista === 'lezioni' && !args.length)) return true;
  return !!avvio && (vista === 'sfida' || vista === 'impostazioni');
}

// Unisce due copie dei progressi dello stesso account (computer e telefono): non si perde niente
function mergeData(a, b) {
  if (!b || !b.v) return a;
  const newer = (b.updated || 0) > (a.updated || 0) ? b : a, older = newer === a ? b : a;
  const out = Object.assign(DEFAULT_DATA(), older, newer);
  const maxMap = (x, y) => { const o = Object.assign({}, x || {}); for (const k in y || {}) o[k] = Math.max(o[k] || 0, y[k] || 0); return o; };
  // perle: per ogni dispositivo il massimo, poi la somma dei dispositivi giorno per giorno
  out.dev = {};
  for (const id of new Set([...Object.keys(a.dev || {}), ...Object.keys(b.dev || {})])) out.dev[id] = maxMap((a.dev || {})[id], (b.dev || {})[id]);
  out.days = maxMap(a.days, b.days);
  const sums = {}; for (const id in out.dev) for (const k in out.dev[id]) sums[k] = (sums[k] || 0) + out.dev[id][k];
  for (const k in sums) out.days[k] = Math.max(out.days[k] || 0, sums[k]);
  // ogni regolamento a parte: contatori al massimo, tessere note al massimo, partite dal vivo unite
  out.reg = {};
  for (const r of ORDINE_REGOLE) {
    const x = (a.reg || {})[r] || DATI_REGOLA(), y = (b.reg || {})[r] || DATI_REGOLA(), o = DATI_REGOLA();
    o.esercizi = { fatti: Math.max(x.esercizi.fatti || 0, y.esercizi.fatti || 0), giusti: Math.max(x.esercizi.giusti || 0, y.esercizi.giusti || 0) };
    o.note = maxMap(x.note, y.note);
    o.partite = { giocate: Math.max(x.partite.giocate || 0, y.partite.giocate || 0), vinte: Math.max(x.partite.vinte || 0, y.partite.vinte || 0) };
    const bNuovo = newer === b;
    for (const k of new Set([...Object.keys(x.unita || {}), ...Object.keys(y.unita || {})])) o.unita[k] = mergeUnita((x.unita || {})[k], (y.unita || {})[k], bNuovo);
    // esercizi già visti: unione, con quelli della copia più recente in fondo; si tengono gli ultimi 90
    if (x.visti || y.visti) {
      const [prima, dopo] = bNuovo ? [x.visti || [], y.visti || []] : [y.visti || [], x.visti || []];
      o.visti = [...prima.filter(id => !dopo.includes(id)), ...dopo].slice(-90);
    }
    o.cat = mergeCat(x.cat, y.cat);
    const del = new Set([...(x.liveEliminate || []), ...(y.liveEliminate || [])]);
    const lm = new Map(); for (const g of [...(y.live || []), ...(x.live || [])]) if (!del.has(g.id)) lm.set(g.id, g);
    o.live = [...lm.values()].sort((p, q) => (q.date || '').localeCompare(p.date || '')); o.liveEliminate = [...del];
    out.reg[r] = o;
  }
  // ciò che è già stato visto su un dispositivo resta tale su tutti; la scelta del regolamento resta quella del più recente
  out.seen = Object.assign({}, b.seen || {}, a.seen || {});
  out.daily = mergeDaily(a.daily, b.daily);
  out.name = newer.name || older.name || '';   // un nome vuoto non cancella quello vero
  out.regola = newer.regola || older.regola || null;
  out.rival = a.rival || null;
  const quando = Math.max(a.updated || 0, b.updated || 0);
  if (quando) out.updated = quando;
  return out;
}
// Una lezione: fatta se è fatta su uno dei due; il punto in cui si era (pos e prove di quel giro) è quello più avanti.
// Se è finita da una sola parte vale quella (la posizione ferma dell'altra non torna fuori); se è finita da tutte e due
// (la si sta ripassando) vale la copia più recente.
function mergeUnita(p, q, qNuovo) {
  p = p || {}; q = q || {};
  let da;
  if (!p.lezione !== !q.lezione) da = p.lezione ? p : q;
  else if (p.lezione) da = qNuovo ? q : p;
  else if ((p.pos || 0) !== (q.pos || 0)) da = (q.pos || 0) > (p.pos || 0) ? q : p;
  else da = qNuovo ? q : p;
  const u = { lezione: !!(p.lezione || q.lezione), ok: Math.max(p.ok || 0, q.ok || 0), provati: Math.max(p.provati || 0, q.provati || 0) };
  for (const c of ['pos', 'okRun', 'provRun']) if (da[c] !== undefined) u[c] = da[c];
  return u;
}
// L'esercizio di oggi: vale il giorno più recente; nello stesso giorno, per ogni regolamento, chi è andato più avanti
function mergeDaily(a, b) {
  if (!a || !b) return a || b;
  if (a.date !== b.date) return a.date > b.date ? a : b;
  const fatto = s => (s.pos || 0) * 1000 + ((s.ric || {}).giri || 0) + ((s.manca || {}).giri || 0) + ((s.extra || {}).pos || 0);
  const out = Object.assign({}, b, a);
  for (const r of ORDINE_REGOLE) if (a[r] && b[r]) out[r] = fatto(b[r]) > fatto(a[r]) ? b[r] : a[r];
  return out;
}
// Catalogo degli esercizi: per ogni esercizio vale la copia toccata per ultima (quinto valore = istante)
function mergeCat(a, b) {
  a = a || {}; b = b || {};
  const out = { e: {}, x: {}, tutti: !!(a.tutti || b.tutti) };
  const ids = new Set([...Object.keys(a.e || {}), ...Object.keys(b.e || {})]);
  for (const id of ids) {
    const p = (a.e || {})[id], q = (b.e || {})[id];
    if (!p || !q) { out.e[id] = p || q; continue; }
    const nuovo = (q[5] || 0) > (p[5] || 0) ? q : p, vecchio = nuovo === p ? q : p;
    out.e[id] = nuovo.slice(); out.e[id][0] = Math.max(p[0] || 0, q[0] || 0); out.e[id][1] = Math.max(p[1] || 0, q[1] || 0);
    if (!out.e[id][1] && vecchio[1]) out.e[id][1] = vecchio[1];
  }
  // gli esercizi generati sbagliati restano solo finché hanno un ripasso in corso
  for (const id of new Set([...Object.keys(a.x || {}), ...Object.keys(b.x || {})])) {
    const en = out.e[id];
    if (en && en[4]) out.x[id] = (a.x || {})[id] || (b.x || {})[id];
  }
  return out;
}
// L'altro giocatore, nella stessa forma del codice da scambiare a mano
function rivalFrom(row) {
  const d = row.dati || {}, days = d.days || {};
  const tot = Object.values(days).reduce((s, v) => s + v, 0);
  return { n: row.nome || d.name || 'Lei', d: days, t: tot, s: Store.streak(days), b: Store.bestStreak(days), at: Date.parse(row.aggiornato) || Date.now(), online: true };
}
