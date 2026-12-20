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
const FORMATIONS = vm.runInContext('TB_SMART_FORMATIONS', ctx);
const ROUTAGE = vm.runInContext('INSTRUMENT_ROUTING', ctx);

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

/* 11. inventaire complet des familles : chaque style du catalogue doit être couvert */
const STYLES_FM = ['cloche', 'basse', 'metal', 'orgue', 'cuivre', 'pluck', 'epiano', 'drone', 'percfm',
  'dnbreese', 'dnbneuro', 'dnbjump', 'dnbsubhyb'];
for (const s of STYLES_FM) {
  const r = SMART.genererInstrument('fm', s, 'catalogue-fm-' + s);
  assert.ok(r && r.nom && r.style === s, 'FM : style ' + s);
}

const STYLES_NAPPE = ['supersaw', 'cordes', 'cristal', 'drone', 'sombre', 'brillante', 'evolutive'];
for (const s of STYLES_NAPPE) {
  const r = SMART.genererInstrument('nappe', s, 'catalogue-nappe-' + s);
  assert.ok(r && r.nom && r.style === s, 'nappe : style ' + s);
}

const VOIX_ATTENDUS = {
  fr: ['CHANT FR', 'CHANSON FR', 'VOIX FR', 'HOMME FR', 'FEMME FR', 'ENFANT FR', 'CHŒUR FR', 'NARRATEUR US', 'SOUFFLE FR'],
  voyelle: [],
  parle: ['NIGHT EN', 'KAGE JA', 'ECHO EN', 'VOIX FR', 'NARRATEUR US'],
  choeur: ['WORD CHOIR', 'CHORALE', 'HALO', 'CHŒUR FR'],
  chuchote: ['WHISPER JA', 'MURMURE', 'SOUFFLE FR'],
  robot: ['ROBOT EN'],
  chant: ['CANTOR ES', 'CANTORA ES', 'SINGER EN', 'UTA JA', 'AME ES', 'LAMENTO ES', 'CHANT FR', 'CHANSON FR', 'HOMME FR', 'FEMME FR', 'ENFANT FR'],
  scat: ['SCAT EN'],
  enfant: ['ENFANT FR'],
  geant: []
};
for (const [s, attendus] of Object.entries(VOIX_ATTENDUS)) {
  const r = SMART.genererInstrument('voix', s, 'catalogue-voix-' + s);
  assert.ok(r && r.style === s, 'voix : style ' + s);
  if (attendus.length) assert.ok(attendus.includes(r.nom), 'voix ' + s + ' : preset ' + r.nom);
  else assert.ok(r.nom === s && r.p && Object.keys(r.p).length > 0, 'voix ' + s + ' : généré depuis VSTY');
}

const ANIMAUX_ATTENDUS = {
  oiseau: ['CMOS BIRD', 'CMOS TRILL', 'CANARY', 'CARDINAL', 'DOVE', 'OWL', 'PEEPER', 'BIRD GLASS', 'NIGHT BIRD'],
  insecte: ['CRICKET', 'TREE CRICKT', 'KATYDID', 'CICADA', 'CMOS BUG', 'INSECT 2'],
  grenouille: ['TREEFROG', 'TOAD', 'BULLFROG', 'PEEPER', 'GLASS FROG', 'FROG METAL'],
  mammifere: ['WOLF', 'DOG BARK', 'ROAR', 'PURR', 'BEAST 2', 'DEEP WHALE', 'CMOS MONKEY', 'IRON BEAST'],
  vol: ['MOSQUITO', 'BEE', 'FLY', 'BAT'],
  machine: ['CMOS BIRD', 'CMOS TRILL', 'CMOS MONKEY', 'CMOS BUG', 'SONAR', 'IRON BEAST']
};
for (const [s, attendus] of Object.entries(ANIMAUX_ATTENDUS)) {
  const vus = new Set();
  for (let k = 0; k < 12; k++) {
    const r = SMART.genererInstrument('animal', s, 'catalogue-animal-' + s);
    assert.ok(r && attendus.includes(r.nom), 'animal ' + s + ' : preset ' + (r && r.nom));
    vus.add(r.nom);
  }
  assert.ok(vus.size >= 2, 'animal ' + s + ' : plusieurs presets possibles');
}

for (const s of ['acid', 'squelch', 'deep']) {
  const r = SMART.genererPreset303(s, 'catalogue-acid-' + s);
  assert.ok(r && r.p.cut != null && r.p.acut != null && r.p.ares != null, '303 : style ' + s);
  assert.ok(r.p.wave === 0 || r.p.wave === 1, '303 : wave entier ' + s);
}

/* 12. routage : le mode par défaut de chaque piste est celui du catalogue */
const ROUTAGE_ATTENDU = {
  'T1-BLN': 'tambour', 'T4-BLN': 'tambour', 'T5-BLN': 'tambour',
  'T2-VOIX': 'auto', 'T3-303': 'tambour', 'T6-ANIMAUX': 'evolution', 'T7-TTS': 'auto',
  'T8-FM': 'accord', 'PIANO-FELT-01': 'accord', 'GUITARE-NYLON-02': 'strum',
  'CORDES-LEGATO-03': 'auto', 'FUTE-BOIS-04': 'auto'
};
for (const [pid, mode] of Object.entries(ROUTAGE_ATTENDU)) {
  const r = SMART.genererPourInstrument(pid);
  assert.ok(r && r.motif && r.motif.type === mode, 'routage ' + pid + ' : ' + mode);
}

