#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — tests DVS (timecode natif) : disque virtuel TAMBOUR VINYLE (tb-deck) et règles du moteur DJ.
 *
 * Ce que ces tests vérifient (sans iPad ni platine, dans un contexte VM) :
 *  - tb-deck (TAMBOUR VINYLE) lit son disque virtuel d'une mesure à la VITESSE LISSÉE tc du décodeur, intégrée : à vitesse 1 stable,
 *    le disque colle au direct sans les 120 ms de l'ancien tampon ; une perte de messages de 400 ms est extrapolée ;
 *    quand la position brute annoncée est bruitée (cas réel du PCM2900), la tête suit la vitesse lissée et non ce bruit ;
 *  - retour arrière (vitesse négative) : la tête recule, puis SLIP la ramène au direct (sans SLIP, le décalage reste) ;
 *  - tlag reste exposé et réglable (60 / 120 / 200 ms → échantillons), pour VINYLE (morceau) ;
 *  - moteur : en source 4 (TAMBOUR VINYLE) le direct est toujours coupé (aiguille levée = muet), un reset d'entrée
 *    ou de source remet tcLock à 0 ; djExt transmet position / hostTime / sr / epoch ;
 *  - session : pendant le vinyle natif (tcNat), la page ne touche plus à navigator.audioSession ; tlag/xfGain/slip exposés.
 *  - les mesures détaillées du scratch temps réel (relance, dérive, réaction, SLIP, disque tenu) sont dans outils/tester-disque.js.
 *
 * Usage : node outils/tester-dvs.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SR = 48000, N = 128;

/* ============================ 1. tb-deck (worklet assemblé) ============================ */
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
assert.strictEqual(typeof TBDeck, 'function', 'tb-deck doit être enregistré par le worklet assemblé');

/**
 * Fait tourner tb-deck en TAMBOUR VINYLE (src 1 + tam 1) avec un timecode natif simulé.
 * opt.vitesse(t) : vitesse annoncée par le décodeur (1 = nominale) ; opt.posVitesse(t) : déplacement réel du sillon (dérive).
 * opt.drop(t) : true = message perdu à cet instant. opt.host : décalage d'horloge (s) entre hostTime et currentTime.
 * opt.tlagMs : tlag demandé après un démarrage à 120 ms.
 * Renvoie { D, log } : log = relevés toutes les 250 ms.
 */
function scenario(opt = {}) {
  const D = new TBDeck();
  const st = [];
  D.port.postMessage = (m) => st.push(m);
  D.port.onmessage({ data: { y: 'set', o: { src: 1, tam: 1, f0: 1000, dir: 1, corr: 1, ist: 1, istp: 1, stretch: 0, slip: opt.slip ? 1 : 0 } } });
  let t = 0, pos = 0, sample = 0;
  const dtb = N / SR, total = opt.total || 6, host = opt.host == null ? 1000 : opt.host;
  const inL = new Float32Array(N), inR = new Float32Array(N);
  const outL = new Float32Array(N), outR = new Float32Array(N);
  const log = [];
  let tlagChange = false;
  for (let blk = 0; t < total; blk++) {
    const v = opt.vitesse ? opt.vitesse(t) : 1;
    const pv = opt.posVitesse ? opt.posVitesse(t) : v;
    // [DISQUE MAGIQUE] messages natifs ~94 Hz, horodatés à l'heure du contexte où la position est mesurée.
    wctx.currentTime = t;
    if (blk % 4 === 0 && !(opt.drop && opt.drop(t))) {
      D.port.onmessage({ data: { y: 'ext', on: 1, v, q: 2, hz: 440, lev: 0.1, position: pos, hostTime: (t + host) * 1000, sr: SR, epoch: 1 } });
    }
    if (opt.tlagMs && !tlagChange && t >= 1) { D.port.onmessage({ data: { y: 'set', o: { tlagMs: opt.tlagMs } } }); tlagChange = true; }
    for (let j = 0; j < N; j++) { inL[j] = 0.5 * Math.sin(2 * Math.PI * 440 * (sample + j) / SR); inR[j] = inL[j]; }
    D.process([null, [inL, inR]], [[outL, outR]]);
    if (blk % Math.round(0.25 / dtb) === Math.round(0.25 / dtb) - 1) {
      log.push({ t: +t.toFixed(2), v, toff: D.trp - (D.tw - 1 - D.tlag), trp: D.trp, pw: D.pw, tcorr: D.tcorr, tc: D.tc, out: outL[64], tclip: D.tclip });
    }
    sample += N; pos += pv * dtb; t += dtb;
  }
  return { D, log };
}
const last = (log) => log[log.length - 1];
const at = (log, t) => log.find((x) => Math.abs(x.t - t) < 0.02);

