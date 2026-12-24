#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — [TAMBOUR VINYLE · GRAPHE] deux disques A/B et crêtes.
 *
 * Simule le worklet assemblé (tb-deck, mode tam2) avec un timecode natif et
 * l'horloge de phase du motif envoyée par le fil principal :
 *   - le disque A est lu et dessiné ; le séquenceur s'enregistre dans B ;
 *   - échange sans copie au début de boucle, main levée, fondu de 12 ms ;
 *   - aucun SLIP : le décalage de la tête traverse l'échange ;
 *   - longueur dynamique (tempo / motif), crêtes incrémentales et instantané.
 *
 * Usage : node outils/tester-tamvinyle.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SR = 48000, N = 128, LEN = SR * 2, TAU = 2 * Math.PI / LEN;
const procs = {};
const wctx = vm.createContext({
  console, Math, Date, sampleRate: SR, currentTime: 0, performance: { now: () => Date.now() },
  AudioWorkletProcessor: class { constructor() { this.port = { postMessage: () => {}, onmessage: null }; } },
  registerProcessor: (n, c) => { procs[n] = c; }, setTimeout, clearTimeout
});
wctx.globalThis = wctx;
vm.runInContext(lire('moteur/engine/worklet.js'), wctx, { filename: 'moteur/engine/worklet.js' });
const TBDeck = procs['tb-deck'];
if (typeof TBDeck !== 'function') throw new Error('tb-deck absent du worklet assemblé');

/* Source périodique sur une mesure : graves + médiums + aigus pour les crêtes. */
function son(n) {
  const ph = n * TAU;
  return 0.20 * Math.sin(100 * ph + 0.3)     // 100 tours / 2 s ≈ 50 Hz (graves)
       + 0.14 * Math.sin(500 * ph + 1.1)     // ≈ 250 Hz (médiums)
       + 0.10 * Math.sin(2200 * ph + 2.5)    // ≈ 1,1 kHz (aigus)
       + 0.05 * Math.sin(6000 * ph + 0.7);   // ≈ 3 kHz
}
const ms = (x) => x / (SR / 1000);
let echecs = 0, total = 0;
function verif(nom, ok, valeur) { total++; if (!ok) echecs++; console.log((ok ? 'OK    ' : 'ÉCHEC ') + nom + ' = ' + valeur); }
function module(x, n) { x %= n; return x < 0 ? x + n : x; }

/**
 * Joue `total` secondes.
 *  vB(blk,t)     vitesse lissée annoncée par le décodeur (défaut 1)
 *  pvB(blk,t)    déplacement physique du sillon (défaut = vB)
 *  source(n)     échantillon du mix TAMBOUR à l'index absolu n (défaut son(n % LEN))
 *  len           longueur initiale du motif en échantillons (défaut 96000)
 *  tlen(t)       longueur demandée à cet instant (facultatif)
 *  run(t)        1 = séquenceur en marche, 0 = arrêté (défaut 1)
 *  tamph         false = ne plus envoyer l'horloge de phase
 */
