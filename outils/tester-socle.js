#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — contrôles du socle TBX / journal / STORE.
 * Sans dépendance ni DOM : scripts chargés dans des contextes VM.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function charger(script, contexte) {
  const ctx = vm.createContext(contexte);
  vm.runInContext(lire(script), ctx, { filename: script });
  return ctx;
}

/* TBX */
const ctxTBX = charger('interface/outils-communs.js', { console });
const TBX = vm.runInContext('TBX', ctxTBX);
assert.strictEqual(TBX.clamp(5), 1);
assert.strictEqual(TBX.clamp(-5), 0);
assert.strictEqual(TBX.clamp(12, 0, 10), 10);
assert.strictEqual(TBX.clamp(0.25), 0.25);
assert.strictEqual(TBX.dbEnGain(0), 1);
assert.strictEqual(TBX.dbEnGain(20), 10);
assert.ok(Math.abs(TBX.gainEnDb(TBX.dbEnGain(-7)) + 7) < 1e-12);
assert.strictEqual(TBX.gainEnDb(0), -180);
assert.strictEqual(TBX.melange(2, 10, 0.25), 4);
assert.strictEqual(TBX.rampe(0.25), 0.15625);
assert.strictEqual(TBX.clone(3), 3);
const source = { a: [1, { b: 2 }] };
const copie = TBX.clone(source);
copie.a[1].b = 9;
assert.strictEqual(source.a[1].b, 2, 'clone doit être une copie profonde');
assert.ok(TBX.rr(2, 3) >= 2 && TBX.rr(2, 3) < 3);
assert.strictEqual(TBX.pick(['x']), 'x');
const appels = [];
const parametre = { setTargetAtTime: (v, t, tau) => appels.push([v, t, tau]) };
assert.strictEqual(TBX.rampExpo(parametre, 0, 10, 0.02), true);
assert.strictEqual(appels.length, 1);
assert.strictEqual(appels[0][0], 1e-4, 'la rampe exponentielle ne doit pas viser zéro');
assert.strictEqual(appels[0][1], 10);
assert.strictEqual(appels[0][2], 0.02);
assert.strictEqual(TBX.rampExpo(null, 1, 0, 0.01), false);

/* journal */
function contexteJournal(search) {
  const warns = [];
  const errors = [];
  const ctx = charger('interface/journal.js', {
    location: { search },
    console: {
      warn: (...a) => warns.push(a.join(' ')),
      error: (...a) => errors.push(a.join(' '))
    }
  });
  return { journal: vm.runInContext('journal', ctx), ctx, warns, errors };
}
const jDebug = contexteJournal('?debug');
assert.strictEqual(jDebug.journal.debug, true);
assert.strictEqual(vm.runInContext('globalThis.journal === journal', jDebug.ctx), true,
  'journal doit être accessible comme propriété globale pour les catch du moteur');
jDebug.journal.avertir('test', 'message');
jDebug.journal.avertir('test', 'message');
assert.strictEqual(jDebug.warns.length, 1, 'avertir doit être dédupliqué par zone');
jDebug.journal.grave('test', 'boom');
jDebug.journal.grave('test', 'boom');
assert.strictEqual(jDebug.errors.length, 1, 'grave doit être dédupliqué pendant 5 s');
const jCalme = contexteJournal('');
assert.strictEqual(jCalme.journal.debug, false);
jCalme.journal.avertir('test', 'discret');
assert.strictEqual(jCalme.warns.length, 0, 'avertir est muet hors mode debug');
jCalme.journal.grave('test', 'grave');
assert.strictEqual(jCalme.errors.length, 1);

