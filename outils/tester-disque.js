#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — étude du SCRATCH TEMPS RÉEL sur disque virtuel (tb-deck).
 *
 * Le mix TAMBOUR est recopié dans un disque virtuel d'une mesure (2 s à 120 BPM = 96 000 échantillons).
 * La tête de lecture avance à la VITESSE LISSÉE du décodeur (tc), intégrée dans la boucle :
 *  - aucun lien avec la cible « direct » de l'ancien anneau : tenir, reculer, pousser n'est plus limité ;
 *  - le pas BRUT de phase du décodeur (v) est très bruité sur le PCM2900 réel (σ≈0,32, pics à +4×) : l'intégrer
 *    directement faisait sauter la lecture. tc (même information, filtrée sur 2–3 ms) donne une tête continue ;
 *  - le transitoire d'un changement de vitesse est donc lissé sur ~2 ms (relance, poussée, dérive ≈ 2 ms au plus),
 *    puis la position revient exactement sur la trajectoire ;
 *  - SLIP (option slip=1 ou message {y:'slip',on:1}) ramène au temps du séquenceur à la libération ;
 *  - sans SLIP le décalage physique du sillon est conservé ;
 *  - le disque garde la dernière mesure quand le mix TAMBOUR devient silencieux.
 *
 * Le timecode est simulé par des messages `ext` horodatés, comme le décodeur natif : position cumulée (secondes),
 * vitesse, hostTime, sr, epoch. Les scénarios de position (B, C, D, E, F, G) émettent une tranche sur une (horloge
 * idéale) pour isoler le filtre ; les autres utilisent la cadence réelle de 4 tranches (93,75 Hz).
 * La source TAMBOUR de test est un motif périodique sur une mesure : son échantillon n dépend que de n % 96000.
 *
 * Usage : node outils/tester-disque.js [--mesurer]
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SR = 48000, N = 128, LEN = SR * 2, TAU = 2 * Math.PI / LEN;
const MESURER = process.argv.includes('--mesurer');

/* Source TAMBOUR de test : somme de partiels, strictement périodique sur une mesure. */
function son(n) {
  return 0.20 * Math.sin(TAU * 220 * n + 0.3)
       + 0.14 * Math.sin(TAU * 347 * n + 1.1)
       + 0.11 * Math.sin(TAU * 509 * n + 2.5)
       + 0.08 * Math.sin(TAU * 733 * n + 0.7)
       + 0.07 * Math.sin(TAU * 941 * n + 3.2)
       + 0.05 * Math.sin(TAU * 1217 * n + 0.1);
}

/* ============================ tb-deck (worklet assemblé) dans un contexte VM ============================ */
const procs = {};
const wctx = vm.createContext({
  console, Math, Date, sampleRate: SR, currentTime: 0, performance: { now: () => Date.now() },
  AudioWorkletProcessor: class { constructor() { this.port = { postMessage: () => {}, onmessage: null }; } },
  registerProcessor: (n, c) => { procs[n] = c; },
  setTimeout, clearTimeout
});
wctx.globalThis = wctx;
vm.runInContext(lire('moteur/engine/worklet.js'), wctx, { filename: 'moteur/engine/worklet.js' });
const TBDeck = procs['tb-deck'];
if (typeof TBDeck !== 'function') throw new Error('tb-deck absent du worklet assemblé');

/**
 * Joue `total` secondes de TAMBOUR VINYLE dans tb-deck.
 *  vB(blk)  : vitesse du sillon à la tranche blk (défaut 1). Les messages ext sont émis toutes les 4 tranches
 *             (93,75 Hz) et aux bornes de tranche : la valeur y est celle de la tranche courante.
 *  pvB(blk) : déplacement physique réel (défaut = vB ; permet de simuler une dérive de position).
 *  live(t)  : booléen, présence du mix TAMBOUR (défaut true).
 *  slip     : active SLIP dès le départ.
 *  cadence  : période des messages ext en tranches (défaut 4 → 93,75 Hz).
 * Retourne { D, sortie, etats } ; etats[blk].rAvant est la tête AVANT le traitement de la tranche blk.
 */
