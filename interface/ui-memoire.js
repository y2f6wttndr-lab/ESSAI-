/* TAMBOUR·5 — interface : MÉMOIRE (bouton de la barre du haut)
 * SONS : enregistrer le son d'une piste sous un nom, le recharger sur une piste du même type, le supprimer.
 *        La bibliothèque est commune à tous les projets de ce navigateur (et part avec l'export du projet).
 * MOTIF : les 64 mémoires de motifs de la piste sélectionnée (mêmes emplacements que la matrice MÉMOIRE).
 * PROJET : le projet complet (8 pistes) en fichier .json.
 * SÉQUENCES : 64 emplacements (pas, courbes, gamme, transposition, shuffle). JOUER charge la séquence (à la mesure suivante
 *        pendant la lecture) ; la séquence en cours garde ses modifications quand on change. ENREGISTRER copie la séquence
 *        en cours dans un emplacement ; VIDER le libère.
 * Chaque catégorie de bibliothèque (KITS, PATTERNS, SONGS) s'exporte et s'importe dans son propre fichier .json.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const MEM = (() => {
  'use strict';
  const { h, pop, pbtn, seg, toast } = UI;
  const KEY = 'tambour5.sons.v1';
  const TYPES = { drum: 'BATTERIE', voix: 'VOIX', fm: 'FM', animal: 'ANIMAUX', nappe: 'NAPPES' };
  let lib = null;
  function load() { if (lib) return lib; lib = STORE.lireJson(KEY, {}) || {}; return lib; }
  // [STOCKAGE] les SONS sont rangés dans le grand stockage du navigateur (IndexedDB, document « sons ») ; l'ancien rangement
  // (localStorage) n'est plus qu'une reprise : lu une fois, recopié, puis libéré. En mémoire, la bibliothèque reste synchrone.
  let big = false;
  function ecrireLocal() { const ok = STORE.ecrireJson(KEY, lib); if (!ok) toast('LIB NON PERSISTÉE (QUOTA)'); return ok; }
  function store() {
    if (big) { TB.lib.doc.put('sons', lib).catch(() => { big = false; if (!ecrireLocal()) toast('LIB NON PERSISTÉE (QUOTA)'); }); return true; }
    return ecrireLocal();
  }
  async function boot() {
    try { const d = await TB.lib.doc.get('sons'); const old = load();
      if (d && typeof d === 'object') { for (const t in old) d[t] = Object.assign({}, old[t], d[t] || {}); lib = d; }
      big = true; await TB.lib.doc.put('sons', lib); STORE.retirer(KEY);
    } catch (e) { big = false; }
    return big;
  }
  setTimeout(() => { boot(); }, 0);
  const names = (type) => Object.keys(load()[type] || {});
  // withMotif : le motif de la piste (pas, longueur, Div, Mult, sens) est rangé avec le son, dans _motif ; recharger le son rappelle aussi le motif
  function saveSound(i, name, withMotif) {
    const kv = TB.voice.get(i), t = kv.type; load();
    if (withMotif) { try { const T = TB.S.pat.t[i]; kv._motif = { s: JSON.parse(JSON.stringify(T.s)), len: T.len, div: T.div, mul: T.mul, mode: T.mode }; } catch (e) { toast('MOTIF NON ENREGISTRÉ'); return false; } }
    (lib[t] || (lib[t] = {}))[name] = kv; return store();
  }
  // [MÉMOIRE] le motif est déchiffré AVANT toute mutation : une donnée corrompue laisse la voix et le preset intacts.
  // `sansMotif` recharge le son seul (fusion de bibliothèque). Le son, son preset et son motif passent dans le même commit.
  function loadSound(i, name, sansMotif) {
    const kv = ETAT.kit.v[i], o0 = (load()[kv.type] || {})[name]; if (!o0) return false;
    let o, m;
    try { o = JSON.parse(JSON.stringify(o0)); } catch (e) { toast('SON CORROMPU : ' + name); return false; }
    m = o._motif; delete o._motif;
    if (m != null && !sansMotif) {
      if (typeof m !== 'object' || !Array.isArray(m.s)) { toast('MOTIF CORROMPU : ' + name); return false; }
      try { m = { s: JSON.parse(JSON.stringify(m.s)), len: m.len, div: m.div, mul: m.mul, mode: m.mode }; } catch (e) { toast('MOTIF CORROMPU : ' + name); return false; }
    }
    o.preset = name;
    const ok = TB.voice.set(i, o, () => {
      if (!m || sansMotif) return;
      const T = TB.S.pat.t[i]; T.s = JSON.parse(JSON.stringify(m.s)); T.len = m.len; T.div = m.div; T.mul = m.mul; T.mode = m.mode; TB.seq.resync(i);
    });
    if (ok) { TB.save(); CTRL.emit('all'); }
    return ok;
  }
  function delSound(type, name) { load(); if (!lib[type]) return false; delete lib[type][name]; return store(); }
  // [MÉMOIRE] type validé par le moteur (les modules ajoutent des types que la table TYPES d'affichage ne connaît pas)
  // [BUNDLE] la liste blanche du rôle est lue dans TB.types(0) (elle inclut les modules permis) ; repli sur la table historique.
  function typeOK(t) { try { return typeof TB.types === 'function' && TB.types(0).some((x) => x.id === t); } catch (e) { return Object.prototype.hasOwnProperty.call(TYPES, t); } }
  // [MÉMOIRE] fusion (projet) : seules les entrées valides sont gardées ; les pistes dont le son vient d'être
  // remplacé sont rechargées du son (pas du motif) pour que ce qui est affiché corresponde à ce qui joue.
  function merge(o) {
    if (!o || typeof o !== 'object') return { n: 0, ignores: 0, pistes: 0, stocke: false };
    load(); const noms = {}; let n = 0, ignores = 0;
    for (const t in o) {
      if (!typeOK(t)) { ignores++; continue; }
      const src = o[t]; if (!src || typeof src !== 'object' || Array.isArray(src)) { ignores++; continue; }
      for (const nm in src) {
        const kv = src[nm]; if (!TB.voice.validate(kv, t)) { ignores++; continue; }
        let copie; try { copie = JSON.parse(JSON.stringify(kv)); } catch (e) { ignores++; continue; }
        (lib[t] || (lib[t] = {}))[nm] = copie; n++; (noms[t] || (noms[t] = new Set())).add(nm);
      }
    }
    const stocke = store(); let pistes = 0;
    for (let i = 0; i < 8; i++) {
      const kv = ETAT.kit.v[i], nm = kv.preset;
      if (nm && noms[kv.type] && noms[kv.type].has(nm) && loadSound(i, nm, true)) pistes++;
    }
    if (pistes) CTRL.emit('all');
    toast(n + ' SONS IMPORTÉS' + (ignores ? ' · ' + ignores + ' IGNORÉ' + (ignores > 1 ? 'S' : '') : '') + (pistes ? ' · ' + pistes + ' PISTE' + (pistes > 1 ? 'S' : '') + ' MISE' + (pistes > 1 ? 'S' : '') + ' À JOUR' : ''));
    return { n, ignores, pistes, stocke };
  }
  // [MÉMOIRE › SONS] fichier de la bibliothèque des sons : {format, sons:{type:{nom:voix}}}. Accepte aussi un projet complet.
  function sonsJSON() { return JSON.stringify({ format: 'tambour5-sons', version: 1, date: Date.now(), sons: load() }); }
  function mergeSonsFile(txt) {
    let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('Fichier JSON illisible'); }
    let o = null;
    if (j && j.format === 'tambour5-sons' && j.sons && typeof j.sons === 'object') o = j.sons;
    else if (j && j.format === 'tambour5-projet' && j.interface && j.interface.sons) o = j.interface.sons;
    else if (j && typeof j === 'object' && !Array.isArray(j)) o = j;
    if (!o) throw new Error('Fichier de sons invalide');
    return merge(o);
  }
  function freeName(i) {
    const kv = ETAT.kit.v[i], base = kv.preset || (kv.style ? kv.style.toUpperCase() : TB.NAMES[i]);
    const ex = new Set(names(kv.type)); let n = 1, nm = String(base).toUpperCase().slice(0, 18);
    while (ex.has(nm + ' ' + n)) n++; return nm + ' ' + n;
  }
  function download(txt, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function pickJson(fn) {
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
    f.onchange = () => { const x = f.files && f.files[0]; if (!x) return; x.text().then(fn).catch((e) => toast('IMPORT IMPOSSIBLE : ' + e.message)); };
    f.click();
  }

  const TABS = [['sons', 'SONS'], ['kits', 'KITS'], ['patterns', 'PATTERNS'], ['motif', 'MOTIF'], ['songs', 'SONGS'], ['projet', 'PROJET'], ['boucles', 'BOUCLES'], ['ambiances', 'AMBIANCES']];
  // [BUNDLE] les rôles à liste blanche n'ont pas le DJ : la mémoire des boucles DJ n'est pas proposée.
  const sansDJ = () => { try { return !!(typeof ROLE !== 'undefined' && ROLE.get(ROLE.cur()).sons); } catch (e) { return false; } };
  const LIBT = { kit: ['KIT', 'LES SONS DU KIT'], pattern: ['PATTERN', 'TOUT LE PATTERN EN COURS : SÉQUENCE, 8 SONS, COUCHES, PISTES ACTIVES, EFFETS, TEMPO, LANCEMENT'], song: ['SONG', 'LE PROJET ENTIER : 64 SÉQUENCES AVEC LEURS SONS, TEMPO, MIDI'] };
  let loopBars = 4, tab = 'sons', mode = 0, track = null, delMode = false, confirmK = -1, ambCur = '', kitPistes = 8, motifMode = 0, motifConfirmK = -1;
  function open(anchor) {
    if (tab === 'boucles' && sansDJ()) tab = 'sons';
    // [PISTE] SONS et MOTIF s'ouvrent sur la piste sélectionnée dans l'application ; KITS sur 4 (batterie) ou 8 pistes.
    track = ST.sel | 0;
    try { kitPistes = (TB.pistes.actives.filter(Boolean).length <= 4) ? 4 : 8; } catch (e) { kitPistes = 8; }
    pop(anchor, (p) => {
      p.classList.add('wide', 'xwide', 'mem');
      let sig = '', msig = '';
      const body = h('div', { class: 'mem-b' });
      const cells = [], motifCells = [];
      const trackPills = (n) => h('div', { class: 'pop-row' }, [...Array(n)].map((_, k) => h('span', { class: 'pbtn on' }, 'T' + (k + 1) + ' ' + TB.NAMES[k])));
      const head = h('div', { class: 'pop-row mem-head' }, h('span', { class: 'pop-t' }, 'MÉMOIRE'),
        seg((sansDJ() ? TABS.filter(([v]) => v !== 'boucles') : TABS).map(([v, n]) => ({ n, v })), tab, (v) => { const prev = tab; tab = v; confirmK = -1; motifConfirmK = -1; if ((v === 'sons' || v === 'motif') && prev !== v) track = ST.sel | 0; draw(); }));
      p.append(head, body);
      function draw() {
        body.textContent = ''; sig = ''; msig = ''; cells.length = 0; motifCells.length = 0;
        if (tab === 'sons') drawSons(); else if (tab === 'kits') drawLib('kit'); else if (tab === 'patterns') { drawSeqs(); drawLib('pattern'); } else if (tab === 'motif') drawMotifs(); else if (tab === 'songs') drawLib('song'); else if (tab === 'projet') drawProjet(); else if (tab === 'boucles') drawLoops(); else drawAmb();
      }
      // ---- boucles audio (voir sources/moteur/24-boucles.js) : enregistrées à la mesure, chargées dans les platines DJ (CHARGER) ----
      function drawLoops() {
        const st = h('div', { class: 'pop-v' }, ''), list = h('div', { class: 'pop-row' });
        body.append(h('div', { class: 'pop-s' }, 'ENREGISTRER LE SON DU LIVE · DÉPART UNE MESURE AVANT LA FIN DE LA PHRASE DE 4 · LA BOUCLE COMMENCE À LA PHRASE SUIVANTE'),
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'MESURES'), seg(['1', '2', '3', '4'].map((n) => ({ n, v: +n })), loopBars, (v) => { loopBars = v; }),
            pbtn('ENREGISTRER LA BOUCLE', () => { const r = TB.boucles.rec(loopBars); if (!r.ok) toast(r.err); }), pbtn('ANNULER', () => TB.boucles.cancel())),
          st, h('div', { class: 'pop-s' }, 'BANQUE DE BOUCLES (TOUCHER = EFFACER, EN DEUX FOIS)'), list);
        let conf = -1;
        const fill = async () => { list.textContent = ''; let L = []; try { L = await TB.boucles.list(); } catch (e) { list.append(h('div', { class: 'pop-v' }, 'Stockage indisponible sur cet appareil.')); return; }
          if (!L.length) list.append(h('div', { class: 'pop-v' }, 'Aucune boucle pour l’instant.'));
          L.forEach((b) => list.append(pbtn((conf === b.id ? 'EFFACER ? ' : '') + b.name, async () => { if (conf !== b.id) { conf = b.id; fill(); return; } await TB.boucles.del(b.id); conf = -1; fill(); }))); };
        fill();
        let lastSt = -1;
        const tick = () => { if (!st.isConnected) return; const S = TB.boucles.state();
          st.textContent = S.st === 1 ? 'EN ATTENTE · DÉPART DANS ' + S.wait.toFixed(1) + ' S' : S.st === 2 ? '● ENREGISTRE · ' + S.left.toFixed(1) + ' S' : S.st === 3 ? 'SAUVEGARDE…' : S.last ? 'DERNIÈRE : ' + S.last.name + ' (DJ › CHARGER)' : (TB.playing ? 'PRÊT' : 'LANCEZ LA LECTURE ▶ PUIS ENREGISTREZ');
          if (lastSt > 0 && S.st === 0) fill(); lastSt = S.st; setTimeout(tick, 150); };
        tick();
      }
      // ---- bibliothèque (sources/moteur/27-bibliotheque.js) : KITS, PATTERNS, SONGS par nom, dans le grand stockage du navigateur ----
      let libDel = false;
      function drawLib(kind) {
        const [T, what] = LIBT[kind], now = new Date(), def = T + ' ' + String(now.getDate()).padStart(2, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + ' ' + String(now.getHours()).padStart(2, '0') + 'H' + String(now.getMinutes()).padStart(2, '0');
        const inp = h('input', { class: 'mem-in', type: 'text', maxlength: '32', value: def, 'aria-label': 'Nom' });
        const list = h('div', { class: 'mem-grid' });
        const doSave = async () => { const nm = (inp.value || '').trim(); if (!nm) { toast('DONNEZ UN NOM'); return; }
          try { const extra = kind === 'kit' ? { pistes: kitPistes } : undefined; const n = await TB.lib.save(kind, nm, extra); toast(T + ' ENREGISTRÉ : ' + n + (kind === 'kit' ? ' · ' + kitPistes + ' PISTES' : '')); fill(); } catch (e) { toast('ENREGISTREMENT IMPOSSIBLE : ' + e.message); } };
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') doSave(); });
        body.append(h('div', { class: 'pop-s' }, 'ENREGISTRER ' + what), h('div', { class: 'pop-row' }, inp, pbtn('ENREGISTRER', doSave)));
        // [KITS 4 / 8 PISTES] 4 pistes = batterie (T1–T4) ; 8 pistes = batterie + pistes 5 à 8.
        if (kind === 'kit') body.append(h('div', { class: 'pop-s' }, 'PISTES DU KIT'),
          h('div', { class: 'pop-row' }, seg([{ n: '4 PISTES · BATTERIE', v: 4 }, { n: '8 PISTES · BATTERIE + T5–T8', v: 8 }], kitPistes, (v) => { kitPistes = v; draw(); })), trackPills(kitPistes));
        body.append(h('div', { class: 'pop-s' }, 'MES ' + T + 'S · ' + (libDel ? 'TOUCHEZ POUR SUPPRIMER' : 'TOUCHEZ POUR CHARGER')), list,
          h('div', { class: 'pop-row' }, pbtn(libDel ? 'TERMINER' : 'SUPPRIMER…', () => { libDel = !libDel; draw(); }, libDel ? 'on' : '')),
          h('div', { class: 'pop-s' }, 'FICHIER ' + T + ' (.json)' + (kind === 'kit' ? ' · ' + kitPistes + ' PISTES' : '')),
          h('div', { class: 'pop-row' },
            pbtn('EXPORTER', () => { TB.lib.export(kind).then((txt) => download(txt, 'tambour5-' + kind + 's.json')).catch((e) => toast('EXPORT IMPOSSIBLE : ' + e.message)); }),
            pbtn('IMPORTER', () => pickJson((t) => TB.lib.import(t, kind).then((r) => { toast(r.n + ' ' + T + 'S IMPORTÉ' + (r.n > 1 ? 'S' : '') + (r.ignores ? ' · ' + r.ignores + ' IGNORÉ' + (r.ignores > 1 ? 'S' : '') : '')); fill(); }).catch((e) => toast('IMPORT IMPOSSIBLE : ' + e.message))))));
        const fill = async () => { list.textContent = ''; let L = [];
          try { L = await TB.lib.list(kind); } catch (e) { list.append(h('div', { class: 'pop-v' }, 'Stockage indisponible sur cet appareil.')); return; }
          if (!L.length) list.append(h('div', { class: 'pop-v' }, 'Rien d’enregistré pour l’instant.'));
          L.forEach((x) => list.append(pbtn(x.name + (x.bpm ? ' · ' + x.bpm : '') + (kind === 'kit' ? ' · ' + (x.pistes === 4 ? 4 : 8) + ' PISTES' : ''), async () => {
            if (libDel) { await TB.lib.del(kind, x.name); toast(T + ' SUPPRIMÉ : ' + x.name); fill(); return; }
            try { await TB.lib.load(kind, x.name); UI.kitRev++; if (kind === 'kit') kitPistes = x.pistes === 4 ? 4 : 8;
              if (kind === 'pattern' || kind === 'song') CTRL.syncFromPattern(); else CTRL.applyMutes(); CTRL.emit('state', 'all'); toast(T + ' CHARGÉ : ' + x.name); if (kind === 'kit') draw(); }
            catch (e) { toast('CHARGEMENT IMPOSSIBLE : ' + e.message); } }))); };
        fill();
        if (kind === 'song') body.append(h('div', { class: 'pop-s' }, 'TOUTE LA BIBLIOTHÈQUE (KITS, PATTERNS, SONGS) EN UN FICHIER'), h('div', { class: 'pop-row' },
          pbtn('EXPORTER', () => { TB.lib.export().then((txt) => download(txt, 'tambour5-bibliotheque.json')).catch((e) => toast('EXPORT IMPOSSIBLE : ' + e.message)); }),
          pbtn('IMPORTER', () => pickJson((t) => TB.lib.import(t).then((r) => { toast(r.n + ' ÉLÉMENTS AJOUTÉS' + (r.ignores ? ' · ' + r.ignores + ' IGNORÉ' + (r.ignores > 1 ? 'S' : '') : '')); fill(); }).catch((e) => toast('IMPORT IMPOSSIBLE : ' + e.message)))),
          h('div', { class: 'mem-n' }, 'Charger un song remplace le projet en cours (↶ pour revenir). Les boucles audio restent dans BOUCLES.')));
      }
      // ---- motif : les 64 mémoires de la piste sélectionnée (TB.motif) ----
      function drawMotifs() {
        const i = track;
        body.append(h('div', { class: 'pop-s' }, 'PISTE'), seg([...Array(8)].map((_, k) => ({ n: 'T' + (k + 1) + ' ' + TB.NAMES[k], v: k })), i, (v) => { track = v; motifConfirmK = -1; draw(); }));
        body.append(h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'TOUCHER UN EMPLACEMENT POUR'),
          seg(['JOUER', 'ENREGISTRER ICI', 'VIDER'], motifMode, (v) => { motifMode = v; motifConfirmK = -1; })));
        const grid = h('div', { class: 'slots' });
        for (let k = 0; k < 64; k++) {
          const b = h('button', { class: 'slot' }, h('b', {}, String(k + 1)), h('span', {}, ''));
          UI.press(b, { tap: () => tapMotif(k) });
          grid.append(b); motifCells.push(b);
        }
        body.append(grid);
        body.append(h('div', { class: 'pop-s' }, 'FICHIER MOTIF · T' + (i + 1) + ' ' + TB.NAMES[i]), h('div', { class: 'pop-row' },
          pbtn('EXPORTER', () => download(JSON.stringify({ format: 'tambour5-motifs', version: 1, piste: i + 1, nom: TB.NAMES[i], date: Date.now(), slots: TB.motif.dump(i) }), 'tambour5-motifs-t' + (i + 1) + '.json')),
          pbtn('IMPORTER', () => pickJson((t) => {
            let j; try { j = JSON.parse(t); } catch (e) { toast('FICHIER ILLISIBLE'); return; }
            const slots = Array.isArray(j) ? j : (j && j.slots);
            if (!Array.isArray(slots)) { toast('FICHIER DE MOTIFS INVALIDE'); return; }
            if (!TB.motif.restore(i, slots)) { toast('IMPORT IMPOSSIBLE'); return; }
            TB.save(); UI.kitRev++; CTRL.syncFromPattern(); CTRL.emit('state', 'all'); toast('MOTIFS IMPORTÉS SUR T' + (i + 1)); draw();
          }))));
        body.append(h('div', { class: 'mem-n' }, 'Chaque emplacement garde le motif complet de la piste : pas, notes, accents, son et réglages de la piste. La matrice MÉMOIRE de la piste utilise les mêmes 64 emplacements.'));
      }
      function tapMotif(k) {
        const i = track, g = TB.motif.get(i), full = !!g.slots[k];
        if (motifMode === 0) {
          if (TB.motif.load(i, k)) { TB.save(); UI.kitRev++; CTRL.syncFromPattern(); CTRL.emit('pattern', i); toast('T' + (i + 1) + ' ← MOTIF ' + (k + 1) + ' (MOTIF COMPLET + SON)'); }
          else toast('MOTIF ' + (k + 1) + ' VIDE · ENREGISTRER ICI');
          return;
        }
        if (motifMode === 1) {
          if (full && motifConfirmK !== k) { motifConfirmK = k; toast('EMPLACEMENT ' + (k + 1) + ' PLEIN · TOUCHEZ ENCORE POUR REMPLACER'); return; }
          motifConfirmK = -1; TB.motif.store(i, k); TB.save(); toast('MOTIF ' + (k + 1) + ' ← T' + (i + 1) + ' (MOTIF COMPLET + SON)'); return;
        }
        if (!full) return;
        if (motifConfirmK !== k) { motifConfirmK = k; toast('TOUCHEZ ENCORE POUR VIDER L’EMPLACEMENT ' + (k + 1)); return; }
        motifConfirmK = -1; TB.motif.clear(i, k); TB.save(); toast('EMPLACEMENT ' + (k + 1) + ' VIDÉ');
      }
      // ---- projet complet : 8 pistes, fichier .json ----
      function drawProjet() {
        body.append(h('div', { class: 'pop-s' }, 'PROJET COMPLET · 8 PISTES · FICHIER .JSON'),
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'PISTES'), trackPills(8)));
        body.append(h('div', { class: 'pop-row' },
          pbtn('EXPORTER (.json)', async () => { try { const txt = await CTRL.projectJSON(); download(txt, ((ST.projet || 'projet').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'projet') + '.json'); toast('PROJET EXPORTÉ'); } catch (e) { toast('EXPORT IMPOSSIBLE : ' + e.message); } }),
          pbtn('IMPORTER (.json)', () => pickJson(async (t) => { try { await CTRL.loadProject(t); TB.save(); UI.kitRev++; CTRL.emit('state', 'all'); draw(); toast('PROJET CHARGÉ'); } catch (e) { toast('IMPORT IMPOSSIBLE : ' + e.message); } }))));
        body.append(h('div', { class: 'pop-s' }, 'NOUVEAU PROJET VIDE'), h('div', { class: 'pop-row' },
          pbtn('NOUVEAU PROJET VIDE', () => {
            if (typeof TB.projetVide !== 'function') { toast('NOUVEAU PROJET INDISPONIBLE'); return; }
            TB.projetVide(); if (typeof AUTO !== 'undefined' && AUTO.resetManual) AUTO.resetManual();
            CTRL.syncFromPattern(); TB.save(); UI.kitRev++; CTRL.emit('state', 'all'); draw();
            toast('NOUVEAU PROJET VIDE · PISTES, FX GLOBAUX, SONS ET SÉQUENCES RÉINITIALISÉS');
          }, 'warn')),
          h('div', { class: 'mem-n' }, 'Remet tous les réglages de piste, les effets globaux, les sons et les séquences à zéro. Les bibliothèques restent en place ; ↶ ramène le projet d’avant.'));
        body.append(h('div', { class: 'mem-n' }, 'Le projet complet contient les 8 pistes, les 64 séquences, les sons, les réglages MIDI et les bibliothèques. Charger un projet remplace le projet en cours (↶ pour revenir).'));
      }
      // ---- ambiances (presets intelligents, voir sources/moteur/22-ambiances.js) ----
      // [SECTIONS] les ambiances sont rangées par famille (moteur : AMB, champ g) : HIP-HOP, CLUB / ÉLECTRO, ROCK,
      // ATMOSPHÈRE. La famille vient du moteur : ajouter une ambiance dans AMB suffit, l'interface la range seule.
      function drawAmb() {
        body.append(h('div', { class: 'pop-s' }, 'UNE AMBIANCE RÈGLE LE TEMPO, LE SHUFFLE ET LES SONS DU KIT (LA PISTE 5 GARDE LE SIEN) · LES PAS NE CHANGENT PAS · ANNULER ↶ REVIENT AUX SONS D’AVANT'));
        const go = (id) => {
          const r = TB.ambiance.apply(id); if (!r) { toast('AMBIANCE INTROUVABLE'); return; }
          const a = TB.ambiance.list.find((x) => x.id === r); ambCur = r;
          // [STYLE] le sélecteur STYLE (écran d'édition) et le CARACTÈRE des 4 batteries suivent ce que l'ambiance
          // vient de tirer : SON DANS LE STYLE continue donc dans le même genre, au lieu de repartir au hasard.
          for (let i = 0; i < 8; i++) ST.styles[i] = ETAT.kit.v[i].style || '';
          for (let i = 0; i < 4; i++) ST.chars[i] = ETAT.kit.v[i].char || '';
          CTRL.saveSoon(); TB.save(); UI.kitRev++; CTRL.emit('state', 'all'); draw();
          if (a) toast('AMBIANCE ' + a.n.toUpperCase() + ' · ' + a.bpm + ' BPM · LES PAS DU MOTIF NE CHANGENT PAS');
        };
        let grp = null, row = null;
        TB.ambiance.list.forEach((a) => {
          if (a.g !== grp) { grp = a.g; row = h('div', { class: 'pop-row' }); body.append(h('div', { class: 'pop-s' }, grp || 'PRESETS'), row); }
          row.append(pbtn(a.n.toUpperCase() + ' · ' + a.bpm + ' BPM', () => go(a.id), ambCur === a.id ? 'on' : ''));
        });
        body.append(h('div', { class: 'pop-s' }, 'AU HASARD'), h('div', { class: 'pop-row' }, pbtn('UNE AMBIANCE AU HASARD', () => go(''))));
        // [MOTIF DU STYLE] l'autre moitié du preset : les pas du genre de l'ambiance appliquée (moteur : ambientMotif)
        const gn = TB.ambiance.genre(), ga = TB.ambiance.list.find((x) => x.id === gn);
        body.append(h('div', { class: 'pop-s' }, 'MOTIF DU STYLE'),
          h('div', { class: 'pop-row' }, pbtn(ga ? 'MOTIF ' + ga.n.toUpperCase() + ' · 8 PISTES' : 'MOTIF DU STYLE · AU HASARD', () => {
            const g = TB.ambiance.motif(''), a = TB.ambiance.list.find((x) => x.id === g);
            TB.save(); UI.kitRev++; CTRL.emit('state', 'all'); draw();
            if (a) toast('MOTIF ' + a.n.toUpperCase() + ' · ' + (TB.S.pat.t[0].len | 0) + ' PAS · LES SONS NE CHANGENT PAS');
          })),
          h('div', { class: 'pop-s' }, 'LE MOTIF DU STYLE ÉCRIT LES 8 PISTES (PAS, NOTES, ACCENTS, RAHATS) DANS LE GENRE DE L’AMBIANCE APPLIQUÉE · LES SONS NE CHANGENT PAS · ANNULER ↶ REVIENT AU MOTIF D’AVANT'));
        body.append(h('div', { class: 'pop-s' }, 'L’ARPÈGE DE LA PISTE 6 (FM) EST PRÉPARÉ POUR CHAQUE AMBIANCE : ALLUMEZ-LE DANS CLAVIER › ARPÈGE.'),
          h('div', { class: 'pop-s' }, 'LES SECTIONS HIP-HOP, CLUB / ÉLECTRO ET ROCK TIRENT LEURS BATTERIES DANS LES STYLES DE GENRE (TECHNO KICK, TRAP 808, DNB SNARE…) : CES STYLES SONT AUSSI DANS STYLE (ÉCRAN D’ÉDITION), OÙ SON DANS LE STYLE EN TIRE UN AUTRE DU MÊME GENRE.'));
      }
      // ---- sons ----
      function drawSons() {
        const i = track, kv = ETAT.kit.v[i], list = names(kv.type);
        body.append(h('div', { class: 'pop-s' }, 'PISTE'), seg([...Array(8)].map((_, k) => ({ n: 'T' + (k + 1) + ' ' + TB.NAMES[k], v: k })), i, (v) => { track = v; delMode = false; draw(); }));
        const inp = h('input', { class: 'mem-in', type: 'text', maxlength: '24', value: freeName(i), 'aria-label': 'Nom du son' });
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') doSave(); });
        const doSave = () => {
          const nm = (inp.value || '').trim().toUpperCase().slice(0, 24); if (!nm) { toast('DONNEZ UN NOM AU SON'); return; }
          const ex = names(kv.type).includes(nm), ok = saveSound(i, nm);
          if (ok) { ETAT.kit.v[i].preset = nm; TB.save(); toast((ex ? 'SON REMPLACÉ : ' : 'SON ENREGISTRÉ : ') + nm); }
          draw();
        };
        body.append(h('div', { class: 'pop-s' }, 'ENREGISTRER LE SON DE T' + (i + 1) + ' ' + TB.NAMES[i] + ' (' + TYPES[kv.type] + ')'),
          h('div', { class: 'pop-row' }, inp, pbtn('ENREGISTRER', doSave)));
        setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-memoire', e); } }, 120);
        body.append(h('div', { class: 'pop-s' }, 'MES SONS ' + TYPES[kv.type] + ' (' + list.length + ')' + (list.length ? (delMode ? ' · TOUCHEZ UN SON POUR LE SUPPRIMER' : ' · TOUCHEZ POUR CHARGER SUR T' + (i + 1)) : '')));
        if (!list.length) body.append(h('div', { class: 'pop-v' }, 'Aucun son enregistré pour ce type de piste. Les sons enregistrés se rechargent sur toutes les pistes du même type (BATTERIE : T1 à T4).'));
        else {
          const grid = h('div', { class: 'mem-grid' });
          for (const nm of list.sort()) grid.append(pbtn(nm + ((lib[kv.type] || {})[nm] && lib[kv.type][nm]._motif ? ' + MOTIF' : ''), () => {
            if (delMode) { if (delSound(kv.type, nm)) toast('SON SUPPRIMÉ : ' + nm); draw(); return; }
            if (loadSound(i, nm)) { CTRL.audition(i); toast('T' + (i + 1) + ' ← ' + nm + ((lib[kv.type] || {})[nm]._motif ? ' (SON + MOTIF)' : '')); draw(); }
          }, (delMode ? 'warn ' : '') + (kv.preset === nm ? 'on' : '')));
          body.append(grid, h('div', { class: 'pop-row' }, pbtn(delMode ? 'TERMINER' : 'SUPPRIMER…', () => { delMode = !delMode; draw(); }, delMode ? 'on' : '')));
        }
        body.append(h('div', { class: 'pop-s' }, 'FICHIER DE LA BIBLIOTHÈQUE DES SONS (.json)'), h('div', { class: 'pop-row' },
          pbtn('EXPORTER', () => download(sonsJSON(), 'tambour5-sons.json')),
          pbtn('IMPORTER', () => pickJson((t) => { try { mergeSonsFile(t); draw(); } catch (e) { toast('IMPORT IMPOSSIBLE : ' + e.message); } }))));
        body.append(h('div', { class: 'mem-n' }, 'Les sons sont gardés dans le grand stockage de ce navigateur pour tous les projets. MÉMOIRE › SONS › EXPORTER et RÉGLAGES → MÉMOIRE → EXPORTER (projet) les emportent aussi.'));
      }
      // ---- séquences ----
      function drawSeqs() {
        cells.length = 0;
        body.append(h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'TOUCHER UN EMPLACEMENT POUR'),
          seg(['JOUER', 'ENREGISTRER ICI', 'VIDER'], mode, (v) => { mode = v; confirmK = -1; })));
        const grid = h('div', { class: 'slots' });
        for (let k = 0; k < 64; k++) {
          const b = h('button', { class: 'slot' }, h('b', {}, String(k + 1)), h('span', {}, ''));
          UI.press(b, { tap: () => tapSlot(k) });
          grid.append(b); cells.push(b);
        }
        body.append(grid);
        body.append(h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'LES SONS SUIVENT LE PATTERN'), seg(['NON', 'OUI'], TB.bank.withKit ? 1 : 0, (v) => { TB.bank.setWithKit(v); toast(v ? 'CHAQUE PATTERN RAPPELLE SES 8 SONS' : 'LES 8 SONS RESTENT QUAND ON CHANGE DE PATTERN'); })));
        body.append(h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'UN EMPLACEMENT VIDE DEVIENT'),
          seg(['UNE COPIE DE LA SÉQUENCE EN COURS', 'UNE SÉQUENCE VIDE'], TB.S.bankNew | 0, (v) => { TB.S.bankNew = v; TB.save(); })));
        body.append(h('div', { class: 'mem-n' }, 'Pendant la lecture, la séquence change à la mesure suivante. Les 16 touches les plus graves du CLAVIER (et d’un clavier MIDI) jouent les séquences 1 à 16 ; le SONG et ces 64 emplacements donnent accès aux 64 séquences. La séquence en cours garde ses modifications quand on passe à une autre.'));
      }
      function tapSlot(k) {
        const full = !!TB.bank.list[k];
        if (mode === 0) { TB.bank.load(k, false); CTRL.applyMutes(); toast(TB.playing ? 'SÉQUENCE ' + (k + 1) + ' À LA MESURE SUIVANTE' : 'SÉQUENCE ' + (k + 1) + (full ? '' : (TB.S.bankNew ? ' (NOUVELLE, VIDE)' : ' (COPIE)'))); return; }
        if (mode === 1) {
          if (full && confirmK !== k && TB.bank.slot !== k) { confirmK = k; toast('EMPLACEMENT ' + (k + 1) + ' PLEIN · TOUCHEZ ENCORE POUR REMPLACER'); return; }
          confirmK = -1; TB.bank.store(k); toast('SÉQUENCE EN COURS → EMPLACEMENT ' + (k + 1)); return;
        }
        if (!full) return;
        if (confirmK !== k) { confirmK = k; toast('TOUCHEZ ENCORE POUR VIDER L’EMPLACEMENT ' + (k + 1)); return; }
        confirmK = -1; TB.bank.clear(k); toast('EMPLACEMENT ' + (k + 1) + ' VIDÉ');
      }
      const tick = (now) => {
        if (!p.isConnected) return; requestAnimationFrame(tick);
        if (tab === 'patterns' && cells.length) {
          const L = TB.bank.list, cur = TB.bank.slot, pend = TB.bank.pending, bl = Math.floor(now / 250) % 2;
          const s = cur + '|' + pend + '|' + bl + '|' + L.map((x) => (x ? 1 : 0)).join('');
          if (s === sig) return; sig = s;
          cells.forEach((b, k) => {
            const x = L[k], len = x ? Math.max(...x.t.map((T) => T.len)) : 0, nAu = x ? x.t.reduce((a, T) => a + (T.au ? Object.keys(T.au).length : 0), 0) : 0;
            b.classList.toggle('full', !!x); b.classList.toggle('cur', k === cur); b.classList.toggle('pend', k === pend && !!bl);
            b.lastChild.textContent = k === pend ? 'ATTENTE' : x ? len + ' PAS' + (nAu ? ' · ∿' + nAu : '') : 'VIDE';
          });
        } else if (tab === 'motif' && motifCells.length) {
          const g = TB.motif.get(track), cur = g.slot, sl = g.slots, bl = Math.floor(now / 250) % 2;
          const s = track + '|' + cur + '|' + bl + '|' + sl.map((x) => (x ? 1 : 0)).join('');
          if (s === msig) return; msig = s;
          motifCells.forEach((b, k) => {
            const x = sl[k];
            b.classList.toggle('full', !!x); b.classList.toggle('cur', k === cur);
            b.lastChild.textContent = x ? x.len + ' PAS' + (x.notes ? ' · ' + x.notes + ' NOTE' + (x.notes > 1 ? 'S' : '') : '') : 'VIDE';
          });
        }
      };
      requestAnimationFrame(tick);
      draw();
    }, { cls: 'mem-pop' });
  }
  return { open, boot, lib: () => load(), merge, saveSound, loadSound, names, freeName, sonsJSON, mergeSonsFile };
})();
