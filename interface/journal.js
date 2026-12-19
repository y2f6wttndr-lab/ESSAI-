/* TAMBOUR·5 — journal technique commun.
 * Un incident optionnel reste discret ; une défaillance qui peut coûter des
 * données ou du son passe par grave(). Les messages identiques d'une même zone
 * sont dédupliqués pendant 5 s.
 */
const journal = (() => {
  'use strict';
  const vus = new Map();
  let debug = false;
  try { debug = /[?&]debug(?:[=&]|$)/.test(String(location.search || '')); } catch (e) { debug = false; }

  function ecrire(niveau, zone, details) {
    try {
      const maintenant = Date.now();
      const cle = niveau + '|' + String(zone);
      const dernier = vus.get(cle);
      if (dernier != null && maintenant - dernier < 5000) return;
      vus.set(cle, maintenant);
      if (vus.size > 120) {
        for (const [k, t] of vus) if (maintenant - t >= 5000) vus.delete(k);
        if (vus.size > 240) vus.clear();
      }
      if (typeof console === 'undefined') return;
      const fn = niveau === 'grave'
        ? (console.error || console.warn || console.log)
        : (console.warn || console.log);
      if (typeof fn === 'function') fn.call(console, '[TAMBOUR:' + zone + ']', ...details);
    } catch (e) {
      return; // le journal ne doit jamais casser son appelant
    }
  }

  return {
    get debug() { return debug; },
    avertir(zone, ...details) { if (debug) ecrire('avertir', zone, details); },
    grave(zone, ...details) { ecrire('grave', zone, details); }
  };
})();
if (typeof globalThis !== 'undefined') globalThis.journal = journal;
if (typeof module !== 'undefined' && module.exports) module.exports = journal;
