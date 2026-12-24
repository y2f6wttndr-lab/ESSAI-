#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — [LATENCE DVS] Lot 0 du brief : horodater capture → JS → worklet → bloc rendu.
 *
 * Mesure seulement : ces tests vérifient que les anneaux d'âges du tb-deck (réception, bloc rendu,
 * attente) et l'âge calculé à la réception JS (djExt) sont justes, remis à zéro, et relus par l'API
 * TB.dj.latence.stats(). Aucun son n'est produit ici.
 *
 * Usage : node outils/tester-latence-dvs.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SR = 48000, N = 128, DT = N / SR;

let echecs = 0, total = 0;
function verif(nom, ok, valeur) { total++; if (!ok) echecs++; console.log((ok ? 'OK    ' : 'ÉCHEC ') + nom + ' = ' + valeur); }
const proche = (a, b, eps) => Math.abs(a - b) <= (eps == null ? 0.05 : eps);

/* ============================ A. worklet tb-deck : anneaux d'âges ============================ */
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

{
  const D = new TBDeck(), recus = [];
  D.port.postMessage = (m) => recus.push(m);
  D.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 1, tam2: 1, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, stretch: 0 } } });
  D.port.onmessage({ data: { y: 'tlen', n: SR * 2 } });
  const inL = new Float32Array(N), inR = new Float32Array(N), outL = new Float32Array(N), outR = new Float32Array(N);
  const ext = (t, retard, pos) => { wctx.currentTime = t; D.port.onmessage({ data: { y: 'ext', on: 1, v: 1, q: 2, hz: 440, lev: 0.1, position: pos == null ? t : pos, hostTime: (t + 1000 - (retard || 0)) * 1000, sr: SR, epoch: 1 } }); };
  const bloc = (t) => { wctx.currentTime = t; D.process([null, [inL, inR]], [[outL, outR]]); };

  // 1) message à l'heure, bloc immédiat : âge 0 partout
  ext(0, 0); bloc(0);
  verif('A1 · un message reçu : anneau n = 1', D.lat.n === 1, D.lat.n);
  verif('A1 · réception worklet à l’heure : âge 0 ms', proche(D.lat.rx[0], 0), D.lat.rx[0]);
  verif('A1 · bloc rendu à l’heure : âge 0 ms', proche(D.lat.blk[0], 0), D.lat.blk[0]);
  verif('A1 · attente réception → bloc = 0 ms', proche(D.lat.att[0], 0), D.lat.att[0]);

  // 2) message arrivé 5 ms en retard (hostTime plus ancien de 5 ms) : rx = 5, bloc = 5
  ext(DT * 4, 0.005); bloc(DT * 4);
  verif('A2 · message en retard de 5 ms : âge à la réception = 5 ms', proche(D.lat.rx[1], 5), D.lat.rx[1]);
  verif('A2 · âge au bloc rendu = 5 ms', proche(D.lat.blk[1], 5), D.lat.blk[1]);
  verif('A2 · attente bloc nulle', proche(D.lat.att[1], 0), D.lat.att[1]);

  // 3) message reçu à l'heure mais pas encore rendu : le bloc suivant est DT plus tard (2,667 ms)
  ext(DT * 4, 0); bloc(DT * 4 + DT);
  verif('A3 · réception worklet à l’heure : âge 0 ms', proche(D.lat.rx[2], 0), D.lat.rx[2]);
  verif('A3 · bloc rendu un bloc plus tard : âge = 1 bloc', proche(D.lat.blk[2], DT * 1000, 0.02), D.lat.blk[2]);
  verif('A3 · attente réception → bloc = 1 bloc', proche(D.lat.att[2], DT * 1000, 0.02), D.lat.att[2]);

  // 4) lecture des anneaux à la demande, sans allocation dans le process
  recus.length = 0;
  D.port.onmessage({ data: { y: 'lat', get: 42 } });
  const r = recus.find((m) => m.y === 'lat');
  verif('A4 · réponse {y:lat, id:42}', !!r && r.id === 42, r && r.id);
  verif('A4 · n = 3 échantillons renvoyés', r && r.n === 3 && r.rx.length === D.lat.cap, r && r.n);
  verif('A4 · tot = nombre de messages reçus depuis le reset', r && r.tot === 3 && r.blk[2] > r.blk[0], r && r.tot);
  verif('A4 · rx transmis en Float32Array', r && ArrayBuffer.isView(r.rx) && r.rx.constructor.name === 'Float32Array', r && r.rx.constructor.name);

  // 5) reset : anneaux vidés, compteurs à zéro
  D.port.onmessage({ data: { y: 'lat', reset: 1 } });
  recus.length = 0;
  D.port.onmessage({ data: { y: 'lat', get: 43 } });
  const r2 = recus.find((m) => m.y === 'lat');
  verif('A5 · reset : n = 0, tot = 0', D.lat.n === 0 && D.lat.tot === 0 && r2 && r2.n === 0 && r2.tot === 0, D.lat.n + ' / ' + D.lat.tot);

  // 6) un message sans hostTime ne touche pas les anneaux (pas de NaN)
  D.port.onmessage({ data: { y: 'ext', on: 1, v: 1, q: 2, position: 1 } });
  verif('A6 · message sans hostTime ignoré par la mesure', D.lat.n === 0, D.lat.n);
}