// A. vitesse 1 stable : la tête reste sur le direct décalé de tlag, le son sort (pas de silence)
{
  const { D, log } = scenario({ total: 3 });
  const L = last(log);
  assert.ok(Math.abs(L.toff) < 64, 'vitesse 1 stable : toff doit rester proche de 0 (got ' + L.toff + ')');
  // la boucle module la vitesse de quelques dixièmes de pour cent autour de 1 (bruit de quantification des messages) :
  // elle reste une PETITE correction, jamais un à-coup.
  const maxC = Math.max(...log.map((x) => Math.abs(x.tcorr)));
  assert.ok(maxC < 0.02, 'vitesse 1 stable : correction de position quasi nulle (max ' + maxC + ')');
  assert.ok(Math.abs(L.out) > 0.01, 'le mix TAMBOUR doit être relu dans l’anneau');
  assert.strictEqual(D.tlag, Math.round(SR * 0.12), 'tlag par défaut = 120 ms');
  assert.strictEqual(D.tN, 1 << 19, 'anneau = 2^19 échantillons');
}
// B. messages perdus 400 ms : l'horodatage + la position permettent d'extrapoler, pas de dérive ni d'arrêt
{
  const { log } = scenario({ total: 5, drop: (tm) => tm > 2 && tm < 2.4 });
  const avant = at(log, 1.75), apres = at(log, 2.5), fin = last(log);
  assert.ok(Math.abs(avant.toff) < 64 && Math.abs(apres.toff) < 64, 'perte de 400 ms : toff reste calé (' + avant.toff + ' → ' + apres.toff + ')');
  assert.ok(Math.abs(fin.toff) < 64, 'après la perte : toujours calé');
  assert.ok(at(log, 2.25).tc > 0.9, 'la vitesse est maintenue pendant la perte (extrapolation), le disque n’est pas « arrêté »');
}
// C. [DISQUE MAGIQUE] la tête suit la VITESSE LISSÉE du décodeur (1,06×), pas le pas de position brut (1,10×, bruité sur le vrai matériel)
{
  const { D, log } = scenario({ total: 1.5, vitesse: () => 1.06, posVitesse: () => 1.10 });
  const rapport = D.disque.r / D.tw;
  assert.ok(Math.abs(rapport - 1.06) < 0.005, 'la tête suit la vitesse lissée à 1,06× (rapport=' + rapport + ')');
  assert.ok(D.disque.r - D.tw > 4000, 'la vitesse 1,06× prend de l’avance sur le direct, sans intégrer le brut de position');
  assert.ok(log.every((x) => x.tcorr === 0), 'le disque virtuel n’a pas besoin de l’ancienne boucle tcorr');
}
// D. retour arrière, puis retour à 1 avec SLIP : la tête recule, puis se raccroche au temps du séquenceur
{
  const { log } = scenario({ total: 5, slip: 1, vitesse: (t) => (t >= 1 && t < 1.8 ? -1 : 1) });
  const a = at(log, 1), b = at(log, 1.5), c = last(log);
  assert.ok(b.trp < a.trp, 'vitesse négative : la tête de lecture recule');
  assert.ok(Math.abs(c.toff) < 64, 'retour à vitesse 1 : la tête se raccroche au direct (toff=' + c.toff + ')');
  assert.ok(Math.abs(c.out) > 0.01, 'le son revient après le retour arrière');
}
// E. tlag reste exposé (compatibilité) : 200 ms → 9600 échantillons ; le disque virtuel n'a plus de cible « direct » à tlag
{
  const { D, log } = scenario({ total: 5, tlagMs: 200 });
  assert.strictEqual(D.tlag, Math.round(SR * 0.2), 'tlag 200 ms = 9600 échantillons');
  assert.ok(Math.abs(last(log).toff) < 64, 'la tête se recale sur le nouveau tlag');
}
// F. deux messages avec un grand retard de transport : la position (hostTime) reste la référence, pas l'heure d'arrivée
{
  const { log } = scenario({ total: 4, host: 1000 });
  assert.ok(Math.abs(last(log).toff) < 64, 'horloge décalée : toujours calé');
}

