/* TAMBOUR·5 — nouvelle interface : MATRICE de pads (2 × 2 à 8 × 8), maquettes validées.
 * Même dessin que la matrice du séquenceur (canvas .pat de l'écran PISTES) : cases carrées, écart et trait
 * proportionnels (6/432 et 2/432, 4/432 pour la case choisie), vide dans la couleur de la matrice, plein dans
 * la palette des rangées ROWC (rouge → rose), choix en bleu clair (#7FD8FF), pad joué = point blanc.
 * Les 64 cases sont créées une fois ; changer de taille ne fait que
 * montrer ou cacher des cases. Une seule implémentation pour la banque (écran 1), la matrice plein écran (écran 5) et
 * les pads des autres écrans.
 * KIT.matrice({ n, etat, down, up, long, efface, id }) :
 *   n()        → côté de la matrice (2, 3, 4, 6 ou 8)
 *   etat(k)    → { plein, sel, joue, nom } pour la case k (rangée par rangée, en partant du haut à gauche) ;
 *                une couleur par rangée, toujours la palette ROWC du séquenceur (rouge → rose)
 *   down(k, vel) / up(k) / long(k) → gestes ; vel = vélocité au toucher (haut du pad = fort, bas = doux) ;
 *   efface(k) → effacement demandé par SHIFT (touche SHIFT tenue sur l'écran ou clavier physique Maj) ;
 *   id(k) → cible CTRL de la case (MIDI learn)
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
// [SHIFT] état momentané de la touche pour les composants KIT : allumé pendant l'appui (ST.shift, remise à zéro au flou),
// et aussi pendant que la touche Maj du clavier physique est tenue (l'événement arrive parfois avant ST.shift).
KIT.shiftOn = () => { try { return !!(typeof ST !== 'undefined' && ST.shift) || !!(KIT._kshift && KIT._kshift > performance.now() - 800); } catch (e) { return false; } };
KIT._kshift = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') KIT._kshift = performance.now(); }, true);
  window.addEventListener('keyup', (e) => { if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') KIT._kshift = 0; }, true);
  window.addEventListener('blur', () => { KIT._kshift = 0; });
}
KIT.matrice = (o) => {
  'use strict';
  const { h, press } = UI;
  // [MATRICE SAMPLE = SÉQUENCEUR] même palette de rangées que ROWC (ui-pistes.js, ui-faceplate.js) : rouge → rose.
  const ROWC = ['#FF4040', '#FF8A1E', '#FFD21C', '#46E04A', '#1FD6EA', '#3D7DFF', '#A55CFF', '#FF4FB8'];
  const rowCol = (r) => ROWC[((r % 8) + 8) % 8];
  const el = h('div', { class: 'kit-mat' }), cells = [];
  for (let k = 0; k < 64; k++) {
    const nm = h('span', { class: 'kit-pad-n' }), b = h('button', { class: 'kit-pad', 'aria-label': 'Pad ' + (k + 1) }, nm);
    // vélocité au toucher : la hauteur du doigt dans le pad (haut = 1, bas = 0,3), comme une pression
    const vel = (e) => { if (!e || e.clientY == null) return 1; const r = b.getBoundingClientRect(); return Math.max(0.3, Math.min(1, 1 - 0.7 * (e.clientY - r.top) / Math.max(1, r.height))); };
    // [SHIFT] touche SHIFT tenue : la case s'efface au lieu de se jouer (si l'hôte fournit efface)
    const sh = (e) => (e && e.shiftKey) || KIT.shiftOn();
    let erasing = false;
    press(b, {
      down: (e) => { if (o.efface && sh(e)) { erasing = true; o.efface(k); return; } erasing = false; o.down(k, vel(e)); },
      up: () => { if (erasing) { erasing = false; return; } o.up(k); },
      long: o.long ? () => { if (!erasing) o.long(k, b); } : null,
      longMs: o.longMs, longMove: o.longMove, id: o.id ? () => o.id(k) : null
    });
    el.append(b); cells.push({ b, nm, sig: '' });
  }
  // la matrice reste carrée et tient dans sa boîte (.kit-mat-box) : taille recalculée quand la boîte change de taille
  let ro = null, fw = 0, lastAccent = '';
  function fit() {
    const p = el.parentElement; if (!p) return; const s = Math.floor(Math.min(p.clientWidth, p.clientHeight)); if (s <= 0 || s === fw) return; fw = s;
    el.style.width = s + 'px'; el.style.height = s + 'px';
    el.style.setProperty('--u', (s / 432).toFixed(4) + 'px');   // même unité que le canvas du séquenceur (432 px)
  }
  let nSig = 0;
  return {
    el, cells, fit,
    sync() {
      if (!ro && el.parentElement) { if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(el.parentElement); } else ro = 1; }
      if (!fw || ro === 1) fit();
      // [COULEUR DE LA MATRICE] contour et cases vides dans la couleur de l'écran (CTRL.amb), comme le canvas .pat
      const acc = (typeof CTRL !== 'undefined' && CTRL.amb) ? CTRL.amb() : '#FFB13D';
      if (acc !== lastAccent) {
        lastAccent = acc;
        const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(acc);
        el.style.setProperty('--mat-accent', acc);
        el.style.setProperty('--mat-accent-rgb', m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)].join(',') : '255,177,61');
      }
      const n = Math.max(2, Math.min(8, o.n() | 0));
      if (n !== nSig) {
        nSig = n; el.style.setProperty('--n', n); KIT.cls(el, 'petite', n <= 4);
        cells.forEach((c, k) => { const on = k < n * n; c.b.style.display = on ? '' : 'none'; c.def = rowCol(Math.floor(k / n)); c.sig = ''; });
      }
      for (let k = 0; k < n * n; k++) {
        const c = cells[k], e = o.etat(k), s = (e.plein ? 1 : 0) + '' + (e.sel ? 1 : 0) + (e.joue ? 1 : 0) + (e.nom || '');
        if (s === c.sig) continue; c.sig = s; c.b.style.setProperty('--c', c.def);
        KIT.cls(c.b, 'plein', e.plein); KIT.cls(c.b, 'sel', e.sel); KIT.cls(c.b, 'joue', e.joue); KIT.txt(c.nm, n <= 4 ? e.nom || '' : '');
      }
    }
  };
};
