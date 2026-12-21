#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — contrôles de la polyphonie des synthés et du régulateur de charge.
 * Sans dépendance ni navigateur : le vrai code du worklet (moteur/engine/worklet.js) et le
 * morceau moteur « 04a-regulateur » sont chargés dans des contextes VM avec des doublures minimales.
 *
 * Usage : node outils/tester-voix.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ---------- 1. worklet : plafond de voix ---------- */
const classes = {};
class ProcesseurDoublure { constructor() { this.port = { postMessage() {} }; } }
const ctxW = vm.createContext({
  console, Math, Float32Array, Float64Array, Array, Object, Map, Set,
  sampleRate: 48000, currentTime: 0, AudioWorkletProcessor: ProcesseurDoublure,
  registerProcessor(nom, cls) { classes[nom] = cls; }
});
vm.runInContext(lire('moteur/engine/worklet.js'), ctxW, { filename: 'moteur/engine/worklet.js' });
assert.ok(classes['tb-synth'], 'le processeur tb-synth doit être enregistré');

// réglages par défaut du moteur FM, fabriqués par le vrai module de réglages
const TA = {};
const ctxR = vm.createContext({ globalThis: null, Object, Math, Array, console });
ctxR.globalThis = ctxR; ctxR.TB_AUDIO = TA;
vm.runInContext(lire('sources/moteur-audio/20-sources-reglages.js'), ctxR, { filename: '20-sources-reglages.js' });
assert.ok(TA.reglagesSynth && typeof TA.reglagesSynth.pour === 'function', 'TB_AUDIO.reglagesSynth.pour attendu');

function creer(kind, surcharge, opts) {
  const params = Object.assign(TA.reglagesSynth.pour(kind), surcharge || {});
  return new classes['tb-synth']({ processorOptions: Object.assign({ kind, params }, opts || {}) });
}
const vivantes = (n) => n.tr.v.filter((v) => v.act).length;

// A. unison : le plafond de voix s'applique aussi au mode unison (vmode 3)
{
  const n = creer('fm', { vmode: 3, uniN: 8 }, { eco: true });   // éco = 4 voix au plus
  n.tr.noteOn(60, 1, 0);
  assert.ok(vivantes(n) <= 4, 'unison en éco : ' + vivantes(n) + ' voix au lieu de 4 au plus');
  const libre = creer('fm', { vmode: 3, uniN: 8 });                 // sans plafond : 8 voix
  libre.tr.noteOn(60, 1, 0);
  assert.strictEqual(vivantes(libre), 8, 'unison sans plafond : 8 voix attendues');
}

// B. message « mp » : plafond réglable en cours de jeu, retour au plafond d'origine avec 0
{
  const n = creer('fm', { vmode: 0, poly: 8 });
  n.apply({ y: 'mp', v: 3 });
  assert.strictEqual(n.tr.maxPoly, 3, 'le message mp doit poser maxPoly');
  for (const note of [60, 62, 64, 65, 67, 69]) n.tr.noteOn(note, 1, 0);
  assert.ok(vivantes(n) <= 3, 'polyphonie plafonnée à 3 : ' + vivantes(n) + ' voix vivantes');
  n.apply({ y: 'mp', v: 0 });
  assert.ok(!n.tr.maxPoly, 'mp = 0 doit lever le plafond');
  const u = creer('fm', { vmode: 3, uniN: 8 });
  u.apply({ y: 'mp', v: 4 });
  u.tr.noteOn(60, 1, 0);
  assert.ok(vivantes(u) <= 4, 'unison plafonné à 4 par mp : ' + vivantes(u));
}

/* ---------- 2. régulateur de charge (fil principal) ---------- */
const messages = [];
const doublureNoeud = (nouveau) => nouveau
  ? { _nouveau: 1, _kind: 'fm', envoyer: (m) => messages.push(m) }
  : { _kind: 'fm', port: { postMessage: (m) => messages.push(m) } };
