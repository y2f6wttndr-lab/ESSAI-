#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — audit de l'anti-répétition (E5).
 * 500 tirages successifs par famille, graine fixe, sans audio.
 * Mesure : repli max-min, fenêtres de 24, coût CPU par tirage.
 *
 * Usage : node outils/audit-repetition.js [--tirages=500] [--graine=1]
 *         [--mode=mixte|style|libre] [--seuil=0.18]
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
const TIRAGES = Math.max(24, parseInt(option('--tirages', '500'), 10) || 500);
const GRAINE = Number(option('--graine', '1')) >>> 0;
const MODE = option('--mode', 'mixte');
const FAMILLES = ['drum', 'voix', 'animal', 'nappe', 'fm', 'acid', 'bassline', 'tts', 'sample', 'acoustique'];
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* --------------------------------------------------------- faux IndexedDB */
function idbEnMemoire() {
  const bases = new Map();
  const copie = (o) => JSON.parse(JSON.stringify(o));
  const base = (name) => {
    let b = bases.get(name);
    if (!b) {
      b = { name, version: 0, stores: new Map() };
      b.objectStoreNames = { contains: (n) => b.stores.has(n) };
      b.createObjectStore = (n, opt) => b.stores.set(n, { map: new Map(), keyPath: opt && opt.keyPath, auto: !!(opt && opt.autoIncrement), seq: 1 });
      b.transaction = (sn) => {
        const t = { oncomplete: null, onerror: null };
        t.objectStore = () => {
          const s = b.stores.get(sn);
          const req = (fn) => { const r = {}; r.result = fn(); return r; };
          return {
            put: (rec) => req(() => { const c = copie(rec), k = s.keyPath ? c[s.keyPath] : c.id; s.map.set(String(k), c); return k; }),
            add: (rec) => req(() => { const c = copie(rec); if (s.auto) { c.id = s.seq++; s.map.set(String(c.id), c); return c.id; } const k = s.keyPath ? c[s.keyPath] : c.id; s.map.set(String(k), c); return k; }),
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
        const b = base(name), v = version || 1;
        r.result = b;
        if (v > b.version) { b.version = v; if (r.onupgradeneeded) r.onupgradeneeded(); }
        if (r.onsuccess) r.onsuccess();
      }, 0);
      return r;
    },
    _bases: bases
  };
}

/* --------------------------------------------------------- contexte moteur */
const fakeLS = new Map();
const fakeIDB = idbEnMemoire();
const ctx = vm.createContext({
  console: { log: console.log, error: console.error, warn: console.warn },
  setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => Date.now() },
  localStorage: {
    getItem: (k) => (fakeLS.has(k) ? fakeLS.get(k) : null),
    setItem: (k, v) => fakeLS.set(k, String(v)),
    removeItem: (k) => fakeLS.delete(k)
  },
  indexedDB: fakeIDB,
  UI: { h: () => ({}), pop: () => {}, pbtn: () => ({}), seg: () => ({}), clamp: (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), toast: () => {} }
});
ctx.window = ctx;
ctx.self = ctx;
const fichiers = ['interface/journal.js', 'interface/store.js', 'interface/outils-communs.js', 'interface/etat.js',
  'moteur/schema-params.js', 'moteur/anti-repetition.js', 'moteur/batterie.js', 'moteur/aleatoire.js', 'moteur/instruments.js',
  'moteur/modules.js',
  ...fs.readdirSync(path.join(ROOT, 'moteur', 'modules')).filter((f) => f.endsWith('.js')).map((f) => 'moteur/modules/' + f),
  'moteur/moteur.js'];
for (const f of fichiers) vm.runInContext(lire(f), ctx, { filename: f });
const TB = vm.runInContext('TB', ctx);
const SOUND = vm.runInContext('TB_SOUND', ctx);
const REP = vm.runInContext('TB_REPETITION', ctx);
const RNG = vm.runInContext('TB_RNG', ctx);
const SMP = vm.runInContext('SMP', ctx);
if (option('--seuil')) REP.definirSeuil(Number(option('--seuil')));

