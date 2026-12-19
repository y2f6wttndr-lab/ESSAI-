/* TAMBOUR·5 — DÉVELOPPEUR : choix des polices de l'interface.
 * Applique deux variables CSS (--lbl pour les libellés, --lcd pour les valeurs)
 * et une taille de base. Réglage gardé sur l'appareil.
 * Licence : GPL-3.0 (voir CREDITS.md). */
const FONTS = (() => {
  'use strict';
  const CLE = 'tambour5.dev.fonts';
  const LIST = [
    ['barlow', 'BARLOW', "'Barlow Semi Condensed', 'Arial Narrow', sans-serif"],
    ['share', 'SHARE TECH', "'Share Tech Mono', 'Courier New', monospace"],
    ['vt323', 'VT323', "'VT323', 'Courier New', monospace"],
    ['doto', 'DOTO', "'Doto', 'Arial Narrow', sans-serif"],
    ['press', 'PRESS START', "'Press Start 2P', monospace"],
    ['system', 'SYSTÈME', "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"],
  ];
  const DEFAUT = { lbl: 'barlow', lcd: 'share', size: 12 };
  let cur = Object.assign({}, DEFAUT);
  try { cur = Object.assign(cur, JSON.parse(STORE.lireTexte(CLE) || '{}')); } catch (e) { /* rien */ }
  const nom = (id) => (LIST.find((x) => x[0] === id) || LIST[0]);
  const css = (id) => nom(id)[2];
  function apply() {
    const R = document.documentElement;
    R.style.setProperty('--lbl', css(cur.lbl));
    R.style.setProperty('--lcd', css(cur.lcd));
    R.style.setProperty('--ui-size', (cur.size || 12) + 'px');
    try { STORE.ecrireTexte(CLE, JSON.stringify(cur)); } catch (e) { /* plein */ }
  }
  function set(k, v) { cur[k] = v; apply(); }
  function reset() { cur = Object.assign({}, DEFAUT); apply(); }
  function panel(K) {
    const h = UI.h;
    const grid = (key) => {
      const g = h('div', { class: 'ft-grid' });
      LIST.forEach(([id, n, f]) => {
        const b = h('button', { class: 'ft-btn' + (cur[key] === id ? ' on' : ''), style: 'font-family:' + f }, n); b.dataset.k = key; b.dataset.id = id;
        b.addEventListener('click', () => { set(key, id); render(); });
        g.append(b);
      });
      return g;
    };
    const sample = h('div', { class: 'ft-sample' }, 'TAMBOUR 5 · 120 BPM · PISTE 1 · CUTOFF 8.2 kHz · 16 PAS');
    const size = h('input', { type: 'range', min: '10', max: '18', step: '1', value: String(cur.size || 12), class: 'ft-size' });
    size.addEventListener('input', () => { set('size', +size.value); render(); });
    const lblBox = h('div', { class: 'ft-box' });
    const lcdBox = h('div', { class: 'ft-box' });
    function render() {
      lblBox.textContent = ''; lcdBox.textContent = '';
      lblBox.append(h('div', { class: 'ft-cap' }, 'LIBELLÉS'), grid('lbl'));
      lcdBox.append(h('div', { class: 'ft-cap' }, 'VALEURS / IDENTIFIANTS'), grid('lcd'));
      sample.style.fontFamily = css(cur.lbl);
      sample.style.fontSize = (cur.size || 12) + 'px';
      document.querySelectorAll('.ft-btn').forEach((b) => b.classList.toggle('on', cur[b.dataset.k] === b.dataset.id));
    }
    const resetB = h('button', { class: 'ft-reset' }, 'REVENIR AU MODE LISIBLE');
    resetB.addEventListener('click', () => { reset(); render(); });
    lblBox.append(h('div', { class: 'ft-cap' }, 'LIBELLÉS'), grid('lbl'));
    lcdBox.append(h('div', { class: 'ft-cap' }, 'VALEURS / IDENTIFIANTS'), grid('lcd'));
    sample.style.fontFamily = css(cur.lbl);
    sample.style.fontSize = (cur.size || 12) + 'px';
    const wrap = h('div', { class: 'ft-box' },
      h('div', { class: 'ft-head' }, h('span', { class: 'ft-title' }, 'POLICES'), resetB),
      lblBox, lcdBox,
      h('div', { class: 'ft-row' }, h('span', { class: 'ft-cap' }, 'TAILLE'), size, h('span', { class: 'ft-val' }, String(cur.size || 12) + ' px')),
      sample,
      h('div', { class: 'ft-note' }, 'APERÇU IMMÉDIAT · CHOIX GARDÉ SUR CET APPAREIL')
    );
    return [K.line('POLICES', wrap)];
  }
  apply();
  return { panel, apply, set, reset, get current() { return Object.assign({}, cur); } };
})();
