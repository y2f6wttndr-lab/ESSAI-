/* TAMBOUR·5 — PLEIN ÉCRAN.
 * Bascule l'interface en plein écran (API navigateur) et recalcule l'échelle.
 * Licence : GPL-3.0. */
const FULL = (() => {
  'use strict';
  const dispo = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  const actif = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  async function toggle() {
    try {
      if (actif()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else {
        if (!dispo()) { UI.toast('PLEIN ÉCRAN INDISPONIBLE ICI'); return; }
        const el = document.documentElement;
        if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
        else await el.webkitRequestFullscreen();
      }
      setTimeout(() => { if (typeof UI !== 'undefined' && UI.fit) UI.fit(); }, 120);
    } catch (e) {
      UI.toast('PLEIN ÉCRAN REFUSÉ');
    }
  }
  const change = () => { if (typeof UI !== 'undefined' && UI.fit) setTimeout(() => UI.fit(), 80); };
  document.addEventListener('fullscreenchange', change);
  document.addEventListener('webkitfullscreenchange', change);
  return { toggle, actif, dispo };
})();
