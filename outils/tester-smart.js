#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — tests des modes intelligents (SMART) : presets générés, routage des pistes,
 * motifs (accord, strum, auto, évolution, tambour) et anti-répétition.
 * Les trois sources réelles sont chargées dans le même contexte : aléatoire, anti-répétition,
 * puis MODES DE JEU INTELLIGENTS.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const { TB_RNG } = require(path.join(ROOT, 'moteur', 'schema-params.js'));

const sandbox = { console, TB_RNG };
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of ['moteur/aleatoire.js', 'moteur/anti-repetition.js', 'moteur/modes/smartMode.js', 'moteur/modes/smartGenerateurs.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const SMART = vm.runInContext('SMART', ctx);
const REP = vm.runInContext('TB_REPETITION', ctx);
const STY = vm.runInContext('TB_STYLES', ctx);

/* 0. données et API exposées */
assert.ok(STY && STY.STY_303 && STY.STY_303.acid, 'STY_303 doit être exporté par TB_STYLES');
assert.strictEqual(typeof SMART.genererPourInstrument, 'function');
assert.strictEqual(typeof SMART.genererInstrument, 'function');
assert.strictEqual(typeof SMART.genererPresetDrum, 'function');
assert.strictEqual(typeof SMART.genererPreset303, 'function');

/* 1. preset FM guitare + strum (mode par défaut du routage) */
const g = SMART.genererPourInstrument('GUITARE-NYLON-02');
assert.ok(g && g.preset && g.motif, 'GUITARE : résultat complet');
assert.strictEqual(g.motif.type, 'strum', 'GUITARE : strum par défaut');
assert.ok(g.motif.notes.length >= 3, 'GUITARE : plusieurs notes égrenées');
assert.ok(g.motif.pattern && g.motif.speed, 'GUITARE : motif et vitesse de strum');

/* 2. piano + accord 7ème */
const p = SMART.genererPourInstrument('PIANO-FELT-01', 'accord', { accordType: '7ème' });
assert.ok(p && p.motif.type === 'accord' && p.motif.notes.length >= 4, 'PIANO : accord 7ème');

/* 3. cordes + auto */
const c = SMART.genererPourInstrument('CORDES-LEGATO-03', 'auto');
assert.ok(c.motif.principale && c.motif.cordes, 'CORDES : accompagnement orchestre');

/* 4. batterie + pattern multi-pistes + caractère */
const b = SMART.genererPourInstrument('T1-BLN', 'tambour', { char: 'lofi' });
assert.ok(b.motif.tracks && b.motif.tracks.length >= 2, 'T1-BLN : au moins deux pistes');
assert.ok(b.motif.tracks.every((t) => t.events.length && t.preset), 'T1-BLN : pistes remplies');
for (const t of Object.keys(b.motif.meta)) {
  for (const v of Object.values(b.motif.meta[t])) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), 'T1-BLN : méta sans NaN (' + t + ')');
  }
}

/* 5. 303 + bassline */
const a = SMART.genererPourInstrument('T3-303', 'tambour');
assert.ok(a.preset && a.preset.p.cut != null, 'T3-303 : cutoff généré');
assert.ok(a.preset.p.acut != null && a.preset.p.ares != null, 'T3-303 : noms canoniques du module');
assert.ok(Array.isArray(a.motif.notes) && a.motif.notes.length, 'T3-303 : figure tambour');

/* 6. animal + évolution */
const an = SMART.genererPourInstrument('T6-ANIMAUX', 'evolution');
assert.ok(an.motif.type === 'evolution' && an.motif.couches.length >= 2, 'ANIMAUX : couches cumulées');
assert.ok(an.motif.notes.length >= 2 && an.motif.notes.every((e) => typeof e.note === 'number'), 'ANIMAUX : notes MIDI');

/* 7. anti-répétition : deux appels consécutifs diffèrent */
REP.vider();
const p1 = SMART.genererPourInstrument('T8-FM', 'accord');
const p2 = SMART.genererPourInstrument('T8-FM', 'accord');
assert.ok(p1 && p2, 'T8-FM : deux tirages');
assert.ok(p1.preset.nom !== p2.preset.nom || JSON.stringify(p1.preset.p) !== JSON.stringify(p2.preset.p),
  'T8-FM : anti-répétition');

/* 8. mode aléatoire */
const modes = ['accord', 'strum', 'auto', 'evolution', 'tambour'];
for (const m of modes) {
  const r = SMART.genererPourInstrument('T8-FM', m);
  assert.ok(r && r.motif && r.motif.type === m, 'T8-FM : mode ' + m);
}

/* 9. autres routes : voix, TTS, FM cuivre, nappe */
assert.ok(SMART.genererPourInstrument('T2-VOIX', 'auto').motif.type === 'auto');
assert.ok(SMART.genererPourInstrument('T7-TTS', 'auto').preset.nom);
assert.ok(SMART.genererPourInstrument('FUTE-BOIS-04', 'auto').preset.nom);
assert.ok(SMART.genererPourInstrument('T4-BLN').motif.tracks, 'T4-BLN : motif tambour par défaut');

/* 10. kit sur plusieurs mesures */
const kit = SMART.genererKitTambour('rock', { mesures: 2 });
assert.strictEqual(kit.patterns.length, 2);
assert.ok(kit.patterns[1].tracks.some((t) => t.events.some((e) => e.timing >= 1)), 'mesure 2 décalée');

console.log('✓ tests SMART : routage, presets générés, motifs et anti-répétition');
