/* TAMBOUR·5 — interface : les 6 PAGES du SMC-Mixer (et de l'écran)
 *
 * Une page = une façon de se servir du SMC. La page est la même sur le SMC et sur l'iPad :
 *   toucher un onglet en haut de l'écran change ce que font les boutons du SMC ; choisir une page sur le SMC change l'écran.
 *   Sans SMC, tout marche pareil au doigt (onglets, ligne d'aide sous les onglets, touches des tranches).
 *
 *   ■1 MIXEUR · ■2 ÉDITION · ■3 CLAVIER · ■4 EFFETS · ■5 MORPHING · ■6 RÉGLAGES
 *
 * Sur le SMC : ⏪ = MODE (les carrés ■1–■6 montrent les pages, celle en cours clignote ; un carré choisit, ⏪ annule) ;
 *   « » = page précédente / suivante ; la flèche ▶ du SMC (note 99) bascule le SHIFT de TAMBOUR à la place de sa
 *   fonction de navigation (même action que la touche SHIFT de la barre). Partout pareil : ⏵ lecture / arrêt · ⏸ enregistrement à la volée (tenir) · ⏺ enregistrement ·
 *   ▲ ▼ piste précédente / suivante · faders = niveaux (sauf MORPHING : son A → son B) · V-pot poussé = valeur par défaut.
 *   ◀ et ⏩ : selon la page (écrit sous les onglets). Le bouton SHIFT du boîtier n'envoie rien en MIDI.
 *   La touche SHIFT de la barre (la maintenir : ▶ = métronome, ↶ = rétablir) fait la même chose à l'écran.
 *   Pas d'appui long : chaque bouton fait une seule chose dans une page.
 *   Exception : page CLAVIER, SHIFT + S ouvre le SÉQUENCEUR 32 PAS (les 32 boutons deviennent les pas de la piste
 *   choisie ; SHIFT + S encore = pas 33–64) et SHIFT + M ou SEL rend le clavier 32 notes.
 *
 * Chaque page est un petit tableau à part (ci-dessous) : rangées de boutons M, S, R, ■ (SEL), molettes, faders, ◀ ▶ ⏩.
 *   rangée : { t: résumé, l(n): étiquette du bouton, on(n): voyant, down(n), up(n), id(n): cible MIDI learn }
 *   molettes : { t, l(n), id(n): cible réglée (relatif), d(n, pas): geste à part (renvoie false si non géré), ring(n): couronne 0–1, push(n) }
 *   nav : { le, ri, ff : { l, a(), on() } }
 * [MAPPING] RÉGLAGES › MAPPING pose par-dessus ces tableaux une surcouche perso, page par page et en
 *   deux couches (NORMALE / SHIFT) : voir « MAPPING PERSONNALISÉ DES PAGES » plus bas. Sans affectation
 *   perso, les tableaux ci-dessous restent la source unique du comportement d'origine.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const PAGES = (() => {
  'use strict';
  const toast = (t) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(t); };
  const fire = (a, on) => CTRL.fire(a, on);
  const now = () => performance.now();
  const blink = () => now() % 520 < 260;
  const fast = () => now() % 240 < 120;
  const kit = () => { if (typeof UI !== 'undefined') UI.kitRev++; };
  const clamp = TBX.clamp;
  const LIST = ['mix', 'edit', 'clav', 'fx', 'morph', 'reg'];
  const ROWS = ['M', 'S', 'R', 'SEL'];          // de haut en bas sur le SMC
  const BASE = { R: 0, S: 8, M: 16, SEL: 24 };   // notes Mackie des rangées
  const D = {};
  const row = (t, l, on, down, up, id) => ({ t, l, on, down, up, id });
  const acc = {};
  // accumulateur des molettes (certains réglages veulent plusieurs crans par pas)
  function ticks(k, s, need) { acc[k] = (acc[k] || 0) + s; if (Math.abs(acc[k]) < need) return 0; const d = Math.sign(acc[k]); acc[k] = 0; return d; }
  let saveT = 0;
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => { TB.commit(); TB.save(); }, 350); };

  // ================= MAPPING PERSONNALISÉ DES PAGES (RÉGLAGES › MAPPING) =================
  // ui-mapping.js branche ici la lecture des affectations perso. Une affectation se pose PAR-DESSUS
  // le comportement d'origine de la page (jamais à sa place) : sans affectation, la page reste intacte.
  // Deux couches par page : NORMALE et SHIFT (SHIFT tenu = flèche ▶ du SMC ou touche SHIFT à l'écran).
  // Contrôles : knob_1..8 · push_1..8 · fader_1..8 · btn_M_1..btn_SEL_8 · tr_play/pause/rec/mode/ff/bl/br/up/dn/le/ri.
  let customFn = null, customRev = 0;
  const customDown = new Map();          // page|contrôle → cible tenue (relâchée au note-off)
  function setCustom(fn, rev) {
    customFn = typeof fn === 'function' ? fn : null;
    customRev = rev == null ? customRev + 1 : rev;
    customDown.clear();
  }
  function layerNow() { return ST && ST.shift ? 'shift' : 'normal'; }
  function rawOv(page, ctl, layer) {
    if (!customFn) return null;
    try { const o = customFn(page || cur(), ctl, layer || layerNow()); return o && o.cible ? o : null; }
    catch (e) { return null; }
  }
  function ovLabel(ov, fallback) {
    if (!ov) return fallback || '';
    if (ov.nom) return String(ov.nom);
    if (ov.cible === '-') return 'AUCUN';
    let l = '';
    try { l = ov.cible ? CTRL.label(ov.cible) : ''; } catch (e) { l = ''; }
    return l && l !== '—' ? l : (fallback || String(ov.cible || ''));
  }
  function uniqList(a) { const s = []; for (const x of a) if (x && !s.includes(x)) s.push(x); return s; }
  const ctlIdRow = (row, n) => 'btn_' + row + '_' + (n + 1);
  const ctlKey = (page, ctl) => page + '|' + ctl;
  // raccourcis SHIFT d'origine des boutons de tranche : page CLAVIER (séquenceur 32 pas / retour clavier)
  function stripBuiltinShift(page, row) {
    if (page !== 'clav') return false;
    if (ST.clavSeq) return row === 'M' || row === 'S' || row === 'SEL';
    return row === 'S';
  }
  function stripShiftLabel() { return ST.clavSeq ? ('SÉQ. 32 PAS · PAGE ' + (ST.clavSeqPage ? '1–32' : '33–64')) : 'SÉQUENCEUR 32 PAS'; }
  function stripOv(page, row, n) {
    const ctl = ctlIdRow(row, n), layer = layerNow();
    if (layer === 'shift') {
      const s = rawOv(page, ctl, 'shift'); if (s) return s;
      if (stripBuiltinShift(page, row)) return null;
      return rawOv(page, ctl, 'normal');
    }
    return rawOv(page, ctl, 'normal');
  }
  // une molette / un fader ne pilote qu'un réglage continu (ou rien) ; une action n'y a pas de sens
  function ovCont(page, ctl) {
    let ov = layerNow() === 'shift' ? rawOv(page, ctl, 'shift') : null;
    if (!ov) ov = rawOv(page, ctl, 'normal');
    if (!ov) return null;
    if (ov.cible === '-') return ov;
    try { if (!CTRL.isAction(ov.cible) && CTRL.meta(ov.cible)) return ov; } catch (e) { /* cible périmée */ }
    return null;
  }
  function ovPush(page, n) {
    const ctl = 'push_' + (n + 1), layer = layerNow();
    return (layer === 'shift' ? rawOv(page, ctl, 'shift') : null) || rawOv(page, ctl, 'normal');
  }
  // undefined = le raccourci SHIFT d'origine (flèches → rangée S) doit faire son travail
  function navOv(page, nm, layer) {
    if (nm === 'ri') return null;
    const ctl = 'tr_' + nm, L = layer || layerNow();
    if (L === 'shift') {
      const s = rawOv(page, ctl, 'shift'); if (s) return s;
      if (SHIFT_S[nm] != null) return undefined;
      return rawOv(page, ctl, 'normal');
    }
    return rawOv(page, ctl, 'normal');
  }
  // --- exécution d'une affectation perso (boutons de tranche, boutons du bas, appui de molette) ---
  function startCustom(page, ctl, ov) {
    const k = ctlKey(page, ctl);
    if (!ov || !ov.cible || ov.cible === '-') { customDown.set(k, { target: null }); return; }
    if (CTRL.isAction(ov.cible)) { customDown.set(k, { target: ov.cible }); CTRL.fire(ov.cible, true); return; }
    customDown.set(k, { target: null });
    if (CTRL.meta(ov.cible)) { const x = CTRL.get01(ov.cible); CTRL.set01(ov.cible, Math.abs(x - 1) < 0.01 ? 0 : 1, 'midi'); }
  }
  function endCustom(page, ctl) {
    const k = ctlKey(page, ctl);
    if (!customDown.has(k)) return false;
    const h = customDown.get(k); customDown.delete(k);
    if (h && h.target) CTRL.fire(h.target, false);
    return true;
  }
  function customNav(page, nm, on) {
    if (nm === 'ri') return false;   // ▶ reste le déclencheur SHIFT (fixe)
    const ctl = 'tr_' + nm;
    if (!on && customDown.has(ctlKey(page, ctl))) { endCustom(page, ctl); CTRL.emit('state', 'btn'); return true; }
    const ov = navOv(page, nm, layerNow());
    if (!ov) return false;           // null ou undefined : comportement d'origine / raccourci SHIFT d'origine
    if (on) startCustom(page, ctl, ov);
    CTRL.emit('state', 'btn');
    return true;
  }
  // état des voyants pour une cible perso
  function mappedLed(ov) {
    if (!ov || !ov.cible || ov.cible === '-') return false;
    const id = ov.cible;
    let r = null; try { r = CTRL.resolve(id); } catch (e) { r = null; }
    if (!r) return false;
    if (!CTRL.isAction(id)) { const m = CTRL.meta(id); return !!m && CTRL.get01(id) >= 0.5; }
    const nm = String(r.name || ''), arg = r.arg, i = arg != null && !isNaN(+arg) ? +arg : ST.sel;
    switch (nm) {
      case 'mute': return !!ST.userMute[i];
      case 'solo': return !!ST.solo[i];
      case 'arm': return !!ST.arm[i];
      case 'sel': return ST.sel === i;
      case 'rec': return !!ST.rec;
      case 'recv': return !!ST.recHold;
      case 'play': case 'playstop': return !!TB.playing;
      case 'stop': return !TB.playing;
      case 'shift': return !!ST.shift;
      case 'metro': return !!(ST.metro && ST.metro.mode);
      case 'pg': return ['mix', 'edit', 'clav', 'fx', 'morph', 'reg'].includes(r.arg) && cur() === r.arg;
      case 'trig': return now() - (ST.flash[i] || 0) < 140;
      case 'pfxs': return !!(ETAT.kit && ETAT.kit.pfxs && ETAT.kit.pfxs[Math.max(0, Math.min(8, +arg | 0))]);
      case 'pfx': return !!(TB.pfx && TB.pfx.on && TB.pfx.on[Math.max(0, Math.min(15, +arg | 0))]);
      case 'edit': return ST.sel === i && !ST.fxMode;
      case 'trkfx': return ST.fxMode === 2 && ST.sel === i;
      case 'kbpin': return !!ST.kbPin;
      case 'pfxpage': return (ST.pfxPage | 0) === (+arg | 0);
      default: return false;
    }
  }
  // --- descriptions des affectations d'origine (affichage MAPPING + info) ---
  function tgtLabel(id, fallback) {
    if (!id) return fallback || '';
    let l = ''; try { l = CTRL.label(id); } catch (e) { l = ''; }
    return l && l !== '—' ? l : (fallback || String(id));
  }
  // libellé d'un bouton de tranche : la cible MIDI si elle existe, sinon l'étiquette réelle du bouton
  // (les rangées ÉDITION / RÉGLAGES changent de fonction à chaque colonne ; MORPHING / RÉGLAGES R changent de piste)
  function rowCtlLabel(B, n) {
    if (!B) return '';
    if (B.id) return tgtLabel(B.id(n), B.l ? B.l(n) : B.t);
    const l0 = B.l ? String(B.l(0)) : '', l1 = B.l ? String(B.l(1)) : '', base = B.l ? String(B.l(n)) : String(B.t || '');
    if (/^[\d·]+$/.test(base)) return (B.t ? B.t + ' · ' : '') + base;   // pas du séquenceur : « PAS 25–32 · 1 »
    return l0 !== l1 ? base : (base + ' · T' + (n + 1));
  }
  function navDefaultLabel(nm) {
    return { play: 'LECTURE / STOP', pause: 'ENREGISTREMENT À LA VOLÉE (TENIR)', rec: 'ENREGISTREMENT (ARMÉ)', mode: 'MODE · CHOISIR UNE PAGE', ri: 'SHIFT (DÉCLENCHEUR FIXE)',
      ff: 'ÉCRAN MIXEUR', bl: 'ÉCRAN ÉDITION CLAVIER', br: 'ÉCRAN EFFETS', up: 'ÉCRAN MORPHING', dn: 'ÉCRAN DJ', le: 'ÉCRAN SAMPLEUR' }[nm] || nm;
  }
  // couche demandée : décrit ce que fait le contrôle SANS affectation perso (null = pas de SHIFT d'origine)
  function defaultLabel(page, ctlId, layer) {
    const pg = page || cur(), L = layer || 'normal', P = D[pg] || D.mix;
    let m;
    if ((m = /^knob_(\d+)$/.exec(ctlId))) {
      if (L === 'shift') return null;
      const n = +m[1] - 1, V = P.vpot || {};
      return V.id && V.id(n) ? tgtLabel(V.id(n), V.l ? V.l(n) : txt(V.t)) : (V.l ? String(V.l(n)) : (txt(V.t) || 'MOLETTE ' + (n + 1)));
    }
    if ((m = /^fader_(\d+)$/.exec(ctlId))) {
      if (L === 'shift') return null;
      const n = +m[1] - 1, F = P.fader || {};
      return F.id ? tgtLabel(F.id(n), txt(F.t)) : (txt(F.t) || 'NIVEAU');
    }
    if (/^push_\d+$/.test(ctlId)) return L === 'shift' ? null : 'REMETTRE LA VALEUR PAR DÉFAUT';
    if ((m = /^btn_(M|S|R|SEL)_(\d+)$/.exec(ctlId))) {
      const row = m[1], n = +m[2] - 1, B = (P.rows || {})[row];
      if (!B) return null;
      if (L === 'shift') {
        if (!stripBuiltinShift(pg, row)) return null;
        if (pg === 'clav' && ST.clavSeq && (row === 'M' || row === 'SEL')) return 'CLAVIER 32 NOTES';
        return stripShiftLabel();
      }
      return rowCtlLabel(B, n);
    }
    if ((m = /^tr_(play|pause|rec|mode|ff|bl|br|up|dn|le|ri)$/.exec(ctlId))) {
      const nm = m[1];
      if (L === 'shift') {
        if (nm === 'ri' || SHIFT_S[nm] == null) return null;
        if (pg === 'clav') return stripShiftLabel();
        const n = SHIFT_S[nm], B = (P.rows || {}).S;
        if (!B) return null;
        return rowCtlLabel(B, n);
      }
      return navDefaultLabel(nm);
    }
    return null;
  }
  function stripSummary(pg, row, base) {
    const layer = layerNow(), parts = [];
    for (let n = 0; n < 8; n++) {
      const ctl = ctlIdRow(row, n);
      if (layer === 'shift') {
        const s = rawOv(pg, ctl, 'shift');
        if (s) { parts.push(ovLabel(s)); continue; }
        if (stripBuiltinShift(pg, row)) continue;
      }
      const nn = rawOv(pg, ctl, 'normal');
      if (nn) parts.push(ovLabel(nn));
    }
    return parts.length ? 'PERSO · ' + uniqList(parts).join(' · ') : base.t;
  }
  function contSummary(pg, kind, fallback) {
    const layer = layerNow(), parts = [];
    for (let n = 0; n < 8; n++) {
      const ctl = kind + '_' + (n + 1);
      const ov = (layer === 'shift' ? rawOv(pg, ctl, 'shift') : null) || rawOv(pg, ctl, 'normal');
      if (ov) parts.push(ovLabel(ov));
    }
    return parts.length ? 'PERSO · ' + uniqList(parts).join(' · ') : fallback;
  }
  // le mapping perso a-t-il pris en main cet événement ? (pour passer avant les affectations MIDI apprises)
  function customHandles(ev, page, nm) {
    if (!customFn || !ev) return false;
    const pg = page || cur();
    if (ev.type === 'note' && ev.on === false) {
      if (nm) { if (nm !== 'ri' && customDown.has(ctlKey(pg, 'tr_' + nm))) return true; }
      else if (ev.num <= 31 && customDown.has(ctlKey(pg, ctlIdRow(rowOf(ev.num), ev.num & 7)))) return true;
      else if (ev.num >= 32 && ev.num <= 39 && customDown.has(ctlKey(pg, 'push_' + (ev.num - 31)))) return true;
    }
    if (ev.type === 'pb') { const n = ev.ch - 1; return n >= 0 && n < 8 && !!ovCont(pg, 'fader_' + (n + 1)); }
    if (ev.type === 'cc') return ev.num >= 16 && ev.num <= 23 && !!ovCont(pg, 'knob_' + (ev.num - 15));
    if (ev.type !== 'note') return false;
    const n = ev.num;
    if (n >= 104 && n <= 112) return false;
    if (n >= 32 && n <= 39) return !!ovPush(pg, n - 32);
    if (n <= 31) return !!stripOv(pg, rowOf(n), n & 7);
    if (nm) { const ov = navOv(pg, nm, layerNow()); return ov !== null && ov !== undefined; }
    return false;
  }

  // ================= ■1 MIXEUR =================
  // molettes : FILTRE, PANO, ENVOI FX, MACRO 1–4 (◀ ▶ change)
  const MIXB = [{ n: 'FILTRE', id: (n) => 'cut:' + n }, { n: 'PANO', id: (n) => 'p:' + n + ':pan' }, { n: 'ENVOI FX', id: (n) => 'send:' + n }]
    .concat([0, 1, 2, 3].map((k) => ({ n: 'MACRO ' + (k + 1), id: (n) => 'mac:' + n + ':' + k, l: (n) => MACRO.name(n, k) })));
  const mixB = () => MIXB[((ST.mixBank | 0) % MIXB.length + MIXB.length) % MIXB.length];
  const faderLvl = (n) => (ST.smc === 'branche' && ST.smcSwap ? 'send:' + n : 'lvl:' + n);
  D.mix = {
    n: 'MIXEUR', sc: 'pistes',
    rows: {
      M: row('SOURDINE', () => 'MUTE', (n) => !!ST.userMute[n], (n) => fire('mute:' + n), null, (n) => 'mute:' + n),
      S: row('SOLO', () => 'SOLO', (n) => !!ST.solo[n], (n) => fire('solo:' + n), null, (n) => 'solo:' + n),
      R: row('ARMER L’ENREG.', () => 'REC', (n) => !!ST.arm[n], (n) => fire('arm:' + n), null, (n) => 'arm:' + n),
      SEL: row('CHOISIR LA PISTE', () => 'EDIT', (n) => ST.sel === n, (n) => fire('sel:' + n), null, (n) => 'sel:' + n)
    },
    vpot: { t: () => mixB().n, l: (n) => (mixB().l ? mixB().l(n) : mixB().n), id: (n) => mixB().id(n) },
    fader: { t: 'NIVEAU', id: faderLvl },
    nav: {
      le: { l: 'MOLETTES ◀', a: () => { ST.mixBank = ((ST.mixBank | 0) + MIXB.length - 1) % MIXB.length; toast('MOLETTES : ' + mixB().n); } },
      ri: { l: 'MOLETTES ▶', a: () => { ST.mixBank = ((ST.mixBank | 0) + 1) % MIXB.length; toast('MOLETTES : ' + mixB().n); } },
      ff: { l: 'TOUT RÉTABLIR', on: () => ST.userMute.some((x) => x) || ST.solo.some((x) => x),
        a: () => { ST.userMute.fill(0); ST.solo.fill(0); CTRL.applyMutes(); CTRL.commitSoon(); toast('SOURDINES ET SOLOS ENLEVÉS'); } }
    }
  };

  // ================= ■2 ÉDITION =================
  const epages = () => (ST.fxMode === 2 ? PARAMS.trackFxPages(ST.sel) : ST.fxMode ? PARAMS.FXPAGES : PARAMS.pages(ST.sel));
  const ES = [
    { l: 'SON', on: () => !ST.fxMode, a: () => { ST.fxMode = 0; ST.page = 0; } },
    { l: 'FX PISTE', on: () => ST.fxMode === 2, a: () => { ST.fxMode = 2; ST.page = 0; } },
    { l: 'FX GLOB.', on: () => !!ST.fxMode && ST.fxMode !== 2, a: () => { ST.fxMode = true; ST.page = 0; } },
    { l: 'STYLE', a: () => { fire('rstyle:sel'); kit(); } },
    { l: 'ALÉA', a: () => { fire('rfull:sel'); kit(); } },
    { l: 'MOTIF', a: () => fire('rpat:sel') },
    { l: '◀ PRESET', a: () => { fire('preset:sel:-1'); kit(); } },
    { l: 'PRESET ▶', a: () => { fire('preset:sel:+1'); kit(); } }];
  const sounding = (n) => now() - ST.flash[n] < 140;
  const short = (t) => t.replace('EFFETS PISTE · ', '').replace('OPÉRATEUR ', 'OP ').replace('BATTERIE', 'BATT.').split(' · ')[0].slice(0, 10);
  D.edit = {
    n: 'ÉDITION', sc: 'pistes',
    rows: {
      M: row('PAGE D’ÉDITION', (n) => { const p = epages()[n]; return p ? short(p.n) : '—'; }, (n) => ST.page === n,
        (n) => { if (n < epages().length) { ST.page = n; CTRL.emit('state', 'page'); } }),
      S: row('SON · FX · SONS', (n) => ES[n].l, (n) => !!(ES[n].on && ES[n].on()), (n) => { ES[n].a(); CTRL.emit('state', 'page'); }),
      R: row('JOUER (TENIR)', () => 'JOUER', sounding, (n) => fire('trig:' + n, true), (n) => fire('trig:' + n, false), (n) => 'trig:' + n),
      SEL: row('CHOISIR LA PISTE', () => 'EDIT', (n) => ST.sel === n, (n) => fire('sel:' + n), null, (n) => 'sel:' + n)
    },
    vpot: { t: () => {
      // [MATRICE] MOTIF, SEQ et CHAÎNE : les molettes montrent le séquenceur de leur mode (PISTE · PAS) ou les notes de la rangée.
      // Prédicat unique CTRL.seqPotActive — identique à celui de resolve('slot:n') : plus de divergence label / cible.
      const gm = ST.edGrid | 0;
      if (CTRL.seqPotActive && CTRL.seqPotActive()) return 'SÉQUENCEUR · ' + ((ST.page | 0) ? 'NOTES DE LA RANGÉE' : (gm === 3 ? 'CHAÎNE' : gm === 1 ? 'SEQ' : 'MOTIF') + ' · PISTE · PAS');
      const p = epages()[Math.min(ST.page, epages().length - 1)]; return 'RÉGLAGES · ' + (p ? p.n : ''); }, l: (n) => { const m = CTRL.meta('slot:' + n); return m ? m.lbl : '—'; }, id: (n) => 'slot:' + n },
    fader: { t: 'NIVEAU', id: faderLvl },
    nav: {
      le: { l: 'PAGE ◀', a: () => fire('page:-1') }, ri: { l: 'PAGE ▶', a: () => fire('page:+1') },
      ff: { l: 'SON ⇄ FX PISTE', on: () => ST.fxMode === 2, a: () => fire('trkfx:sel') }
    }
  };

  // ================= ■3 CLAVIER (piste choisie) =================
  // 4 rangées = 4 octaves de la gamme (■ en bas = la plus grave) ; voyant allumé = tonique (inversé quand on appuie)
  const held = new Set();
  function scale() { const t = TB.tonal.get(); return t.on ? { r: t.root | 0, i: TB.tonal.SCALES[t.sc].i } : { r: 0, i: [0, 2, 4, 5, 7, 9, 11] }; }
  const KROW = { SEL: 0, R: 1, S: 2, M: 3 };
  function kNote(rw, c) {
    // [SMC · ÉCHANTILLONS] sur une piste ÉCHANTILLONS/SLICE, les 32 boutons suivent exactement le clavier
    // (base de la piste + demi-tons) : un bouton = une case, sans sauter les touches noires.
    const kv = ETAT.kit.v[ST.sel];
    if (kv && (kv.type === 'sample' || kv.type === 'slice')) {
      const base = typeof KEYS !== 'undefined' && KEYS.baseOf ? KEYS.baseOf(ST.sel) : (typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36);
      const d = KROW[rw] * 8 + c, n = clamp(base + d, 0, 127);
      return { n, root: d % 12 === 0 };
    }
    const base = typeof KEYS !== 'undefined' && KEYS.baseOf ? KEYS.baseOf(ST.sel) : 48;
    const S = scale(), L = S.i.length, d = KROW[rw] * L + c;
    return { n: base + S.r + 12 * Math.floor(d / L) + S.i[d % L], root: d % L === 0 };
  }
  // [SÉQUENCEUR 32 PAS] les mêmes 32 boutons deviennent les pas de la piste choisie :
  //   ■ = pas 1–8 · R = 9–16 · S = 17–24 · M = 25–32 (et, page 2, 33–40 … 57–64).
  //   SHIFT + S entre dans le séquenceur (encore SHIFT + S : page 1 ⇄ page 2) ; SHIFT + M ou SEL rend le clavier 32 notes.
  //   Un appui allume / éteint le pas ; avec SHIFT, il pose l'accent. Le pas en cours de lecture clignote.
  const seqBase = () => (ST.clavSeqPage | 0) * 32;
  const seqStep = (rw, c) => seqBase() + KROW[rw] * 8 + c;
  function seqMode(on, page) {
    ST.clavSeq = on ? 1 : 0;
    if (page != null) ST.clavSeqPage = page ? 1 : 0;
    if (!ST.clavSeq) ST.clavSeqPage = 0;
    CTRL.saveSoon();
    return ST.clavSeq;
  }
  function seqTitre() {
    const T = TB.S.pat.t[ST.sel], a = seqBase() + 1, b = seqBase() + 32;
    return 'SÉQ. 32 PAS · T' + (ST.sel + 1) + ' · ' + a + '–' + b + ' / ' + (T.len | 0) + ' · SHIFT+S ' + (ST.clavSeqPage ? 'PAS 1–32' : 'PAS 33–64') + ' · SHIFT+M/SEL CLAVIER';
  }
  function seqToggle(rw, c) {
    // SHIFT + M ou SHIFT + SEL : le clavier 32 notes · SHIFT + S : page 1 ⇄ page 2 · sinon un appui allume / éteint le pas
    if (ST.shift && (rw === 'M' || rw === 'SEL')) { seqMode(0, 0); toast('CLAVIER 32 NOTES · T' + (ST.sel + 1) + ' · SHIFT+S = SÉQUENCEUR 32 PAS'); CTRL.emit('state', 'btn'); return; }
    if (ST.shift && rw === 'S') { seqMode(1, ST.clavSeqPage ? 0 : 1); toast(seqTitre()); CTRL.emit('state', 'btn'); return; }
    const i = ST.sel, T = TB.S.pat.t[i], k = seqStep(rw, c);
    if (k >= T.s.length) return;
    const st = T.s[k];
    st.on = st.on ? 0 : 1; if (!st.on) st.acc = 0;
    // allumer au-delà de la longueur allonge la piste, comme sur la matrice de l'écran
    if (st.on && k >= T.len) { T.len = Math.min(64, Math.ceil((k + 1) / 8) * 8); if (TB.seq && TB.seq.resync) TB.seq.resync(i); }
    toast('T' + (i + 1) + ' · PAS ' + (k + 1) + (st.on ? ' ON' : ' OFF'));
    if (typeof NET !== 'undefined' && NET.remote) NET.send('pas:' + i + ':' + k, !!st.on);
    CTRL.emit('pattern', i); saveSoon();
  }
  const sRow = (rw, t) => row(t,
    (c) => { const k = seqStep(rw, c); return k < (TB.S.pat.t[ST.sel].len | 0) ? String((k % 8) + 1) : '·'; },
    (c) => {
      const i = ST.sel, T = TB.S.pat.t[i], k = seqStep(rw, c);
      if (k >= T.len) return false;
      const pos = TB.playing ? (ST.pos[i] | 0) : -1;
      if (k === pos) return blink();                      // le pas qui joue
      return !!T.s[k].on;
    },
    (c) => seqToggle(rw, c));
  let seqRows = null;
  const seqBuild = () => seqRows || (seqRows = { M: sRow('M', 'PAS 25–32'), S: sRow('S', 'PAS 17–24'), R: sRow('R', 'PAS 9–16'), SEL: sRow('SEL', 'PAS 1–8') });
  // relâche les touches tenues sur le SMC (page CLAVIER) quand on la quitte, y compris par le mode CLAVIER du SMC
  function stopClavKeys() { for (const k of [...held]) { held.delete(k); if (typeof KEYS !== 'undefined' && KEYS.stop) KEYS.stop('smc' + k); } }
  function kRow(rw, t) {
    const down = (c) => {
      // SHIFT + S : le séquenceur 32 pas ; SHIFT + M (déjà dans le séquenceur) : retour au clavier
      if (ST.shift && rw === 'S') { seqMode(1, 0); toast(seqTitre()); CTRL.emit('state', 'btn'); return; }
      held.add(rw + c); if (typeof KEYS !== 'undefined' && KEYS.start) KEYS.start('smc' + rw + c, kNote(rw, c).n, 0.85);
    };
    return row(t, (c) => PARAMS.note(kNote(rw, c).n), (c) => held.has(rw + c) !== kNote(rw, c).root, down,
      (c) => { held.delete(rw + c); if (typeof KEYS !== 'undefined' && KEYS.stop) KEYS.stop('smc' + rw + c); });
  }
  let clavRows = null;
  const clavBuild = () => clavRows || (clavRows = { M: kRow('M', 'OCTAVE 4 (AIGU)'), S: kRow('S', 'OCTAVE 3 · SHIFT = SÉQUENCEUR 32 PAS'), R: kRow('R', 'OCTAVE 2'), SEL: kRow('SEL', 'OCTAVE 1 (GRAVE)') });
  D.clav = {
    n: 'CLAVIER', sc: 'pistes',
    // [SÉQUENCEUR 32 PAS] les rangées changent selon le mode (clavier ou pas de la piste)
    get rows() { return ST.clavSeq ? seqBuild() : clavBuild(); },
    exit() { stopClavKeys(); if (typeof UI !== 'undefined' && UI.screens && UI.screens.clavier && UI.screens.clavier.stopAll) UI.screens.clavier.stopAll(); },
    vpot: { t: () => (ST.clavSeq ? seqTitre() : (() => { const p = PARAMS.pages(ST.sel)[Math.min(ST.page, PARAMS.pages(ST.sel).length - 1)]; return 'SON DE LA PISTE · ' + (p ? p.n : ''); })()), l: (n) => { const m = CTRL.meta('slot:' + n); return m ? m.lbl : '—'; }, id: (n) => 'slot:' + n },
    fader: { t: 'NIVEAU', id: faderLvl },
    nav: {
      le: { l: 'OCTAVE −', a: () => { if (typeof KEYS !== 'undefined' && KEYS.oct) KEYS.oct(-1); } }, ri: { l: 'OCTAVE +', a: () => { if (typeof KEYS !== 'undefined' && KEYS.oct) KEYS.oct(1); } },
      // ⏩ garde son rôle : armer la piste. Le séquenceur 32 pas s'ouvre par SHIFT + S (voir les rangées).
      ff: { l: 'ARMER LA PISTE', on: () => !!ST.arm[ST.sel], a: () => fire('arm:' + ST.sel) }
    }
  };

  // ================= ■4 EFFETS (effets de jeu sur tout le mix) =================
  const pk = (n) => (ST.pfxPage | 0) * 8 + n;
  D.fx = {
    n: 'EFFETS', sc: 'effets',
    rows: {
      M: row('ENVOI AUX EFFETS', () => 'ENVOI', (n) => !!ETAT.kit.pfxs[n], (n) => fire('pfxs:' + n), null, (n) => 'pfxs:' + n),
      S: row('SOURDINE', () => 'MUTE', (n) => !!ST.userMute[n], (n) => fire('mute:' + n), null, (n) => 'mute:' + n),
      R: row('MAINTENIR L’EFFET', () => 'HOLD', (n) => PFXC.isLatched(pk(n)), (n) => PFXC.latch(pk(n))),
      SEL: row('JOUER L’EFFET (TENIR)', (n) => TB.pfx.name(pk(n)), (n) => !!TB.pfx.on[pk(n)], (n) => PFXC.press(pk(n)), (n) => PFXC.release(pk(n)))
    },
    vpot: { t: 'RÉGLAGE DE CHAQUE EFFET', l: (n) => TB.pfx.name(pk(n)), id: (n) => 'pfxx:' + pk(n), push: (n) => CTRL.set01('pfxx:' + pk(n), 0.5, 'midi') },
    fader: { t: 'NIVEAU', id: faderLvl },
    nav: {
      le: { l: 'STRAWBERRY', on: () => !(ST.pfxPage | 0), a: () => fire('pfxpage:0') }, ri: { l: 'VANILLA', on: () => (ST.pfxPage | 0) === 1, a: () => fire('pfxpage:1') },
      ff: { l: 'TOUT COUPER', on: () => TB.pfx.on.some((x) => x), a: () => fire('pfxkill') }
    }
  };

  // ================= ■5 MORPHING (son A → son B, piste par piste) =================
  D.morph = {
    n: 'MORPHING', sc: 'pistes', layer: 'morph',
    enter() { MORPH.enter(); }, exit() { MORPH.exit(); },
    rows: {
      M: row('ÉCHANGER A ⇄ B', () => 'A⇄B', (n) => MORPH.get(n) > 0.5, (n) => MORPH.swap(n)),
      S: row('SON B AU HASARD', () => 'B ?', (n) => { const x = MORPH.get(n); return x > 0.02 && x < 0.98; }, (n) => MORPH.randB(n)),
      R: row('PRENDRE B', () => 'B', (n) => MORPH.has(n)[1], (n) => MORPH.capB(n)),
      SEL: row('PRENDRE A', () => 'A', (n) => MORPH.has(n)[0], (n) => MORPH.capA(n))
    },
    vpot: { t: 'NIVEAU', l: () => 'NIVEAU', id: (n) => 'lvl:' + n },
    fader: { t: 'SON A → SON B', id: (n) => 'morph:' + n },
    nav: {
      le: { l: 'TOUT SUR A', a: () => { for (let i = 0; i < 8; i++) MORPH.set(i, 0); toast('TOUTES LES PISTES SUR LE SON A (FADERS : REPRISE AU PASSAGE)'); } },
      ri: { l: 'TOUT SUR B', a: () => { for (let i = 0; i < 8; i++) if (MORPH.has(i)[1]) MORPH.set(i, 1); toast('TOUTES LES PISTES SUR LE SON B'); } },
      ff: { l: 'GARDER LE MÉLANGE', a: () => { MORPH.exit(); for (let i = 0; i < 8; i++) MORPH.capA(i); TB.commit(); TB.save(); toast('MÉLANGE GARDÉ : IL DEVIENT LE SON A DE CHAQUE PISTE'); } }
    }
  };

  // ================= ■6 RÉGLAGES (mémoire, tempo, général) =================
  // M, S = enregistrer la séquence 1–8, 9–16 (deux appuis : le voyant clignote, on confirme) · R = enregistrer le son de la piste
  const armS = new Map();
  function saveSeq(k) {
    const t = armS.get(k);
    if (t && now() - t < 2500) { armS.delete(k); MODES.saveSlot(k); return; }
    armS.clear(); armS.set(k, now()); toast('SÉQUENCE ' + (k + 1) + (TB.bank.list[k] ? ' (PLEINE)' : '') + ' : APPUYEZ ENCORE POUR ENREGISTRER');
  }
  const saveLed = (k) => { const t = armS.get(k); return t && now() - t < 2500 ? fast() : !!TB.bank.list[k]; };
  let taps = [], tapT = 0;
  function tap() {
    const t = now(); tapT = t; taps = taps.filter((x) => t - x < 2500); taps.push(t);
    if (taps.length < 2) { toast('TAP TEMPO : TAPEZ EN RYTHME'); return; }
    const d = (taps[taps.length - 1] - taps[0]) / (taps.length - 1), b = clamp(Math.round(60000 / d), 40, 240);
    CTRL.setValue('bpm', b); toast('TEMPO ' + b);
  }
  const regOpen = (s) => { if (typeof REG !== 'undefined' && REG.open) REG.open(s); };
  const RS = [
    { l: 'MÉTRO', on: () => !!(ST.metro && ST.metro.mode), a: () => fire('metro') },
    { l: 'ANNULER', a: () => fire('undo') }, { l: 'RÉTABLIR', a: () => fire('redo') },
    { l: 'TAP', on: () => now() - tapT < 110, a: tap },
    { l: 'TRANSP. 0', on: () => !!TB.transpose.get(), a: () => fire('transp:0') },
    { l: 'PANIQUE', a: () => { MIDI.panic(); toast('TOUTES LES NOTES SONT COUPÉES'); } },
    { l: 'AUDIO', on: () => ST.regSection === 'audio', a: () => regOpen('audio') },
    { l: 'MIDI', on: () => ST.regSection === 'midi', a: () => regOpen('midi') }];
  const RV = [['bpm', 'TEMPO'], ['shuf', 'SHUFFLE'], ['grv', 'GROOVE'], ['fx:mst.vol', 'VOLUME'], ['fx:rev.ret', 'RÉVERB'], ['fx:bbd.ret', 'DELAY'], ['fx:mst.drive', 'DRIVE'], [null, 'TRANSPOSER']];
  D.reg = {
    n: 'RÉGLAGES', sc: 'reglages',
    rows: {
      M: row('ENREG. SÉQUENCE 1–8', (n) => 'SAUV ' + (n + 1), (n) => saveLed(n), (n) => saveSeq(n)),
      S: row('ENREG. SÉQUENCE 9–16', (n) => 'SAUV ' + (n + 9), (n) => saveLed(n + 8), (n) => saveSeq(n + 8)),
      R: row('ENREG. LE SON DE LA PISTE', () => 'SON', (n) => !!(ST.savedFlash && ST.savedFlash[0] === n && now() - ST.savedFlash[1] < 700), (n) => MODES.saveSound(n)),
      SEL: row('MÉTRO · ANNULER · TAP…', (n) => RS[n].l, (n) => !!(RS[n].on && RS[n].on()), (n) => RS[n].a())
    },
    vpot: { t: 'TEMPO · SHUFFLE · GROOVE · VOLUME · RÉVERB · DELAY · DRIVE · TRANSPOSER', l: (n) => RV[n][1], id: (n) => RV[n][0],
      d: (n, s) => { if (n !== 7) return false; const d = ticks('tr', s, 3); if (d) { TB.transpose.by(d); TB.save(); const v = TB.transpose.get(); toast('TRANSPOSITION ' + (v > 0 ? '+' : '') + v); } return true; },
      ring: (n) => (n === 7 ? (TB.transpose.get() + 24) / 48 : null), push: (n) => (n === 7 ? fire('transp:0') : CTRL.reset(RV[n][0])),
      txt: (n) => { if (n !== 7) return null; const v = TB.transpose.get(); return (v > 0 ? '+' : '') + v; } },
    fader: { t: 'NIVEAU', id: faderLvl },
    nav: {
      le: { l: 'SECTION ◀', a: () => { if (typeof REG !== 'undefined' && REG.step) REG.step(-1); } }, ri: { l: 'SECTION ▶', a: () => { if (typeof REG !== 'undefined' && REG.step) REG.step(1); } },
      ff: { l: 'MÉTRONOME', on: () => !!(ST.metro && ST.metro.mode), a: () => fire('metro') }
    }
  };

  // ================= changement de page =================
  const cur = () => (D[ST.mpage] ? ST.mpage : 'mix');
  function enter(id) { ST.layer = D[id].layer || 'mix'; if (D[id].enter) D[id].enter(); }
  function go(id, opt) {
    opt = opt || {};
    // ouvrir une page referme la vue PADS épinglée dans l'écran du portrait
    if (typeof ST !== 'undefined' && ST.p4pads) ST.p4pads = 0;
    if (id === '+1' || id === '-1') { const d = id === '+1' ? 1 : -1; let k = LIST.indexOf(cur()); for (let g = 0; g < LIST.length; g++) { k = (k + d + LIST.length) % LIST.length; if (typeof ROLE === 'undefined' || ROLE.pageOK(LIST[k])) break; } id = LIST[k]; }
    if (!D[id]) return;
    const old = cur();
    if (old !== id || opt.force) {
      if (old !== id && D[old].exit) D[old].exit();
      ST.mpage = id; enter(id); CTRL.saveSoon();
      if (!opt.quiet && old !== id) toast('■' + (LIST.indexOf(id) + 1) + ' · ' + D[id].n);
    }
    // [PORTRAIT] les pages CLAVIER et RÉGLAGES s'affichent DANS l'écran du mode 4 PISTES
    // (au lieu d'ouvrir leurs écrans paysage, qui n'ont pas leur place dans le portrait)
    const p4 = typeof QUATRE !== 'undefined' && QUATRE.actif && QUATRE.actif();
    const sc = (p4 && (D[id].sc === 'clavier' || D[id].sc === 'reglages' || D[id].sc === 'effets')) ? 'pistes' : D[id].sc;
    if (!opt.noShow && typeof UI !== 'undefined' && UI.show && ST.tab !== sc) UI.show(sc);
    CTRL.emit('state', 'page');
  }
  // l'écran a changé autrement (action « tab: », bouton d'un autre écran) : la page suit
  function fromScreen(tab) { if (D[cur()].sc === tab) return; const id = LIST.find((p) => D[p].sc === tab); if (id) go(id, { noShow: true, quiet: true }); }
  // [ROTATION] après un passage portrait ↔ paysage : l'écran qui montre la page en cours change de nom.
  // En portrait, CLAVIER / RÉGLAGES / EFFETS n'ont pas d'écran à eux : ils se montrent DANS l'écran 4 PISTES.
  function recadrer() {
    if (typeof UI === 'undefined' || !UI.screens) return;
    const p4 = typeof QUATRE !== 'undefined' && QUATRE.actif && QUATRE.actif();
    const id = cur(), sc = (D[id] || D.mix).sc;
    if (!sc) return;
    const EMBARQUES = ['clavier', 'reglages', 'effets'];
    if (p4) {
      // le portrait arrive : l'écran paysage d'une page embarquée n'a plus sa place, on revient dans l'écran 4 PISTES
      if (EMBARQUES.includes(ST.tab) && sc === ST.tab) UI.show('pistes', { garderPage: true });
    } else if (ST.tab === 'pistes' && EMBARQUES.includes(sc)) {
      // le portrait se lève : la page embarquée retrouve son écran paysage
      UI.show(sc);
    }
    // les autres écrans (sampler, DJ, PERSO) ne changent pas d'écran : ils suivent la taille de l'appareil
  }
  // au démarrage : on revient à la page d'avant (sauf MORPHING, dont les sons A et B ne sont pas gardés)
  function init() { let id = cur(); if (id === 'morph') id = 'mix'; ST.mpage = id; enter(id); if (typeof UI !== 'undefined' && UI.show) UI.show(D[id].sc); }

  // ================= sélection de page sur un SMC (⏪ MODE puis ■1–■6) =================
  const msel = new Map();   // appareil → { pick, t }
  function modeToggle(dk, pick) { if (msel.has(dk)) msel.delete(dk); else msel.set(dk, { pick, t: now() }); CTRL.emit('state', 'mode'); }
  const modeOn = (dk) => { const m = msel.get(dk); if (m && now() - m.t > 10000) { msel.delete(dk); return false; } return !!m; };

  // ================= événements du SMC (appelés par midi.js) =================
  const rowOf = (n) => (n <= 7 ? 'R' : n <= 15 ? 'S' : n <= 23 ? 'M' : 'SEL');
  // bouton de tranche (note 0–31) : la surcouche perso (rowDef) décide, sinon la rangée d'origine
  function button(page, n, on, dk) {
    if (modeOn(dk)) { if (on && n >= 24) { const m = msel.get(dk); msel.delete(dk); const id = LIST[n - 24]; if (id) m.pick(id); CTRL.emit('state', 'mode'); } return; }
    const B = rowDef(page, rowOf(n)); if (!B) return;
    if (on) { if (B.down) B.down(n & 7); } else if (B.up) B.up(n & 7);
    CTRL.emit('state', 'btn');
  }
  // [MATRICE · MOTIF / SEQ / CHAÎNE] ces trois modes prennent les 8 molettes, sur toutes les pages :
  // même prédicat unique que resolve('slot:n') et les molettes de l'écran (CTRL.seqPotActive).
  // Sans cela, les molettes du SMC restaient sur la cible de la page (FILTRE en MIXEUR…) alors que
  // le mode de la matrice était actif : elles ne réglaient pas LONGUEUR, PROBABILITÉ, NUMÉRO SONG, etc.
  const seqPot = () => !!(typeof CTRL !== 'undefined' && CTRL.seqPotActive && CTRL.seqPotActive());
  function vpot(page, n, s) {
    // [MAPPING] une molette réaffectée dans la page garde la main, même en mode MOTIF / SEQ / CHAÎNE.
    const ov = ovCont(page || cur(), 'knob_' + (n + 1));
    if (ov) return ov.cible === '-' ? null : ov.cible;
    if (seqPot()) return 'slot:' + n;
    const V = (D[page] || D.mix).vpot; if (V.d && V.d(n, s) !== false) return null; return V.id ? V.id(n) : null;
  }
  // [SMC ⇄ ÉCRAN] SOURCE UNIQUE : ce que la molette n règle dans la page, tel que les petits écrans des tranches l'affichent.
  // Même table que vpot() ci-dessus : l'écran montre exactement la cible que le V-pot tourne. Renvoie { id, l, v, x } ou null.
  function vpotInfo(page, n) {
    const pg = page || cur(), ov = ovCont(pg, 'knob_' + (n + 1));
    if (ov) {
      if (ov.cible === '-') return null;
      const m = CTRL.meta(ov.cible); if (!m) return null;
      return { id: ov.cible, l: ov.nom || m.lbl, v: CTRL.text(ov.cible), x: CTRL.get01(ov.cible) };
    }
    if (seqPot()) {
      const id = 'slot:' + n, m = CTRL.meta(id);
      if (!m) return null;
      return { id, l: m.lbl, v: CTRL.text(id), x: CTRL.get01(id) };
    }
    const V = (D[pg] || D.mix).vpot, id = V.id ? V.id(n) : null, m = id ? CTRL.meta(id) : null, t = V.txt ? V.txt(n) : null;
    if (!m && t == null) return null;
    let l = V.l ? String(V.l(n)) : '', v = t != null ? t : '', x = 0;
    if (m) { if (!l) l = m.lbl; if (t == null) v = CTRL.text(id); x = CTRL.get01(id); }
    if (V.ring) { const r = V.ring(n); if (r != null) x = clamp(r, 0, 1); }
    return { id, l, v, x };
  }
  // appui de molette (note 32–39) : une affectation perso peut lancer une action ou remettre un réglage à sa valeur par défaut
  function push(page, n, on) {
    const ctl = 'push_' + (n + 1), ov = ovPush(page, n);
    if (ov) {
      const k = ctlKey(page, ctl);
      if (on === false) { endCustom(page, ctl); return; }
      if (!ov.cible || ov.cible === '-') { customDown.set(k, { target: null }); return; }
      if (CTRL.isAction(ov.cible)) { customDown.set(k, { target: ov.cible }); CTRL.fire(ov.cible, true); return; }
      customDown.set(k, { target: null });
      if (CTRL.meta(ov.cible)) CTRL.reset(ov.cible);
      return;
    }
    if (on === false) return;
    if (seqPot()) { CTRL.reset('slot:' + n); return; }
    const V = (D[page] || D.mix).vpot; if (V.push) { V.push(n); return; } const id = V.id && V.id(n); if (id) CTRL.reset(id);
  }
  function faderId(page, n) {
    const pg = page || cur(), ov = ovCont(pg, 'fader_' + (n + 1));
    if (ov) return ov.cible === '-' ? '' : ov.cible;
    const F = (D[pg] || D.mix).fader; return F ? F.id(n) : 'lvl:' + n;
  }
  function ring(page, n) {
    const pg = page || cur(), ov = ovCont(pg, 'knob_' + (n + 1));
    if (ov) return ov.cible === '-' ? null : (CTRL.meta(ov.cible) ? CTRL.get01(ov.cible) : null);
    if (seqPot()) { const id = 'slot:' + n; return CTRL.meta(id) ? CTRL.get01(id) : null; }
    const V = (D[pg] || D.mix).vpot; if (V.ring) { const r = V.ring(n); if (r != null) return clamp(r, 0, 1); } const id = V.id && V.id(n); return id && CTRL.meta(id) ? CTRL.get01(id) : null;
  }
  // boutons du bas : mode, bl/br (page), up/dn (piste), le/ri/ff (selon la page)
  // [NAV 7 FLÈCHES] SANS SHIFT, les sept flèches du SMC correspondent aux sept écrans de TAMBOUR :
  //   ⏩ MIXEUR · « ÉDITION CLAVIER · » EFFETS · ▲ MORPHING · ▼ DJ · ◀ SAMPLEUR · ▶ = SHIFT (le temps de l'appui).
  //   ⏪ MODE garde son rôle (choisir une page avec les carrés ■1–■6). Avec SHIFT tenu, les flèches retrouvent
  //   leur navigation de page / rangée S (voir SHIFT_S plus bas). Table exposée : PAGES.NAV7 / PAGES.nav7.
  const NAV7 = { ff: 'mix', bl: 'edit', br: 'fx', up: 'morph', dn: 'dj', le: 'sampler' };
  function nav7(nm) {
    const id = NAV7[nm]; if (!id) return;
    if (id === 'dj') {
      if (!TB.dj || !TB.dj.on) { toast('MODULE DJ COUPÉ : RÉGLAGES › DÉVELOPPEUR'); return; }
      // comme la touche DJ de la barre : un aller-retour, l'écran d'avant revient si on y était déjà
      if (typeof UI !== 'undefined' && UI.show) { if (ST.tab === 'dj') { const Pd = D[cur()]; UI.show(Pd && Pd.sc ? Pd.sc : 'pistes', { garderPage: true }); } else UI.show('dj'); }
      return;
    }
    if (id === 'sampler') {
      if (typeof UI !== 'undefined' && UI.show) { if (ST.tab === 'sampler' || ST.tab === 'pads') { const Pd = D[cur()]; UI.show(Pd && Pd.sc ? Pd.sc : 'pistes', { garderPage: true }); } else UI.show('sampler'); }
      return;
    }
    go(id);   // MIXEUR · ÉDITION CLAVIER · EFFETS · MORPHING : la page change et son écran suit (go → UI.show)
  }
  // [SHIFT] seconde couche de fonctions : les 8 flèches après ⏺ (⏪ ⏩ « » ▲ ▼ ◀ ▶) font les 8 fonctions
  // de la rangée S de la page en cours (en ÉDITION : SON, FX PISTE, FX GLOB., STYLE, ALÉA, MOTIF, PRESET ◀ ▶).
  // Sans SHIFT, elles gardent leur rôle de navigation. Les touches S du boîtier, elles, ne changent pas.
  const SHIFT_S = { mode: 0, ff: 1, bl: 2, br: 3, up: 4, dn: 5, le: 6, ri: 7 };   // ⏪ ⏩ « » ▲ ▼ ◀ ▶
  function nav(page, nm, on, dk, pick) {
    if (customNav(page, nm, on)) return;   // affectation perso de la couche NORMALE ou SHIFT
    const P = D[page] || D.mix, c = P.nav && P.nav[nm];
    if (typeof ST !== 'undefined' && ST.shift && SHIFT_S[nm] != null && P.rows && P.rows.S) {
      const B = P.rows.S, n = SHIFT_S[nm];
      if (on) { if (B.down) B.down(n); } else if (B.up) B.up(n);
      CTRL.emit('state', 'btn'); return;
    }
    if (!on) { if (c && c.up) c.up(); return; }
    if (nm === 'mode') { modeToggle(dk, pick); return; }
    // [NAV 7 FLÈCHES] sans SHIFT : ⏩ « » ▲ ▼ ◀ ▶ vont à leur écran (MIXEUR · ÉDITION CLAVIER · EFFETS · MORPHING · DJ · SAMPLEUR)
    if (NAV7[nm] != null) { nav7(nm); return; }
    if (nm === 'bl' || nm === 'br') { if (modeOn(dk)) msel.delete(dk); pick(LIST[(LIST.indexOf(page) + (nm === 'br' ? 1 : -1) + LIST.length) % LIST.length]); return; }
    if (c && c.a) { c.a(); CTRL.emit('state', 'nav'); }
  }
  // voyants des 32 boutons (index = note Mackie)
  function leds(page, dk) {
    const W = new Array(32).fill(false);
    if (modeOn(dk)) { const b = blink(); LIST.forEach((p, k) => { W[24 + k] = p === page ? b : true; }); return W; }
    for (const r of ROWS) { const B = rowDef(page, r); if (!B || !B.on) continue; for (let n = 0; n < 8; n++) W[BASE[r] + n] = !!B.on(n); }
    return W;
  }
  function navLed(page, nm, dk) {
    if (nm === 'ri') return false;
    const ov = navOv(page, nm, layerNow());
    if (ov && ov !== undefined) return mappedLed(ov);
    if (nm === 'mode') return modeOn(dk) ? blink() : false;
    if (nm === 'play') return !!TB.playing;
    if (nm === 'pause') return !!ST.recHold;
    if (nm === 'rec') return ST.rec ? (TB.playing ? 1 : (now() % 520) < 260) : 0;
    const c = ((D[page] || D.mix).nav || {})[nm]; return !!(c && c.on && c.on());
  }

  // ================= textes (écran) =================
  const txt = (x) => (typeof x === 'function' ? x() : x || '');
  function info(page) {
    const pg = page || cur(), P = D[pg] || D.mix, nv = P.nav || {}, L = layerNow();
    const navLabel = (nm, fb) => { const ov = navOv(pg, nm, L); return ov && ov !== undefined ? ovLabel(ov, fb) : fb; };
    const navOn = (nm, fb) => { const ov = navOv(pg, nm, L); return ov && ov !== undefined ? mappedLed(ov) : !!fb; };
    return { id: pg, n: P.n, k: LIST.indexOf(pg) + 1, rows: ROWS.map((r) => { const B = rowDef(pg, r); return [r === 'SEL' ? '■' : r, B ? B.t : '']; }),
      v: contSummary(pg, 'knob', seqPot() ? txt(D.edit.vpot.t) : txt(P.vpot.t)), f: contSummary(pg, 'fader', txt(P.fader.t)),
      le: navLabel('le', nv.le ? nv.le.l : ''), ri: navLabel('ri', nv.ri ? nv.ri.l : ''), ff: navLabel('ff', nv.ff ? nv.ff.l : ''),
      ffOn: navOn('ff', nv.ff && nv.ff.on && nv.ff.on()), leOn: navOn('le', nv.le && nv.le.on && nv.le.on()), riOn: navOn('ri', nv.ri && nv.ri.on && nv.ri.on()) };
  }
  // --- rangées de boutons de tranche : enveloppe les rangées d'origine quand une affectation perso existe ---
  const rowWraps = new WeakMap();
  function anyCustomRow(pg, r) {
    for (let n = 0; n < 8; n++) {
      const ctl = ctlIdRow(r, n);
      if (rawOv(pg, ctl, 'normal') || rawOv(pg, ctl, 'shift')) return true;
    }
    return false;
  }
  function wrapRow(pg, r, base) {
    return {
      get t() { return stripSummary(pg, r, base); },
      l: (n) => { const ov = stripOv(pg, r, n); return ov ? ovLabel(ov, base.l ? base.l(n) : '') : (base.l ? String(base.l(n)) : ''); },
      on: (n) => { const ov = stripOv(pg, r, n); return ov ? mappedLed(ov) : !!(base.on && base.on(n)); },
      down: (n) => { const ctl = ctlIdRow(r, n), ov = stripOv(pg, r, n); if (ov) { startCustom(pg, ctl, ov); return; } if (base.down) base.down(n); },
      up: (n) => { const ctl = ctlIdRow(r, n); if (endCustom(pg, ctl)) return; if (base.up) base.up(n); },
      id: (n) => { const ov = stripOv(pg, r, n); return ov ? (ov.cible === '-' ? null : ov.cible) : (base.id ? base.id(n) : null); }
    };
  }
  function rowDef(page, r) {
    const pg = page || cur(), base = (D[pg] || D.mix).rows[r] || null;
    if (!base) return null;
    if (!anyCustomRow(pg, r)) return base;
    let w = rowWraps.get(base);
    if (!w || w.rev !== customRev) { w = { rev: customRev, row: wrapRow(pg, r, base) }; rowWraps.set(base, w); }
    return w.row;
  }
  const label = (page, r, n) => { const B = rowDef(page, r); return B ? String(B.l(n)) : ''; };
  const vlabel = (page, n) => {
    const pg = page || cur(), ov = ovCont(pg, 'knob_' + (n + 1));
    if (ov) return ov.cible === '-' ? '—' : ovLabel(ov);
    if (seqPot()) { const m = CTRL.meta('slot:' + n); return m ? m.lbl : ''; }
    const V = (D[pg] || D.mix).vpot; return V.l ? String(V.l(n)) : '';
  };
  function navFire(nm) { nav(cur(), nm, true, 'ecran', (id) => go(id)); }
  return {
    LIST, ROWS, BASE, D, go, init, fromScreen, recadrer, cur, info, rowDef, label, vlabel, navFire, NAV7, nav7, stopClavKeys,
    button, vpot, vpotInfo, push, faderId, ring, nav, leds, navLed, modeOn, anyMode: () => { for (const k of [...msel.keys()]) modeOn(k); return msel.size > 0; },
    name: (id) => (D[id] ? D[id].n : ''), stripKnob: (page, n) => { const p = page || cur(); return p === 'mix' ? mixB().id(n) : p === 'morph' ? 'lvl:' + n : 'cut:' + n; },
    stripKnobLabel: (page) => { const p = page || cur(); return p === 'mix' ? mixB().n : p === 'morph' ? 'NIVEAU' : 'FILTRE'; },
    // [MAPPING] surcouche de pages personnalisées (branchée par ui-mapping.js)
    setCustom, invalidateCustom: () => { customRev++; customDown.clear(); }, layerNow, defaultLabel, customNav, customHandles
  };
})();
