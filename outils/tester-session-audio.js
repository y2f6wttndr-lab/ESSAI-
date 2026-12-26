#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — garde-fous de stabilité de la session audio iOS.
 *
 * Le forçage du tampon désactivait puis réactivait l'AVAudioSession pendant que
 * WebKit s'en servait : l'unité d'E/S de Web Audio était coupée sous ses pieds,
 * ce qui peut faire tomber l'assertion WebKit et fermer l'app. On vérifie ici
 * que la demande reste une simple préférence et qu'aucun repli qualité
 * automatique n'a été réintroduit.
 *
 * Usage : node outils/tester-session-audio.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const swift = lire('plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift');
const swiftCode = swift.split('\n').map((l) => l.replace(/\/\/[^\r\n]*/g, '')).join('\n');
assert.ok(!/setActive\s*\(\s*false\s*\)/.test(swiftCode),
  'le module natif ne doit JAMAIS désactiver la session audio de WebKit');

const debutApply = swiftCode.indexOf('private func applyBuffer');
const finApply = swiftCode.indexOf('@objc private func audioInterrupted', debutApply);
const applyBuffer = swiftCode.slice(debutApply, finApply);
assert.ok(debutApply > 0 && finApply > debutApply, 'applyBuffer introuvable dans le plugin natif');
assert.ok(!/setActive\s*\(/.test(applyBuffer),
  'applyBuffer ne doit toucher ni à l’activation ni à la désactivation de la session');
assert.ok(applyBuffer.includes('setPreferredIOBufferDuration(wantedBuffer)'),
  'applyBuffer doit continuer à demander la préférence de tampon à iOS');
assert.ok(applyBuffer.includes('if !force {') && applyBuffer.includes('av.ioBufferDuration'),
  'applyBuffer doit lire la valeur réellement accordée');

const ui = lire('interface/ui-base.js');
assert.ok(!/tampon\(true,\s*true\)/.test(ui), 'plus de seconde demande « forcée » après le démarrage');
assert.ok(!ui.includes("'tambour5.tampon.vu'"), 'plus de cache de tampon qui déclenche un repli qualité');
assert.ok(!ui.includes('TAMPON REFUSÉ'), 'plus de toast de tampon « refusé » ni de repli automatique');
assert.ok(!/TB\.qualite\.set\(0\)/.test(ui), 'le tampon accordé ne doit jamais changer la qualité tout seul');
assert.ok(!/\bTAMPON_MIN_MS\b/.test(ui), 'plus de seuil de repli automatique de qualité');
assert.ok(/function tampon\(force\)/.test(ui), 'tampon() garde son paramètre de simple réapplication');
assert.ok(ui.includes('setTimeout(() => tampon(), 1500);'), 'relecture informative du tampon conservée');

const dev = lire('interface/ui-dev.js');
assert.ok(dev.includes("id: 'tamponNatif'"), 'l’interrupteur de diagnostic du tampon reste disponible');
assert.ok(!dev.includes('TAMPON iOS FORCÉ'), 'le libellé ne doit plus promettre un forçage de session');

console.log('✓ session audio : préférence de tampon sans coupure de session WebKit, ni repli qualité automatique');
