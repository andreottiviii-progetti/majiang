// ===== Progressi, perle, filo =====
// Tutto in localStorage. Perle e filo sono uno solo per tutta l'app; lezioni, esercizi e tessere note
// si contano a parte per ogni regolamento (riichi, Hong Kong, cinese ufficiale).
// La sfida con l'altro telefono usa un codice scambiato a mano (o le perle online, con la password).
const STORE_KEY = 'majiang';
const DATI_REGOLA = () => ({
  esercizi: { fatti: 0, giusti: 0 },
  note: {},         // tessera -> quante volte riconosciuta giusta
  unita: {},        // lezione -> { lezione: bool, ok, provati }
  partite: { giocate: 0, vinte: 0 },
  live: [],         // partite sul set vero (contapunti)
  liveEliminate: [],
  cat: { e: {}, x: {}, tutti: false },   // catalogo degli esercizi: e = id -> [tentativi, giuste, serie, ultimo giorno, ripasso dal giorno, istante]; x = esercizi generati sbagliati (per il ripasso)
});
const DEFAULT_DATA = () => ({
  v: 1, created: today(),
  name: '',
  regola: null,    // 'riichi' | 'hk' | 'mcr': si sceglie all'apertura
  days: {},        // giorno -> perle (somma dei dispositivi)
  dev: {},         // dispositivo -> giorno -> perle: computer e telefono dello stesso account si sommano
  reg: { riichi: DATI_REGOLA(), hk: DATI_REGOLA(), mcr: DATI_REGOLA() },
  daily: null,     // esercizio di oggi
  rival: null,     // perle dell'altro telefono, dal codice o dall'online
  seen: {},
});

// copia `src` dentro `dst`, oggetto per oggetto (vedi Store.adotta)
function riversa(dst, src) {
  const oggetto = v => !!v && typeof v === 'object' && !Array.isArray(v);
  for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
  for (const k in src) {
    if (oggetto(dst[k]) && oggetto(src[k])) riversa(dst[k], src[k]);
    else if (Array.isArray(dst[k]) && Array.isArray(src[k])) dst[k].splice(0, dst[k].length, ...src[k]);
    else dst[k] = src[k];
  }
}

