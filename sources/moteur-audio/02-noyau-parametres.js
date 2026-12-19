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

  // courbe de fader : 0 = DOUCE (puissance constante), 1 = SCRATCH (coupure franche aux extrémités).
  // Même loi que le crossfader du mode DJ : sin(x·π/2) d'un côté, rampe bornée par la largeur de coupure de l'autre.
  function courbeFader(x, c) {
    x = clamp(x == null ? 0 : x, 0, 1);
    c = clamp(c == null ? 0 : c, 0, 1);
    if (!c) return Math.sin(x * Math.PI / 2);
    const largeur = 0.03 + 0.97 * (1 - c) * (1 - c);
    return clamp(x / largeur, 0, 1);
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
