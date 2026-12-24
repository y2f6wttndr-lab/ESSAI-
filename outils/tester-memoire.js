#!/usr/bin/env node
/**
 * TAMBOUR BATTERIE — tests de non-régression du memo « bugs de la Mémoire ».
 * Sans dépendance : charge le moteur, le contrôle et ui-memoire dans un contexte VM,
 * avec un IndexedDB et un localStorage en mémoire.
 *
 * Usage : node outils/tester-memoire.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/* --------------------------------------------------------- faux IndexedDB */
function idbEnMemoire() {
  const bases = new Map();
  const copie = (o) => JSON.parse(JSON.stringify(o));
  const base = (name) => {
    let b = bases.get(name);
    if (!b) {
      b = { name, version: 0, stores: new Map() };
      b.objectStoreNames = { contains: (n) => b.stores.has(n) };
      b.createObjectStore = (n, opt) => {
        b.stores.set(n, { map: new Map(), keyPath: opt && opt.keyPath, auto: !!(opt && opt.autoIncrement), seq: 1 });
      };
      b.transaction = (sn) => {
        const t = { oncomplete: null, onerror: null };
        t.objectStore = () => {
          const s = b.stores.get(sn);
          const req = (fn) => { const r = {}; r.result = fn(); return r; };
          return {
            put: (rec) => req(() => {
              const c = copie(rec), k = s.keyPath ? c[s.keyPath] : c.id;
              s.map.set(String(k), c); return k;
            }),
            add: (rec) => req(() => {
              const c = copie(rec);
              if (s.auto) { c.id = s.seq++; s.map.set(String(c.id), c); return c.id; }
              const k = s.keyPath ? c[s.keyPath] : c.id; s.map.set(String(k), c); return k;
            }),
            get: (k) => req(() => copie(s.map.get(String(k)))),
            getAll: () => req(() => [...s.map.values()].map(copie)),
            delete: (k) => req(() => s.map.delete(String(k))),
            count: () => req(() => s.map.size)
          };
        };
        setTimeout(() => { if (t.oncomplete) t.oncomplete(); }, 0);
        return t;
      };
      bases.set(name, b);
    }
    return b;
  };
  return {
    open(name, version) {
      const r = {};
      setTimeout(() => {
        const b = base(name);
        const v = version || 1;
        r.result = b;
        if (v > b.version) { b.version = v; if (r.onupgradeneeded) r.onupgradeneeded(); }
        if (r.onsuccess) r.onsuccess();
      }, 0);
      return r;
    },
    _bases: bases
  };
}

/* --------------------------------------------------------- contexte de test */
const messages = [];
const warns = [];
const fakeLS = new Map();
const fakeIDB = idbEnMemoire();

const ctx = vm.createContext({
  console: { log: console.log, error: console.error, warn: (...a) => warns.push(a.map(String).join(' ')) },
  setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => Date.now() },
  localStorage: {
    getItem: (k) => (fakeLS.has(k) ? fakeLS.get(k) : null),
    setItem: (k, v) => { fakeLS.set(k, String(v)); },
    removeItem: (k) => { fakeLS.delete(k); }
  },
  indexedDB: fakeIDB,
  UI: {
    h: () => ({}), pop: () => {}, pbtn: () => ({}), seg: () => ({}),
    clamp: (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
    toast: (m) => messages.push(String(m))
  }
});
ctx.window = ctx;
ctx.self = ctx;
// AudioBuffer minimal pour éprouver le cache batterie sans Web Audio.
ctx.AudioBuffer = class {
  constructor(o) { this.numberOfChannels = o.numberOfChannels; this.length = o.length; this.sampleRate = o.sampleRate; this._d = new Float32Array(this.length); }
  copyToChannel(d) { this._d.set(d.subarray(0, this.length)); }
};

