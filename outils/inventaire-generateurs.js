#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — inventaire des générateurs de sons (E4).
 * Vérifie que les tirages sonores passent tous par les enveloppes de contrôle
 * de `sources/moteur/13-aleatoire.js` et que les exemptions restent connues.
 *
 * Usage : node outils/inventaire-generateurs.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const codeFiles = [
  ...walk(path.join(ROOT, 'sources', 'moteur')),
  ...walk(path.join(ROOT, 'sources', 'ui')),
  ...walk(path.join(ROOT, 'interface')),
  ...walk(path.join(ROOT, 'moteur'))
];
const lignes = [];
for (const f of codeFiles) {
  const r = rel(f);
  const txt = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  for (let n = 0; n < txt.length; n++) {
    const l = txt[n], t = l.trim();
    if (!t || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
    if (/\brandStyle\(/.test(l) && !/function randStyle\(/.test(l) && !/=>\s*randStyle\(/.test(l)) lignes.push(r + ':' + (n + 1) + ' randStyle');
    if (/\brandFull\(/.test(l) && !/function randFull\(/.test(l) && !/=>\s*randFull\(/.test(l)) lignes.push(r + ':' + (n + 1) + ' randFull');
    if (/STY\.genDrum\(/.test(l) && r !== 'sources/moteur/13-aleatoire.js' && r !== 'moteur/moteur.js') lignes.push(r + ':' + (n + 1) + ' STY.genDrum');
    if (/\bmd\.random\(/.test(l) && r !== 'sources/moteur/13-aleatoire.js' && r !== 'moteur/moteur.js') lignes.push(r + ':' + (n + 1) + ' md.random');
  }
}

/* RNG du générateur : aucune utilisation directe de Math.random dans les sources de génération */
const generation = [
  ...walk(path.join(ROOT, 'sources', 'moteur')).filter((f) => rel(f) !== 'sources/moteur/19-rendu-hors-ligne.js'),
  path.join(ROOT, 'moteur', 'aleatoire.js'),
  path.join(ROOT, 'moteur', 'moteur.js'),
  path.join(ROOT, 'moteur', 'schema-params.js'),
  path.join(ROOT, 'moteur', 'anti-repetition.js')
];
let maths = 0;
for (const f of generation) {
  const txt = fs.readFileSync(f, 'utf8');
  maths += (txt.match(/Math\.random/g) || []).length;
}

/* Présets humains : le crochet mémoire est présent dans les presets centraux */
const presetsTxt = fs.readFileSync(path.join(ROOT, 'sources', 'moteur', '14-presets.js'), 'utf8');
const presetsCrochets = (presetsTxt.match(/memoirePreset\(/g) || []).length - 1;
const dspFiles = [
  path.join(ROOT, 'moteur', 'batterie.js'), path.join(ROOT, 'moteur', 'synthe-worklet.js'),
  path.join(ROOT, 'moteur', 'tb-synth-module.js'), ...walk(path.join(ROOT, 'moteur', 'engine')),
  ...walk(path.join(ROOT, 'moteur', 'modules'))
];
let dspMaths = 0;
for (const f of dspFiles) dspMaths += (fs.readFileSync(f, 'utf8').match(/Math\.random/g) || []).length;

let erreurs = 0;
if (lignes.length) erreurs++;
if (maths > 0) erreurs++;
if (presetsCrochets < 4) erreurs++;
console.log('Inventaire des générateurs de sons');
console.log((lignes.length ? '✗' : '✓') + ' tirages sonores hors enveloppes : ' + (lignes.length ? lignes.join(', ') : 'aucun'));
console.log((maths ? '✗' : '✓') + ' Math.random dans les sources de génération : ' + maths);
console.log((presetsCrochets >= 4 ? '✓' : '✗') + ' presets humains branchés (memoirePreset) : ' + presetsCrochets + ' appel(s)');
console.log('• point d’intégration : tirerAvecControle via randStyleControle / randFullControle');
console.log('• exempts : motifs (genTrack/genAll), notes DJ et modes, fredonnement, DSP (' + dspMaths + ' Math.random)');
console.log('• audit production : 10 000/rejets R8, 500/famille anti-répétition ; banque d’échantillons virtuelle de 64 noms');
process.exit(erreurs ? 1 : 0);