/* ============================ B. moteur : âge à la réception JS et API ============================ */
const fakeLS = new Map();
let horloge = 1000000;                      // performance.now() piloté par le test
const ectx = vm.createContext({
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => horloge },
  navigator: { audioSession: { type: 'playback' } },
  localStorage: { getItem: (k) => (fakeLS.has(k) ? fakeLS.get(k) : null), setItem: (k, v) => { fakeLS.set(k, String(v)); }, removeItem: (k) => { fakeLS.delete(k); } },
  UI: { h: () => ({}), pop: () => {}, pbtn: () => ({}), seg: () => ({}), toast: () => {}, clamp: (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x) }
});
ectx.window = ectx; ectx.self = ectx;
ectx.AudioBuffer = class { constructor(o) { this.numberOfChannels = o.numberOfChannels; this.length = o.length; this.sampleRate = o.sampleRate; } };
const ANCRE_API = 'return{get S(){return S}';
for (const f of ['interface/journal.js', 'interface/store.js', 'interface/outils-communs.js', 'interface/etat.js',
  'moteur/schema-params.js', 'moteur/anti-repetition.js', 'moteur/batterie.js', 'moteur/aleatoire.js', 'moteur/modules.js',
  'moteur/modules/module-303.js', 'moteur/modules/module-bassline.js', 'moteur/modules/module-tts.js', 'moteur/moteur.js']) {
  let source = lire(f);
  if (f === 'moteur/moteur.js') {
    if (!source.includes(ANCRE_API)) throw new Error('API du moteur inattendue');
    source = source.replace(ANCRE_API, 'self.__LAT_TEST__={DJ,djExt};\n' + ANCRE_API);
  }
  vm.runInContext(source, ectx, { filename: f });
}
const TB = vm.runInContext('TB', ectx), T = vm.runInContext('__LAT_TEST__', ectx);
if (!TB || !TB.dj || !TB.dj.latence) throw new Error('TB.dj.latence absent');
const D0 = TB.dj.deck(0);
const envois = [];
D0.node = { port: { postMessage: (m) => envois.push(m) } };
T.DJ.natOn = true; D0.src = 4;

async function suiteMoteur() {
  // message 1 : reçu à l'heure → âge 0 ; message 2 : le hostTime n'a avancé que de 5 ms en 10 ms → âge 5 ms
  let h = horloge - 500;
  T.djExt({ v: 1, q: 2, hz: 1000, lev: 0.1, position: 10, hostTime: h, sr: SR, epoch: 1 });
  horloge += 10;
  T.djExt({ v: 1, q: 2, hz: 1000, lev: 0.1, position: 10.01, hostTime: h + 5, sr: SR, epoch: 1 });
  verif('B1 · djExt transmet toujours le message au worklet', envois.some((m) => m.y === 'ext' && m.hostTime === h + 5), envois.filter((m) => m.y === 'ext').length);
  let st = await TB.dj.latence.stats();
  verif('B2 · âge JS : 2 messages retenus', st.js && st.js.n === 2, st.js && st.js.n);
  verif('B2 · âge JS : max 5 ms, médiane 2,5 ms', proche(st.js.max, 5) && proche(st.js.med, 2.5), st.js.max + ' / ' + st.js.med);
  verif('B2 · intervalle d’arrivée max = 10 ms', proche(st.js.maxIntervalle, 10), st.js.maxIntervalle);
  verif('B3 · sans réponse du worklet : worklet null (pas de blocage)', st.worklet === null, st.worklet);

  // réponse simulée du tb-deck : l'API agrège rx / blk / att
  const auto = (m) => { if (m.y === 'lat' && m.get != null) T.DJ.latQ[m.get]({ y: 'lat', id: m.get, n: 3, tot: 3,
    rx: new Float32Array([0.1, 0.2, 0.3]), blk: new Float32Array([0.4, -1, 0.6]), att: new Float32Array([0, -1, 0.2]) }); };
  D0.node.port.postMessage = (m) => { envois.push(m); auto(m); };
  st = await TB.dj.latence.stats();
  verif('B4 · worklet : 3 réceptions agrégées', st.worklet && st.worklet.rx && st.worklet.rx.n === 3, st.worklet && st.worklet.rx.n);
  verif('B4 · worklet : blocs non consommés (-1) écartés', st.worklet.blk.n === 2 && st.worklet.att.n === 2, st.worklet.blk.n + ' / ' + st.worklet.att.n);
  verif('B4 · worklet : p99 / max de rx', proche(st.worklet.rx.max, 0.3, 0.01) && proche(st.worklet.rx.p99, 0.298, 0.01), st.worklet.rx.p99 + ' / ' + st.worklet.rx.max);
  verif('B4 · worklet : médiane blk = 0,5 ms', proche(st.worklet.blk.med, 0.5, 0.01), st.worklet.blk.med);

  // reset : le JS repart de zéro et le worklet reçoit {y:'lat', reset:1}
  envois.length = 0;
  TB.dj.latence.reset();
  verif('B5 · reset envoyé aux tb-deck', envois.some((m) => m.y === 'lat' && m.reset === 1), envois.length);
  st = await TB.dj.latence.stats();
  verif('B5 · après reset : aucune mesure JS', st.js === null, st.js);

  // un message sans hostTime ne crée pas de mesure
  horloge += 10; T.djExt({ v: 1, q: 0, position: 0 });
  st = await TB.dj.latence.stats();
  verif('B6 · message sans hostTime : aucune mesure', st.js === null, st.js);
  T.DJ.natOn = false;
}
suiteMoteur().then(() => {
  console.log((echecs ? 'ÉCHEC' : '✓') + ' latence DVS : ' + (total - echecs) + '/' + total + ' vérifications');
  process.exit(echecs ? 1 : 0);
}, (e) => { console.error(e); process.exit(1); });