function jouer(total, opt = {}) {
  const D = new TBDeck();
  D.port.postMessage = () => {};
  D.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 1, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, stretch: 0, slip: opt.slip ? 1 : 0 } } });
  const nb = Math.round(total * SR / N), dtb = N / SR, host = opt.host == null ? 1000 : opt.host;
  const cadence = opt.cadence || 4;
  const inL = new Float32Array(N), inR = new Float32Array(N), outL = new Float32Array(N), outR = new Float32Array(N);
  const sortie = new Float32Array(nb * N);
  const etats = [];
  let pos = 0, sample = 0;
  for (let blk = 0; blk < nb; blk++) {
    const t = blk * dtb;
    const v = opt.vB ? opt.vB(blk, t) : 1;
    const pv = opt.pvB ? opt.pvB(blk, t) : v;
    wctx.currentTime = t;
    if (blk % cadence === 0) {
      D.port.onmessage({ data: { y: 'ext', on: 1, v, q: 2, hz: 440, lev: 0.1, position: pos, hostTime: (t + host) * 1000, sr: SR, epoch: 1 } });
    }
    const present = opt.live ? opt.live(t) : true;
    for (let j = 0; j < N; j++) { const x = present ? (opt.source ? opt.source(sample + j) : son(sample + j)) : 0; inL[j] = x; inR[j] = x; }
    const rAvant = D.disque.r;
    D.process([null, [inL, inR]], [[outL, outR]]);
    sortie.set(outL, blk * N);
    const d = D.disque;
    etats.push({ blk, t, sample, rAvant, r: d.r, ancre: d.ancre, avance: d.avance, tc: D.tc, pw: D.pw, tw: D.tw,
      main: d.main, verrou: d.verrou, gw: d.gw, fondu: d.fondu, actif: d.actif, cur: d.cur, gele: d.gele, ecrit: d.ecrit });
    pos += pv * dtb; sample += N;
  }
  return { D, sortie, etats };
}

const ms = (x) => x / (SR / 1000);
const rms = (a, i0, i1) => { let s = 0; for (let i = i0; i < i1; i++) s += a[i] * a[i]; return Math.sqrt(s / (i1 - i0)); };
let echecs = 0, total = 0;
function verif(nom, ok, valeur) {
  total++; if (!ok) echecs++;
  console.log((ok ? 'OK    ' : 'ÉCHEC ') + nom + ' = ' + valeur);
}

/* ============================ A. vitesse normale : le disque colle au direct sans retard ============================ */
{
  const R = jouer(2.5);
  let m = 0; for (let i = 0; i < R.sortie.length; i++) { const d = Math.abs(R.sortie[i] - son(i)); if (d > m) m = d; }
  verif('A · vitesse normale : écart maximal avec le direct', m < 1e-6, m.toExponential(1));
  verif('A · disque virtuel : une mesure de 2 s à 48 kHz', R.D.disque.L === 96000 && R.D.disque.dL.length === 96000, R.D.disque.L);
  if (MESURER) console.log('      A · fin : avance = ' + ms(R.etats[R.etats.length - 1].avance).toFixed(6) + ' ms, ancre = ' + R.D.disque.ancre.toFixed(3) + ' éch.');
}

