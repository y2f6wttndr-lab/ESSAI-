#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — miroir SONG du pupitre Pi : protocole de retour `renvoi:songs`.
 * Le pupitre du Pi demande la carte des 64 séquences ; l’iPad répond six morceaux de 12 bits
 * (`songmap:0..5`) + la séquence courante (`songcur`) et la séquence en attente (`songpend`).
 * Contrôle le protocole côté web et sa présence dans l’application autonome reconstruite.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const net = lire('interface/ui-reseau.js');

assert.ok(net.includes('function dumpSongs()'), 'dumpSongs() manquant dans ui-reseau.js');
assert.ok(net.includes("send('songmap:' + c, (bits + 1) / 16384)"), 'encodage 6 × 12 bits attendu');
assert.ok(net.includes("send('songcur', sl >= 0 ? (sl + 1) / 64 : false)"), 'songcur attendu');
assert.ok(net.includes("send('songpend', pd >= 0 ? (pd + 1) / 64 : false)"), 'songpend attendu');
assert.ok(net.includes("r && r.arg === 'songs' ? dumpSongs() : dumpMotif()"), 'aiguillage renvoi:songs attendu');
assert.ok(net.includes("label: (r) => r && r.arg === 'songs' ? 'RENVOI DES SONG' : 'RENVOI DU MOTIF'"), 'libellé du learn attendu');
assert.ok(net.includes("CTRL.ext('miroir',"), 'cible miroir distincte attendue');
assert.ok(net.includes("return r && r.arg === 'songs' ? dumpSongs() : false;"), 'miroir:songs doit répondre à la demande du Pi');
assert.ok(net.includes("'MIROIR DES SONG'"), 'libellé miroir:songs attendu');

// Vérifie l’encodage/décodage avec les mêmes arrondis que messagesX/le pupitre (16383 pas).
const plain = new Set([0, 1, 5, 9, 12, 31, 47, 63]);
for (let c = 0; c < 6; c++) {
  let bits = 0;
  for (let b = 0; b < 12; b++) if (plain.has(c * 12 + b)) bits |= 1 << b;
  const v01 = (bits + 1) / 16384;
  const v14 = Math.round(Math.max(1 / 16383, Math.min(1, v01)) * 16383);
  const decode = v14 - 1;
  assert.strictEqual(decode, bits, 'morceau ' + c + ' : aller-retour 12 bits');
  for (let b = 0; b < 12; b++) {
    const k = c * 12 + b;
    if (k < 64) assert.strictEqual(!!(decode & (1 << b)), plain.has(k), 'SÉQUENCE ' + (k + 1));
  }
}
const htmlPath = path.join(ROOT, 'tambour-batterie.html');
if (fs.existsSync(htmlPath)) {
  const html = lire('tambour-batterie.html');
  assert.ok(html.includes('function dumpSongs()'), 'tambour-batterie.html doit être reconstruit (fichier-unique)');
}
console.log('✓ miroir SONG : miroir:songs, carte 6 × 12 bits, séquence courante / en attente, build autonome à jour');
