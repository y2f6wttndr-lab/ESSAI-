#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — tests unitaires du schéma et du RNG de génération (R1–R7).
 * Le moteur réel est exercé par outils/audit-coherence.js.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const { TB_RNG, PARAM_SCHEMA, TB_SOUND } = require(path.join(ROOT, 'moteur', 'schema-params.js'));
const REP = require(path.join(ROOT, 'moteur', 'anti-repetition.js'));

function defauts(famille) {
  const out = {};
  for (const [k, d] of Object.entries(PARAM_SCHEMA[famille])) {
    if (d.type) continue;
    out[k] = d.defaut;
  }
  return out;
}
const optionsDrum = { sr: 48000, frequence: () => 200 };

/* R5/R6 : toutes les familles présentes et plages bornées */
for (const f of ['drum', 'voix', 'animal', 'nappe', 'fm', 'acid', 'bassline', 'acoustique', 'sample', 'tts', 'module']) {
  assert.ok(PARAM_SCHEMA[f], 'schéma absent pour ' + f);
}
assert.ok(PARAM_SCHEMA.fm.ops.ops.ratio);

/* graine : reproductible, et une autre graine change la suite */
TB_RNG.graine(123);
const a = [TB_RNG.random(), TB_RNG.random(), TB_RNG.random()];
TB_RNG.graine(123);
const b = [TB_RNG.random(), TB_RNG.random(), TB_RNG.random()];
assert.deepStrictEqual(a, b);
TB_RNG.graine(124);
assert.notStrictEqual(TB_RNG.random(), a[0]);

/* R1 : un tirage valide passe, une valeur hors plage est refusée */
const drum = { type: 'drum', style: 'rockkick', p: defauts('drum') };
assert.strictEqual(TB_SOUND.validerParams('drum', drum, optionsDrum).ok, true);
const hors = { type: 'drum', style: 'rockkick', p: Object.assign({}, drum.p, { tune: 2 }) };
assert.ok(TB_SOUND.validerParams('drum', hors, optionsDrum).raisons.includes('tune hors plage'));
const muet = { type: 'drum', style: 'rockkick', p: Object.assign({}, drum.p, { decay: 0 }) };
assert.ok(TB_SOUND.validerParams('drum', muet, optionsDrum).raisons.includes('decay inaudible'));

/* R2 : filtre sous le fondamental et enveloppe contradictoire */
const voix = { type: 'voix', root: 60, style: 'fr', p: defauts('voix') };
assert.strictEqual(TB_SOUND.validerParams('voix', voix).ok, true);
const filtre = { type: 'voix', root: 60, style: 'fr', p: Object.assign({}, voix.p, { cut: 100 }) };
assert.ok(TB_SOUND.validerParams('voix', filtre).raisons.includes('filtre sous le fondamental'));
const enveloppe = { type: 'voix', root: 60, style: 'fr', p: Object.assign({}, voix.p, { dec: .02, rel: .5 }) };
assert.ok(TB_SOUND.validerParams('voix', enveloppe).raisons.includes('decay court avec release long'));
const aigu = { type: 'voix', root: 120, style: 'fr', p: defauts('voix') };
assert.ok(TB_SOUND.validerParams('voix', aigu).raisons.includes('marge de Nyquist insuffisante'));

/* R1/R4 : huit essais maximum, re-tirage puis repli (le repli est du ressort du moteur) */
const kvRej = { type: 'drum', style: 'rockkick', p: defauts('drum') };
let essai = 0;
const r0 = Object.assign({}, TB_SOUND.stats);
const rej = TB_SOUND.tenter('drum', kvRej, optionsDrum, () => {
  essai++;
  kvRej.p.tune = essai === 1 ? 2 : .5;
});
assert.strictEqual(rej.ok, true);
assert.strictEqual(rej.essais, 2);
assert.strictEqual(TB_SOUND.stats.rejets - r0.rejets, 1);
const rExc = TB_SOUND.tenter('drum', { type: 'drum', style: 'rockkick', p: defauts('drum') }, optionsDrum, () => { throw new Error('boom'); });
assert.strictEqual(rExc.ok, false);
assert.strictEqual(rExc.essais, 8);
assert.ok(rExc.raisons[0].includes('exception'));

