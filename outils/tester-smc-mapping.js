#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — pages SMC personnalisées (RÉGLAGES › MAPPING).
 * Charge pages.js et ui-mapping.js dans un contexte VM avec des sources simulées :
 *   - migration v1 → v2 (pages, anciennes affectations globales, nettoyage des vieilles maps MIDI) ;
 *   - application au démarrage (nom, vue) avant PAGES.init ;
 *   - couche NORMALE et couche SHIFT (boutons, molettes, faders, boutons du bas) ;
 *   - repli sur le comportement d'origine et « mode par défaut » non destructif.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const KEY = 'tambour5.mapping.v1';

function contexte(storeInit, midi) {
  const store = Object.assign({}, storeInit || {});
  const log = { fire: [], set: [], reset: [], emit: [] };
  const ST = {
    shift: 0, sel: 0, userMute: new Array(8).fill(0), solo: new Array(8).fill(0), arm: new Array(8).fill(0),
    flash: new Array(8).fill(0), rec: 0, recHold: 0, metro: { mode: 0 }, mixBank: 0, mpage: 'mix', page: 0,
    fxMode: false, seqPots: false, edGrid: 0, ledMode: 'notes', tab: 'pistes', clavSeq: 0, clavSeqPage: 0,
    kbPin: 0, listeners: [], pfxPage: 0, p4pads: 0, layer: 'mix'
  };
  const TB = {
    S: { pat: { t: [] }, midi: { mode: 0, target: 0 }, bpm: 120 }, playing: false,
    pfx: { on: new Array(16).fill(0), name: (k) => 'FX ' + (k + 1) }, commit() {}, save() {}
  };
  const ETAT = { kit: { v: [], pfxs: new Array(9).fill(0) }, abonner: () => () => {} };
  const STORE = {
    lireTexte: (k) => (k in store ? store[k] : null),
    ecrireTexte: (k, v) => { store[k] = String(v); return true; }
  };
  const params = {
    'lvl:0': 'T1 KICK · NIVEAU', 'lvl:1': 'T2 SNARE · NIVEAU', 'cut:0': 'T1 KICK · FILTRE', 'cut:1': 'T2 SNARE · FILTRE',
    'send:0': 'T1 KICK · ENVOI FX', 'send:1': 'T2 SNARE · ENVOI FX', 'p:0:pan': 'T1 KICK · PANO', 'p:1:pan': 'T2 SNARE · PANO',
    'fx:mst.vol': 'VOL. SORTIE', 'bpm': 'TEMPO', 'morph:0': 'MORPH A → B', 'pfxx:0': 'FX 1 · CRUSH'
  };
  const acts = {
    mute: 'SOURDINE', solo: 'SOLO', arm: 'ENREGISTREMENT', sel: 'CHOISIR LA PISTE', pg: 'PAGE', playstop: 'LECTURE / STOP',
    play: 'LECTURE', stop: 'STOP', rec: 'ENREGISTREMENT', recv: 'ENREGISTREMENT À LA VOLÉE', undo: 'ANNULER', redo: 'RÉTABLIR',
    metro: 'MÉTRONOME', trig: 'JOUER', trkfx: 'EFFETS DE LA PISTE', pfxs: 'ENVOI AUX EFFETS', pfx: 'EFFET DE JEU', reset: 'VALEUR PAR DÉFAUT'
  };
  const pgs = { mix: 'MIXEUR', edit: 'ÉDITION', clav: 'CLAVIER', fx: 'EFFETS', morph: 'MORPHING', reg: 'RÉGLAGES' };
  const state = {};
  for (const k of Object.keys(params)) state[k] = 0.5;
  function resolve(id) {
    if (!id || typeof id !== 'string') return null;
    if (params[id]) return { kind: 'p', key: id };
    const m = /^([a-z]+)(?::(.*))?$/.exec(id);
    if (!m || !acts[m[1]]) return null;
    return { kind: 'act', name: m[1], arg: m[2] };
  }
  const CTRL = {
    resolve, isAction: (id) => { const r = resolve(id); return !!r && r.kind === 'act'; },
    meta: (id) => (params[id] ? { type: 'lin', min: 0, max: 1, lbl: params[id] } : null),
    label: (id) => {
      const r = resolve(id); if (!r) return '—';
      if (r.kind === 'p') return params[id];
      if (r.name === 'pg') return 'PAGE ' + (pgs[r.arg] || r.arg);
      const base = acts[r.name] || r.name;
      return r.arg != null && /^\d+$/.test(r.arg) ? base + ' T' + (+r.arg + 1) : base;
    },
    get01: (id) => (id in state ? state[id] : 0),
    text: (id) => (params[id] ? Math.round(state[id] * 100) + ' %' : ''),
    set01: (id, x) => { state[id] = x; log.set.push([id, x]); },
    reset: (id) => { state[id] = 0; log.reset.push(id); },
    fire: (id, on) => {
      log.fire.push([id, on]);
      const r = resolve(id); if (!r || r.kind !== 'act' || on !== true) return;
      const n = r.arg != null && /^\d+$/.test(r.arg) ? +r.arg : null;
      if (r.name === 'mute' && n != null) ST.userMute[n] = ST.userMute[n] ? 0 : 1;
      else if (r.name === 'solo' && n != null) ST.solo[n] = ST.solo[n] ? 0 : 1;
      else if (r.name === 'arm' && n != null) ST.arm[n] = ST.arm[n] ? 0 : 1;
      else if (r.name === 'sel' && n != null) ST.sel = n;
      else if (r.name === 'pg') ST.mpage = r.arg;
    },
    emit: (what, id) => log.emit.push([what, id]),
    seqPotActive: () => false, saveSoon() {}, saveUI() {}, loadUI() {}
  };
  const ctx = vm.createContext({
    console, performance: { now: () => Date.now() }, setTimeout: () => 0, clearTimeout() {},
    ST, TB, TBX: { clamp: (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)) }, CTRL,
    UI: { toast() {}, show() {}, kitRev: 0 }, ETAT, STORE, MIDI: midi,
    PARAMS: { pages: () => [{ n: 'X', k: [] }], note: (n) => String(n), FXPAGES: [], trackFxPages: () => [] },
    MACRO: { name: () => 'MACRO' }, MORPH: {}, KEYS: {}, PFXC: {}, MODES: {}
  });
  for (const f of ['interface/pages.js', 'interface/ui-mapping.js']) vm.runInContext(lire(f), ctx, { filename: f });
  return { ctx, PAGES: vm.runInContext('PAGES', ctx), MAPPING: vm.runInContext('MAPPING', ctx), ST, store, log };
}