function jouer(total, opt = {}) {
  const D = new TBDeck(), recus = [];
  D.port.postMessage = (m) => recus.push(m);
  D.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 1, tam2: 1, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, stretch: 0 } } });
  let len = opt.len || LEN, lenEnCours = len;
  D.port.onmessage({ data: { y: 'tlen', n: len } });
  const inL = new Float32Array(N), inR = new Float32Array(N), outL = new Float32Array(N), outR = new Float32Array(N);
  const sortie = new Float32Array((Math.ceil(total * SR / N) + 2) * N), etats = [];
  let sample = 0, pos = 0, verVue = 0, swap = 0, picR = 0;
  let actif = 1;
  for (let blk = 0, t = 0; t < total; blk++, t += N / SR) {
    const v = opt.vB ? opt.vB(blk, t) : 1, pv = opt.pvB ? opt.pvB(blk, t) : v;
    wctx.currentTime = t;
    if (opt.vactif) { const nv = opt.vactif(t) ? 1 : 0; if (nv !== actif) { actif = nv; D.port.onmessage({ data: { y: 'vactif', on: actif } }); } }
    if (blk % 4 === 0) D.port.onmessage({ data: { y: 'ext', on: 1, v, q: 2, hz: 440, lev: 0.1, position: pos, hostTime: (t + 1000) * 1000, sr: SR, epoch: 1 } });
    const nl = opt.tlen ? opt.tlen(t) : len;
    if (nl !== lenEnCours) { len = nl; lenEnCours = nl; D.port.onmessage({ data: { y: 'tlen', n: len } }); }
    if (opt.tamph !== false) D.port.onmessage({ data: { y: 'tamph', p: (sample % len) / SR + (opt.jitter ? opt.jitter(blk, t) : 0), at: t, run: opt.run ? (opt.run(t) ? 1 : 0) : 1 } });
    const src = opt.source || ((n) => son(n % len));
    for (let j = 0; j < N; j++) { const x = src(sample + j); inL[j] = x; inR[j] = x; }
    const avant = D.v2.a.r;
    D.process([null, [inL, inR]], [[outL, outR]]);
    sortie.set(outL, blk * N);
    const A = D.v2.a;
    if (D.v2.ver !== verVue) { swap++; verVue = D.v2.ver; }
    etats.push({ blk, t, sample, rAvant: avant, r: A.r, rMod: A.r == null ? null : module(A.r, A.len), len: A.len, lenB: D.v2.b.len,
      ver: D.v2.ver, main: A.main, plein: D.v2.plein(A), rempli: A.rempli, fade: !!D.v2.fade, vus: A.vus, cols: A.cols });
    if (Math.abs(outL[64]) > picR) picR = Math.abs(outL[64]);
    sample += N; pos += pv * N / SR;
  }
  return { D, recus, sortie, etats, swaps: swap };
}

/* ============================ 1. boucle dynamique et échange A/B ============================ */
{
  const R = jouer(5.2);
  verif('1 · disque = longueur du motif (16 pas à 120 BPM = 2 s)', R.D.v2.a.len === LEN, R.D.v2.a.len);
  verif('1 · échange A/B effectué (version passée de 1 à 2)', R.swaps >= 2, R.swaps);
  const apres = R.D.v2.a;
  verif('1 · B est devenu A (plein après échange)', R.D.v2.plein(apres) && R.D.v2.b.rempli >= 0, 'vus=' + apres.vus + '/' + apres.cols);
  // après un tour complet, le son relu est exactement le contenu du disque A, à la tête r
  const e = R.etats[Math.round(4.5 * SR / N)]; let md = 0;
  for (let k = 0; k < 1200; k++) md = Math.max(md, Math.abs(R.sortie[e.blk * N + k] - son(e.rAvant + k)));
  verif('1 · après échange, le disque B relu est le contenu de A sous la tête', md < 4e-3, md.toExponential(1));
  const off1 = ((e.rAvant - e.sample) % LEN + LEN * 1.5) % LEN - LEN / 2;
  verif('1 · l’échange ne saute pas au direct (décalage d’horloge conservé, ms)', Math.abs(ms(off1)) < 4, ms(off1).toFixed(3));
  // messages : position toutes les ~21 ms, instantané puis crêtes incrémentales
  const st = R.recus.filter((m) => m.y === 'st' && m.v2), vcr = R.recus.filter((m) => m.y === 'vcr'), vcu = R.recus.filter((m) => m.y === 'vcu');
  verif('1 · position envoyée à l’écran toutes les 8 tranches (~21 ms)', st.length >= 200, st.length);
  verif('1 · message de position : longueur, position [0,1), vitesse', st.every((m) => m.vl === LEN && m.vr >= 0 && m.vr < 1 && Number.isFinite(m.vsp)), st.length);
  verif('1 · instantané de crêtes à la création et à chaque échange', vcr.length >= 2, vcr.length);
  verif('1 · crêtes incrémentales pendant le premier tour', vcu.length > 10, vcu.length);
  const sum = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
  verif('1 · les trois bandes de crêtes contiennent du signal', sum(vcr[vcr.length - 1].lo) > 0 && sum(vcr[vcr.length - 1].mi) > 0 && sum(vcr[vcr.length - 1].hi) > 0,
    [sum(vcr[vcr.length - 1].lo).toFixed(2), sum(vcr[vcr.length - 1].mi).toFixed(2), sum(vcr[vcr.length - 1].hi).toFixed(2)].join(' / '));
}