/* ============================ B. disque tenu 1 s puis relâché : silence, puis relance exactement au même point ============================ */
{
  const stop = 750, lache = stop + 375;                 // 2,000 s → 3,000 s à 375 tranches/s
  const R = jouer(4.4, { cadence: 1, vB: (b) => (b < stop ? 1 : b < lache ? 0 : 1) });
  const i0 = stop * N, i1 = lache * N;
  const sil = rms(R.sortie, i0 + 40 * 48, i1);           // après 40 ms de fondu
  verif('B · disque tenu : silence (RMS)', sil < 1e-6, sil.toExponential(1));
  const attendu = (b) => ((stop * N) + (b - lache) * N + LEN) % LEN;
  let pire = 0;
  for (let b = lache + 8; b < R.etats.length; b++) { const e = R.etats[b]; if (e.rAvant == null) continue; let d = Math.abs((e.rAvant % LEN) - attendu(b)); if (d > LEN / 2) d = LEN - d; if (ms(d) > pire) pire = ms(d); }
  verif('B · relance après 1 s : erreur de position (ms)', pire < 0.05, pire.toFixed(6));
  // Le son relu après la relance est bien celui du sillon, pas une cible « direct » : le motif est périodique,
  // on vérifie l'échantillon attendu au point de reprise.
  let md = 0;
  for (let k = 0; k < 960; k++) { const d = Math.abs(R.sortie[(lache + 8) * N + k] - son(attendu(lache + 8) + k)); if (d > md) md = d; }
  if (MESURER) console.log('      B · reprise : position ' + ms(R.etats[lache + 8].rAvant % LEN).toFixed(3) + ' ms, écart au repère gelé ' + ms(R.etats[lache + 8].avance).toFixed(3) + ' ms ; décalage conservé ensuite = ' + ms(R.etats[R.etats.length - 1].avance).toFixed(3) + ' ms');
  verif('B · relance : le son relu est le sillon attendu', md < 5e-5, md.toExponential(1));
}

/* ============================ C. poussée ×2 : la tête avance deux fois plus vite, sans perdre de position ============================ */
{
  const debut = 800, duree = 40;                        // 40 tranches à ×2 = 106,667 ms de sillon en plus
  const R = jouer(4.0, { cadence: 1, vB: (b) => (b >= debut && b < debut + duree ? 2 : 1) });
  const attendu = (b) => (b <= debut ? b * N : (debut * N) + 2 * Math.max(0, Math.min(duree, b - debut)) * N + Math.max(0, b - debut - duree) * N);
  let pire = 0;
  for (let b = 0; b < R.etats.length; b++) { const e = R.etats[b]; if (e.rAvant == null) continue; pire = Math.max(pire, Math.abs(e.rAvant - attendu(b))); }
  // Le déplacement passe par le filtre de vitesse du décodeur (3 ms) : la position peut être en avance/retard de ~2 ms
  // pendant le transitoire d'une poussée, puis revient exactement sur la trajectoire.
  verif('C · poussée ×2 : erreur de position (ms)', ms(pire) < 3, ms(pire).toFixed(6));
  const b0 = 820; let e2 = 0, n = 0;
  for (let k = 0; k < 960; k++) { const d = R.sortie[b0 * N + k] - son(R.etats[b0].rAvant + 2 * k); e2 += d * d; n++; }
  const er = Math.sqrt(e2 / n);
  verif('C · poussée ×2 : ressemblance au sillon ×2 (erreur RMS)', er < 0.002, er.toExponential(1));
  if (MESURER) console.log('      C · dépassement après la poussée = ' + ms(R.etats[900].avance).toFixed(3) + ' ms (attendu 106,667 ms)');
}