RNG.graine(GRAINE);
const debut = Date.now();
let echecs = 0;

for (const famille of FAMILLES) {
  TB.setType(0, famille);
  SOUND.remiseAZero();
  REP.vider();
  const info = TB.styles(0) || {};
  const styles = (info.styles || []).map((s) => s.id);
  const caracteres = (info.caracteres || []).map((s) => s.id);
  const styleFixe = styles.length ? styles[0] : '';
  const charFixe = caracteres.length ? caracteres[0] : '';
  // hors ligne, aucune banque audio n'est chargée : l'échantillon est audité avec
  // huit noms virtuels pour exercer le proxy (source, lecture, filtre, enveloppe).
  if (famille === 'sample') {
    const kv0 = TB.S.kit.v[0];
    if (!SMP.names(kv0.p.bank || '').length) {
      const nomsOrig = SMP.names;
      SMP.names = (id) => id === '__audit_repetition__' ? Array.from({ length: 64 }, (_, i) => 'S' + String(i + 1).padStart(2, '0')) : nomsOrig(id);
      kv0.p.bank = '__audit_repetition__';
      kv0.p.smp = 0;
    }
  }
  const avant = Object.assign({}, SOUND.stats);
  const suite = [];
  const t0 = Date.now();

  for (let n = 0; n < TIRAGES; n++) {
    const plein = MODE === 'libre' || styles.length === 0 || (MODE === 'mixte' && n % 10 === 9);
    TB.random.essai(0, styleFixe, charFixe, plein);
    suite.push(REP.empreinte(famille, TB.voice.get(0)));
  }
  const ms = Date.now() - t0;
  const delta = (k) => SOUND.stats[k] - avant[k];
  const seuil = delta('selectionsSeuil'), maxMin = delta('selectionsMaxMin');
  const repli = seuil + maxMin ? maxMin / (seuil + maxMin) : 0;
  let fenetres = 0, fenetresOk = 0, minFenetre = Infinity;
  for (let i = REP.TAILLE - 1; i < suite.length; i++) {
    let m = Infinity;
    for (let a = i - REP.TAILLE + 1; a <= i; a++) for (let b = a + 1; b <= i; b++) {
      const d = REP.distanceEntre(famille, suite[a], suite[b]);
      if (d < m) m = d;
    }
    fenetres++;
    if (m >= REP.seuil) fenetresOk++;
    if (m < minFenetre) minFenetre = m;
  }
  const pctFenetres = fenetres ? fenetresOk / fenetres : 1;
  const cout = ms / TIRAGES;
  if (pctFenetres < .95) echecs++;
  if (repli > .30) echecs++;
  if (cout >= 2) echecs++;
  console.log('■ ' + famille + ' — ' + TIRAGES + ' tirages (' + MODE + '), seuil ' + REP.seuil.toFixed(3));
  console.log('   repli max-min ' + (repli * 100).toFixed(1) + ' % (' + maxMin + '/' + (seuil + maxMin) + ') · ' + delta('candidatsValides') + ' candidats · ' + delta('rejets') + ' rejets');
  console.log('   fenêtres de ' + REP.TAILLE + ' : ' + (pctFenetres * 100).toFixed(1) + ' % ≥ seuil · minimum ' + (Number.isFinite(minFenetre) ? minFenetre.toFixed(3) : '—'));
  console.log('   coût ' + cout.toFixed(3) + ' ms/tirage (' + ms + ' ms)');
}

console.log((echecs ? '✗' : '✓') + ' audit répétition terminé en ' + ((Date.now() - debut) / 1000).toFixed(2) + ' s (graine ' + GRAINE + ', mode ' + MODE + ', seuil ' + REP.seuil.toFixed(3) + ')');
process.exit(echecs ? 1 : 0);