/* R3 : même style ⇒ ancre bornée ; changement de style ⇒ tirage libre */
const kvAncre = { type: 'drum', style: 'rockkick', p: defauts('drum') };
let n = 0;
TB_SOUND.tenter('drum', kvAncre, optionsDrum, () => { kvAncre.p.tune = n++ === 0 ? .5 : .9; });
const rAncre = TB_SOUND.tenter('drum', kvAncre, optionsDrum, () => { kvAncre.p.tune = .9; });
assert.strictEqual(rAncre.ok, true);
assert.strictEqual(kvAncre.p.tune, .66, 'l’ancre doit borner tune à ±0,16');
assert.ok(rAncre.ancrage > 0);
kvAncre.style = 'snap';
TB_SOUND.tenter('drum', kvAncre, optionsDrum, () => { kvAncre.p.tune = .9; });
assert.strictEqual(kvAncre.p.tune, .9, 'un autre style doit pouvoir changer le corps spectral');

/* R5 : les champs inconnus remontent à l'audit */
assert.deepStrictEqual(TB_SOUND.champsInconnus('drum', { p: { inconnu: 1, tune: .5 } }), ['inconnu']);
assert.deepStrictEqual(TB_SOUND.champsOpsInconnus({ p: { ops: [{ ratio: 1, mystere: 2 }] } }), ['mystere']);

/* E1/E2 : empreinte, anneau borné, mémoire projet et sélection max-min */
REP.vider();
const fpA = REP.empreinte('drum', { type: 'drum', p: defauts('drum'), style: 'rockkick' });
const fpB = REP.empreinte('drum', { type: 'drum', p: Object.assign({}, defauts('drum'), { click: 1 }), style: 'rockkick' });
assert.ok(Array.isArray(fpA) && fpA.length === 6 && fpA.every((x) => x >= 0 && x <= 1));
assert.ok(REP.distanceEntre('drum', fpA, fpB) > 0);
for (let k = 0; k < 30; k++) REP.retenir('drum', 0, [(k % 10) / 10, 0, 0, 0, 0, 0]);
assert.strictEqual(REP.anneau('drum', 0).length, REP.TAILLE);
const exporte = REP.exporter();
assert.ok(exporte.contextes['0:drum']);
REP.vider();
assert.strictEqual(REP.anneau('drum', 0).length, 0);
REP.importer(exporte);
assert.strictEqual(REP.anneau('drum', 0).length, REP.TAILLE);
REP.vider();
REP.definirSeuil(.5);
const kvSel = { type: 'drum', style: 'rockkick', p: defauts('drum') };
const optSel = { sr: 48000, frequence: () => 200, contexte: 0 };
assert.strictEqual(TB_SOUND.tenter('drum', kvSel, optSel, () => {}).ok, true);
assert.strictEqual(REP.anneau('drum', 0).length, 1);
const sSel = Object.assign({}, TB_SOUND.stats);
const rSel = TB_SOUND.tenter('drum', kvSel, optSel, () => {});
assert.strictEqual(rSel.ok, true);
assert.strictEqual(rSel.essais, 8);
assert.strictEqual(TB_SOUND.stats.selectionsMaxMin - sSel.selectionsMaxMin, 1);
REP.definirSeuil(.003);
REP.vider();
TB_SOUND.remiseAZero();

/* régression TTS : la langue reste entière et vshift signé ne devient pas 0..1 */
let tts = null;
const ctx = vm.createContext({ console, TB_MODULE: (m) => { tts = m; return m; } });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'moteur', 'modules', 'module-tts.js'), 'utf8'), ctx);
const kvTts = { type: 'tts', style: '', p: { text: 'essai' } };
tts.random(kvTts, 'ja', 1, () => .5);
assert.strictEqual(kvTts.p.lang, 3);
assert.ok(Number.isInteger(kvTts.p.lang));
tts.random(kvTts, 'robot', 1, () => .5);
assert.strictEqual(kvTts.p.vshift, -.1);

console.log('✓ tests aléatoire : schéma, graine, R1–R4, TTS');
