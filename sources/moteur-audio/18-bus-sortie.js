/* ===================== briques/bus/sortie.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : SORTIE
 * Dernier gain avant ctx.destination. La brique branche elle-même la destination :
 * le plan n'a pas besoin de connaître le contexte.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  TA.definir({
    id: 'bus.sortie',
    nom: 'Sortie',
    famille: 'bus',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: { gain: { defaut: 1, min: 0, max: 2 } },
    creer(ctx, options) {
      const g = ctx.createGain();
      g.gain.value = options.params.gain;
      g.connect(ctx.destination);
      return {
        entree: g,
        sorties: { out: g },
        regler(nom, valeur, t) { if (nom === 'gain') lisser(g.gain, +valeur, 0.012, t == null ? ctx.currentTime : t); },
        etat() { return { gain: g.gain.value, destination: true }; },
        liberer() { try { g.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-18-bus-sortie', e); } },
      };
    },
  });
})(globalThis);

