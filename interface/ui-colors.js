/* TAMBOUR·5 — DÉVELOPPEUR : couleurs réglables par curseurs RVB.
 * Applique les variables de skin (--amb, --amb-rgb, --sk-bg, --sk-txt,
 * --sk-key, --sk-key-on) et garde le choix sur l'appareil.
 * Licence : GPL-3.0. */
const COLORS = (() => {
  'use strict';
  const CLE = 'tambour5.dev.couleurs';
  const DEF = {
    accent: '#FFB13D', bg: '#E2DED6', txt: '#2E2924',
    key: '#E7E1D6', keyon: '#FAC85A',
  };
  const NOMS = {
    accent: 'ACCENT', bg: 'FOND', txt: 'TEXTE', key: 'TOUCHES', keyon: 'TOUCHES ALLUMÉES',
  };
  const VARS = {
    accent: ['--amb', '--amb-rgb'], bg: ['--sk-bg'], txt: ['--sk-txt'],
    key: ['--sk-key'], keyon: ['--sk-key-on'],
  };
  let cur = Object.assign({}, DEF);
  try { cur = Object.assign(cur, JSON.parse(STORE.lireTexte(CLE) || '{}')); } catch (e) { /* rien */ }
  const hex2rgb = (h) => {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(h || '').trim());
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0];
  };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('').toUpperCase();
  function apply() {
    const R = document.documentElement;
    for (const k in DEF) {
      const rgb = hex2rgb(cur[k] || DEF[k]);
      VARS[k].forEach((v) => R.style.setProperty(v, v.endsWith('-rgb') ? rgb.join(',') : rgb2hex(...rgb)));
    }
    try { STORE.ecrireTexte(CLE, JSON.stringify(cur)); } catch (e) { /* plein */ }
  }
  function set(k, rgb) { cur[k] = rgb2hex(...rgb); apply(); }
  function reset(k) { if (k) cur[k] = DEF[k]; else cur = Object.assign({}, DEF); apply(); }
  // [ENREGISTRER LE SKIN] restaurer l'état complet des couleurs RVB d'un skin enregistré
  function importState(o) {
    if (!o || typeof o !== 'object') return;
    cur = Object.assign({}, DEF);
    for (const k in DEF) if (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k])) cur[k] = o[k].toUpperCase();
    apply();
  }

  function panel(K) {
    const h = UI.h;
    const wrap = h('div', { class: 'cl-box' });
    const head = h('div', { class: 'cl-head' },
      h('span', { class: 'cl-title' }, 'COULEURS'),
      h('button', { class: 'cl-reset' }, 'TOUT REMETTRE'));
    const all = h('button', { class: 'cl-reset' }, 'TOUT REMETTRE');
    all.addEventListener('click', () => { reset(); render(); });
    head.replaceChild;
    wrap.append(h('div', { class: 'cl-head' }, h('span', { class: 'cl-title' }, 'COULEURS'), all));
    const rows = {};
    let render = () => {};
    for (const k of Object.keys(DEF)) {
      const d = document.createElement('details'); d.className = 'cl-det'; if (k === 'accent') d.open = true;
      const s = document.createElement('summary'); s.className = 'cl-sum';
      const sw = h('i', { class: 'cl-sw' });
      s.append(sw, h('span', { class: 'cl-n' }, NOMS[k]));
      d.append(s);
      const body = h('div', { class: 'cl-body' });
      const sl = [];
      for (let c = 0; c < 3; c++) {
        const inp = h('input', { type: 'range', min: '0', max: '255', step: '1', class: 'cl-sl' });
        const val = h('span', { class: 'cl-val' }, '0');
        inp.addEventListener('input', () => {
          const rgb = sl.map((x) => +x.value);
          val.textContent = String(rgb[c]);
          sw.style.background = rgb2hex(...rgb);
          set(k, rgb);
        });
        sl.push(inp);
        body.append(h('div', { class: 'cl-row' }, h('span', { class: 'cl-c' }, ['R', 'V', 'B'][c]), inp, val));
      }
      const hex = h('code', { class: 'cl-hex' }, '');
      const rst = h('button', { class: 'cl-reset' }, 'DÉFAUT');
      rst.addEventListener('click', () => { reset(k); sync(); });
      body.append(h('div', { class: 'cl-row cl-bottom' }, hex, rst));
      d.append(body);
      wrap.append(d);
      rows[k] = { d, sw, sl, hex };
      function sync() {
        const rgb = hex2rgb(cur[k] || DEF[k]);
        sl.forEach((x, i) => { x.value = String(rgb[i]); });
        body.querySelectorAll('.cl-val').forEach((x, i) => { x.textContent = String(rgb[i]); });
        sw.style.background = rgb2hex(...rgb);
        hex.textContent = rgb2hex(...rgb);
      }
      rows[k].sync = sync;
      sync();
    }
    render = () => { for (const k in rows) { rows[k].sync(); } };
    const line = (K && typeof K.line === 'function') ? K.line.bind(K) : K;
    return [line('COULEURS', wrap)];
  }
  apply();
  return { panel, apply, set, reset, import: importState, get current() { return Object.assign({}, cur); } };
})();