/* ============================ 2. aucun SLIP : le décalage traverse l'échange ============================ */
{
  const stop = Math.round(2.5 * SR / N), lache = Math.round(3.1 * SR / N);
  const R = jouer(5.4, { vB: (b) => (b < stop ? 1 : b < lache ? 0 : 1) });
  // avant le prochain début de boucle, la tête a reculé de 600 ms par rapport au direct
  const e1 = R.etats[Math.round(3.3 * SR / N)];
  verif('2 · sans SLIP, décalage conservé après le relâchement (ms)', Math.abs(ms(((e1.rMod - e1.sample) % LEN + LEN * 1.5) % LEN - LEN / 2) + 600) < 5,
    ms(((e1.rMod - e1.sample) % LEN + LEN * 1.5) % LEN - LEN / 2).toFixed(2));
  // le son relu avant l'échange est le sillon d'avant le scratch
  const eb = R.etats[Math.round(3.3 * SR / N)]; let md = 0;
  for (let k = 0; k < 1200; k++) md = Math.max(md, Math.abs(R.sortie[eb.blk * N + k] - son(eb.rAvant + k)));
  verif('2 · après relâchement, le son relu est bien le sillon sous la tête', md < 4e-3, md.toExponential(1));
  // l'échange A/B a lieu à la fin de la boucle de A et ne remet PAS la tête au direct
  const e2 = R.etats[Math.round(4.9 * SR / N)];
  verif('2 · échange A/B après le scratch (nouvelle version)', R.swaps >= 2, R.swaps);
  verif('2 · après échange, le décalage de 600 ms est toujours là (ms)', Math.abs(ms(((e2.rMod - e2.sample) % LEN + LEN * 1.5) % LEN - LEN / 2) + 600) < 5,
    ms(((e2.rMod - e2.sample) % LEN + LEN * 1.5) % LEN - LEN / 2).toFixed(2));
  const ec = R.etats[Math.round(4.95 * SR / N)]; md = 0;
  for (let k = 0; k < 1200; k++) md = Math.max(md, Math.abs(R.sortie[ec.blk * N + k] - son(ec.rAvant + k)));
  verif('2 · après échange, le son reste le disque décalé (pas de saut au direct)', md < 4e-3, md.toExponential(1));
}

/* ============================ 3. changement de tempo : A garde son ancienne boucle ============================ */
{
  const L2 = Math.round(SR * 2.5), t0 = 2.2; // A déjà plein, B s'enregistre ; on demande alors 2,5 s
  const R = jouer(6.6, { len: LEN, tlen: (t) => (t >= t0 ? L2 : LEN), source: (n) => son(n % (n >= Math.round(t0 * SR) ? L2 : LEN)) });
  const eAvant = R.etats[Math.round((t0 + 0.03) * SR / N)], eApres = R.etats[Math.round(6.2 * SR / N)];
  verif('3 · pendant la préparation, A garde son ancienne longueur', eAvant.len === LEN && eAvant.lenB === L2, eAvant.len + ' / ' + eAvant.lenB);
  verif('3 · après échange, A a la nouvelle longueur du motif', eApres.len === L2, eApres.len);
  const e3 = R.etats[Math.round(6.3 * SR / N)]; let md = 0;
  for (let k = 0; k < 1200; k++) md = Math.max(md, Math.abs(R.sortie[e3.blk * N + k] - son(e3.rAvant + k)));
  verif('3 · après échange, le son suit la nouvelle boucle', md < 4e-3, md.toExponential(1));
}

/* ============================ 4. séquenceur arrêté : le dernier disque reste scratchable ============================ */
{
  const tArret = 4.2, tReprise = 5.0;
  const R = jouer(5.6, { run: (t) => !(t >= tArret && t < tReprise) });
  const e = R.etats[Math.round(4.8 * SR / N)];
  verif('4 · séquenceur arrêté : A reste plein (dernier disque)', e.plein && e.len === LEN, 'plein=' + e.plein);
  const e4 = R.etats[Math.round(4.5 * SR / N)]; let md = 0;
  for (let k = 0; k < 1200; k++) md = Math.max(md, Math.abs(R.sortie[e4.blk * N + k] - son(e4.rAvant + k)));
  verif('4 · séquenceur arrêté : le disque continue de se lire', md < 4e-3, md.toExponential(1));
}

