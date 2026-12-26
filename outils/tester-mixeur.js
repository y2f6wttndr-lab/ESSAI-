#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — contrôles du MIXEUR CONSOLE (EFFETS ▸ MOTEUR).
 * Le vrai processeur tb-mix (sources/worklet/12-mixeur.js) est chargé dans un contexte VM :
 * au centre (tone 0,5), le son reste exactement le son sec et le filtre est NEUTRE ; l’EQ tilt
 * est passif (il ne fait que baisser la bande opposée : aucun boost de niveau) ; à gauche
 * le filtre est un passe-bas, à droite un passe-haut, avec la même loi et la même réponse que
 * le FILTER STRAWBERRY (vérifié en comparant au vrai TBPfx). Le panneau EFFETS marque les deux
 * réglages « bip » : leur arc part du centre.
 *
 * Usage : node outils/tester-mixeur.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SR = 48000, BLOC = 128, N = SR;   // une seconde ; la seconde moitié sert à la mesure

let ClasseMix = null, ClassePfx = null;
class ProcesseurDoublure { constructor() { this.port = { postMessage() {} }; } }
const ctx = vm.createContext({
  console, Math, Float32Array, Float64Array,
  SR, sampleRate: SR, currentTime: 0, AudioWorkletProcessor: ProcesseurDoublure,
  registerProcessor(nom, cls) { if (nom === 'tb-mix') ClasseMix = cls; else if (nom === 'tb-pfx') ClassePfx = cls; }
});
for (const f of ['sources/worklet/10-outils-filtrage.js', 'sources/worklet/12-mixeur.js', 'sources/commun/effets-jeu.js']) {
  vm.runInContext(lire(f), ctx, { filename: f });
}
assert.ok(ClasseMix, 'le processeur tb-mix doit être enregistré');
assert.ok(ClassePfx, 'le processeur tb-pfx (référence STRAWBERRY) doit être enregistré');

// rend un sinus dans le processeur donné ; réponse en dB = sortie / entrée (seconde moitié)
function reponseAvec(Classe, params, freq) {
  const node = new Classe({ processorOptions: params });
  const inL = new Float32Array(N);
  for (let i = 0; i < N; i++) inL[i] = 0.1 * Math.sin(2 * Math.PI * freq * i / SR);
  let s2 = 0, sin2 = 0;
  for (let i0 = 0; i0 < N; i0 += BLOC) {
    const n = Math.min(BLOC, N - i0), iL = inL.subarray(i0, i0 + n), oL = new Float32Array(n), oR = new Float32Array(n);
    ctx.currentTime = i0 / SR;
    node.process([[iL, iL]], [[oL, oR]]);
    for (let j = 0; j < n; j++) if (i0 + j >= N / 2) { s2 += oL[j] * oL[j]; sin2 += iL[j] * iL[j]; }
  }
  return 10 * Math.log10(s2 / sin2);
}
const reponse = (tone, flt, freq) => reponseAvec(ClasseMix, { p: { tone, flt } }, freq);

// même sinus dans le FILTER STRAWBERRY (effet 4), seul effet allumé, réglage identique
function reponseStrawberry(flt, freq) {
  const on = new Array(18).fill(0), x = new Array(18).fill(.5);
  on[4] = 1; x[4] = flt;
  return reponseAvec(ClassePfx, { on, x, bpm: 120, t0: 0, run: 0, cf: { mix: 1, att: 0, hum: 0, sw: 0, shuf: 0 } }, freq);
}

