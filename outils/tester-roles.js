#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — tests des rôles RYTHME et SYNTHÉ (bundle).
 * Charge le registre d'interface et le moteur dans un contexte VM, sans navigateur.
 *
 * Usage : node outils/tester-roles.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const stockage = new Map();
const ctx = vm.createContext({
  console,
  setTimeout,
  clearTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  performance: { now: () => Date.now() },
  localStorage: {
    getItem: (k) => (stockage.has(k) ? stockage.get(k) : null),
    setItem: (k, v) => { stockage.set(k, String(v)); },
    removeItem: (k) => { stockage.delete(k); }
  }
});
ctx.window = ctx;
ctx.self = ctx;
ctx.AudioBuffer = class {
  constructor(o) { this.numberOfChannels = o.numberOfChannels; this.length = o.length; this.sampleRate = o.sampleRate; this._d = new Float32Array(this.length); }
  copyToChannel(d) { this._d.set(d.subarray(0, this.length)); }
};

for (const f of [
  'interface/journal.js', 'interface/store.js', 'interface/outils-communs.js', 'interface/etat.js',
  'moteur/schema-params.js', 'moteur/anti-repetition.js', 'moteur/batterie.js', 'moteur/aleatoire.js',
  'moteur/dnb-presets.js', 'moteur/instruments.js', 'moteur/modules.js',
  'moteur/modules/module-303.js', 'moteur/modules/module-bassline.js', 'moteur/modules/module-tts.js',
  'moteur/modules/module-echantillons.js', 'moteur/modules/module-voix.js', 'moteur/modules/module-acoustique.js',
  'moteur/moteur.js', 'interface/modules.js'
]) vm.runInContext(lire(f), ctx, { filename: f });

const TB = vm.runInContext('TB', ctx);
const MODULES = vm.runInContext('MODULES', ctx);
const role = (id) => MODULES.roles().find((r) => r.id === id);
const types = (i) => Array.from(TB.types(i)).map((t) => t.id);
const etatInitial = TB.toJSON();

/* 1. Les deux rôles du bundle existent, avec les mêmes pages et le clavier complet. */
for (const id of ['rythme', 'synthe']) {
  const R = role(id);
  assert.ok(R, 'rôle absent : ' + id);
  assert.deepStrictEqual(Array.from(R.pages), ['mix', 'edit', 'clav', 'fx', 'morph', 'reg']);
  assert.ok(R.pages.includes('clav'), id + ' : clavier complet');
  assert.ok(R.pages.includes('morph'), id + ' : morphing');
  assert.deepStrictEqual(Array.from(R.keys), ['mem']);
  assert.deepStrictEqual(Array.from(R.ecrans), ['pistes', 'clavier', 'effets', 'reglages']);
  for (const hors of ['dj', 'sampler', 'pads', 'perso']) assert.ok(!R.ecrans.includes(hors), id + ' : écran ' + hors + ' exclu');
}
assert.deepStrictEqual(Array.from(role('rythme').sons), ['drum', 'acoustique']);
assert.deepStrictEqual(Array.from(role('synthe').sons), ['acid', 'bassline', 'fm', 'nappe', 'acoustique']);

