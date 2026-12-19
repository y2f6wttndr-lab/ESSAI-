/* TAMBOUR·5 — REGISTRE DES INSTRUMENTS DU NOYAU
 *
 * Les instruments intégrés (VOIX, FM, ANIMAUX, NAPPES, puis les autres) sont
 * déplacés un par un dans des modules autonomes. Ce registre les reçoit sans
 * toucher à l'API publique TB_MODULE : un module intégré n'a pas besoin d'être
 * un « module sonore » visible dans la liste des types, il fournit seulement
 * son moteur DSP au worklet tb-synth.
 *
 * Un instrument intégré s'écrit :
 *   TB_INSTRUMENT({
 *     id: 'voix',
 *     dsp: function (E) { … return moteur; }   // E = { SR, TP, CR, clamp, rnd, st2r, blep, coef, ADSR, Filt }
 *   });
 *
 * Le texte de dsp(E) est copié dans le worklet par outils/assembler.js, comme
 * pour TB_MODULE. Aucune variable extérieure, aucun import.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const TB_INSTRUMENTS = {};
function TB_INSTRUMENT(m) {
  if (!m || !m.id || typeof m.dsp !== 'function') throw new Error('TB_INSTRUMENT : id et dsp(E) obligatoires');
  TB_INSTRUMENTS[m.id] = m;
  return m;
}
if (typeof self !== 'undefined') { self.TB_INSTRUMENTS = TB_INSTRUMENTS; self.TB_INSTRUMENT = TB_INSTRUMENT; }
// texte des moteurs intégrés, pour le worklet : { id: fonction }
function TB_INSTRUMENTS_DSP() {
  return '{' + Object.keys(TB_INSTRUMENTS).map((k) => JSON.stringify(k) + ':(' + TB_INSTRUMENTS[k].dsp.toString() + ')').join(',') + '}';
}