/* ============================ 2. moteur DJ (moteur/moteur.js assemblé) ============================ */
const warns = [];
const fakeLS = new Map();
const ectx = vm.createContext({
  console: { log: console.log, error: console.error, warn: (...a) => warns.push(a.map(String).join(' ')) },
  setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => Date.now() },
  navigator: { audioSession: { type: 'playback' } },
  localStorage: {
    getItem: (k) => (fakeLS.has(k) ? fakeLS.get(k) : null),
    setItem: (k, v) => { fakeLS.set(k, String(v)); },
    removeItem: (k) => { fakeLS.delete(k); }
  },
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
    assert.ok(source.includes(ANCRE_API), 'API du moteur inattendue : crochet de test DVS introuvable');
    source = source.replace(ANCRE_API, 'self.__DVS_TEST__={DJ,djExt,djSess,djXf,djXfGain,djTamGain,djTcReset,djTlag};\n' + ANCRE_API);
  }
  vm.runInContext(source, ectx, { filename: f });
}
const TB = vm.runInContext('TB', ectx);
const T = vm.runInContext('__DVS_TEST__', ectx);
assert.ok(TB && TB.dj, 'TB.dj doit exister');
const D0 = TB.dj.deck(0);
assert.strictEqual(D0.tcLock, 0, 'tcLock est à 0 au départ');

// G. [DVS · AIGUILLE] TAMBOUR VINYLE n'est jamais audible en direct : sans timecode valide (aiguille levée) → muet ;
// le direct ne revient ni après le premier verrouillage, ni après un reset d'entrée.
{
  T.DJ.natOn = true;   // pas d'ouverture d'entrée réelle (djAuto) : ce contexte VM n'a pas d'AudioContext
  TB.dj.src(0, 4);
  assert.strictEqual(D0.src, 4);
  assert.strictEqual(T.djTamGain(), 0, 'source 4 sans timecode valide : TAMBOUR VINYLE muet (pas de direct)');
  D0.tcLock = 1;
  assert.strictEqual(T.djTamGain(), 0, 'après le premier verrouillage (tcLock=1) : le direct est coupé');
  T.djTcReset();
  assert.strictEqual(D0.tcLock, 0, 'un reset d’entrée oublie le verrou de timecode');
  assert.strictEqual(T.djTamGain(), 0, 'après reset : le direct ne revient pas sans aiguille sur le vinyle');
  TB.dj.src(0, 4); D0.tcLock = 1; T.DJ.natOn = false; TB.dj.src(0, 3);
  assert.strictEqual(D0.tcLock, 0, 'un changement de source oublie le verrou de timecode');
  assert.strictEqual(T.djTamGain(), T.djXfGain(0), 'source 3 : le crossfader contrôle le direct comme avant');
  TB.dj.src(0, 0);
}
// H. djExt transmet position, hostTime, sr, epoch (en plus de la vitesse)
{
  const recu = [];
  D0.node = { port: { postMessage: (m) => recu.push(m) } };
  T.DJ.natOn = true; TB.dj.src(0, 4); D0.src = 4;
  T.djExt({ v: 1.02, q: 2, hz: 1000, lev: 0.25, position: 12.345, hostTime: 54321, sr: 48000, epoch: 7 });
  const m = recu[recu.length - 1];
  assert.strictEqual(m.y, 'ext'); assert.strictEqual(m.position, 12.345); assert.strictEqual(m.hostTime, 54321);
  assert.strictEqual(m.sr, 48000); assert.strictEqual(m.epoch, 7); assert.strictEqual(m.q, 2); assert.strictEqual(m.v, 1.02);
  T.DJ.natOn = false;
  const avant = recu.length;
  T.djExt({ v: 1, q: 2, position: 1 });
  assert.strictEqual(recu.length, avant, 'ext ne transmet rien si le mode natif est éteint');
  D0.node = null;
}
// I. tlag réglable : API + message envoyé au worklet
{
  const recu = [];
  D0.node = { port: { postMessage: (m) => recu.push(m) } };
  assert.strictEqual(TB.dj.tlag, 120, 'tlag par défaut : 120 ms');
  TB.dj.setTlag(200);
  assert.strictEqual(TB.dj.tlag, 200);
  assert.ok(recu.some((m) => m.y === 'set' && m.o && m.o.tlagMs === 200), 'tlagMs doit être envoyé au tb-deck');
  TB.dj.setTlag(120);
  D0.node = null;
}
// J. session : pendant le vinyle natif (tcNat), la page ne touche plus à navigator.audioSession
{
  const nav = ectx.navigator.audioSession;
  T.DJ.tcNat = 1; nav.type = 'playback';
  T.djSess(true);
  assert.strictEqual(nav.type, 'playback', 'tcNat = 1 : djSess ne doit pas modifier navigator.audioSession');
  T.DJ.tcNat = 0;
  T.djSess(true);
  assert.strictEqual(nav.type, 'play-and-record', 'hors vinyle natif : djSess pose play-and-record');
  T.djSess(false);
  assert.strictEqual(nav.type, 'playback');
  assert.strictEqual(TB.dj.nativeSession, false);
  T.DJ.tcNat = 1; assert.strictEqual(TB.dj.nativeSession, true); T.DJ.tcNat = 0;
}
// J2. [DVS · ENTRÉE USB] « usbOut » (posé au OUI) ne retient plus la session en play-and-record quand aucune entrée
// n'est ouverte : après un échec d'ouverture le micro de l'iPad restait actif (voyant orange) à cause de ce drapeau.
{
  const nav = ectx.navigator.audioSession;
  T.DJ.tcNat = 0; T.DJ.usbOut = 1;
  T.djSess(false);
  assert.strictEqual(nav.type, 'playback', 'usbOut=1 sans entrée ouverte ne doit plus imposer play-and-record');
  T.djSess(true);
  assert.strictEqual(nav.type, 'play-and-record', 'entrée ouverte (rec=true) : play-and-record');
  T.djSess(false);
  assert.strictEqual(nav.type, 'playback');
  T.DJ.usbOut = 0;
}
// K. gains de crossfader : aux extrémités, un seul côté est audible (sert à expliquer le silence dans l'interface)
{
  TB.dj.setCut(1); TB.dj.setXf(0);
  assert.strictEqual(T.djXfGain(0), 1, 'crossfader à gauche : platine A à plein');
  assert.strictEqual(T.djXfGain(1), 0, 'crossfader à gauche : platine B coupée');
  TB.dj.setXf(1);
  assert.strictEqual(T.djXfGain(0), 0); assert.strictEqual(T.djXfGain(1), 1);
  TB.dj.setXf(0.5); TB.dj.setCut(1);
  assert.strictEqual(T.djXfGain(0), 1); assert.strictEqual(T.djXfGain(1), 1);
}

