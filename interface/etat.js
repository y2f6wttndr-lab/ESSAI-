/* TAMBOUR·5 — état UI observable.
 * Enveloppe l'état existant (TB.S, ST) sans le dupliquer. Les lectures passent
 * par ETAT.kit / ETAT.transport ; les abonnés reçoivent les événements ST
 * groupés sur une image d'animation (rAF, ou setTimeout hors navigateur).
 */
const ETAT = (() => {
  'use strict';
  const abonnes = new Set();
  const attente = new Map();
  let pont = false;
  let frame = 0;

  function racine() { return (typeof TB !== 'undefined' && TB && TB.S) ? TB.S : null; }
  function signaler(e) {
    if (typeof journal !== 'undefined' && journal.grave) journal.grave('etat', e);
    else if (typeof console !== 'undefined' && console.error) console.error(e);
  }
  function vider() {
    frame = 0;
    const lot = Array.from(attente.values());
    attente.clear();
    for (const e of lot) {
      for (const f of Array.from(abonnes)) {
        try { f(e.quoi, e.id); } catch (err) { signaler(err); }
      }
    }
  }
  function planifier() {
    if (frame) return;
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(vider);
    else frame = setTimeout(vider, 0);
  }
  function recevoir(quoi, id) {
    if (!abonnes.size) return;
    const cle = String(quoi) + '\u0000' + String(id == null ? '' : id);
    attente.set(cle, { quoi, id });
    planifier();
  }
  function brancher() {
    if (pont || typeof ST === 'undefined' || !ST || !Array.isArray(ST.listeners)) return;
    ST.listeners.push(recevoir);
    pont = true;
  }
  function abonner(fn) {
    if (typeof fn !== 'function') return () => {};
    brancher();
    abonnes.add(fn);
    return () => {
      abonnes.delete(fn);
      if (!abonnes.size) attente.clear();
    };
  }

  return {
    get kit() { const S = racine(); return S ? S.kit : null; },
    get transport() {
      const S = racine();
      return S ? { bpm: S.bpm, quant: S.quant, slot: S.slot, playing: !!(typeof TB !== 'undefined' && TB.playing) } : null;
    },
    abonner,
    get abonnes() { return abonnes.size; }
  };
})();
if (typeof globalThis !== 'undefined') globalThis.ETAT = ETAT;
if (typeof module !== 'undefined' && module.exports) module.exports = ETAT;