/* ---------------------------------------------------------------------------
 * 1. Mapping v2 : nom/vue appliqués au boot, couches NORMALE et SHIFT
 * ------------------------------------------------------------------------- */
const v2 = {
  format: 'tambour5-smc-mapping', version: 2, actif: true,
  pages: {
    mix: {
      nom: 'MON MIX',
      normal: {
        btn_M_1: { cible: 'solo:0' }, btn_S_1: { cible: 'lvl:0' }, btn_S_2: { cible: '-' },
        push_1: { cible: 'undo' }, fader_1: { cible: 'cut:0' }, knob_1: { cible: 'send:0' },
        tr_ff: { cible: 'pg:clav' }, tr_play: { cible: 'metro' }
      },
      shift: {
        btn_M_2: { cible: 'solo:1' }, push_1: { cible: 'solo:0' },
        fader_1: { cible: 'send:1' }, knob_1: { cible: 'p:0:pan' },
        tr_mode: { cible: 'undo' }, tr_play: { cible: 'undo' }
      }
    },
    edit: { vue: 'clavier' }
  }
};
const c = contexte({ [KEY]: JSON.stringify(v2) });
c.MAPPING.boot();
assert.strictEqual(c.PAGES.D.mix.n, 'MON MIX', 'le nom de page personnalisé doit être appliqué au boot');
assert.strictEqual(c.PAGES.D.edit.sc, 'clavier', 'la vue de page personnalisée doit être appliquée au boot');
assert.strictEqual(c.PAGES.name('edit'), 'ÉDITION', 'une page sans nom perso garde son nom d’origine');

