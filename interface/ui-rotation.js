/* TAMBOUR·5 — ROTATION AUTOMATIQUE (portrait ↔ paysage).
 * L'iPad peut être tourné : debout, l'écran du mode 4 PISTES (820 × 1180) ; tourné, la façade complète (1180 × 820).
 * iOS envoie une rafale de « resize » pendant l'animation de rotation : on attend que la taille se pose, puis on
 * applique UNE fois (mode 4 PISTES, échelle, page à l'écran) et on confirme 420 ms plus tard (encoche, barre d'état).
 * RÉGLAGES › PAGES DU SMC › MODE 4 PISTES : AUTO (suit l'iPad, défaut), TOUJOURS (portrait à plat), JAMAIS.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const ROTATION = (() => {
  'use strict';
  const DELAI = 140;      // ms sans nouvel événement avant d'appliquer
  const CONFIRME = 420;   // ms : second passage, pour la zone utile (encoche) et la barre d'état qui arrivent après
  let etat = '';          // orientation POSÉE : c'est elle que lit le mode 4 PISTES (jamais la taille en cours d'animation)
  let t1 = 0, t2 = 0, pret = false;

  const mesure = () => (window.innerHeight > window.innerWidth ? 'portrait' : 'paysage');
  const orientation = () => (etat || mesure());
  const portrait = () => orientation() === 'portrait';

  // applique l'orientation POSÉE : le mode 4 PISTES entre ou sort, la page ouverte reste à l'écran, l'échelle suit
  function appliquer() {
    const o = mesure(), change = o !== etat;
    etat = o;
    try { document.documentElement.dataset.orientation = o; } catch (e) { /* rien */ }
    if (typeof UI === 'undefined' || !UI.app) return;   // UI.boot n'a pas encore posé l'appareil : rien à faire
    try { if (typeof QUATRE !== 'undefined' && QUATRE.check) QUATRE.check(); } catch (e) { console.error('rotation', e); }
    try { if (UI.fit) UI.fit(); } catch (e) { console.error('rotation', e); }
    if (change) { try { document.dispatchEvent(new CustomEvent('tb:orientation', { detail: { orientation: o } })); } catch (e) { /* rien */ } }
  }
  // regroupé : iOS déclenche plusieurs « resize » / « orientationchange » pour UNE rotation
  function planifier() { clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(appliquer, DELAI); t2 = setTimeout(appliquer, CONFIRME); }
  function demarrer() {
    // l'appel de UI.boot remesure une dernière fois : la taille est alors définitive (barres du navigateur posées)
    etat = mesure();
    try { document.documentElement.dataset.orientation = etat; } catch (e) { /* rien */ }
    if (pret) return;
    pret = true;
    window.addEventListener('resize', planifier, { passive: true });
    window.addEventListener('orientationchange', planifier, { passive: true });
    try { if (window.screen && screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', planifier); } catch (e) { /* rien */ }
    // le changement de la requête de média est le signal le plus fiable sur Safari / WKWebView
    try {
      const mq = window.matchMedia && window.matchMedia('(orientation: portrait)');
      if (mq) { if (mq.addEventListener) mq.addEventListener('change', planifier); else if (mq.addListener) mq.addListener(planifier); }
    } catch (e) { /* rien */ }
    try { if (window.visualViewport) window.visualViewport.addEventListener('resize', planifier, { passive: true }); } catch (e) { /* rien */ }
    // retour d'arrière-plan : iOS a pu changer de sens pendant que l'écran était éteint (aucun « resize » alors)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) planifier(); });
  }
  demarrer();
  return { demarrer, appliquer, planifier, portrait, orientation, etat: () => etat };
})();
