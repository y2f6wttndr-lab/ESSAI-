#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — tests du BRANCHEMENT DVS (interface/dvs-branchement.js).
 *
 * Sans iPad ni Chrome réels :
 *  - platine USB branchée → « CONTRÔLEUR DVS RECONNU — VOULEZ-VOUS L’ACTIVER ? » avec OUI / NON ;
 *  - OUI : passage de la platine en source VINYLE (1), écran DJ montré, entrée USB demandée ;
 *  - NON : rien ne change, aucune nouvelle question tant que la platine reste branchée ;
 *  - débranchée puis rebranchée : la question revient ;
 *  - détection Chrome (navigator.mediaDevices) : noms USB, et repli sur l’entrée audio apparue avant l’autorisation micro ;
 *  - au branchement, la question ne coupe pas le son (UI.pop reçoit sansSilence).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SOURCE = lire('interface/dvs-branchement.js');

function texteDes(n, out) {
  if (typeof n === 'string') { out.push(n); return out; }
  if (n && typeof n === 'object') {
    for (const k of n.kids || []) texteDes(k, out);
    for (const k of n.body && n.body.kids || []) texteDes(k, out);
  }
  return out;
}

function bouton(p, label) {
  const pile = [p.body];
  while (pile.length) {
    const n = pile.pop();
    if (!n || typeof n !== 'object') continue;
    if (n.pbtn === label) return n;
    for (const k of n.kids || []) pile.push(k);
  }
  return null;
}

/** Un monde JS pour le module : UI et TB factices, sans DOM réel. */
function monde(opt = {}) {
  let srcs = (opt.srcs || [0, 0]).slice();
  const appels = { src: [], usb: [], input: 0 };
  const ui = { pops: 0, last: null, closed: 0, shown: [] };
  const rep = { actuel: opt.reponse || { ok: true, ch: 2, label: 'USB AUDIO CODEC · NATIF' } };
  const TB = { dj: {
    on: opt.on !== false,
    deck: (k) => ({ get src() { return srcs[k]; } }),
    src: (k, v) => { appels.src.push([k, v]); srcs[k] = v; },
    setUsbOut: (v) => { appels.usb.push(!!v); },
    autoInput: () => { appels.input++; return Promise.resolve(rep.actuel); },
  } };
  const UI = {
    app: {},
    h(tag, attrs, ...kids) { return { tag, attrs: attrs || {}, kids }; },
    pbtn(label, fn) { return { pbtn: label, fn }; },
    pop(anchor, build, o) {
      const body = { kids: [], append(...x) { this.kids.push(...x); } };
      build(body);
      const p = { isConnected: true, body, onClose: o && o.onClose, opts: o || {} };
      ui.pops++; ui.last = p;
      return p;
    },
    closePop() {
      ui.closed++;
      const p = ui.last;
      if (p && p.isConnected) { p.isConnected = false; if (typeof p.onClose === 'function') p.onClose(); }
    },
    show(t) { ui.shown.push(t); },
  };
  const document = { getElementById: () => null, querySelector: () => null };
  const ctx = vm.createContext({ UI, TB, document, console, setTimeout, clearTimeout });
  vm.runInContext(SOURCE, ctx, { filename: 'interface/dvs-branchement.js' });
  const DVSB = vm.runInContext('DVSB', ctx);
  return { DVSB, UI, TB, ui, appels, rep, document, srcs: () => srcs, setSrcs: (s) => { srcs = s.slice(); } };
}

function verifier(nom, fn) { try { fn(); console.log('OK    ' + nom); } catch (e) { console.error('ÉCHEC ' + nom + ' : ' + e.message); process.exitCode = 1; } }
async function attendre() { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); }