/* ============================ 5. source vide : le silence est enregistré ============================ */
{
  // premier tour : motif (disque A) ; dès que B est prêt, le flux devient nul et B enregistre le silence.
  const tVide = 2.2, R = jouer(5.0, { source: (n) => (n >= Math.round(tVide * SR) ? 0 : son(n % LEN)) });
  const apres = R.D.v2.a;
  verif('5 · motif vide : B a enregistré un tour complet de silence', R.swaps >= 2 && R.D.v2.plein(apres), R.swaps);
  // après l'échange vers le disque silencieux, la sortie est nulle (plus de son figé)
  let pk = 0; for (let i = Math.round(4.4 * SR); i < Math.round(4.9 * SR); i++) pk = Math.max(pk, Math.abs(R.sortie[i]));
  verif('5 · motif vide : après échange, le disque relu est silencieux', pk < 1e-7, pk.toExponential(1));
}

/* ============================ 6. variables exposées pour le graphe et le fantôme ============================ */
{
  const st = lire('sources/moteur/26-module-dj.js'), ui = lire('interface/ui-dj.js'), vi = lire('interface/ui-dj-vinyle.js');
  verif('6 · le module DJ demande le nouveau moteur (tam2)', /tam2\s*:\s*1/.test(st), 'tam2:1');
  verif('6 · le module DJ envoie longueur et phase du motif', /y:\s*'tlen'/.test(st) && /y:\s*'tamph'/.test(st), 'tlen + tamph');
  verif('6 · l’interface dessine le disque A et le fantôme', /function laneDisque/.test(ui) && /function marksDisque/.test(ui) && /ghost\(\)\.hits/.test(ui), 'laneDisque + marksDisque');
  verif('6 · plus de réglage SLIP/TLAG à l’écran', !/AVANCE DIRECT \(TLAG\)/.test(ui) && !/SLIP · RETOUR AU TEMPS/.test(ui), 'absent');
  verif('6 · sélecteur VINYLE → A | B dans la colonne centrale', /DJVINYLE\.selecteur\(TB, UI, AB\)/.test(ui) && /vsel\.el/.test(ui) && /function selecteur/.test(vi), 'A/B');
}

/* ============================ 7. gigue de l'horloge de phase (vrai PC) ============================ */
{
  // Sur un vrai PC, les messages tamph arrivent toutes les 25 ms avec une gigue de quelques ms.
  // L'ancien curseur recalculé à chaque bloc sautait des colonnes : A n'était jamais « plein »,
  // B ne prenait jamais le relais et le disque restait une boucle de direct. Le curseur ancré
  // une fois doit remplir A puis B et déclencher l'échange malgré cette gigue.
  const J = [0.0035, -0.003, 0.002, -0.004, 0.001, -0.0025];
  const R = jouer(6.2, { jitter: (blk) => J[(blk >> 2) % J.length] });
  verif('7 · phase tramée (±4 ms à chaque message) : A puis B se remplissent', R.swaps >= 2, R.swaps);
  verif('7 · phase tramée : le disque B est plein après échange', R.D.v2.plein(R.D.v2.a), R.D.v2.a.vus + '/' + R.D.v2.a.cols);
  const vcr = R.recus.filter((m) => m.y === 'vcr');
  verif('7 · phase tramée : l’instantané d’échange annonce un disque plein', vcr.length >= 2 && vcr[vcr.length - 1].plein === 1, vcr.length);
}

/* ============================ 8. prise en main A/B : la platine libre tourne seule ============================ */
{
  // À 2,5 s la main arrête le vinyle ; à 3,0 s on passe la platine en LIBRE, pendant que le vinyle est
  // toujours « tenu » (vitesse 0) ; à 4,2 s on la reprend en main alors que le vinyle est toujours arrêté.
  const R = jouer(5.8, { vB: (b, t) => (t >= 2.5 && t < 5 ? 0 : 1), vactif: (t) => !(t >= 3.0 && t < 4.2) });
  const E = (t) => R.etats[Math.round(t * SR / N)];
  const a = E(2.7), b = E(3.0);                       // active, main sur le disque : la tête est arrêtée
  verif('8 · platine ACTIVE pendant le scratch : la tête ne bouge pas', Math.abs(b.r - a.r) < 50, (b.r - a.r).toFixed(2));
  const c = E(4.1), d = E(4.2);                       // libre : elle tourne à sa vitesse stable malgré tc=0
  verif('8 · platine LIBRE : elle reprend sa vitesse normale pendant que le vinyle reste à 0', (d.r - c.r) > 0.9 * SR * 0.1, (d.r - c.r).toFixed(0));
  const e = E(4.5), f = E(4.9);                       // réactivée avec le vinyle toujours arrêté : elle s'arrête
  verif('8 · reprise en main avec vinyle arrêté : la nouvelle platine active s’arrête', Math.abs(f.r - e.r) < 30, (f.r - e.r).toFixed(2));
  let pk = 0; for (let i = Math.round(3.2 * SR); i < Math.round(4.1 * SR); i++) pk = Math.max(pk, Math.abs(R.sortie[i]));
  verif('8 · platine libre : le son sort toujours (elle ne suit pas le silence du timecode)', pk > 0.05, pk.toFixed(3));
}