const Store = {
  data: DEFAULT_DATA(),
  device: null,
  init() {
    try { const raw = localStorage.getItem(STORE_KEY); if (raw) this.data = Object.assign(DEFAULT_DATA(), JSON.parse(raw)); } catch (e) { }
    this.fix();
    try { this.device = localStorage.getItem(STORE_KEY + '-dispositivo'); if (!this.device) { this.device = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); localStorage.setItem(STORE_KEY + '-dispositivo', this.device); } } catch (e) { this.device = 'd0'; }
  },
  // Mette nei dati il contenuto di `nuovo` senza cambiare gli oggetti: le schermate aperte ne tengono un riferimento
  // (la lezione la sua unità, Impostazioni i dati, Gioca le sue scelte) e devono continuare a scrivere nei dati veri,
  // anche se nel frattempo è arrivato un aggiornamento da un altro dispositivo.
  adotta(nuovo) { riversa(this.data, JSON.parse(JSON.stringify(nuovo))); return this.data; },
  // completa i dati con i campi che mancano (dopo un caricamento da file o dall'online)
  fix(dati) {
    const d = dati || this.data, base = DEFAULT_DATA();
    d.reg = d.reg || {};
    for (const r of ORDINE_REGOLE) d.reg[r] = Object.assign(DATI_REGOLA(), d.reg[r] || {});
    for (const k of ['days', 'dev', 'seen']) d[k] = d[k] || base[k];
    if (d.regola && !REGOLE[d.regola]) d.regola = null;
  },
  save(fromSync) {
    if (!fromSync) this.data.updated = Date.now();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); } catch (e) { }
    if (!fromSync && typeof Sync !== 'undefined') Sync.schedule();
  },
  get regola() { return this.data.regola; },
  // i dati del regolamento attuale (o di quello chiesto)
  r(id) { return this.data.reg[id || this.data.regola || 'riichi']; },
  unita(id, reg) { const R = this.r(reg); if (!R.unita[id]) R.unita[id] = { lezione: false, ok: 0, provati: 0 }; return R.unita[id]; },

  // "Azzera tutto". Con l'account dentro non si azzera da qui: il file online si svuoterebbe e al giro dopo
  // tornerebbe tutto. Si passa da Sync.esci, che prima salva, poi esce e poi chiama questa.
  azzera() {
    if (typeof Sync !== 'undefined' && Sync.logged) return false;
    const qr = this.data.seen && this.data.seen.qr;   // chi è arrivato dal biglietto ritrova "Ho una password"
    try { localStorage.removeItem(STORE_KEY); } catch (e) { }
    this.adotta(DEFAULT_DATA());
    if (qr) this.data.seen.qr = true;
    this.save(true);
    return true;
  },

  // --- perle ---
  perleOn(k, days) { return (days || this.data.days)[k] || 0; },
  perleToday() { return this.perleOn(today()); },
  perleWeek(days, ws) { ws = ws || weekStart(); let t = 0; for (let i = 0; i < 7; i++) t += (days || {})[addDays(ws, i)] || 0; return t; },
  perleTot(days) { let t = 0; for (const k in (days || this.data.days)) t += (days || this.data.days)[k]; return t; },
  streak(days) {
    days = days || this.data.days; const goal = CONFIG.perleFilo;
    let k = today(); if ((days[k] || 0) < goal) k = addDays(k, -1);
    let n = 0; while ((days[k] || 0) >= goal) { n++; k = addDays(k, -1); }
    return n;
  },
  bestStreak(days) {
    days = days || this.data.days; const goal = CONFIG.perleFilo;
    const ks = Object.keys(days).filter(k => days[k] >= goal).sort(); let best = 0, run = 0, prev = null;
    for (const k of ks) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; }
    return best;
  },
  addPerle(n) {
    if (!n) return;
    const d = this.data, k = today(), prima = this.perleOn(k);
    const mine = d.dev[this.device] || (d.dev[this.device] = {});
    mine[k] = (mine[k] || 0) + n;
    d.days[k] = Object.values(d.dev).reduce((s, x) => s + (x[k] || 0), 0);
    this.save();
    Rewards.dopo(prima, n);
  },

  // --- esercizi ---
  // esito: 2 = ottimo, 1 = va bene, 0 = sbagliato; reg = il regolamento della prova (se manca, quello di adesso)
  registraEsercizio(esito, tessere, reg) {
    const R = this.r(reg);
    R.esercizi.fatti++; if (esito > 0) R.esercizi.giusti++;
    for (const t of tessere || []) if (esito > 0) R.note[t] = (R.note[t] || 0) + 1;
    this.save();
  },
  tessereNote(reg) {
    const R = this.r(reg), n = REGOLE[reg || this.data.regola || 'riichi'].tessere;
    return Math.min(n, Object.values(R.note).filter(v => v >= 2).length);
  },

  // --- codice per l'altro telefono ---
  makeCode() {
    const d = this.data, days = {};
    for (let i = 0; i < 21; i++) { const k = addDays(today(), -i); if (d.days[k]) days[k] = d.days[k]; }
    const payload = { n: d.name || 'Senza nome', d: days, t: this.perleTot(), s: this.streak(), b: this.bestStreak(), at: Date.now() };
    const json = JSON.stringify(payload);
    return 'MJ1-' + btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  readCode(text) {
    const m = /MJ1-([A-Za-z0-9_-]+)/.exec(text || '');
    if (!m) throw new Error('Non trovo un codice: deve cominciare con MJ1-.');
    let b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    const p = JSON.parse(decodeURIComponent(escape(atob(b))));
    if (!p || typeof p.t !== 'number') throw new Error('Il codice è incompleto.');
    return p;
  },
  importCode(text) {
    const p = this.readCode(text), old = this.data.rival;
    // i giorni vecchi restano: il codice porta solo le ultime tre settimane
    const days = Object.assign({}, old && old.n === p.n ? old.d : {}, p.d);
    this.data.rival = Object.assign({}, p, { d: days });
    this.save();
    return p;
  },
};

// ===== Premi: perle e filo =====
const Rewards = {
  dopo(prima, n) {
    const goal = CONFIG.perleFilo, day = Store.perleToday();
    toast(h('span', { class: 'toast-perle' }, h('span', { class: 'pearl sm' }), `+${n} ${n === 1 ? 'perla' : 'perle'}`));
    if (prima < goal && day >= goal) setTimeout(() => toast(`Filo di oggi chiuso. Serie: ${plural(Store.streak(), 'giorno', 'giorni')}.`, 'gold'), 600);
    if (typeof refreshChrome === 'function') refreshChrome();
  },
};