/* descriptions des affectations d'origine (ce que MAPPING affiche comme « PAR DÉFAUT ») */
assert.strictEqual(c.PAGES.defaultLabel('mix', 'btn_M_1', 'normal'), 'SOURDINE T1');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'btn_M_1', 'shift'), null, 'pas de SHIFT d’origine sur les boutons de tranche hors CLAVIER');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'tr_ff', 'normal'), 'ÉCRAN MIXEUR');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'tr_ff', 'shift'), 'SOLO T2', 'flèche ⏩ + SHIFT = rangée S, piste 2');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'tr_ri', 'normal'), 'SHIFT (DÉCLENCHEUR FIXE)');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'push_1', 'normal'), 'REMETTRE LA VALEUR PAR DÉFAUT');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'tr_play', 'normal'), 'LECTURE / STOP');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'fader_1', 'normal'), 'T1 KICK · NIVEAU');
assert.strictEqual(c.PAGES.defaultLabel('mix', 'knob_1', 'normal'), 'T1 KICK · FILTRE');
/* les rangées sans cible MIDI montrent leur vraie fonction (ÉDITION / RÉGLAGES / MORPHING) */
assert.strictEqual(c.PAGES.defaultLabel('edit', 'btn_S_1', 'normal'), 'SON');
assert.strictEqual(c.PAGES.defaultLabel('edit', 'btn_S_2', 'normal'), 'FX PISTE');
assert.strictEqual(c.PAGES.defaultLabel('reg', 'btn_S_1', 'normal'), 'SAUV 9');
assert.strictEqual(c.PAGES.defaultLabel('reg', 'btn_SEL_1', 'normal'), 'MÉTRO');
assert.strictEqual(c.PAGES.defaultLabel('reg', 'btn_M_1', 'normal'), 'SAUV 1');
assert.strictEqual(c.PAGES.defaultLabel('reg', 'btn_R_1', 'normal'), 'SON · T1');
assert.strictEqual(c.PAGES.defaultLabel('morph', 'btn_M_1', 'normal'), 'A⇄B · T1');
assert.strictEqual(c.PAGES.defaultLabel('edit', 'tr_mode', 'shift'), 'SON', 'SHIFT+⏪ en ÉDITION = fonction SON de la rangée S');
assert.strictEqual(c.PAGES.defaultLabel('reg', 'tr_ff', 'shift'), 'SAUV 10', 'SHIFT+⏩ en RÉGLAGES = rangée S (SAUV 10)');
assert.strictEqual(c.PAGES.defaultLabel('morph', 'tr_mode', 'shift'), 'B ? · T1');
assert.strictEqual(c.PAGES.defaultLabel('fx', 'tr_ff', 'shift'), 'SOURDINE T2');
assert.strictEqual(c.PAGES.defaultLabel('clav', 'btn_S_1', 'shift'), 'SÉQUENCEUR 32 PAS');
c.ST.clavSeq = 1; c.ST.clavSeqPage = 0;
assert.strictEqual(c.PAGES.defaultLabel('clav', 'btn_M_1', 'shift'), 'CLAVIER 32 NOTES');
assert.strictEqual(c.PAGES.defaultLabel('clav', 'btn_S_1', 'shift'), 'SÉQ. 32 PAS · PAGE 33–64');
c.ST.clavSeq = 0;

/* la liste et la façade voient l'affectation actuelle */
const I = c.PAGES.info('mix');
assert.ok(I.rows[0][1].startsWith('PERSO · '), 'la rangée M doit montrer l’affectation perso');
assert.ok(I.rows[0][1].includes('SOLO T1'));
assert.ok(I.v.includes('T1 KICK · ENVOI FX'), 'le résumé des molettes montre la cible perso');
assert.ok(I.f.includes('T1 KICK · FILTRE'), 'le résumé des faders montre la cible perso');
assert.strictEqual(c.PAGES.label('mix', 'M', 0), 'SOLO T1');
assert.strictEqual(c.PAGES.vlabel('mix', 0), 'T1 KICK · ENVOI FX');
/* en SHIFT, l'info de page montre la couche SHIFT (onglets et ligne d'aide) */
c.ST.shift = 1;
const Is = c.PAGES.info('mix');
assert.ok(Is.rows[0][1].includes('SOLO T2'), 'info SHIFT : la rangée M montre SOLO T2');
assert.ok(Is.v.includes('PANO'), 'info SHIFT : les molettes montrent la cible SHIFT');
assert.ok(Is.f.includes('ENVOI FX'), 'info SHIFT : les faders montrent la cible SHIFT');
c.ST.shift = 0;

