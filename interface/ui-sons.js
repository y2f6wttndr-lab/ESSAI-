/* TAMBOUR·5 — interface : MOTEUR DE SON de chaque piste et banques d'ÉCHANTILLONS
 * Dans la bulle SONS (toucher Tn sur l'écran d'édition, ou appui long sur STYLE) :
 *   MOTEUR    BATTERIE (pistes 1–4) ; VOIX, FM, ANIMAUX, NAPPES, TB-303, Bassline, Text to speech, ÉCHANTILLONS
 *             (et tout module ajouté) sur N'IMPORTE QUELLE piste
 *   BANQUE    les banques gardées dans le navigateur · IMPORTER DES FICHIERS… (sons, .sf2, .sfz, .zip) · IMPORTER UN DOSSIER…
 *   ÉCHANTILLON  le son joué (KIT) ; JEU : UN ÉCHANTILLON ou CLAVIER (zones de la banque) · KIT → PISTES 1–4
 * On peut aussi glisser des fichiers ou un dossier sur l'écran : ils vont sur la piste choisie.
 * RÉGLAGES → MÉMOIRE : la liste des banques (taille, renommer, supprimer).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const SONS = (() => {
  'use strict';
  const ACCEPT = 'audio/*,.wav,.wave,.aif,.aiff,.aifc,.mp3,.ogg,.oga,.opus,.flac,.m4a,.aac,.caf,.webm,.sf2,.sfz,.zip';
  const toast = (t) => UI.toast(t);
  const mb = (b) => (b / 1048576 < 0.1 ? '<0,1' : (b / 1048576).toFixed(1).replace('.', ',')) + ' Mo';
  let busy = false;
  // [SAMPLE → PADS] découpe du sample sélectionné (bouton LOAD, ou CLAVIER pour un loop) : AUTO = points de coupe
  // analysés, 1/2 à 1/64 = nombre de morceaux égaux (2 à 64), répartis sur les pads du sampler.
  const DECOUPES = [{ n: 'AUTO', v: 'auto' }, { n: '1/2', v: 2 }, { n: '1/4', v: 4 }, { n: '1/8', v: 8 }, { n: '1/16', v: 16 }, { n: '1/32', v: 32 }, { n: '1/64', v: 64 }];
  const decoupe = () => { const v = ST.sonsDecoupe; return v === 'auto' || [2, 4, 8, 16, 32, 64].includes(v) ? v : 'auto'; };
  const estLoop = (B) => !!B && !!B.zones && B.zones.filter((z) => z && z.smp >= 0).length === 1;
  const aUnSon = (B) => !!B && !!B.zones && B.zones.some((z) => z && z.smp >= 0);
  // zone réellement choisie dans la banque : le sample sélectionné s'il sonne, sinon le premier sample plein
  const zoneSel = (i, B) => { const si = (ETAT.kit.v[i].p.smp | 0), z = B && B.zones[si]; return z && z.smp >= 0 ? si : (B && B.zones ? B.zones.findIndex((x) => x && x.smp >= 0) : -1); };
  let sliceBusy = false;
  // [DÉCOUPE AUTO] demande OUI / NON dans une bulle ; fermer par la croix vaut NON.
  function askPop(titre, texte) {
    return new Promise((res) => {
      let done = false;
      const fin = (v) => { if (done) return; done = true; res(v); };
      UI.pop(null, (p) => {
        p.classList.add('wide');
        p.append(UI.h('div', { class: 'pop-t' }, titre), UI.h('div', { class: 'pop-v' }, texte),
          UI.h('div', { class: 'pop-row' },
            UI.pbtn('OUI, RECADRER', () => { fin(true); UI.closePop(); }, 'warn'),
            UI.pbtn('NON, ANNULER', () => { fin(false); UI.closePop(); })));
      }, { onClose: () => fin(false) });
    });
  }

  // ---------- choisir un preset dans une SoundFont ----------
  function presetPicker(list, name) {
    return new Promise((res) => {
      let done = false; const fin = (v) => { if (done) return; done = true; UI.closePop(); res(v); };
      UI.pop(null, (p) => {
        p.classList.add('wide', 'sf2pick');
        p.append(UI.h('div', { class: 'pop-t' }, 'SOUNDFONT · ' + name.toUpperCase()), UI.h('div', { class: 'pop-v' }, list.length + ' PRESETS · CHOISISSEZ CELUI À IMPORTER (UN PRESET = UNE BANQUE)'));
        const g = UI.h('div', { class: 'pk-g sfl' });
        for (const P of list) g.append(UI.pbtn(String(P.bank).padStart(3, '0') + ':' + String(P.pre).padStart(3, '0') + ' ' + P.n.toUpperCase(), () => fin(P.k)));
        p.append(g, UI.h('div', { class: 'pop-row' }, list.length > 1 ? UI.pbtn('LES ' + Math.min(16, list.length) + ' PREMIERS', () => fin(list.slice(0, 16).map((x) => x.k))) : null, UI.pbtn('ANNULER', () => fin(null))));
      });
      const iv = setInterval(() => { if (done) { clearInterval(iv); return; } if (!document.querySelector('.sf2pick')) { clearInterval(iv); fin(null); } }, 400);
    });
  }

  // ---------- importer puis mettre sur une piste ----------
  async function importTo(files, i) {
    if (busy) { toast('IMPORT EN COURS…'); return null; }
    busy = true;
    try {
      const out = await SMP.importFiles(files, { progress: (t) => toast(t), onPreset: presetPicker });
      const B = out[0]; if (i != null && B) assign(i, B);
      toast(out.length > 1 ? out.length + ' BANQUES IMPORTÉES' : 'BANQUE « ' + B.name.toUpperCase() + ' » · ' + B.zones.length + ' SON' + (B.zones.length > 1 ? 'S' : '') + (i != null ? ' → T' + (i + 1) : ''));
      return out;
    } catch (e) { toast('IMPORT IMPOSSIBLE : ' + String(e.message || e).toUpperCase()); console.warn(e); return null; }
    finally { busy = false; }
  }
  function assign(i, B, smp) {
    if (ETAT.kit.v[i].type !== 'sample') TB.setType(i, 'sample');
    const inst = B.kind === 'instrument';
    TB.setParam(i, 'bank', B.id); TB.setParam(i, 'smp', smp == null ? 0 : smp);
    if (i >= 4) { TB.setParam(i, 'map', inst ? 1 : 0); TB.setParam(i, 'mode', inst ? 1 : 0); }
    TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
  }
  // JEU = CLAVIER : un loop (banque à un seul son) est découpé et copié sur les pads du sampler ; une banque
  // déjà découpée ou multi-zones garde le jeu normal des zones de la banque.
  // LOAD : charge toujours le sample sélectionné (zone choisie), même dans une banque multi-zones.
  function setClavier(i, v, reopen) {
    TB.setParam(i, 'map', v);
    if (v && estLoop(SMP.get(ETAT.kit.v[i].p.bank))) { TB.setParam(i, 'smp', 0); }
    TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
    if (reopen) reopen();
  }
  async function clavierLoop(i, B, reopen, ziChoisi) {
    if (sliceBusy) return;
    const zi = ziChoisi == null ? zoneSel(i, B) : ziChoisi, z = B.zones[zi];
    if (zi < 0 || !z || !B.samples[z.smp] || typeof PADS === 'undefined' || !PADS.ensure || typeof SMP.padSliceTo !== 'function') { setClavier(i, 1, reopen); return; }
    sliceBusy = true;
    try {
      await PADS.ensure();
      const pb = PADS.banks, srcIdx = pb.findIndex((x) => x && x.id === B.id);
      const es = ST.ech && typeof ST.ech === 'object' ? ST.ech : null;
      // [DÉCOUPE] la première slice part toujours de la première case de la matrice (banque A, pad 1),
      // donc de DO2 sur le clavier : on ne la décale plus sur le pad source ni sur la banque courante.
      const target = 0, dst = pb[target];
      if (!dst) throw new Error('banque de pads indisponible');
      const start = 0, suite = [];
      for (let k = 1; k < 4; k++) { const X = pb[(target + k) % 4]; if (X && X !== dst) suite.push(X); }
      const v = decoupe(), mode = v === 'auto' ? 'attaques' : 'grille', n = v === 'auto' ? 64 : v;
      // [DÉCOUPE AUTO > 64] ne pas tronquer en silence : proposer de recadrer le sample dans la page PADS.
      if (v === 'auto' && typeof SMP.autoCuts === 'function') {
        const maxSlices = Math.max(1, 64 - start);
        const cuts = SMP.autoCuts(B, zi, maxSlices + 1);
        if (cuts.length > maxSlices) {
          const oui = await askPop('SAMPLE TROP LONG',
            'Ce sample dépasse la capacité de la page PADS (' + maxSlices + ' slices, 64 au maximum) : la découpe automatique ne peut pas tout garder. Voulez-vous le recadrer dans le sample sur la page PADS ?');
          if (oui) {
            let bi = srcIdx, kk = zi;
            if (bi < 0) {
              try { await SMP.padSet(dst, start, B.samples[z.smp].buf, z.n); bi = target; kk = start; } catch (e) { bi = -1; }
            }
            if (bi >= 0) {
              const e = ST.ech && typeof ST.ech === 'object' ? ST.ech : (ST.ech = {});
              e.bank = bi; e.sel = bi * 16 + kk; e.vue = 1; if (i >= 4) e.track = i;
              CTRL.saveSoon();
              try { UI.show('sampler'); } catch (e) { /* rien */ }
            }
          }
          return;   // découpe annulée, avec ou sans ouverture du recadrage
        }
      }
      const c = await SMP.padSliceTo(B, zi, mode, n, dst, start, suite, true);
      if (!c) { setClavier(i, 1, null); return; }
      if (ETAT.kit.v[i].type !== 'sample') TB.setType(i, 'sample');
      TB.setParam(i, 'bank', dst.id); TB.setParam(i, 'map', 1); TB.setParam(i, 'mode', 0); TB.setParam(i, 'poly', 16); TB.setParam(i, 'smp', 0);
      TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
      // le sampler montre la banque qui vient de recevoir les tranches, premier pad de la découpe choisi
      if (es) { es.bank = target; es.sel = target * 16 + Math.min(15, start); if (i >= 4) es.track = i; }
      CTRL.saveSoon(); CTRL.audition(i);
    } catch (e) { console.warn('DÉCOUPE DU SAMPLE → PADS', e); setClavier(i, 1, null); }
    finally { sliceBusy = false; reopen(); }
  }
  // KIT → pistes 1–4 : grosse caisse, tom, caisse claire, charleston d'après les noms
  function kitToDrums(B) { const ord = SMP.kitOrder(B); for (let t = 0; t < 4; t++) assign(t, B, ord[t]); toast('KIT « ' + B.name.toUpperCase() + ' » SUR LES PISTES 1–4'); }
  function pick(dir, i) {
    const inp = UI.h('input', { type: 'file', multiple: true, accept: dir ? null : ACCEPT, style: 'display:none' });
    if (dir) { inp.webkitdirectory = true; inp.setAttribute('webkitdirectory', ''); }
    inp.addEventListener('change', () => { const f = [...inp.files]; inp.remove(); if (f.length) importTo(f, i); });
    document.body.append(inp); inp.click();
  }
  const canDir = () => 'webkitdirectory' in document.createElement('input') && !/iPad|iPhone|iPod/.test(navigator.userAgent);

  // ---------- dans la bulle SONS ----------
  function engineRow(p, i, reopen) {
    const kv = ETAT.kit.v[i], T = TB.types(i);
    p.append(UI.h('div', { class: 'pop-s' }, 'MOTEUR'), UI.seg(T.map((t) => ({ n: t.n, v: t.id })), kv.type, (v) => { if (v === ETAT.kit.v[i].type) return; TB.setType(i, v); UI.kitRev++; CTRL.emit('state', 'kit'); CTRL.audition(i); reopen(); }));
  }
  function bankUI(p, i, reopen) {
    const kv = ETAT.kit.v[i]; if (kv.type !== 'sample') return;
    const L = SMP.list(), B = SMP.get(kv.p.bank);
    p.append(UI.h('div', { class: 'pop-s' }, 'BANQUE'));
    if (L.length) p.append(UI.seg(L.map((b) => ({ n: b.name.toUpperCase().slice(0, 22) + ' · ' + b.zones.length, v: b.id })), kv.p.bank || '', (v) => { assign(i, SMP.get(v)); CTRL.audition(i); reopen(); }));
    else p.append(UI.h('div', { class: 'pop-v' }, 'Aucune banque. Importez des sons (WAV, AIFF, MP3, OGG, FLAC, M4A…), une SoundFont (.sf2), un SFZ ou un ZIP — ou glissez-les sur l’écran.'));
    p.append(UI.h('div', { class: 'pop-row' }, UI.pbtn('IMPORTER DES FICHIERS…', () => { UI.closePop(); pick(false, i); }), canDir() ? UI.pbtn('IMPORTER UN DOSSIER…', () => { UI.closePop(); pick(true, i); }) : null,
      B && B.kind === 'kit' && B.zones.length > 1 ? UI.pbtn('KIT → PISTES 1–4', () => { kitToDrums(B); reopen(); }) : null));
    if (B && B.pack) p.append(UI.h('div', { class: 'pop-v' }, 'SOUNDBANK · ' + B.packNom.toUpperCase() + (B.cat ? ' · ' + B.cat : '') + ' · ' + B.zones.length + ' SON' + (B.zones.length > 1 ? 'S' : '')));
    if (!B) return;
    if (i >= 4) {
      const loop = estLoop(B);
      // LOAD reste sur la ligne JEU, visible sans faire défiler le panneau ; la découpe choisie juste en dessous s'applique.
      p.append(UI.h('div', { class: 'pop-s' }, 'JEU'), UI.h('div', { class: 'pop-row' },
        UI.seg([{ n: 'UN ÉCHANTILLON (TRANSPOSÉ)', v: 0 }, { n: 'CLAVIER (ZONES DE LA BANQUE)', v: 1 }], kv.p.map | 0,
          (v) => { if (v === 1 && loop) clavierLoop(i, B, reopen); else setClavier(i, v, reopen); }),
        aUnSon(B) ? UI.pbtn('LOAD', () => clavierLoop(i, B, reopen, zoneSel(i, B))) : null));
      if (aUnSon(B)) {
        p.append(UI.h('div', { class: 'pop-s' }, 'DÉCOUPE DU SAMPLE'), UI.seg(DECOUPES, decoupe(), (v) => { ST.sonsDecoupe = v; CTRL.saveSoon(); }));
      }
    }
    if (B.zones.length > 1 && !(i >= 4 && kv.p.map === 1)) {
      p.append(UI.h('div', { class: 'pop-s' }, 'ÉCHANTILLON'));
      const g = UI.h('div', { class: 'pk-g smpl' });
      B.zones.slice(0, 128).forEach((z, k) => { const b = UI.pbtn(z.n.toUpperCase().slice(0, 18), () => { TB.setParam(i, 'smp', k); TB.commit(); UI.kitRev++; CTRL.audition(i); [...g.children].forEach((c, j) => c.classList.toggle('on', j === k)); }); b.classList.toggle('on', (kv.p.smp | 0) === k); g.append(b); });
      p.append(g);
    }
  }

  // ---------- [SAMPLES] arborescence du dossier TAMBOUR/SAMPLES + PRÉCOUTER ----------
  // Sur iPad : Documents/TAMBOUR/SAMPLES (Capacitor Filesystem, comme ui-dossier.js). Le dossier est
  // créé s'il manque, pour que les sons y soient déposés depuis l'app Fichiers.
  // Hors iPad : le bouton CHOISIR LE DOSSIER SAMPLES… demande un dossier au navigateur et en montre
  // l'arborescence. Toucher un son le charge sur la piste puis le joue ; PRÉCOUTER rejoue la piste.
  const AUDIO = /\.(wav|wave|aif|aiff|aifc|mp3|ogg|oga|opus|flac|m4a|aac|caf|webm)$/i;
  const SM_ROOT = 'TAMBOUR/SAMPLES';
  const smImported = new Map();            // « source|chemin » → id de la banque déjà importée
  let smProv = null, smTree = null, smLoading = false, smSel = '', smOpen = new Set(), smSeq = 0;
  const smFS = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem) || window.TAMBOUR_FS_ESSAI || null;
  function smB64(s) {
    const t = atob(String(s || '')), u = new Uint8Array(t.length);
    for (let k = 0; k < t.length; k++) u[k] = t.charCodeAt(k);
    return u.buffer;
  }
  function smFsProvider() {
    const F = smFS(); if (!F) return null;
    const pret = Promise.resolve().then(() => F.mkdir({ path: SM_ROOT, directory: 'DOCUMENTS', recursive: true })).catch(() => { /* déjà là */ });
    return {
      id: 'fs', kind: 'fs',
      async list(rel) { await pret; const r = await F.readdir({ path: SM_ROOT + (rel ? '/' + rel : ''), directory: 'DOCUMENTS' }); return (r && r.files) || []; },
      async get(rel) { await pret; const r = await F.readFile({ path: SM_ROOT + '/' + rel, directory: 'DOCUMENTS' }); return smB64(r && r.data); }
    };
  }
  // arborescence du dossier sur le disque : dossiers puis sons, triés par nom
  async function smWalk(prov, rel, depth, budget) {
    let L = []; try { L = await prov.list(rel); } catch (e) { L = []; }
    const dirs = [], files = [];
    for (const x of L || []) {
      const nm = typeof x === 'string' ? x : x && x.name; if (!nm || nm.charAt(0) === '.') continue;
      const dir = typeof x === 'string' ? !/\.[a-z0-9]+$/i.test(nm) : x.type === 'directory';
      if (dir) dirs.push(nm); else if (AUDIO.test(nm)) files.push(nm);
    }
    const tri = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    dirs.sort(tri); files.sort(tri);
    const out = [];
    for (const d of dirs) {
      if (++budget.n > 2000 || depth >= 8) break;
      const r2 = rel ? rel + '/' + d : d;
      out.push({ name: d, dir: true, rel: r2, kids: await smWalk(prov, r2, depth + 1, budget) });
    }
    for (const f of files) out.push({ name: f, dir: false, rel: rel ? rel + '/' + f : f });
    return out;
  }
  // arborescence depuis une liste de chemins (dossier choisi dans le navigateur)
  function smTreeOf(paths) {
    const root = { kids: [] };
    for (const rel of paths.slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))) {
      const seg = rel.split('/'); let n = root, sofar = '';
      for (let k = 0; k < seg.length; k++) {
        sofar = sofar ? sofar + '/' + seg[k] : seg[k];
        const leaf = k === seg.length - 1;
        let c = n.kids.find((x) => x.name === seg[k] && x.dir === !leaf);
        if (!c) { c = leaf ? { name: seg[k], dir: false, rel: sofar } : { name: seg[k], dir: true, rel: sofar, kids: [] }; n.kids.push(c); }
        n = c;
      }
    }
    return root.kids;
  }
  function smDraw(nodes, box, i, reopen) {
    for (const nd of nodes) {
      if (nd.dir) {
        const det = UI.h('details', { class: 'sm-d' });
        det.append(UI.h('summary', { class: 'sm-dir' }, nd.name.toUpperCase()));
        if (smOpen.has(nd.rel)) det.open = true;
        det.addEventListener('toggle', () => { if (det.open) smOpen.add(nd.rel); else smOpen.delete(nd.rel); });
        const kids = UI.h('div', { class: 'sm-kids' });
        if (nd.kids && nd.kids.length) smDraw(nd.kids, kids, i, reopen); else kids.append(UI.h('div', { class: 'sm-v' }, 'DOSSIER VIDE'));
        det.append(kids); box.append(det);
      } else {
        const b = UI.h('button', { class: 'sm-f' + (smSel === nd.rel ? ' on' : '') }, nd.name.toUpperCase());
        UI.press(b, { tap: () => smPick(nd.rel, i, reopen) });
        box.append(b);
      }
    }
  }
  async function smPick(rel, i, reopen) {
    if (busy) { toast('IMPORT EN COURS…'); return; }
    const prov = smProv; if (!prov) return;
    smSel = rel; busy = true;
    try {
      const cle = prov.id + '|' + rel;
      let B = smImported.has(cle) ? SMP.get(smImported.get(cle)) : null;
      if (!B) {
        toast('LECTURE · ' + rel.toUpperCase());
        const data = await prov.get(rel);
        const out = await SMP.importFiles([{ name: rel, get: async () => data }], { progress: (t) => toast(t) });
        B = out && out[0]; if (!B) throw new Error('aucun son lisible');
        smImported.set(cle, B.id);
      }
      assign(i, B); CTRL.audition(i);
    } catch (e) { toast('ÉCHANTILLON ILLISIBLE : ' + String(e.message || e).toUpperCase()); console.warn(e); }
    finally { busy = false; reopen(); }
  }
  function smPickFolder(reopen) {
    const inp = UI.h('input', { type: 'file', multiple: true, accept: ACCEPT, style: 'display:none' });
    inp.webkitdirectory = true; inp.setAttribute('webkitdirectory', '');
    inp.addEventListener('change', () => {
      const aud = [...inp.files].filter((f) => AUDIO.test(f.name)); inp.remove();
      if (!aud.length) { toast('AUCUN SON DANS CE DOSSIER'); return; }
      const map = new Map();
      for (const f of aud) {
        const parts = String(f.webkitRelativePath || f.name).split('/').filter(Boolean);
        if (parts.length > 1) parts.shift();            // retire le nom du dossier choisi
        map.set(parts.join('/'), f);
      }
      const id = 'local' + (++smSeq);
      smProv = { id, kind: 'local', get: async (rel) => { const f = map.get(rel); if (!f) throw new Error('fichier absent'); return await f.arrayBuffer(); } };
      smTree = smTreeOf([...map.keys()]); smSel = ''; smOpen = new Set(); reopen();
    });
    document.body.append(inp); inp.click();
  }
  function samplesUI(p, i, reopen) {
    const kv = ETAT.kit.v[i]; if (kv.type !== 'sample') return;
    const F = smFsProvider(); if (!smProv && F) smProv = F;
    if (smProv && !smTree && !smLoading) {
      const prov = smProv; smLoading = true;
      smWalk(prov, '', 0, { n: 0 })
        .then((t) => { if (smProv === prov) smTree = t; })
        .catch((e) => { if (smProv === prov) smTree = []; console.warn('dossier SAMPLES', e); })
        .finally(() => { smLoading = false; try { reopen(); } catch (e) { /* panneau fermé */ } });
    }
    const rf = UI.h('button', { class: 'sm-r' }, 'RAFRAÎCHIR');
    UI.press(rf, { tap: () => { smProv = smFsProvider() || smProv; smTree = null; smLoading = false; reopen(); } });
    p.append(UI.h('div', { class: 'sm-hd' }, UI.h('div', { class: 'pop-s' }, 'SAMPLES · TAMBOUR/SAMPLES'), rf));
    const box = UI.h('div', { class: 'sm-tree' });
    if (smTree && smTree.length) smDraw(smTree, box, i, reopen);
    else if (!smProv) box.append(UI.h('div', { class: 'sm-v' }, 'Dossier TAMBOUR/SAMPLES indisponible ici : choisissez le dossier « samples » sur l’appareil.'));
    else if (smLoading) box.append(UI.h('div', { class: 'sm-v' }, 'LECTURE DU DOSSIER SAMPLES…'));
    else box.append(UI.h('div', { class: 'sm-v' }, 'AUCUN SON DANS TAMBOUR/SAMPLES (WAV, AIFF, MP3, OGG, FLAC…)'));
    p.append(box);
    const row = UI.h('div', { class: 'pop-row' });
    row.append(UI.pbtn('▶ PRÉCOUTER', () => CTRL.audition(i)));
    if (!F) row.append(UI.pbtn('CHOISIR LE DOSSIER SAMPLES…', () => smPickFolder(reopen)));
    p.append(row, UI.h('div', { class: 'sm-cur' }, smSel ? 'SON · ' + smSel.toUpperCase() : 'AUCUN SON CHOISI DANS LE DOSSIER'));
  }

  // ---------- SONS DnB : générateur de basses Drum & Bass (moteur/dnb-presets.js) ----------
  // Dans le panneau SONS : sous-genre + GÉNÉRER. Le preset tiré est enregistré dans les tables
  // du moteur (STY.FPRE / presets du module Bassline) puis appliqué par TB_DNB.appliquer :
  // il rejoint la liste PRESETS et répond à PRESET ◀ ▶ comme un preset manuel.
  let dnbGenre = 'neurofunk';
  function dnbUI(p, i, reopen) {
    if (typeof TB_DNB === 'undefined') return;
    const G = [['NEUROFUNK', 'neurofunk'], ['LIQUID', 'liquid'], ['JUMP-UP', 'jump-up'], ['SUB HYBRIDE', 'hybride']];
    const gen = UI.pbtn('GÉNÉRER DnB', () => {
      try {
        const pre = TB_DNB.generer(1, { genre: dnbGenre })[0];
        if (!pre || !TB_DNB.appliquer(i, pre)) { toast('GÉNÉRATION DnB IMPOSSIBLE'); return; }
        ST.styles[i] = pre.style || '';
        toast('DnB · ' + pre.n);
        UI.kitRev++; CTRL.audition(i); reopen();
      } catch (e) { toast('DnB : ' + String(e.message || e).toUpperCase()); console.warn(e); }
    });
    p.append(UI.h('div', { class: 'pop-s' }, 'DNB · BASSE'),
      UI.seg(G.map(([n, v]) => ({ n, v })), dnbGenre, (v) => { dnbGenre = v; }),
      UI.h('div', { class: 'pop-row' }, gen),
      UI.h('div', { class: 'pop-v' }, 'Choisissez un sous-genre puis GÉNÉRER : un preset complet (moteur FM ou Bassline selon le tirage) s’applique à la piste et s’ajoute aux PRESETS et à PRESET ◀ ▶.'));
  }

  // ---------- glisser-déposer des fichiers ou d'un dossier sur l'écran ----------
  async function entries(items) {
    const out = [];
    const walk = (en, path) => new Promise((res) => {
      if (en.isFile) en.file((f) => { out.push({ name: path + f.name, get: () => f.arrayBuffer() }); res(); }, () => res());
      else if (en.isDirectory) { const r = en.createReader(), all = []; const rd = () => r.readEntries(async (es) => { if (!es.length) { for (const e of all) await walk(e, path + en.name + '/'); res(); } else { all.push(...es); rd(); } }, () => res()); rd(); }
      else res();
    });
    for (const it of items) { const en = it.webkitGetAsEntry && it.webkitGetAsEntry(); if (en) await walk(en, ''); else { const f = it.getAsFile && it.getAsFile(); if (f) out.push(f); } }
    return out;
  }
  function dropZone(el) {
    el.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); el.classList.add('drop'); } });
    el.addEventListener('dragleave', (e) => { if (e.target === el) el.classList.remove('drop'); });
    el.addEventListener('drop', async (e) => {
      if (!e.dataTransfer) return; e.preventDefault(); el.classList.remove('drop');
      const items = [...(e.dataTransfer.items || [])].filter((x) => x.kind === 'file');
      const files = items.length ? await entries(items) : [...e.dataTransfer.files];
      if (files.length) importTo(files, ST.sel);
    });
  }

  // ---------- RÉGLAGES → MÉMOIRE : banques ----------
  function manager() {
    const box = UI.h('div', { class: 'banks' }); let sig = '';
    const rb = (t, fn, c) => { const b = UI.h('button', { class: 'rbtn ' + (c || '') }, t); UI.press(b, { tap: fn }); return b; };
    const draw = () => {
      const L = SMP.list(), s = SMP.rev + '|' + L.length; if (s === sig) return; sig = s; box.textContent = '';
      box.append(UI.h('div', { class: 'rl' }, UI.h('span', { class: 'rk' }, 'ÉCHANTILLONS'), UI.h('div', { class: 'rv' },
        rb('IMPORTER DES FICHIERS…', () => pick(false, null)), canDir() ? rb('IMPORTER UN DOSSIER…', () => pick(true, null)) : null,
        UI.h('span', { class: 'rnote' }, L.length ? L.length + ' banque' + (L.length > 1 ? 's' : '') + ' · ' + mb(L.reduce((a, b) => a + b.size, 0)) + ' dans ce navigateur' : 'aucune banque'))));
      for (const B of L) {
        const used = ETAT.kit.v.map((kv, k) => (kv.type === 'sample' && kv.p.bank === B.id ? 'T' + (k + 1) : null)).filter(Boolean).join(' ');
        box.append(UI.h('div', { class: 'mrow bank' }, UI.h('span', { class: 'src' }, B.name.toUpperCase()), UI.h('span', { class: 'tg' }, (B.cat ? B.cat + ' · ' : '') + (B.kind === 'kit' ? 'KIT' : 'INSTRUMENT') + ' · ' + B.zones.length + ' SON' + (B.zones.length > 1 ? 'S' : '') + ' · ' + mb(B.size) + (used ? ' · ' + used : '') + (B.temp ? ' · NON GARDÉE' : '')),
          rb('→ T' + (ST.sel + 1), () => { assign(ST.sel, B); toast('« ' + B.name.toUpperCase() + ' » → T' + (ST.sel + 1)); }),
          B.kind === 'kit' && B.zones.length > 1 ? rb('KIT → T1–T4', () => kitToDrums(B)) : UI.h('span', {}, ''),
          rb('SUPPRIMER', () => UI.pop(null, (p) => { p.append(UI.h('div', { class: 'pop-t' }, 'SUPPRIMER « ' + B.name.toUpperCase() + ' » ?'), UI.h('div', { class: 'pop-v' }, used ? 'Les pistes ' + used + ' n’auront plus de son.' : 'La banque est effacée de ce navigateur.'),
            UI.h('div', { class: 'pop-row' }, UI.pbtn('SUPPRIMER', () => { SMP.remove(B.id); UI.closePop(); }, 'warn'), UI.pbtn('NON', UI.closePop))); }), 'warn')));
      }
      box.append(UI.h('p', { class: 'rpara' }, 'Les banques restent dans ce navigateur (le fichier projet ne garde que leur nom : sur un autre appareil, réimportez-les). Formats : WAV, AIFF, MP3, OGG, OPUS, FLAC, M4A… ; SoundFont .sf2 (un preset par banque) ; SFZ avec ses fichiers (dossier ou ZIP) ; ZIP. Plusieurs sons dont les noms portent une note (« Piano C4.wav ») deviennent un instrument jouable au clavier ; sinon un kit.'));
    };
    draw(); return { el: box, frame: draw };
  }
  return { engineRow, bankUI, dnbUI, samplesUI, importTo, assign, kitToDrums, pick, dropZone, manager, presetPicker };
})();
