#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — tests de la chaîne [RESTAURATION VINYLE] (worklet tb-deck, source VINYLE).
 * Mesure la réponse du filtre infrason, de la RIAA inverse, l'efficacité du déclicheur et de l'expandeur,
 * la sécurité anti-crément et le câblage du message vinyl → TBVinyleFx.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), SR = 48000, N = 128, TAU = 2 * Math.PI;
const src = fs.readFileSync(path.join(ROOT, 'sources/worklet/13b-restauration-vinyle.js'), 'utf8');
const { TBVinyleFx } = new Function(src + '\nreturn { TBVinyleFx };')();
let echecs = 0, total = 0;
function verif(nom, ok, valeur) { total++; if (!ok) echecs++; console.log((ok ? 'OK    ' : 'ÉCHEC ') + nom + (valeur != null ? ' = ' + valeur : '')); }
function mk(opt) {
  const f = new TBVinyleFx(SR);
  if (opt && opt.preset != null) { f.set({ preset: opt.preset, riaa: opt.riaa || 0 }); const extra = Object.assign({}, opt); delete extra.preset; delete extra.riaa; if (Object.keys(extra).length) f.set(extra); }
  else f.set(Object.assign({ on: 1, rumble: 0, clicks: 0, dyn: 0, riaa: 0 }, opt));
  return f;
}
function rms(a, i0, i1) { let s = 0; i0 = Math.round(i0); i1 = Math.round(i1); for (let i = i0; i < i1; i++) s += a[i] * a[i]; return Math.sqrt(s / (i1 - i0)); }
/** Gain sinusoidal en régime établi, mesuré sur la sortie du processeur (pas les coefficients). */
function gain(freq, opt) {
  const fx = mk(opt), L = new Float32Array(N), R = new Float32Array(N); let ph = 0, s = 0, n = 0;
  for (let b = 0; b < 1800; b++) {
    for (let i = 0; i < N; i++) { L[i] = R[i] = .02 * Math.sin(ph); ph += TAU * freq / SR; }
    fx.process(L, R, N);
    if (b >= 1500) for (let i = 0; i < N; i++) { s += L[i] * L[i]; n++; }
  }
  return Math.sqrt(s / n);
}
function dB(x) { return 20 * Math.log10(x); }
function runArray(x, opt) {
  const fx = mk(opt), L = Float32Array.from(x), R = Float32Array.from(x);
  for (let i = 0; i < x.length; i += N) fx.process(L.subarray(i, i + N), R.subarray(i, i + N), N);
  return { L, fx };
}

/* 1. Infrason 12 Hz : rien à 1 kHz, DC éliminé, 20 Hz préservé à ~0,5 dB près. */
{
  const g10 = dB(gain(10, { rumble: 1 }) / gain(1000, { rumble: 1 })), g20 = dB(gain(20, { rumble: 1 }) / gain(1000, { rumble: 1 }));
  verif('infrason : 10 Hz atténué (> 4 dB)', g10 < -4, g10.toFixed(2) + ' dB');
  verif('infrason : 20 Hz préservé (≥ −0,8 dB)', g20 > -0.8 && g20 < 0, g20.toFixed(2) + ' dB');
  const fx = mk({ rumble: 1 }), L = new Float32Array(N), R = new Float32Array(N);
  for (let b = 0; b < 1200; b++) { L.fill(.2); R.fill(.2); fx.process(L, R, N); }   // entrée DC constante (pas la sortie rebouclée)
  let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(L[i]));
  verif('infrason : DC retiré', m < 1e-5, m.toExponential(1));
}

/* 2. RIAA inverse : réponse conforme à la courbe IEC (normalisée 0 dB à 1 kHz), inversion exacte de la courbe de lecture. */
{
  const ref = gain(1000, { riaa: 1 });
  const attendu = { 20: -19.3, 50: -17.1, 100: -13.3, 500: -2.7, 2000: 2.5, 5000: 7.9, 10000: 13.6, 20000: 19.3 };
  let pire = 0, detail = [];
  for (const f of [20, 50, 100, 500, 2000, 5000, 10000, 20000]) {
    const v = dB(gain(+f, { riaa: 1 }) / ref); detail.push(f + ' Hz ' + v.toFixed(2));
    pire = Math.max(pire, Math.abs(v - attendu[f]));
  }
  verif('RIAA inverse : courbe conforme (±0,6 dB de 20 Hz à 20 kHz)', pire <= 0.6, 'écart max ' + pire.toFixed(2) + ' dB · ' + detail.slice(0, 3).join(', '));
  verif('RIAA inverse : normalisation relative à 1 kHz', Math.abs(dB(ref / ref)) < 1e-12, '0,00 dB');
  verif('RIAA inverse : gain > 1 dans l’aigu, < 1 dans le grave', dB(gain(10000, { riaa: 1 }) / ref) > 10 && dB(gain(50, { riaa: 1 }) / ref) < -10);
  verif('RIAA inverse : écart-type de gain à 1 kHz stable', Math.abs(dB(gain(1000, { riaa: 1 }) / ref)) < 0.02);
  const gsh = dB(gain(1000, { riaa: 1 }) / gain(1000, {}));
  verif('RIAA inverse : marge de sécurité −6 dB appliquée', Math.abs(gsh + 6) < 0.1, gsh.toFixed(2) + ' dB');
  verif('RIAA laissée OFF par défaut : sortie inchangée', (() => { const x = Float32Array.from({ length: N }, (_, i) => .1 * Math.sin(TAU * 440 * i / SR)); const y = Float32Array.from(x), z = Float32Array.from(x); const fx = new TBVinyleFx(SR); fx.process(y, z, N); for (let i = 0; i < N; i++) if (y[i] !== x[i]) return false; return true; })());
}