/* STORE */
function contexteStore() {
  const donnees = new Map();
  const stock = {
    getItem: (k) => (donnees.has(k) ? donnees.get(k) : null),
    setItem: (k, v) => donnees.set(k, String(v)),
    removeItem: (k) => donnees.delete(k)
  };
  const avertissements = [];
  const ctx = charger('interface/store.js', {
    localStorage: stock,
    journal: { avertir: (...a) => avertissements.push(a) }
  });
  return { STORE: vm.runInContext('STORE', ctx), donnees, avertissements, stock };
}
const s = contexteStore();
assert.strictEqual(s.STORE.CLEFS['tambour5.midi'], 'texte');
assert.ok(s.STORE.cles().includes('tambour5.v1'), 'le registre doit contenir les clés connues');
assert.strictEqual(s.STORE.lireTexte('tambour5.absent', 'défaut'), 'défaut');
assert.strictEqual(s.STORE.ecrireTexte('tambour5.texte', 'oui'), true);
assert.strictEqual(s.STORE.lireTexte('tambour5.texte'), 'oui');
assert.strictEqual(s.STORE.ecrireJson('tambour5.json', { a: [1, 2] }), true);
const luJson = s.STORE.lireJson('tambour5.json', null);
assert.strictEqual(luJson.a[0], 1);
assert.strictEqual(luJson.a[1], 2);
s.donnees.set('tambour5.casse', '{');
const avantCorruption = s.avertissements.length;
assert.strictEqual(s.STORE.lireJson('tambour5.casse', 'repli'), 'repli');
assert.ok(s.avertissements.length > avantCorruption, 'un JSON illisible doit être journalisé');
assert.strictEqual(s.STORE.retirer('tambour5.texte'), true);
assert.strictEqual(s.STORE.lireTexte('tambour5.texte', 'absent'), 'absent');
s.stock.setItem = () => { throw new Error('QUOTA'); };
const avantQuota = s.avertissements.length;
assert.strictEqual(s.STORE.ecrireTexte('tambour5.quota', 'x'), false);
assert.ok(s.avertissements.length > avantQuota, 'un quota doit être journalisé');
assert.strictEqual(s.STORE.declarer('tambour5.nouvelle', 'json'), true);
assert.strictEqual(s.STORE.declarer('sans-prefixe', 'json'), false);

/* reprise de l'ancienne clé d'alias SMART, sans préfixe tambour5. */
const smartDonnees = new Map([['tb-smart-alias', JSON.stringify({ 'PIANO-01': 'mapping-1' })]]);
const smartCtx = charger('interface/store.js', {
  localStorage: {
    getItem: (k) => (smartDonnees.has(k) ? smartDonnees.get(k) : null),
    setItem: (k, v) => smartDonnees.set(k, String(v)),
    removeItem: (k) => smartDonnees.delete(k)
  },
  journal: { avertir() {}, grave() {} },
  console
});
vm.runInContext(lire('moteur/modes/smartMode.js'), smartCtx, { filename: 'moteur/modes/smartMode.js' });
const aliasLus = vm.runInContext('smartAliases()', smartCtx);
assert.strictEqual(aliasLus['PIANO-01'], 'mapping-1');
assert.ok(smartDonnees.has('tambour5.smart.alias'), 'l’ancienne clé doit être recopiée sous le préfixe');
assert.strictEqual(smartDonnees.has('tb-smart-alias'), false, 'l’ancienne clé doit être retirée après reprise');
vm.runInContext("smartSetAlias('PIANO-01', 'mapping-2')", smartCtx);
assert.strictEqual(JSON.parse(smartDonnees.get('tambour5.smart.alias'))['PIANO-01'], 'mapping-2');

/* index : le socle est chargé avant tout le reste */
const index = lire('index.html');
const pos = (src) => index.indexOf(`<script src="${src}"></script>`);
const iJournal = pos('interface/journal.js');
const iStore = pos('interface/store.js');
const iTBX = pos('interface/outils-communs.js');
const iEtat = pos('interface/etat.js');
const iSchema = pos('moteur/schema-params.js');
const iRepetition = pos('moteur/anti-repetition.js');
const iAleatoire = pos('moteur/aleatoire.js');
const iEngine = pos('moteur/batterie.js');
assert.ok(iJournal >= 0 && iStore > iJournal && iTBX > iStore && iEtat > iTBX && iSchema > iEtat
  && iRepetition > iSchema && iAleatoire > iRepetition && iEngine > iRepetition, 'ordre attendu : socle, état, schéma, anti-répétition, aléatoire, puis le moteur');