(async () => {
  /* ---------- 1. prédicat Chrome : ce qui est une entrée USB de platine et ce qui ne l’est pas ---------- */
  {
    const { DVSB } = monde();
    verifier('Chrome : « Microphone (USB Audio CODEC) » est une entrée DVS', () => { if (!DVSB.candidat({ label: 'Microphone (USB Audio CODEC)' })) throw new Error('refusé'); });
    verifier('Chrome : « Microphone (2- USB Audio CODEC ) » est une entrée DVS', () => { if (!DVSB.candidat({ label: 'Microphone (2- USB Audio CODEC )' })) throw new Error('refusé'); });
    verifier('Chrome : « USB Audio Device » est une entrée DVS', () => { if (!DVSB.candidat({ label: 'USB Audio Device' })) throw new Error('refusé'); });
    verifier('Chrome : micro interne Realtek ignoré', () => { if (DVSB.candidat({ label: 'Microphone Array (Realtek High Definition Audio)' })) throw new Error('accepté'); });
    verifier('Chrome : casque USB ignoré', () => { if (DVSB.candidat({ label: 'Casque (USB Audio CODEC)' })) throw new Error('accepté'); });
    verifier('Chrome : libellé vide / générique ignoré', () => { if (DVSB.candidat({ label: '' }) || DVSB.candidat({ label: 'Entrée audio' })) throw new Error('accepté'); });
  }

  /* ---------- 2. branchement → question ; NON ; pas de nouvelle question sans débranchement ---------- */
  {
    const m = monde();
    m.DVSB.presence(true);
    verifier('platine branchée : une seule question s’affiche', () => { if (m.ui.pops !== 1) throw new Error('pops=' + m.ui.pops); });
    const p = m.ui.last;
    const tx = texteDes(p.body, []).join(' | ');
    verifier('message exact : CONTRÔLEUR DVS RECONNU', () => { if (!tx.includes('CONTRÔLEUR DVS RECONNU')) throw new Error(tx.slice(0, 200)); });
    verifier('message exact : VOULEZ-VOUS L’ACTIVER ?', () => { if (!tx.includes('VOULEZ-VOUS L’ACTIVER ?')) throw new Error(tx.slice(0, 200)); });
    verifier('deux boutons OUI et NON présents', () => { if (!bouton(p, 'OUI') || !bouton(p, 'NON')) throw new Error('bouton absent'); });
    verifier('la question ne coupe pas le son (sansSilence)', () => { if (!p.opts.sansSilence) throw new Error('sansSilence absent'); });

    m.DVSB.presence(true);
    verifier('même platine encore branchée : pas de seconde question', () => { if (m.ui.pops !== 1) throw new Error('pops=' + m.ui.pops); });

    bouton(p, 'NON').fn();
    verifier('NON : la boîte se ferme', () => { if (m.ui.last.isConnected) throw new Error('encore ouverte'); });
    verifier('NON : aucune source changée, entrée non ouverte', () => { if (m.appels.src.length || m.appels.input || m.ui.shown.length) throw new Error(JSON.stringify(m.appels)); });
    m.DVSB.presence(true);
    verifier('NON : pas de nouvelle question tant que la platine reste branchée', () => { if (m.ui.pops !== 1) throw new Error('pops=' + m.ui.pops); });

    m.DVSB.presence(false);
    verifier('débranchement : état USB à faux', () => { if (m.DVSB.etat !== false) throw new Error('etat=' + m.DVSB.etat); });
    m.DVSB.presence(true);
    verifier('rebranchement : la question revient', () => { if (m.ui.pops !== 2) throw new Error('pops=' + m.ui.pops); });
  }

  /* ---------- 3. OUI : la platine A passe en VINYLE, l’écran DJ s’affiche, l’entrée s’ouvre ---------- */
  {
    const m = monde({ srcs: [0, 0] });
    m.DVSB.presence(true);
    bouton(m.ui.last, 'OUI').fn();
    await attendre();
    verifier('OUI : platine A mise en source VINYLE (src = 1)', () => { if (!m.appels.src.some(([k, v]) => k === 0 && v === 1)) throw new Error(JSON.stringify(m.appels.src)); });
    verifier('OUI : écran DJ affiché', () => { if (m.ui.shown[0] !== 'dj') throw new Error(JSON.stringify(m.ui.shown)); });
    verifier('OUI : entrée USB demandée', () => { if (m.appels.input !== 1) throw new Error('input=' + m.appels.input); });
    verifier('OUI : usbOut signalé au moteur (session play-and-record)', () => { if (m.appels.usb[0] !== true) throw new Error(JSON.stringify(m.appels.usb)); });
    verifier('OUI : la source est bien restée VINYLE', () => { if (m.srcs()[0] !== 1) throw new Error('src=' + m.srcs()[0]); });
    verifier('OUI réussi : aucune boîte d’erreur', () => { if (m.ui.pops !== 1) throw new Error('pops=' + m.ui.pops); });
  }

  /* ---------- 4. OUI alors qu’une platine est déjà en mode vinyle : on ne change pas sa source ---------- */
  {
    const m = monde({ srcs: [0, 4] });
    m.DVSB.presence(true);
    bouton(m.ui.last, 'OUI').fn();
    await attendre();
    verifier('déjà TAMBOUR VINYLE sur B : aucune source modifiée', () => { if (m.appels.src.length) throw new Error(JSON.stringify(m.appels.src)); });
    verifier('déjà en vinyle : écran DJ montré et entrée demandée', () => { if (m.ui.shown[0] !== 'dj' || m.appels.input !== 1) throw new Error('rien fait'); });
    verifier('déjà en vinyle : source B toujours TAMBOUR VINYLE', () => { if (m.srcs()[1] !== 4) throw new Error('src=' + m.srcs()[1]); });
  }

  /* ---------- 5. choix de la platine : une platine libre (MORCEAU) plutôt qu’une platine en TAMBOUR EN DIRECT ---------- */
  {
    const m = monde({ srcs: [3, 0] });
    m.DVSB.presence(true);
    bouton(m.ui.last, 'OUI').fn();
    await attendre();
    verifier('platine A en TAMBOUR EN DIRECT : c’est la platine B (MORCEAU) qui passe en VINYLE', () => { if (!m.appels.src.some(([k, v]) => k === 1 && v === 1)) throw new Error(JSON.stringify(m.appels.src)); });
  }

  /* ---------- 6. échec d’ouverture de l’entrée : une boîte d’erreur est montrée ---------- */
  {
    const m = monde({ srcs: [0, 0], reponse: { ok: false, err: 'PLATINE USB NON TROUVÉE' } });
    m.DVSB.presence(true);
    bouton(m.ui.last, 'OUI').fn();
    await attendre();
    const tx = m.ui.last ? texteDes(m.ui.last.body, []).join(' | ') : '';
    verifier('échec : boîte MODE VINYLE NON ACTIVÉ avec le motif', () => { if (!tx.includes('MODE VINYLE NON ACTIVÉ') || !tx.includes('PLATINE USB NON TROUVÉE')) throw new Error(tx.slice(0, 200)); });
    verifier('échec : usbOut relâché → la session revient en playback, le micro ne reste pas actif', () => { if (m.appels.usb[m.appels.usb.length - 1] !== false) throw new Error(JSON.stringify(m.appels.usb)); });
  }

  /* ---------- 6 bis. iPadOS 26 : échec → CHOISIR L’ENTRÉE USB (sélecteur système) → nouvelle tentative ---------- */
  {
    const m = monde({ srcs: [0, 0], reponse: { ok: false, err: 'ENTRÉE USB NON SÉLECTIONNÉE : LE MICRO DE L’IPAD EST RESTÉ ACTIF' } });
    let choix = 0;
    let route = { entreeUsbActive: false, inputs: [{ type: 'AVAudioSessionPortBuiltInMic' }] };
    const nat = {
      usbState: async () => ({ on: true }),
      addListener: () => {},
      choisirEntree: async () => { choix++; return { ok: true }; },
      audioRoute: async () => route,
    };
    m.DVSB.brancher(nat);
    await attendre(); await attendre();
    verifier('iPad : usbState → question CONTRÔLEUR DVS RECONNU', () => { if (m.ui.pops !== 1) throw new Error('pops=' + m.ui.pops); });
    bouton(m.ui.last, 'OUI').fn();
    await attendre();
    const pop = m.ui.last;
    const tx = pop ? texteDes(pop.body, []).join(' | ') : '';
    verifier('iPad : échec entrée USB → boîte MODE VINYLE NON ACTIVÉ', () => { if (!tx.includes('MODE VINYLE NON ACTIVÉ')) throw new Error(tx.slice(0, 200)); });
    const ch = bouton(pop, 'CHOISIR L’ENTRÉE USB');
    verifier('iPadOS 26 : bouton CHOISIR L’ENTRÉE USB proposé quand le natif sait présenter le sélecteur', () => { if (!ch) throw new Error('bouton absent'); });
    m.rep.actuel = { ok: true, ch: 2, label: 'USB AUDIO CODEC · NATIF' };
    route = { entreeUsbActive: true, inputs: [{ type: 'AVAudioSessionPortUSBAudio' }] };
    if (ch) ch.fn();
    await new Promise((r) => setTimeout(r, 560));
    await attendre(); await attendre();
    verifier('iPadOS 26 : le sélecteur système est présenté', () => { if (choix !== 1) throw new Error('choix=' + choix); });
    verifier('iPadOS 26 : après choix de l’USB, l’entrée est rouverte', () => { if (m.appels.input !== 2) throw new Error('input=' + m.appels.input); });
    verifier('iPadOS 26 : la boîte d’erreur est refermée après succès', () => { if (m.ui.last && m.ui.last.isConnected) throw new Error('encore ouverte'); });
    verifier('iPadOS 26 : réessai avec les mêmes sources (VINYLE sur A)', () => { if (m.appels.src.length !== 1 || m.appels.src[0][1] !== 1) throw new Error(JSON.stringify(m.appels.src)); });
  }

  /* ---------- 6 ter. iPad : l’accès microphone est exigé pour toute entrée audio, USB comprise ---------- */
  {
    const m = monde({ srcs: [0, 0] });
    let demande = 0;
    const nat = {
      usbState: async () => ({ on: true }),
      addListener: () => {},
      permissionMicro: async () => ({ etat: 'undetermined' }),
      demanderPermissionMicro: async () => { demande++; return { etat: 'denied' }; },
    };
    m.DVSB.brancher(nat);
    await attendre(); await attendre();
    bouton(m.ui.last, 'OUI').fn();
    await attendre(); await attendre();
    verifier('iPad : permission indéterminée → la demande système est faite après OUI', () => { if (demande !== 1) throw new Error('demandes=' + demande); });
    verifier('iPad : permission refusée → aucune entrée ni source ouverte', () => { if (m.appels.input !== 0 || m.appels.src.length) throw new Error(JSON.stringify(m.appels)); });
    const tx = m.ui.last ? texteDes(m.ui.last.body, []).join(' | ') : '';
    verifier('iPad : permission refusée → message RÉGLAGES → MICROPHONE → TAMBOUR', () => { if (!tx.includes('AUTORISEZ LE MICROPHONE POUR TAMBOUR') || !tx.includes('MICROPHONE → TAMBOUR')) throw new Error(tx.slice(0, 200)); });
  }

  /* ---------- 7. Chrome : devicechange + enumerateDevices (noms visibles) ---------- */
  {
    let devices = [
      { kind: 'audioinput', label: 'Microphone Array (Realtek High Definition Audio)' },
      { kind: 'audiooutput', label: 'Haut-parleurs (Realtek High Definition Audio)' },
    ];
    let surChange = null;
    const md = {
      enumerateDevices: async () => devices.slice(),
      addEventListener: (nom, fn) => { if (nom === 'devicechange') surChange = fn; },
    };
    const ui = { pops: 0, last: null };
    const TB = { dj: { on: true, deck: (k) => ({ src: 0 }), src() {}, setUsbOut() {}, autoInput: async () => ({ ok: true }) } };
    const UI = {
      app: {},
      h(tag, attrs, ...kids) { return { tag, attrs: attrs || {}, kids }; },
      pbtn(label, fn) { return { pbtn: label, fn }; },
      pop(anchor, build, o) { const body = { kids: [], append(...x) { this.kids.push(...x); } }; build(body); ui.pops++; ui.last = { isConnected: true, body, onClose: o && o.onClose }; return ui.last; },
      closePop() { ui.closed = 1; if (ui.last) { ui.last.isConnected = false; if (ui.last.onClose) ui.last.onClose(); } },
      show() {},
    };
    const ctx = vm.createContext({ UI, TB, document: { getElementById: () => null, querySelector: () => null },
      navigator: { mediaDevices: md }, console, setTimeout, clearTimeout, setInterval: () => 1 });
    vm.runInContext(SOURCE, ctx, { filename: 'interface/dvs-branchement.js' });
    const DVSB = vm.runInContext('DVSB', ctx);

    DVSB.brancher(null);
    await attendre();
    verifier('Chrome : micro interne seul → aucune question', () => { if (ui.pops !== 0) throw new Error('pops=' + ui.pops); });

    devices = devices.concat([{ kind: 'audioinput', label: 'Microphone (2- USB Audio CODEC )' }]);
    if (surChange) surChange();
    await attendre();
    verifier('Chrome : devicechange USB → question CONTRÔLEUR DVS RECONNU', () => { if (ui.pops !== 1) throw new Error('pops=' + ui.pops); });
    verifier('Chrome : présence retenue', () => { if (DVSB.etat !== true) throw new Error('etat=' + DVSB.etat); });

    devices = devices.filter((d) => !/CODEC/.test(d.label));
    if (surChange) surChange();
    await attendre();
    verifier('Chrome : retrait de la platine → présence à faux', () => { if (DVSB.etat !== false) throw new Error('etat=' + DVSB.etat); });

    devices = devices.concat([{ kind: 'audioinput', label: 'Microphone (USB Audio CODEC)' }]);
    if (surChange) surChange();
    await attendre();
    verifier('Chrome : rebranchement → la question revient', () => { if (ui.pops !== 2) throw new Error('pops=' + ui.pops); });
  }

  /* ---------- 8. Chrome sans autorisation micro : noms vides → une entrée en plus = platine branchée ---------- */
  {
    let devices = [{ kind: 'audioinput', label: '' }, { kind: 'audioinput', label: '' }];
    let surChange = null;
    const md = { enumerateDevices: async () => devices.slice(), addEventListener: (nom, fn) => { if (nom === 'devicechange') surChange = fn; } };
    const ui = { pops: 0, last: null };
    const TB = { dj: { on: true, deck: () => ({ src: 0 }), src() {}, setUsbOut() {}, autoInput: async () => ({ ok: true }) } };
    const UI = {
      app: {},
      h(tag, attrs, ...kids) { return { tag, attrs: attrs || {}, kids }; },
      pbtn(label, fn) { return { pbtn: label, fn }; },
      pop(anchor, build, o) { const body = { kids: [], append(...x) { this.kids.push(...x); } }; build(body); ui.pops++; ui.last = { isConnected: true, body, onClose: o && o.onClose }; return ui.last; },
      closePop() { if (ui.last) { ui.last.isConnected = false; if (ui.last.onClose) ui.last.onClose(); } },
      show() {},
    };
    const ctx = vm.createContext({ UI, TB, document: { getElementById: () => null, querySelector: () => null },
      navigator: { mediaDevices: md }, console, setTimeout, clearTimeout, setInterval: () => 1 });
    vm.runInContext(SOURCE, ctx, { filename: 'interface/dvs-branchement.js' });
    const DVSB = vm.runInContext('DVSB', ctx);

    DVSB.brancher(null);
    await attendre();
    verifier('Chrome sans noms : le chargement seul ne déclenche rien', () => { if (ui.pops !== 0) throw new Error('pops=' + ui.pops); });

    devices = devices.concat([{ kind: 'audioinput', label: '' }]);
    if (surChange) surChange();
    await attendre();
    verifier('Chrome sans noms : une entrée audio en plus → question', () => { if (ui.pops !== 1) throw new Error('pops=' + ui.pops); });

    devices = devices.slice(0, 2);
    if (surChange) surChange();
    await attendre();
    verifier('Chrome sans noms : entrée retirée → présence à faux', () => { if (DVSB.etat !== false) throw new Error('etat=' + DVSB.etat); });
  }

  /* ---------- 9. démarrage avec la platine DÉJÀ branchée, noms cachés par Chrome : demander l’autorisation puis proposer ---------- */
  {
    let noms = false, gum = 0;
    const devices = () => noms
      ? [{ kind: 'audioinput', label: 'Microphone (USB Audio CODEC ) (08bb:2900)' }]
      : [{ kind: 'audioinput', label: '' }, { kind: 'audiooutput', label: '' }];
    const md = {
      enumerateDevices: async () => devices(),
      getUserMedia: async () => { gum++; noms = true; return { getTracks: () => [{ stop() {} }] }; },
      addEventListener: () => {},
    };
    const ui = { pops: 0, last: null };
    const TB = { dj: { on: true, deck: () => ({ src: 0 }), src() {}, setUsbOut() {}, autoInput: async () => ({ ok: true }) } };
    const UI = {
      app: {},
      h(tag, attrs, ...kids) { return { tag, attrs: attrs || {}, kids }; },
      pbtn(label, fn) { return { pbtn: label, fn }; },
      pop(anchor, build, o) { const body = { kids: [], append(...x) { this.kids.push(...x); } }; build(body); ui.pops++; ui.last = { isConnected: true, body, onClose: o && o.onClose }; return ui.last; },
      closePop() { if (ui.last) { ui.last.isConnected = false; if (ui.last.onClose) ui.last.onClose(); } },
      show() {},
    };
    const ctx = vm.createContext({ UI, TB, document: { getElementById: () => null, querySelector: () => null },
      navigator: { mediaDevices: md, permissions: { query: async () => ({ state: 'prompt' }) } },
      console, setTimeout, clearTimeout, setInterval: () => 1 });
    vm.runInContext(SOURCE, ctx, { filename: 'interface/dvs-branchement.js' });
    const DVSB = vm.runInContext('DVSB', ctx);

    DVSB.brancher(null);
    await attendre(); await attendre();
    verifier('démarrage platine branchée : Chrome est interrogé pour les noms (getUserMedia)', () => { if (gum !== 1) throw new Error('gum=' + gum); });
    verifier('démarrage platine branchée : la question s’affiche dès le démarrage', () => { if (ui.pops !== 1) throw new Error('pops=' + ui.pops); });
    verifier('démarrage platine branchée : présence retenue', () => { if (DVSB.etat !== true) throw new Error('etat=' + DVSB.etat); });
  }

  /* ---------- 10. autorisation micro refusée : on ne harcèle pas ---------- */
  {
    let gum = 0;
    const md = {
      enumerateDevices: async () => [{ kind: 'audioinput', label: 'Microphone (USB Audio CODEC)' }],
      getUserMedia: async () => { gum++; return { getTracks: () => [{ stop() {} }] }; },
      addEventListener: () => {},
    };
    const TB = { dj: { on: true, deck: () => ({ src: 0 }), src() {}, setUsbOut() {}, autoInput: async () => ({ ok: true }) } };
    const UI = { app: {}, h: (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids }), pbtn: (label, fn) => ({ pbtn: label, fn }), pop: () => null, closePop() {}, show() {} };
    const ctx = vm.createContext({ UI, TB, document: { getElementById: () => null, querySelector: () => null },
      navigator: { mediaDevices: md, permissions: { query: async () => ({ state: 'denied' }) } },
      console, setTimeout, clearTimeout, setInterval: () => 1 });
    vm.runInContext(SOURCE, ctx, { filename: 'interface/dvs-branchement.js' });
    const DVSB = vm.runInContext('DVSB', ctx);
    DVSB.brancher(null);
    await attendre(); await attendre();
    verifier('autorisation refusée : aucun getUserMedia supplémentaire', () => { if (gum !== 0) throw new Error('gum=' + gum); });
  }

  /* ---------- 11. index.html charge le module avant ui-dj.js ---------- */
  {
    const html = lire('index.html');
    const a = html.indexOf('interface/dvs-branchement.js');
    const b = html.indexOf('interface/ui-dj.js');
    verifier('index.html charge dvs-branchement.js avant ui-dj.js', () => { if (!(a > 0 && b > a)) throw new Error('ordre incorrect'); });
    const dj = lire('interface/ui-dj.js');
    verifier('ui-dj.js appelle DVSB.brancher', () => { if (!dj.includes('DVSB.brancher(')) throw new Error('appel absent'); });
  }

  if (process.exitCode) { console.error('tests branchement DVS : ÉCHEC'); process.exit(1); }
  console.log('✓ DVS branchement : question OUI/NON, activation VINYLE, détection Chrome/native');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