(async () => {
  /* 2. RYTHME : les 8 pistes proposent BATTERIE + ACOUSTIQUE, jamais un son interdit ; rien n'est réservé à T1–T4. */
  TB.perimetre.set(role('rythme').sons, role('rythme').kit);
  assert.ok(TB.perimetre.normaliser() > 0, 'RYTHME : le kit par défaut est normalisé');
  for (let i = 0; i < 8; i++) assert.deepStrictEqual(types(i), ['drum', 'acoustique'], 'RYTHME T' + (i + 1));
  assert.strictEqual(TB.setType(4, 'acoustique'), true, 'RYTHME : ACOUSTIQUE acceptable sur T5');
  assert.strictEqual(TB.setType(4, 'drum'), true, 'RYTHME : BATTERIE acceptable sur T5');
  assert.strictEqual(TB.setType(4, 'fm'), false, 'RYTHME : FM refusé');
  assert.strictEqual(TB.setType(0, 'acid'), false, 'RYTHME : 303 refusée');
  assert.strictEqual(TB.setType(0, 'voix'), false, 'RYTHME : VOIX refusée');
  assert.strictEqual(TB.setType(0, 'sample'), false, 'RYTHME : ÉCHANTILLONS refusé');

  /* 3. SYNTHÉ : les 8 pistes proposent les 5 familles autorisées, jamais BATTERIE ni les sons exclus. */
  TB.perimetre.set(role('synthe').sons, role('synthe').kit);
  for (let i = 0; i < 8; i++) assert.deepStrictEqual(types(i), ['fm', 'nappe', 'acid', 'bassline', 'acoustique'], 'SYNTHÉ T' + (i + 1));
  assert.strictEqual(TB.setType(0, 'acid'), true, 'SYNTHÉ : 303 acceptable sur T1');
  assert.strictEqual(TB.setType(0, 'drum'), false, 'SYNTHÉ : BATTERIE refusée');
  assert.strictEqual(TB.setType(0, 'animal'), false, 'SYNTHÉ : ANIMAUX refusé');
  assert.strictEqual(TB.setType(0, 'tts'), false, 'SYNTHÉ : TTS refusé');
  assert.strictEqual(TB.setType(0, 'sample'), false, 'SYNTHÉ : ÉCHANTILLONS refusé');

  /* 4. Aucun rôle historique (sans liste blanche) n'est modifié. */
  TB.perimetre.set(null);
  assert.deepStrictEqual(types(0).slice(0, 4), ['drum', 'voix', 'fm', 'animal']);
  assert.ok(types(7).includes('acoustique'));

  /* 5. Un projet contenant un son interdit est refusé avant toute mutation. */
  TB.load(JSON.parse(etatInitial));
  TB.perimetre.set(role('rythme').sons, role('rythme').kit);
  TB.perimetre.normaliser();
  const avant = TB.S.bpm;
  const ok = JSON.parse(TB.toJSON());
  const interdit = JSON.parse(JSON.stringify(ok));
  interdit.bpm = 141;
  interdit.kit.v[5].type = 'fm';
  assert.throws(() => TB.load(interdit), /projet incompatible avec ce rôle/);
  assert.strictEqual(TB.S.bpm, avant, 'refus sans mutation du projet en cours');
  ok.bpm = 133;
  assert.doesNotThrow(() => TB.load(ok), 'projet du rôle accepté');
  assert.strictEqual(TB.S.bpm, 133);
  // [NOUVEAU PROJET] construit un kit compatible avec le rôle (et non le kit historique mixte).
  assert.strictEqual(TB.projetVide(), true, 'nouveau projet dans RYTHME');
  assert.deepStrictEqual(Array.from(TB.S.kit.v, (v) => v.type), Array(8).fill('drum'), 'nouveau projet RYTHME : 8 batteries');
  assert.ok(Array.from(TB.S.pat.t).every((t) => t.s.every((st) => !st.on)), 'nouveau projet : séquence vide');

  /* 6. Le kit de départ remplace les sons hors rôle, sans toucher aux pistes déjà valides. */
  TB.perimetre.set(null);
  TB.load(JSON.parse(etatInitial));
  TB.perimetre.set(role('synthe').sons, role('synthe').kit);
  assert.ok(TB.perimetre.normaliser() > 0, 'normalisation du kit par défaut');
  for (let i = 0; i < 8; i++) assert.ok(role('synthe').sons.includes(TB.S.kit.v[i].type), 'SYNTHÉ T' + (i + 1) + ' autorisé');
  assert.deepStrictEqual(Array.from(TB.S.kit.v, (v) => v.type), ['acid', 'bassline', 'fm', 'nappe', 'nappe', 'acoustique', 'fm', 'fm']);
  assert.strictEqual(TB.perimetre.normaliser(), 0, 'kit déjà conforme = aucune modification');

  /* 7. L'aléatoire reste entier mais ne sort jamais de la liste blanche du rôle. */
  TB.perimetre.set(role('rythme').sons, role('rythme').kit);
  TB.perimetre.normaliser();
  for (let i = 0; i < 8; i++) {
    TB.random.full(i);
    assert.ok(role('rythme').sons.includes(TB.S.kit.v[i].type), 'RYTHME aléatoire complet T' + (i + 1) + ' : ' + TB.S.kit.v[i].type);
    TB.random.style(i, '', '');
    assert.ok(role('rythme').sons.includes(TB.S.kit.v[i].type), 'RYTHME aléatoire de style T' + (i + 1) + ' : ' + TB.S.kit.v[i].type);
  }
  TB.random.kit(1, '', '');
  for (let i = 4; i < 8; i++) assert.ok(role('rythme').sons.includes(TB.S.kit.v[i].type), 'RYTHME aléatoire du bloc B T' + (i + 1));

  TB.perimetre.set(null);
  TB.load(JSON.parse(etatInitial));
  TB.perimetre.set(role('synthe').sons, role('synthe').kit);
  TB.perimetre.normaliser();
  for (let i = 0; i < 8; i++) {
    TB.random.full(i);
    assert.ok(role('synthe').sons.includes(TB.S.kit.v[i].type), 'SYNTHÉ aléatoire complet T' + (i + 1) + ' : ' + TB.S.kit.v[i].type);
    TB.random.style(i, '', '');
    assert.ok(role('synthe').sons.includes(TB.S.kit.v[i].type), 'SYNTHÉ aléatoire de style T' + (i + 1) + ' : ' + TB.S.kit.v[i].type);
  }

  /* 8. Routage : RYTHME envoie les 8 tranches au même bus batterie ; SYNTHÉ envoie les 8 par le chemin synthé. */
  const pc = vm.createContext({ console });
  for (const f of ['sources/moteur-audio/05-noyau-graphe.js', 'sources/moteur-audio/26-plan-standard.js', 'sources/moteur-audio/27-plan-dj.js']) {
    vm.runInContext(lire(f), pc, { filename: f });
  }
  const TA = pc.TB_AUDIO;
  const liens = (plan) => new Set(plan.liens.map(([a, b]) => a + '>' + b));
  const rythme = TA.plan.standard('rythme'), synthe = TA.plan.standard('synthe');
  for (const [nom, plan] of [['rythme', rythme], ['synthe', synthe]]) {
    TA.normaliserPlan(plan);
    assert.strictEqual(plan.noeuds.length, 35, nom + ' : 35 nœuds');
    assert.strictEqual(plan.liens.length, 52, nom + ' : 52 liens');
  }
  const lr = liens(rythme), ls = liens(synthe);
  for (let i = 1; i <= 8; i++) {
    assert.ok(lr.has('t' + i + '.out>bus.batterie.entree'), 'RYTHME T' + i + ' sec → bus batterie');
    assert.ok(lr.has('t' + i + '.fx>bus.batterie.fx.entree'), 'RYTHME T' + i + ' FX → bus FX batterie');
    assert.ok(!lr.has('t' + i + '.out>somme.entree') && !lr.has('t' + i + '.fx>bus.fx.entree'), 'RYTHME T' + i + ' : pas de chemin synthé');
    assert.ok(lr.has('t' + i + '.envoi>bus.envoi.entree'), 'RYTHME T' + i + ' : envoi retours');
    assert.ok(ls.has('t' + i + '.out>somme.entree'), 'SYNTHÉ T' + i + ' sec → somme');
    assert.ok(ls.has('t' + i + '.fx>bus.fx.entree'), 'SYNTHÉ T' + i + ' FX → bus FX');
    assert.ok(!ls.has('t' + i + '.out>bus.batterie.entree') && !ls.has('t' + i + '.fx>bus.batterie.fx.entree'), 'SYNTHÉ T' + i + ' : pas de bus batterie');
    assert.ok(ls.has('t' + i + '.envoi>bus.envoi.entree'), 'SYNTHÉ T' + i + ' : envoi retours');
  }
  // Le plan DJ suit le rôle courant, puis on remet le rôle historique.
  TA.plan.role = 'rythme';
  assert.ok(liens(TA.plan.avecDJ()).has('t8.fx>bus.batterie.fx.entree'), 'plan DJ avec RYTHME');
  TA.plan.role = 'tout';
  assert.ok(liens(TA.plan.standard()).has('t5.fx>bus.fx.entree'), 'plan historique inchangé');
  assert.ok(liens(TA.plan.standard()).has('t4.fx>bus.batterie.fx.entree'), 'plan historique : T4 batterie');

  /* 9. Options de compilation : deux noms, identifiants et icônes distincts, rôle injecté avant ui-roles. */
  const { ROLES } = require(path.join(ROOT, 'scripts', 'bundle-roles.js'));
  const rb = ROLES.rythme, sb = ROLES.synthe;
  for (const cle of ['file', 'bundleId', 'icon']) assert.notStrictEqual(rb[cle], sb[cle], 'compilation : ' + cle + ' distinct');
  assert.strictEqual(sb.appName, 'TAMBOUR RYTHME', 'compilation SYNTHÉ : nom affiché TAMBOUR RYTHME');
  for (const m of [rb, sb]) {
    const png = fs.readFileSync(path.join(ROOT, m.icon));
    assert.strictEqual(png.readUInt32BE(16), 1024, m.icon + ' : largeur 1024');
    assert.strictEqual(png.readUInt32BE(20), 1024, m.icon + ' : hauteur 1024');
  }
  const html = lire('index.html');
  assert.ok(html.indexOf('interface/bundle-role.js') > 0 && html.indexOf('interface/bundle-role.js') < html.indexOf('interface/ui-roles.js'), 'bundle-role.js chargé avant ui-roles.js');
  const build = lire('scripts/build-ipa.sh');
  assert.ok(build.includes('TAMBOUR_ROLE') && build.includes('PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID"') && build.includes('web/interface/bundle-role.js'), 'script de build par rôle');
  const workflow = lire('.github/workflows/ipa.yml');
  assert.ok(workflow.includes('TAMBOUR_ROLE: ${{ matrix.role }}') && workflow.includes('TAMBOUR-RYTHME.ipa') && workflow.includes('TAMBOUR-SYNTHE.ipa'), 'workflow : deux rôles');

  /* 10. Chaque rôle : projet sauvegardé puis rechargé à l'identique (sérialisation + stockage local). */
  for (const id of ['rythme', 'synthe']) {
    const R = role(id);
    TB.perimetre.set(null);
    TB.perimetre.set(R.sons, R.kit, R.routage);
    TB.perimetre.normaliser();
    assert.doesNotThrow(() => TB.projetVide(), id + ' : nouveau projet');
    TB.setBpm(117);
    TB.S.pat.t[0].s[0].on = 1; TB.S.pat.t[1].s[3].on = 1; TB.S.pat.t[7].s[8].on = 1;
    TB.setParam(0, 'tune', 0.42);
    TB.commit();
    assert.strictEqual(TB.save(), true, id + ' : sauvegarde');
    const attendu = JSON.parse(TB.toJSON());
    assert.strictEqual(attendu.kit.v.every((v) => R.sons.includes(v.type)), true);
    // On écrase l'état en mémoire avec un autre projet, puis on relit la sauvegarde.
    TB.projetVide(); TB.setBpm(92);
    assert.strictEqual(await TB.restoreLocal(), true, id + ' : rechargement');
    const relu = JSON.parse(TB.toJSON());
    assert.deepStrictEqual(relu.kit.v.map((v) => v.type), attendu.kit.v.map((v) => v.type), id + ' : kits identiques');
    assert.strictEqual(relu.bpm, 117, id + ' : tempo relu');
    assert.deepStrictEqual(relu.pat, attendu.pat, id + ' : séquences identiques');
    assert.strictEqual(relu.kit.v[0].p.tune, 0.42, id + ' : réglage de piste relu');
  }

  console.log('✓ tests rôles : pages, sons permis, verrouillage, chargement, aléatoire, routage, builds');
})().catch((e) => { console.error(e); process.exit(1); });
