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

/* ---------- 3. plafond de voix par piste (RÉGLAGES › DÉVELOPPEUR) ---------- */
run('setGov(true)');
messages.length = 0;
assert.strictEqual(run('setPolyMax(4, 3)'), true, 'setPolyMax accepte 0 (AUTO) et 1 à 8');
assert.ok(messages.length === 1 && messages[0].y === 'mp' && messages[0].v === 3, 'le plafond de T5 (index 4) part tout de suite vers son synthé');
assert.strictEqual(run('polyChoisi(4)'), 3);
assert.strictEqual(run('polyChoisi(5)'), 0, 'AUTO par défaut');
assert.strictEqual(run('polyPlafond(4)'), 3);
assert.strictEqual(run('polyPlafond(5)'), 0);
assert.deepStrictEqual(JSON.parse(stockage['tambour5.dev.polyMax']), [0, 0, 0, 0, 3, 0, 0, 0], 'le choix est gardé par appareil');
for (const mauvais of ['setPolyMax(4, 9)', 'setPolyMax(4, -1)', 'setPolyMax(4, 3.5)', 'setPolyMax(8, 2)', 'setPolyMax(-1, 2)']) {
  assert.strictEqual(run(mauvais), false, mauvais + ' doit être refusé');
}
assert.strictEqual(run('polyChoisi(4)'), 3, 'un refus ne change pas le réglage');
run('ECO = true');
assert.strictEqual(run('polyPlafond(4)'), 3, 'le réglage de 3 reste plus serré que l’éco (4)');
assert.strictEqual(run('polyPlafond(5)'), 4, 'sans réglage, l’éco plafonne à 4');
run('ECO = false');

// le régulateur et la qualité priment : le plus serré des plafonds gagne, et un réglage ne relève jamais le régulateur
run('GOV.niv = 0; setGov(true); LOAD.v = 0.9; GOV.hi = 0; GOV.lo = 0');
messages.length = 0;
for (let i = 0; i < 4; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 1);
assert.deepStrictEqual(messages.map((m) => m.v).sort((a, b) => a - b), [3, 6, 6], 'palier 1 (6 voix) : T5 garde son plafond de 3');
messages.length = 0;
assert.strictEqual(run('setPolyMax(5, 5)'), true);
assert.deepStrictEqual(messages.map((m) => m.v), [5], 'le réglage de T6 (5) s’applique sous le régulateur (6)');
messages.length = 0;
assert.strictEqual(run('setPolyMax(5, 7)'), true);
assert.deepStrictEqual(messages.map((m) => m.v), [6], 'le régulateur reste prioritaire : 6 et non 7');
messages.length = 0;
for (let i = 0; i < 4; i++) run('govTick()');
assert.strictEqual(run('GOV.niv'), 2);
assert.deepStrictEqual(messages.map((m) => m.v).sort((a, b) => a - b), [3, 4, 4], 'palier 2 (4 voix) : T5 garde 3, T6 redescend à 4, T8 à 4');
messages.length = 0;
assert.strictEqual(run('setPolyMax(5, 0)'), true);
assert.deepStrictEqual(messages.map((m) => m.v), [4], 'AUTO suit le plafond courant du régulateur (4)');
assert.strictEqual(run('setPolyMax(5, 2)'), true);
assert.strictEqual(run('polyPlafond(5)'), 2);

// le réglage est relu au chargement suivant du moteur (même stockage de l’appareil)
{
  const ctxP = vm.createContext({
    console, Math, setInterval: () => 0, clearInterval() {},
    NV: 8, KIND: ['drum', 'drum', 'drum', 'drum', 'fm', 'fm', 'fm', 'fm'], nodes: Array(8).fill(null),
    LOAD: { v: 0, rc: 0, lag: 0, src: '' }, ECO: false, MOY: false, O: null, LIVE: {},
    STORE: { lireTexte: (k) => (k in stockage ? stockage[k] : null), ecrireTexte: (k, v) => { stockage[k] = v; } }
  });
  vm.runInContext(lire('sources/moteur/04a-regulateur.js'), ctxP, { filename: 'sources/moteur/04a-regulateur.js' });
  assert.strictEqual(vm.runInContext('polyChoisi(4)', ctxP), 3, 'T5 = 3 relu après rechargement');
  assert.strictEqual(vm.runInContext('polyChoisi(5)', ctxP), 2, 'T6 = 2 relu après rechargement');
  assert.strictEqual(vm.runInContext('polyChoisi(0)', ctxP), 0, 'AUTO relu après rechargement');
}

// le panneau RÉGLAGES › DÉVELOPPEUR expose le réglage (TAMBOUR SYNTHÉ) et le moteur compose le plafond hors ligne
const uiDev = lire('interface/ui-dev.js');
assert.ok(uiDev.includes('TB.maxPoly') && uiDev.includes('POLYPHONIE MAX / PISTE'), 'le panneau DÉVELOPPEUR doit afficher le réglage POLYPHONIE MAX / PISTE');
assert.ok(lire('sources/moteur/04-contexte-audio.js').includes('const mp=O?polyChoisi(i):polyPlafond(i)'), 'mkNode doit composer le plafond en direct et l’appliquer au rendu hors ligne');

console.log('✓ voix : plafond d\'unison, message mp, régulateur de charge, plafond par piste, anticipation adaptative');
