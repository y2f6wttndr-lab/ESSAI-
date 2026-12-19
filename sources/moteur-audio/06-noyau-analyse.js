/* ===================== noyau/analyse.js ===================== */
/* TAMBOUR — moteur audio isolé · ANALYSE
 * VU, forme d'onde et niveau par piste, sans dépendre de l'interface.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const tampon = typeof Float32Array !== 'undefined' ? new Float32Array(2048) : null;

  function creerAnalyse(ctx, opts) {
    opts = opts || {};
    const an = ctx.createAnalyser();
    an.fftSize = opts.fft || 1024;
    if (opts.lissage != null) an.smoothingTimeConstant = opts.lissage;
    return an;
  }

  function niveau(analyser) {
    if (!analyser) return -180;
    const a = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(a);
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * a[i];
    return 10 * Math.log10(s / a.length + 1e-12);
  }

  function forme(analyser, arr) {
    if (!analyser) return null;
    const a = arr || tampon || new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(a);
    return a;
  }

  function crete(analyser) {
    const a = forme(analyser);
    let p = 0;
    if (!a) return 0;
    for (let i = 0; i < a.length; i++) { const v = a[i] < 0 ? -a[i] : a[i]; if (v > p) p = v; }
    return p;
  }

  TA.analyse = Object.freeze({ creerAnalyse, niveau, forme, crete });
})(globalThis);