/* boutons de tranche : couche NORMALE puis SHIFT */
c.PAGES.button('mix', 16, true, 'dk');   // M T1 → solo:0
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:0', true]);
c.PAGES.button('mix', 16, false, 'dk');
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:0', false], 'le relâchement doit suivre la cible prise à l’appui');
assert.strictEqual(c.PAGES.leds('mix', 'dk')[16], true, 'le voyant M1 suit l’état de SOLO T1');
c.PAGES.button('mix', 17, true, 'dk');   // M T2 sans perso → SOURDINE T2 d'origine
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['mute:1', undefined]);
c.PAGES.button('mix', 17, false, 'dk');
c.ST.shift = 1;
c.PAGES.button('mix', 17, true, 'dk');   // SHIFT + M T2 → solo:1
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:1', true]);
c.PAGES.button('mix', 17, false, 'dk');
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:1', false]);
c.PAGES.button('mix', 16, true, 'dk');   // SHIFT + M T1 sans SHIFT perso → garde l'affectation NORMALE (solo:0)
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:0', true]);
c.PAGES.button('mix', 16, false, 'dk');
c.ST.shift = 0;

/* molettes et faders : cibles perso, et couche SHIFT */
assert.strictEqual(c.PAGES.vpot('mix', 0, 1), 'send:0');
assert.strictEqual(c.PAGES.faderId('mix', 0), 'cut:0');
assert.strictEqual(c.PAGES.vpotInfo('mix', 0).id, 'send:0');
c.ST.shift = 1;
assert.strictEqual(c.PAGES.vpot('mix', 0, 1), 'p:0:pan');
assert.strictEqual(c.PAGES.faderId('mix', 0), 'send:1');
assert.strictEqual(c.PAGES.vpotInfo('mix', 0).id, 'p:0:pan');
assert.strictEqual(c.PAGES.vlabel('mix', 0), 'T1 KICK · PANO');
c.ST.shift = 0;
assert.strictEqual(c.PAGES.faderId('mix', 1), 'lvl:1', 'un fader non réaffecté garde sa cible d’origine');
assert.strictEqual(c.PAGES.vpot('mix', 1, 1), 'cut:1', 'une molette non réaffectée garde sa cible d’origine');

/* priorité : le mapping perso est reconnu avant les maps MIDI apprises */
assert.strictEqual(c.PAGES.customHandles({ type: 'note', ch: 1, num: 16, on: true }, 'mix', null), true);
assert.strictEqual(c.PAGES.customHandles({ type: 'note', ch: 1, num: 17, on: true }, 'mix', null), false);
assert.strictEqual(c.PAGES.customHandles({ type: 'cc', ch: 1, num: 16, on: true }, 'mix', null), true);
assert.strictEqual(c.PAGES.customHandles({ type: 'pb', ch: 1, num: 0 }, 'mix', null), true);
assert.strictEqual(c.PAGES.customHandles({ type: 'cc', ch: 1, num: 17, on: true }, 'mix', null), false);
assert.strictEqual(c.PAGES.customHandles({ type: 'note', ch: 1, num: 32, on: true }, 'mix', null), true, 'appui de molette perso');

/* bouton mappé sur un réglage continu : bascule min / max ; « AUCUN » ne fait rien */
c.PAGES.button('mix', 8, true, 'dk');   // S T1 → lvl:0 (0,5 → 1)
assert.deepStrictEqual(c.log.set[c.log.set.length - 1], ['lvl:0', 1]);
c.PAGES.button('mix', 8, false, 'dk');
c.PAGES.button('mix', 8, true, 'dk');   // 1 → 0
assert.deepStrictEqual(c.log.set[c.log.set.length - 1], ['lvl:0', 0]);
c.PAGES.button('mix', 8, false, 'dk');
const nFire = c.log.fire.length;
c.PAGES.button('mix', 9, true, 'dk');   // S T2 → AUCUN
c.PAGES.button('mix', 9, false, 'dk');
assert.strictEqual(c.log.fire.length, nFire, 'AUCUN ne déclenche aucune action');
assert.strictEqual(c.PAGES.label('mix', 'S', 1), 'AUCUN');
assert.strictEqual(c.PAGES.customHandles({ type: 'note', ch: 1, num: 9, on: true }, 'mix', null), true);

/* appui de molette : action NORMAL, puis action SHIFT */
c.PAGES.push('mix', 0, true);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['undo', true]);
c.PAGES.push('mix', 0, false);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['undo', false]);
c.ST.shift = 1;
c.PAGES.push('mix', 0, true);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:0', true]);
c.PAGES.push('mix', 0, false);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['solo:0', false]);
c.ST.shift = 0;

