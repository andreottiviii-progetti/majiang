// ===== Prontuario: il nucleo comune =====
// Elenco consultabile di tutte le combinazioni che danno punti, per ciascuno dei tre regolamenti.
// Le voci stanno in js/prontuario-riichi.js, js/prontuario-hk.js, js/prontuario-mcr.js (MJ.prontuario.aggiungi).
// Ogni voce ha un id stabile 'regolamento:nome' (es. 'riichi:pinfu', 'hk:ping-wu', 'mcr:chicken-hand') che le lezioni possono usare.
// La mano d'esempio di ogni voce si calcola SEMPRE con i moduli dei punti (punti-riichi.js, punti-hongkong.js, punti-mcr.js):
// qui c'è solo il modo di chiamarli. Le regole vengono da ricerca/*.md e dal comportamento dei moduli.
// La prova automatica è prove/prontuario.html (prove/lancia-prontuario.sh).
window.MJ = window.MJ || {};
MJ.prontuario = (function () {
  const voci = [], perId = {}, perChiave = {};

  // Famiglie (in quest'ordine nell'elenco). 'regole' = schede di riferimento (tabelle, fu, limiti, principi).
  const FAMIGLIE = {
    riichi: [
      ['regole', 'Tabelle e regole'], ['situazione', 'Riichi e modi di vincere'], ['sequenze', 'Sequenze'],
      ['tris', 'Tris e kan'], ['onori', 'Onori (yakuhai)'], ['terminali', 'Terminali e semplici'], ['colore', 'Un seme solo'],
      ['speciali', 'Mani speciali'], ['yakuman', 'Yakuman'], ['dora', 'Dora (bonus)'], ['limiti', 'Limiti (mangan e oltre)'],
    ],
    hk: [
      ['regole', 'Tabelle e regole'], ['forma', 'Forma della mano'], ['onori', 'Draghi e venti'], ['vittoria', 'Modi di vincere'],
      ['fiori', 'Fiori e stagioni'], ['limite', 'Mani limite'], ['varianti', 'Varianti (spente nell\'app)'],
    ],
    mcr: [
      ['regole', 'Tabelle e regole'], ['onori', 'Venti e draghi'], ['chow', 'Sequenze (chow)'], ['pung', 'Tris (pung e kong)'],
      ['colore', 'Semi e colore'], ['numeri', 'Numeri (alte, basse, pari...)'], ['terminali', 'Terminali e onori'],
      ['speciali', 'Mani speciali'], ['nascosta', 'Mano nascosta o chiamata'], ['attesa', 'Attese'], ['vittoria', 'Modi di vincere e fiori'],
    ],
  };
  // Quanto capita (indicativo, non è una regola): serve a ordinare e a filtrare
  const FREQ = [['comune', 'Comune'], ['frequente', 'Frequente'], ['rara', 'Rara'], ['rarissima', 'Rarissima']];
  const NOMI_REG = { riichi: 'Riichi', hk: 'Hong Kong', mcr: 'Cinese ufficiale' };

  function aggiungi(reg, lista) {
    lista.forEach((v, i) => {
      v.reg = reg;
      v.id = reg + ':' + v.slug;
      v.ordine = voci.length + i;
      if (perId[v.id]) throw new Error('Prontuario: id doppio ' + v.id);
      perId[v.id] = v;
      [].concat(v.motore || []).forEach(k => { if (!v.nonCollegare) perChiave[reg + '|' + k] = perChiave[reg + '|' + k] || v.id; });
    });
    voci.push(...lista);
  }
  const di = reg => voci.filter(v => v.reg === reg);
  const voce = id => perId[id] || null;
  // dalla chiave del motore (es. 'pinfu', 'F04', 'n43') all'id della voce del prontuario
  const daChiave = (reg, chiave) => perChiave[reg + '|' + chiave] || null;

  // ---------------------------------------------------------------- calcolo della mano d'esempio con i moduli
  // es = { mano: testo della mano, con o senza la tessera vincente (combinazioni chiamate fra [ ]), vince: codice, modo: 'ron'|'tsumo',
  //        posto: 0-3 (0 Est = mazziere), giro: 0-3, cond: {...}, dora: [indicatori], ura: [indicatori], rossi: n,
  //        fiori: ['f1', ...], preset: (riichi) 'online'|'ema'|'wrc', opz: (Hong Kong / cinese) modifiche alle opzioni,
  //        fioriVittoria: true (Hong Kong: vittoria immediata con 7 o 8 fiori) }
  // La mano del testo con la tessera vincente dentro: si può scrivere con (14 - 3k tessere nascoste) o senza (13 - 3k).
  function leggiMano(e) {
    const T = MJ.tessere, pm = MJ.mano.parse(e.mano), k = pm.combinazioni.length;
    const n = pm.nascoste.reduce((a, b) => a + b, 0);
    if (n === 13 - 3 * k) pm.nascoste[T.id(e.vince)]++;
    return pm;
  }
  function calcola(v) {
    const e = v.es || v;
    const reg = v.reg || e.reg;
    const T = MJ.tessere, M = MJ.mano, C = MJ.calcolo;
    const tsumo = e.modo === 'tsumo', c = e.cond || {};
    const posto = e.posto === undefined ? 1 : e.posto, giro = e.giro || 0;
    const idT = x => (typeof x === 'number' ? x : T.id(x));
    let out;
    if (reg === 'riichi') {
      const PR = MJ.punti.riichi, pm = leggiMano(e);
      const r = PR.valuta({ mano: pm.nascoste, combinazioni: pm.combinazioni, contesto: PR.contesto({
        tsumo, tessera: idT(e.vince), ventoPosto: posto, ventoPrevalente: giro,
        riichi: c.riichi, doppioRiichi: c.doppioRiichi, ippatsu: c.ippatsu, rimpiazzoKong: c.rimpiazzoKong,
        rubaKong: c.rubaKong ? 'aggiunto' : null, ultimaPesca: tsumo && !!c.ultimaTessera, ultimoScarto: !tsumo && !!c.ultimaTessera,
        tenhou: c.tenhou, chiihou: c.chiihou, renhou: c.renhou,
        doraIndicatori: (e.dora || []).map(idT), uraIndicatori: (e.ura || []).map(idT), rossi: e.rossi || 0 }) }, e.preset || 'online');
      out = C.descriviRiichi(r, tsumo, posto === 0);
      out.chiavi = chiaviRiichi(r);
      out.atteso = r.vince ? (r.yakuman ? `${r.yakuman}Y ${r.valore}` : `${r.han}h ${r.fu}f ${r.valore}`) : 'no';
    } else if (reg === 'hk') {
      const P = MJ.punti.hongkong, opz = P.opzioni(e.opz || 'casa');
      if (e.fioriVittoria) {
        const fv = P.vittoriaFiori((e.fiori || []).map(idT), opz);
        out = C.descriviHk(fv || { formaValida: false, motivo: 'non vale' }, 'tsumo', opz);
        out.chiavi = fv ? fv.voci.map(x => x.id) : [];
        out.atteso = fv && fv.valida ? `${fv.faan}f V${fv.V}` : 'no';
      } else {
        const pm = leggiMano(e), modo = tsumo ? 'tsumo' : (c.rubaKong ? 'rob' : 'ron');
        const calc = P.calcola({
          nascoste: pm.nascoste, combinazioni: pm.combinazioni, fiori: (e.fiori || []).map(idT), tessera: idT(e.vince), modo,
          ventoPosto: posto, ventoPrevalente: giro, mazziere: posto === 0,
          ultimaPesca: tsumo && !!c.ultimaTessera, ultimoScarto: !tsumo && !!c.ultimaTessera,
          rimpiazzoKong: !!c.rimpiazzoKong, rimpiazzoFiore: !!c.rimpiazzoFiore, kongConsecutivo: !!c.kongConsecutivo,
          cielo: !!c.cielo, terra: !!c.terra, uomo: !!c.uomo }, opz);
        out = C.descriviHk(calc, modo, opz);
        out.chiavi = (calc.voci || []).map(x => x.id);
        out.atteso = calc.valida ? `${calc.faan}f V${calc.V}` : 'no';
      }
    } else {
      const P = MJ.punti.mcr, pm = leggiMano(e);
      const r = P.calcola({ nascoste: pm.nascoste, combinazioni: pm.combinazioni, tessera: idT(e.vince), modo: tsumo ? 'tsumo' : 'ron',
        ventoPosto: posto, ventoPrevalente: giro, fiori: (e.fiori || []).length, ultimaTessera: !!c.ultimaTessera,
        rimpiazzoKong: !!c.rimpiazzoKong, rubaKong: !!c.rubaKong, ultimaCopia: !!c.ultimaCopia }, e.opz || 'ricerca');
      out = C.descriviMcr(r, tsumo ? 'tsumo' : 'ron');
      out.chiavi = (r.fan || []).map(f => 'n' + f.n).concat(r.fiori ? ['n81'] : []);
      out.atteso = r.valido && r.puoVincere ? `${r.puntiBase}+${r.fiori}=${r.totale}` : 'no';
    }
    out.reg = reg;
    return out;
  }
  function chiaviRiichi(r) {
    const k = [];
    if (!r.vince) return k;
    (r.yaku || []).forEach(y => { k.push(y.id); if (y.yakuman === 2) k.push(y.id + '@2'); });
    const d = r.dora || {};
    if (d.dora) k.push('dora'); if (d.kan) k.push('kandora'); if (d.ura) k.push('uradora'); if (d.rossi) k.push('akadora');
    const l = String(r.limite || '');
    if (/^mangan/.test(l)) k.push('limite:mangan');
    else if (l === 'haneman' || l === 'baiman' || l === 'sanbaiman') k.push('limite:' + l);
    else if (/kazoe/.test(l)) k.push('limite:kazoe');
    else if (l === 'yakuman') k.push('limite:yakuman');
    else if (l === 'doppio yakuman') k.push('limite:doppio');
    return k;
  }
  // La voce che la mano illustra c'è? (tutte le chiavi richieste presenti)
  function riconosciuta(v, out) { return [].concat(v.motore || []).every(k => out.chiavi.indexOf(k) >= 0); }

  // ---------------------------------------------------------------- ricerca
  const piega = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u3400-\u9fff]+/g, ' ').trim();
  function cerca(reg, q, fam, freq) {
    const pq = piega(q);
    return di(reg).filter(v => (!fam || v.fam === fam) && (!freq || v.freq === freq) &&
      (!pq || piega([v.nome, v.orig, v.han, v.altri, v.valore].join(' ')).indexOf(pq) >= 0 || String(v.han || '').indexOf(q.trim()) >= 0));
  }

  return { voci, di, voce, daChiave, aggiungi, calcola, leggiMano, riconosciuta, cerca, FAMIGLIE, FREQ, NOMI_REG, chiaviRiichi };
})();
