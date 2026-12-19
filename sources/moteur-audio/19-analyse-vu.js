/* ===================== briques/analyse/vu.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : ANALYSEUR
 * Un passe-plat qui mesure : l'analyseur est traversé par le signal (Web Audio).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  TA.definir({
    id: 'analyse.vu',
    nom: 'VU',
    famille: 'analyse',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: { fft: { defaut: 1024, min: 32, max: 32768 } },
    creer(ctx, options) {
      const an = ctx.createAnalyser();
      an.fftSize = options.params.fft;
      return {
        entree: an,
        sorties: { out: an },
        niveau() { return TA.analyse.niveau(an); },
        crete() { return TA.analyse.crete(an); },
        regler(nom, valeur) { if (nom === 'fft') an.fftSize = +valeur | 0; },
        liberer() { try { an.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-19-analyse-vu', e); } },
      };
    },
  });
})(globalThis);