// niveau global d’un signal riche (grave + médium + deux aigus), en dB par rapport au neutre
function niveauMix(tone) {
  const node = new ClasseMix({ processorOptions: { p: { tone, flt: .5 } } });
  const inL = new Float32Array(N);
  for (let i = 0; i < N; i++) inL[i] = .04 * (Math.sin(2 * Math.PI * 60 * i / SR) + Math.sin(2 * Math.PI * 440 * i / SR) + Math.sin(2 * Math.PI * 5000 * i / SR) + Math.sin(2 * Math.PI * 10000 * i / SR));
  let s2 = 0, sin2 = 0;
  for (let i0 = 0; i0 < N; i0 += BLOC) {
    const n = Math.min(BLOC, N - i0), iL = inL.subarray(i0, i0 + n), oL = new Float32Array(n), oR = new Float32Array(n);
    ctx.currentTime = i0 / SR; node.process([[iL, iL]], [[oL, oR]]);
    for (let j = 0; j < n; j++) if (i0 + j >= N / 2) { s2 += oL[j] * oL[j]; sin2 += iL[j] * iL[j]; }
  }
  return 10 * Math.log10(s2 / sin2);
}

// A. au centre, tone = 0,5 et flt = 0,5 : le son sec ressort exactement inchangé, à toutes les fréquences
for (const freq of [60, 440, 5000, 12000]) {
  assert.ok(Math.abs(reponse(0.5, 0.5, freq)) < 1e-9, 'tone 0,5 + filtre 0,5 doit être neutre à ' + freq + ' Hz');
}

