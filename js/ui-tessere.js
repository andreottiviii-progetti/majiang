// ===== Tessere sullo schermo =====
// I disegni stanno in js/disegni-tessere.js (generato). Qui si mettono i simboli nella pagina una volta
// sola e poi ogni tessera è un piccolo <svg> che li richiama: leggero anche con 14 tessere in mano.
window.MJ = window.MJ || {};
MJ.ui = (function () {
  const D = () => MJ.disegni;
  let montato = false;
  function monta() {
    if (montato) return;
    montato = true;
    const el = document.createElementNS(SVGNS, 'svg');
    el.setAttribute('width', '0'); el.setAttribute('height', '0');
    el.setAttribute('aria-hidden', 'true'); el.style.position = 'absolute';
    el.id = 'simboli-tessere';
    el.innerHTML = '<defs>' + D().corpo + D().defs + '</defs>';
    document.body.prepend(el);
  }
  const molla = document.createElement('template');
  function svgDi(code) {
    molla.innerHTML = code === 'dorso' ? D().dorso : D().facce[code];
    return molla.content.firstChild;
  }
  // "234m 6789p 11z" -> ['2m','3m','4m','6p',...]
  function analizza(testo) {
    const out = [];
    for (const m of String(testo).matchAll(/(\d+)([mpsz])|f(\d)/g)) {
      if (m[3]) out.push('f' + m[3]);
      else for (const n of m[1]) out.push(n + m[2]);
    }
    return out;
  }
  // tessera: un involucro (span, o button se si può toccare) con dentro l'svg
  function tessera(code, opt) {
    opt = opt || {};
    const wrap = h(opt.tag || 'span', { class: 'tess' + (opt.cls ? ' ' + opt.cls : ''), 'data-t': code });
    if (opt.tag === 'button') { wrap.type = 'button'; wrap.setAttribute('aria-label', D().nomi[code] || code); }
    wrap.append(svgDi(code));
    return wrap;
  }
  const nome = code => D().nomi[code] || code;
  return { monta, tessera, analizza, nome, svgDi };
})();
