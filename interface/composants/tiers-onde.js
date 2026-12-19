/* TAMBOUR·5 — nouvelle interface : TIERS ONDE (forme d'onde du tiers haut, maquettes validées).
 * Barres magenta dans la zone jouée (entre DÉBUT et FIN), sombres en dehors ; zone teintée ; marqueur DÉBUT (vert) et FIN
 * (orange) à déplacer au doigt ; échelle en millisecondes dessous.
 * [ZOOM TACTILE] deux doigts = zoom autour de leur milieu (et déplacement de la vue) ; un doigt loin des
 * poignées déplace la vue quand elle est zoomée ; un doigt sur une poignée la déplace ; toucher loin des
 * poignées hors zoom place la plus proche (comme avant).
 * KIT.onde({ get, move, fin }) :
 *   get()            → null (pad vide) ou { buf: AudioBuffer, s0, e0 (bornes du son en échantillons), a, b (0–1 dans s0–e0), titre }
 *   move(quoi, x)    → quoi = 'a' ou 'b', x de 0 à 1 (déjà borné : DÉBUT reste avant FIN)
 *   fin()            → fin du geste (enregistrer)
 * Le calcul des crêtes (une valeur par barre) est mis en cache par son et par bornes : déplacer un marqueur ne relit pas le son.
 * C'est le seul calcul de forme d'onde de la nouvelle interface. Licence : GPL-3.0 (voir CREDITS.md).
 */