// B. EQ tilt PASSIF : aucun boost, ni vers BASS (bas) ni vers AIGU (haut). On ne baisse que la bande opposée.
for (const tone of [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) {
  for (const freq of [60, 440, 5000, 10000]) {
    const db = reponse(tone, 0.5, freq);
    assert.ok(db < 0.05, 'aucun boost : tone ' + tone + ', ' + freq + ' Hz donne ' + db.toFixed(2) + ' dB');
  }
  const mix = niveauMix(tone);
  assert.ok(mix < 0.05, 'aucun boost de niveau global : tone ' + tone + ' donne ' + mix.toFixed(2) + ' dB');
}
const g60bas = reponse(0, 0.5, 60), g8kbas = reponse(0, 0.5, 8000);
const g60haut = reponse(1, 0.5, 60), g8khaut = reponse(1, 0.5, 8000);
assert.ok(Math.abs(g60bas) < 0.05 && g8kbas < -8, 'tone 0 (BASS) : le grave reste à 0 dB, l’aigu est baissé');
assert.ok(g60haut < -8 && Math.abs(g8khaut) < 0.05, 'tone 1 (AIGU) : le grave est baissé, l’aigu reste à 0 dB');
assert.ok(Math.abs(g8kbas - g60haut) < 0.2, 'même profondeur de coupure des deux côtés (BASS / AIGU)');
const milieuBas = reponse(0.25, 0.5, 8000), milieuHaut = reponse(0.75, 0.5, 60);
assert.ok(milieuBas < -3 && milieuBas > g8kbas && milieuHaut < -3 && milieuHaut > g60haut, 'le tilt est progressif autour du centre');
assert.ok(niveauMix(0.25) < 0 && niveauMix(0.75) < 0, 'le niveau global baisse dans les deux directions');

// C. le filtre est bipolaire et identique au FILTER STRAWBERRY : neutre au milieu (zone morte ±0,04),
//    passe-bas à gauche (le grave reste, l’aigu part), passe-haut à droite (le grave part, l’aigu reste).
assert.ok(Math.abs(reponse(0.5, 0.48, 6000)) < 1e-9 && Math.abs(reponse(0.5, 0.52, 60)) < 1e-9, 'zone morte autour du neutre');
assert.ok(reponse(0.5, 0.25, 60) > -0.5 && reponse(0.5, 0.25, 5000) < -10, 'flt 0,25 : passe-bas');
assert.ok(reponse(0.5, 0, 150) > 0 && reponse(0.5, 0, 5000) < -50, 'flt 0 (à gauche) : passe-bas à 400 Hz');
assert.ok(reponse(0.5, 0.75, 60) < -50 && reponse(0.5, 0.75, 5000) > -1, 'flt 0,75 : passe-haut');
assert.ok(reponse(0.5, 1, 2000) < -50 && reponse(0.5, 1, 18000) > 0, 'flt 1 (à droite) : passe-haut à 18 kHz');
// même réponse que le FILTER STRAWBERRY, aux mêmes positions du potentiomètre
for (const flt of [0, 0.25, 0.5, 0.75, 1]) {
  for (const freq of [60, 735, 5000]) {
    const a = reponse(0.5, flt, freq), b = reponseStrawberry(flt, freq);
    assert.ok(Math.abs(a - b) < 0.1, 'tb-mix (flt ' + flt + ', ' + freq + ' Hz) = ' + a.toFixed(2) + ' dB ; STRAWBERRY = ' + b.toFixed(2) + ' dB');
  }
}

// D. panneau EFFETS : l’EQ et le FILTRE sont « bip » (arc depuis le centre) ; le filtre lit/règle flt
const uiEffets = lire('interface/ui-effets.js'), uiReseau = lire('interface/ui-reseau.js'), socle = lire('sources/ui/ui-pistes/00-socle-molettes.js');
assert.ok(uiEffets.includes("m.bip || (m.min < 0 && m.max > 0)") && uiEffets.includes('arcPath(bip ? 0.5 : 0, x)'),
  'le potard de l’écran EFFETS doit tracer l’arc depuis le centre pour un réglage bip');
assert.ok(socle.includes('m.bip || (m.min < 0 && m.max > 0)'), 'les molettes de piste reconnaissent aussi le marqueur bip');
assert.ok(uiReseau.includes("if (a[1] === 'tone') return { type: 'lin', min: 0, max: 1, def: 0.5, bip: true"), 'le tilt BASS / AIGU est marqué bip');
const blocHp = uiReseau.slice(uiReseau.indexOf("if (a[1] === 'hp') return {"), uiReseau.indexOf('return null;', uiReseau.indexOf("if (a[1] === 'hp') return {")));
assert.ok(blocHp.includes("type: 'lin', min: 0, max: 1, def: 0.5, bip: true"), 'le filtre est centré (0,5) et bipolaire');
assert.ok(blocHp.includes('Math.abs(d) < 0.04') && blocHp.includes('20000 * Math.pow(400 / 20000, m)') && blocHp.includes('30 * Math.pow(600, m)'),
  'le filtre reprend la zone morte et les lois passe-bas / passe-haut du FILTER STRAWBERRY');
assert.ok(blocHp.includes("'NEUTRE'") && blocHp.includes("'PB '") && blocHp.includes("'PH '"), 'le filtre affiche NEUTRE / PB / PH');
assert.ok(uiReseau.includes("if (a[1] === 'hp') return m.flt;"), 'le panneau lit la position flt');
assert.ok(uiReseau.includes("else if (a[1] === 'hp') TB.mixeur.set({ flt: v });"), 'le panneau règle la position flt');
const defauts = lire('sources/moteur/02-reglages-par-defaut.js');
assert.ok(defauts.includes('const mxDef=()=>({tone:.5,flt:.5})'), 'le mixeur console stocke flt, centré à 0,5 par défaut');
assert.ok(defauts.includes('mxFltDepuisHpf') && defauts.includes('MX_LEGACY_H150=Math.log(5)/Math.log(600)'), 'les anciens hp 0/1 et hpf sont migrés vers le côté aigu');
assert.ok(lire('sources/moteur/04-contexte-audio.js').includes('flt:mx.flt'), 'le moteur envoie flt au processeur');
const w = lire('sources/worklet/12-mixeur.js');
assert.ok(w.includes('this.p=Object.assign({tone:.5,flt:.5}') && w.includes('w=Math.min(1,m*25)') && w.includes('Math.min(18000,30*Math.pow(600,m))'),
  'tb-mix applique la loi STRAWBERRY (zone morte, mélange progressif, bornes 400 Hz–18 kHz)');

console.log('✓ mixeur console : EQ centré en miroir et tilt passif sans boost de niveau, filtre bipolaire identique au FILTER STRAWBERRY (neutre au milieu, PB à gauche, PH à droite)');
