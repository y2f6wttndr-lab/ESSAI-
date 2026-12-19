/* TAMBOUR·5 — interface : positions des effets de jeu adaptées à une famille d'instruments.
 * Le bouton ADAPTÉ de l'écran EFFETS charge ces positions x ; il ne change pas le
 * placement des effets dans les barres et n'allume rien. Les valeurs sont une
 * première table de travail, à valider par écoute (voir docs/refacto/EFFETS.md).
 * Licences : GPL-3.0 (voir CREDITS.md).
 */
const FXPRESETS = (() => {
  'use strict';
  // Une position par effet, dans l'ordre TB.pfx.names (0..17).
  const POSITIONS = {
    kick:    [.35, .50, .20, .50, .45, .50, .35, .60, .20, .45, .50, .50, .50, .30, .35, .35, .50, .50],
    caisse:  [.50, .50, .35, .45, .50, .50, .50, .55, .25, .55, .50, .55, .50, .35, .35, .35, .50, .50],
    cymbale: [.25, .55, .35, .50, .55, .50, .25, .40, .20, .50, .50, .50, .45, .30, .35, .30, .50, .50],
    tomtom:  [.30, .50, .30, .50, .45, .50, .35, .50, .25, .50, .50, .50, .50, .35, .35, .35, .50, .50],
    basse:   [.40, .50, .20, .50, .40, .50, .45, .50, .25, .45, .50, .50, .50, .30, .30, .40, .50, .50]
  };
  const FAMILLES = [
    { id: 'kick', n: 'KICK' },
    { id: 'caisse', n: 'CAISSE' },
    { id: 'cymbale', n: 'CYMBALE' },
    { id: 'tomtom', n: 'TOMTON' },
    { id: 'basse', n: 'BASSE' }
  ];
  function appliquer(id) {
    const tab = POSITIONS[id];
    if (!tab) return false;
    for (let e = 0; e < tab.length; e++) {
      const k = TB.pfx.slot.indexOf(e);
      if (k >= 0) TB.pfx.set(k, null, tab[e]);
    }
    TB.save();
    return true;
  }
  return { familles: FAMILLES, positions: POSITIONS, appliquer };
})();
