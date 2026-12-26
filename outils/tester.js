#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — lanceur des tests sans dépendance.
 *
 * Usage : node outils/tester.js
 * Ajouter les nouvelles suites ci-dessous. Chaque suite tourne dans son propre
 * processus ; la première en échec arrête le lanceur.
 */
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const suites = [
  ['assemblage', ['outils/assembler.js', '--check']],
  ['socle', ['outils/tester-socle.js']],
  ['session audio iOS (sans coupure WebKit)', ['outils/tester-session-audio.js']],
  ['surveillance tactile', ['outils/tester-tactile.js']],
  ['voix et régulateur', ['outils/tester-voix.js']],
  ['mixeur console (EQ · filtre)', ['outils/tester-mixeur.js']],
  ['matrice PAD XY', ['outils/tester-padxy.js']],
  ['miroir SONG du Pi', ['outils/tester-miroir-song.js']],
  ['DVS (position, tampon, session)', ['outils/tester-dvs.js']],
  ['latence DVS (horodatage capture → JS → worklet → bloc)', ['outils/tester-latence-dvs.js']],
  ['disque virtuel (scratch temps réel)', ['outils/tester-disque.js']],
  ['TAMBOUR VINYLE · graphe, disques A/B et crêtes', ['outils/tester-tamvinyle.js']],
  ['calibration DVS (graphe)', ['outils/tester-calibration-dvs.js']],
  ['restauration vinyle (DSP)', ['outils/tester-restauration-vinyle.js']],
  ['mesures mastering (LUFS, true peak 4×)', ['outils/tester-mastering.js']],
  ['midi', ['outils/tester-midi.js']],
  ['timecode DJ par MIDI', ['outils/tester-dj-midi.js']],
  ['mapping SMC', ['outils/tester-smc-mapping.js']],
  ['mémoire', ['outils/tester-memoire.js']],
  ['rôles RYTHME / SYNTHÉ (bundle)', ['outils/tester-roles.js']],
  ['aléatoire', ['outils/tester-aleatoire.js']],
  ['modes intelligents', ['outils/tester-smart.js']],
  ['audit aléatoire', ['outils/audit-coherence.js', '--tirages=10000', '--graine=1']],
  ['audit répétition', ['outils/audit-repetition.js', '--tirages=500', '--graine=1']],
  ['inventaire générateurs', ['outils/inventaire-generateurs.js']],
  ['audit effets', ['scripts/audit-pfx.js', '--calme']],
  ['audit routage', ['outils/audit-routage.js']]
];

let echecs = 0;
for (const [nom, args] of suites) {
  console.log(`── tests · ${nom}`);
  const [script, ...parametres] = args;
  const r = spawnSync(process.execPath, [path.join(ROOT, script), ...parametres], {
    cwd: ROOT,
    stdio: 'inherit'
  });
  if (r.error) {
    console.error(`✗ ${nom} : ${r.error.message}`);
    echecs++;
    break;
  }
  if (r.status !== 0) {
    console.error(`✗ ${nom} : code ${r.status}`);
    echecs++;
    break;
  }
}

if (echecs) process.exit(1);
console.log(`✓ ${suites.length} suites de tests réussies`);
