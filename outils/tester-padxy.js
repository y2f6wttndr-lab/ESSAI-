#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — contrôle statique du mode de matrice PAD XY.
 * Le mode est branché dans l’écran PISTES (sources/ui/ui-pistes/) : 9e mode de la matrice, pad tactile
 * continu qui pilote les deux mêmes cibles que le pad XY de l’écran (X/Y, trace, HOLD), avec les coins
 * tactiles X / Y / HOLD. Contrôle aussi le 9e bouton ajouté à la rangée du mode 4 PISTES.
 *
 * Usage : node outils/tester-padxy.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const edition = lire('sources/ui/ui-pistes/01-edition.js');
const matrice = lire('sources/ui/ui-pistes/02-matrice.js');
const assemble = lire('interface/ui-pistes.js');
const css = lire('interface/style.css');

// 1. 9e mode de la matrice, après SMART KEY
const gm = edition.match(/const GM = (\[[^\n]+\]);/);
assert.ok(gm, 'liste GM introuvable');
const noms = JSON.parse(gm[1].replace(/'/g, '"'));
assert.strictEqual(noms.length, 9, 'la matrice doit proposer 9 modes');
assert.strictEqual(noms[8], 'PAD XY');
assert.ok(edition.includes("'#FF5C7A'"), 'couleur du mode PAD XY attendue dans GMCOL');
assert.ok(edition.includes('else if (gm === 8)'), 'l’étiquette de la matrice doit gérer le mode 8 (HOLD)');

// 2. le pad tactile : état, gestes, coins X / Y / HOLD, retour des valeurs au relâcher
for (const attendu of [
  'let matXY = null', 'function matXYDown(e)', 'function matXYSet(e)', 'function matXYMove(e)', 'function matXYUp(e)',
  "e.pointerId !== matXY.id", 'if (matXY) { matXYMove(e); return; }', 'if (matXY) { matXYUp(e); return; }',
  "if (gm0 === 8) { matXYDown(e); return; }", "if (gm === 8) { drawMatXY(); return; }", 'function drawMatXY()',
  'nextK(a)', 'ST.xyHold', "const lt = 'HOLD ' + (ST.xyHold ? 'ON' : 'OFF')", 'AUCUN AXE SUR CETTE PAGE'
]) assert.ok(matrice.includes(attendu), 'motif absent du code matrix PAD XY : ' + attendu);

// 3. mêmes cibles que le pad XY de l’écran : xyId(0/1) et ST.xyA, pas de nouveau réglage inventé
assert.ok(matrice.includes("const r = pat.getBoundingClientRect(), u = clamp((e.clientX - r.left) / r.width)"), 'hit-test des coins');
assert.ok(matrice.includes("const a = xyId(0), b = xyId(1);"), 'axes = cibles du pad XY');
assert.ok(matrice.includes('if (!ST.xyHold) { if (matXY.a) CTRL.set01(matXY.a, matXY.va'), 'relâcher remet les valeurs d’avant sauf HOLD');

// 4. mode 4 PISTES : 9e bouton dans la rangée, caché sur les pages CLAVIER / RÉGLAGES / EFFETS / SHIFT
assert.ok(matrice.includes("class: 'p4-sel p4-sel-xy'"), '9e tuile du mode 4 PISTES');
assert.ok(matrice.includes("sel8.append(tile); sel8.classList.add('neuf');"), 'rangée à 9 colonnes');
assert.ok(css.includes('.p4-sel8.neuf { grid-template-columns: repeat(9, minmax(0, 1fr)); }'), 'CSS 9 colonnes');
assert.ok(css.includes('.scr.pistes.pg-clav .p4-sel-xy') && css.includes('.scr.pistes.pg-shift .p4-sel-xy'), 'tuile cachée quand la rangée sert à autre chose');

// 5. l’interface assemblée contient bien le mode (l’assembleur complet est contrôlé par la suite « assemblage »)
assert.ok(assemble.includes("'PAD XY'") && assemble.includes('function drawMatXY()'), 'interface/ui-pistes.js doit être réassemblée');

console.log('✓ matrice PAD XY : 9e mode, pad tactile X/Y, coins X/Y/HOLD, retour des valeurs, bouton en mode 4 PISTES');