const stockage = {};
const ctxM = vm.createContext({
  console, Math, setInterval: () => 0, clearInterval() {},
  NV: 8, KIND: ['drum', 'drum', 'drum', 'drum', 'fm', 'fm', 'fm', 'fm'],
  nodes: [null, null, null, null, doublureNoeud(true), doublureNoeud(false), null, doublureNoeud(true)],
  LOAD: { v: 0, rc: 1, lag: 0, src: 'audio' }, ECO: false, MOY: false, O: null, LIVE: {},
  STORE: { lireTexte: (k) => (k in stockage ? stockage[k] : null), ecrireTexte: (k, v) => { stockage[k] = v; } }
});
vm.runInContext(lire('sources/moteur/04a-regulateur.js'), ctxM, { filename: 'sources/moteur/04a-regulateur.js' });
const run = (code) => vm.runInContext(code, ctxM);

// anticipation : 160 ms au calme, jamais au-delà de 260 ms
assert.strictEqual(run('lookAhead()'), 0.16);
run('LOAD.lag = 1000');
assert.ok(Math.abs(run('lookAhead()') - 0.26) < 1e-9, 'anticipation bornée à 260 ms');
run('LOAD.lag = 0');

// charge soutenue : monte d'un palier après 4 relevés (2 s), pas avant
run('LOAD.v = 0.9');
for (let i = 0; i < 3; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 0, 'pas de palier avant 2 s de charge');
run('govTick()');
assert.strictEqual(run('GOV.niv'), 1, 'premier palier après 2 s');
assert.ok(messages.length === 3 && messages.every((m) => m.y === 'mp' && m.v === 6), 'mp = 6 envoyé aux 3 synthés');

// zone neutre (entre .45 et .75) : aucun mouvement, aucun message
messages.length = 0;
run('LOAD.v = 0.6');
for (let i = 0; i < 60; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 1);
assert.strictEqual(messages.length, 0, 'zone neutre : pas de va-et-vient');

// retour au calme : redescend seulement après 10 s, vers le plafond d'origine (0 = pas de plafond)
run('LOAD.v = 0.2');
for (let i = 0; i < 19; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 1, 'pas de retour avant 10 s');
run('govTick()');
assert.strictEqual(run('GOV.niv'), 0);
assert.ok(messages.length === 3 && messages.every((m) => m.y === 'mp' && m.v === 0), 'mp = 0 : plafond d\'origine rétabli');

// plafonds de qualité conservés : en éco (4 voix), jamais relevés par le régulateur
run('ECO = true');
messages.length = 0;
run('GOV.niv = 0; LOAD.v = 0.9');
for (let i = 0; i < 4; i++) run('govTick()');
assert.ok(messages.every((m) => m.v <= 4), 'en éco, le plafond reste à 4 au plus');
run('LOAD.v = 0.2');
messages.length = 0;
for (let i = 0; i < 20; i++) run('govTick()');
assert.ok(messages.length === 0 || messages.every((m) => m.v === 4), 'en éco, le retour au calme rétablit 4 voix et non « sans plafond »');
run('ECO = false');

// sans mesure fiable du rendu audio (pas de renderCapacity) : le régulateur ne bouge pas
run('GOV.niv = 0; LOAD.rc = 0; LOAD.v = 1');
messages.length = 0;
for (let i = 0; i < 10; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 0, 'sans renderCapacity, pas de régulation');
run('LOAD.rc = 1');

// interrupteur : désactivé, le régulateur rend le plafond d'origine et mémorise le choix
run('LOAD.v = 0.9');
for (let i = 0; i < 4; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 1);
messages.length = 0;
run('setGov(false)');
assert.strictEqual(run('GOV.niv'), 0);
assert.strictEqual(stockage['tambour5.regulateur'], 'non');
assert.ok(messages.length === 3 && messages.every((m) => m.v === 0));
for (let i = 0; i < 10; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 0, 'désactivé : aucun palier');

console.log('✓ voix : plafond d\'unison, message mp, régulateur de charge, anticipation adaptative');