// Le cache est interne à la fermeture du moteur : on expose ses fonctions au seul contexte de test.
const ANCRE_API = 'return{get S(){return S}';
for (const f of ['interface/journal.js', 'interface/store.js', 'interface/outils-communs.js', 'interface/etat.js',
  'moteur/schema-params.js', 'moteur/anti-repetition.js', 'moteur/batterie.js', 'moteur/aleatoire.js', 'moteur/modules.js',
  'moteur/modules/module-303.js', 'moteur/modules/module-bassline.js', 'moteur/modules/module-tts.js',
  'moteur/moteur.js', 'interface/controle.js', 'interface/ui-memoire.js']) {
  let source = lire(f);
  if (f === 'moteur/moteur.js') {
    assert.ok(source.includes(ANCRE_API), 'API du moteur inattendue : le crochet de test du cache ne peut pas être posé');
    source = source.replace(ANCRE_API,
      "self.__TB_TEST__={putBuf,vider(){CACHE.clear();cacheOctets=0;},get octets(){return cacheOctets;},kitAutoMakeup};\n" + ANCRE_API);
  }
  vm.runInContext(source, ctx, { filename: f });
}
const TB = vm.runInContext('TB', ctx);
const CTRL = vm.runInContext('CTRL', ctx);
const MEM = vm.runInContext('MEM', ctx);
const ST = vm.runInContext('ST', ctx);
const REP = vm.runInContext('TB_REPETITION', ctx);
const defauts = () => ({ bpm: 120, quant: 0, kit: TB.defaults.kit(), pat: TB.defaults.pat() });
const reset = () => { TB.load(defauts()); TB.commit(); };

