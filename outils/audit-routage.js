#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — audit du routage (RT1–RT7).
 * Charge le plan déclaratif et le moteur de graphe réels, puis vérifie :
 *  - RT1 : le plan standard et le plan DJ sont les tables de routage ;
 *  - RT3 : le graphe est acyclique, un cycle est refusé avant tout connect ;
 *  - RT5 : toutes les sources atteignent la sortie et les bus attendus ;
 *  - RT2/RT4 : remplacement transactionnel, rollback et compteurs de nœuds ;
 *  - RT6 : les gains de tranche, de bus et de retours passent par lisser().
 *
 * Usage : node outils/audit-routage.js [--sortie=docs/mesures-routage.json]
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const option = (nom, defaut) => { const a = args.find((x) => x.startsWith(nom + '=')); return a ? a.slice(nom.length + 1) : defaut; };
const SORTIE = option('--sortie', '');

const ctx = vm.createContext({ console });
for (const f of ['sources/moteur-audio/05-noyau-graphe.js', 'sources/moteur-audio/26-plan-standard.js', 'sources/moteur-audio/27-plan-dj.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}
const TA = ctx.TB_AUDIO;
assert(TA && typeof TA.Moteur === 'function' && typeof TA.normaliserPlan === 'function');
assert(typeof TA.plan.standard === 'function' && typeof TA.plan.avecDJ === 'function');
const standard = TA.plan.standard();
const dj = TA.plan.avecDJ();
TA.normaliserPlan(standard);
TA.normaliserPlan(dj);

let erreurCycle = null;
try {
  TA.normaliserPlan({ noeuds: [{ id: 'a', brique: 'bus.gain' }, { id: 'b', brique: 'bus.gain' }], liens: [['a.out', 'b.entree'], ['b.out', 'a.entree']] });
} catch (e) { erreurCycle = e; }
assert(erreurCycle && /cycle de routage interdit/.test(erreurCycle.message), 'un cycle doit être refusé');

const decouper = (ref) => { const i = ref.lastIndexOf('.'); return { id: ref.slice(0, i), port: ref.slice(i + 1) }; };

function analyserCouverture(plan, nom) {
  const briqueDe = new Map(plan.noeuds.map((n) => [n.id, n.brique]));
  const ids = [...briqueDe.keys()];
  const adj = new Map(ids.map((id) => [id, []])), rev = new Map(ids.map((id) => [id, []]));
  for (const [de, vers] of plan.liens) {
    const a = decouper(de).id, b = decouper(vers).id;
    assert(briqueDe.has(a) && briqueDe.has(b), nom + ' : lien vers un nœud inconnu');
    adj.get(a).push(b); rev.get(b).push(a);
  }
  const atteindre = (departs, cible) => {
    const vus = new Set(departs), file = [...departs];
    while (file.length) {
      const x = file.shift();
      if (x === cible) return true;
      for (const y of adj.get(x)) if (!vus.has(y)) { vus.add(y); file.push(y); }
    }
    return false;
  };
  const sources = plan.noeuds.filter((n) => n.brique.startsWith('source.')).map((n) => n.id);
  for (const s of sources) assert(atteindre([s], 'sortie'), nom + ' : source sans chemin vers sortie : ' + s);
  const atteints = new Set(sources), file = [...sources];
  while (file.length) for (const y of adj.get(file.shift())) if (!atteints.has(y)) { atteints.add(y); file.push(y); }
  assert.strictEqual(atteints.size, ids.length, nom + ' : nœud non atteint depuis une source');
  for (const n of plan.noeuds) {
    assert(n.id === 'sortie' || adj.get(n.id).length > 0, nom + ' : nœud sans sortie : ' + n.id);
    if (n.brique.startsWith('source.')) assert.strictEqual(rev.get(n.id).length, 0, nom + ' : source avec entrée : ' + n.id);
    else assert(rev.get(n.id).length > 0, nom + ' : nœud sans entrée : ' + n.id);
  }
  for (const id of ['fx.jeu', 'bus.fx', 'bus.batterie', 'bus.batterie.fx', 'bus.envoi', 'retours', 'master.mk', 'master.drive', 'master.mst', 'master.vol', 'master.lim', 'master.vu', 'sortie']) {
    assert(briqueDe.has(id), nom + ' : nœud de bus absent : ' + id);
  }
  if (nom === 'dj') {
    for (const s of sources.filter((id) => briqueDe.get(id) !== 'source.platine')) assert(atteindre([s], 'fx.jeu'), nom + ' : source TAMBOUR sans fx.jeu : ' + s);
    for (const s of sources.filter((id) => briqueDe.get(id) === 'source.platine')) assert(atteindre([s], 'dj.fx'), nom + ' : platine sans dj.fx : ' + s);
  } else {
    for (const s of sources) assert(atteindre([s], 'fx.jeu'), nom + ' : source sans fx.jeu : ' + s);
  }
  for (let i = 1; i <= 8; i++) {
    assert(plan.liens.some(([de]) => de === 't' + i + '.fx'), nom + ' : tranche sans envoi fx : t' + i);
    assert(plan.liens.some(([de]) => de === 't' + i + '.envoi'), nom + ' : tranche sans envoi retours : t' + i);
  }
  return { sources: sources.length, noeuds: plan.noeuds.length, liens: plan.liens.length, types: sources.reduce((m, id) => { const b = briqueDe.get(id); m[b] = (m[b] || 0) + 1; return m; }, {}) };
}

const couvertureStandard = analyserCouverture(standard, 'standard');
const couvertureDJ = analyserCouverture(dj, 'dj');

// RT2/RT4/RT7 : moteur de graphe avec des briques factices qui comptent les connexions.
class NoeudFactice {
  constructor(nom) { this.nom = nom || ''; this.dest = []; this.failAsDest = false; }
  connect(d) { if (d && d.failAsDest) throw new Error('connexion simulée refusée'); if (!this.dest.includes(d)) this.dest.push(d); }
  disconnect(d) { this.dest = this.dest.filter((x) => x !== d); }
}
const portsParBrique = new Map();
for (const plan of [standard, dj]) for (const n of plan.noeuds) if (!portsParBrique.has(n.brique)) portsParBrique.set(n.brique, new Set(['out']));
for (const plan of [standard, dj]) for (const [de] of plan.liens) {
  const { id, port } = decouper(de);
  const b = plan.noeuds.find((n) => n.id === id).brique;
  portsParBrique.get(b).add(port);
}
let failNext = false;
function briqueFactice(id) {
  const src = id.startsWith('source.');
  const ports = [...portsParBrique.get(id)];
  return {
    id, famille: src ? 'source' : 'traitement', entree: src ? null : { canaux: 2 }, sorties: ports,
    creer() {
      const inst = { _libere: false, regler() {}, liberer() { this._libere = true; } };
      if (!src) inst.entree = new NoeudFactice(id + ':entree');
      inst.sorties = {};
      for (const p of ports) inst.sorties[p] = new NoeudFactice(id + ':' + p);
      if (!src && failNext) { failNext = false; inst.entree.failAsDest = true; }
      return inst;
    },
  };
}
TA.contrat = { obtenir: briqueFactice, valeursParDefaut() { return {}; } };
const moteur = new TA.Moteur({ currentTime: 0, sampleRate: 48000 }, { qualite: 'haute' });
const etapes = [];
const liensAttendus = (plan) => new Set(plan.liens.map(([de, vers]) => de + '→' + vers));
const liensReels = () => new Set(moteur.plan().liens.map((l) => l[0] + '→' + l[1]));
const verifierLiens = (attendu, nom) => assert.deepStrictEqual([...liensReels()].sort(), [...attendu].sort(), nom + ' : liens modifiés');
const verifierCompteurs = (attendu) => {
  const e = moteur.etat();
  assert.strictEqual(e.vivants, attendu.vivants);
  assert.strictEqual(e.crees, attendu.crees);
  assert.strictEqual(e.detruits, attendu.detruits);
  assert.strictEqual(e.remplacements, attendu.remplacements);
};

moteur.monter(standard);
const N = standard.noeuds.length, L = standard.liens.length;
const attendus0 = liensAttendus(standard);
verifierLiens(attendus0, 'montage');
verifierCompteurs({ vivants: N, crees: N, detruits: 0, remplacements: 0 });
etapes.push({ nom: 'montage', reel: moteur.plan(), etat: moteur.etat() });

const ancien1 = moteur.noeud('t1');
const neuf1 = moteur.remplacer('t1', 'traitement.tranche', { params: { level: 0.8 } });
assert.notStrictEqual(neuf1, ancien1);
assert.strictEqual(ancien1._libere, true);
verifierLiens(attendus0, 'remplacement 1');
verifierCompteurs({ vivants: N, crees: N + 1, detruits: 1, remplacements: 1 });
for (const l of moteur.liens) {
  if (l.vers.id === 't1') assert.strictEqual(l.audioVers, neuf1.entree);
  if (l.de.id === 't1') assert.strictEqual(l.audioDe, neuf1.sorties[l.de.port]);
}
etapes.push({ nom: 'remplacement 1', reel: moteur.plan(), etat: moteur.etat() });

const neuf2 = moteur.remplacer('t1', 'traitement.tranche', { params: { level: 0.7 } });
assert.notStrictEqual(neuf2, neuf1);
assert.strictEqual(neuf1._libere, true);
verifierLiens(attendus0, 'remplacement 2');
verifierCompteurs({ vivants: N, crees: N + 2, detruits: 2, remplacements: 2 });

const ancien2 = moteur.noeud('t2');
failNext = true;
let erreurRemplacement = null;
try { moteur.remplacer('t2', 'traitement.tranche', { params: { level: 0.6 } }); } catch (e) { erreurRemplacement = e; }
assert(erreurRemplacement && /remplacement annulé/.test(erreurRemplacement.message), 'un échec de branchement doit annuler le remplacement');
assert.strictEqual(moteur.noeud('t2'), ancien2);
assert.strictEqual(ancien2._libere, false);
verifierLiens(attendus0, 'rollback');
verifierCompteurs({ vivants: N, crees: N + 3, detruits: 3, remplacements: 2 });
etapes.push({ nom: 'rollback', reel: moteur.plan(), etat: moteur.etat() });

moteur.liberer();
const eFin = moteur.etat();
assert.strictEqual(eFin.vivants, 0);
assert.strictEqual(eFin.liens, 0);
assert.strictEqual(eFin.crees, N + 3);
assert.strictEqual(eFin.detruits, N + 3);
etapes.push({ nom: 'libération', reel: moteur.plan(), etat: moteur.etat() });

for (const f of ['sources/moteur-audio/12-traitements-tranche.js', 'sources/moteur-audio/16-bus-gain.js', 'sources/moteur-audio/17-bus-retours.js']) {
  assert(fs.readFileSync(path.join(ROOT, f), 'utf8').includes('lisser('), 'RT6 : lissage absent de ' + f);
}
const app = fs.readFileSync(path.join(ROOT, 'sources/moteur/04-contexte-audio.js'), 'utf8');
assert(app.includes('TA.plan') && app.includes('G.V[i].inp'), 'RT5 : le moteur principal ne route pas par le plan standard');

if (SORTIE) {
  const rapport = {
    plans: { standard: { noeuds: standard.noeuds.length, liens: standard.liens.length }, dj: { noeuds: dj.noeuds.length, liens: dj.liens.length } },
    couverture: { standard: couvertureStandard, dj: couvertureDJ },
    etapes,
  };
  fs.writeFileSync(path.resolve(SORTIE), JSON.stringify(rapport, null, 2) + '\n', 'utf8');
}

console.log('✓ routage : plans standard et DJ acycliques');
console.log('✓ couverture : standard ' + couvertureStandard.noeuds + ' nœuds / ' + couvertureStandard.liens + ' liens, DJ ' + couvertureDJ.noeuds + ' nœuds / ' + couvertureDJ.liens + ' liens');
console.log('✓ remplacement : ' + N + ' nœuds / ' + L + ' liens stables ; rollback et libération OK (' + eFin.detruits + ' nœuds détruits)');
console.log('✓ lissage : lisser() présent sur les tranches, le gain de bus et les retours');
