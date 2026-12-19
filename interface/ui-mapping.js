/* TAMBOUR·5 — interface : MODE MAPPING (RÉGLAGES › MAPPING).
 *
 * La façade du SMC-Mixer à l'écran : on touche un contrôle, on lui donne un nom et un message,
 * et on choisit la page de TAMBOUR que chaque page du SMC affiche (■1–■6).
 *
 * Ce que ça fait :
 *   - les affectations (nom + type + canal + numéro) sont gardées dans localStorage et exportables ;
 *   - la liaison PAGE SMC ↔ VUE applique vraiment PAGES.D[id].sc et PAGES.D[id].n :
 *     appuyer sur ⏪ puis ■3 sur le boîtier affichera la vue choisie.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const MAPPING = (() => {
  'use strict';

  const KEY = 'tambour5.mapping.v1';
  const VUES = [
    ['pistes', 'MIXEUR'], ['clavier', 'CLAVIER'], ['effets', 'EFFETS'], ['reglages', 'RÉGLAGES'],
    ['dj', 'DJ'], ['sampler', 'SAMPLER'], ['parole', 'PAROLE'], ['pads', 'PADS']
  ];
  const PAGES_SMC = ['mix', 'edit', 'clav', 'fx', 'morph', 'reg'];
  const NAV = [
    ['play', '⏵', 94], ['pause', '⏸', 93], ['rec', '⏺', 95], ['rew', '⏪', 91], ['ff', '⏩', 92],
    ['prev', '«', 46], ['next', '»', 47], ['up', '▲', 96], ['down', '▼', 97], ['left', '◀', 98], ['right', '▶', 99]
  ];

  // -------------------------------------------------------------------------
  // Les 61 éléments, avec ce que le boîtier envoie réellement
  // -------------------------------------------------------------------------
  const ELEMENTS = [];
  for (let i = 1; i <= 8; i++) {
    ELEMENTS.push({ id: 'knob_' + i, kind: 'knob', n: i, label: 'MOLETTE ' + i, src: 'CC ' + (15 + i), type: 'cc', ch: 1, num: 15 + i });
  }
  for (let i = 1; i <= 8; i++) {
    ELEMENTS.push({ id: 'fader_' + i, kind: 'fader', n: i, label: 'FADER ' + i, src: 'PITCH ch' + i, type: 'pb', ch: i, num: 0 });
  }
  [['M', 'M', 16], ['S', 'S', 8], ['R', 'R', 0], ['SEL', '■', 24]].forEach(([key, lbl, base]) => {
    for (let i = 1; i <= 8; i++) {
      ELEMENTS.push({ id: 'btn_' + key + '_' + i, kind: 'btn', n: i, sub: key, label: lbl + ' T' + i, src: 'NOTE ' + (base + i - 1), type: 'note', ch: 1, num: base + i - 1 });
    }
  });
  NAV.forEach(([k, lbl, note]) => {
    ELEMENTS.push({ id: 'tr_' + k, kind: 'nav', sub: k, label: lbl, src: 'NOTE ' + note, type: 'note', ch: 1, num: note });
  });
  ELEMENTS.push({ id: 'special_bt', kind: 'special', label: 'BT', src: 'aucun message', type: 'none', ch: 0, num: 0 });
  ELEMENTS.push({ id: 'special_shift', kind: 'special', label: 'SHIFT', src: 'aucun message', type: 'none', ch: 0, num: 0 });

  const byId = (id) => ELEMENTS.find((e) => e.id === id);

  // -------------------------------------------------------------------------
  // Données gardées
  // -------------------------------------------------------------------------
  const vide = () => ({ pages: {}, controls: {} });
  function load() {
    try {
      const raw = STORE.lireTexte(KEY);
      const o = raw ? JSON.parse(raw) : null;
      if (!o || typeof o !== 'object') return vide();
      const d = vide();
      d.pages = o.pages && typeof o.pages === 'object' ? o.pages : {};
      d.controls = o.controls && typeof o.controls === 'object' ? o.controls : {};
      return d;
    } catch (e) { return vide(); }
  }
  let data = load();
  function save() {
    try { STORE.ecrireTexte(KEY, JSON.stringify(data)); } catch (e) { /* stockage refusé */ }
  }
  const controls = () => (data.controls = data.controls || {});
  const pageData = (id) => (data.pages[id] = data.pages[id] || {});

  // -------------------------------------------------------------------------
  // Contrôle du boîtier → RÉGLAGE DE TAMBOUR (affectation MIDI vivante)
  // -------------------------------------------------------------------------
  // Le message du contrôle (type / canal / numéro) est relié à une cible de CTRL (p:<piste>:<réglage>, fx:…, bpm…).
  // L'affectation créée est une affectation MIDI ordinaire (MIDI.importMaps) : elle passe AVANT la page du SMC,
  // donc le contrôle pilote le réglage choisi sur toutes les pages. Elle est gardée avec les autres (sauvegarde de l'interface).
  function portSMC() {
    const L = (typeof MIDI !== 'undefined' && MIDI.devices) || [];
    return L.find((d) => d.smc) || L[0] || null;
  }
  function lier(id, e, cible) {
    if (typeof MIDI === 'undefined' || !MIDI.exportMaps) return { ok: false, manque: true };
    const d = portSMC(); if (!d) return { ok: false, manque: true };
    const c = controls()[id] || {};
    const type = c.type || (e && e.type) || 'cc', ch = c.ch || (e && e.ch) || 1, num = (type === 'pb' || type === 'none') ? 0 : (c.num || 0);
    const keep = MIDI.exportMaps().filter((m) => !(m.port === d.key && m.type === type && m.ch === ch && m.num === num && !m.page));
    if (!cible) { MIDI.importMaps(keep); CTRL.saveSoon(); return { ok: true, d }; }
    const act = CTRL.isAction(cible);
    const m = { port: d.key, type, ch, num, target: cible, min: 0, max: 1,
      mode: e && e.kind === 'knob' ? 'rel1' : type === 'note' ? (act ? 'momentary' : 'toggle') : 'abs',
      pickup: !!(e && e.kind === 'fader'), caught: false, ck: null, prev: null, st: false, builtin: false };
    MIDI.importMaps(keep.concat([m]));
    CTRL.saveSoon();
    return { ok: true, d };
  }

  // -------------------------------------------------------------------------
  // Liaison page SMC ↔ vue de TAMBOUR
  // -------------------------------------------------------------------------
  const originaux = {};
  function snapshot() {
    if (typeof PAGES === 'undefined' || !PAGES.D) return;
    PAGES_SMC.forEach((id) => {
      if (PAGES.D[id]) originaux[id] = { n: PAGES.D[id].n, sc: PAGES.D[id].sc };
    });
  }
  function applyPages() {
    if (typeof PAGES === 'undefined' || !PAGES.D) return 0;
    let n = 0;
    PAGES_SMC.forEach((id) => {
      const d = data.pages[id];
      if (!d || !PAGES.D[id]) return;
      if (d.vue) { PAGES.D[id].sc = d.vue; n++; }
      if (d.nom) PAGES.D[id].n = d.nom;
    });
    return n;
  }
  function resetPages() {
    if (typeof PAGES !== 'undefined' && PAGES.D) {
      Object.keys(originaux).forEach((id) => {
        PAGES.D[id].n = originaux[id].n;
        PAGES.D[id].sc = originaux[id].sc;
      });
    }
    data.pages = {};
    save();
  }

  // -------------------------------------------------------------------------
  // Fabriques
  // -------------------------------------------------------------------------
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };

  function styles() {
    const s = el('style');
    // Panneau « papier » : le MAPPING vivait sur fond noir avec des traits translucides et des textes à 8–9 px :
    // sur l'écran RÉGLAGES (lui aussi très sombre), l'ensemble devenait illisible. On reprend la matière des bulles
    // (papier crème, encre brune), avec des tailles de texte lisibles sur iPad.
    s.textContent = [
      '.mapm{display:flex;flex-direction:column;gap:12px;background:#EFE7D5;color:#241C14;border-radius:10px;padding:14px 16px 16px;box-shadow:0 2px 10px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.8)}',
      '.mapm p{margin:0;font:400 12px/1.55 inherit;color:#3B2E22}',
      '.mapm .face{border:1px solid rgba(60,45,30,.28);border-radius:10px;padding:10px;background:rgba(255,255,255,.5)}',
      '.mapm .rowk{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;margin-bottom:6px}',
      '.mapm .rowk button{height:28px;border-radius:5px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.75);color:#241C14;font:700 10px/1 ui-monospace,monospace;cursor:pointer}',
      '.mapm .strips{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;margin-bottom:6px}',
      '.mapm .strip{display:flex;flex-direction:column;gap:3px}',
      '.mapm .strip button{height:24px;border-radius:4px;border:1px solid rgba(60,45,30,.28);background:rgba(255,255,255,.75);color:#241C14;font:700 9px/1 ui-monospace,monospace;cursor:pointer}',
      '.mapm .strip button.f{height:30px}',
      '.mapm button.on{outline:2px solid #C2571E;outline-offset:1px;background:rgba(255,122,47,.25)}',
      '.mapm button.done{box-shadow:inset 0 0 0 1px #2D6BB3}',
      '.mapm button.tgt{box-shadow:inset 0 0 0 2px #2D6BB3, inset 0 0 0 1px #fff}',
      '.mapm select optgroup{font:700 12px inherit;color:#241C14}',
      '.mapm select option{font:600 13px inherit}',
      '.mapm .rowb{display:grid;grid-template-columns:repeat(11,1fr);gap:4px}',
      '.mapm .rowb button{height:26px;border-radius:4px;border:1px solid rgba(60,45,30,.28);background:rgba(255,255,255,.75);color:#241C14;font:700 11px/1 ui-monospace,monospace;cursor:pointer}',
      '.mapm .form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:end}',
      '.mapm label{display:flex;flex-direction:column;gap:3px;font:700 9px/1 ui-monospace,monospace;letter-spacing:.1em;color:#3B2E22;opacity:1}',
      '.mapm input,.mapm select{background:#FFFDF7;border:1px solid rgba(60,45,30,.35);border-radius:6px;color:#241C14;padding:8px 9px;font:600 12px/1 inherit}',
      '.mapm .wide{grid-column:1/-1}',
      '.mapm .btnrow{display:flex;gap:7px;grid-column:1/-1;margin-top:6px}',
      '.mapm .btnrow button{flex:1;border-radius:7px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.7);color:#241C14;padding:9px;font:700 10px/1 ui-monospace,monospace;letter-spacing:.06em;cursor:pointer}',
      '.mapm .btnrow .go{background:rgba(194,87,30,.18);border-color:rgba(194,87,30,.6)}',
      '.mapm table{width:100%;border-collapse:collapse;font:600 11px/1.3 ui-monospace,monospace;color:#241C14}',
      '.mapm th{text-align:left;color:#3B2E22;font-size:9px;letter-spacing:.12em;padding-bottom:4px}',
      '.mapm td{padding:3px 2px}',
      '.mapm td input,.mapm td select{width:100%;padding:6px 7px;font-size:11px}',
      '.mapm .note{font:400 11px/1.45 inherit;color:#3B2E22;opacity:1}'
    ].join('\n');
    return s;
  }

  // -------------------------------------------------------------------------
  // Panneau
  // -------------------------------------------------------------------------
  let sel = null;
  let nodes = new Map();
  let refs = {};

  function panel(K) {
    snapshot();
    applyPages();
    nodes = new Map();
    sel = null;

    const wrap = el('div', 'mapm');
    wrap.append(styles());
    wrap.append(el('p', null, 'Touche un contrôle sur la façade, choisis son RÉGLAGE TAMBOUR dans la liste (tous les réglages de l’app y sont), puis AFFECTER : le contrôle pilote ce réglage sur toutes les pages. Sans réglage choisi, il garde son rôle de page. La liaison « page SMC ↔ vue de TAMBOUR » s’applique tout de suite : sur le boîtier, ⏪ puis ■1–■6 affichera la vue choisie.'));

    // ---- façade ----
    const face = el('div', 'face');

    const rowk = el('div', 'rowk');
    ELEMENTS.filter((e) => e.kind === 'knob').forEach((e) => {
      const b = el('button', null, 'K' + e.n);
      b.title = 'MOLETTE ' + e.n + ' · CC ' + e.num;
      b.onclick = () => select(e.id);
      rowk.append(b);
      nodes.set(e.id, b);
    });
    face.append(rowk);

    const strips = el('div', 'strips');
    for (let i = 1; i <= 8; i++) {
      const col = el('div', 'strip');
      ['M', 'S', 'R', 'SEL'].forEach((k) => {
        const e = byId('btn_' + k + '_' + i);
        const b = el('button', null, k === 'SEL' ? '■' : k);
        b.title = e.label + ' · ' + e.src;
        b.onclick = () => select(e.id);
        col.append(b);
        nodes.set(e.id, b);
      });
      const f = byId('fader_' + i);
      const fb = el('button', 'f', null, 'F' + i);
      fb.title = 'FADER ' + i + ' · ' + f.src;
      fb.onclick = () => select(f.id);
      col.append(fb);
      nodes.set(f.id, fb);
      strips.append(col);
    }
    face.append(strips);

    const rowb = el('div', 'rowb');
    NAV.forEach(([k, lbl, note]) => {
      const e = byId('tr_' + k);
      const b = el('button', null, lbl);
      b.title = e.label + ' · note ' + note;
      b.onclick = () => select(e.id);
      rowb.append(b);
      nodes.set(e.id, b);
    });
    face.append(rowb);
    wrap.append(face);

    // ---- formulaire ----
    const form = el('div', 'form');
    const selName = el('div', 'note wide', 'Aucun contrôle choisi.');

    const fType = el('select');
    [['cc', 'CC (Control Change)'], ['note', 'Note On/Off'], ['pb', 'Pitch Bend'],
     ['pc', 'Program Change'], ['none', 'Aucun']].forEach(([v, t]) => {
      const o = el('option', null, t);
      o.value = v;
      fType.append(o);
    });

    const fCh = el('input'); fCh.type = 'number'; fCh.min = 1; fCh.max = 16; fCh.value = 1;
    const fNum = el('input'); fNum.type = 'number'; fNum.min = 0; fNum.max = 127; fNum.value = 0;
    const fNom = el('input'); fNom.type = 'text'; fNom.maxLength = 32; fNom.placeholder = 'ex. Volume Deck 1';

    const lab = (t, node) => { const l = el('label', null, t); l.append(node); return l; };
    // [RÉGLAGE TAMBOUR] la liste COMPLÈTE des cibles (la même que l'apprentissage MIDI : REG.cibles)
    const fTgt = el('select');
    { const o = el('option', null, 'AUCUN · LE CONTRÔLE GARDE SON RÔLE (PAGE DU SMC)'); o.value = ''; fTgt.append(o);
      const L = (typeof REG !== 'undefined' && REG.cibles) ? REG.cibles() : [];
      L.forEach((G) => {
        const og = document.createElement('optgroup'); og.label = G.g; fTgt.append(og);
        G.items.forEach(([id, lbl]) => { const op = el('option', null, String(lbl || id).toUpperCase()); op.value = id; og.append(op); });
      }); }
    const lTgt = lab('RÉGLAGE TAMBOUR · TOUS LES RÉGLAGES DE L’APP', fTgt); lTgt.classList.add('wide');
    form.append(selName, lTgt, lab('TYPE', fType), lab('CANAL', fCh), lab('NUMÉRO (CC / note)', fNum), lab('NOM DE LA FONCTION', fNom));

    const btnrow = el('div', 'btnrow');
    const bDo = el('button', 'go', 'AFFECTER');
    const bDel = el('button', null, 'EFFACER');
    btnrow.append(bDel, bDo);
    form.append(btnrow);
    wrap.append(form);

    bDo.onclick = () => {
      if (!sel) return;
      const e = byId(sel);
      const o = {
        type: fType.value,
        ch: Math.max(1, Math.min(16, +fCh.value || 1)),
        num: (fType.value === 'pb' || fType.value === 'none') ? 0 : Math.max(0, Math.min(127, +fNum.value || 0)),
        nom: (fNom.value || '').trim() || e.label,
        cible: fTgt.value || ''
      };
      controls()[sel] = o;
      const r = lier(sel, e, o.cible);
      save();
      paint();
      if (K && K.toast) K.toast(!o.cible ? 'AFFECTÉ · ' + e.label + ' · AUCUN RÉGLAGE CHOISI'
        : r && r.ok ? 'AFFECTÉ · ' + e.label + ' → ' + (CTRL.label(o.cible) || o.cible)
          : 'ENREGISTRÉ · BRANCHEZ LE SMC POUR L’ESSAYER');
    };
    bDel.onclick = () => {
      if (!sel) return;
      delete controls()[sel];
      save();
      lier(sel, byId(sel), '');
      select(sel);
      if (K && K.toast) K.toast('AFFECTATION EFFACÉE');
    };
    fType.onchange = () => { fNum.disabled = (fType.value === 'pb' || fType.value === 'none'); };

    // ---- pages SMC ↔ vues ----
    const table = el('table');
    const thead = el('thead');
    const trh = el('tr');
    ['PAGE', 'NOM', 'VUE DE TAMBOUR'].forEach((t) => trh.append(el('th', null, t)));
    thead.append(trh);
    const tbody = el('tbody');

    PAGES_SMC.forEach((id, k) => {
      const tr = el('tr');
      tr.append(el('td', null, '■' + (k + 1)));

      const tdN = el('td');
      const inp = el('input');
      inp.value = (data.pages[id] && data.pages[id].nom) || (originaux[id] ? originaux[id].n : id.toUpperCase());
      inp.onchange = () => {
        pageData(id).nom = (inp.value || '').trim().toUpperCase() || (originaux[id] ? originaux[id].n : id.toUpperCase());
        applyPages();
        save();
      };
      tdN.append(inp);

      const tdV = el('td');
      const selVue = el('select');
      VUES.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; selVue.append(o); });
      selVue.value = (data.pages[id] && data.pages[id].vue) || (originaux[id] ? originaux[id].sc : 'pistes');
      selVue.onchange = () => {
        pageData(id).vue = selVue.value;
        applyPages();
        save();
        if (K && K.toast) K.toast('■' + (k + 1) + ' → ' + selVue.options[selVue.selectedIndex].text);
      };
      tdV.append(selVue);

      tr.append(tdN, tdV);
      tbody.append(tr);
    });

    table.append(thead, tbody);
    wrap.append(table);
    wrap.append(el('p', 'note', 'Appuyer sur ⏪ puis sur un carré ■1–■6 du boîtier ouvre la vue choisie ici. Les noms et les vues sont gardés dans l’app.'));

    // ---- export / remise à zéro ----
    const brow = el('div', 'btnrow');
    const bExp = el('button', null, 'EXPORTER LE MAPPING (JSON)');
    const bReset = el('button', null, 'REMETTRE LES PAGES D’ORIGINE');
    brow.append(bExp, bReset);
    wrap.append(brow);

    bExp.onclick = () => {
      const out = {
        format: 'tambour5-smc-mapping', version: 1,
        date: new Date().toISOString(),
        pages: data.pages, controls: data.controls
      };
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tambour-smc-mapping.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      if (K && K.toast) K.toast('MAPPING EXPORTÉ');
    };
    bReset.onclick = () => {
      resetPages();
      if (K && K.toast) K.toast('PAGES REMISES D’ORIGINE');
    };

    refs = { selName, fType, fCh, fNum, fNom, fTgt };
    paint();
    return [wrap];
  }

  function select(id) {
    sel = id;
    const e = byId(id);
    if (!e) return;
    const m = controls()[id];
    refs.selName.textContent = e.label + ' · le boîtier envoie ' + e.src;
    refs.fType.value = m ? m.type : (e.type === 'none' ? 'none' : e.type);
    refs.fCh.value = m ? m.ch : (e.ch || 1);
    refs.fNum.value = m ? m.num : (e.num || 0);
    refs.fNom.value = m ? m.nom : '';
    if (refs.fTgt) refs.fTgt.value = (m && m.cible) || '';
    refs.fNum.disabled = (refs.fType.value === 'pb' || refs.fType.value === 'none');
    paint();
  }

  function paint() {
    nodes.forEach((node, id) => {
      const m = controls()[id];
      node.classList.toggle('on', sel === id);
      node.classList.toggle('done', !!m);
      node.classList.toggle('tgt', !!(m && m.cible));
    });
  }

  return { panel, applyPages, resetPages, data: () => data };
})();
