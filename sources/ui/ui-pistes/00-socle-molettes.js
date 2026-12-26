/* FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN.
 * Découpé dans sources/ui/ui-pistes/ ; relancer : node outils/assembler.js
 */
/* TAMBOUR·5 — interface : écran 8 PISTES (écran d'édition + 8 tranches, SMC à l'écran ou SMC branché)
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const PISTES = (() => {
  'use strict';
  const { h, img, key, press, drag, pbtn, seg, toast, clamp, COL } = UI;
  const D = Math.PI / 180;
  // une teinte par piste : mêmes couleurs que le graphe du démasquage et les rangées de la matrice
  const ROWC = ['#FF4040', '#FF8A1E', '#FFD21C', '#46E04A', '#1FD6EA', '#3D7DFF', '#A55CFF', '#FF4FB8'];
  // [COULEURS ÉCRAN 3D] bleu (textes et plan), vert (courbe), ambre (forme d'onde) : réglés dans
  // RÉGLAGES › APPARENCE (CUBECOL). Repli sur les teintes d'origine si le module n'est pas chargé.
  const cubeC = (k, a) => {
    if (typeof CUBECOL !== 'undefined') return CUBECOL.rgba(k, a);
    const f = { bleu: '130,185,225', vert: '51,255,102', ambre: '255,196,92' }[k] || '255,255,255';
    return 'rgba(' + f + ',' + (a == null ? 1 : a) + ')';
  };
  const cubeRGB = (k) => {
    if (typeof CUBECOL !== 'undefined') return CUBECOL.rgb(k);
    return { bleu: [130, 185, 225], vert: [51, 255, 102], ambre: [255, 196, 92] }[k] || [255, 255, 255];
  };
  const cubeHex = (k) => {
    if (typeof CUBECOL !== 'undefined') return CUBECOL.hex(k);
    return { bleu: '#82B9E1', vert: '#33FF66', ambre: '#FFC45C' }[k] || '#FFFFFF';
  };
  // effets globaux : ST.fxMode vaut true (bouton GLOBAL, page FX GLOB.) — avant, l'écran attendait 1 et ses molettes restaient vides
  const GLOB = () => !!ST.fxMode && ST.fxMode !== 2;
  let E = null; // écran d'édition
  let sonsBox = null, sonsI = -1;   // [ÉCRAN] choix des sons affiché DANS la dalle, en haut, sans surcouche
  const S = []; // tranches

  // ---------- molettes ambre de l'écran d'édition ----------
  function arcPath(a, b, r = 17, c = 23) {
    if (Math.abs(b - a) < 0.004) return '';
    const lo = Math.min(a, b), hi = Math.max(a, b), A0 = (-135 + 270 * lo) * D, A1 = (-135 + 270 * hi) * D;
    const p = (q) => (c + r * Math.sin(q)).toFixed(1) + ' ' + (c - r * Math.cos(q)).toFixed(1);
    return `M${p(A0)} A${r} ${r} 0 ${270 * (hi - lo) > 180 ? 1 : 0} 1 ${p(A1)}`;
  }
  function amberKnob(k) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 46 46'); svg.setAttribute('width', '58'); svg.setAttribute('height', '58'); svg.setAttribute('class', 'ak-svg');
    const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const x in a) e.setAttribute(x, a[x]); svg.append(e); return e; };
    // couleur par CSS : elle suit la couleur de l'écran (et, en 8 BITS, celle de la case où la molette est posée)
    mk('circle', { cx: 23, cy: 23, r: 17, fill: 'none', style: 'stroke: rgba(var(--amb-rgb), .22)', 'stroke-width': 3 });
    const arc = mk('path', { fill: 'none', style: 'stroke: var(--amb)', 'stroke-width': 3, 'stroke-linecap': 'round' });
    const tick = mk('path', { style: 'stroke: var(--amb)', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
    const gh = mk('circle', { r: 2.6, fill: '#BFE7FF', opacity: 0 });
    const lab = h('div', { class: 'ak-l' }), val = h('div', { class: 'ak-v' }), vp = h('span', { class: 'ak-vp' });
    const cell = h('div', { class: 'ak', role: 'slider' }, svg, h('div', { class: 'ak-lr' }, vp, lab), val);
    cell._k = k; cell._last = null; cell._tap = null;
    drag(cell, () => cell._id, { range: 170, menu: { slot: k }, tap: () => { if (cell._tap) cell._tap(); } });
    cell.sync = () => {
      const id = cell._id;
      if (!id) { if (cell._last !== 'x') { cell._last = 'x'; arc.setAttribute('d', ''); tick.setAttribute('d', ''); lab.textContent = ''; val.textContent = ''; cell.classList.add('empty'); } return; }
      const x = CTRL.get01(id), t = CTRL.text(id), g = MIDI.ghost(id), sig = x.toFixed(4) + t + (g == null ? '' : g.toFixed(3));
      if (sig === cell._last) return; cell._last = sig; cell.classList.remove('empty');
      const m = CTRL.meta(id), bip = !!(m && (m.bip || (m.min < 0 && m.max > 0)));
      arc.setAttribute('d', arcPath(bip ? 0.5 : 0, x));
      const a = (-135 + 270 * x) * D; tick.setAttribute('d', `M23 23 L${(23 + 9 * Math.sin(a)).toFixed(1)} ${(23 - 9 * Math.cos(a)).toFixed(1)}`);
      if (g != null) { const b = (-135 + 270 * g) * D; gh.setAttribute('cx', (23 + 17 * Math.sin(b)).toFixed(1)); gh.setAttribute('cy', (23 - 17 * Math.cos(b)).toFixed(1)); gh.setAttribute('opacity', 1); }
      else gh.setAttribute('opacity', 0);
      val.textContent = t;
    };
    cell.setMeta = (id, label) => { cell._id = id; cell._last = null; lab.textContent = label || ''; };
    cell.setVpot = (on) => { vp.textContent = on ? 'V' + (k + 1) + ' ' : ''; };
    // [ÉCRAN] libellé, valeur et position (0–1) de la molette, repris en bas du petit écran de la tranche
    cell.info = () => (cell._id ? { l: lab.textContent, v: val.textContent, x: CTRL.get01(cell._id) } : null);
    return cell;
  }
    let motSel = 0;   // [MOTS ≠ ÉCHANTILLONS] pad (0–63) choisi dans la matrice MOTS : indépendant de la sélection du sampler (ST.ech) ; déclaré ici pour précéder tous les fragments qui le lisent
