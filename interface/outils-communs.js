/* TAMBOUR·5 — petits calculs partagés du fil principal.
 * À ne pas utiliser dans un AudioWorklet : le code Worklet est sérialisé et
 * reste autonome. Les aléas rr/pick restent provisoires jusqu'au RNG seedé.
 */
const TBX = (() => {
  'use strict';
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const rr = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.random() * a.length | 0];
  const dbEnGain = (db) => Math.pow(10, db / 20);
  const gainEnDb = (g) => (g > 1e-9 ? 20 * Math.log10(g) : -180);
  const melange = (a, b, u) => a + (b - a) * u;
  const rampe = (x) => x * x * (3 - 2 * x);

  function rampExpo(param, cible, t, tau) {
    if (!param || typeof param.setTargetAtTime !== 'function') return false;
    const valeur = Math.max(Number(cible) || 0, 1e-4);
    const constante = Math.max(1e-3, Number(tau) || 0);
    try {
      param.setTargetAtTime(valeur, t, constante);
      return true;
    } catch (e) {
      if (typeof journal !== 'undefined' && journal.avertir) journal.avertir('TBX.rampExpo', e);
      return false;
    }
  }

  return { clamp, clone, rr, pick, dbEnGain, gainEnDb, melange, rampe, rampExpo };
})();
if (typeof globalThis !== 'undefined') globalThis.TBX = TBX;
if (typeof module !== 'undefined' && module.exports) module.exports = TBX;