/* ------------------------------------------------------------------ tests */
(async () => {
  assert.strictEqual(typeof TB.precharger, 'function');
  assert.strictEqual(typeof TB.devst.froid, 'number');
  assert.strictEqual(TB.precharger(), 0, 'sans contexte audio le préchargement ne fait rien');
  // [MASTERING] Le marqueur de version DSP suit le kit sans être écrasé par fixKit().
  // Un ancien kit (sans marqueur) est un kit v1 ; une version future reste lisible telle quelle.
  reset();
  assert.strictEqual(TB.defaults.kit().dsp, 2, 'un nouveau kit doit porter la version DSP courante (v2)');
  const kitSansVersion = TB.defaults.kit();
  delete kitSansVersion.dsp;
  TB.load({ bpm: 120, quant: 0, kit: kitSansVersion, pat: TB.defaults.pat() });
  assert.strictEqual(TB.S.kit.dsp, 1, 'un kit sans marqueur doit être lu en version 1');
  const kitVersionInvalide = TB.defaults.kit();
  kitVersionInvalide.dsp = 0;
  TB.load({ bpm: 120, quant: 0, kit: kitVersionInvalide, pat: TB.defaults.pat() });
  assert.strictEqual(TB.S.kit.dsp, 1, 'une version DSP nulle ou invalide doit retomber en version 1');
  assert.strictEqual(vm.runInContext('__TB_TEST__.kitAutoMakeup({ dsp: 1 })', ctx), 1, 'le kit v1 doit garder le make-up interne');
  assert.strictEqual(vm.runInContext('__TB_TEST__.kitAutoMakeup({ dsp: 2 })', ctx), 0, 'le kit v2 ne doit pas doubler le make-up');
  TB.S.kit.dsp = 2;
  TB.commit();
  const kitV2 = JSON.parse(TB.toJSON());
  assert.strictEqual(kitV2.kit.dsp, 2, 'la version DSP doit être sérialisée avec le projet');
  TB.load(kitV2);
  assert.strictEqual(TB.S.kit.dsp, 2, 'fixKit ne doit pas écraser une version DSP positive');
  TB.S.kit.dsp = 3;
  TB.commit();
  assert.strictEqual(TB.undo(), true, 'annulation indisponible');
  assert.strictEqual(TB.S.kit.dsp, 2, 'l’historique doit restaurer la version DSP du kit');
  assert.strictEqual(TB.redo(), true, 'rétablissement indisponible');
  assert.strictEqual(TB.S.kit.dsp, 3, 'le rétablissement doit restaurer la version DSP du kit');
  await TB.lib.save('kit', 'KIT DSP V2');
  TB.S.kit.dsp = 1;
  await TB.lib.load('kit', 'KIT DSP V2');
  assert.strictEqual(TB.S.kit.dsp, 3, 'un kit relu depuis la bibliothèque doit garder sa version DSP');
  TB.bank.store(0);
  TB.S.kit.dsp = 1;
  TB.bank.store(1);
  TB.bank.load(0, false);
  assert.strictEqual(TB.S.kit.dsp, 3, 'une séquence relue avec ses sons doit garder la version DSP');
  reset();
  // [CACHE] le plafond en octets évince les plus anciens tampons, même sous la limite de 160 entrées.
  const CT = vm.runInContext('__TB_TEST__', ctx);
  assert.strictEqual(typeof TB.cache.octets, 'number');
  CT.vider();
  for (let i = 0; i < 4; i++) CT.putBuf('cache-' + i, null, 0, new Float32Array(3_000_000), 48000);   // 12 Mo chacun
  assert.strictEqual(TB.cache.tampons, 3, 'le cache doit rester sous 40 Mio (trois tampons de 12 Mo)');
  assert.strictEqual(TB.cache.octets, 36_000_000);
  assert.ok(TB.cache.octets <= TB.cache.maxOctets, 'le cache dépasse son plafond en octets');
  CT.vider();
  assert.strictEqual(TB.cache.tampons, 0);
  assert.strictEqual(TB.cache.octets, 0);
  const typeMem0 = TB.voice.get(0).type;
  // #5 — quota localStorage avant le basculement IndexedDB : l'échec est rendu et signalé.
  const ecrireOrig = ctx.localStorage.setItem;
  ctx.localStorage.setItem = () => { throw new Error('QUOTA'); };
  messages.length = 0;
  let quotaOk;
  try { quotaOk = MEM.saveSound(0, 'QUOTA TEST', false); }
  finally { ctx.localStorage.setItem = ecrireOrig; }
  assert.strictEqual(quotaOk, false, 'un échec de quota doit être rendu à l’appelant');
  assert.ok(messages.some((m) => m.includes('LIB NON PERSISTÉE')), 'le quota doit être signalé');

  // #7 — une écriture avant la fin du boot ne doit pas être perdue par le boot.
  assert.strictEqual(MEM.saveSound(0, 'AVANT BOOT', false), true);
  await dormir(40); // laisse le boot asynchrone de ui-memoire se terminer
  assert.ok(MEM.lib()[typeMem0] && MEM.lib()[typeMem0]['AVANT BOOT'], 'le boot asynchrone a écrasé la bibliothèque');
  assert.ok(MEM.lib()[typeMem0] && MEM.lib()[typeMem0]['QUOTA TEST'], 'une écriture locale antérieure au boot a été perdue');

  // #1 — voice.set valide tout avant mutation : aucun état à moitié changé.
  reset();
  const avantVoix = JSON.stringify(TB.S.kit.v[0]);
  assert.strictEqual(TB.voice.set(0, { type: TB.S.kit.v[0].type, p: 'pas un objet' }), false);
  assert.strictEqual(JSON.stringify(TB.S.kit.v[0]), avantVoix, 'voice.set a muté la voix en cas d’échec');

  // #1 — un motif corrompu laisse voix et preset intacts.
  const kv0 = TB.voice.get(0), type0 = kv0.type, lib = MEM.lib();
  TB.S.kit.v[0].preset = 'ANCIEN';
  const avantCorrompu = JSON.stringify(TB.S.kit.v[0]);
  (lib[type0] || (lib[type0] = {}))['CORROMPU'] = Object.assign({}, kv0, { preset: 'ANCIEN', _motif: { s: 'pas un tableau', len: 8 } });
  messages.length = 0;
  assert.strictEqual(MEM.loadSound(0, 'CORROMPU'), false);
  assert.ok(messages.some((m) => m.includes('MOTIF CORROMPU')), 'toast MOTIF CORROMPU attendu');
  assert.strictEqual(JSON.stringify(TB.S.kit.v[0]), avantCorrompu, 'le preset/la voix a changé malgré le motif corrompu');

  // #1 — son + motif valides : une seule annulation remet les deux.
  reset();
  const avantSon = JSON.stringify(TB.S.kit.v[0]), avantMotif = JSON.stringify(TB.S.pat.t[0]);
  const bon = TB.voice.get(0); bon.p.gain = 0.123;
  const motif = JSON.parse(JSON.stringify(TB.S.pat.t[0].s.slice(0, 8)));
  motif[0].on = 1; motif[1].on = 0;
  (lib[type0] || (lib[type0] = {}))['BON'] = Object.assign({}, bon, { _motif: { s: motif, len: 8, div: 1, mul: 2, mode: 1 } });
  TB.commit();
  assert.strictEqual(MEM.loadSound(0, 'BON'), true);
  assert.strictEqual(TB.S.kit.v[0].p.gain, 0.123);
  assert.strictEqual(TB.S.pat.t[0].len, 8);
  assert.strictEqual(TB.S.kit.v[0].preset, 'BON');
  assert.strictEqual(TB.undo(), true);
  assert.strictEqual(JSON.stringify(TB.S.kit.v[0]), avantSon, 'annuler ne remet pas le son');
  assert.strictEqual(JSON.stringify(TB.S.pat.t[0]), avantMotif, 'annuler ne remet pas le motif');

  // #6 — merge : entrée invalide ignorée, piste référencée rechargée, son + motif non rappelé.
  reset();
  TB.S.kit.v[0].preset = 'FUSION';
  const fusion = TB.voice.get(0); fusion.p.gain = 0.777;
  messages.length = 0;
  const rMerge = MEM.merge({
    [type0]: { FUSION: fusion, MAUVAIS: { type: type0, p: null }, AUTRE: { type: type0, fx: 'x' } }
  });
  assert.strictEqual(rMerge.n, 1);
  assert.strictEqual(rMerge.ignores, 2);
  assert.strictEqual(rMerge.pistes, 1);
  assert.strictEqual(TB.S.kit.v[0].p.gain, 0.777, 'la piste n’a pas été rechargée avec le son importé');
  assert.ok(messages.some((m) => m.includes('1 SONS IMPORTÉS') && m.includes('2 IGNORÉS') && m.includes('1 PISTE MISE À JOUR')));

  // #6 — import de bibliothèque : validation élément par élément.
  const rLib = await TB.lib.import({
    format: 'tambour5-lib', version: 1, items: [
      { kind: 'kit', name: 'KIT VALIDE', data: TB.S.kit },
      { kind: 'kit', name: 'KIT MORT', data: null },
      { kind: 'inconnu', name: 'X', data: {} },
      { kind: 'kit', name: '', data: TB.S.kit }
    ]
  });
  assert.strictEqual(rLib.n, 1);
  assert.strictEqual(rLib.ignores, 3);
  const kits = await TB.lib.list('kit');
  assert.ok(kits.some((x) => x.name === 'KIT VALIDE'));
  assert.ok(!kits.some((x) => x.name === 'KIT MORT' || x.name === ''));

  // #2 — les emplacements sont des copies profondes (pas d’alias de T.s).
  reset();
  TB.S.pat.t[0].s[0].on = 1; TB.bank.store(0);
  TB.S.pat.t[0].s[0].on = 0; TB.bank.store(1);
  assert.strictEqual(TB.bank.list[0].t[0].s[0].on, 1, 'le slot A a été modifié par l’édition du slot B');

  // #10 — changer de séquence participe à l’historique sans vider les pads.
  reset();
  TB.S.pat.t[0].s[0].on = 1; TB.commit(); TB.bank.store(0);               // A en 0
  TB.S.pat.t[0].s[0].on = 0; TB.S.pat.t[0].s[1].on = 1; TB.commit(); TB.bank.store(1); // B en 1
  TB.bank.load(0, false);                                                   // courant = A
  assert.strictEqual(TB.S.pat.t[0].s[0].on, 1);
  assert.strictEqual(TB.undo(), true, 'annuler un changement de séquence doit rester possible');
  assert.strictEqual(TB.S.pat.t[0].s[0].on, 0);
  assert.strictEqual(TB.S.pat.t[0].s[1].on, 1, 'l’historique du motif n’a pas été restauré');

  // #3 — chargement d’un song avec un index hors bornes et un emplacement corrompu.
  const j = JSON.parse(TB.toJSON());
  j.slot = 99; j.bank = Array(64).fill(null); j.bank[5] = { pas: 'valide' };
  TB.load(j);
  assert.strictEqual(TB.S.slot, 63, 'l’index hors bornes n’a pas été borné');
  assert.strictEqual(TB.bank.list[5], null, 'l’emplacement corrompu n’a pas été retiré');

  // #4 — sauvegarde du projet en IndexedDB puis relecture.
  reset();
  TB.S.pat.t[0].s[0].on = 1; TB.S.kit.v[0].p.gain = 0.321; TB.commit();
  assert.strictEqual(TB.save(), true);
  await dormir(40);
  TB.load(defauts()); // écrase l’état en mémoire, sans toucher au stockage
  assert.strictEqual(await TB.restoreLocal(), true, 'le projet n’a pas été relu depuis IndexedDB');
  assert.strictEqual(TB.S.pat.t[0].s[0].on, 1);
  assert.strictEqual(TB.S.kit.v[0].p.gain, 0.321);

  // #4 — une ancienne sauvegarde localStorage (format v1) reste relue et migrée vers IndexedDB.
  const ancien = TB.toJSON();
  fakeIDB._bases.get('tambour5').stores.get('projet').map.clear();
  fakeLS.set('tambour5.v1', ancien);
  TB.load(defauts());
  assert.strictEqual(await TB.restoreLocal(), true, 'la sauvegarde localStorage n’a pas été relue');
  assert.strictEqual(TB.S.pat.t[0].s[0].on, 1);
  await dormir(20);

  // #8 — projet v2 : la bibliothèque (kits/patterns/songs) part avec le fichier.
  await TB.lib.save('kit', 'KIT PROJET');
  reset();
  TB.S.pat.t[0].s[0].on = 1;
  const pj = JSON.parse(await CTRL.projectJSON());
  assert.strictEqual(pj.version, 2);
  assert.ok(pj.lib && pj.lib.items.some((x) => x.kind === 'kit' && x.name === 'KIT PROJET'), 'la bibliothèque manque dans le projet v2');
  assert.ok(pj.interface && pj.interface.sons && typeof pj.interface.sons === 'object', 'les sons manquent dans le projet');

  // #11 — clé racine inconnue ignorée (warning) + import du projet.
  pj.inconnu = { majeur: true };
  warns.length = 0;
  TB.load(defauts());
  for (const t in MEM.lib()) delete MEM.lib()[t];
  await CTRL.loadProject(JSON.stringify(pj));
  assert.ok(warns.some((w) => w.includes('champ de projet ignoré') && w.includes('inconnu')), 'avertissement de clé inconnue attendu');
  assert.strictEqual(TB.S.pat.t[0].s[0].on, 1, 'le motif du projet n’a pas été chargé');
  assert.ok((await TB.lib.list('kit')).some((x) => x.name === 'KIT PROJET'), 'la bibliothèque du projet n’a pas été importée');
  assert.ok(Object.keys(MEM.lib()).length > 0, 'les sons du projet n’ont pas été fusionnés');

  // #8 — un ancien projet v1 (sans champ lib) reste importable.
  const v1 = { format: 'tambour5-projet', version: 1, nom: 'ANCIEN PROJET', moteur: JSON.parse(TB.toJSON()) };
  await CTRL.loadProject(JSON.stringify(v1));
  assert.strictEqual(ST.projet, 'ANCIEN PROJET');

  // #4 — capacité complète : 64 séquences de 64 pas sauvegardées puis relues.
  reset();
  for (let k = 0; k < 64; k++) {
    const T = TB.S.pat.t[0];
    T.len = 64;
    for (let j = 0; j < 64; j++) T.s[j].on = ((k + j) % 5 === 0) ? 1 : 0;
    TB.bank.store(k);
  }
  assert.strictEqual(TB.bank.list.filter(Boolean).length, 64, 'les 64 séquences ne sont pas rangées');
  assert.strictEqual(TB.save(), true);
  await dormir(150);
  TB.load(defauts());
  assert.strictEqual(await TB.restoreLocal(), true, 'projet complet non relu');
  assert.strictEqual(TB.bank.list.filter(Boolean).length, 64, 'séquences perdues au rechargement');
  assert.strictEqual(TB.bank.list[0].t[0].s[0].on, 1, 'contenu de la séquence 1 altéré');
  assert.strictEqual(TB.bank.list[63].t[0].s[62].on, 1, 'contenu de la séquence 64 altéré');

  // anti-répétition : la mémoire glissante part avec le projet et revient au chargement.
  REP.vider();
  REP.retenir('drum', 0, [.1, .2, .3, .4, .5, .6]);
  const avecMemoire = JSON.parse(TB.toJSON());
  assert.ok(avecMemoire.repetition && avecMemoire.repetition.contextes['0:drum'], 'mémoire anti-répétition absente du projet');
  REP.vider();
  TB.load(avecMemoire);
  assert.strictEqual(REP.anneau('drum', 0).length, 1, 'mémoire anti-répétition non relue');

  console.log('✓ tests mémoire : toutes les vérifications ont réussi');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