/* plus d'accès direct à localStorage hors du registre */
function fichiersJs(dir, liste = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) fichiersJs(p, liste);
    else if (e.name.endsWith('.js')) liste.push(p);
  }
  return liste;
}
const stockage = path.join(ROOT, 'interface', 'store.js');
const portee = [
  ...fichiersJs(path.join(ROOT, 'interface')),
  ...fichiersJs(path.join(ROOT, 'moteur')),
  ...fichiersJs(path.join(ROOT, 'sources')),
  path.join(ROOT, 'midi-ios.js')
].filter((f) => f !== stockage);
const accesDirects = portee.filter((f) => /localStorage\.(getItem|setItem|removeItem)\(/.test(fs.readFileSync(f, 'utf8')));
assert.deepStrictEqual(accesDirects, [], 'un accès direct à localStorage subsiste hors de STORE');

/* la lecture du kit et les abonnements d'état passent par ETAT */
const rafEtat = [];
const ctxEtat = charger('interface/etat.js', {
  TB: { S: { kit: { v: [{ type: 'drum' }] }, bpm: 123, quant: 4, slot: 2 }, playing: true },
  ST: { listeners: [] },
  requestAnimationFrame: (f) => { rafEtat.push(f); return rafEtat.length; },
  setTimeout, clearTimeout, console
});
const etat = vm.runInContext('ETAT', ctxEtat);
assert.strictEqual(etat.kit.v[0].type, 'drum');
assert.strictEqual(etat.transport.bpm, 123);
assert.strictEqual(etat.transport.playing, true);
const evenementsEtat = [];
const desabonner1 = etat.abonner((quoi, id) => evenementsEtat.push([quoi, id]));
const desabonner2 = etat.abonner(() => {});
assert.strictEqual(vm.runInContext('ST.listeners.length', ctxEtat), 1, 'un seul pont vers ST.listeners');
vm.runInContext("ST.listeners.forEach((f) => { f('value', 'a'); f('value', 'a'); f('state', 'all'); });", ctxEtat);
assert.strictEqual(rafEtat.length, 1, 'les événements doivent être groupés sur un seul rAF');
rafEtat.shift()();
assert.strictEqual(evenementsEtat.length, 2, 'les événements identiques sont fusionnés dans le lot');
desabonner1(); desabonner2();
vm.runInContext("ST.listeners.forEach((f) => f('value', 'b'));", ctxEtat);
assert.strictEqual(rafEtat.length, 0, 'plus aucun rAF sans abonné');
const uiKitDirects = [
  ...fichiersJs(path.join(ROOT, 'interface')),
  ...fichiersJs(path.join(ROOT, 'sources', 'ui'))
].filter((f) => f !== path.join(ROOT, 'interface', 'etat.js'))
  .filter((f) => /\bS\.kit\b/.test(fs.readFileSync(f, 'utf8')));
assert.deepStrictEqual(uiKitDirects, [], 'des lectures directes de TB.S.kit subsistent dans l’interface');
const abonnementsDirects = [
  ...fichiersJs(path.join(ROOT, 'interface')),
  ...fichiersJs(path.join(ROOT, 'sources', 'ui'))
].filter((f) => f !== path.join(ROOT, 'interface', 'etat.js'))
  .filter((f) => /ST\.listeners\.push/.test(fs.readFileSync(f, 'utf8')));
assert.deepStrictEqual(abonnementsDirects, [], 'des abonnements directs à ST.listeners subsistent');

/* aucun fichier manuscrit ne dépasse 800 lignes ; les cibles assemblées sont exemptées */
const manifeste = JSON.parse(lire('sources/assemblage.json'));
const generes = new Set(Object.keys(manifeste.cibles).map((f) => path.join(ROOT, f)));
const dossiersCode = ['interface', 'moteur', 'outils', 'scripts', 'sources'];
const candidats = [...new Set([
  ...dossiersCode.flatMap((d) => fichiersJs(path.join(ROOT, d))),
  path.join(ROOT, 'midi-ios.js'),
  path.join(ROOT, 'eslint.config.js')
])].filter((f) => !generes.has(f));
const nbLignes = (f) => {
  const s = fs.readFileSync(f, 'utf8');
  const n = s.split(/\r?\n/).length;
  return s.endsWith('\n') ? n - 1 : n;
};
const tropGrands = candidats.filter((f) => nbLignes(f) > 800);
assert.deepStrictEqual(tropGrands, [], 'des fichiers manuscrits dépassent 800 lignes');

/* h() ne fabrique plus de HTML depuis une chaîne */
assert.ok(!/e\.innerHTML\s*=\s*v/.test(lire('interface/ui-base.js')),
  'h() ne doit plus accepter d’option html/innerHTML');

console.log('✓ tests du socle : TBX, journal, STORE, ETAT, ordre, tailles UI et h()');