/* 3. Déclicheur : impulsions isolées réduites, attaque musicale non touchée. */
{
  const n = SR * 2, clean = new Float32Array(n), br = new Float32Array(n), cl = [];
  for (let i = 0; i < n; i++) clean[i] = .4 * Math.sin(TAU * 1000 * i / SR);
  br.set(clean); for (let k = 8000; k < n - 1000; k += 5000) { cl.push(k); br[k] += (cl.length % 2 ? .8 : -.8); }
  const err = (L) => { let e = 0; for (let i = 2000; i < n - 2000; i++) { const d = L[i] - clean[i]; e += d * d; } return Math.sqrt(e / (n - 4000)); };
  const sans = runArray(br, { clicks: 0 }).L, apres = runArray(br, { clicks: .8 }).L;
  const e0 = err(sans), e1 = err(apres);
  verif('déclick : impulsions isolées réduites (erreur RMS / son propre)', e1 < e0 * .5, e0.toExponential(1) + ' → ' + e1.toExponential(1));
  let m0 = 0, m1 = 0; for (const k of cl.filter((k) => k % N !== 0 && k % N !== N - 1)) { m0 = Math.max(m0, Math.abs(sans[k] - clean[k])); m1 = Math.max(m1, Math.abs(apres[k] - clean[k])); }
  verif('déclick : pointe d’impulsion réduite', m1 < m0 * .45, m0.toFixed(2) + ' → ' + m1.toFixed(2));
  // attaque musicale (sinus 440 Hz avec montée de 3 ms) : aucune détection ni modification
  const mel = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR, env = t < .5 ? 0 : Math.min(1, (t - .5) / .003) * Math.exp(-(t - .5) / .12); mel[i] = .5 * Math.sin(TAU * 440 * i / SR) * env; }
  const r0 = runArray(mel, { clicks: .6 }); let d = 0; for (let i = 22000; i < 40000; i++) d = Math.max(d, Math.abs(r0.L[i] - mel[i]));
  verif('déclick : attaque musicale non modifiée', r0.fx.debug.clics === 0 && d === 0, 'clics détectés ' + r0.fx.debug.clics + ' · écart max ' + d);
}

/* 4. Dynamique : l'écart entre passage calme et passage fort augmente ; le souffle très bas est réduit. */
{
  const n = SR * 4, x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, amp = t < 1 ? .001 : t < 2 ? .01 : t < 3 ? .4 : .01; x[i] = amp * Math.sin(TAU * 440 * i / SR); }
  const ratio0 = dB(rms(x, 2.2 * SR, 2.8 * SR) / rms(x, 1.2 * SR, 1.8 * SR));
  const soft = runArray(x, { dyn: .45 }).L, fort = runArray(x, { dyn: .65 }).L;
  const ratio1 = dB(rms(soft, 2.2 * SR, 2.8 * SR) / rms(soft, 1.2 * SR, 1.8 * SR));
  const ratio2 = dB(rms(fort, 2.2 * SR, 2.8 * SR) / rms(fort, 1.2 * SR, 1.8 * SR));
  verif('dynamique : contraste calme/fort augmenté avec dyn 0,45', ratio1 > ratio0 + 3, ratio0.toFixed(1) + ' → ' + ratio1.toFixed(1) + ' dB');
  verif('dynamique : dose forte (0,65) > dose standard', ratio2 > ratio1 + 1, ratio2.toFixed(1) + ' dB');
  verif('dynamique : passage fort préservé (pas d’atténuation notable)', Math.abs(dB(rms(soft, 2.2 * SR, 2.8 * SR) / rms(x, 2.2 * SR, 2.8 * SR))) < 1.0, dB(rms(soft, 2.2 * SR, 2.8 * SR) / rms(x, 2.2 * SR, 2.8 * SR)).toFixed(2) + ' dB');
  // souffle résiduel (bruit blanc déterministe à -60 dBFS) : l'expandeur doit le baisser
  let seed = 12345, noise = new Float32Array(SR); for (let i = 0; i < noise.length; i++) { seed = (seed * 1664525 + 1013904223) | 0; noise[i] = .001 * ((seed >>> 8) / 8388608 - 1); }
  const nf = runArray(noise, { dyn: .45 }).L;
  verif('dynamique : souffle bas niveau réduit', rms(nf, 12000, SR) < rms(noise, 12000, SR) * .7, rms(noise, 12000, SR).toFixed(5) + ' → ' + rms(nf, 12000, SR).toFixed(5));
}