/* ============================ 9. source VINYLE classique : libre = mode interne ============================ */
{
  const D = new TBDeck(), recus = [];
  D.port.postMessage = (m) => recus.push(m);
  D.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 0, tam2: 0, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, stretch: 0, play: 1, rate: 1 } } });
  const n = SR * 8, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = R[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / SR);
  D.port.onmessage({ data: { y: 'load', L, R, sr: SR } });
  const inL = new Float32Array(N), outL = new Float32Array(N), outR = new Float32Array(N), etats = [];
  const total = 4.1; let pos = 0, actif = 1;
  for (let blk = 0, t = 0; t < total; blk++, t += N / SR) {
    const v = t >= 1.5 && t < 3.8 ? 0 : 1;
    wctx.currentTime = t;
    if (t >= 2.0 && actif) { actif = 0; D.port.onmessage({ data: { y: 'vactif', on: 0 } }); }
    if (t >= 3.0 && !actif) { actif = 1; D.port.onmessage({ data: { y: 'vactif', on: 1 } }); }
    if (blk % 4 === 0) D.port.onmessage({ data: { y: 'ext', on: 1, v, q: 2, hz: 440, lev: 0.1, position: pos, hostTime: (t + 1000) * 1000, sr: SR, epoch: 1 } });
    D.process([[inL, inL], null], [[outL, outR]]);
    etats.push({ t, pos: D.pos, sp: D.sp }); pos += v * N / SR;
  }
  const E = (t) => etats[Math.round(t * SR / N)];
  const p1 = E(1.8), p2 = E(2.0), p3 = E(2.1), p4 = E(2.9), p5 = E(3.2), p6 = E(3.8);
  verif('9 · VINYLE classique ACTIVE, vinyle arrêté : la lecture s’arrête', Math.abs(p2.pos - p1.pos) < 80, (p2.pos - p1.pos).toFixed(2));
  verif('9 · VINYLE classique LIBRE : la lecture continue seule malgré tc=0', (p4.pos - p3.pos) > 0.9 * SR * 0.8, (p4.pos - p3.pos).toFixed(0));
  verif('9 · VINYLE classique reprise en main, vinyle arrêté : la lecture s’arrête', Math.abs(p6.pos - p5.pos) < 80, (p6.pos - p5.pos).toFixed(2));
  verif('9 · VINYLE classique libre : le son sort toujours', Math.abs(outL[32]) > 0.01 || Math.abs(outR[32]) > 0.01, outL[32].toFixed(3));
}

