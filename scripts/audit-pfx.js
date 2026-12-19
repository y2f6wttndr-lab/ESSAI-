#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — audit hors ligne des effets de jeu (TBPfx).
 * Charge le vrai code du worklet dans un shim AudioWorkletProcessor et rend
 * des signaux déterministes sans audio ni navigateur.
 *
 * Mesures : crête, RMS, perte de mono, stabilité de la queue, coût CPU.
 * Sortie : CSV sur la sortie standard, ou fichier via --sortie=chemin.
 *
 * Usage : node scripts/audit-pfx.js [--x=0.25,0.5,0.75,1] [--sortie=...] [--calme]
 *         [--lead=0.25] [--mesure=0.5] [--queue=1] (durées en secondes)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const option = (nom, defaut) => {
  const a = args.find((x) => x.startsWith(nom + '='));
  return a ? a.slice(nom.length + 1) : defaut;
};
const XS = option('--x', '0,0.25,0.5,0.75,1').split(',').map(Number).filter((x) => Number.isFinite(x) && x >= 0 && x <= 1);
const SORTIE = option('--sortie', '');
const CALME = args.includes('--calme');
const SR = 48000, BLOC = 128;
const LEAD = Math.max(0, +option('--lead', '.25'));
const MESURE = Math.max(.05, +option('--mesure', '.5'));
const QUEUE = Math.max(.05, +option('--queue', '1'));
const NOMS = ['CRUSH', 'PITCH', 'REVERB', 'STUTTER', 'FILTER', 'REVERSE', 'DIRTY', 'COMPRESSOR',
  'COMB', 'RING', 'CUTTER', 'TALKBOX', 'VIBROFLANGE', 'DUB', 'TEMPO DELAY', 'GATE', 'ROLL', 'SLICE'];