/* ============================ D. huit baby scratches : retour au même point, silence pendant les tenues ============================ */
{
  const debut = 752, avant = 96, tenue = 16, arriere = 96;
  const cycle = avant + tenue + arriere + tenue;        // 224 tranches = 0,597 s, déplacement net nul
  const R = jouer(8.0, { cadence: 1, vB: (b) => {
    if (b < debut || b >= debut + 8 * cycle) return 1;
    const ph = (b - debut) % cycle;
    if (ph < avant) return 1.5;
    if (ph < avant + tenue) return 0;
    if (ph < avant + tenue + arriere) return -1.5;
    return 0;
  } });
  const p0 = R.etats[debut].rAvant;
  let pire = 0;
  for (let k = 0; k <= 8; k++) { const e = R.etats[debut + k * cycle]; let d = e.rAvant - p0; pire = Math.max(pire, Math.abs(d)); if (MESURER) console.log('      D · cycle ' + k + ' : point ' + ms(e.rAvant % LEN).toFixed(4) + ' ms'); }
  verif('D · baby scratch ×8 : dérive du même point (ms)', ms(pire) < 3, ms(pire).toFixed(6));
  let pireRms = 0;
  for (let k = 0; k < 8; k++) {
    const finTenue = debut + k * cycle + avant + tenue; // fin de la tenue « avant »
    const i1 = (finTenue - 1) * N, i0 = i1 - N;           // dernière tranche de la tenue (≈ 40 ms après l'arrêt)
    pireRms = Math.max(pireRms, rms(R.sortie, i0, i1 + N));
    const finTenue2 = debut + k * cycle + cycle;
    const j1 = (finTenue2 - 1) * N, j0 = j1 - N;
    pireRms = Math.max(pireRms, rms(R.sortie, j0, j1 + N));
  }
  verif('D · baby scratch : son figé pendant les tenues (RMS max)', pireRms < 1e-4, pireRms.toExponential(1));
  if (MESURER) console.log('      D · r au début = ' + p0 + ', après 8 cycles = ' + R.etats[debut + 8 * cycle].rAvant);
}

/* ============================ E. réaction à l'arrêt : délai entre la vitesse 0 et le silence du moteur audio ============================ */
{
  const stop = 750; const R = jouer(3.0, { cadence: 1, vB: (b) => (b < stop ? 1 : 0) });
  const i0 = stop * N; const seuil = 0.002;              // ≈ −54 dBFS
  let fin = i0 - 1; for (let i = i0; i < R.sortie.length; i++) if (Math.abs(R.sortie[i]) > seuil) fin = i;
  const delai = (fin - i0 + 1) / (SR / 1000);
  verif('E · réaction à l’arrêt dans le moteur audio (ms)', delai < 40, delai.toFixed(2));
  const silence = rms(R.sortie, i0 + Math.round(SR * 0.05), i0 + Math.round(SR * 0.5));
  verif('E · silence stable après l’arrêt (RMS)', silence < 1e-7, silence.toExponential(1));
  if (MESURER) console.log('      E · seuil ' + seuil + ' ; à 20 ms RMS = ' + rms(R.sortie, i0 + 960, i0 + 960 + N).toFixed(5) + ' ; gain=' + R.etats[stop + 10].gw.toFixed(4));
}

/* ============================ F. SLIP : après le scratch, l'aiguille revient au temps du séquenceur ============================ */
{
  const stop = 750, lache = 975;                          // tenue 600 ms exactement (375 tranches/s)
  const R = jouer(4.3, { cadence: 1, slip: 1, vB: (b) => (b < stop ? 1 : b < lache ? 0 : 1) });
  const apres = 1313;                                     // 3,501 s : 0,901 s après la libération (2,600 s)
  const e = R.etats[apres];
  const ecart = ms(e.avance);
  verif('F · SLIP : écart avec le séquenceur 0,9 s après (ms)', Math.abs(ecart) < 0.05, ecart.toFixed(6));
  verif('F · SLIP : aiguille reverrouillée', e.verrou === 1 && e.fondu === 0, e.verrou);
  let md = 0; for (let i = apres * N; i < apres * N + 960; i++) md = Math.max(md, Math.abs(R.sortie[i] - son(i)));
  verif('F · SLIP : le son réentendu est le direct', md < 1e-3, md.toExponential(1));
  if (MESURER) console.log('      F · max |avance| après retour = ' + ms(Math.max(...R.etats.slice(lache).filter((x) => x.fondu === 0 && x.verrou === 1).map((x) => Math.abs(x.avance)))).toFixed(6) + ' ms ; pendant la tenue = ' + ms(R.etats[900].avance).toFixed(2) + ' ms');
}

