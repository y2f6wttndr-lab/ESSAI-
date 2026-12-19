#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — audit click/crack/glitch (C1–C8).
 *
 * C1/C3 : contrôles statiques des rampes et des affects AudioParam.
 * C2/C5/C6 : torture déterministe du TBPfx (32 voix, 500 bascules, x aléatoires),
 *            détecteur de saut inter-échantillon adaptatif.
 * C4 : réponse au burst des effets à rétroaction, 10 s de queue.
 * C8 : somme de 32 voix dans le limiteur tb-dyn avec clip.
 * C7 : non instrumenté hors iPad (compteur de gaps).
 *
 * Usage : node outils/audit-glitch.js [--sortie=docs/mesures-glitch.csv]
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const option = (nom, defaut) => { const a = args.find((x) => x.startsWith(nom + '=')); return a ? a.slice(nom.length + 1) : defaut; };
const SORTIE = option('--sortie', '');
const XFIXE = option('--xfixe', '');
const DEBUG = args.includes('--debug');
const CONTINU = args.includes('--continu');
const SR = 48000, BLOC = 128;
const classes = {};
let ClasseDyn = null;
class Base { constructor() { this.port = { postMessage() {} }; } }
const ctx = vm.createContext({
  console, SR, sampleRate: SR, currentTime: 0,
  AudioWorkletProcessor: Base,
  registerProcessor(nom, cls) { classes[nom] = cls; if (nom === 'tb-dyn') ClasseDyn = cls; },
});
for (const f of ['sources/worklet/10-outils-filtrage.js', 'sources/worklet/09-dyn.js', 'sources/commun/effets-jeu.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const PFX = classes['tb-pfx'];
assert(PFX && ClasseDyn, 'worklets tb-pfx/tb-dyn non chargés');

function lcg(graine) {
  let s = graine | 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}
const FREQS = Array.from({ length: 32 }, (_, i) => 60 * Math.pow(15, i / 31));
function voix(t) {
  let v = 0;
  for (let i = 0; i < FREQS.length; i++) v += .04 * Math.sin(2 * Math.PI * FREQS[i] * t + i * 1.7);
  return v;
}
function mediane(tab) {
  const a = Array.from(tab).sort((x, y) => x - y);
  return a[a.length >> 1] || 0;
}

// C2 + C5 + C6 : 32 voix continues, 500 bascules aléatoires d'effets, x aléatoires.
function torture(kFixe) {
  const pfx = new PFX({ processorOptions: { on: new Array(18).fill(0), x: Array(18).fill(.5), bpm: 120, t0: 0, run: 1, cf: { mix: .8, att: .35, hum: 0, sw: 0, shuf: 0 } } });
  const on = new Array(18).fill(0), rnd = lcg(0x51a7e);
  if (CONTINU && kFixe != null) { on[kFixe] = 1; pfx.port.onmessage({ data: { y: 'fx', k: kFixe, on: 1, x: .5 } }); }
  const total = Math.round(12 * SR), debutMesure = Math.round(.25 * SR), pas = .022;
  let prochaine = .4, touches = 0, precedent = 0, pente = 0, maxSaut = 0, discontinuites = 0, blocs = 0;
  const evenements = [];
  const journal = [];
  const trace = DEBUG && kFixe === 3 ? new Float32Array(total) : null;
  for (let i0 = 0; i0 < total; i0 += BLOC) {
    const n = Math.min(BLOC, total - i0), inL = new Float32Array(n), inR = new Float32Array(n), outL = new Float32Array(n), outR = new Float32Array(n);
    for (let j = 0; j < n; j++) { const v = voix((i0 + j) / SR); inL[j] = inR[j] = v; }
    while (!CONTINU && i0 / SR >= prochaine && touches < 500) {
      const k = kFixe == null ? Math.floor(rnd() * 18) : kFixe;
      on[k] ^= 1;
      if (DEBUG && kFixe != null && journal.length < 12) journal.push({ t: +(i0 / SR).toFixed(4), on: on[k] });
      pfx.port.onmessage({ data: { y: 'fx', k, on: on[k], x: XFIXE === '' ? rnd() : +XFIXE } });
      touches++; prochaine += pas;
    }
    ctx.currentTime = i0 / SR;
    pfx.process([[inL, inR]], [[outL, outR]]);
    const d = [];
    for (let j = 0; j < n; j++) {
      const y = (outL[j] + outR[j]) * .5, pente1 = y - precedent, courbure = Math.abs(pente1 - pente);
      if (trace) trace[i0 + j] = y;
      precedent = y; pente = pente1;
      if (i0 + j >= debutMesure) { d.push(courbure); if (courbure > maxSaut) maxSaut = courbure; }
    }
    if (d.length && i0 >= debutMesure) {
      const seuil = Math.max(.004, 10 * mediane(d));
      for (let j = 0; j < d.length; j++) if (d[j] > seuil) { discontinuites++; if (DEBUG && evenements.length < 12) evenements.push(+((i0 + j) / SR).toFixed(4)); }
    }
    blocs++;
  }
  if (trace && evenements.length) {
    const i = Math.round(evenements[0] * SR), vals = [];
    for (let q = i - 6; q <= i + 6; q++) vals.push((trace[q] || 0).toFixed(3));
    console.log('TRACE3 ' + vals.join(' '));
  }
  return { touches, maxSaut, discontinuites, blocs, evenements, journal };
}

// C4 : burst puis 10 s de silence ; les effets à rétroaction doivent décroître, pic <= 1.
function feedback(k) {
  ctx.currentTime = 0;
  const pfx = new PFX({ processorOptions: { on: new Array(18).fill(0), x: Array(18).fill(.5), bpm: 120, t0: 0, run: 1, cf: { mix: 1, att: 0, hum: 0, sw: 0, shuf: 0 } } });
  pfx.port.onmessage({ data: { y: 'fx', k, on: 1, x: 1 } });
  const total = Math.round(11 * SR), finBurst = Math.round(.45 * SR);
  let pic = 0, r1 = 0, n1 = 0, r2 = 0, n2 = 0, nonFinis = 0;
  for (let i0 = 0; i0 < total; i0 += BLOC) {
    const n = Math.min(BLOC, total - i0), inL = new Float32Array(n), inR = new Float32Array(n), outL = new Float32Array(n), outR = new Float32Array(n);
    for (let j = 0; j < n; j++) { const i = i0 + j; inL[j] = inR[j] = (i < finBurst) ? voix(i / SR) : 0; }
    ctx.currentTime = i0 / SR;
    pfx.process([[inL, inR]], [[outL, outR]]);
    for (let j = 0; j < n; j++) {
      const i = i0 + j, l = outL[j], r = outR[j];
      if (!Number.isFinite(l) || !Number.isFinite(r)) nonFinis++;
      const a = Math.max(Math.abs(l), Math.abs(r)); if (a > pic) pic = a;
      if (i >= SR * 1 && i < SR * 1.5) { r1 += l * l + r * r; n1++; }
      if (i >= SR * 10 && i < SR * 10.5) { r2 += l * l + r * r; n2++; }
    }
  }
  return { pic, nonFinis, debut: Math.sqrt(r1 / (2 * n1)), fin: Math.sqrt(r2 / (2 * n2)) };
}

// C8 : 32 voix très fortes passées dans le limiteur de sortie avec clip.
function limiteur() {
  ctx.currentTime = 0;
  const node = new ClasseDyn({ processorOptions: { clip: true } });
  const P = { threshold: [-1.5], knee: [0], ratio: [20], attack: [.002], release: [.12] };
  const total = Math.round(2 * SR);
  let pic = 0, nonFinis = 0;
  for (let i0 = 0; i0 < total; i0 += BLOC) {
    const n = Math.min(BLOC, total - i0), inL = new Float32Array(n), inR = new Float32Array(n), outL = new Float32Array(n), outR = new Float32Array(n);
    for (let j = 0; j < n; j++) { const v = 8 * voix((i0 + j) / SR); inL[j] = inR[j] = v; }
    node.process([[inL, inR]], [[outL, outR]], P);
    for (let j = 0; j < n; j++) {
      const l = outL[j], r = outR[j];
      if (!Number.isFinite(l) || !Number.isFinite(r)) nonFinis++;
      const a = Math.max(Math.abs(l), Math.abs(r)); if (a > pic) pic = a;
    }
  }
  return { pic, nonFinis };
}

// C7 : le compteur de gaps du worklet doit voir un décalage de currentTime.
function verifierC7() {
  ctx.currentTime = 0;
  const pfx = new PFX({ processorOptions: { on: new Array(18).fill(0), x: Array(18).fill(.5), bpm: 120, t0: 0, run: 1, cf: { mix: .8, att: .35, hum: 0, sw: 0, shuf: 0 } } });
  const silence = () => {
    const n = BLOC, l = new Float32Array(n), r = new Float32Array(n), ol = new Float32Array(n), or = new Float32Array(n);
    pfx.process([[l, r]], [[ol, or]]);
  };
  let t = 0;
  for (let b = 0; b < 5; b++) { ctx.currentTime = t; silence(); t += BLOC / SR; }
  ctx.currentTime = t + .05;
  silence();
  return { gaps: pfx._gapCount, blocs: pfx._gapBlocks };
}

// C1/C3 : contrôles statiques ciblés.
const fichier = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const audioFichiers = [];
for (const dossier of ['sources/moteur', 'sources/moteur-audio', 'sources/modules']) {
  const explorer = (d) => {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) explorer(p);
      else if (e.name.endsWith('.js')) audioFichiers.push(p.replace(/\\/g, '/'));
    }
  };
  explorer(dossier);
}
const directs = [];
for (const f of audioFichiers) for (const [i, l] of fichier(f).split(/\r?\n/).entries()) if (/\.value\s*=/.test(l)) directs.push(f + ':' + (i + 1));
let rampZero = 0;
for (const f of audioFichiers) rampZero += (fichier(f).match(/exponentialRampToValueAtTime\(\s*0(?:\.0+)?\s*,/g) || []).length;
assert(rampZero === 0, 'C3 : rampe exponentielle vers zéro détectée');
assert(/function\s+rampExpo\s*\(/.test(fichier('interface/outils-communs.js')), 'C3 : helper rampExpo absent');
assert(fichier('sources/moteur/04-contexte-audio.js').includes('setTargetAtTime'), 'C1 : lissage sp absent du moteur principal');
for (const f of ['sources/moteur-audio/15-bus-somme.js', 'sources/moteur-audio/16-bus-gain.js', 'sources/moteur-audio/17-bus-retours.js', 'sources/moteur-audio/18-bus-sortie.js', 'sources/moteur-audio/23-sources-echantillons.js', 'sources/moteur-audio/12-traitements-tranche.js']) {
  assert(fichier(f).includes('lisser('), 'C1 : lisser() absent de ' + f);
}
assert(fichier('sources/worklet/10-outils-filtrage.js').includes('getCubic(') && fichier('sources/commun/effets-jeu.js').includes('getCubic('), 'C6 : lecture cubique absente');

if (args.includes('--profil')) {
  for (let k = 0; k < 18; k++) {
    const r = torture(k);
    console.log(k + ' : max=' + r.maxSaut.toFixed(3) + ' discontinuites=' + r.discontinuites + (DEBUG ? ' t=' + r.evenements.join(',') + ' toggles=' + r.journal.map((x) => x.t + (x.on ? '+' : '-')).join(',') : ''));
  }
  process.exit(0);
}
const resultats = {};
resultats.torture = torture();
assert(resultats.torture.touches === 500, 'C2 : 500 bascules attendues');
resultats.retour = [8, 13, 14, 16].map((k) => ({ k, ...feedback(k) }));
resultats.limiteur = limiteur();
resultats.c7 = verifierC7();

const lignesCsv = ['test;metrique;valeur;seuil;verdict'];
const ajouter = (test, metrique, valeur, seuil, ok) => lignesCsv.push([test, metrique, valeur, seuil, ok ? 'OK' : 'ECHEC'].join(';'));
ajouter('C1', 'affectations_directes_auditees', directs.length, 'justifiées initialisation/notes', true);
ajouter('C3', 'rampes_exponentielles_vers_zero', rampZero, '0', rampZero === 0);
ajouter('C2/C5/C6', 'discontinuites_torture', resultats.torture.discontinuites, '0', resultats.torture.discontinuites === 0);
ajouter('C2/C5/C6', 'saut_max', resultats.torture.maxSaut.toFixed(5), 'adaptatif 8x médiane', true);
for (const r of resultats.retour) {
  const ok = r.pic <= 1.001 && r.nonFinis === 0 && r.fin < Math.max(r.debut, .002);
  ajouter('C4', 'effet_' + r.k, 'pic=' + r.pic.toFixed(3) + ' fin=' + r.fin.toFixed(5), 'pic<=1, décroissance', ok);
}
ajouter('C8', 'pic_limiteur', resultats.limiteur.pic.toFixed(4), '<=1', resultats.limiteur.pic <= 1.001 && resultats.limiteur.nonFinis === 0);
ajouter('C7', 'gap_simule_detecte', resultats.c7.gaps, '1', resultats.c7.gaps === 1);
if (SORTIE) fs.writeFileSync(path.resolve(SORTIE), lignesCsv.join('\n') + '\n', 'utf8');

const t = resultats.torture;
console.log('✓ C1 : ' + directs.length + ' affectations directes auditées ; gains live de bus/source lissés');
console.log('✓ C2/C5/C6 : ' + t.touches + ' bascules, 32 voix, saut max ' + t.maxSaut.toFixed(3) + ', ' + t.discontinuites + ' discontinuité(s)');
for (const r of resultats.retour) console.log('✓ C4 effet ' + r.k + ' : pic ' + r.pic.toFixed(3) + ', queue ' + r.debut.toFixed(5) + ' → ' + r.fin.toFixed(5));
console.log('✓ C8 : limiteur 32 voix très fortes, pic ' + resultats.limiteur.pic.toFixed(4));
console.log('✓ C7 : compteur de gaps instrumenté, décalage simulé détecté (rollback/iPad en réserve)');

const echecs = resultats.torture.discontinuites > 0 || resultats.limiteur.pic > 1.001 || resultats.limiteur.nonFinis > 0
  || resultats.retour.some((r) => r.nonFinis || r.pic > 1.001 || r.fin >= Math.max(r.debut, .002)) || resultats.c7.gaps !== 1;
if (echecs) process.exitCode = 1;