let ClassePfx = null;
class AudioWorkletProcessorShim { constructor() { this.port = { postMessage() {} }; } }
const ctx = vm.createContext({
  console, performance: { now: () => Number(process.hrtime.bigint()) / 1e6 },
  SR, sampleRate: SR, currentTime: 0,
  AudioWorkletProcessor: AudioWorkletProcessorShim,
  registerProcessor(nom, cls) { if (nom === 'tb-pfx') ClassePfx = cls; }
});
for (const f of ['sources/worklet/10-outils-filtrage.js', 'sources/commun/effets-jeu.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
if (!ClassePfx) throw new Error('TBPfx non enregistré');

function lcg(graine) {
  let s = graine | 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}
function signal(samples) {
  const L = new Float32Array(samples), R = new Float32Array(samples), rnd = lcg(0x51a7e);
  const actif = Math.round((LEAD + MESURE) * SR);
  for (let i = 0; i < Math.min(samples, actif); i++) {
    const t = i / SR;
    const fade = Math.min(1, i / (SR * .01), (actif - i) / (SR * .01));
    const v = (.28 * Math.sin(2 * Math.PI * 220 * t) + (.12 * (rnd() * 2 - 1))) * fade;
    L[i] = R[i] = v;
  }
  return { L, R };
}
function rendu(k, x) {
  const on = new Array(18).fill(0), xs = new Array(18).fill(.5);
  xs[k] = x;
  ctx.currentTime = 0;
  const pfx = new ClassePfx({ processorOptions: { on, x: xs, bpm: 120, t0: 0, run: 1, cf: { mix: 1, att: 0, hum: 0, sw: 0, shuf: 0 } } });
  pfx.port.onmessage({ data: { y: 'fx', k, on: 1, x } });
  const total = Math.ceil((LEAD + MESURE + QUEUE) * SR), sig = signal(total);
  let sommeMono2 = 0, somme2 = 0, crete = 0, nonFinis = 0, cpu = 0;
  let somme2Dry = 0, creteDry = 0;
  const iMes = Math.round(LEAD * SR), iFinMes = Math.round((LEAD + MESURE) * SR);
  const iDebutQueue = iFinMes, iFinQueue = total;
  let queueDebut = 0, queueFin = 0;
  for (let i0 = 0; i0 < total; i0 += BLOC) {
    const n = Math.min(BLOC, total - i0);
    const inL = sig.L.subarray(i0, i0 + n), inR = sig.R.subarray(i0, i0 + n);
    const outL = new Float32Array(n), outR = new Float32Array(n);
    ctx.currentTime = i0 / SR;
    const t0 = performance.now();
    pfx.process([[inL, inR]], [[outL, outR]]);
    cpu += performance.now() - t0;
    for (let j = 0; j < n; j++) {
      const i = i0 + j, l = outL[j], r = outR[j];
      if (!Number.isFinite(l) || !Number.isFinite(r)) nonFinis++;
      if (i >= iMes && i < iFinMes) {
        const m = (l + r) * .5; sommeMono2 += m * m; somme2 += l * l + r * r;
        const a = Math.abs(l), b = Math.abs(r); if (a > crete) crete = a; if (b > crete) crete = b;
      }
      if (i >= iMes && i < iFinMes) {
        const d = (sig.L[i] + sig.R[i]) * .5; somme2Dry += d * d;
        const m = Math.max(Math.abs(d), 0); if (m > creteDry) creteDry = m;
      }
      if (i >= iDebutQueue && i < iDebutQueue + SR * .25) queueDebut += l * l + r * r;
      if (i >= iFinQueue - SR * .25 && i < iFinQueue) queueFin += l * l + r * r;
    }
  }
  const nMes = iFinMes - iMes;
  const rms = Math.sqrt(somme2 / (2 * nMes));
  const rmsDry = Math.sqrt(somme2Dry / nMes);
  const rmsMono = Math.sqrt(sommeMono2 / nMes + 1e-18);
  const monoLoss = 20 * Math.log10((rmsMono + 1e-12) / (Math.sqrt(somme2Dry / nMes) + 1e-12));
  const queueRatio = Math.sqrt((queueFin / (SR * .25)) / (queueDebut / (SR * .25) + 1e-18));
  const cpuPct = cpu / ((total / SR) * 10);
  return { crete, rms, rmsDry, creteDry, monoLoss, nonFinis, queueRatio, cpuPct };
}

// S4 : une tranche silencieuse ne doit pas produire un stutter muet. On engage
// STUTTER à 0,25 s sur un signal actif seulement avant 0,2 s, puis on vérifie
// que la sortie après 0,4 s contient bien le dernier pic rejoué.
function verifierS4() {
  ctx.currentTime = 0;
  const pfx = new ClassePfx({ processorOptions: { on: new Array(18).fill(0), x: Array(18).fill(.5), bpm: 120, t0: 0, run: 1, cf: { mix: 1, att: 0, hum: 0, sw: 0, shuf: 0 } } });
  const total = Math.round(SR * 1), fin = Math.round(SR * .4);
  let engage = false, somme = 0, nMes = 0, nonFinis = 0;
  for (let i0 = 0; i0 < total; i0 += BLOC) {
    const n = Math.min(BLOC, total - i0), inL = new Float32Array(n), inR = new Float32Array(n), outL = new Float32Array(n), outR = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const t = (i0 + j) / SR, v = t < .2 ? .5 * Math.sin(2 * Math.PI * 220 * t) : 0;
      inL[j] = inR[j] = v;
    }
    if (!engage && i0 / SR >= .25) { pfx.port.onmessage({ data: { y: 'fx', k: 3, on: 1, x: .5 } }); engage = true; }
    ctx.currentTime = i0 / SR;
    pfx.process([[inL, inR]], [[outL, outR]]);
    for (let j = 0; j < n; j++) {
      const l = outL[j], r = outR[j];
      if (!Number.isFinite(l) || !Number.isFinite(r)) nonFinis++;
      if (i0 + j >= fin) { somme += l * l + r * r; nMes++; }
    }
  }
  const rms = Math.sqrt(somme / (2 * nMes));
  return { rms, nonFinis, ok: nonFinis === 0 && rms > .02 };
}

const lignes = ['effet;x;crete;rms;rms_dry;crete_dry;mono_loss_db;non_finis;queue_ratio;cpu_pct'];
let alertes = 0;
for (let k = 0; k < 18; k++) for (const x of XS) {
  const r = rendu(k, x);
  if (r.nonFinis || !Number.isFinite(r.queueRatio)) alertes++;
  lignes.push([NOMS[k], x, r.crete.toFixed(5), r.rms.toFixed(5), r.rmsDry.toFixed(5), r.creteDry.toFixed(5),
    r.monoLoss.toFixed(2), r.nonFinis, Number.isFinite(r.queueRatio) ? r.queueRatio.toFixed(3) : 'NaN', r.cpuPct.toFixed(2)].join(';'));
}
const s4 = verifierS4();
if (!s4.ok) alertes++;
if (SORTIE) fs.writeFileSync(path.resolve(SORTIE), lignes.join('\n') + '\n', 'utf8');
if (!CALME) console.log(lignes.join('\n') + '\n# S4 ' + (s4.ok ? 'OK' : 'ÉCHEC') + ' rms=' + s4.rms.toFixed(3));
else console.log((alertes ? '✗' : '✓') + ' audit effets : ' + (lignes.length - 1) + ' rendus, S4 ' + (s4.ok ? 'OK' : 'ÉCHEC') + ', ' + alertes + ' alerte(s)');
if (alertes) process.exitCode = 1;