/* ============================ 10. changement de song : appliqué au lancement (tamgo) ============================ */
// Le fil principal envoie tlen (si la longueur change), tamph (nouvelle ancre), puis tamgo {t: tb, n} au
// moment où swapPat() est appelé (avec l'avance du scheduler). Audio : ancien song = 110 Hz, nouveau = 660 Hz.
function jouerSong(opt = {}) {
  const D = new TBDeck(), recus = [];
  D.port.postMessage = (m) => recus.push(m);
  D.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 1, tam2: 1, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, stretch: 0 } } });
  const L1 = opt.len1 || LEN, L2 = opt.len2 || LEN;
  D.port.onmessage({ data: { y: 'tlen', n: L1 } });
  const tb = opt.tb == null ? 4 : opt.tb, look = opt.look == null ? .18 : opt.look, tSwap = tb - look;
  const total = opt.total || tb + L2 / SR + 1;
  const inL = new Float32Array(N), inR = new Float32Array(N), outL = new Float32Array(N), outR = new Float32Array(N);
  const sortie = new Float32Array((Math.ceil(total * SR / N) + 2) * N), etats = [];
  let sample = 0, lenEnCours = L1, envoye = 0;
  for (let blk = 0, t = 0; t < total; blk++, t += N / SR) {
    wctx.currentTime = t;
    const len = t < tSwap ? L1 : L2;
    if (len !== lenEnCours) { lenEnCours = len; D.port.onmessage({ data: { y: 'tlen', n: len } }); }
    let p;
    if (t < tSwap) p = t % (L1 / SR);
    else p = ((t - tb) % (L2 / SR) + L2 / SR) % (L2 / SR);
    D.port.onmessage({ data: { y: 'tamph', p, at: t, run: 1 } });
    if (t >= tSwap && !envoye) { envoye = 1; D.port.onmessage({ data: { y: 'tamgo', t: tb, n: L2 } }); }
    if (blk % 4 === 0) D.port.onmessage({ data: { y: 'ext', on: 1, v: 1, q: 2, hz: 440, lev: 0.1, position: t, hostTime: (t + 1000) * 1000, sr: SR, epoch: 1 } });
    for (let j = 0; j < N; j++) { const n = sample + j, x = 0.3 * Math.sin(2 * Math.PI * (t < tb ? 110 : 660) * n / SR); inL[j] = x; inR[j] = x; }
    D.process([null, [inL, inR]], [[outL, outR]]);
    sortie.set(outL, blk * N);
    const A = D.v2.a;
    etats.push({ t, len: A.len, lenB: D.v2.b.len, ver: D.v2.ver, vus: A.vus, cols: A.cols, plein: D.v2.plein(A) });
    sample += N;
  }
  return { D, recus, sortie, etats, tb };
}
{
  for (const [nom, L2] of [['2 s', LEN], ['4 mesures (8 s)', SR * 8]]) {
    const R = jouerSong({ len2: L2 });
    const nouveau = (i) => 0.3 * Math.sin(2 * Math.PI * 660 * i / SR);
    // premier échantillon où la sortie est exactement le nouveau song (fin du fondu de 12 ms)
    let first = -1;
    for (let i = Math.round((R.tb - 0.01) * SR); i < Math.round((R.tb + 0.1) * SR); i++) if (Math.abs(R.sortie[i] - nouveau(i)) < 1e-5) { first = i; break; }
    const latMs = first < 0 ? 1e9 : (first / SR - R.tb) * 1000;
    verif('10 · changement de song (' + nom + ') : nouveau motif audible après le fondu, sans attendre une boucle (ms)', latMs >= 0 && latMs < 20, latMs.toFixed(2));
    // fondu : on part de l'ancien disque, puis le nouveau prend toute la place (pas l'inverse)
    const iTb = Math.round(R.tb * SR);
    verif('10 · ' + nom + ' : le fondu part de l’ancien disque puis arrive sur le nouveau', Math.abs(R.sortie[iTb] - nouveau(iTb)) > 0.1 && Math.abs(R.sortie[Math.round((R.tb + 0.011) * SR)] - nouveau(Math.round((R.tb + 0.011) * SR))) < 1e-5, 'ok');
    // et il reste le seul entendu jusqu'à la fin du premier tour du nouveau motif
    let md = 0; for (let i = first; i < Math.round((R.tb + L2 / SR) * SR); i++) md = Math.max(md, Math.abs(R.sortie[i] - nouveau(i)));
    verif('10 · ' + nom + ' : la sortie suit le nouveau song (pas l’ancien) jusqu’au bout du tour', md < 1e-5, md.toExponential(1));
    const e = R.etats[Math.round((R.tb + 0.05) * SR / N)];
    verif('10 · ' + nom + ' : disque réancré à la longueur du nouveau motif', e.len === L2 && e.ver > 1, e.len + ' · ver ' + e.ver);
    // le disque se remplit à la nouvelle longueur (le moteur continue après la reprise)
    let plein = false; for (const x of R.etats) if (x.t > R.tb + L2 / SR && x.plein && x.len === L2) { plein = true; break; }
    verif('10 · ' + nom + ' : le disque se remplit à la nouvelle longueur après la reprise', plein, 'ok');
  }
  const st = lire('sources/moteur/26-module-dj.js'), tr = lire('sources/moteur/11-transport.js'), w = lire('sources/worklet/14-platine.js');
  verif('10 · le transport annonce le lancement (sched + play) et la platine le reçoit (tamgo)', /djTam2Go\(tb\)/.test(tr) && /djTam2Go\(master\.next\)/.test(tr) && /function djTam2Go/.test(st) && /m\.y==='tamgo'/.test(w), 'oui');
}

console.log((echecs ? '✗ ' : '✓ ') + total + ' vérifications, ' + echecs + ' échec(s)');
process.exitCode = echecs ? 1 : 0;