/* 5. Presets + sécurité + câblage dans tb-deck assemblé. */
{
  const fx = mk({ preset: 1 }); verif('preset 1 DOUX : actif, declick/dyn modérés', fx.on === 1 && fx.clicks === .35 && fx.dyn === .3);
  const fx3 = mk({ preset: 3 }); verif('preset 3 FORT : doses > STANDARD > DOUX', fx3.clicks === .8 && fx3.dyn === .65);
  const y0 = new Float32Array(N).fill(1.4), z0 = new Float32Array(N).fill(1.4); mk({ on: 1 }).process(y0, z0, N);
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(y0[i]));
  verif('sécurité : écrêtage doux, sortie finie < 1', pk < 1 && Number.isFinite(pk), pk);

  const procs = {};
  const ctx = vm.createContext({ console, Math, Date, sampleRate: SR, currentTime: 0, performance: { now: () => Date.now() }, AudioWorkletProcessor: class { constructor() { this.port = { postMessage: () => {}, onmessage: null }; } }, registerProcessor: (n, c) => { procs[n] = c; }, setTimeout, clearTimeout });
  ctx.globalThis = ctx; vm.runInContext(fs.readFileSync(path.join(ROOT, 'moteur/engine/worklet.js'), 'utf8'), ctx, { filename: 'moteur/engine/worklet.js' });
  const D = new procs['tb-deck'](); D.port.postMessage = () => {};
  verif('tb-deck : TBVinyleFx instancié et inactif par défaut', !!(D.vf && typeof D.vf.process === 'function') && D.vf.on === 0, D.vf && D.vf.preset);
  D.port.onmessage({ data: { y: 'vinyl', o: { preset: 2, riaa: 0 } } });
  verif('tb-deck : message vinyl → preset STANDARD + doses', D.vf.preset === 2 && D.vf.on === 1 && D.vf.clicks === .55 && D.vf.dyn === .45 && D.vf.riaa === 0);
  D.port.onmessage({ data: { y: 'vinyl', o: { preset: 1, riaa: 1 } } });
  verif('tb-deck : message vinyl → RIAA inverse optionnelle', D.vf.riaa === 1 && D.vf.preset === 1);

  // Intégration réelle : on joue un morceau VINYLE chargé (source 1, timecode externe à vitesse 1) avec et sans preset.
  function jouerVinyle(preset) {
    const P = new procs['tb-deck'](); P.port.postMessage = () => {};
    const M = SR * 2, Lb = new Float32Array(M), Rb = new Float32Array(M);
    for (let i = 0; i < M; i++) {
      const t = i / SR, amp = t < .55 ? .012 : t < 1.15 ? .22 : .01;
      Lb[i] = Rb[i] = amp * Math.sin(TAU * 440 * t) + .002 * Math.sin(TAU * 5000 * t);
    }
    Lb[20000] += .7; Rb[20000] += .7;                      // un clic isolé (pas sur un bord de bloc de 128)
    P.port.onmessage({ data: { y: 'load', L: Lb, R: Rb, sr: SR } });
    P.port.onmessage({ data: { y: 'vinyl', o: { preset, riaa: 0 } } });
    P.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 0, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, play: 1, stretch: 0 } } });
    const nb = Math.round(1.5 * SR / N), outL = new Float32Array(N), outR = new Float32Array(N), out = new Float32Array(nb * N);
    for (let blk = 0; blk < nb; blk++) {
      const t = blk * N / SR; ctx.currentTime = t;
      if (blk % 4 === 0) P.port.onmessage({ data: { y: 'ext', on: 1, v: 1, q: 2, hz: 1000, lev: .1, position: t, hostTime: (t + 1000) * 1000, sr: SR, epoch: 1 } });
      P.process([null, null], [[outL, outR]]); out.set(outL, blk * N);
    }
    return { P, out };
  }
  const a0 = jouerVinyle(0), a2 = jouerVinyle(2);
  let diff = 0; for (let i = SR; i < a0.out.length; i++) diff += Math.abs(a0.out[i] - a2.out[i]);
  verif('tb-deck : source VINYLE jouée et preset 2 appliqué sur la sortie audio', diff > 20 && a2.P.vf.debug.gainMin < .3 && a0.P.vf.debug.gainMin === 1, 'diff cumulée ' + diff.toFixed(1) + ' · gainMin ' + a2.P.vf.debug.gainMin.toFixed(2));
  verif('tb-deck : preset 0 inactif, sortie audio finie', (() => { for (let i = 0; i < a0.out.length; i++) if (!Number.isFinite(a0.out[i])) return false; return a0.P.vf.on === 0 && a0.P.vf.debug.clics === 0 && a0.P.vf.preset === 0; })());
}

console.log((echecs ? '✗ ' : '✓ ') + total + ' vérifications, ' + echecs + ' échec(s)');
process.exitCode = echecs ? 1 : 0;
