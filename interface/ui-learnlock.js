/* TAMBOUR·5 — DÉVELOPPEUR : blocage du LEARN par paramètre.
 * Une case « BLOQUER LEARN » par famille et par paramètre ; l'état est gardé
 * dans localStorage et MON INTERFACE masque les cibles bloquées.
 * Licence : GPL-3.0 (voir CREDITS.md). */
const LEARNLOCK = (() => {
  'use strict';
  const CLE = 'tambour5.dev.learnLock';
  const FAM = [
    ['base', 'PISTE · BASE'],
    ['son', 'PISTE · SON'],
    ['insert', 'PISTE · EFFETS'],
    ['fx', 'EFFETS GLOBAUX'],
    ['jeu', 'JEU · 16 EFFETS'],
    ['dj', 'DJ'],
    ['act', 'ACTIONS'],
    ['global', 'GLOBAL'],
  ];
  let etat = { all: 0, fam: {}, off: [] };
  try {
    const d = JSON.parse(STORE.lireTexte(CLE) || '{}');
    if (d && typeof d === 'object') etat = { all: d.all ? 1 : 0, fam: d.fam || {}, off: Array.isArray(d.off) ? d.off : [] };
  } catch (e) { /* rien */ }
  const sauver = () => { try { STORE.ecrireTexte(CLE, JSON.stringify(etat)); } catch (e) { /* plein */ } };
  const famOf = (id) => {
    if (typeof id !== 'string') return 'act';
    if (id.startsWith('p:')) return id.split(':')[2] && id.split(':')[2].includes('.') ? 'insert' : 'son';
    if (id.startsWith('fx:')) return 'fx';
    if (/^(pfx|pfxx|pfxs|pfxpage|pfxhold|pfxkill)/.test(id)) return 'jeu';
    if (id.startsWith('dj')) return 'dj';
    if (/^(lvl|cut|send|morph|mac)/.test(id)) return 'base';
    if (/^(bpm|shuf|grv|metro|transp|seqslot)/.test(id)) return 'global';
    return 'act';
  };
  function blocked(id) {
    if (!id) return false;
    if (etat.all) return true;
    const f = famOf(id);
    if (etat.fam[f]) return true;
    return etat.off.includes(id);
  }
  function setFam(f, on) {
    etat.fam[f] = on ? 1 : 0;
    if (!on) delete etat.fam[f];
    sauver();
  }
  function setAll(on) { etat.all = on ? 1 : 0; sauver(); }
  function setOne(id, on) {
    etat.off = etat.off.filter((x) => x !== id);
    if (on) etat.off.push(id);
    sauver();
  }

  // ---------- catalogue : lu dans PARAMS / MODS / actions ----------
  function catalogue() {
    const vus = new Set(), out = [];
    const add = (f, g, n, id) => {
      if (!id || vus.has(id)) return;
      vus.add(id); out.push({ f, g: String(g || ''), n: String(n || id), id });
    };
    for (let i = 0; i < 8; i++) {
      add('base', 'PISTE ' + (i + 1), 'NIVEAU', 'lvl:' + i);
      add('base', 'PISTE ' + (i + 1), 'FILTRE', 'cut:' + i);
      add('base', 'PISTE ' + (i + 1), 'ENVOI FX', 'send:' + i);
      add('base', 'PISTE ' + (i + 1), 'PANO', 'p:' + i + ':pan');
      add('base', 'PISTE ' + (i + 1), 'MORPH A→B', 'morph:' + i);
      for (let k = 0; k < 4; k++) add('base', 'PISTE ' + (i + 1), 'MACRO ' + (k + 1), 'mac:' + i + ':' + k);
      try {
        for (const pg of PARAMS.pages(i)) for (const k of pg.k) {
          if (!k) continue;
          const id = k.indexOf(':') >= 0 ? k : 'p:' + i + ':' + k, m = CTRL.meta(id);
          add('son', 'T' + (i + 1) + ' · ' + pg.n, (m && m.lbl) || k, id);
        }
        for (const pg of PARAMS.trackFxPages(i)) for (const k of pg.k) {
          if (!k) continue;
          add('insert', 'T' + (i + 1) + ' · ' + pg.n, k.replace(/^fx\./, '').toUpperCase(), 'p:' + i + ':' + k);
        }
      } catch (e) { /* moteur pas prêt */ }
    }
    try { for (const k in PARAMS.FX) add('fx', 'EFFETS GLOBAUX', PARAMS.FX[k].lbl, 'fx:' + k); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-learnlock', e); }
    try {
      PARAMS.FXPAGES.forEach((pg) => pg.k.forEach((k) => {
        if (!k) return;
        const direct = k[0] === '#', id = direct ? k.slice(1) : 'fx:' + k;
        add('fx', pg.n, (direct ? (CTRL.label(id) || id) : k).toUpperCase(), id);
      }));
      for (let k = 0; k < 16; k++) {
        const n = TB.pfx.name(k);
        add('jeu', 'JEU · LANCER', n, 'pfx:' + k);
        add('jeu', 'JEU · RÉGLER', n, 'pfxx:' + k);
        add('jeu', 'JEU · ENVOI', n, 'pfxs:' + k);
      }
      add('jeu', 'JEU', 'HOLD', 'pfxhold'); add('jeu', 'JEU', 'TOUT COUPER', 'pfxkill');
      add('jeu', 'JEU', 'PAGE 1', 'pfxpage:0'); add('jeu', 'JEU', 'PAGE 2', 'pfxpage:1');
    } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-learnlock', e); }
    ['dj:xf', 'dj:curve', 'dj:pitch:0', 'dj:pitch:1', 'dj:vol:0', 'dj:vol:1',
      'djplay:0', 'djplay:1', 'djcue:0', 'djcue:1', 'djsync:0', 'djsync:1', 'djfollow:0', 'djfollow:1', 'djinv']
      .forEach((id) => add('dj', 'DJ', id.split(':').slice(1).join(' ').toUpperCase() || id, id));
    for (let k = 0; k < 16; k++) { add('dj', 'DJ · PADS', 'PAD ' + (k + 1), 'djpad:0:' + k); add('dj', 'DJ · PADS', 'PAD B' + (k + 1), 'djpad:1:' + k); }
    ['bpm', 'shuf', 'grv', 'metro', 'transp', 'playstop', 'rec', 'undo', 'redo', 'recv'].forEach((id) => add('global', 'GLOBAL', id.toUpperCase(), id));
    for (let k = 0; k < 64; k++) add('global', 'SÉQUENCES', 'SÉQUENCE ' + (k + 1), 'seqslot:' + k);
    for (let i = 0; i < 8; i++) {
      ['mute', 'solo', 'arm', 'trig'].forEach((a) => add('act', 'PISTES', 'T' + (i + 1) + ' · ' + a.toUpperCase(), a + ':' + i));
    }
    return out;
  }

  // ---------- page DÉVELOPPEUR ----------
  function panel(K) {
    const { h } = UI;
    const box = h('div', { class: 'll-box' });
    const all = h('input', { type: 'checkbox', checked: !!etat.all });
    all.addEventListener('change', () => { setAll(all.checked); render(); });
    const famBoxes = {};
    const famRow = h('div', { class: 'll-fams' });
    FAM.forEach(([id, n]) => {
      const cb = h('input', { type: 'checkbox', checked: !!etat.fam[id] });
      cb.addEventListener('change', () => { setFam(id, cb.checked); render(); });
      famBoxes[id] = cb;
      famRow.append(h('label', { class: 'll-fam' }, cb, h('span', {}, n)));
    });
    const q = h('input', { class: 'mem-in ll-q', type: 'text', placeholder: 'filtrer un paramètre…', 'aria-label': 'Filtrer les paramètres' });
    q.addEventListener('keydown', (e) => e.stopPropagation());
    const list = h('div', { class: 'll-list' });
    let cat = null;
    function render() {
      list.textContent = '';
      if (!cat) cat = catalogue();
      const s = q.value.trim().toLowerCase();
      const par = {};
      for (const x of cat) {
        if (s && !(x.n.toLowerCase().includes(s) || x.id.toLowerCase().includes(s) || x.g.toLowerCase().includes(s))) continue;
        (par[x.f] || (par[x.f] = [])).push(x);
      }
      FAM.forEach(([id, n]) => {
        const arr = par[id]; if (!arr || !arr.length) return;
        const d = document.createElement('details'); d.className = 'll-det';
        const sum = document.createElement('summary');
        sum.textContent = n + '  ·  ' + arr.length + ' paramètre' + (arr.length > 1 ? 's' : '');
        d.append(sum);
        arr.forEach((x) => {
          const cb = h('input', { type: 'checkbox', checked: blocked(x.id) || !!etat.fam[id] || !!etat.all });
          cb.disabled = !!etat.all || !!etat.fam[id];
          cb.addEventListener('change', () => setOne(x.id, cb.checked));
          d.append(h('label', { class: 'll-row' }, cb, h('span', { class: 'll-n' }, x.n), h('code', { class: 'll-id' }, x.id), h('span', { class: 'll-g' }, x.g)));
        });
        list.append(d);
      });
      if (!list.children.length) list.append(h('div', { class: 'pop-v' }, 'AUCUN PARAMÈTRE'));
    }
    q.addEventListener('input', render);
    const lblAll = h('label', { class: 'll-fam ll-all' }, all, h('span', {}, 'BLOQUER TOUT LEARN'));
    box.append(h('div', { class: 'll-head' }, lblAll, q), famRow, h('div', { class: 'll-note' }, 'COCHÉ = LEARN INTERDIT. Le réglage est gardé sur cet appareil et masqué dans MON INTERFACE.'), list);
    render();
    return [
      K.line('LEARN', box),
    ];
  }

  return { blocked, setAll, setFam, setOne, panel, catalogue, get all() { return etat.all; }, famOf };
})();