/* boutons du bas : NORMAL, SHIFT, et repli sur le raccourci SHIFT d'origine */
c.PAGES.customNav('mix', 'ff', true);    // NORMAL : pg:clav
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['pg:clav', true]);
c.PAGES.customNav('mix', 'ff', false);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['pg:clav', false]);
c.ST.shift = 1;
assert.strictEqual(c.PAGES.customNav('mix', 'ff', true), false, 'SHIFT+⏩ sans perso SHIFT : le raccourci rangée S d’origine reprend la main');
assert.strictEqual(c.PAGES.customHandles({ type: 'note', ch: 1, num: 92, on: true }, 'mix', 'ff'), false);
c.PAGES.customNav('mix', 'mode', true);  // SHIFT+⏪ : perso → undo
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['undo', true]);
c.PAGES.customNav('mix', 'mode', false);
c.ST.shift = 0;
/* boutons du bas transport : NORMAL puis SHIFT */
c.PAGES.customNav('mix', 'play', true);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['metro', true]);
c.PAGES.customNav('mix', 'play', false);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['metro', false]);
c.ST.shift = 1;
c.PAGES.customNav('mix', 'play', true);
assert.deepStrictEqual(c.log.fire[c.log.fire.length - 1], ['undo', true]);
c.PAGES.customNav('mix', 'play', false);
c.ST.shift = 0;
assert.strictEqual(c.PAGES.customNav('mix', 'ri', true), false, '▶ reste le déclencheur SHIFT fixe');
assert.strictEqual(c.PAGES.customHandles({ type: 'note', ch: 1, num: 99, on: true }, 'mix', 'ri'), false);

/* ---------------------------------------------------------------------------
 * 2. Mode par défaut non destructif : les pages d'origine reprennent la main
 * ------------------------------------------------------------------------- */
const c2 = contexte({ [KEY]: JSON.stringify(Object.assign({}, v2, { actif: false })) });
c2.MAPPING.boot();
assert.strictEqual(c2.PAGES.D.mix.n, 'MIXEUR');
assert.strictEqual(c2.PAGES.D.edit.sc, 'pistes');
assert.strictEqual(c2.MAPPING.override('mix', 'btn_M_1', 'normal'), null);
assert.strictEqual(c2.MAPPING.pageCustom('mix'), false);
c2.PAGES.button('mix', 16, true, 'dk');
assert.deepStrictEqual(c2.log.fire[c2.log.fire.length - 1], ['mute:0', undefined], 'mode par défaut : M1 redevient SOURDINE T1');
assert.strictEqual(c2.PAGES.faderId('mix', 0), 'lvl:0');
assert.strictEqual(c2.PAGES.vpot('mix', 0, 1), 'cut:0');
assert.strictEqual(c2.PAGES.customHandles({ type: 'note', ch: 1, num: 16, on: true }, 'mix', null), false);
/* les données perso sont toujours là (pour repasser en MAPPING PERSO) */
assert.ok(JSON.parse(c2.store[KEY]).pages.mix.normal.btn_M_1);

/* ---------------------------------------------------------------------------
 * 3. Migration v1 → v2 et nettoyage des anciennes maps créées par MAPPING v1
 * ------------------------------------------------------------------------- */
