/* TAMBOUR·5 — LES TROIS COULEURS DES ÉCRANS (bleu, vert, ambre).
 * Réglage : RÉGLAGES › APPARENCE › ÉCRAN 3D (curseurs RVB) ; gardé sur l'appareil.
 * Elles s'appliquent aux 8 petits écrans des tranches, au grand écran (onde + enveloppe) et au cube 3D :
 *   BLEU  : textes, libellés, valeurs, cadre et plan du visualiseur 3D (liste PARAMÈTRES, graphe d'échantillon)
 *   VERT  : courbe (enveloppe, réponse de filtre), jauge des petits écrans — suit la couleur de l'écran tant
 *           qu'il n'est pas réglé ici
 *   AMBRE : forme d'onde (portrait du son, onde en direct, mini-ondes des 8 petits écrans)
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const CUBECOL = (() => {
  'use strict';
  const ORDRE = ['bleu', 'vert', 'ambre'];
  const DEF = { bleu: '#82B9E1', vert: '', ambre: '#FFC45C' };
  const NOMS = { bleu: 'BLEU · TEXTES ET CADRE', vert: 'VERT · COURBE ET JAUGE', ambre: 'AMBRE · FORME D’ONDE' };
  const hex2rgb = (h) => {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(h || '').trim());
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0];
  };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('').toUpperCase();
  // [VALEUR] le choix enregistré ; à défaut le défaut ; pour le vert, la couleur de l'écran
  const val = (k) => {
    const c = (typeof ST !== 'undefined' && ST.cubeCols) ? ST.cubeCols[k] : '';
    if (k === 'vert' && !/^#[0-9a-f]{6}$/i.test(c || '')) return (typeof CTRL !== 'undefined' && CTRL.amb) ? CTRL.amb() : '#33FF66';
    return /^#[0-9a-f]{6}$/i.test(c || '') ? c : (DEF[k] || '#FFFFFF');
  };
  const rgb = (k) => hex2rgb(val(k));
  const hex = (k) => val(k).toUpperCase();
  const rgba = (k, a) => 'rgba(' + rgb(k).join(',') + ',' + (a == null ? 1 : a) + ')';
  const sig = () => ORDRE.map(hex).join(',');
  // [VARIABLES CSS] les trois teintes sont posées sur <html> ; les styles des 8 petits écrans et du grand
  // écran (interface/colors.css) et les canevas (cubeC / cubeRGB) les lisent. À rappeler quand la couleur
  // de l'écran change (le vert suit alors --amb).
  function apply() {
    if (typeof document === 'undefined') return;
    const r = document.documentElement.style;
    for (const k of ORDRE) { const c = rgb(k); r.setProperty('--cube-' + k, hex(k)); r.setProperty('--cube-' + k + '-rgb', c.join(',')); }
  }
  const save = () => {
    apply();
    if (typeof CTRL !== 'undefined' && CTRL.saveSoon) CTRL.saveSoon();
    if (typeof UI !== 'undefined') UI.kitRev = (UI.kitRev || 0) + 1;
  };
  const set = (k, c) => {
    if (!ORDRE.includes(k)) return;
    const s = Array.isArray(c) ? rgb2hex(c[0], c[1], c[2]) : rgb2hex(...hex2rgb(c));
    if (typeof ST !== 'undefined') { if (!ST.cubeCols) ST.cubeCols = {}; ST.cubeCols[k] = s; }
    save();
  };
  const reset = (k) => {
    if (typeof ST === 'undefined' || !ST.cubeCols) return;
    if (k) delete ST.cubeCols[k]; else ST.cubeCols = {};
    save();
  };
  function panel(K) {
    const h = UI.h;
    const wrap = h('div', { class: 'cl-box' });
    const all = h('button', { class: 'cl-reset' }, 'TOUT REMETTRE');
    wrap.append(h('div', { class: 'cl-head' }, h('span', { class: 'cl-title' }, 'ÉCRAN 3D · COULEURS'), all));
    const rows = {};
    const syncAll = () => { for (const k of ORDRE) rows[k].sync(); };
    all.addEventListener('click', () => { reset(); syncAll(); });
    for (const k of ORDRE) {
      const d = h('details', { class: 'cl-det' }); d.open = true;
      const sw = h('i', { class: 'cl-sw' });
      d.append(h('summary', { class: 'cl-sum' }, sw, h('span', { class: 'cl-n' }, NOMS[k])));
      const body = h('div', { class: 'cl-body' }), sl = [];
      let hexEl = null;
      for (let c = 0; c < 3; c++) {
        const inp = h('input', { type: 'range', min: '0', max: '255', step: '1', class: 'cl-sl', 'aria-label': NOMS[k] + ' · ' + ['ROUGE', 'VERT', 'BLEU'][c] });
        const v = h('span', { class: 'cl-val' }, '0');
        inp.addEventListener('input', () => {
          const cur = sl.map((x) => +x.value);
          v.textContent = String(cur[c]);
          set(k, cur);
          sw.style.background = hex(k);
          if (hexEl) hexEl.textContent = hex(k);
        });
        sl.push(inp);
        body.append(h('div', { class: 'cl-row' }, h('span', { class: 'cl-c' }, ['R', 'V', 'B'][c]), inp, v));
      }
      hexEl = h('code', { class: 'cl-hex' }, '');
      const rst = h('button', { class: 'cl-reset' }, 'DÉFAUT');
      rst.addEventListener('click', () => { reset(k); sync(); });
      body.append(h('div', { class: 'cl-row cl-bottom' }, hexEl, rst));
      d.append(body);
      wrap.append(d);
      function sync() {
        const c = rgb(k);
        sl.forEach((x, i) => { x.value = String(c[i]); });
        body.querySelectorAll('.cl-val').forEach((x, i) => { x.textContent = String(c[i]); });
        sw.style.background = hex(k);
        hexEl.textContent = hex(k);
      }
      rows[k] = { sync };
      sync();
    }
    wrap.append(h('p', { class: 'rpara' }, 'Les trois teintes suivent les 8 petits écrans des tranches, le grand écran et le cube 3D. BLEU : textes, libellés, valeurs, cadre et plan · VERT : courbe (enveloppe, réponse de filtre) et jauge, qui suit la couleur de l’écran tant qu’elle n’est pas réglée ici · AMBRE : forme d’onde (portrait du son, onde en direct, mini-ondes). Les VU-mètres et la fente des faders prennent la couleur de la matrice (COULEUR DE L’ÉCRAN). Gardé sur cet appareil.'));
    const line = (K && typeof K.line === 'function') ? K.line.bind(K) : K;
    return [line('ÉCRAN 3D', wrap)];
  }
  apply();
  return { ORDRE, DEF, NOMS, rgb, hex, rgba, sig, set, reset, apply, panel, get current() { const o = {}; for (const k of ORDRE) o[k] = hex(k); return o; } };
})();
