#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — surveillance tactile.
 * Simule des Pointer Events, les hits du moteur et les bilans de la sonde audio,
 * sans navigateur ni dépendance.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'interface/surveillance-tactile.js'), 'utf8');
const CLE = 'tambour5.dev.tactile';

function cible() {
  const ecouteurs = new Map();
  const cle = (type, capture) => type + '|' + (capture ? 'capture' : 'bulle');
  return {
    addEventListener(type, fn, capture) {
      const k = cle(type, capture);
      if (!ecouteurs.has(k)) ecouteurs.set(k, []);
      if (!ecouteurs.get(k).includes(fn)) ecouteurs.get(k).push(fn);
    },
    removeEventListener(type, fn, capture) {
      const k = cle(type, capture);
      ecouteurs.set(k, (ecouteurs.get(k) || []).filter((f) => f !== fn));
    },
    envoyer(type, e) {
      for (const fn of [...(ecouteurs.get(cle(type, true)) || []), ...(ecouteurs.get(cle(type, false)) || [])]) fn(e);
    },
    nombreEcouteurs() {
      let n = 0;
      for (const l of ecouteurs.values()) n += l.length;
      return n;
    }
  };
}

function creerEnvironnement(options = {}) {
  let maintenant = options.maintenant ?? 1000;
  let prochainMinuteur = 1;
  let prochainImage = 1;
  const minuteurs = new Map();
  const images = new Map();
  const messages = [];
  const stock = new Map(Object.entries(options.stock || {}));
  const win = cible();
  const doc = Object.assign(cible(), { hidden: false });
  const tb = {
    ctx: { sampleRate: 44100 },
    abonnes: [],
    on(fn) { this.abonnes.push(fn); },
    emettreHit(v) { for (const fn of this.abonnes) fn({ type: 'hit', v, t: 0 }); },
    emettreAutre() { for (const fn of this.abonnes) fn({ type: 'transport' }); }
  };
  const sondeAbonnes = [];
  const DEV = {
    note(type, msg, data) { messages.push({ type, msg, data }); },
    sonde: { on(fn) { sondeAbonnes.push(fn); return () => {}; } }
  };
  const STORE = {
    lireTexte(k) { return stock.has(k) ? stock.get(k) : null; },
    ecrireTexte(k, v) { stock.set(k, String(v)); return true; }
  };
  const sandbox = {
    console, performance: { now: () => maintenant, timeOrigin: 50000 },
    window: win, document: doc, TB: tb, DEV, STORE,
    setInterval(fn) { const id = prochainMinuteur++; minuteurs.set(id, fn); return id; },
    clearInterval(id) { minuteurs.delete(id); },
    requestAnimationFrame(fn) { const id = prochainImage++; images.set(id, fn); return id; },
    cancelAnimationFrame(id) { images.delete(id); },
    module: { exports: {} }
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(SOURCE, ctx, { filename: 'interface/surveillance-tactile.js' });
  const T = vm.runInContext('TACTILE', ctx);
  return {
    T, sandbox, DEV, tb, STORE, messages, stock, minuteurs, images, win, doc, sondeAbonnes,
    get maintenant() { return maintenant; },
    fixerMaintenant(t) { maintenant = t; },
    avancer(dt) { maintenant += dt; },
    ticMinuteurs() { for (const fn of [...minuteurs.values()]) fn(); },
    image() {
      const lot = [...images.entries()];
      images.clear();
      for (const [, fn] of lot) fn();
    },
    pointeur(type, id = 1, dt = 0) {
      win.envoyer(type, { pointerId: id, pointerType: 'touch', timeStamp: maintenant - dt });
    },
    sonde(m) { for (const fn of sondeAbonnes) fn(m); }
  };
}

/* Démarrage automatique, branchements et mesures d'un geste. */
const env = creerEnvironnement();
const T = env.T;
assert.strictEqual(T.actif, true, 'la surveillance doit être active par défaut');
assert.strictEqual(env.minuteurs.size, 1, 'un battement par seconde doit être programmé');
assert.strictEqual(env.tb.abonnes.length, 1, 'le module doit écouter les hits du moteur');
assert.strictEqual(env.sondeAbonnes.length, 1, 'le module doit s’abonner à la sonde audio');
assert.ok(env.win.nombreEcouteurs() >= 5 && env.doc.nombreEcouteurs() >= 1, 'les Pointer Events sont écoutés');

env.pointeur('pointerdown', 1);
env.avancer(2);
env.tb.emettreHit(2);
env.avancer(3);
env.pointeur('pointerdown', 2);
env.avancer(2);
env.tb.emettreHit(2);
env.avancer(3);
env.pointeur('pointermove', 1, 12);
env.avancer(0);
env.image();                       // première image : base de comparaison
env.avancer(65);
env.image();                       // 65 ms plus tard : image lente pendant le doigt posé
env.avancer(5);
env.pointeur('pointerup', 1);
env.pointeur('pointercancel', 2);
env.avancer(220);
env.tb.emettreHit(3);             // plus d'appui récent : déclenchement hors appui
env.tb.emettreAutre();             // les autres événements du moteur sont ignorés

let etat = T.etat();
assert.strictEqual(etat.actif, true);
assert.strictEqual(etat.fenetre.appuis, 2);
assert.strictEqual(etat.fenetre.mouvements, 1);
assert.strictEqual(etat.fenetre.leves, 1);
assert.strictEqual(etat.fenetre.annules, 1);
assert.strictEqual(etat.fenetre.simultanesMax, 2);
assert.strictEqual(etat.fenetre.declenchements, 3);
assert.strictEqual(etat.fenetre.prochesAppui, 2);
assert.strictEqual(etat.fenetre.horsAppui, 1);
assert.deepStrictEqual(Array.from(etat.fenetre.parPiste), [0, 0, 2, 1, 0, 0, 0, 0]);
assert.strictEqual(etat.fenetre.delaiAppuiMaxMs, 2);
assert.strictEqual(etat.fenetre.ageEvenementMaxMs, 12);
assert.strictEqual(etat.fenetre.imageMaxMs, 65);
assert.strictEqual(etat.fenetre.imagesLentes, 1);
assert.strictEqual(etat.fenetre.types.touch, 2);
assert.strictEqual(etat.fenetre.sonde.secondes, 0);
assert.strictEqual(env.images.size, 0, 'le rAF de mesure doit être annulé dès que le doigt se lève');

/* Dix messages de la sonde dans la même fenêtre, puis bilan tactile. */
for (let i = 0; i < 10; i++) {
  env.sonde({ gp: i === 2 ? 7 : 0, gm: i === 2 ? 2.5 : 1.5, l100: i === 7 ? 1 : 0 });
  env.avancer(10);
}
etat = T.etat();
assert.strictEqual(etat.fenetre.sonde.secondes, 10);
assert.strictEqual(etat.fenetre.sonde.trous, 7);
assert.strictEqual(etat.fenetre.sonde.ecartMaxMs, 7.26);
assert.strictEqual(etat.fenetre.sonde.paquetsLongs, 1);
env.fixerMaintenant(11000);
env.ticMinuteurs();

let messages = env.messages.filter((m) => m.type === 'tactile');
assert.strictEqual(messages.length, 1, 'un seul bilan tactile par fenêtre de 10 s');
const bilan = messages[0];
assert.strictEqual(bilan.data.dureeMs, 10000);
assert.strictEqual(bilan.data.appuis, 2);
assert.strictEqual(bilan.data.declenchements, 3);
assert.strictEqual(bilan.data.prochesAppui, 2);
assert.deepStrictEqual(Array.from(bilan.data.parPiste), [0, 0, 2, 1, 0, 0, 0, 0]);
assert.strictEqual(bilan.data.sonde.trous, 7);
assert.strictEqual(bilan.data.sonde.secondes, 10);
assert.strictEqual(bilan.data.imageMaxMs, 65);
assert.strictEqual(bilan.data.ageEvenementMaxMs, 12);
assert.strictEqual(bilan.data.parSeconde[0].appuis, 2);
assert.strictEqual(bilan.data.parSeconde[2].trous, 7);
assert.ok(/tactile 10 s/.test(bilan.msg) && /T3 2/.test(bilan.msg) && /T4 1/.test(bilan.msg), 'le message nomme les pistes touchées');
assert.ok(/proches appui 2\/3/.test(bilan.msg) && /7 trou\(s\)/.test(bilan.msg), 'le message relie toucher et sonde');
assert.ok(bilan.msg.length <= 300, 'le message respecte la limite du journal');
assert.strictEqual(T.etat().fenetre.appuis, 0, 'la fenêtre repart à zéro');
assert.strictEqual(T.etat().dernierBilan.appuis, 2);

/* Une fenêtre sans doigt mais avec sonde reste tracée comme référence. */
for (let i = 0; i < 10; i++) env.sonde({ gp: 0, gm: 1, l100: 0 });
env.fixerMaintenant(22000);
env.ticMinuteurs();
messages = env.messages.filter((m) => m.type === 'tactile');
assert.strictEqual(messages.length, 2);
assert.strictEqual(messages[1].data.appuis, 0);
assert.strictEqual(messages[1].data.sonde.secondes, 10);

/* Un flush explicite écrit la fenêtre partielle sans attendre le minuteur. */
env.pointeur('pointerdown', 7);
env.avancer(4);
env.tb.emettreHit(0);
env.avancer(6);
const partiel = T.flush();
assert.strictEqual(partiel.appuis, 1);
assert.strictEqual(partiel.declenchements, 1);
assert.strictEqual(env.messages.filter((m) => m.type === 'tactile').length, 3);
env.pointeur('pointerup', 7);

/* Le panneau arrête/relance le module et garde le choix. */
const live = [];
const lignes = [];
env.sandbox.UI = {
  h(tag, attrs, texte) { return { tag, attrs, textContent: texte || '' }; },
  seg(labels, value, cb) { return { labels, value, cb }; }
};
const K = { line(...args) { lignes.push(args); return args; }, live(fn) { live.push(fn); return fn; } };
const panneau = T.panel(K);
assert.strictEqual(panneau.length, 1);
assert.strictEqual(panneau[0][0], 'TACTILE');
const choix = panneau[0][1];
choix.cb(1);
assert.strictEqual(T.actif, false);
assert.strictEqual(env.stock.get(CLE), 'non');
assert.strictEqual(env.minuteurs.size, 0);
assert.strictEqual(env.win.nombreEcouteurs(), 0);
env.pointeur('pointerdown', 8);
assert.strictEqual(T.etat().fenetre.appuis, 0, 'plus rien n’est compté lorsque la surveillance est arrêtée');
choix.cb(0);
assert.strictEqual(T.actif, true);
assert.strictEqual(env.stock.get(CLE), 'oui');
assert.strictEqual(env.minuteurs.size, 1);
env.pointeur('pointerup', 8);
live.forEach((fn) => fn());
assert.ok(/ACTIF/.test(panneau[0][2].textContent));

/* Au chargement suivant, le choix ARRÊTÉ est respecté. */
const envOff = creerEnvironnement({ stock: { [CLE]: 'non' } });
assert.strictEqual(envOff.T.actif, false);
assert.strictEqual(envOff.minuteurs.size, 0);
assert.strictEqual(envOff.win.nombreEcouteurs(), 0);
envOff.pointeur('pointerdown', 1);
assert.strictEqual(envOff.T.etat().total.appuis, 0);

/* Le module est chargé après ui-dev et le panneau développeur l’expose. */
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const positionDev = index.indexOf('<script src="interface/ui-dev.js"></script>');
const positionTactile = index.indexOf('<script src="interface/surveillance-tactile.js"></script>');
assert.ok(positionDev >= 0 && positionTactile > positionDev, 'surveillance-tactile.js doit être chargé après ui-dev.js');
const uiDev = fs.readFileSync(path.join(ROOT, 'interface/ui-dev.js'), 'utf8');
assert.ok(uiDev.includes('TACTILE.panel(K)'), 'le panneau Développeur doit afficher la ligne TACTILE');
assert.ok(uiDev.includes('TACTILE.flush()'), 'le rapport journal doit vider la fenêtre tactile en cours');

console.log('✓ surveillance tactile : gestes, hits, sonde, bilan, panneau et persistance');