const v1 = {
  format: 'tambour5-smc-mapping', version: 1,
  pages: { mix: { vue: 'pistes' }, edit: { vue: 'clavier' } },
  controls: {
    tr_rew: { type: 'note', ch: 1, num: 91, nom: '⏪', cible: 'pg:mix' },
    tr_ff: { type: 'pc', ch: 1, num: 92, nom: '⏩CLK', cible: 'pg:clav' },
    btn_M_1: { type: 'note', ch: 1, num: 16, cible: 'solo:0' }
  }
};
const maps = [
  { port: 'SMC-Mixer', type: 'note', ch: 1, num: 91, target: 'pg:mix', min: 0, max: 1, mode: 'toggle', builtin: false },
  { port: 'SMC-Mixer', type: 'pc', ch: 1, num: 92, target: 'pg:clav', min: 0, max: 1, mode: 'toggle', builtin: false },
  { port: 'SMC-Mixer', type: 'note', ch: 1, num: 92, target: 'pg:clav', min: 0, max: 1, mode: 'toggle', builtin: false },
  { port: 'SMC-Mixer', type: 'note', ch: 1, num: 16, target: 'solo:0', min: 0, max: 1, mode: 'toggle', builtin: false },
  { port: 'SMC-Mixer', type: 'note', ch: 1, num: 16, target: 'undo', min: 0, max: 1, mode: 'toggle', builtin: false },
  { port: 'SMC-Mixer', type: 'cc', ch: 1, num: 74, target: 'cut:sel', min: 0, max: 1, mode: 'abs', builtin: false },
  { port: 'SMC-Mixer', type: 'note', ch: 1, num: 20, target: 'mute:4', min: 0, max: 1, mode: 'toggle', builtin: false, page: 'mix' }
];
const midi = { exportMaps: () => maps.map((m) => Object.assign({}, m)), importMaps: (a) => { maps.length = 0; maps.push(...a); } };
const c3 = contexte({ [KEY]: JSON.stringify(v1) }, midi);
c3.MAPPING.boot();
assert.strictEqual(c3.PAGES.D.edit.sc, 'clavier', 'la vue v1 est conservée');
assert.strictEqual(c3.MAPPING.override('mix', 'tr_mode', 'normal').cible, 'pg:mix', 'tr_rew devient MODE (⏪)');
assert.strictEqual(c3.MAPPING.override('edit', 'tr_ff', 'normal').cible, 'pg:clav', 'l’ancienne affectation globale vaut sur toutes les pages');
assert.strictEqual(c3.MAPPING.override('mix', 'btn_M_1', 'normal').cible, 'solo:0');
assert.strictEqual(c3.MAPPING.override('mix', 'tr_ri', 'normal'), null, 'tr_right (▶) reste fixe et n’est pas migré');
const restants = maps.map((m) => m.target + '|' + m.type + '|' + m.num + '|' + (m.page || ''));
assert.ok(!restants.includes('pg:mix|note|91|'));
assert.ok(!restants.includes('pg:clav|pc|92|'));
assert.ok(!restants.includes('pg:clav|note|92|'), 'la map note 92 laissée par un ancien essai est retirée');
assert.ok(!restants.includes('solo:0|note|16|'));
assert.ok(restants.includes('undo|note|16|'), 'une affectation MIDI d’une autre cible est conservée');
assert.ok(restants.includes('cut:sel|cc|74|'), 'une affectation MIDI sans rapport est conservée');
assert.ok(restants.includes('mute:4|note|20|mix'), 'une affectation limitée à une page est conservée');
const saved = JSON.parse(c3.store[KEY]);
assert.strictEqual(saved.version, 2, 'les données migrées sont réécrites en v2');
assert.ok(saved.pages.mix.normal.tr_mode && saved.pages.mix.normal.tr_ff);
assert.strictEqual(saved.controls, undefined, 'les anciennes affectations globales ne sont plus stockées à part');

/* ---------------------------------------------------------------------------
 * 4. Repli : sans mapping, tout se comporte comme avant
 * ------------------------------------------------------------------------- */
const c4 = contexte({});
c4.MAPPING.boot();
assert.strictEqual(c4.PAGES.D.mix.n, 'MIXEUR');
assert.strictEqual(c4.MAPPING.override('mix', 'btn_M_1', 'normal'), null);
assert.strictEqual(c4.PAGES.button('mix', 16, true, 'dk'), undefined);
assert.deepStrictEqual(c4.log.fire[c4.log.fire.length - 1], ['mute:0', undefined]);
assert.strictEqual(c4.PAGES.info('mix').rows[0][1], 'SOURDINE');
assert.strictEqual(c4.PAGES.customHandles({ type: 'note', ch: 1, num: 16, on: true }, 'mix', null), false);

/* ---------------------------------------------------------------------------
 * 5. Page ouverte au démarrage (DÉMARRAGE = PAGE ENREGISTRÉE / PAGE DU RÔLE)
 * ------------------------------------------------------------------------- */
const c5 = contexte({ [KEY]: JSON.stringify(Object.assign({}, v2, { boot: true, bootPage: 'edit' })) });
c5.MAPPING.boot();
c5.MAPPING.afterBoot();
assert.strictEqual(c5.ST.mpage, 'edit', 'DÉMARRAGE = PAGE ENREGISTRÉE : la page enregistrée est ouverte après le rôle');
const c6 = contexte({ [KEY]: JSON.stringify(Object.assign({}, v2, { boot: false, bootPage: 'edit' })) });
c6.MAPPING.boot();
c6.MAPPING.afterBoot();
assert.strictEqual(c6.ST.mpage, 'mix', 'DÉMARRAGE = PAGE DU RÔLE : la page de départ du rôle reste active');

console.log('✓ tests mapping SMC : migration, boot, couches NORMAL/SHIFT, mode par défaut et repli');
