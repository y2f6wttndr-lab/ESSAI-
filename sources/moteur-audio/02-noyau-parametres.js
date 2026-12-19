/* ===================== noyau/parametres.js ===================== */
/* TAMBOUR — moteur audio isolé · OUTILS DE PARAMÈTRES
 *
 * Tous les réglages passent par les mêmes fonctions :
 *  - lisser() reproduit le comportement du moteur d'origine (setTargetAtTime, 12 ms
 *    par défaut, avec mémorisation de la dernière valeur pour ne pas empiler des
 *    événements d'automation identiques) ;
 *  - courbe() fabrique la courbe de saturation (WaveShaper) ;
 *  - les conversions dB / gain et les bornes sont partagées.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const { clamp, dbEnGain, gainEnDb, melange, rampe } = TBX;

  // même contrat que le moteur d'origine : (AudioParam, valeur, constante de temps)
  function lisser(param, valeur, tc, t) {
    if (!param) return;
    tc = tc || 0.012;
    if (param._tv === valeur && param._tc === tc) return;
    param._tv = valeur;
    param._tc = tc;
    if (t == null) t = 0;
    try {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else {
        const x = param.value;
        param.cancelScheduledValues(t);
        param.setValueAtTime(x, t);
      }
    } catch (e) { /* un AudioParam de test peut ne pas tout offrir */ }
    if (param.setTargetAtTime) param.setTargetAtTime(valeur, t, tc);
    else param.value = valeur;
  }

  function poser(param, valeur) {
    if (!param) return;
    if (param.setValueAtTime) param.setValueAtTime(valeur, 0);
    else param.value = valeur;
  }

  // courbe de saturation normalisée : tanh(k·x)/tanh(k)
  function courbe(k) {
    const n = 2048;
    const c = new Float32Array(n);
    const d = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / d;
    }
    return c;
  }

  // [COURBE DOUCE] points de passage demandés (course du fader → gain, en %) :
  //   0 → 0 · 10 → 5 · 25 → 15 · 50 → 25 · 75 → 50 · 100 → 100.
  // Interpolation d'Hermite monotone (PCHIP) : la courbe passe exactement par ces points, sans dépassement.
  const DOUCE_X = [0, 0.10, 0.25, 0.50, 0.75, 1.00];
  const DOUCE_Y = [0, 0.05, 0.15, 0.25, 0.50, 1.00];
  const DOUCE_M = [0.4333333333, 0.5660377358, 0.5106382979, 0.5714285714, 1.3333333333, 2.5];
  function courbeDouce(x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let k = 0;
    while (k < DOUCE_X.length - 2 && x > DOUCE_X[k + 1]) k++;
    const h = DOUCE_X[k + 1] - DOUCE_X[k], t = (x - DOUCE_X[k]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * DOUCE_Y[k] + (t3 - 2 * t2 + t) * DOUCE_M[k] * h
      + (-2 * t3 + 3 * t2) * DOUCE_Y[k + 1] + (t3 - t2) * DOUCE_M[k + 1] * h;
  }

  // courbe de fader : 0 = DOUCE (courbe progressive définie ci-dessus, f(0) = 0, f(1) = 1),
  // 1 = SCRATCH (coupure franche aux extrémités : rampe bornée par la largeur de coupure).
  // Le réglage intermédiaire fond les deux lois ; dans tous les cas f(0) = 0 et f(1) = 1.
  function courbeFader(x, c) {
    x = clamp(x == null ? 0 : x, 0, 1);
    c = clamp(c == null ? 0 : c, 0, 1);
    const douce = courbeDouce(x);
    if (c <= 0) return douce;
    const largeur = 0.03 + 0.97 * (1 - c) * (1 - c);
    const scratch = clamp(x / largeur, 0, 1);
    return douce + (scratch - douce) * c;
  }

  // bornes d'un paramètre décrit dans une brique
  function borner(description, valeur) {
    const min = description && description.min != null ? description.min : -Infinity;
    const max = description && description.max != null ? description.max : Infinity;
    return valeur < min ? min : valeur > max ? max : valeur;
  }

  // fusionne des réglages partiels avec des valeurs par défaut, sans muter
  function reglages(defauts, partiel) {
    return Object.assign({}, defauts || {}, partiel || {});
  }

  TA.parametres = Object.freeze({
    clamp, dbEnGain, gainEnDb, melange, rampe, lisser, poser, courbe, courbeFader, borner, reglages,
    TAUX: 0.012,
  });
})(globalThis);
