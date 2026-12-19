#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — façade d'entrée MIDI.
 * Charge le module dans un contexte VM avec des sources simulées, sans port réel.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function contexteMidi(avecWebMidi, modePont) {
  const appels = { hit: 0, on: 0, off: 0, follow: 0, sync: 0, pulse: 0 };
  const navigator = {};
  if (avecWebMidi) {
    navigator.requestMIDIAccess = async () => ({ inputs: new Map(), outputs: new Map(), addEventListener() {} });
  }
  const TB = {
    S: {
      midi: { mode: 0, target: 1, drumCh: 10, pbr: 2, vcurve: 1, zone: 0, zb: 36 },
      kit: { v: [{ type: 'drum', root: 60 }, { type: 'fm', root: 60 }] }, bpm: 120
    },
    ctx: { currentTime: 0 }, KIND: ['drum', 'fm'],
    hit() { appels.hit++; }, noteOn() { appels.on++; }, noteOff() { appels.off++; },
    ctl() {}, allOff() {},
    ext: { follow() { appels.follow++; }, pulse() { appels.pulse++; } },
    sync: { set() { appels.sync++; } }
  };
  const ST = { clockIn: 2, smcNames: {}, learnMode: false, ledMode: 'notes', autoSmc: true, smcSwap: false, smcProfile: true };
  const ctx = vm.createContext({
    console, performance: { now: () => 0 },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, document: {},
    navigator, window: modePont ? { TambourMIDI: { mode: modePont } } : {},
    ST,
    UI: { toast() {}, closePop() {} }, TB,
    CTRL: { emit() {}, record() { return 0; }, recordEnd() {}, label: (x) => x, fire() {} }
  });
  for (const f of ['interface/outils-communs.js', 'interface/etat.js', 'interface/midi.js']) {
    vm.runInContext(lire(f), ctx, { filename: f });
  }
  return { ctx, MIDI: vm.runInContext('MIDI', ctx), appels, ST };
}

const dispo = contexteMidi(true, 'natif');
assert.strictEqual(dispo.MIDI.disponible, true);
assert.strictEqual(dispo.MIDI.source, 'natif');
const vus = [];
const desabonner = dispo.MIDI.onNote((e) => vus.push(e));
dispo.MIDI.test.perform({ type: 'note', on: true, pk: 'essai', ch: 1, num: 64, val: 0.8, tg: 1 });
dispo.MIDI.test.perform({ type: 'note', on: false, pk: 'essai', ch: 1, num: 64, val: 0, tg: 1 });
assert.strictEqual(dispo.appels.on, 1);
assert.strictEqual(dispo.appels.off, 1);
assert.strictEqual(vus.length, 2, 'onNote doit recevoir le note-on et le note-off');
assert.strictEqual(vus[0].on, true);
assert.strictEqual(vus[0].piste, 1);
assert.strictEqual(vus[0].note, 64);
assert.strictEqual(vus[0].vel, 0.8);
assert.strictEqual(vus[1].on, false);
desabonner();
dispo.MIDI.test.perform({ type: 'note', on: true, pk: 'essai', ch: 1, num: 65, val: 0.8, tg: 1 });
assert.strictEqual(vus.length, 2, 'un abonné désinscrit ne doit plus recevoir de note');

const sans = contexteMidi(false, null);
assert.strictEqual(sans.MIDI.disponible, false);
assert.strictEqual(sans.MIDI.source, 'aucun');

/* suivi d'horloge : les appels répétés au moteur ne repartent pas à chaque message */
dispo.MIDI.test.onMsg([0xF8], {}, 0);
dispo.MIDI.test.onMsg([0xF8], {}, 0);
assert.strictEqual(dispo.appels.follow, 1, 'suivre l’horloge ne doit être annoncé qu’au changement');
assert.strictEqual(dispo.appels.sync, 1, 'la synchro MIDI ne doit être écrite qu’au changement');
dispo.ST.clockIn = 0;
dispo.MIDI.test.onMsg([0xF8], {}, 0);
assert.strictEqual(dispo.appels.follow, 2);
assert.strictEqual(dispo.appels.sync, 2);

/* moniteur : rien n'est formaté ni empilé tant qu'il est fermé */
assert.strictEqual(dispo.MIDI.monRev, 0);
dispo.MIDI.test.log('p', 1, 0xB0, 7, 100);
assert.strictEqual(dispo.MIDI.monRev, 0);
dispo.MIDI.setMonitor(true);
dispo.MIDI.test.log('p', 1, 0xB0, 7, 100);
assert.strictEqual(dispo.MIDI.monRev, 1);
dispo.MIDI.setMonitor(false);
dispo.MIDI.test.log('p', 1, 0xB0, 7, 100);
assert.strictEqual(dispo.MIDI.monRev, 1);

/* les consommateurs UI ne testent plus Web MIDI directement */
function walk(dir, liste = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, liste);
    else if (e.name.endsWith('.js')) liste.push(p);
  }
  return liste;
}
const midiDirect = walk(path.join(ROOT, 'interface'))
  .filter((f) => path.relative(ROOT, f) !== path.join('interface', 'midi.js'))
  .filter((f) => /navigator\.requestMIDIAccess/.test(fs.readFileSync(f, 'utf8')));
assert.deepStrictEqual(midiDirect, [], 'un consommateur inspecte encore navigator.requestMIDIAccess');

console.log('✓ tests MIDI : façade, notes simulées, désabonnement et absence d’accès direct');