// L. ordre de session de l'état qui marchait : la page prévient WebKit (djSess) AVANT tcStart, puis tcNat gèle la catégorie
{
 const src = lire('sources/moteur/26-module-dj.js');
 const ordre = src.indexOf('djSess(1);if(voieNative)DJ.tcNat=1;');
 assert.ok(ordre > 0, 'djOpen doit appeler djSess(1) avant de poser tcNat');
 assert.ok(src.indexOf('DJ.nat.start(', ordre) > ordre, 'tcStart doit venir après la bascule WebKit');
}

// M. entrée USB : le mode timecode ne force plus le haut-parleur (qui impose le micro intégré) et réaffirme l'entrée USB
{
 const sw = lire('plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift');
 const debut = sw.indexOf('private func configurerVinyle');
 const fin = sw.indexOf('@objc func usbState', debut);
 const corps = sw.slice(debut, fin);
 assert.ok(corps.length > 0 && !corps.includes('overrideOutputAudioPort(.speaker)'), 'configurerVinyle ne doit pas forcer .speaker (micro intégré)');
 assert.ok(corps.includes('reaffirmerEntreeUSB()'), 'configurerVinyle doit réaffirmer l’entrée USB');
 assert.ok(sw.includes('tcUsbTimer') && sw.includes('private func reaffirmerEntreeUSB'), 'la veille d’entrée USB doit exister');
 assert.ok(!sw.includes('casqueBranche'), 'aucune exigence de casque ne doit subsister dans le module natif');
 assert.ok(!sw.includes('CASQUE OBLIGATOIRE'), 'le mode timecode ne doit plus exiger de casque');
 assert.ok(!sw.includes('CASQUE DÉBRANCHÉ'), 'un casque débranché ne doit plus couper le timecode');
 const debutPresence = sw.indexOf('private func usbPresent()');
 const finPresence = sw.indexOf('private func applyRoute()', debutPresence);
 assert.ok(debutPresence > 0 && finPresence > debutPresence, 'usbPresent doit précéder applyRoute');
 assert.ok(sw.slice(debutPresence, finPresence).includes('currentRoute.outputs'), 'usbPresent doit lire aussi currentRoute.outputs (catégorie playback)');
 // [DVS · ENTRÉE USB] le moteur n'est créé qu'une fois la route RÉELLE passée à l'USB (sinon il reste sur le micro de l'iPad)
 const debutTc = sw.indexOf('private func tcOpen()');
 const finTc = sw.indexOf('// la page change la session', debutTc);
 const tcCorps = sw.slice(debutTc, finTc);
 assert.ok(debutTc > 0 && tcCorps.length > 0, 'tcOpen doit exister');
 assert.ok(tcCorps.includes('func entreeUsbActive()') && tcCorps.includes('RunLoop.current.run'), 'tcOpen doit attendre la route réelle USB avant de créer AVAudioEngine');
 assert.ok(tcCorps.includes('ENTRÉE USB NON SÉLECTIONNÉE') && tcCorps.includes('LE MICRO DE L’IPAD A REPRIS L’ENTRÉE AU DÉMARRAGE'), 'jamais de repli silencieux sur le micro de l’iPad');
  assert.ok(tcCorps.includes('av.mode != .measurement') && tcCorps.includes('mode: .measurement'), 'tcOpen doit imposer le mode measurement (sinon le micro intégré reste l’entrée)');
}
// M2. [DVS · ENTRÉE USB] réaffirmation pendant la bascule interdite, et sortie iPad tentée d'abord :
//   1) measurement + defaultToSpeaker (son sur l’iPad) ; 2) si iPadOS refuse l’entrée USB avec cette option,
//      repli sans defaultToSpeaker (l’entrée USB marche, la sortie suit le périphérique USB).
{
  const sw = lire('plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift');
  const debutApp = sw.indexOf('private func applyRoute()');
  const finApp = sw.indexOf('private func checkRoute', debutApp);
  const app = sw.slice(debutApp, finApp);
  assert.ok(app.includes('if tcEntreeEnCours { return }'), 'applyRoute doit s’abstenir pendant que tcOpen conduit la bascule');

  const debutRe = sw.indexOf('private func reaffirmerEntreeUSB');
  const finRe = sw.indexOf('private func configurerVinyle', debutRe);
  const re = sw.slice(debutRe, finRe);
  assert.ok(re.includes('(forcer: Bool = false)'), 'la réaffirmation garde un mode « forcer » explicite');
  assert.ok(re.includes('} else if forcer {'), 'relâcher/redemander l’USB n’est fait que si forcer');
  assert.ok(!/else\s*\{[^}]*setPreferredInput\(nil\)/s.test(re), 'plus de setPreferredInput(nil) à chaque passage quand preferredInput vaut déjà USB');

  const debutTc = sw.indexOf('private func tcOpen()');
  const finTc = sw.indexOf('// la page change la session', debutTc);
  const tc = sw.slice(debutTc, finTc);
  assert.ok(tc.includes('tcEntreeEnCours = true') && tc.includes('defer { tcEntreeEnCours = false }'), 'tcOpen verrouille la bascule pendant toute sa durée');
  assert.ok(tc.includes('let optionsAvecHP: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers]'), '1er essai : measurement + defaultToSpeaker (son sur l’iPad)');
  assert.ok(tc.includes('let optionsSansHP: AVAudioSession.CategoryOptions = [.allowBluetoothA2DP, .mixWithOthers]'), 'repli sans defaultToSpeaker (entrée USB garantie)');
  const repli = tc.indexOf('dvsSansHautParleur = true');
  assert.ok(repli > 0 && tc.indexOf('try? av.setPreferredInput(usb)', repli) > repli, 'le repli retire defaultToSpeaker et redemande l’USB');
  assert.ok(tc.indexOf('optionsAvecHP') < repli, 'le son iPad est tenté avant le repli');
  assert.ok(sw.includes('private var dvsSansHautParleur = false'), 'état du repli conservé pour configurerVinyle');
  assert.ok(!/reaffirmerEntreeUSB\(\)/.test(tc.slice(0, tc.indexOf('let eng = AVAudioEngine()'))), 'tcOpen ne se réaffirme pas lui-même pendant l’attente');
  const veille = tc.slice(tc.indexOf('w.setEventHandler'));
  assert.ok(veille.includes('reaffirmerEntreeUSB(forcer: true)') && veille.includes('> 1.5') && veille.includes('> 6'), 'la veille laisse basculer, force une fois après 1,5 s, puis s’arrête à 6 s');

  const cv = sw.slice(finRe, sw.indexOf('@objc func usbState', finRe));
  assert.ok(cv.includes('veutSpeaker') && cv.includes('dvsSansHautParleur'), 'configurerVinyle applique l’option selon l’essai réussi');
  assert.ok(cv.includes('av.mode != .measurement') && cv.includes('contains(.defaultToSpeaker) != veutSpeaker'), 'configurerVinyle rétablit la combinaison measurement/defaultToSpeaker choisie');

  assert.ok(sw.includes('@objc func choisirEntree') && sw.includes('#available(iOS 26.0, *)'), 'sélecteur d’entrée système iPadOS 26');
  assert.ok(sw.includes('AVInputPickerInteraction(audioSession: av)') && sw.includes('vc.view.addInteraction(inter)'), 'AVInputPickerInteraction présenté sur la vue de l’app');
  assert.ok(sw.includes('CAPPluginMethod(name: "choisirEntree"'), 'méthode choisirEntree exposée à la page');
  assert.ok(sw.includes('@objc func permissionMicro') && sw.includes('@objc func demanderPermissionMicro'), 'état + demande d’autorisation microphone exposés');
  assert.ok(sw.includes('AVAudioApplication.shared.recordPermission') && sw.includes('requestRecordPermission'), 'autorisation lue via AVAudioApplication (iOS 17+)');
  assert.ok(tc.includes('let perm = etatPermissionMicro()') && tc.includes('MICROPHONE DÉSACTIVÉ POUR TAMBOUR'), 'tcOpen vérifie l’autorisation micro (USB comprise)');
  const ctxSrc = lire('sources/moteur/04-contexte-audio.js');
  const ligne = ctxSrc.split('\n').find((l) => l.includes('function sessionEnregistrement')) || '';
  assert.ok(ligne && !ligne.includes('usbOut'), 'sessionEnregistrement ne doit plus retenir la session pour usbOut');
}
// N. [DISQUE MAGIQUE · SLIP] interrupteur global TAMBOUR VINYLE : API, message worklet et état par défaut
{
  const recu = [];
  D0.node = { port: { postMessage: (m) => recu.push(m) } };
  assert.strictEqual(TB.dj.slip, false, 'SLIP est coupé par défaut');
  assert.strictEqual(TB.dj.setSlip(true), true);
  assert.strictEqual(TB.dj.slip, true);
  assert.ok(recu.some((m) => m.y === 'slip' && m.on === 1), 'setSlip(true) envoie {y:slip,on:1} au tb-deck');
  assert.strictEqual(TB.dj.setSlip(false), false);
  assert.ok(recu.some((m) => m.y === 'slip' && m.on === 0), 'setSlip(false) envoie {y:slip,on:0} au tb-deck');
  D0.node = null;
}
// O. [VINYLE · PRISE EN MAIN A/B] une seule platine suit le timecode ; l'autre reçoit « libre »
{
  const recu = [];
  D0.node = { port: { postMessage: (m) => recu.push(m) } };
  assert.strictEqual(TB.dj.vinyleDeck, 0, 'prise en main VINYLE par défaut : platine A');
  assert.strictEqual(TB.dj.setVinyleDeck(1), 1);
  assert.strictEqual(TB.dj.vinyleDeck, 1, 'setVinyleDeck(1) : B prend le timecode');
  assert.ok(recu.some((m) => m.y === 'vactif' && m.on === 0), 'la platine A reçoit libre (vactif on=0)');
  recu.length = 0;
  TB.dj.setVinyleDeck(0);
  assert.ok(recu.some((m) => m.y === 'vactif' && m.on === 1), 'la platine A reçoit active (vactif on=1)');
  D0.node = null;
}

console.log('✓ DVS : disque virtuel (position, scratch, SLIP), aiguille hors sillon = muet, tlag, session native, gains');
// le moteur laisse des minuteries (djPlug…) derrière lui : fin explicite du test
process.exit(0);
