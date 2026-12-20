// ===== Calcolo dei punti per l'interfaccia =====
// Mette in una forma sola il risultato dei tre moduli dei punteggi (riichi, Hong Kong, cinese ufficiale):
// lo usano le prove "punti" delle lezioni, il contapunti e la fine mano del gioco.
// Regolamenti dell'app: 'riichi' | 'hk' | 'mcr'.
window.MJ = window.MJ || {};
MJ.calcolo = (function () {
  const T = MJ.tessere, M = MJ.mano;
  const VENTI = ['Est', 'Sud', 'Ovest', 'Nord'];
  const idT = x => (typeof x === 'number' ? x : T.id(x));
  const ventoDi = v => (typeof v === 'number' ? v : { '1z': 0, '2z': 1, '3z': 2, '4z': 3 }[v] || 0);
  const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const NOMI_LIMITI = { mangan: 'Mangan', haneman: 'Haneman', baiman: 'Baiman', sanbaiman: 'Sanbaiman', yakuman: 'Yakuman' };

  // Mano come testo ("123m 456p [555z^] f1") -> {nascoste, combinazioni, fiori}
  function leggi(mano) {
    if (typeof mano === 'string') return M.parse(mano);
    return mano;
  }

  // Righe di pagamento a partire dai saldi di chi vince (indice 0 = vincitore, 1 = chi scarta, 2 e 3 = gli altri)
  function righePagamento(delta, modo) {
    const out = [], paga = [1, 2, 3].map(i => -delta[i]);
    if (modo === 'tsumo') {
      if (paga[0] === paga[1] && paga[1] === paga[2]) out.push(`Pagano tutti e tre: ${num(paga[0])} a testa.`);
      else out.push(`Pagano ${paga.map(num).join(', ')}.`);
    } else {
      out.push(`Paga chi ha scartato: ${num(paga[0])}.`);
      if (paga[1] || paga[2]) out.push(`Gli altri due pagano ${num(paga[1])} e ${num(paga[2])}.`);
    }
    out.push(`Chi vince incassa ${num(delta[0])}.`);
    return out;
  }

  // ---------------------------------------------------------------- riichi
  function descriviRiichi(r, tsumo, mazziere) {
    const o = { reg: 'riichi', ok: !!r.vince, completa: r.vince || !!r.completaSenzaYaku, unita: 'han', valore: r.vince ? r.han : 0, voci: [], righe: [], pagam: [], incasso: 0, dettaglio: [], raw: r };
    if (!r.vince) { o.motivo = r.completaSenzaYaku ? 'La mano è completa ma senza yaku: non si può vincere.' : (r.motivo || 'La mano non è completa.'); return o; }
    if (r.yakuman > 0) {
      r.yaku.forEach(y => o.voci.push({ nome: `${y.nome} · ${y.italiano}`, val: y.yakuman === 2 ? 'doppio yakuman' : 'yakuman', chiave: y.yakuman === 2 ? y.id + '@2' : y.id }));
      o.totale = r.limite ? (NOMI_LIMITI[r.limite] || r.limite) : 'Yakuman';
      o.valore = 'yakuman';
    } else {
      r.yaku.forEach(y => o.voci.push({ nome: `${y.nome} · ${y.italiano}`, val: `${y.han} han`, chiave: y.id }));
      const d = r.dora || {};
      if (d.dora) o.voci.push({ nome: 'Dora', val: `${d.dora} han`, chiave: 'dora' });
      if (d.kan) o.voci.push({ nome: 'Dora da kong', val: `${d.kan} han`, chiave: 'kandora' });
      if (d.ura) o.voci.push({ nome: 'Ura-dora', val: `${d.ura} han`, chiave: 'uradora' });
      if (d.rossi) o.voci.push({ nome: 'Cinque rossi', val: `${d.rossi} han`, chiave: 'akadora' });
      o.totale = `${r.han} han, ${r.fu} fu` + (r.limite ? ` · ${NOMI_LIMITI[r.limite] || r.limite}` : '');
      o.dettaglio = (r.fuVoci || []).map(f => ({ nome: f.voce, val: `${f.fu > 0 ? '+' : ''}${f.fu}` }));
      o.dettaglioTitolo = `Conto dei fu: ${r.fu}`;
    }
    const p = r.pagamenti;
    o.paga = p.tipo === 'ron' ? p.ron : (mazziere ? p.tsumoAltri : null);
    if (p.tipo === 'ron') o.pagam.push(`Paga chi ha scartato: ${num(p.ron)} punti.`);
    else if (mazziere) o.pagam.push(`Pagano tutti e tre: ${num(p.tsumoAltri)} a testa.`);
    else o.pagam.push(`Paga il mazziere ${num(p.tsumoMazziere)}, gli altri due ${num(p.tsumoAltri)} a testa.`);
    o.incasso = r.valore;
    o.righe = r.lettura ? [r.lettura.testo] : [];
    return o;
  }

  // ---------------------------------------------------------------- Hong Kong
  function descriviHk(c, modo, opz) {
    const P = MJ.punti.hongkong;
    const o = { reg: 'hk', ok: !!c.valida, completa: !!c.formaValida, unita: 'faan', valore: c.valida ? c.faan : 0, voci: [], righe: [], pagam: [], incasso: 0, dettaglio: [], raw: c };
    if (!c.formaValida) { o.motivo = 'La mano non è completa' + (c.motivo ? ` (${c.motivo})` : '') + '.'; return o; }
    c.voci.forEach(v => o.voci.push({ nome: (v.cant ? v.cant + ' · ' : '') + v.nome + (v.nota ? ` (${v.nota})` : ''), val: v.limite ? 'limite' : `${v.faan} faan`, chiave: v.id }));
    o.totale = c.limite ? `Mano limite: ${c.faan} faan` : `${c.faanTot} faan` + (c.faanTot > opz.tetto ? ` (tetto ${opz.tetto})` : '');
    o.righe = c.letturaTesto ? [c.letturaTesto] : [];
    if (!c.valida) { o.motivo = `Non si può vincere: ${c.motivo || 'meno di ' + opz.minimo + ' faan'}.`; return o; }
    o.valoreTabella = c.V;
    const pg = P.pagamenti({ tipo: modo, vincitori: [{ g: 0, faan: c.faan }], da: modo === 'tsumo' ? null : 1, responsabile: null }, opz);
    o.pagam = righePagamento(pg.delta, modo === 'tsumo' ? 'tsumo' : 'ron');
    o.pagam.unshift(`Valore in tabella: ${c.V} punti.`);
    o.paga = -pg.delta[1];
    o.incasso = pg.delta[0];
    return o;
  }

  // ---------------------------------------------------------------- cinese ufficiale
  function descriviMcr(r, modo) {
    const P = MJ.punti.mcr;
    const o = { reg: 'mcr', ok: !!r.puoVincere, completa: !!r.valido, unita: 'punti', valore: r.valido ? r.totale : 0, voci: [], righe: [], pagam: [], incasso: 0, dettaglio: [], raw: r };
    if (!r.valido) { o.motivo = r.spiegazione || 'La mano non è completa.'; return o; }
    r.fan.forEach(f => o.voci.push({ nome: `${f.it} · ${f.pinyin}`, val: f.volte > 1 ? `${f.valore} × ${f.volte}` : `${f.valore}`, chiave: 'n' + f.n }));
    if (r.fiori) o.voci.push({ nome: `Fiori e stagioni (${r.fiori})`, val: String(r.fiori), chiave: 'n81' });
    o.totale = `${r.totale} punti` + (r.fiori ? ` (${r.puntiBase} + ${r.fiori} fiori)` : '');
    o.righe = r.lettura ? [typeof r.lettura === 'string' ? r.lettura : (r.lettura.testo || '')].filter(Boolean) : [];
    if (!r.puoVincere) { o.motivo = `Servono almeno 8 punti senza contare i fiori: qui ce ne sono ${r.puntiBase}. Non si può vincere.`; return o; }
    const sal = P.pagamenti({ modo: modo === 'tsumo' ? 'tsumo' : 'ron', vincitore: 0, da: 1, punti: r.totale });
    o.pagam = righePagamento(sal, modo === 'tsumo' ? 'tsumo' : 'ron');
    o.paga = -sal[1];
    o.incasso = sal[0];
    return o;
  }

  // ---------------------------------------------------------------- valutazione da un ingresso unico
  // spec: { reg, mano (testo con la vincente dentro, oppure {nascoste, combinazioni}), vincente, modo:'tsumo'|'ron', posto:0-3, giro:0-3,
  //         fiori:[codici], dora:[codici], ura:[codici], cond:{...}, preset }
  function valuta(spec) {
    const reg = spec.reg, c = spec.cond || {}, tsumo = spec.modo === 'tsumo';
    const pm = leggi(spec.mano), tess = idT(spec.vincente);
    const posto = ventoDi(spec.posto), giro = ventoDi(spec.giro);
    const fioriId = (spec.fiori || pm.fiori || []).map(idT);
    try {
      if (reg === 'riichi') {
        const PR = MJ.punti.riichi;
        const r = PR.valuta({ mano: pm.nascoste, combinazioni: pm.combinazioni, contesto: PR.contesto({
          tsumo, tessera: tess, ventoPosto: posto, ventoPrevalente: giro,
          riichi: c.riichi, doppioRiichi: c.doppioRiichi, ippatsu: c.ippatsu, rimpiazzoKong: c.rimpiazzoKong,
          rubaKong: c.rubaKong ? 'aggiunto' : null, ultimaPesca: tsumo && c.ultimaTessera, ultimoScarto: !tsumo && c.ultimaTessera,
          tenhou: c.tenhou, chiihou: c.chiihou, renhou: c.renhou,
          doraIndicatori: (spec.dora || []).map(idT), uraIndicatori: (spec.ura || []).map(idT), rossi: 0 }) }, spec.preset || 'online');
        return descriviRiichi(r, tsumo, posto === 0);
      }
      if (reg === 'hk') {
        const P = MJ.punti.hongkong, opz = P.opzioni(spec.preset || 'casa');
        const modo = tsumo ? 'tsumo' : (c.rubaKong ? 'rob' : 'ron');
        const calc = P.calcola({
          nascoste: pm.nascoste, combinazioni: pm.combinazioni, fiori: fioriId, tessera: tess, modo,
          ventoPosto: posto, ventoPrevalente: giro, mazziere: posto === 0,
          ultimaPesca: tsumo && !!c.ultimaTessera, ultimoScarto: !tsumo && !!c.ultimaTessera,
          rimpiazzoKong: !!c.rimpiazzoKong, rimpiazzoFiore: !!c.rimpiazzoFiore, kongConsecutivo: !!c.kongConsecutivo,
          cielo: !!c.cielo, terra: !!c.terra, uomo: !!c.uomo }, opz);
        return descriviHk(calc, modo, opz);
      }
      const P = MJ.punti.mcr;
      const r = P.calcola({ nascoste: pm.nascoste, combinazioni: pm.combinazioni, tessera: tess, modo: tsumo ? 'tsumo' : 'ron',
        ventoPosto: posto, ventoPrevalente: giro, fiori: fioriId.length, ultimaTessera: !!c.ultimaTessera,
        rimpiazzoKong: !!c.rimpiazzoKong, rubaKong: !!c.rubaKong, ultimaCopia: !!c.ultimaCopia }, spec.preset || 'ricerca');
      return descriviMcr(r, tsumo ? 'tsumo' : 'ron');
    } catch (e) {
      return { ok: false, completa: false, motivo: 'Non riesco a calcolare questa mano (' + e.message + ').', voci: [], righe: [], pagam: [], dettaglio: [], valore: 0, unita: '', incasso: 0 };
    }
  }

  // Prove "punti" delle lezioni e degli esercizi: dallo specifico del passo a spec
  function specDaPasso(reg, p) {
    const cond = {}, lista = p.condizioni || [];
    if (lista.includes('riichi')) cond.riichi = true;
    if (lista.includes('ippatsu')) { cond.riichi = true; cond.ippatsu = true; }
    if (lista.includes('hotei') || lista.includes('ultima tessera del muro') || lista.includes('ultimo scarto')) cond.ultimaTessera = true;
    if (lista.includes('kong rubato')) cond.rubaKong = true;
    if (lista.includes('rimpiazzo del kong')) cond.rimpiazzoKong = true;
    // condizioni rare, usate dalle lezioni delle combinazioni (riichi, Hong Kong, cinese ufficiale)
    if (lista.includes('doppio riichi')) { cond.riichi = true; cond.doppioRiichi = true; }
    if (lista.includes('tenhou')) cond.tenhou = true;
    if (lista.includes('chiihou')) cond.chiihou = true;
    if (lista.includes('rimpiazzo del fiore')) cond.rimpiazzoFiore = true;
    if (lista.includes('kong dopo kong')) { cond.rimpiazzoKong = true; cond.kongConsecutivo = true; }
    if (lista.includes('mano del cielo')) cond.cielo = true;
    if (lista.includes('mano della terra')) cond.terra = true;
    if (lista.includes('ultima copia')) cond.ultimaCopia = true;
    return { reg, mano: p.mano, vincente: p.vincente, modo: p.modo === 'pesca' ? 'tsumo' : 'ron', posto: p.posto, giro: p.giro,
      fiori: p.fiori, dora: p.dora, ura: p.ura, cond };
  }
  // Il numero che il programma calcola per la domanda del passo (han, faan, punti, incasso)
  function rispostaPasso(reg, p) {
    const o = valuta(specDaPasso(reg, p));
    let v;
    if (p.chiede === 'incasso') v = o.incasso;
    else if (p.chiede === 'fu') v = o.raw && o.raw.fu !== undefined ? o.raw.fu : 0;
    else if (p.chiede === 'han' || p.chiede === 'faan') v = o.valore;
    else if (p.chiede === 'paga') v = o.paga;   // quanto paga chi ha scartato (su scarto) o ciascun altro (pesca, uguale per tutti)
    else v = reg === 'riichi' ? o.incasso : o.valore;
    return { calcolo: o, valore: v };
  }

  // i moduli scrivono e', puo', piu' al posto delle lettere accentate
  const acc = x => String(x).replace(/([a-zA-Z])'(?=[\s.,;:)]|$)/g, (m, l) => ({ e: 'è', a: 'à', o: 'ò', u: 'ù', i: 'ì' }[l] || m)).replace(/perchè/g, 'perché').replace(/\bpò\b/g, "po'");

  return { acc, valuta, descriviRiichi, descriviHk, descriviMcr, specDaPasso, rispostaPasso, righePagamento, num, VENTI, ventoDi, leggi };
})();
