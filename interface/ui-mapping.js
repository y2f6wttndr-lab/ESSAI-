/* TAMBOUR·5 — interface : MODE MAPPING (RÉGLAGES › MAPPING).
 *
 * On refait une page du SMC-Mixer « type Mackie Control » : pour la page choisie (■1–■6), on voit
 * l'affectation ACTUELLE de chaque contrôle (boutons de tranche M/S/R/■, molettes + appui, faders,
 * boutons du bas) et on peut la remplacer par un réglage ou une action de TAMBOUR.
 *
 * Deux couches par page : NORMALE et SHIFT (SHIFT tenu = flèche ▶ du SMC ou touche SHIFT à l'écran).
 * Les réglages d'origine ne sont jamais effacés : une affectation perso s'ajoute PAR-DESSUS ; sans
 * affectation perso, la page se comporte exactement comme avant. PAGE PAR DÉFAUT (mode général)
 * réutilise les pages d'origine sans effacer les affectations perso ; les boutons « EFFACER »
 * retirent les personnalisations (les pages d'origine restent intactes).
 *
 * ENREGISTRER LA PAGE garde le nom, la vue, les affectations NORMAL et SHIFT dans le navigateur ;
 * au redémarrage, MAPPING.boot() (appelé avant PAGES.init dans ui-base.js) réapplique la page.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const MAPPING = (() => {
  'use strict';

  const KEY = 'tambour5.mapping.v1';
  const FORMAT = 'tambour5-smc-mapping';
  const VERSION = 2;
  const VUES = [
    ['pistes', 'MIXEUR'], ['clavier', 'CLAVIER'], ['effets', 'EFFETS'], ['reglages', 'RÉGLAGES'],
    ['dj', 'DJ'], ['sampler', 'SAMPLER'], ['parole', 'PAROLE'], ['pads', 'PADS']
  ];
  const PAGES_SMC = (typeof PAGES !== 'undefined' && PAGES.LIST) ? PAGES.LIST.slice() : ['mix', 'edit', 'clav', 'fx', 'morph', 'reg'];
  // anciens identifiants de l'écran MAPPING v1 → identifiants par fonction du SMC
  const OLD_ID = { tr_rew: 'tr_mode', tr_prev: 'tr_bl', tr_next: 'tr_br', tr_down: 'tr_dn', tr_left: 'tr_le', tr_right: 'tr_ri' };
  const NAV = [
    ['play', '⏵', 94, 'LECTURE / STOP'], ['pause', '⏸', 93, 'ENREGISTREMENT À LA VOLÉE (TENIR)'], ['rec', '⏺', 95, 'ENREGISTREMENT (ARMÉ)'],
    ['mode', '⏪', 91, 'MODE · CHOISIR UNE PAGE'], ['ff', '⏩', 92, 'AVANCE'], ['bl', '«', 46, 'PRÉCÉDENT'], ['br', '»', 47, 'SUIVANT'],
    ['up', '▲', 96, 'HAUT'], ['dn', '▼', 97, 'BAS'], ['le', '◀', 98, 'GAUCHE'], ['ri', '▶', 99, 'SHIFT (DÉCLENCHEUR)']
  ];

  // -------------------------------------------------------------------------
  // Contrôles du SMC-Mixer (identifiants stables utilisés par pages.js)
  // -------------------------------------------------------------------------
  const ELEMENTS = [];
  for (let i = 1; i <= 8; i++) ELEMENTS.push({ id: 'knob_' + i, kind: 'knob', n: i - 1, label: 'MOLETTE ' + i, face: 'K' + i, src: 'CC ' + (15 + i) });
  for (let i = 1; i <= 8; i++) ELEMENTS.push({ id: 'push_' + i, kind: 'push', n: i - 1, label: 'APPUI MOLETTE ' + i, face: 'P' + i, src: 'NOTE ' + (31 + i) });
  for (let i = 1; i <= 8; i++) ELEMENTS.push({ id: 'fader_' + i, kind: 'fader', n: i - 1, label: 'FADER ' + i, face: 'F' + i, src: 'PITCH ch' + i });
  [['M', 'M', 16], ['S', 'S', 8], ['R', 'R', 0], ['SEL', '■', 24]].forEach(([key, lbl, base]) => {
    for (let i = 1; i <= 8; i++) ELEMENTS.push({ id: 'btn_' + key + '_' + i, kind: 'btn', row: key, n: i - 1, label: lbl + ' T' + i, face: lbl, src: 'NOTE ' + (base + i - 1) });
  });
  NAV.forEach(([nm, face, note, label]) => ELEMENTS.push({ id: 'tr_' + nm, kind: 'nav', nm, face, label: 'BOUTON ' + label, src: 'NOTE ' + note, fixed: nm === 'ri' }));
  const byId = (id) => ELEMENTS.find((e) => e.id === id) || null;
  const isCtl = (id) => { const e = byId(id); return !!e && !e.fixed; };
  const isCont = (e) => !!e && (e.kind === 'knob' || e.kind === 'fader');

  // -------------------------------------------------------------------------
  // Pages d'origine (jamais modifiées) — prises avant toute application
  // -------------------------------------------------------------------------
  const originaux = {};
  PAGES_SMC.forEach((id) => {
    if (typeof PAGES !== 'undefined' && PAGES.D && PAGES.D[id]) originaux[id] = { n: PAGES.D[id].n, sc: PAGES.D[id].sc };
  });
  const baseOf = (id) => originaux[id] || { n: (typeof PAGES !== 'undefined' && PAGES.D[id] && PAGES.D[id].n) || id.toUpperCase(), sc: (typeof PAGES !== 'undefined' && PAGES.D[id] && PAGES.D[id].sc) || 'pistes' };

  // -------------------------------------------------------------------------
  // Données gardées : version 2 { actif, pages: { id: { nom, vue, normal, shift } } }
  // -------------------------------------------------------------------------
  const cloneOv = (v) => (v && typeof v === 'object' ? { cible: v.cible, ...(v.nom ? { nom: v.nom } : {}) } : { cible: v });
  const cloneMap = (m) => { const o = {}; for (const k in (m || {})) { const v = m[k]; if (v && v.cible) o[k] = cloneOv(v); } return o; };
  const cleanNom = (s) => String(s == null ? '' : s).trim().toUpperCase().replace(/\s+/g, ' ').slice(0, 24);
  function normMap(m) {
    const out = {};
    if (!m || typeof m !== 'object') return out;
    for (const k0 of Object.keys(m)) {
      const k = OLD_ID[k0] || k0;
      if (!isCtl(k)) continue;
      const v = m[k0], cible = v && typeof v === 'object' ? v.cible : v;
      if (typeof cible !== 'string' || !cible) continue;
      const o = { cible };
      const nom = v && typeof v === 'object' ? v.nom : null;
      if (nom) { const n = String(nom).trim().slice(0, 32); if (n) o.nom = n; }
      out[k] = o;
    }
    return out;
  }
  // message Mackie physique d'un contrôle (pour retrouver les anciennes maps créées par la v1)
  function physSig(id) {
    const e = byId(id); if (!e) return null;
    if (e.kind === 'knob') return { type: 'cc', ch: 1, num: 16 + e.n };
    if (e.kind === 'fader') return { type: 'pb', ch: e.n + 1, num: 0 };
    if (e.kind === 'push') return { type: 'note', ch: 1, num: 32 + e.n };
    if (e.kind === 'btn') { const base = { R: 0, S: 8, M: 16, SEL: 24 }[e.row]; return { type: 'note', ch: 1, num: base + e.n }; }
    if (e.kind === 'nav') { const n = NAV.find((x) => x[0] === e.nm); return n ? { type: 'note', ch: 1, num: n[2] } : null; }
    return null;
  }
  // v1 → v2 : les pages (nom/vue) restent ; les anciennes « affectations globales » (controls) sont
  // posées sur les 6 pages en couche NORMALE (même effet qu'avant : valables partout), et les vieilles
  // maps MIDI créées par MAPPING v1 sont retirées pour que « revenir au défaut » soit réellement propre.
  function fromObject(o) {
    const d = { version: VERSION, actif: true, pages: {}, boot: true, bootPage: '' };
    let migrated = false;
    const cleanup = [];
    if (!o || typeof o !== 'object') return { data: d, migrated: false, cleanup };
    d.actif = o.actif !== false;
    d.boot = o.boot !== false;
    if (o.bootPage && PAGES_SMC.includes(o.bootPage)) d.bootPage = o.bootPage;
    const src = o.pages && typeof o.pages === 'object' ? o.pages : {};
    for (const id of PAGES_SMC) {
      const p = src[id]; if (!p || typeof p !== 'object') continue;
      const b = baseOf(id);
      const q = { normal: normMap(p.normal), shift: normMap(p.shift) };
      if (p.nom) { const nom = cleanNom(p.nom); if (nom && nom !== b.n) q.nom = nom; }
      if (p.vue && p.vue !== b.sc && VUES.some((v) => v[0] === p.vue)) q.vue = p.vue;
      if (q.nom || q.vue || Object.keys(q.normal).length || Object.keys(q.shift).length) d.pages[id] = q;
    }
    const ver = +o.version || 1;
    if (ver < 2 && o.controls && typeof o.controls === 'object') {
      migrated = true;
      const cm = normMap(o.controls);
      const oldById = {};
      for (const k0 of Object.keys(o.controls)) { const c = o.controls[k0]; if (c && typeof c === 'object') oldById[OLD_ID[k0] || k0] = c; }
      for (const ctl of Object.keys(cm)) {
        for (const id of PAGES_SMC) {
          const q = d.pages[id] || (d.pages[id] = { normal: {}, shift: {} });
          q.normal = q.normal || {};
          if (!q.normal[ctl]) q.normal[ctl] = cloneOv(cm[ctl]);
        }
        const oc = oldById[ctl], ps = physSig(ctl);
        if (oc && oc.cible) {
          if (oc.type && oc.num != null) cleanup.push({ type: oc.type, ch: +oc.ch || 1, num: +oc.num || 0, target: oc.cible });
          if (ps) cleanup.push({ type: ps.type, ch: ps.ch, num: ps.num, target: cm[ctl].cible });
        }
      }
    }
    if (ver !== VERSION) migrated = true;
    return { data: d, migrated, cleanup };
  }
  function load() {
    let o = null;
    try { const raw = (typeof STORE !== 'undefined') ? STORE.lireTexte(KEY) : null; o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    return fromObject(o);
  }
  let DATA = { version: VERSION, actif: true, pages: {}, boot: true, bootPage: '' }, migrated = false, pendingCleanup = [];
  try { const r = load(); DATA = r.data; migrated = r.migrated; pendingCleanup = r.cleanup || []; } catch (e) { /* données illisibles : pages d'origine */ }
  let rev = 0;
  function save() { try { if (typeof STORE !== 'undefined') STORE.ecrireTexte(KEY, JSON.stringify(DATA)); } catch (e) { /* stockage refusé */ } }
  function override(page, ctl, layer) {
    if (!DATA.actif) return null;
    const p = DATA.pages[page]; if (!p) return null;
    const m = layer === 'shift' ? p.shift : p.normal, ov = m && m[ctl];
    return ov && ov.cible ? ov : null;
  }
  // retire les vieilles maps MIDI globales créées par l'ancien MAPPING (celles que « AFFECTER » posait sur toutes les pages)
  function purgeLegacy(list) {
    if (!list || !list.length || typeof MIDI === 'undefined' || !MIDI.exportMaps || !MIDI.importMaps) return;
    try {
      const before = MIDI.exportMaps();
      const keep = before.filter((m) => !(m && !m.page && !m.builtin && list.some((s) => m.type === s.type && m.ch === s.ch && m.num === s.num && m.target === s.target)));
      if (keep.length !== before.length) { MIDI.importMaps(keep); if (typeof CTRL !== 'undefined' && CTRL.saveSoon) CTRL.saveSoon(); }
    } catch (e) { /* maps illisibles : on n'y touche pas */ }
  }
  function applyPages() {
    for (const id of PAGES_SMC) {
      if (typeof PAGES === 'undefined' || !PAGES.D || !PAGES.D[id]) continue;
      const b = baseOf(id), p = DATA.actif ? DATA.pages[id] : null;
      PAGES.D[id].n = p && p.nom ? p.nom : b.n;
      PAGES.D[id].sc = p && p.vue ? p.vue : b.sc;
    }
    if (typeof PAGES !== 'undefined' && PAGES.setCustom) PAGES.setCustom(override, ++rev);
  }
  function boot() {
    if (migrated) { save(); migrated = false; }
    if (pendingCleanup.length) { purgeLegacy(pendingCleanup); pendingCleanup = []; }
    applyPages();
  }
  // le fournisseur est branché dès le chargement du script ; les noms/vues de page sont appliqués au boot
  if (typeof PAGES !== 'undefined' && PAGES.setCustom) PAGES.setCustom(override, ++rev);
  if (typeof PAGES !== 'undefined' && PAGES.invalidateCustom) PAGES.invalidateCustom();

  // -------------------------------------------------------------------------
  // Outils d'affichage
  // -------------------------------------------------------------------------
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function ovName(ov, fallback) {
    if (!ov) return fallback || '';
    if (ov.nom) return ov.nom;
    if (ov.cible === '-') return 'AUCUN';
    let l = ''; try { l = CTRL.label(ov.cible); } catch (e) { l = ''; }
    return l && l !== '—' ? l : (fallback || ov.cible);
  }
  function pageHasCustom(id) {
    const p = DATA.pages[id];
    return !!(p && (p.nom || p.vue || Object.keys(p.normal || {}).length || Object.keys(p.shift || {}).length));
  }

  function styles() {
    const s = el('style');
    // Panneau « papier » : même matière que l'écran RÉGLAGES (papier crème, encre brune), lisible sur iPad.
    s.textContent = [
      '.mapm{display:flex;flex-direction:column;gap:12px;background:#EFE7D5;color:#241C14;border-radius:10px;padding:14px 16px 16px;box-shadow:0 2px 10px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.8)}',
      '.mapm p{margin:0;font:400 12px/1.55 inherit;color:#3B2E22}',
      '.mapm .sech{font:700 10px/1.2 ui-monospace,monospace;letter-spacing:.12em;color:#3B2E22;margin-top:2px}',
      '.mapm .face{border:1px solid rgba(60,45,30,.28);border-radius:10px;padding:10px;background:rgba(255,255,255,.5)}',
      '.mapm .rowk,.mapm .rowp{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;margin-bottom:6px}',
      '.mapm .rowk button,.mapm .rowp button{height:28px;border-radius:5px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.75);color:#241C14;font:700 10px/1 ui-monospace,monospace;cursor:pointer}',
      '.mapm .rowp button{height:22px;font-size:9px}',
      '.mapm .strips{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;margin-bottom:6px}',
      '.mapm .strip{display:flex;flex-direction:column;gap:3px}',
      '.mapm .strip button{height:24px;border-radius:4px;border:1px solid rgba(60,45,30,.28);background:rgba(255,255,255,.75);color:#241C14;font:700 9px/1 ui-monospace,monospace;cursor:pointer}',
      '.mapm .strip button.f{height:30px}',
      '.mapm button.on{outline:2px solid #C2571E;outline-offset:1px;background:rgba(255,122,47,.25)}',
      '.mapm button.done{box-shadow:inset 0 0 0 1px #2D6BB3}',
      '.mapm button.tgt{box-shadow:inset 0 0 0 2px #2D6BB3, inset 0 0 0 1px #fff}',
      '.mapm button.aucun{opacity:.45;font-style:italic}',
      '.mapm button.fixe{border-style:dashed;opacity:.8}',
      '.mapm select optgroup{font:700 12px inherit;color:#241C14}',
      '.mapm select option{font:600 13px inherit}',
      '.mapm .rowb{display:grid;grid-template-columns:repeat(11,1fr);gap:4px}',
      '.mapm .rowb button{height:26px;border-radius:4px;border:1px solid rgba(60,45,30,.28);background:rgba(255,255,255,.75);color:#241C14;font:700 11px/1 ui-monospace,monospace;cursor:pointer}',
      '.mapm .pgs{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}',
      '.mapm .pgs button{height:32px;border-radius:6px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.72);color:#241C14;font:700 10px/1 ui-monospace,monospace;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mapm .pgs button.on{background:rgba(255,122,47,.25);outline:2px solid #C2571E;outline-offset:1px}',
      '.mapm .pgs button.dirty::after{content:" *";color:#A33A16}',
      '.mapm .card{display:flex;flex-direction:column;gap:8px;border:1px solid rgba(60,45,30,.28);border-radius:10px;padding:10px;background:rgba(255,255,255,.48)}',
      '.mapm .frow{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:end}',
      '.mapm .frow2{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:end}',
      '.mapm .card label,.mapm .frow label,.mapm .frow2 label{display:flex;flex-direction:column;gap:3px;font:700 9px/1 ui-monospace,monospace;letter-spacing:.1em;color:#3B2E22;opacity:1}',
      '.mapm input,.mapm select{background:#FFFDF7;border:1px solid rgba(60,45,30,.35);border-radius:6px;color:#241C14;padding:8px 9px;font:600 12px/1 inherit}',
      '.mapm input[type=text]{width:100%;box-sizing:border-box}',
      '.mapm input::placeholder{color:#8B7A66;font-weight:500}',
      '.mapm .wide{grid-column:1/-1}',
      '.mapm .btnrow{display:flex;gap:7px;flex-wrap:wrap}',
      '.mapm .btnrow button{flex:1 1 120px;border-radius:7px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.7);color:#241C14;padding:9px;font:700 10px/1.2 ui-monospace,monospace;letter-spacing:.06em;cursor:pointer}',
      '.mapm .card .frow2 button{width:100%;border-radius:7px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.7);color:#241C14;padding:9px;font:700 10px/1.2 ui-monospace,monospace;letter-spacing:.06em;cursor:pointer}',
      '.mapm .btnrow .go,.mapm .card .frow2 button.go{background:rgba(194,87,30,.18);border-color:rgba(194,87,30,.6)}',
      '.mapm .btnrow .go.dirty,.mapm .card .frow2 button.go.dirty{background:rgba(194,87,30,.35)}',
      '.mapm .btnrow .warn,.mapm .card .frow2 button.warn{color:#7A2B0F;border-color:rgba(194,87,30,.45)}',
      '.mapm .btnrow .confirm,.mapm .card .frow2 button.confirm{background:rgba(194,87,30,.3);border-color:#C2571E}',
      '.mapm button:disabled{opacity:.42;cursor:default}',
      '.mapm .moderow,.mapm .layerrow{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.mapm .moderow .k,.mapm .layerrow .k{font:700 10px/1 ui-monospace,monospace;letter-spacing:.1em;color:#3B2E22;margin-right:2px}',
      '.mapm .moderow button,.mapm .layerrow button{border-radius:6px;border:1px solid rgba(60,45,30,.30);background:rgba(255,255,255,.72);color:#241C14;padding:8px 10px;font:700 10px/1 ui-monospace,monospace;letter-spacing:.05em;cursor:pointer}',
      '.mapm .moderow button.on,.mapm .layerrow button.on{background:rgba(45,107,179,.16);border-color:#2D6BB3;outline:1px solid #2D6BB3}',
      '.mapm .ov{display:flex;flex-direction:column;gap:4px}',
      '.mapm .ovrow{display:grid;grid-template-columns:62px repeat(8,minmax(0,1fr));gap:4px;align-items:center}',
      '.mapm .ovrow .k,.mapm .ovk{font:700 9px/1 ui-monospace,monospace;color:#3B2E22}',
      '.mapm .ovnav{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}',
      '.mapm .chip{display:block;width:100%;min-width:0;box-sizing:border-box;text-align:left;padding:4px 5px;border-radius:4px;border:1px solid rgba(60,45,30,.22);background:rgba(255,255,255,.72);font:600 9px/1.15 ui-monospace,monospace;color:#241C14;cursor:pointer;white-space:normal;overflow:hidden;word-break:break-word}',
      '.mapm .chip.perso{background:rgba(45,107,179,.14);border-color:rgba(45,107,179,.6);color:#173C68}',
      '.mapm .chip.aucun{opacity:.5;font-style:italic}',
      '.mapm .chip.fixe{opacity:.72;border-style:dashed}',
      '.mapm .chip.sel{outline:2px solid #C2571E;outline-offset:1px}',
      '.mapm .ctlform{border:1px solid rgba(60,45,30,.28);border-radius:10px;padding:10px;background:rgba(255,255,255,.48);display:flex;flex-direction:column;gap:8px}',
      '.mapm .ctlhead{font:700 11px/1.3 ui-monospace,monospace;color:#241C14}',
      '.mapm .ctlhead b{font-size:12px}',
      '.mapm .status{font:700 10px/1.45 ui-monospace,monospace;color:#1E4E86;min-height:30px;padding:8px 10px;border-radius:7px;background:rgba(45,107,179,.08);border:1px solid rgba(45,107,179,.25)}',
      '.mapm .status.warn{color:#8A2E10;background:rgba(194,87,30,.09);border-color:rgba(194,87,30,.38)}',
      '.mapm .note{font:400 11px/1.45 inherit;color:#3B2E22;opacity:1}',
      // écran étroit / portrait : les listes passent sur 4 colonnes et les libellés reviennent à la ligne
      '@media (orientation:portrait){.mapm .pgs{grid-template-columns:repeat(3,minmax(0,1fr))}.mapm .ovrow{grid-template-columns:46px repeat(4,minmax(0,1fr));row-gap:3px}.mapm .ovrow .k{grid-row:span 2;align-self:start;padding-top:5px}.mapm .ovnav{grid-template-columns:repeat(3,minmax(0,1fr))}.mapm .chip{white-space:normal;overflow:visible;text-overflow:clip;word-break:break-word;line-height:1.15}.mapm .frow{grid-template-columns:1fr}.mapm .frow2{grid-template-columns:repeat(2,minmax(0,1fr))}}'
    ].join('\n');
    return s;
  }

  // -------------------------------------------------------------------------
  // Catalogue des cibles (le même que AFFECTATIONS / MIDI learn)
  // -------------------------------------------------------------------------
  const cats = {};
  // piste (0–7) visée par une cible, quand elle est explicite dans l'identifiant
  function trackOfId(id) {
    let m;
    if ((m = /^(?:trig|mute|solo|arm|sel|rstyle|rfull|rpat|preset|lvl|cut|send|res|morph):(\d+)(?::|$)/.exec(id))) return +m[1];
    if ((m = /^p:(\d+):/.exec(id))) return +m[1];
    if ((m = /^mac:(\d+):/.exec(id))) return +m[1];
    return null;
  }
  function catalogue(kind) {
    if (cats[kind]) return cats[kind];
    const G = (typeof REG !== 'undefined' && REG.cibles) ? REG.cibles() : [];
    const out = [], idx = {};
    for (const g of G) {
      for (const it of g.items || []) {
        const id = it && it[0]; if (!id || typeof id !== 'string') continue;
        let action = false, meta = null;
        try { action = CTRL.isAction(id); meta = action ? null : CTRL.meta(id); } catch (e) { action = false; meta = null; }
        if (kind === 'cont' && (action || !meta)) continue;
        if (kind !== 'cont' && !action && !meta) continue;
        // les groupes par piste (BOUTONS DE LA PISTE, PRINCIPAL, MACROS…) sont séparés par piste
        // et leurs options sont préfixées « T1 · » : le menu fermé reste lisible (SOLO ≠ SOLO).
        const tr = trackOfId(id), key = (g.g || '') + (tr != null ? '|t' + tr : '');
        let o = idx[key];
        if (!o) {
          const tn = tr != null ? ((typeof TB !== 'undefined' && TB.NAMES && TB.NAMES[tr]) || ('T' + (tr + 1))) : '';
          o = idx[key] = { g: tr != null ? (tn + ' · ' + (g.g || 'AUTRES')) : (g.g || ''), items: [] };
          out.push(o);
        }
        let lbl = String(it[1] != null ? it[1] : id).toUpperCase();
        if (tr != null && !(new RegExp('^T' + (tr + 1) + '\\b')).test(lbl)) lbl = 'T' + (tr + 1) + ' · ' + lbl;
        o.items.push([id, lbl]);
      }
    }
    cats[kind] = out;
    return out;
  }

  // -------------------------------------------------------------------------
  // Brouillons de page + statut
  // -------------------------------------------------------------------------
  let K = null, wrap = null, content = null, selPage = 'mix', selCtl = null, selLayer = 'normal', drafts = new Map(), confirmKey = '', flash = '', nextSel = null, tabEls = {}, statusEl = null;
  function draftFor(id) {
    let d = drafts.get(id);
    if (d) return d;
    const p = DATA.pages[id] || {}, b = baseOf(id);
    d = { nom: p.nom || b.n, vue: p.vue || b.sc, normal: cloneMap(p.normal), shift: cloneMap(p.shift), savedSig: '' };
    drafts.set(id, d);
    d.savedSig = canonPage(id, d);
    return d;
  }
  function canonMap(m) { return Object.keys(m || {}).sort().map((k) => [k, m[k].cible, m[k].nom || '']).filter((x) => x[1]).map((x) => x.join('\u0001')).join('\u0002'); }
  function canonPage(id, d) {
    const b = baseOf(id);
    return JSON.stringify({ nom: d.nom && cleanNom(d.nom) !== b.n ? cleanNom(d.nom) : '', vue: d.vue && d.vue !== b.sc ? d.vue : '', n: canonMap(d.normal), s: canonMap(d.shift) });
  }
  function isDirty(id) { return canonPage(id, draftFor(id)) !== draftFor(id).savedSig; }
  function statusText() {
    if (flash) return flash;
    if (!DATA.actif) return 'MODE PAR DÉFAUT ACTIF · les pages intégrées sont utilisées ; tes affectations perso restent enregistrées. ENREGISTRER LA PAGE (ou MAPPING PERSO) les réactive.';
    const d = draftFor(selPage), n = PAGES_SMC.indexOf(selPage) + 1, nm = cleanNom(d.nom) || baseOf(selPage).n;
    if (isDirty(selPage)) return '■' + n + ' « ' + nm + ' » · MODIFICATIONS NON ENREGISTRÉES · touche ENREGISTRER LA PAGE.';
    if (pageHasCustom(selPage)) return '■' + n + ' « ' + nm + ' » · PAGE PERSONNALISÉE ENREGISTRÉE · active après redémarrage.';
    return '■' + n + ' « ' + nm + ' » · PAGE PAR DÉFAUT · aucune affectation perso.';
  }
  function updateStatus() {
    if (!statusEl) return;
    const dirty = isDirty(selPage);
    statusEl.textContent = statusText();
    statusEl.className = 'status' + ((!DATA.actif || dirty || confirmKey) ? ' warn' : '');
    if (tabEls[selPage]) tabEls[selPage].classList.toggle('dirty', dirty);
    document.querySelectorAll('.mapm button.go').forEach((b) => b.classList.toggle('dirty', dirty));
  }

  // affectation effective d'un contrôle (brouillon + défaut), pour l'affichage
  function effInfo(pg, ctl, layer) {
    const d = draftFor(pg), raw = (layer === 'shift' ? d.shift : d.normal)[ctl] || null;
    if (raw) return { text: ovName(raw, ''), perso: true, aucun: raw.cible === '-', raw };
    const def = (typeof PAGES.defaultLabel === 'function') ? PAGES.defaultLabel(pg, ctl, layer) : null;
    if (layer === 'shift') {
      if (def) return { text: def, perso: false, aucun: false, raw: null };
      const rn = d.normal[ctl] || null;
      if (rn) return { text: 'COMME NORMAL · ' + ovName(rn, ''), perso: true, aucun: rn.cible === '-', raw: rn, fromNormal: true };
      const dn = (typeof PAGES.defaultLabel === 'function') ? PAGES.defaultLabel(pg, ctl, 'normal') : null;
      return { text: dn || '—', perso: false, aucun: false, raw: null };
    }
    return { text: def || '—', perso: false, aucun: false, raw: null };
  }
  function defaultOpt(pg, ctl, layer) {
    const d = draftFor(pg);
    if (layer === 'shift') {
      const db = (typeof PAGES.defaultLabel === 'function') ? PAGES.defaultLabel(pg, ctl, 'shift') : null;
      if (db) return db;
      const rn = d.normal[ctl];
      if (rn) return 'COMME NORMAL · ' + ovName(rn, '');
      const dn = (typeof PAGES.defaultLabel === 'function') ? PAGES.defaultLabel(pg, ctl, 'normal') : null;
      return 'COMME NORMAL · ' + (dn || '—');
    }
    return (typeof PAGES.defaultLabel === 'function') ? (PAGES.defaultLabel(pg, ctl, 'normal') || '—') : '—';
  }
  // met à jour, sans reconstruire le panneau, le libellé du contrôle sélectionné pendant la saisie
  function refreshCtlLabels() {
    if (!selCtl) return;
    const en = effInfo(selPage, selCtl, 'normal'), es = effInfo(selPage, selCtl, 'shift'), info = selLayer === 'shift' ? es : en;
    const line = document.querySelector('.mapm .ctlform p.note');
    if (line) line.textContent = 'AFFECTATION ACTUELLE · NORMAL : ' + en.text + '  |  SHIFT : ' + es.text;
    const e = byId(selCtl), tip = (e ? e.label + ' · ' + e.src + ' · ' : '') + info.text;
    const chipEl = document.querySelector('.mapm .chip.sel');
    if (chipEl) {
      chipEl.textContent = e && e.fixed ? 'SHIFT (FIXE)' : info.text;
      chipEl.title = tip;
      chipEl.classList.toggle('perso', !!info.perso); chipEl.classList.toggle('aucun', !!info.aucun);
    }
    const fb = document.querySelector('.mapm .face button[data-ctl="' + selCtl + '"]');
    if (fb) {
      const raw = (selLayer === 'shift' ? draftFor(selPage).shift : draftFor(selPage).normal)[selCtl];
      fb.title = tip; fb.classList.toggle('done', !!raw); fb.classList.toggle('aucun', !!info.aucun);
    }
    if (tabEls[selPage]) tabEls[selPage].classList.toggle('dirty', isDirty(selPage));
    updateStatus();
  }

  // -------------------------------------------------------------------------
  // Actions de sauvegarde / remise à zéro / import-export
  // -------------------------------------------------------------------------
  function selectPage(id) { selPage = id; selCtl = null; confirmKey = ''; flash = ''; redraw(); }
  function selectCtl(id) { selCtl = id; confirmKey = ''; flash = ''; redraw(); }
  function setLayer(l) { selLayer = l; confirmKey = ''; flash = ''; redraw(); }
  function setMode(perso) {
    DATA.actif = !!perso; confirmKey = ''; flash = perso ? 'MAPPING PERSO ACTIF · tes pages personnalisées sont utilisées.' : 'MODE PAR DÉFAUT ACTIF · les pages d’origine sont utilisées ; tes affectations perso sont conservées.';
    save(); applyPages(); redraw();
  }
  function setBoot(on) {
    DATA.boot = !!on; confirmKey = ''; flash = '';
    if (!DATA.boot) DATA.bootPage = '';
    else if (!DATA.bootPage || !PAGES_SMC.includes(DATA.bootPage)) DATA.bootPage = selPage;
    save();
    const bp = DATA.bootPage;
    flash = DATA.boot
      ? ('DÉMARRAGE : ' + (bp ? 'PAGE ■' + (PAGES_SMC.indexOf(bp) + 1) + ' « ' + ((DATA.pages[bp] && DATA.pages[bp].nom) || baseOf(bp).n) + ' »' : 'LA PAGE ENREGISTRÉE') + ' SERA OUVERTE AU LANCEMENT.')
      : 'DÉMARRAGE : LE RÔLE CHOISIT LA PAGE D’OUVERTURE.';
    redraw();
  }
  function savePage() {
    const id = selPage, d = draftFor(id), b = baseOf(id);
    confirmKey = '';
    d.nom = cleanNom(d.nom) || b.n;
    d.normal = normMap(d.normal); d.shift = normMap(d.shift);
    const entry = {};
    if (d.nom !== b.n) entry.nom = d.nom;
    if (d.vue && d.vue !== b.sc && VUES.some((v) => v[0] === d.vue)) entry.vue = d.vue;
    if (Object.keys(d.normal).length) entry.normal = d.normal;
    if (Object.keys(d.shift).length) entry.shift = d.shift;
    if (Object.keys(entry).length) DATA.pages[id] = entry; else delete DATA.pages[id];
    DATA.actif = true;
    if (DATA.boot !== false) DATA.bootPage = id; else if (DATA.bootPage === id) DATA.bootPage = '';
    d.savedSig = canonPage(id, d);
    save(); applyPages();
    const n = PAGES_SMC.indexOf(id) + 1;
    flash = 'PAGE ■' + n + ' « ' + d.nom + ' » ENREGISTRÉE · ' + (DATA.boot !== false ? 'ACTIVE AU DÉMARRAGE' : 'MAPPING ACTIF AU DÉMARRAGE (PAGE D’OUVERTURE : RÔLE)') + '.';
    redraw();
  }
  function resetPage(id) {
    delete DATA.pages[id]; if (DATA.bootPage === id) DATA.bootPage = ''; drafts.delete(id); selCtl = null; confirmKey = '';
    save(); applyPages();
    flash = 'PERSONNALISATIONS DE LA PAGE ■' + (PAGES_SMC.indexOf(id) + 1) + ' EFFACÉES · les réglages d’origine sont intacts.';
    redraw();
  }
  function resetAll() {
    DATA.pages = {}; DATA.actif = true; DATA.bootPage = ''; drafts.clear(); selCtl = null; confirmKey = '';
    save(); applyPages();
    flash = 'TOUTES LES AFFECTATIONS PERSO SONT EFFACÉES · les six pages d’origine sont intactes.';
    redraw();
  }
  function exportMapping() {
    confirmKey = '';
    const out = { format: FORMAT, version: VERSION, date: new Date().toISOString(), actif: DATA.actif, boot: DATA.boot !== false, bootPage: DATA.bootPage || '', pages: DATA.pages };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const name = 'tambour-smc-mapping.json';
    try {
      if (K && K.download) K.download(blob, name);
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
      flash = 'MAPPING EXPORTÉ · ' + name; redraw();
    } catch (e) { flash = 'EXPORT IMPOSSIBLE'; redraw(); }
  }
  function importMapping() {
    confirmKey = '';
    if (!K || !K.pickFile) { flash = 'IMPORT INDISPONIBLE ICI'; redraw(); return; }
    K.pickFile('.json,application/json', (txt) => {
      let j = null; try { j = JSON.parse(txt); } catch (e) { j = null; }
      if (!j || (j.format !== FORMAT && !j.pages)) { flash = 'FICHIER ILLISIBLE : CE N’EST PAS UN MAPPING TAMBOUR·5'; redraw(); return; }
      const r = fromObject(j);
      DATA = r.data; migrated = false;
      save(); applyPages();
      if (r.cleanup && r.cleanup.length) purgeLegacy(r.cleanup);
      drafts.clear(); selCtl = null; confirmKey = '';
      flash = 'MAPPING IMPORTÉ · ' + Object.keys(DATA.pages).length + ' PAGE(S) PERSONNALISÉE(S).';
      redraw();
    });
  }
  function pick(id) { if (PAGES_SMC.includes(id)) nextSel = id; }
  // appelé après ROLE.boot() : ouvre au lancement la page enregistrée dans MAPPING (si DÉMARRAGE = PAGE ENREGISTRÉE)
  function afterBoot() {
    if (DATA.boot === false) return;
    const id = DATA.bootPage;
    if (!id || !PAGES_SMC.includes(id)) return;
    try { if (typeof PAGES !== 'undefined' && PAGES.go) PAGES.go(id, { quiet: true }); } catch (e) { /* page indisponible */ }
  }

  // -------------------------------------------------------------------------
  // Construction du panneau
  // -------------------------------------------------------------------------
  function chip(ctl, layer) {
    const e = byId(ctl), info = effInfo(selPage, ctl, layer);
    const b = el('button', 'chip' + (info.perso ? ' perso' : '') + (info.aucun ? ' aucun' : '') + (selCtl === ctl ? ' sel' : '') + (e && e.fixed ? ' fixe' : ''));
    b.type = 'button';
    b.dataset.ctl = ctl;
    b.textContent = e && e.fixed ? 'SHIFT (FIXE)' : info.text;
    b.title = (e ? e.label + ' · ' + e.src + ' · ' : '') + info.text;
    b.onclick = () => selectCtl(ctl);
    return b;
  }
  function ovRow(label, ids, layer) {
    const r = el('div', 'ovrow');
    r.append(el('span', 'k', label));
    ids.forEach((id) => r.append(chip(id, layer)));
    return r;
  }
  function faceButton(e) {
    const b = el('button', null, e.face);
    b.type = 'button';
    b.dataset.ctl = e.id;
    const info = effInfo(selPage, e.id, selLayer);
    const raw = (selLayer === 'shift' ? draftFor(selPage).shift : draftFor(selPage).normal)[e.id];
    b.title = e.label + ' · ' + e.src + ' · ' + info.text;
    if (raw) b.classList.add('done');
    if (info.aucun) b.classList.add('aucun');
    if (selCtl === e.id) b.classList.add('on');
    if (e.fixed) b.classList.add('fixe');
    b.onclick = () => selectCtl(e.id);
    return b;
  }
  function buildFace() {
    const face = el('div', 'face');
    const rowk = el('div', 'rowk');
    ELEMENTS.filter((e) => e.kind === 'knob').forEach((e) => rowk.append(faceButton(e)));
    face.append(rowk);
    const rowp = el('div', 'rowp');
    ELEMENTS.filter((e) => e.kind === 'push').forEach((e) => rowp.append(faceButton(e)));
    face.append(rowp);
    const strips = el('div', 'strips');
    for (let i = 1; i <= 8; i++) {
      const col = el('div', 'strip');
      ['M', 'S', 'R', 'SEL'].forEach((k) => col.append(faceButton(byId('btn_' + k + '_' + i))));
      const fb = faceButton(byId('fader_' + i)); fb.classList.add('f'); col.append(fb);
      strips.append(col);
    }
    face.append(strips);
    const rowb = el('div', 'rowb');
    NAV.forEach(([nm]) => rowb.append(faceButton(byId('tr_' + nm))));
    face.append(rowb);
    return face;
  }
  function buildForm() {
    const box = el('div', 'ctlform');
    if (!selCtl) { box.append(el('p', 'note', 'Touche un contrôle sur la façade ou dans la liste pour voir et modifier son affectation.')); return box; }
    const e = byId(selCtl); if (!e) return box;
    const layerTxt = selLayer === 'shift' ? 'SHIFT' : 'NORMALE';
    const head = el('div', 'ctlhead');
    head.append(el('b', null, e.label), el('span', null, ' · ' + e.src + ' · COUCHE ' + layerTxt));
    box.append(head);
    const en = effInfo(selPage, selCtl, 'normal'), es = effInfo(selPage, selCtl, 'shift');
    box.append(el('p', 'note', 'AFFECTATION ACTUELLE · NORMAL : ' + en.text + '  |  SHIFT : ' + es.text));
    if (e.fixed) {
      box.append(el('p', 'note', '▶ est le déclencheur SHIFT du SMC : il est fixe et ne se réaffecte pas. La touche SHIFT à l’écran fait la même chose.'));
      return box;
    }
    const d = draftFor(selPage), map = selLayer === 'shift' ? d.shift : d.normal, raw = map[selCtl] || null;
    const row = el('div', 'frow');
    // 1) cible
    const lab = el('label', null, 'AFFECTATION · COUCHE ' + layerTxt);
    const sel = el('select');
    const defOpt = el('option', null, 'PAR DÉFAUT · ' + defaultOpt(selPage, selCtl, selLayer)); defOpt.value = '';
    sel.append(defOpt);
    const noneOpt = el('option', null, 'AUCUN · NE RIEN FAIRE'); noneOpt.value = '-';
    sel.append(noneOpt);
    const cont = isCont(e), cat = catalogue(cont ? 'cont' : 'btn');
    let found = false;
    for (const g of cat) {
      const og = document.createElement('optgroup'); og.label = g.g || '';
      for (const [id, lbl] of g.items) {
        if (raw && raw.cible === id) found = true;
        const o = el('option', null, lbl); o.value = id; og.append(o);
      }
      sel.append(og);
    }
    if (raw && raw.cible !== '-' && !found) {
      const og = document.createElement('optgroup'); og.label = 'AFFECTATION ACTUELLE (HORS LISTE)';
      const o = el('option', null, ovName(raw, raw.cible)); o.value = raw.cible; og.append(o); sel.append(og);
    }
    sel.value = raw ? (raw.cible === '-' ? '-' : raw.cible) : '';
    if (sel.selectedIndex < 0) sel.value = '';
    sel.onchange = () => {
      const v = sel.value, map2 = selLayer === 'shift' ? draftFor(selPage).shift : draftFor(selPage).normal;
      if (!v) delete map2[selCtl];
      else if (v === '-') map2[selCtl] = { cible: '-' };
      else { const old = map2[selCtl]; map2[selCtl] = { cible: v, ...(old && old.nom ? { nom: old.nom } : {}) }; }
      confirmKey = ''; flash = ''; redraw();
    };
    lab.append(sel); row.append(lab);
    // 2) nom affiché (optionnel)
    const lab2 = el('label', null, 'NOM AFFICHÉ (OPTIONNEL)');
    const nm = el('input'); nm.type = 'text'; nm.maxLength = 32;
    nm.value = raw && raw.nom ? raw.nom : '';
    let ph = 'choisis d’abord une affectation';
    if (raw) { if (raw.cible === '-') ph = 'AUCUN'; else { try { ph = CTRL.label(raw.cible) || ''; } catch (err) { ph = ''; } } }
    nm.placeholder = ph;
    nm.disabled = !raw || raw.cible === '-';
    nm.oninput = () => {
      const map2 = selLayer === 'shift' ? draftFor(selPage).shift : draftFor(selPage).normal;
      if (!map2[selCtl]) return;
      const v = nm.value.trim();
      if (v) map2[selCtl].nom = v.slice(0, 32); else delete map2[selCtl].nom;
      confirmKey = ''; flash = ''; refreshCtlLabels();
    };
    nm.onchange = () => {
      const map2 = selLayer === 'shift' ? draftFor(selPage).shift : draftFor(selPage).normal;
      if (map2[selCtl]) {
        const v = nm.value.trim();
        if (v) map2[selCtl].nom = v.slice(0, 32); else delete map2[selCtl].nom;
      }
      confirmKey = ''; refreshCtlLabels();
    };
    lab2.append(nm); row.append(lab2);
    box.append(row);
    const brow = el('div', 'btnrow');
    const bDef = el('button', null, 'REVENIR AU DÉFAUT (CETTE COUCHE)');
    bDef.disabled = !raw;
    bDef.onclick = () => {
      const map2 = selLayer === 'shift' ? draftFor(selPage).shift : draftFor(selPage).normal;
      delete map2[selCtl]; confirmKey = ''; flash = ''; redraw();
    };
    brow.append(bDef);
    box.append(brow);
    box.append(el('p', 'note', 'L’affectation d’origine n’est jamais effacée : REVENIR AU DÉFAUT enlève seulement ta personnalisation pour cette couche. Les changements restent en brouillon jusqu’à ENREGISTRER LA PAGE.'));
    return box;
  }
  function buildPageHeader() {
    const d = draftFor(selPage), b = baseOf(selPage), n = PAGES_SMC.indexOf(selPage) + 1;
    const card = el('div', 'card');
    // onglets de page
    const tabs = el('div', 'pgs');
    tabEls = {};
    PAGES_SMC.forEach((id, k) => {
      const dd = draftFor(id), btn = el('button', id === selPage ? 'on' : '', '■' + (k + 1) + ' ' + (cleanNom(dd.nom) || baseOf(id).n));
      btn.type = 'button';
      if (isDirty(id)) btn.classList.add('dirty');
      btn.title = 'Page ■' + (k + 1) + ' · ' + (pageHasCustom(id) ? 'affectations personnalisées enregistrées' : 'page d’origine');
      btn.onclick = () => selectPage(id);
      tabEls[id] = btn; tabs.append(btn);
    });
    card.append(tabs);
    const row = el('div', 'frow2');
    const nmL = el('label', null, 'NOM DE LA PAGE');
    const nm = el('input'); nm.type = 'text'; nm.maxLength = 24; nm.value = d.nom || ''; nm.placeholder = b.n;
    nm.oninput = () => {
      d.nom = nm.value; confirmKey = ''; flash = '';
      if (tabEls[selPage]) tabEls[selPage].textContent = '■' + n + ' ' + (cleanNom(nm.value) || b.n);
      if (tabEls[selPage]) tabEls[selPage].classList.toggle('dirty', isDirty(selPage));
      updateStatus();
    };
    nm.onchange = () => {
      d.nom = cleanNom(nm.value) || b.n; nm.value = d.nom;
      if (tabEls[selPage]) tabEls[selPage].textContent = '■' + n + ' ' + d.nom;
      if (tabEls[selPage]) tabEls[selPage].classList.toggle('dirty', isDirty(selPage));
      updateStatus();
    };
    nmL.append(nm); row.append(nmL);
    const vL = el('label', null, 'VUE TAMBOUR DE LA PAGE');
    const vs = el('select');
    VUES.forEach(([v, t]) => { const o = el('option', null, t); o.value = v; vs.append(o); });
    vs.value = d.vue || b.sc;
    vs.onchange = () => { d.vue = vs.value; confirmKey = ''; flash = ''; redraw(); };
    vL.append(vs); row.append(vL);
    const bSave = el('button', 'go' + (isDirty(selPage) ? ' dirty' : ''), 'ENREGISTRER LA PAGE');
    bSave.onclick = savePage;
    const bReset = el('button', 'warn' + (confirmKey === 'page:' + selPage ? ' confirm' : ''), confirmKey === 'page:' + selPage ? 'CONFIRMER : EFFACER CETTE PAGE ?' : 'EFFACER MES PERSONNALISATIONS DE CETTE PAGE');
    bReset.onclick = () => {
      if (confirmKey === 'page:' + selPage) resetPage(selPage);
      else { confirmKey = 'page:' + selPage; flash = 'Touche à nouveau pour confirmer : les affectations perso de cette page seront effacées (les réglages d’origine restent).'; redraw(); }
    };
    row.append(bSave, bReset);
    card.append(row);
    const mode = el('div', 'moderow');
    mode.append(el('span', 'k', 'MODE'));
    const bP = el('button', DATA.actif ? 'on' : '', 'MAPPING PERSO'); bP.type = 'button'; bP.onclick = () => setMode(true);
    const bD = el('button', !DATA.actif ? 'on' : '', 'MODE PAR DÉFAUT'); bD.type = 'button'; bD.onclick = () => setMode(false);
    mode.append(bP, bD);
    card.append(mode);
    card.append(el('p', 'note', 'MODE PAR DÉFAUT : les six pages d’origine reprennent la main, sans rien effacer ; repasse en MAPPING PERSO pour réutiliser tes affectations. EFFACER MES PERSONNALISATIONS DE CETTE PAGE retire le nom, la vue et les affectations perso de cette page (les réglages d’origine restent intacts).'));
    const bootRow = el('div', 'moderow');
    bootRow.append(el('span', 'k', 'DÉMARRAGE'));
    const bp = DATA.bootPage;
    const bB1 = el('button', DATA.boot !== false ? 'on' : '', 'PAGE ENREGISTRÉE' + (DATA.boot !== false && bp ? ' · ■' + (PAGES_SMC.indexOf(bp) + 1) + ' ' + ((DATA.pages[bp] && DATA.pages[bp].nom) || baseOf(bp).n) : ''));
    bB1.type = 'button'; bB1.onclick = () => setBoot(true);
    const bB2 = el('button', DATA.boot === false ? 'on' : '', 'PAGE DU RÔLE');
    bB2.type = 'button'; bB2.onclick = () => setBoot(false);
    bootRow.append(bB1, bB2);
    card.append(bootRow);
    card.append(el('p', 'note', 'DÉMARRAGE : PAGE ENREGISTRÉE ouvre au lancement la dernière page enregistrée dans MAPPING (elle remplace la page de départ du rôle) ; PAGE DU RÔLE laisse le rôle choisir. Le mapping des pages est appliqué dans les deux cas.'));
    const lr = el('div', 'layerrow');
    card.append(lr);
    const bl = el('span', 'k', 'COUCHE'); lr.append(bl);
    const bN = el('button', selLayer === 'normal' ? 'on' : '', 'NORMALE'); bN.type = 'button'; bN.onclick = () => setLayer('normal');
    const bS = el('button', selLayer === 'shift' ? 'on' : '', 'SHIFT'); bS.type = 'button'; bS.onclick = () => setLayer('shift');
    lr.append(bN, bS, el('span', 'note', 'SHIFT = flèche ▶ du SMC ou touche SHIFT à l’écran, maintenue pendant l’appui. ▶ reste le déclencheur SHIFT (non réaffectable).'));
    card.append(el('p', 'note', 'La façade et la liste ci-dessous montrent la couche choisie : bleu = affectation perso, orange = contrôle sélectionné. Sans affectation perso, le comportement d’origine de la page s’applique.'));
    return card;
  }
  function buildOverview() {
    const layer = selLayer, box = el('div');
    box.append(el('div', 'sech', 'AFFECTATIONS ACTUELLES · COUCHE ' + (layer === 'shift' ? 'SHIFT' : 'NORMALE')));
    const ov = el('div', 'ov');
    [['M', 'M'], ['S', 'S'], ['R', 'R'], ['SEL', '■']].forEach(([row, lab]) => {
      ov.append(ovRow(lab, Array.from({ length: 8 }, (_, n) => 'btn_' + row + '_' + (n + 1)), layer));
    });
    ov.append(ovRow('MOLETTES', Array.from({ length: 8 }, (_, n) => 'knob_' + (n + 1)), layer));
    ov.append(ovRow('APPUI', Array.from({ length: 8 }, (_, n) => 'push_' + (n + 1)), layer));
    ov.append(ovRow('FADERS', Array.from({ length: 8 }, (_, n) => 'fader_' + (n + 1)), layer));
    box.append(ov);
    box.append(el('div', 'ovk', 'BOUTONS DU BAS'));
    const nr = el('div', 'ovnav');
    NAV.forEach(([nm]) => nr.append(chip('tr_' + nm, layer)));
    box.append(nr);
    return box;
  }
  function buildFooter() {
    const frag = el('div');
    frag.append(el('div', 'sech', 'ENREGISTRER / TRANSPORTER'));
    const status = el('div', 'status'); statusEl = status;
    frag.append(status);
    const brow = el('div', 'btnrow');
    const bSave = el('button', 'go' + (isDirty(selPage) ? ' dirty' : ''), 'ENREGISTRER LA PAGE'); bSave.type = 'button'; bSave.onclick = savePage;
    const bExp = el('button', null, 'EXPORTER LE MAPPING (JSON)'); bExp.type = 'button'; bExp.onclick = exportMapping;
    const bImp = el('button', null, 'IMPORTER UN MAPPING (JSON)'); bImp.type = 'button'; bImp.onclick = importMapping;
    const bAll = el('button', 'warn' + (confirmKey === 'all' ? ' confirm' : ''), confirmKey === 'all' ? 'CONFIRMER : TOUT EFFACER ?' : 'TOUT EFFACER (PAGES D’ORIGINE)');
    bAll.type = 'button';
    bAll.onclick = () => { if (confirmKey === 'all') resetAll(); else { confirmKey = 'all'; flash = 'Touche à nouveau pour confirmer : toutes les affectations perso seront effacées (les pages d’origine restent).'; redraw(); } };
    brow.append(bSave, bExp, bImp, bAll);
    frag.append(brow);
    frag.append(el('p', 'note', 'ENREGISTRER LA PAGE écrit le nom, la vue et les deux couches (NORMAL + SHIFT) dans le navigateur ; au redémarrage, la page est réappliquée automatiquement. L’export JSON garde tout le mapping (toutes les pages) ; l’import accepte aussi les anciens exports v1 (les affectations globales sont alors posées sur les 6 pages en couche NORMALE). En mode Mackie, une affectation perso de page est prioritaire sur une affectation MIDI apprise pour le même contrôle ; REVENIR AU DÉFAUT rend la main à l’affectation apprise et au comportement d’origine.'));
    return frag;
  }
  function draw() {
    const host = wrap && wrap.parentNode, top = host ? host.scrollTop : 0;
    content.textContent = '';
    const d = draftFor(selPage);
    content.append(el('p', null, 'Choisis une page ■1–■6, puis une couche : NORMALE ou SHIFT. La façade et la liste montrent l’affectation ACTUELLE de chaque contrôle ; touche un contrôle pour la modifier. Les réglages d’origine restent toujours en place : une affectation perso s’ajoute par-dessus, et REVENIR AU DÉFAUT ou EFFACER la retire.'));
    content.append(buildPageHeader());
    content.append(el('div', 'sech', 'FAÇADE SMC-MIXER · PAGE ■' + (PAGES_SMC.indexOf(selPage) + 1) + ' « ' + (cleanNom(d.nom) || baseOf(selPage).n) + ' »'));
    content.append(buildFace());
    content.append(buildOverview());
    content.append(el('div', 'sech', 'MODIFIER LE CONTRÔLE SÉLECTIONNÉ'));
    content.append(buildForm());
    content.append(buildFooter());
    updateStatus();
    if (host) host.scrollTop = top;
  }
  function redraw() { draw(); }

  // -------------------------------------------------------------------------
  // Panneau (appelé par ui-reglages.js)
  // -------------------------------------------------------------------------
  function panel(Kk) {
    K = Kk || {};
    drafts = new Map(); confirmKey = ''; flash = ''; statusEl = null; tabEls = {};
    selLayer = 'normal';
    if (nextSel && PAGES_SMC.includes(nextSel)) { selPage = nextSel; nextSel = null; } else selPage = (typeof PAGES !== 'undefined' && PAGES.cur && PAGES.D[PAGES.cur()]) ? PAGES.cur() : 'mix';
    selCtl = null;
    wrap = el('div', 'mapm');
    wrap.append(styles());
    content = el('div');
    wrap.append(content);
    draw();
    return [wrap];
  }

  return {
    panel, boot, afterBoot, applyPages, pick,
    resetPages: resetAll,
    override, data: () => DATA,
    pageCustom: (id) => DATA.actif && pageHasCustom(id),
    custom: pageHasCustom,
    // pour les essais automatiques
    _test: { fromObject, normMap, ELEMENTS, byId, physSig }
  };
})();