/* ============================ F2. SLIP pendant huit baby scratches : la main ne se relâche pas au passage par la vitesse 1 ============================ */
{
  const debut = 752, cycle = 192;                       // +1,5× pendant 96 tranches, puis −1,5× pendant 96
  const R = jouer(7.4, { slip: 1, vB: (b) => {
    if (b < debut || b >= debut + 8 * cycle) return 1;
    return ((b - debut) % cycle) < 96 ? 1.5 : -1.5;
  } });
  let faux = 0;
  for (let b = debut; b < debut + 8 * cycle; b++) if (!R.etats[b].main) faux++;
  verif('F · SLIP : main tenue pendant les 8 allers-retours (relâchements prématurés)', faux === 0, faux);
  const apres = debut + 8 * cycle + 300;                // 0,8 s après le retour à 1 : rentré au temps et reverrouillé
  const e = R.etats[apres];
  verif('F · SLIP : retour au temps après un vrai baby scratch (écart ms)', Math.abs(ms(e.avance)) < 0.05 && e.verrou === 1 && e.main === 0, ms(e.avance).toFixed(6));
  if (MESURER) console.log('      F · au point d’avance maximal du cycle : +' + ms(R.etats[debut + 96].avance).toFixed(2) + ' ms ; après relâchement : ' + ms(e.avance).toFixed(3) + ' ms, verrou=' + e.verrou);
}

/* ============================ G. sans SLIP : le décalage physique du sillon est conservé ============================ */
{
  const stop = 750, lache = 975;
  const R = jouer(4.3, { cadence: 1, vB: (b) => (b < stop ? 1 : b < lache ? 0 : 1) });
  const apres = 1313; const e = R.etats[apres];
  const ecart = ms(e.avance);
  verif('G · sans SLIP : décalage conservé, attendu −600 ms', Math.abs(ecart + 600) < 0.05, ecart.toFixed(6));
  let md = 0; const retard = Math.round(0.6 * SR);
  for (let i = apres * N; i < apres * N + 960; i++) md = Math.max(md, Math.abs(R.sortie[i] - son(i - retard)));
  if (MESURER) console.log('      G · erreur RMS au direct retardé de 600 ms = ' + md.toExponential(1));
  verif('G · sans SLIP : le sillon continue 600 ms en arrière', md < 1e-5, md.toExponential(1));
}

/* ============================ H. séquenceur arrêté : le disque garde la dernière mesure ============================ */
{
  const R = jouer(4.6, { live: (t) => t < 2.2 });
  const i0 = Math.round(2.3 * SR), i1 = Math.round(4.4 * SR);
  const apres = rms(R.sortie, i0, i1);
  verif('H · séquenceur arrêté : le disque garde le son (RMS)', apres > 0.1, apres.toFixed(3));
  const e = R.etats[Math.round(3 * SR / N)];
  verif('H · capture gelée, tête toujours pilotée par le timecode', e.actif === 0 && e.rAvant != null && e.main === 0, 'actif=' + e.actif);
  let md = 0; for (let i = i0; i < i1; i++) md = Math.max(md, Math.abs(R.sortie[i] - son(i % LEN)));
  if (MESURER) console.log('      H · écart au motif périodique conservé = ' + md.toExponential(1) + ' ; avance = ' + ms(e.avance).toFixed(3) + ' ms');
  verif('H · la mesure conservée est intacte', md < 1e-5, md.toExponential(1));
}

/* ============================ I. copie du mix dans le disque : aucun échantillon manquant ou faux ============================ */
{
  const R = jouer(0.5);
  const d = R.D.disque, n = Math.round(0.5 * SR);
  let manquants = 0, faux = 0;
  for (let c = 0; c < 2; c++) {
    const tampon = c === 0 ? d.dL : d.dR;
    for (let i = 0; i < n; i++) {
      const attendu = Math.fround(son(i)), recu = tampon[i % d.L];
      if (attendu !== 0 && recu === 0) manquants++;
      if (recu !== attendu) faux++;
    }
  }
  verif('I · copie stéréo dans le disque : échantillons manquants', manquants === 0, manquants);
  verif('I · copie stéréo dans le disque : échantillons faux', faux === 0, faux);
  if (MESURER) console.log('      I · curseur de capture = ' + d.cur + ' ; ' + n + ' échantillons copiés par canal, boucle de ' + d.L);
}