KIT.onde = (o) => {
  'use strict';
  const { h, clamp } = UI;
  const cv = h('canvas', { class: 'kit-onde-cv', width: 600, height: 180 }), cx = cv.getContext('2d');
  const tl = h('div', { class: 'kit-onde-t' }), rule = h('div', { class: 'kit-onde-r' });
  const el = h('div', { class: 'kit-onde' }, tl, h('div', { class: 'kit-onde-box' }, cv), rule);
  cv.style.touchAction = 'none';
  const ids = new WeakMap(); let nid = 1;
  const idOf = (b) => { let i = ids.get(b); if (!i) { i = nid++; ids.set(b, i); } return i; };
  let C = null;   // couleurs lues dans les jetons (une fois l'élément dans la page)
  const colors = () => {
    const s = getComputedStyle(el), g = (n, d) => (s.getPropertyValue(n) || '').trim() || d;
    return { bg: g('--tb-wave-bg', '#0C0C0B'), on: g('--tb-magenta', '#E8156F'), off: g('--tb-wave-off', '#5A1F3D'), deb: g('--tb-debut', '#12C043'), fin: g('--tb-fin', '#F08C00'), dim: g('--tb-faint', '#8A8A84') };
  };
  // crêtes : N barres sur s0–e0, valeur absolue maximale de tous les canaux
  let pk = null, pkSig = '';
  function peaks(buf, s0, e0, N) {
    const s = idOf(buf) + '|' + s0 + '|' + e0 + '|' + N; if (s === pkSig) return pk; pkSig = s;
    const out = new Float32Array(N), w = Math.max(1, e0 - s0), chs = []; for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
    for (let k = 0; k < N; k++) {
      const a = Math.floor(s0 + w * k / N), b = Math.max(a + 1, Math.floor(s0 + w * (k + 1) / N)), st = Math.max(1, (b - a) >> 7);
      let m = 0; for (const d of chs) for (let j = a; j < b; j += st) { const v = Math.abs(d[j] || 0); if (v > m) m = v; }
      out[k] = m > 1 ? 1 : m;
    }
    pk = out; return out;
  }
  let sig = '', cur = null;
  // [ZOOM TACTILE] vue sur la zone s0–e0 : v0–v1 (0 à 1) ; remise à plein cadre quand le pad ou ses bornes changent
  const zv = { id: '', v0: 0, v1: 1 };
  const VMIN = 1 / 64;
  const zoomed = () => zv.v1 - zv.v0 < 0.999;
  function draw() {
    const W = cv.width, H = cv.height, z = cur; if (!C) C = colors();
    cx.fillStyle = C.bg; cx.fillRect(0, 0, W, H);
    if (!z || !z.buf) { cx.fillStyle = C.dim; cx.font = '700 ' + Math.round(H * 0.1) + 'px monospace'; cx.textAlign = 'center'; cx.fillText('PAD VIDE · IMPORTER OU ENREGISTRER', W / 2, H / 2); cx.textAlign = 'left'; return; }
    const s0 = z.s0 || 0, e0 = z.e0 || z.buf.length, w = Math.max(1, e0 - s0), a = z.a || 0, b = z.b == null ? 1 : z.b;
    const v0 = zv.v0, v1 = zv.v1, len = Math.max(1e-6, v1 - v0), fx = (f) => (f - v0) / len * W;
    const N = Math.max(40, Math.round(W / 5)), bw = W / N, P = peaks(z.buf, Math.round(s0 + w * v0), Math.round(s0 + w * v1), N), mid = H / 2, amp = H / 2 - H * 0.04;
    cx.fillStyle = C.on; cx.globalAlpha = 0.08; cx.fillRect(fx(a), 0, fx(b) - fx(a), H); cx.globalAlpha = 1;
    for (let k = 0; k < N; k++) { const x = k / N, xf = v0 + x * len, hh = Math.max(1, P[k] * amp); cx.fillStyle = xf >= a && xf <= b ? C.on : C.off; cx.fillRect(k * bw, mid - hh, Math.max(1, bw - 2), hh * 2); }
    const lw = Math.max(2, Math.round(W / 320)), fs = Math.max(20, Math.round(H * 0.075));
    const pa = fx(a), pb = fx(b);
    if (pa >= -lw && pa <= W + lw) { cx.fillStyle = C.deb; cx.fillRect(pa - lw / 2, 0, lw, H); }
    if (pb >= -lw && pb <= W + lw) { cx.fillStyle = C.fin; cx.fillRect(pb - lw / 2, 0, lw, H); }
    cx.font = '700 ' + fs + 'px monospace';
    if (pa >= 0 && pa <= W) { cx.fillStyle = C.deb; cx.fillText('DÉBUT', Math.min(pa + lw * 2, W - fs * 3.5), fs * 1.3); }
    if (pb >= 0 && pb <= W) { cx.fillStyle = C.fin; cx.fillText('FIN', Math.max(0, pb - fs * 2.2), fs * 1.3); }
  }
  function ruler(z) {
    if (!z || !z.buf) { KIT.txt(rule, ''); return; }
    const full = ((z.e0 || z.buf.length) - (z.s0 || 0)) / z.buf.sampleRate * 1000, t0 = full * zv.v0, t1 = full * zv.v1, ms = t1 - t0, sec = ms >= 2000;
    const t = [0, 1, 2, 3, 4, 5].map((k) => { const v = t0 + ms * k / 5; return sec ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + (k === 5 || k === 0 ? ' s' : '') : (v >= 100 ? Math.round(v) : (Math.round(v * 10) / 10)) + (k === 5 || k === 0 ? ' ms' : ''); });
    KIT.txt(rule, t.join(' · '));
  }
  // marqueurs au doigt : le plus proche du doigt suit
  const place = (quoi, x) => { const z = cur; if (!z || !quoi) return; const a = z.a || 0, b = z.b == null ? 1 : z.b; o.move(quoi, quoi === 'a' ? Math.min(x, b - 0.005) : Math.max(x, a + 0.005)); sig = ''; };
  // [ZOOM TACTILE] gestes : un doigt sur une poignée (ou n'importe où hors zoom) = poignée ; deux doigts = zoom / déplacement
  const ptrs = new Map();
  let gest = null;
  const near = (fx) => {
    const z = cur; if (!z) return ''; const a = z.a || 0, b = z.b == null ? 1 : z.b, r = cv.getBoundingClientRect(), len = Math.max(1e-6, zv.v1 - zv.v0);
    const da = Math.abs(fx - a) / len * r.width, db = Math.abs(fx - b) / len * r.width;
    return Math.min(da, db) <= 26 ? (da <= db ? 'a' : 'b') : '';
  };
  const nearest = (fx) => { const z = cur; if (!z) return ''; const a = z.a || 0, b = z.b == null ? 1 : z.b; return Math.abs(fx - a) <= Math.abs(fx - b) ? 'a' : 'b'; };
  cv.addEventListener('pointerdown', (e) => {
    const z = cur; if (!z || !z.buf || e.button > 0) return; e.preventDefault(); e.stopPropagation();
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
    const r = cv.getBoundingClientRect(), w = Math.max(1, r.width), px = clamp(e.clientX - r.left, 0, w), fx = zv.v0 + px / w * (zv.v1 - zv.v0);
    ptrs.set(e.pointerId, px);
    if (ptrs.size === 2) {
      // pincement : le premier doigt n'a pas encore déplacé de poignée ; on abandonne son geste
      if (gest && gest.type === 'single' && gest.changed && o.fin) o.fin();
      const ks = [...ptrs.keys()], x0 = ptrs.get(ks[0]), x1 = ptrs.get(ks[1]);
      const mid = (x0 + x1) / 2, d0 = Math.max(1, Math.abs(x0 - x1));
      gest = { type: 'pinch', ids: ks, d0, midF: zv.v0 + mid / w * (zv.v1 - zv.v0), len0: zv.v1 - zv.v0, changed: false };
      return;
    }
    if (ptrs.size > 2) return;
    const h = near(fx), pan = !h && zoomed();
    gest = { type: 'single', id: e.pointerId, px0: px, v0: zv.v0, len: zv.v1 - zv.v0, target: h || (pan ? '' : nearest(fx)), pan, moved: false, changed: false };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId) || !gest) return;
    const r = cv.getBoundingClientRect(), w = Math.max(1, r.width), px = clamp(e.clientX - r.left, 0, w);
    ptrs.set(e.pointerId, px);
    if (gest.type === 'pinch') {
      const x0 = ptrs.get(gest.ids[0]), x1 = ptrs.get(gest.ids[1]); if (x0 == null || x1 == null) return;
      const mid = (x0 + x1) / 2, d = Math.max(1, Math.abs(x0 - x1)), len = clamp(gest.len0 * gest.d0 / d, VMIN, 1);
      let v0 = gest.midF - mid / w * len; v0 = clamp(v0, 0, 1 - len);
      zv.v0 = v0; zv.v1 = v0 + len; sig = ''; gest.changed = true;
      return;
    }
    if (e.pointerId !== gest.id) return;
    const dx = px - gest.px0; if (!gest.moved && Math.abs(dx) < 4) return;
    gest.moved = true;
    if (gest.pan) { let v0 = gest.v0 - dx / w * gest.len; v0 = clamp(v0, 0, 1 - gest.len); zv.v0 = v0; zv.v1 = v0 + gest.len; sig = ''; gest.changed = true; return; }
    if (gest.target) { place(gest.target, zv.v0 + px / w * (zv.v1 - zv.v0)); gest.changed = true; }
  });
  const release = (e, cancel) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    const g = gest; if (!g) return;
    if (g.type === 'pinch') { gest = null; return; }
    if (g.id !== e.pointerId) return;
    const r = cv.getBoundingClientRect(), w = Math.max(1, r.width);
    if (!g.moved && !cancel && !g.pan && g.target) { const px = clamp(e.clientX - r.left, 0, w); place(g.target, zv.v0 + px / w * (zv.v1 - zv.v0)); g.changed = true; }
    gest = null;
    if (g.changed && o.fin) o.fin();
  };
  cv.addEventListener('pointerup', (e) => release(e, false));
  cv.addEventListener('pointercancel', (e) => release(e, true));
  cv.addEventListener('lostpointercapture', (e) => release(e, true));
  return {
    el,
    sync() {
      if (!el.isConnected || !el.offsetParent) return;   // caché : rien à dessiner
      const W = Math.round(cv.clientWidth * 2), H = Math.round(cv.clientHeight * 2);
      if (W > 0 && H > 0 && (cv.width !== W || cv.height !== H)) { cv.width = W; cv.height = H; sig = ''; }
      const z = o.get(); cur = z;
      if (z && z.buf) {
        const id = idOf(z.buf) + '|' + (z.s0 || 0) + '|' + (z.e0 || z.buf.length);
        if (id !== zv.id) { zv.id = id; zv.v0 = 0; zv.v1 = 1; }
      }
      KIT.txt(tl, (z && z.titre) || '');
      const s = z && z.buf ? [idOf(z.buf), z.s0, z.e0, z.a, z.b, zv.v0.toFixed(6), zv.v1.toFixed(6), cv.width, cv.height].join('|') : 'vide|' + cv.width;
      if (s === sig) return; sig = s; draw(); ruler(z);
    },
    redraw() { sig = ''; }
  };
};
