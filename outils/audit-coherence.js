#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — audit hors ligne de la génération aléatoire (R8).
 * Tirages seedés sur le moteur réel, sans audio : rejets R1/R2, replis,
 * paramètres hors PARAM_SCHEMA, zones mortes et histogrammes des ancres.
 *
 * Usage : node outils/audit-coherence.js [--tirages=10000] [--graine=1]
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
const TIRAGES = Math.max(1, parseInt(option('--tirages', '10000'), 10) || 10000);
const GRAINE = Number(option('--graine', '1')) >>> 0;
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
const RNG = vm.runInContext('TB_RNG', ctx);
const REP = vm.runInContext('TB_REPETITION', ctx);

/* --------------------------------------------------------- audit */
function bin(v, min, max) {
  if (!Number.isFinite(v)) return -1;
  if (!(max > min)) return 0;
  return Math.max(0, Math.min(9, Math.floor((v - min) / (max - min) * 10)));
}
function valeur(kv, chemin) {
  return chemin === 'root' ? kv.root : (kv.p ? kv.p[chemin.slice(2)] : undefined);
}

RNG.graine(GRAINE);
SOUND.remiseAZero();
REP.vider();
/* exercice du chemin public avec historique, puis remise à zéro pour l'audit */
TB.setType(0, 'drum');
const smokeStyles = (TB.styles(0) || {}).styles || [];
if (smokeStyles.length) TB.random.style(0, smokeStyles[0].id);
SOUND.remiseAZero();
RNG.graine(GRAINE);
REP.vider();
const debut = Date.now();
let echecs = 0;

for (const famille of FAMILLES) {
  TB.setType(0, famille);
  const type = TB.voice.get(0).type;
  if (type !== famille) { echecs++; console.log('✗ ' + famille + ' : type non installé (' + type + ')'); continue; }
  const info = TB.styles(0) || {};
  const styles = (info.styles || []).map((s) => s.id);
  const caracteres = (info.caracteres || []).map((s) => s.id);
  const sch = SOUND.schema(famille);
  const ancres = SOUND.ANCRES[famille] || SOUND.ANCRES.module || {};
  const avant = Object.assign({}, SOUND.stats);
  const raisonsAvant = Object.assign({}, SOUND.raisonsRejets);
  const inconnus = new Set();
  const vus = {}, histos = {};
  for (const k in sch) if (!sch[k].type) vus[k] = { min: Infinity, max: -Infinity, n: 0 };
  for (const k in ancres) histos[k] = Array(10).fill(0);
  const t0 = Date.now();

  for (let n = 0; n < TIRAGES; n++) {
    const bloc = Math.floor(n / 40), plein = styles.length === 0 || (n % 40 < 4);
    const style = styles.length ? styles[bloc % styles.length] : '';
    const car = caracteres.length ? caracteres[Math.floor(n / 8) % caracteres.length] : '';
    // R8 mesure la validité du tirage ; la sélection anti-répétition a son propre audit (E5).
    TB.random.essai(0, style, car, plein, true);
    const kv = TB.voice.get(0);
    for (const k of SOUND.champsInconnus(famille, kv)) inconnus.add(k);
    for (const k of SOUND.champsOpsInconnus(kv)) inconnus.add('ops.' + k);
    for (const k in sch) {
      const v = kv.p[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (v < vus[k].min) vus[k].min = v;
      if (v > vus[k].max) vus[k].max = v;
      vus[k].n++;
    }
    for (const k in ancres) {
      const v = valeur(kv, k), d = k.startsWith('p.') ? sch[k.slice(2)] : null;
      const min = d ? d.min : 0, max = d ? d.max : 127;
      histos[k][bin(v, min, max)]++;
    }
  }

  const delta = (k) => SOUND.stats[k] - avant[k];
  const rejets = delta('rejets'), essais = delta('essais'), replis = delta('echecs'), ancrages = delta('ancrages');
  const taux = essais ? rejets / essais : 0, ms = Date.now() - t0;
  if (taux >= .20) echecs++;
  if (replis > 0) echecs++;
  if (inconnus.size) echecs++;
  const morts = Object.keys(vus).filter((k) => vus[k].n > 0 && vus[k].min === vus[k].max);
  const absents = Object.keys(vus).filter((k) => vus[k].n === 0);
  console.log('■ ' + famille + ' — ' + TIRAGES + ' tirages, ' + ms + ' ms, ' + styles.length + ' style(s)');
  console.log('   rejets ' + rejets + '/' + essais + ' (' + (taux * 100).toFixed(2) + ' %), replis nom ' + replis + ', ancrages ' + ancrages);
  const raisons = Object.keys(SOUND.raisonsRejets).map((r) => [r, SOUND.raisonsRejets[r] - (raisonsAvant[r] || 0)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (raisons.length) console.log('   motifs : ' + raisons.map((x) => x[0] + ' ×' + x[1]).join(' ; '));
  console.log('   hors schéma : ' + (inconnus.size ? [...inconnus].sort().join(', ') : 'aucun'));
  console.log('   zones mortes : ' + (morts.length ? morts.join(', ') : 'aucune') + (absents.length ? ' · jamais vus : ' + absents.join(', ') : ''));
  for (const k in histos) console.log('   ' + k + ' ' + histos[k].join(','));
}

const duree = (Date.now() - debut) / 1000;
if (duree > 30) { echecs++; console.log('✗ budget de 30 s dépassé : ' + duree.toFixed(2) + ' s'); }
console.log((echecs ? '✗' : '✓') + ' audit terminé en ' + duree.toFixed(2) + ' s (graine ' + GRAINE + ')');
process.exit(echecs ? 1 : 0);