/* ============================ J. scratch LONG sans SLIP : la boucle figée ne saute plus après la reprise ============================ */
{
  // Source non périodique sur une mesure : si la capture reprend au milieu du sillon figé, le raccord ancien/nouveau
  // produit un saut. C'était le défaut réel : qq centaines de ms à ~1,3 s après la reprise, selon la longueur du scratch.
  const varSource = (n) => {
    const t = n / SR, env = 0.55 + 0.4 * Math.sin(TAU * 2 * t / 8);
    return env * (0.22 * Math.sin(TAU * 110 * t) + 0.14 * Math.sin(TAU * 231 * t + 0.3) + 0.06 * Math.sin(TAU * 530 * t + 1));
  };
  const t0 = 2.5, dur = 1.5, t1 = t0 + dur;                // poussée ×1,5 pendant 1,5 s (≈ 0,75 s de sillon en plus)
  const R = jouer(7.0, { source: varSource, vB: (b) => { const t = b * N / SR; return t >= t0 && t < t1 ? 1.5 : 1; } });
  const e = R.etats[Math.round((t1 + 0.05) * SR / N)];
  verif('J · scratch long sans SLIP : la capture est gelée après la main', e.main === 0 && e.gele === 1 && !e.ecrit, 'gele=' + e.gele + ' ecrit=' + e.ecrit);
  // saut local = plus grand |x[n]−2x[n−1]+x[n−2]| après la reprise. Avec l'ancien code (recopie qui reprend au début
  // de la course d'écriture), 0,165 ; avec la boucle figée, il ne reste que ≈0,014 (la fin naturelle de la source).
  let mx = 0, mi = 0; const a = R.sortie;
  for (let i = Math.round((t1 + 0.05) * SR); i < a.length; i++) { const d = Math.abs(a[i] - 2 * a[i - 1] + a[i - 2]); if (d > mx) { mx = d; mi = i; } }
  verif('J · scratch long sans SLIP : aucun saut à la reprise (second diff max < 0,05)', mx < 0.05, mx.toFixed(4) + ' à ' + (mi / SR).toFixed(3) + ' s');
  const ea = R.etats[Math.round((t1 + 0.2) * SR / N)], eb = R.etats[Math.round((t1 + 1.5) * SR / N)];
  verif('J · scratch long sans SLIP : décalage conservé après la reprise', Math.abs(ms(eb.avance) - ms(ea.avance)) < 0.1, ms(ea.avance).toFixed(1) + ' → ' + ms(eb.avance).toFixed(1) + ' ms');
  const avant = R.D.disque.r; R.D.port.onmessage({ data: { y: 'slip', on: 1 } });
  verif('J · bascule SLIP OUI sur un disque figé : retour au direct avec fondu', R.D.disque.gele === 0 && R.D.disque.fondu > 0 && Math.abs(R.D.disque.r - R.D.tw) < 1, 'gele=' + R.D.disque.gele + ' · fondu=' + R.D.disque.fondu + ' · avant=' + avant);
  const RS = jouer(4.0, { slip: 1, cadence: 1, vB: (b) => (b < 750 ? 1 : b < 900 ? 0 : 1) });
  verif('J · SLIP OUI : la capture reprend au direct (gele=0)', RS.D.disque.gele === 0 && RS.etats[1300].verrou === 1 && RS.etats[1300].gele === 0, 'gele=' + RS.D.disque.gele);
}

console.log((echecs ? '✗ ' : '✓ ') + total + ' vérifications, ' + echecs + ' échec(s)');
process.exitCode = echecs ? 1 : 0;