/* 13. formations intelligentes du panneau SONS (ÉDITION) */
assert.ok(Array.isArray(FORMATIONS) && FORMATIONS.length >= 6, 'liste des formations');
for (const f of FORMATIONS) {
  if (f.id === 'SURPRISE') continue;
  const route = ROUTAGE[f.id];
  assert.ok(route && route.type && route.motifDefaut, 'formation routée : ' + f.id);
  const r = SMART.genererPourInstrument(f.id);
  assert.ok(r && r.motif && r.motif.type === route.motifDefaut, 'formation générée : ' + f.id);
  assert.ok(r.cfg && r.preset, 'formation complète (preset + cfg) : ' + f.id);
  assert.ok(['drum', 'fm', 'nappe', 'voix', 'animal', 'acid'].includes(r.famille), 'famille connue : ' + f.id);
}
const hh = SMART.genererPourInstrument('HI-HAT-LOOP');
assert.ok(hh.famille === 'drum' && hh.motif.tracks.length === 1 && hh.motif.tracks[0].piste === 'hat',
  'HI-HAT-LOOP : une seule piste charleston');
const a303 = SMART.genererPourInstrument('303-ARPEGE');
assert.ok(a303.motif.type === 'accord' && a303.motif.notes.length >= 3, '303-ARPEGE : accord égrené');
const base = SMART.genererPourInstrument('BASSE-ACOUSTIQUE');
assert.ok(base.motif.type === 'auto' && Array.isArray(base.motif.basse), 'BASSE-ACOUSTIQUE : ligne de basse');

/* 14. interface · application d'une formation sur une piste (stubs TB/ETAT) */
vm.runInContext(fs.readFileSync(path.join(ROOT, 'interface', 'smart-formations.js'), 'utf8'), ctx,
  { filename: 'interface/smart-formations.js' });
vm.runInContext(`
  globalThis.stub = { calls: [] };
  globalThis.ETAT = {
    kit: { v: Array.from({ length: 8 }, () => ({ type: 'voix', root: 60, p: {}, style: '', preset: '' })) },
    transport: { bpm: 120 }
  };
  globalThis.UI = { kitRev: 0 };
  globalThis.CTRL = { emit: function () {} };
  globalThis.TB = {
    ctx: null, S: { bpm: 120 },
    setType: function (i, t) { ETAT.kit.v[i].type = t; stub.calls.push('setType:' + t); return true; },
    voice: {
      get: function (i) { return JSON.parse(JSON.stringify(ETAT.kit.v[i])); },
      set: function (i, o) { ETAT.kit.v[i] = o; stub.calls.push('voice.set:' + o.type); return true; }
    },
    preset: {
      list: function (kind) {
        if (kind === 'fm') return Object.keys(TB_STYLES.FPRE);
        if (kind === 'nappe') return Object.keys(TB_STYLES.NPRE);
        if (kind === 'voix') return Object.keys(TB_STYLES.VPRE);
        if (kind === 'animal') return Object.keys(TB_STYLES.APRE);
        return [];
      },
      module: function (i, n) { stub.calls.push('preset.fm:' + n); return true; },
      voix: function (i, n) { stub.calls.push('preset.voix:' + n); return true; },
      animal: function (i, n) { stub.calls.push('preset.animal:' + n); return true; }
    },
    hit: function () {}, noteOn: function () {}, noteOff: function () {}
  };
`, ctx);
const SMARTFORM = vm.runInContext('SMARTFORM', ctx);
assert.ok(SMARTFORM && SMARTFORM.est('PIANO-ACCORD'), 'formations exposées à l’interface');
const piano = SMARTFORM.genererPourPiste(0, 'PIANO-ACCORD');
assert.ok(piano && piano.formation === 'PIANO-ACCORD', 'PIANO-ACCORD appliqué');
assert.strictEqual(vm.runInContext('ETAT.kit.v[0].type', ctx), 'fm', 'type changé vers FM');
assert.ok(vm.runInContext("stub.calls.includes('preset.fm:PIANO ÉLEC')", ctx), 'preset FM nommé appliqué');
vm.runInContext('stub.calls.length = 0;', ctx);
const hh2 = SMARTFORM.genererPourPiste(0, 'HI-HAT-LOOP');
assert.ok(hh2 && hh2.formation === 'HI-HAT-LOOP', 'HI-HAT-LOOP appliqué');
assert.strictEqual(vm.runInContext('ETAT.kit.v[0].type', ctx), 'drum', 'type changé vers batterie');
assert.ok(vm.runInContext("stub.calls.includes('voice.set:drum')", ctx), 'preset batterie copié dans le voice');
vm.runInContext('stub.calls.length = 0;', ctx);
const acid = SMARTFORM.genererPourPiste(0, '303-ARPEGE');
assert.ok(acid && acid.formation === '303-ARPEGE', '303-ARPEGE appliqué');
assert.strictEqual(vm.runInContext('ETAT.kit.v[0].type', ctx), 'acid', 'type changé vers 303');
assert.ok(vm.runInContext("stub.calls.includes('voice.set:acid')", ctx), 'preset 303 copié dans le voice');
const surprise = SMARTFORM.genererPourPiste(7, 'SURPRISE');
assert.ok(surprise && surprise.formation && surprise.formation !== 'SURPRISE', 'SURPRISE tire une formation');
assert.ok(SMARTFORM.estPossible(7, 'SURPRISE') && !SMARTFORM.estPossible(7, 'HI-HAT-LOOP'),
  'batterie indisponible sur T8 hors batterie');

console.log('✓ tests SMART : routage, presets générés, motifs et anti-répétition');
