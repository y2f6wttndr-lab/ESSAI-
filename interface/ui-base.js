/* TAMBOUR·5 — interface : outils communs (éléments, gestes tactiles, menus, MIDI learn, boucle d'affichage, barre du haut)
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
// [iPad] app native : écran sans mélange de calques (mix-blend-mode) ni scintillement permanent ; chaque toucher redessinait
// ces calques et privait le son de processeur (craquements au toucher alors que la charge de l'interface restait basse)
try { const C = window.Capacitor; if (C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform() === 'ios') document.documentElement.classList.add('ios'); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-base', e); }
// [ÉCO] interface allégée : plus d'ombres ni d'animations CSS, affichage à 30 images / s (moins de travail pour le fil principal)
try { if (TB.eco.on) { document.documentElement.classList.add('eco'); const raf = window.requestAnimationFrame.bind(window); let ft = -1, ok = true; const B = (t) => Math.floor(t / 33.3); window.requestAnimationFrame = (f) => raf(function g(t) { if (t !== ft) { ok = B(t) !== B(ft); ft = t; } if (ok) f(t); else raf(g); }); } } catch (e) { /* moteur absent */ }
const UI = (() => {
  'use strict';
  const IMG = 'interface/img/';
  const COL = ['#C9614F', '#D98A3A', '#D2AE45', '#7FA86A', '#9A82BE', '#5F95BF', '#5FA899', '#C47A9E'];
  // [ICÔNES] les huit symboles du SMC-Mixer (⏪ ⏩ « » ▲ ▼ ◀ ▶) remplacent les numéros sur les touches
  // du MIXEUR (T1–T8) et du DJ (pads 1–8).
  const NAV8 = ['⏪', '⏩', '«', '»', '▲', '▼', '◀', '▶'];
  const clamp = TBX.clamp;
  // version en un seul fichier : les images sont dans window.TB_IMAGES (nom → )
  // skin généré (outils/skin.py) : ses images remplacent celles du dossier img/ (window.TB_PACK, posé par SKIN)
  const src = (name) => (window.TB_IMAGES && window.TB_IMAGES[name]) || (window.TB_PACK && window.TB_PACK.has(name) ? window.TB_PACK.base + name : IMG + name);
  const U = { scale: 1, W: 1180, H: 820, app: null, screens: {}, q: [], dirty: true, kitRev: 0, beat: 0, IMG, COL, clamp, src };

  // ---------- fabrication d'éléments ----------
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'style') e.style.cssText = v; else if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
    return e;
  }
  const img = (name, style, cls) => h('img', { src: src(name), alt: '', draggable: 'false', 'aria-hidden': 'true', class: cls, style });
  // touche dessinée : image rendue 10 px plus grande de chaque côté (ombre et rebord), étiquette par-dessus
  function key(w, hh, off, on, label, opt = {}) {
    const b = h('button', { class: 'key m-' + off + ' ' + (opt.cls || ''), style: `width:${w}px;height:${hh}px;${opt.style || ''}`, 'aria-label': opt.aria || (typeof label === 'string' ? label : '') });
    const im = img(off + '.png', `left:-10px;top:-10px;width:${w + 20}px;height:${hh + 20}px`);
    const sp = h('span', { class: opt.icon ? 'ico' : '' }, label);
    b.append(im, sp);
    b._on = false;
    b.setOn = (v) => { v = !!v; if (b._on === v) return; b._on = v; if (on) im.src = src((v ? on : off) + '.png'); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); };
    b.setLabel = (t) => { if (sp.textContent !== t) sp.textContent = t; };
    return b;
  }
  function preload(names) { for (const n of names) { const i = new Image(); i.src = src(n); } }

  // ---------- coordonnées dans l'appareil (1180 × 820) ----------
  function local(el) {
    const r = el.getBoundingClientRect(), a = U.app.getBoundingClientRect(), s = U.scale;
    return { x: (r.left - a.left) / s, y: (r.top - a.top) / s, w: r.width / s, h: r.height / s };
  }
  // l'appareil fait 1180 × 820 (paysage) ; en MODE 4 PISTES (ui-quatre.js) il passe en 820 × 1180 (portrait) : U.W × U.H
  // zone utile : on retire les encoches (env(safe-area-inset-*)), nulles sur iPad et dans un onglet.
  // #app est en position:absolute dans la fenêtre (body n'est pas positionné) : c'est fit() qui la pose dans la zone utile.
  let sonde = null;
  function encoche() {
    if (!sonde) {
      sonde = document.createElement('div'); sonde.setAttribute('aria-hidden', 'true');
      sonde.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);visibility:hidden;pointer-events:none;';
      document.body.append(sonde);
    }
    const cs = getComputedStyle(sonde);
    return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  }
  let fitKey = '';
  function fit() {
    if (!U.app) return;   // [DÉMARRAGE] le skin peut demander un fit avant UI.boot : l'appareil n'existe pas encore
    const z = encoche();
    const W = Math.max(1, window.innerWidth - z.l - z.r), H = Math.max(1, window.innerHeight - z.t - z.b), s = Math.min(W / U.W, H / U.H);
    // [STABILITÉ] n'écrire la transformation que si elle change : chaque écriture refait rastériser toute la surface
    // (les rendus 3D se décalent alors d'un pixel). iOS envoie parfois plusieurs « resize » avec les mêmes dimensions.
    const key = W + '×' + H + '×' + U.W + '×' + U.H + '×' + z.l + '×' + z.t + '×' + s.toFixed(4);
    if (key === fitKey) return;
    fitKey = key;
    U.scale = s;
    U.app.style.transform = `translate(${Math.round(z.l + (W - U.W * s) / 2)}px, ${Math.round(z.t + (H - U.H * s) / 2)}px) scale(${s})`;
  }

  // ---------- gestes ----------
  // appui simple : tap (relâché sans bouger), down/up immédiats, appui long → menu (MIDI learn…)
  function press(el, o) {
    let st = null, lt = 0;
    if (o.tip) el._tip = o.tip; else if (o.id && !el._tip) el._tip = () => idTip(typeof o.id === 'function' ? o.id() : o.id);
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      // MODE APPRENTISSAGE : toucher un bouton qui a une cible MIDI la propose à l'apprentissage au lieu d'agir
      if (ST.learnMode && o.id) { const id = typeof o.id === 'function' ? o.id() : o.id; if (id) { MIDI.learnStart(id); return; } }
      // appui précédent jamais relâché (doigt perdu) : on le relâche d'abord (sinon un bouton « tenir » resterait enfoncé)
      if (st && st.id !== e.pointerId) { clearTimeout(lt); el.classList.remove('down'); st = null; if (o.up) o.up(e); }
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: performance.now(), long: false, moved: false };
      el.classList.add('down');
      if (o.down) o.down(e);
      if (o.long) { clearTimeout(lt); lt = setTimeout(() => { if (st && !st.moved) { st.long = true; el.classList.remove('down'); o.long(e); } }, o.longMs || 520); }
    });
    el.addEventListener('pointermove', (e) => { if (st && e.pointerId === st.id && Math.hypot(e.clientX - st.x, e.clientY - st.y) > (o.longMove || 10) * U.scale) { st.moved = true; clearTimeout(lt); } });
    const end = (e, cancel) => {
      if (!st || e.pointerId !== st.id) return;
      clearTimeout(lt); el.classList.remove('down');
      const s = st; st = null;
      if (o.up) o.up(e);
      if (s.long) return;
      // [APPUI LONG] doigt perdu (pointercancel) après une tenue complète : le menu s'ouvre quand même
      if (cancel && o.long && !s.moved && performance.now() - s.t0 >= (o.longMs || 520) * 0.8) { s.long = true; o.long(e); return; }
      if (!cancel && !s.long && !s.moved && o.tap) o.tap(e);
    };
    el.addEventListener('pointerup', (e) => end(e, false));
    el.addEventListener('pointercancel', (e) => end(e, true));
    el.addEventListener('lostpointercapture', (e) => end(e, true));
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      // [APPUI LONG] certains navigateurs tactiles envoient contextmenu au lieu d'un simple maintien
      if (st && o.long && !st.long && !st.moved) { clearTimeout(lt); st.long = true; el.classList.remove('down'); o.long(e); }
    });
  }
  // réglage continu : glisser (vertical par défaut), 2e doigt ou Maj = réglage fin, double tap = valeur par défaut, appui long = menu
  function drag(el, getId, o = {}) {
    const range = o.range || 160;
    if (!el._tip) el._tip = () => { const id = getId(); return id ? knobTip(id) : null; };
    let st = null, lt = 0, lastTap = 0, fingers = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      // geste précédent jamais terminé (doigt perdu par le système) : on le termine au lieu de bloquer le potard
      if (st && st.pid !== e.pointerId && !(el.hasPointerCapture && el.hasPointerCapture(st.pid))) { clearTimeout(lt); el.classList.remove('touch'); const s0 = st; st = null; fingers = 0; if (s0.moved) CTRL.gestureEnd(); }
      fingers++;
      if (st) { st.fine = true; return; }
      const id = getId(); if (!id) return;
      if (ST.learnMode) { fingers = Math.max(0, fingers - 1); MIDI.learnStart(id); return; }
      st = { pid: e.pointerId, id, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, v0: CTRL.get01(id), acc: 0, moved: false, fine: e.shiftKey };
      el.classList.add('touch');
      clearTimeout(lt);
      // [APPUI LONG] le menu MIDI n'existe plus (la touche LEARN suffit) : seul un menu propre au contrôle reste possible
      lt = setTimeout(() => { if (!st || st.moved) return; const s = st; st = null; el.classList.remove('touch'); if (o.menu && o.menu.more) pop(el, (p) => { p.append(h('div', { class: 'pop-t' }, CTRL.label(s.id))); o.menu.more(p); }); }, 520);
    });
    el.addEventListener('pointermove', (e) => {
      if (!st || e.pointerId !== st.pid) return;
      const s = U.scale, dy = (st.ly - e.clientY) / s, dx = (e.clientX - st.lx) / s;
      st.lx = e.clientX; st.ly = e.clientY;
      if (!st.moved && Math.hypot(e.clientX - st.x0, e.clientY - st.y0) / s > 5) { st.moved = true; clearTimeout(lt); }
      if (!st.moved) return;
      const fine = st.fine || e.shiftKey;
      const d = (o.axis === 'x' ? dx : o.axis === 'y' ? dy : dy + dx * 0.6) / range * (fine ? 0.12 : 1);
      st.acc += d;
      CTRL.set01(st.id, clamp(st.v0 + st.acc), 'ui');
      if (o.onMove) o.onMove();
    });
    const end = (e) => {
      fingers = Math.max(0, fingers - 1);
      if (!st || e.pointerId !== st.pid) return;
      clearTimeout(lt); el.classList.remove('touch');
      const s = st; st = null;
      if (s.moved) { CTRL.gestureEnd(); return; }
      const now = performance.now();
      if (now - lastTap < 330) { lastTap = 0; CTRL.reset(s.id); toast(CTRL.label(s.id) + ' · VALEUR PAR DÉFAUT'); }
      else { lastTap = now; if (o.tap) o.tap(); }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', (e) => { if (st && e.pointerId === st.pid) end(e); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { const id = getId(); if (!id) return; e.preventDefault(); CTRL.set01(id, clamp(CTRL.get01(id) - Math.sign(e.deltaY) * (e.shiftKey ? 0.005 : 0.02)), 'ui'); CTRL.gestureEnd(); }, { passive: false });
  }

  // ---------- bulles d'aide : SUPPRIMÉES ----------
  // [BULLES] plus aucune bulle d'info, ni au clic, ni au survol, ni à l'appui long : les libellés des boutons suffisent.
  // Il ne reste donc AUCUN code d'affichage (plus de div .tipb, plus de minuterie, plus de position) : impossible qu'une
  // bulle revienne par un chemin oublié. Les textes _tip posés sur les contrôles restent de simples chaînes (aucun effet),
  // et les menus (pop) sont inchangés : ce sont des écrans de choix, pas des bulles.
  // idTip / knobTip ne servent plus qu'à étiqueter un contrôle pour le MIDI learn et les journaux.
  function idTip(id) {
    if (!id) return null; const maps = typeof MIDI !== 'undefined' ? MIDI.mapsFor(id) : [];
    return CTRL.label(id) + (maps.length ? '\nMIDI : ' + maps.map((m) => MIDI.sigText(m)).join(' · ') : '');
  }
  function knobTip(id) {
    const m = CTRL.meta(id); if (!m) return null; const maps = typeof MIDI !== 'undefined' ? MIDI.mapsFor(id) : [];
    return CTRL.label(id) + ' · ' + CTRL.text(id) + (maps.length ? '\nMIDI : ' + maps.map((x) => MIDI.sigText(x)).join(' · ') : '');
  }
  // hideTip reste appelé par quelques écrans (changement d'écran, AIDE) : plus rien à cacher, mais l'appel ne casse pas.
  function hideTip() { }
  function tipsInit() { }

  // ---------- menus (plein écran) ----------
  let popEl = null, popClose = null;
  // la croix d'un menu peut rendre la main au menu précédent (ex. : l'écran TTS se referme quand on
  // ouvre la liste des voix, puis revient tout seul une fois la voix choisie ou la liste refermée).
  function closePop() {
    if (!popEl) return;
    const el = popEl, cb = popClose;
    popEl = null; popClose = null;
    el.remove();
    if (cb) { try { cb(); } catch (e) { /* rien */ } }
  }
  // plus de fenêtre flottante : la bulle occupe tout l'écran, son contenu défile, une croix ferme.
  function pop(anchor, build, o = {}) {
    closePop();
    // [SÉCURITÉ] ouvrir une bulle coupe les notes en cours (plus de son qui reste) ; [DVS · BRANCHEMENT] la proposition d’activer une platine branchée peut surgir en pleine écoute : elle ne coupe pas le son.
    if (!o.sansSilence) { try { if (typeof TB !== 'undefined' && TB.allOff) TB.allOff(); } catch (e) { /* rien */ } }
    const p = h('div', { class: 'pop ' + (o.cls || ''), role: 'dialog' });
    const body = h('div', { class: 'pop-body' });
    build(body);
    const x = h('button', { class: 'pop-x', 'aria-label': 'Fermer', title: 'Fermer' }, '✕');
    press(x, { tap: closePop });
    p.append(x, body);
    // [PORTRAIT] en mode 4 PISTES, la bulle s'ouvre DANS l'écran (pas par-dessus l'app)
    const p4host = document.documentElement.classList.contains('p4') ? document.querySelector('.p4e') : null;
    if (p4host) { const wrap = h('div', { class: 'p4-pop' }); wrap.append(p); p4host.append(wrap); popEl = wrap; }
    else { U.app.append(p); popEl = p; }
    popClose = typeof o.onClose === 'function' ? o.onClose : null;
    return p;
  }
  const pbtn = (label, fn, cls) => { const b = h('button', { class: 'pbtn ' + (cls || '') }, label); press(b, { tap: fn }); return b; };
  // rangée de choix (segment) dans une bulle
  function seg(opts, cur, fn) {
    const r = h('div', { class: 'seg' });
    opts.forEach((o, k) => { const v = o.v != null ? o.v : k; const b = h('button', { class: 'sbtn' + (v === cur ? ' on' : '') }, o.n != null ? o.n : o); press(b, { tap: () => { fn(v); [...r.children].forEach((c) => c.classList.remove('on')); b.classList.add('on'); } }); r.append(b); });
    return r;
  }
  // [BULLES] plus aucune bulle d'aide ou de statut à l'écran : le mode AIDE de RÉGLAGES reste une page d'explication.
  function toast(t) { /* supprimé */ }

  // ---------- bandeau MIDI learn ----------
  let lbSig = '';
  function learnBanner() {
    const b = document.getElementById('learn'); const L = MIDI.learning;
    if (!L && !ST.learnMode) { if (lbSig) { b.classList.remove('vis'); lbSig = ''; } return; }
    const no = !MIDI.disponible;
    const t = no ? 'MIDI LEARN IMPOSSIBLE ICI : CE NAVIGATEUR N’A PAS LE MIDI (UTILISEZ CHROME SUR ORDINATEUR)'
      : L ? 'MIDI LEARN · ' + CTRL.label(L.target) + ' · BOUGEZ UN BOUTON, UN FADER OU JOUEZ UNE NOTE'
        : 'MODE APPRENTISSAGE · PAGE ' + PAGES.name(PAGES.cur()) + ' · TOUCHEZ UN RÉGLAGE OU UN BOUTON, PUIS BOUGEZ LE CONTRÔLE MIDI';
    const sm = L ? 'TOUCHER ICI POUR ANNULER' : 'TOUCHER ICI POUR SORTIR';
    if (t + sm === lbSig) return; lbSig = t + sm;
    b.classList.add('vis'); b.classList.toggle('mode', !L); b.firstChild.textContent = t; b.lastChild.textContent = sm;
  }

  // ---------- barre du haut ----------
  // ligne 1 : les 6 PAGES (les mêmes que sur le SMC : ⏪ puis ■1–■6) · métronome · mémoire · ⏵ · ∿● (à la volée, tenir) · ● · ↶ · tempo
  // ligne 2 : ce que font les boutons du SMC dans la page, et ▲ ▼ ◀ ▶ ⏩ à toucher (pour jouer sans SMC)
  function topbar() {
    const top = h('header', { class: 'top' });
    const tabs = PAGES.LIST.map((id, k) => {
      const b = key(74, 40, 'tab_8p_off', 'tab_8p_on', PAGES.name(id), { cls: 'pgk', aria: 'Page ' + PAGES.name(id) + ' (■' + (k + 1) + ' sur le SMC)' });
      b.append(h('i', { class: 'navg' }, NAV8[k])); b.dataset.pg = id;
      press(b, {
        tap: () => {
          if (ST.shift) { if (id === 'clav' && typeof MIDI !== 'undefined' && MIDI.toggleSmcClav) MIDI.toggleSmcClav(); return; }
          PAGES.go(id);
        },
        tip: () => { const I = PAGES.info(id); return '■' + I.k + ' ' + I.n + ' — sur le SMC : ⏪ puis le carré ■' + I.k + '\n' + I.rows.map((r) => r[0] + ' ' + r[1]).join(' · ') + '\nMOLETTES ' + I.v + ' · FADERS ' + I.f + '\n◀ ▶ ' + I.le + ' / ' + I.ri + ' · ⏩ ' + I.ff + (id === 'clav' ? '\nSHIFT tenu + CLAVIER : met le SMC en mode CLAVIER sans changer l’écran (refaire : le SMC suit de nouveau l’écran)' : ''); }
      });
      return b;
    });
    // MIDI LEARN : en portrait, prend la place de l'onglet MORPHING pour apprendre les affectations MIDI
    const learnK = key(74, 40, 'k_small', 'k_small_on', 'LEARN', { cls: 'pgk p4only midi-learn', aria: 'MIDI LEARN : toucher un réglage puis bouger un contrôle MIDI' });
    press(learnK, {
      tap: () => { ST.learnMode = !ST.learnMode; if (!ST.learnMode && MIDI.learning) MIDI.learnCancel(); },
      tip: 'MIDI LEARN : toucher un réglage (bouton, fader, potard) puis bouger le contrôle MIDI à lui affecter. Rappuyer pour quitter.'
    });
    // [NAV] les sept flèches du SMC (⏩ « » ▲ ▼ ◀ ▶, plus ⏪ MODE) correspondent aux sept écrans de TAMBOUR :
    //   ⏩ MIXEUR · « ÉDITION CLAVIER · » EFFETS · ▲ MORPHING · ▼ DJ · ◀ SAMPLEUR · ▶ = SHIFT (pendant l'appui).
    // La table est exposée (PAGES.NAV7 / PAGES.nav7) : elle sert ici pour les touches écran de la ligne d'aide
    // et dans pages.js quand une flèche arrive du SMC.
    // SHIFT : le modificateur de la rangée du bas du SMC-Mixer. Le bouton SHIFT du boîtier n'envoie AUCUN message
    // MIDI (voir midi.js) : cette touche le remplace à l'écran, et la flèche ▶ du SMC (note 99) fait la même chose.
    // [SHIFT MOMENTANÉ] La touche ne reste plus allumée : elle s'allume UNIQUEMENT PENDANT L'APPUI et s'éteint
    // au relâchement (comme un Shift de clavier). Tant qu'elle est tenue : ▶ = métronome, ↶ = rétablir,
    // les flèches font les fonctions de la rangée S de la page, les onglets ne changent pas de page
    // (sauf CLAVIER : SHIFT + CLAVIER met le SMC en mode CLAVIER sans changer l'écran).
    const shk = key(34, 34, 'k_small', 'k_small_on', 'SHIFT', { cls: 'tr shiftk', aria: 'SHIFT : tenir pour activer, relâcher pour sortir' });
    press(shk, {
      down: () => CTRL.fire('shift', true),
      up: () => CTRL.fire('shift', false),
      id: 'shift',
      tip: 'SHIFT · TENIR : la touche s’allume seulement pendant l’appui (▶ = métronome, ↶ = rétablir, les flèches = rangée S de la page ou vos raccourcis SHIFT définis dans RÉGLAGES › MAPPING). Relâcher pour sortir.\nSHIFT + onglet CLAVIER : met le SMC en mode CLAVIER (les boutons jouent les notes) sans changer l’écran ; refaire la combinaison rend au SMC la page affichée.\nLe SHIFT du SMC-Mixer n’envoie rien en MIDI : cette touche le remplace à l’écran, et la flèche ▶ du SMC (note 99) fait la même chose, le temps de l’appui.'
    });
    // la liste des combinaisons, affichée tant que SHIFT est tenu (même panneau que l'ancien menu SHIFT)
    const shHint = h('div', { class: 'shift-pop lcd', role: 'status', 'aria-hidden': 'true' },
      h('div', { class: 'sh-t' }, 'SHIFT · TENU · RELÂCHER POUR SORTIR'),
      h('div', { class: 'sh-g' },
        h('b', {}, '▶'), h('span', {}, 'MÉTRONOME : ALLUMER OU ÉTEINDRE'),
        h('b', {}, '↶'), h('span', {}, 'RÉTABLIR CE QUI VIENT D’ÊTRE ANNULÉ'),
        h('b', {}, 'CLAVIER'), h('span', {}, 'SMC EN MODE CLAVIER, SANS CHANGER L’ÉCRAN (REFAIRE : LE SMC SUIT L’ÉCRAN)'),
        h('b', {}, '⏪ ⏩ « » ▲ ▼ ◀ ▶'), h('span', {}, 'LES 8 FONCTIONS DE LA RANGÉE S DE LA PAGE (ÉDITION : SON · FX PISTE · FX GLOB. · STYLE · ALÉA · MOTIF · PRESET ◀ ▶)')),
      h('div', { class: 'sh-n' }, h('span', {}, 'SANS SHIFT, LES 7 FLÈCHES VONT AUX 7 ÉCRANS : ⏩ MIXEUR · « ÉDITION CLAVIER · » EFFETS · ▲ MORPHING · ▼ DJ · ◀ SAMPLEUR · ▶ = SHIFT (PENDANT L’APPUI) · LE SHIFT DU SMC N’ENVOIE RIEN EN MIDI')));
    // [BULLES] le panneau d'aide SHIFT n'est plus affiché : les fonctions sont sur les onglets quand SHIFT est actif.
    // U.app.append(shHint);
    // le panneau se pose juste au-dessus (barre en bas) ou au-dessous (barre en haut) de la touche SHIFT
    let shVis = false;
    const placeShift = () => {
      const r = local(shk), rt = local(top), w = Math.min(560, U.W - 24);
      // largeur et hauteur d'abord (une règle « petit écran » force 100 %), puis on mesure, puis on pose
      shHint.style.cssText = `left:0;top:0;width:${w}px;height:auto;right:auto;bottom:auto;transform:none;`;
      const h = shHint.offsetHeight || 120;
      // en portrait la touche SHIFT de la barre est cachée : on centre le panneau sous la barre
      const cache = !(r.w > 1);
      const x = cache ? Math.round((U.W - w) / 2) : Math.round(Math.max(8, Math.min(U.W - w - 8, r.x - 4)));
      // barre en bas : le panneau se pose juste au-dessus d'elle ; barre en haut : juste au-dessous
      const y = cache ? Math.round(Math.max(8, rt.y + rt.h + 8)) : Math.round(Math.max(8, Math.min(U.H - h - 8, rt.y < U.H / 2 ? rt.y + rt.h + 8 : rt.y - h - 8)));
      shHint.style.left = x + 'px'; shHint.style.top = y + 'px';
    };
    // touche de transport : image normale / image allumée, l'état allumé est aussi éclairci par le CSS (contraste)
    const tr = (n, icon, aria, cls) => key(34, 34, n, null, icon, { cls: 'tr ' + (cls || ''), icon: true, aria });
    const play = tr('tr_play', '▶', 'Lecture / arrêt'),
      vol = tr('tr_loop', '∿●', 'Enregistrement à la volée : tenir pour enregistrer les gestes, relâcher pour les réentendre', 'rec vol'),
      rec = tr('tr_rec', '●', 'Enregistrement (armé : ▶ ou une note le lance)', 'rec'),
      und = tr('tr_stop', '↶', 'Annuler'),
      red = tr('tr_stop', '↷', 'Rétablir', 'redok');
    // [RANGÉE TRANSPORT] SHIFT prend exactement la même taille que les touches ▶ ∿● ● ↶ (même largeur, même image de fond)
    shk.style.width = '34px'; shk.style.height = '34px';
    shk.firstChild.style.cssText = `left:-10px;top:-10px;width:${34 + 20}px;height:${34 + 20}px`;
    press(play, { tap: () => CTRL.fire(ST.shift ? 'metro' : 'playstop'), id: 'playstop' });
    // métronome : toucher = allumer / éteindre ; appui long = mode et volume
    const met = key(44, 40, 'k_small', 'k_small_on', 'MÉTRO', { cls: 'metk', aria: 'Métronome' });
    met.append(h('i', { class: 'navg' }, NAV8[6]));
    press(met, { tap: () => CTRL.fire('metro'), long: () => metroPop(met), id: 'metro' });
    press(vol, { down: () => CTRL.fire('recv', true), up: () => CTRL.fire('recv', false), id: 'recv' });
    press(rec, { tap: () => CTRL.fire('rec'), id: 'rec' });
    press(und, { tap: () => CTRL.fire(ST.shift ? 'redo' : 'undo'), id: 'undo' });
    press(red, { tap: () => CTRL.fire('redo'), id: 'redo' });
    // F1 = PAGE A / PAGE B · F2 = SHIFT : change ce que montrent les 8 boutons RGB (T1–T8)
    const fn1 = key(40, 40, 'k_small', 'k_small_on', 'A/B', { cls: 'tr p4only', aria: 'PAGE A / PAGE B (pistes 1–4 / 5–8)' });
    const fn2 = key(40, 40, 'k_small', 'k_small_on', 'SHIFT', { cls: 'tr p4only', aria: 'SHIFT : change l’affichage des 8 boutons RGB' });
    press(fn1, { tap: () => { if (typeof QUATRE !== 'undefined') QUATRE.banque((ST.p4b | 0) ? 0 : 1); }, id: 'fn1' });
    press(fn2, { tap: () => { ST.p4shift = ST.p4shift ? 0 : 1; CTRL.saveSoon(); }, id: 'fn2' });
    // cibles MIDI des deux touches (mappables avec LEARN, comme tous les réglages)
    CTRL.ext('fn1', { fire: (r, on) => { if (on === false) return; if (typeof QUATRE !== 'undefined') QUATRE.banque((ST.p4b | 0) ? 0 : 1); }, label: () => 'PAGE A / PAGE B' });
    CTRL.ext('fn2', { fire: (r, on) => { if (on === false) return; ST.p4selAlt = ST.p4selAlt ? 0 : 1; CTRL.saveSoon(); }, label: () => 'SHIFT · AFFICHAGE DES 8 BOUTONS' });
    const mem = key(54, 40, 'k_small', 'k_small_on', 'MÉMOIRE', { cls: 'memk', aria: 'Mémoire : sons et séquences' });
    mem.style.display = 'none';   // [CLAVIER] la mémoire est maintenant dans l'écran CLAVIER
    press(mem, { tap: () => MEM.open(mem), tip: 'MÉMOIRE : SONS, KITS, PATTERNS (16 du song), MOTIF, SONGS, PROJET, BOUCLES, AMBIANCES (aussi page RÉGLAGES ■8 du SMC)' });
    // [DJ] écran DJ (platines, pads, crossfader) : toucher = y aller ou revenir à la page en cours
    const djk = key(40, 40, 'k_small', 'k_small_on', 'DJ', { cls: 'djk', aria: 'Écran DJ : platines, pads, crossfader' });
    djk.append(h('i', { class: 'navg' }, NAV8[7]));
    if (!TB.dj.on) djk.style.display = 'none';   // [MODULE DJ] coupé : pas de touche DJ
    press(djk, { tap: () => { if (ST.tab === 'dj') { const D = PAGES.D[PAGES.cur()]; show(D ? D.sc : 'pistes'); } else show('dj'); }, tip: 'DJ : deux platines (morceaux, vinyle timecode), pads HOT CUE / BOUCLE / ROLL, crossfader, SYNC avec TAMBOUR' });
    // [DUO] module à deux moitiés : platine A + matrice 8×8 (activés dans RÉGLAGES › DÉVELOPPEUR)
    const duk = key(44, 40, 'k_small', 'k_small_on', 'DUO', { cls: 'djk duok', aria: 'Écran DUO : platine A et matrice 8×8' });
    press(duk, { tap: () => { if (ST.tab === 'duo') { const D = PAGES.D[PAGES.cur()]; show(D ? D.sc : 'pistes'); } else show('duo'); }, tip: 'DUO : PLATINE A À GAUCHE · MATRICE 8×8 À DROITE · DEUX MODULES SEULEMENT' });
    // [PADS] écran PADS façon Koala (4 banques de 16 pads)
    const pdk = key(46, 40, 'k_small', 'k_small_on', 'PADS', { cls: 'djk padk', aria: 'Écran SAMPLER : 4 banques de 16 pads (échantillonneur)' });
    press(pdk, { tap: () => { if (ST.tab === 'sampler' || ST.tab === 'pads') { const D = PAGES.D[PAGES.cur()]; show(D ? D.sc : 'pistes'); } else show('sampler'); }, tip: 'SAMPLER : 4 banques de 16 pads, forme d’onde, accordage, matrice 2 × 2 à 8 × 8, clavier (ancien écran PADS : vue PAD › ANCIEN ÉCRAN)' });
    // [PERSO] écran d'interface perso (montré si le rôle le demande)
    const psk = key(50, 40, 'k_small', 'k_small_on', 'PERSO', { cls: 'djk persok', aria: 'Écran PERSO : votre interface' }); psk.style.display = 'none';
    press(psk, { tap: () => { if (ST.tab === 'perso') { const D = PAGES.D[PAGES.cur()]; show(D ? D.sc : 'pistes'); } else show('perso'); } });
    const bpmV = h('span', { class: 'v' }, '120'), bpmK = h('span', { class: 'k' }, 'BPM'), beat = h('i', { class: 'beat' });
    const bpm = h('div', { class: 'bpm lcd', role: 'slider', 'aria-label': 'Tempo' }, bpmK, bpmV, beat, h('div', { class: 'glare' }));
    drag(bpm, () => 'bpm', { range: 400, axis: 'y' });
    // [RÔLES] appui long sur le BPM : choisir le rôle de cet iPad
    { let lt = null; bpm.addEventListener('pointerdown', () => { clearTimeout(lt); lt = setTimeout(() => { if (typeof ROLE === 'undefined') return; pop(bpm, (p) => { p.classList.add('wide'); p.append(h('div', { class: 'pop-t' }, 'RÔLE DE CET iPAD')); const r = h('div', { class: 'pop-row' }); ROLE.list().forEach((R) => r.append(pbtn(R.n, () => { closePop(); ROLE.apply(R.id); }, ROLE.cur() === R.id ? 'on' : ''))); p.append(r, h('div', { class: 'pop-v' }, 'Copier et modifier un rôle : RÉGLAGES › RÔLE.')); }); }, 900); });
      for (const ev of ['pointerup', 'pointercancel', 'pointermove']) bpm.addEventListener(ev, (e) => { if (ev !== 'pointermove' || Math.abs(e.movementY) > 2) clearTimeout(lt); }); }
    const smcLed = h('i', { class: 'smc-led', title: 'SMC-Mixer détecté' });
    // ligne d'aide : page, rôle des rangées, puis les boutons de navigation (touchables)
    const chip = (txt, fn, aria, id) => { const c = h('button', { class: 'lgc', 'aria-label': aria || txt }, txt); press(c, { tap: fn, id, tip: aria || null }); return c; };
    const pgTag = h('span', { class: 'lg-pg' }), rowsT = h('span', { class: 'lg-rows' });
    // [NAV 7 FLÈCHES] les touches écran de la ligne d'aide imitent les flèches du SMC : sans SHIFT elles vont à
    // leur écran (PAGES.nav → nav7), avec SHIFT tenu elles font la rangée S de la page. ▲▼ = MORPHING / DJ.
    const cUp = chip('▲', () => PAGES.navFire('up'), 'Flèche ▲ du SMC · Écran MORPHING', 'sel:-1'), cDn = chip('▼', () => PAGES.navFire('dn'), 'Flèche ▼ du SMC · Écran DJ', 'sel:+1');
    const trk = h('span', { class: 'lg-trk' });
    const cLe = chip('', () => PAGES.navFire('le'), 'Bouton ◀ du SMC · Écran SAMPLEUR'), cRi = chip('', () => PAGES.navFire('ri'), 'Bouton ▶ du SMC · SHIFT (pendant l’appui)'), lrT = h('span', { class: 'lg-lr' });
    const cFf = chip('', () => PAGES.navFire('ff'), 'Bouton ⏩ du SMC · Écran MIXEUR');
    const cLearn = chip('LEARN', () => { ST.learnMode = !ST.learnMode; if (!ST.learnMode && MIDI.learning) MIDI.learnCancel(); }, 'Mode apprentissage MIDI : touchez un réglage ou un bouton, puis bougez le contrôle MIDI ; vos affectations faites sur le SMC ne valent que pour la page');
    // [AIDE] la barre d'aide est retirée : ses textes passent sous SHIFT, ses boutons dans les emplacements libres.
    // [RANGÉE TRANSPORT] SHIFT rejoint la rangée ▶ ∿● ● ↶ : les cinq touches sont de la même taille et se répartissent toute la ligne.
    const libres = h('div', { class: 'libres transport trrow', 'aria-label': 'Transport' }, play, vol, rec, und, red, shk);
    const _legend = h('div', { class: 'legend lcd' }, pgTag, rowsT, h('div', { class: 'lg-nav' }, cUp, trk, cDn, cLe, lrT, cRi, cFf, cLearn), h('div', { class: 'glare' }));
    top.append(h('div', { class: 'r1' }, libres,
      h('div', { class: 'pgtabs', role: 'tablist', 'aria-label': 'Pages (les mêmes sur le SMC : ⏪ puis un carré)' }, ...tabs, learnK),
      h('div', { class: 'transport' }, smcLed, met, mem, djk, duk, pdk, psk, fn1, fn2, bpm)));
    let lastB = '', lastK = '', lgSig = '';
    const strip = (t) => t.replace(/ ?[◀▶]$/, '');
    U.top = {
      el: top,
      frame(now) {
        const cur = PAGES.cur(), pick = PAGES.anyMode();
        tabs.forEach((b, k) => { b.setOn(PAGES.LIST[k] === cur); b.classList.toggle('pick', pick); });
        smcLed.classList.toggle('on', MIDI.smcSeen);
        djk.setOn(ST.tab === 'dj'); duk.setOn(ST.tab === 'duo'); pdk.setOn(ST.tab === 'pads' || ST.tab === 'sampler'); psk.setOn(ST.tab === 'perso'); play.classList.toggle('lit', typeof NET !== 'undefined' && NET.remote ? !!NET.distant.lecture : !!TB.playing);
        const shOn = !!ST.shift; shk.setOn(shOn); fn1.setOn(!!(ST.p4b | 0)); fn2.setOn(!!ST.p4shift); learnK.setOn(!!ST.learnMode);
        if (shOn !== shVis) { shVis = shOn; if (shOn) { shHint.classList.add('vis'); placeShift(); } else shHint.classList.remove('vis'); }
        // télécommande : la lecture de l'autre iPad
        vol.classList.toggle('lit', !!ST.recHold); met.setOn(!!ST.metro.mode);
        met.classList.toggle('tick', !!ST.metro.mode && TB.playing && now - U.beat < 90); TB.metro.rec(ST.rec || ST.recHold);
        rec.classList.toggle('lit', !!ST.rec); rec.classList.toggle('blink', !!ST.rec && !TB.playing);
        const b = String(Math.round(TB.S.bpm)); if (b !== lastB) { bpmV.textContent = b; lastB = b; }
        { const lk = typeof LINK !== 'undefined' ? LINK.badge : ''; const t = lk || 'BPM'; if (bpmK.textContent !== t) { bpmK.textContent = t; bpm.classList.toggle('link', !!lk); } }
        { const sl = TB.bank.slot, pd = TB.bank.pending, t = pd >= 0 ? 'S' + (sl >= 0 ? sl + 1 : '–') + '→' + (pd + 1) : sl >= 0 ? 'BPM·S' + (sl + 1) : 'BPM'; if (t !== lastK) { bpmK.textContent = t; lastK = t; } bpmK.classList.toggle('pend', pd >= 0); }
        beat.classList.toggle('on', TB.playing && now - U.beat < 90);
        // ligne d'aide
        const I = PAGES.info(), same = strip(I.le) === strip(I.ri);
        // [SHIFT] couche fonctions : les six onglets affichent les fonctions de la page au lieu de leur nom.
        // Elles ne changent pas de page tant que SHIFT est actif (on revient aux noms en réappuyant sur SHIFT).
        const fns = [];
        for (const r of I.rows) if (r[1]) fns.push(r[0] + ' ' + r[1]);
        fns.push('MOLETTES ' + I.v, 'FADERS ' + I.f);
        tabs.forEach((b, k) => { b.classList.toggle('fn', shOn); b.setLabel(shOn ? (fns[k] || '') : PAGES.name(PAGES.LIST[k])); });
        const sig = [cur, I.rows.join(), I.v, I.f, I.le, I.ri, I.ff, ST.sel, TB.NAMES[ST.sel]].join('|');
        if (sig !== lgSig) {
          lgSig = sig; pgTag.textContent = '■' + I.k + ' ' + I.n;
          rowsT.textContent = I.rows.filter((r) => r[1]).map((r) => r[0] + ' ' + r[1]).join(' · ') + ' · MOLETTES ' + I.v + ' · FADERS ' + I.f;
          trk.textContent = 'T' + (ST.sel + 1) + ' ' + TB.NAMES[ST.sel];
          if (same) { cLe.textContent = '◀'; cRi.textContent = '▶'; lrT.textContent = strip(I.le); lrT.hidden = false; }
          else { cLe.textContent = '◀ ' + strip(I.le); cRi.textContent = '▶ ' + strip(I.ri); lrT.hidden = true; }
          cFf.textContent = '⏩ ' + I.ff; cFf.hidden = !I.ff;
        }
        cLe.classList.toggle('on', I.leOn); cRi.classList.toggle('on', I.riOn); cFf.classList.toggle('on', I.ffOn); cLearn.classList.toggle('on', !!ST.learnMode);
        banner(now); modePop();
      }
    };
    return top;
  }

  function metroPop(anchor) {
    pop(anchor, (p) => {
      const M = ST.metro, set = () => { TB.metro.set(M); CTRL.saveSoon(); };
      p.append(h('div', { class: 'pop-t' }, 'MÉTRONOME'),
        h('div', { class: 'pop-k' }, 'QUAND'), seg([{ n: 'ARRÊT', v: 0 }, { n: 'TOUJOURS', v: 1 }, { n: 'EN ENREGISTREMENT', v: 2 }], M.mode, (v) => { M.mode = v; if (v) M.pref = v; set(); }),
        h('div', { class: 'pop-k' }, 'VOLUME'), seg([{ n: 'BAS', v: 0.25 }, { n: 'MOYEN', v: 0.5 }, { n: 'FORT', v: 0.8 }, { n: 'MAX', v: 1 }], M.vol, (v) => { M.vol = v; set(); TB.metro.test(); }),
        h('div', { class: 'pop-v' }, 'Clic sur chaque temps, plus aigu sur le premier temps de la mesure. Il ne passe ni dans les effets ni dans l’export WAV. La touche SHIFT maintenue + ▶ l’allume ou l’éteint aussi.'));
    });
  }
  // choix de la page sur le SMC (⏪ puis un carré) : l'écran montre les 8 carrés et leurs pages
  let mpEl = null, mpSig = '';
  function modePop() {
    if (!mpEl) { mpEl = h('div', { class: 'mode-pop lcd', role: 'status', 'aria-live': 'polite' }); U.app.append(mpEl); }
    const on = PAGES.anyMode(); mpEl.classList.toggle('vis', on); if (!on) { mpSig = ''; return; }
    const cur = PAGES.cur(); if (cur === mpSig) return; mpSig = cur; mpEl.textContent = '';
    mpEl.append(h('div', { class: 'mp-t' }, 'SMC · CHOISISSEZ LA PAGE : APPUYEZ SUR UN CARRÉ ■ (⏪ ANNULE)'),
      h('div', { class: 'mp-g' }, ...PAGES.LIST.map((id, k) => h('div', { class: 'mp-c' + (id === cur ? ' cur' : '') }, h('b', {}, '■' + (k + 1)), h('span', {}, PAGES.name(id))))));
  }
  // bandeau de l'enregistrement à la volée
  let banEl = null, banSig = '';
  function banner() {
    if (!banEl) { banEl = h('div', { class: 'layer-ban lcd', role: 'status' }); U.app.append(banEl); }
    const t = ST.recHold ? '● ENREGISTREMENT À LA VOLÉE · RELÂCHEZ POUR RÉENTENDRE' : '';
    if (t !== banSig) { banSig = t; banEl.textContent = ''; banEl.append(h('b', {}, t)); }
    banEl.classList.toggle('vis', !!t); banEl.classList.toggle('rec', !!t);
  }
  function show(tab, opt) {
    if (!U.screens[tab]) return; if (typeof ROLE !== 'undefined' && ROLE.ecransOK && !ROLE.ecransOK(tab)) return;   // [BUNDLE] écran hors rôle refusé
    const prev = ST.tab; if (prev !== tab && U.screens[prev] && U.screens[prev].exit) U.screens[prev].exit();
    ST.tab = tab; for (const k in U.screens) U.screens[k].el.classList.toggle('hidden', k !== tab);
    if (prev !== tab && tab !== 'pistes' && U.screens.clavier && U.screens.clavier.stopAll) U.screens.clavier.stopAll();   // [CLAVIER] pas de note tenue quand on quitte la dalle
    closePop(); if (U.screens[tab] && U.screens[tab].enter) U.screens[tab].enter();
    // [ROTATION] garderPage : la page en cours est montrée par l'écran 4 PISTES, on ne la remplace pas par la première
    if (typeof PAGES !== 'undefined' && !(opt && opt.garderPage)) PAGES.fromScreen(tab);   // la page (et le SMC) suit l'écran
  }

  // ---------- boucle ----------
  // [ARPÈGE → RÉGLAGE] l'arpège programme à l'avance : la valeur d'un pas est appliquée au temps du pas, pas
  // au moment où l'évènement arrive (sinon le filtre bougerait jusqu'à 150 ms trop tôt).
  function arpMod(e) {
    if (!e.id) return;
    const c = TB.ctx; if (!c) return;
    const d = (e.t - c.currentTime) * 1000 - 6;
    if (d < 10) CTRL.mod(e.id, e.x); else setTimeout(() => CTRL.mod(e.id, e.x), d);
  }
  function onEngine(e) {
    if (e.type === 'pos') { CTRL.onPos(e); U.q.push(e); }
    else if (e.type === 'slot') { if (e.swap) { CTRL.applyMutes(); U.kitRev++; } U.dirty = true; }
    else if (e.type === 'hit' || e.type === 'on' || e.type === 'beat') { U.q.push(e); if (e.arp) CTRL.recordArp(e); }
    else if (e.type === 'arpv') arpMod(e);
    else if (e.type === 'kit') U.kitRev++;
    else if (e.type === 'pfx') U.dirty = true;
    else if (e.type === 'saveerr') { U.dirty = true; console.warn(e.msg); toast(e.msg); }
    if (U.q.length > 4000) U.q.splice(0, U.q.length - 2000);
  }
  // [LATENCE] ctx.outputLatency n'existe dans Safari qu'à partir d'iOS 18.4 : sous iOS 17, on retombe sur
  // l'estimation AVAudioSession.outputLatency rapportée par audioBuffer(), sinon sur 0.
  function latenceSortie() {
    const c = TB.ctx;
    if (c && Number.isFinite(c.outputLatency) && c.outputLatency > 0) return c.outputLatency;
    const i = U.tamponInfo;
    return i && Number.isFinite(i.latenceSortieMs) && i.latenceSortieMs > 0 ? i.latenceSortieMs / 1000 : 0;
  }
  // [LATENCE] signale une sortie Bluetooth (AirPods, enceinte) : le retard réel peut dépasser l'estimation du système.
  function avertirSortie() {
    const bt = !!(U.tamponInfo && U.tamponInfo.bluetooth);
    if (bt && !U.btAverti) {
      U.btAverti = 1;
      toast('SORTIE BLUETOOTH : LATENCE AUDIO ÉLEVÉE · POUR LA BATTERIE, PRÉFÉREZ UN CASQUE FILAIRE OU LE HAUT-PARLEUR');
    }
    if (!bt) U.btAverti = 0;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (U.drawPause) return;   // [TEST] affichage coupé par l’essai « écran par accoups » (RÉGLAGES › DÉVELOPPEUR)
    if (TB.ctx) {
      const ct = TB.ctx.currentTime - latenceSortie();
      if (U.q.length) {
        const keep = [];
        for (const e of U.q) {
          if (e.t > ct) { keep.push(e); continue; }
          if (e.type === 'pos') ST.pos[e.v] = e.pos;
          else if (e.type === 'beat') U.beat = now;
          else ST.flash[e.v] = now;
        }
        U.q = keep;
      }
    }
    if (!TB.playing && ST.pos[0] !== -1) ST.pos.fill(-1);
    if (typeof QUATRE !== 'undefined') QUATRE.check();   // [MODE 4 PISTES] portrait ou paysage
    U.top.frame(now);
    const s = U.screens[ST.tab]; if (s) s.frame(now);
    // CLAVIER ÉPINGLÉ : bandeau du kit sous l'écran en cours (pas sur l'écran CLAVIER, ni sur une vue du sampler qui a déjà son clavier)
    // [PORTRAIT] le bandeau clavier épinglé est une bande du paysage : en mode 4 PISTES il passait par-dessus les tranches
    const pin = !!ST.kbPin && !document.documentElement.classList.contains('p4') && ST.tab !== 'clavier' && !(ST.tab === 'pistes' && typeof PAGES !== 'undefined' && PAGES.cur && PAGES.cur() === 'clav') && !(ST.tab === 'sampler' && U.screens.sampler && U.screens.sampler.aClavier());
    if (pin !== U.pinOn) { U.pinOn = pin; U.main.classList.toggle('avec-bande', pin); if (!pin) U.bande.stopAll(); }
    if (pin) U.bande.sync();
    learnBanner();
    U.dirty = false; MIDI.syncLeds();
  }

  // ---------- démarrage ----------
  // [LATENCE] après une édition au repos, laisser le worker reconstruire les premiers tampons
  let prechauffeT = 0;
  function prechaufferBientot() {
    if (prechauffeT) clearTimeout(prechauffeT);
    prechauffeT = setTimeout(() => {
      prechauffeT = 0;
      if (typeof TB === 'undefined' || TB.playing || typeof TB.precharger !== 'function') return;
      try { TB.precharger(); }
      catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-precharger', e); }
    }, 260);
  }
  // ---------- démarrage : cinématique (interface/cinematique.js) ----------
  // [CINÉMATIQUE] le voile noir est posé par index.html, l'écran d'accueil TAMBOUR par la fin de boot().
  // Ici : charger le moteur audio, jouer le son signature sur cet écran, puis révéler le MIXEUR.
  let demarre = false;
  async function start() {
    if (demarre) return; demarre = true;
    // [TÉLÉCOMMANDE] aucun son ici : le moteur audio ne démarre pas ; seul le MIDI s'ouvre (les gestes partent vers l'autre iPad)
    if (typeof NET !== 'undefined' && NET.remote) {
      if (MIDI.disponible && STORE.lireTexte('tambour5.midi') !== 'non') await MIDI.enable();
      toast(NET.pret() ? 'TÉLÉCOMMANDE · AUCUN SON ICI · VOS GESTES PARTENT PAR MIDI' : 'TÉLÉCOMMANDE · AUCUNE SORTIE MIDI · RÉGLAGES › MIDI › PILOTER PAR');
      CINE.reveler(); return;
    }
    CINE.etat('CHARGEMENT…');
    try {
      // [NIVEAU] la mesure de l'iPad se fait hors ligne, sans son, avant le moteur : on ne la coupe pas au milieu
      if (typeof MODULES !== 'undefined' && MODULES.attendre) { CINE.etat('MESURE DE L’iPAD…'); await MODULES.attendre(); CINE.etat('CHARGEMENT…'); }
      // [CACHE] tampon réellement accordé la fois précédente : s'il était trop court, on démarre directement allégé.
      // La qualité est relue par le moteur au moment de TB.init() (04-audio.js) : aucun rechargement n'est nécessaire.
      try {
        const vu = parseFloat(STORE.lireTexte('tambour5.tampon.vu'));
        const ms0 = TAMPON_MS[TB.latency.get()] || 0;
        if (ms0 >= TAMPON_MIN_MS && vu >= 0 && vu < TAMPON_MIN_MS && TB.qualite.idx() !== 0) {
          TB.qualite.set(0);
          if (typeof DEV !== 'undefined') DEV.note('son', 'tampon vu ' + vu.toFixed(1) + ' ms : démarrage en qualité BASSE (24 kHz)');
        }
      } catch (e) { /* rien */ }
      // [TAMPON] la préférence se pose SESSION INACTIVE, avant toute activation (QA1631). WebKit l'écrase de toute façon
      // à l'ouverture du contexte (128 échantillons) : c'est la demande FORCÉE d'après qui emporte la décision.
      CINE.etat('RÉGLAGE DU TAMPON…');
      await tampon();
      // [SESSION] toujours « playback » avant de créer le contexte, même module DJ coupé : le WebView iOS pose
      // SoloAmbient au lancement (son coupé par le commutateur silencieux). L'entrée DJ ouvrira play-and-record plus tard.
      try { if (TB.sessionLecture) await TB.sessionLecture(); } catch (e) { /* rien */ }
      if (navigator.audioSession && !(TB.dj && TB.dj.nativeSession)) try { navigator.audioSession.type = TB.dj && TB.dj.sessionType ? TB.dj.sessionType() : 'playback'; } catch (e) { /* rien */ }   // [DVS · SESSION] pendant le vinyle natif, le natif est seul maître de la catégorie : la page n'y touche plus
      CINE.etat('DÉMARRAGE DU MOTEUR…');
      await TB.init();
      // [CINÉMATIQUE] le contexte reste parfois suspendu sans geste (règle des navigateurs) : on ne bloque pas le
      // démarrage ; le premier toucher sur l'écran d'accueil TAMBOUR ouvre le son, puis le son signature part.
      if (TB.ctx.state !== 'running') await CINE.attendreSon();
      try { if (TB.sessionLecture) await TB.sessionLecture(); } catch (e) { /* rien */ }
      prechaufferBientot();
    } catch (e) {
      console.error('démarrage audio', e);
      // [AIDE] les navigateurs refusent souvent les modules audio (AudioWorklet) sur file:// :
      // on dit quoi faire au lieu de laisser l'utilisateur devant un message technique.
      const aide = location.protocol === 'file:'
        ? 'FICHIER OUVERT PAR DOUBLE-CLIC (file://) : LE NAVIGATEUR BLOQUE SOUVENT LES MODULES AUDIO. FERMEZ CET ONGLET, LANCEZ DEMARRER-WINDOWS.BAT (OU « npm run servir »), PUIS OUVREZ http://127.0.0.1:8080/'
        : (!window.isSecureContext
          ? 'ADRESSE NON SÉCURISÉE : L’AUDIO EXIGE https:// OU localhost. SERVEZ LE DOSSIER EN HTTPS (GITHUB PAGES, NETLIFY…), OU OUVREZ http://127.0.0.1:8080/ SUR L’ORDINATEUR.'
          : '');
      CINE.erreur('ERREUR AUDIO : ' + e.message + (aide ? '\n' + aide : ''));
      return;
    }
    // [TAMPON] WebKit pose SA préférence (128 échantillons) à l'ouverture du contexte : on relit le tampon RÉEL et,
    // s'il n'a pas suivi, on FORCE une reconfiguration de l'E/S (désactivation + réactivation de la session).
    // Si même forcé il reste sous TAMPON_MIN_MS, le moteur repart en 24 kHz (qualité BASSE) au prochain lancement.
    tampon().then((r) => {
      let ms = 0; try { ms = TAMPON_MS[TB.latency.get()] || 0; } catch (e) { /* rien */ }
      if (ms && r && r.tamponMs != null && r.tamponMs < ms * 0.95) setTimeout(() => tampon(true, true), 1500);
    });
    setTimeout(() => tampon(), 1500);
    TB.ctx.addEventListener('statechange', () => { if (TB.ctx.state === 'running' && !coupe('etatMoteur', 'réglages audio à la reprise du moteur')) { setTimeout(tampon, 400); try { if (TB.sessionLecture) TB.sessionLecture(); } catch (e) { /* rien */ } } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !coupe('retourVisible', 'réglages audio au retour')) setTimeout(() => { try { if (TB.sessionLecture) TB.sessionLecture(); } catch (e) { /* rien */ } if (!TB.ctx || TB.ctx.state !== 'running') tampon(); sessFix(); }, 600); });
    // [MODULE DJ] filet : iOS peut rester en « enregistrement » alors qu'aucune entrée ne sert (haut-parleur muet,
    // son seulement au casque). On vérifie une fois le moteur lancé, puis à chaque retour dans l'app.
    setTimeout(sessFix, 1200);
    economie();
    // [CINÉMATIQUE] le son signature se joue sur l'écran d'accueil TAMBOUR, puis le MIXEUR arrive.
    CINE.etat('SON SIGNATURE');
    await CINE.signature();
    CINE.reveler();
    if (MIDI.disponible && STORE.lireTexte('tambour5.midi') !== 'non') MIDI.enable();
    if (typeof ROLE !== 'undefined' && ROLE.proposer) setTimeout(() => ROLE.proposer(), 700);   // [NIVEAUX] iPad de niveau B : proposer 4 PISTES
  }
  // [MODULE DJ] filet de sécurité : une session restée en « enregistrement + lecture » sans entrée ouverte n'a pas de
  // sortie utile sur iPad (le récepteur n'existe pas) : le son ne sort qu'au casque et le mode silencieux le coupe.
  // On ne touche à rien si une entrée sert, ni si la sortie est déjà un appareil externe (platine, casque, ligne).
  function sessFix() {
    // [FREDONNE] une prise au micro externe ne doit jamais être interrompue par le filet DJ : son entrée est verrouillée.
    let micActif = false;
    try { micActif = typeof FREDONNE !== 'undefined' && !!FREDONNE.actif; } catch (e) { micActif = false; }
    if (micActif) return Promise.resolve(null);
    const NP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
    if (!NP || !NP.audioRoute || !NP.djSession || !TB.dj.on || TB.dj.inputOn || TB.dj.nativeSession) return Promise.resolve(null);
    return NP.audioRoute().then((r) => {
      if (!r || !/PlayAndRecord/.test(String(r.category))) return null;
      const outs = (r.outputs || []).map((o) => String((o && o.type) || ''));
      const usb = (r.available || []).some((i) => /USB/i.test(String((i && i.type) || '')));
      const recv = !outs.length || outs.includes('Receiver') || (outs.includes('Speaker') && !usb);
      if (!recv) return null;
      if (typeof DEV !== 'undefined') DEV.note('son', 'session « ' + r.category + ' » sans entrée ni sortie : retour en lecture');
      return NP.djSession({ rec: false }).then(() => {
        if (navigator.audioSession && !TB.dj.nativeSession) try { navigator.audioSession.type = 'playback'; } catch (e) { /* rien */ }
        tampon();
      });
    }).catch(() => null);
  }
  // [SUSPECTS] RÉGLAGES › DÉVELOPPEUR › CRAQUEMENTS : un interrupteur par morceau de code soupçonné de faire craquer le son.
  // true = ce morceau est neutralisé pour le test (il ne s'exécute pas). « quoi » : texte noté au journal quand on l'ignore
  // (à ne pas passer dans les chemins très fréquents comme le toucher).
  function coupe(id, quoi) {
    let c = false;
    try { c = typeof DEV !== 'undefined' && DEV.coupe(id) === true; } catch (e) { c = false; }
    if (c && quoi) { try { DEV.note('suspect', quoi + ' : ignoré (' + id + ')'); } catch (e) { /* rien */ } }
    return c;
  }
  // [TAMPON] le tampon de sortie d'iOS suit RÉGLAGES › AUDIO › LATENCE. Le moteur web d'iOS 15 impose sinon 128 échantillons
  // (2,9 ms) : trop court pour un vieil iPad, le son décroche en rafale et sonne saturé. Le module natif fait la demande à iOS.
  // « force » : iOS n'applique la préférence qu'à une reconfiguration de l'E/S : le natif désactive puis réactive la session.
  // « repli » : si même forcé le tampon reste sous TAMPON_MIN_MS, qualité BASSE (24 kHz) au prochain lancement, une seule fois.
  // [CRAQUEMENTS] tailles revues : TRÈS STABLE = 23 ms pile (le natif plafonne toute demande à 100 ms ; 25 ms gaspillaient
  // 2 ms de latence sans marge de sécurité). NORMALE visait 6 ms, sous le seuil de repli (8 ms) : dès qu'iOS accordait la
  // demande, tout était pourtant déclaré refusé et basculait la session suivante en qualité BASSE — d'où le son médiocre et
  // des craquements crus par erreur. 9 ms laisse une marge réelle au-dessus du seuil.
  const TAMPON_MS = { min: 0, normale: 9, stable: 12, large: 23 }, TAMPON_MIN_MS = 8;
  U.tamponInfo = null;
  let tamponEnCours = null;
  function tampon(force, repli) {
    const NP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
    if (!NP || !NP.audioBuffer) return Promise.resolve(null);
    if (!force && tamponEnCours) return tamponEnCours;
    let ms = 0, frames = 0, sr = 0;
    try { const t = JSON.parse(STORE.lireTexte('tambour5.audio.test') || '{}'); frames = t.frames | 0; sr = t.sr | 0; } catch (e) { /* rien */ }
    try { ms = TAMPON_MS[TB.latency.get()] || 0; } catch (e) { /* rien */ }
    if (frames && sr) ms = frames / sr * 1000;   // banc d'essai : taille en échantillons
    if (coupe('tamponNatif')) { ms = 0; frames = 0; sr = 0; }   // [SUSPECTS] 0 = « laisser iOS » : le natif ne redemande plus rien
    const pr = NP.audioBuffer({ ms, frames, sampleRate: sr, force: !!force }).then((r) => {
      U.tamponInfo = { demande: ms, frames: frames || null, obtenu: r && r.tamponMs, obtenuFrames: r && r.frames, frequence: r && r.frequence, frequenceDemandee: sr || null, latenceSortieMs: r && r.latenceSortieMs, bluetooth: !!(r && r.bluetooth) };
      avertirSortie();
      if (typeof DEV !== 'undefined') DEV.note('son', 'tampon demandé ' + (frames && sr ? frames + ' éch. @ ' + sr + ' Hz' : (ms || 'par iOS') + (ms ? ' ms' : '')) + (force ? ' · FORCÉ' : '') + ' · obtenu ' + (r && r.tamponMs != null ? r.tamponMs.toFixed(1) + ' ms' : '?') + (r && r.frequence != null ? ' @ ' + Math.round(r.frequence) + ' Hz' : ''));
      // [CACHE] le tampon réellement accordé est gardé pour le prochain démarrage : le décider avant TB.init()
      // évite tout rechargement (voir la lecture du cache dans start()).
      if (TB.ctx && TB.ctx.state === 'running' && r && r.tamponMs != null) {
        try { STORE.ecrireTexte('tambour5.tampon.vu', String(r.tamponMs)); } catch (e) { /* rien */ }
      }
      // [REPLI] iOS n'a pas accordé un tampon tenable même forcé : qualité BASSE (24 kHz) pour le PROCHAIN démarrage.
      // Pas de rechargement : la session en cours reste telle quelle, le moteur relira la qualité au prochain TB.init().
      if (repli && force && ms >= TAMPON_MIN_MS && r && r.tamponMs != null && r.tamponMs < TAMPON_MIN_MS) {
        try {
          TB.qualite.set(0);
          if (typeof DEV !== 'undefined') DEV.note('son', 'tampon refusé par iOS : prochain démarrage en qualité BASSE (24 kHz)');
          if (!U.tamponAverti) { U.tamponAverti = 1; toast('TAMPON REFUSÉ PAR iOS : RELANCEZ L’APP, ELLE DÉMARRERA ALLÉGÉE (24 KHZ)'); }
        } catch (e) { /* rien */ }
      }
      return r;
    }).catch(() => null);
    if (!force) { tamponEnCours = pr; pr.then(() => { if (tamponEnCours === pr) tamponEnCours = null; }); }
    return pr;
  }
  // mode économie d'énergie : la puce ralentit, le son peut craquer sur les iPad anciens
  function economie() {
    const NP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
    if (!NP || !NP.devInfo) return;
    NP.devInfo().then((d) => { if (d && d.economieEnergie) setTimeout(() => toast('MODE ÉCONOMIE D’ÉNERGIE ALLUMÉ : LE SON PEUT CRAQUER'), 1500); }).catch(() => {});
  }
  async function boot() {
    U.app = document.getElementById('app');
    CTRL.loadUI(); ST.tips = 0;
    // [DÉMARRAGE] les tranches repartent par défaut en FADERS ET BOUTONS : la vue n'est plus imposée par l'ancienne
    // sauvegarde ni par la détection automatique du SMC (le choix reste modifiable à la main dans RÉGLAGES › SMC).
    ST.smc = 'ecran'; ST.autoSmc = false;
    CTRL.applyEcran();   // [BULLES] jamais de bulles d'aide, même si l'ancienne sauvegarde les avait allumées
    CTRL.applyFondEcran();   // [FOND ÉCRAN] couleur de fond choisie pour tous les écrans (RÉGLAGES › APPARENCE)
    // [PORTRAIT] ancien marqueur du skin FACEPLATE PORTRAIT (sans effet aujourd'hui : la migration du réglage
    // MODE 4 PISTES est faite une fois par controle.js, et la façade garde sa propre classe sk-faceplate)
    if (typeof SKIN !== 'undefined' && SKIN.reparerPortrait) SKIN.reparerPortrait();
    // [LIEN] ouvrir l'app avec #portrait (ou ?p4=oui) verrouille le mode 4 PISTES portrait (TOUJOURS) : un lien suffit
    try {
      if (/(^|[#&])portrait\b/i.test(location.hash) || /[?&]p4=oui\b/i.test(location.search)) { ST.p4mode = 'oui'; CTRL.saveSoon(); }
    } catch (e) { /* rien */ }
    try { await TB.restoreLocal(); } catch (e) { console.warn(e); }
    // [SOURDINE] la sourdine n'est plus automatisable : on retire des anciennes sauvegardes les courbes mute:i
    try { if (typeof AUTO !== 'undefined' && AUTO.stripMute && AUTO.stripMute()) TB.save(); } catch (e) { console.warn(e); }
    try { if (typeof AUTO !== 'undefined' && AUTO.resetManual) AUTO.resetManual(); } catch (e) { console.warn(e); }
    // [DÉMARRAGE] routage des effets de jeu à zéro sur les huit pistes : chaque lancement repart en DIRECT (aucun
    // passage par le bus des effets de jeu, donc pas d'effet STRAWBERRY / VANILLA sur le mix d'origine). Le delay BBD
    // et la réverb master, eux, restent réglés par l'ENVOI FX de chaque piste.
    // Les envois se remontent à la main : EFFETS › ENVOI AUX EFFETS (T1…T8), ou la page MOTEUR › ENVOIS AUX EFFETS DE JEU.
    try { for (let k = 0; k < 8; k++) TB.pfx.send(k, 0); } catch (e) { console.warn('envois à zéro', e); }
    // [DÉMARRAGE] le projet précédent est repris tel quel, motif compris, par restoreLocal() ci-dessus :
    // le motif n'est plus effacé au lancement. Sans sauvegarde, le motif de démonstration reste en place.
    if (TB.S.midi.mode === 0) TB.S.midi.target = ST.sel;
    CTRL.applyMutes();
    if (ST.light) document.body.classList.add('leger');
    // [TEST] sans surcouches 3D (RÉGLAGES › DÉVELOPPEUR) : le réglage est gardé d'un lancement à l'autre
    try { document.documentElement.classList.toggle('sans-deco', STORE.lireTexte('tambour5.sansdeco') === 'oui'); } catch (e) { /* rien */ }
    document.body.classList.toggle('barre-bas', ST.barBas !== false);   // pages et transport en bas, comme sur le SMC-Mixer
    preload(['tab_8p_off.png', 'k_edit_on.png', 'k_mute_on.png', 'k_solo_on.png', 'k_rec_on.png', 'k_sel_on.png',
      'k_small_on.png', 'key_wide_on.png', 'pad_warm.png', 'pad_red.png', 'sq_on.png', 'sq_acc.png', 'sq_dim.png', 'sq_off.png', 'bulb_on.png', 'fader_sel.png']);
    const main = h('main', { class: 'screen' });
    U.app.prepend(topbar(), main);
    U.screens.pistes = PISTES.build(); U.screens.clavier = KEYS.build(); U.screens.effets = EFFETS.build(); U.screens.reglages = REG.build(); if (TB.dj.on && typeof DJUI !== 'undefined') U.screens.dj = DJUI.build();   // [BUNDLE] DJ retiré des applis
    if (typeof DUO !== 'undefined') U.screens.duo = DUO.build();   // [DUO] platine + matrice
    if (typeof PADS !== 'undefined') U.screens.pads = PADS.build(); U.screens.perso = PERSO.build();
    if (typeof SAMPLER !== 'undefined') U.screens.sampler = SAMPLER.build();   // [BUNDLE] sampler retiré des applis
    for (const k in U.screens) main.append(U.screens[k].el);
    // [CLAVIER] la page CLAVIER vit maintenant DANS la dalle du MIXEUR (même écran que SONS, tranches dessous)
    { const cb = U.screens.pistes && U.screens.pistes.el && U.screens.pistes.el.querySelector('.ed-clav');
      if (cb && U.screens.clavier && U.screens.clavier.el) cb.append(U.screens.clavier.el); }
    // [CLAVIER] les touches prennent la place des faders (en bas), les réglages restent dans la dalle (en haut)
    { const bas = U.screens.pistes && U.screens.pistes.el && U.screens.pistes.el.querySelector('.kb-bas');
      const kc = U.screens.clavier && U.screens.clavier.el && U.screens.clavier.el.querySelector('.kbd-case');
      if (bas && kc) bas.append(kc); }
    // [NOUVELLE INTERFACE] bandeau CLAVIER ÉPINGLÉ (composant clavier du kit) : joue la piste choisie, sous tous les écrans
    // fermer : la croix du bandeau le range sans repasser par l'écran CLAVIER (action CTRL « kbpin », apprenable)
    U.main = main; U.bande = KIT.clavier({ piste: () => (ST.tab === 'sampler' ? SAMPLER.piste() : ST.sel), fermer: () => { if (ST.kbPin) CTRL.fire('kbpin'); } }); U.pinOn = false; main.append(KIT.dalle('kit-bande', U.bande.el));
    if (typeof CRT !== 'undefined') CRT.apply();   // style d'écran CRT 80 (calques posés sur l'écran d'édition)
    ST.layer = 'mix'; ST.shift = 0; ST.recHold = 0; ST.learnMode = false;
    if (ST.metro) TB.metro.set(ST.metro);
    // [MAPPING SMC] pages perso (nom, vue, NORMAL / SHIFT) appliquées AVANT PAGES.init() : actives au redémarrage.
    if (typeof MAPPING !== 'undefined' && MAPPING.boot) MAPPING.boot(); if (typeof DJMIDI !== 'undefined' && DJMIDI.boot) DJMIDI.boot();   // [TIMECODE PAR MIDI] réception réseau relue avant le rôle et le moteur
    PAGES.init();   // la page d'avant, son écran et ce que font les boutons du SMC
    if (typeof ROLE !== 'undefined') ROLE.boot().then(() => { if (typeof MAPPING !== 'undefined' && MAPPING.afterBoot) MAPPING.afterBoot(); });   // [RÔLES] page de départ du rôle, puis page enregistrée dans MAPPING
    if (typeof MODULES !== 'undefined' && MODULES.mesureAuto) MODULES.mesureAuto();   // [NIVEAU] mesure de l'iPad, une fois, sans son
    fit();
    // [ROTATION] ui-rotation.js regroupe la rafale de « resize » d'iOS et applique portrait / paysage (UI.fit reste le filet)
    if (typeof ROTATION !== 'undefined' && ROTATION.demarrer) ROTATION.demarrer();
    else { let fitT = 0; window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fit, 90); }); }
    TB.on(onEngine);
    // [LATENCE] iOS 17 n'expose pas ctx.outputLatency : le natif prévient à chaque changement de sortie
    // (AirPods, casque, haut-parleur) pour rafraîchir l'estimation et l'avertissement Bluetooth.
    try {
      const NP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
      if (NP && NP.addListener) NP.addListener('audioRoute', () => { tampon(); });
    } catch (e) { /* module natif absent */ }
    // [SÉCURITÉ] au blur / arrière-plan : relâchement court (15 ms) pour ne pas laisser de note bloquée sans clic ;
    // la panique (MIDI.panic) reste le seul arrêt dur.
    try {
      window.addEventListener('blur', () => { if (coupe('allOffBlur', 'relâchement des notes au blur')) return; try { if (typeof TB !== 'undefined' && TB.allOff) TB.allOff(); } catch (e) { /* rien */ } });
      document.addEventListener('visibilitychange', () => { if (document.hidden) { if (coupe('allOffCache', 'relâchement des notes en arrière-plan')) return; try { if (typeof TB !== 'undefined' && TB.allOff) TB.allOff(); } catch (e) { /* rien */ } } });
    } catch (e) { /* rien */ }
    ETAT.abonner((what) => { U.dirty = true; if (what === 'all') U.kitRev++; prechaufferBientot(); });
    // tout geste relance l'audio si le navigateur l'a mis en pause ; un tap hors d'une bulle la ferme
    U.app.addEventListener('pointerdown', (e) => {
      if (TB.ctx && TB.ctx.state !== 'running' && !(typeof NET !== 'undefined' && NET.remote)) {
        try { if (TB.sessionLecture && !coupe('sessionToucher')) TB.sessionLecture(); } catch (e) { /* rien */ }
        TB.ctx.resume().catch(() => {});
      }
      if (popEl && !popEl.contains(e.target)) closePop();
    }, true);
    SONS.dropZone(U.app); tipsInit();   // fichiers ou dossier glissés sur l'écran → banque d'échantillons sur la piste choisie
    document.getElementById('learn').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (MIDI.learning) MIDI.learnCancel(); else ST.learnMode = false; });
    document.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Escape') { closePop(); if (MIDI.learning) MIDI.learnCancel(); else ST.learnMode = false; }
      else if (e.code === 'Space') { e.preventDefault(); CTRL.fire('playstop'); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); CTRL.fire(e.shiftKey ? 'redo' : 'undo'); }
      else if (!e.metaKey && !e.ctrlKey && !e.altKey && /^Digit[1-6]$/.test(e.code)) PAGES.go(PAGES.LIST[+e.code.slice(5) - 1]);   // touches 1–6 = pages
    });
    window.addEventListener('blur', () => { if (ST.recHold) CTRL.fire('recv', false); if (ST.shift) CTRL.fire('shift', false); });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    // [SAUVEGARDE] fermeture ou mise en arrière-plan : on fige et on écrit tout de suite le projet et l'interface,
    // sans attendre le minuteur de sauvegarde différée. Le stockage local est écrit de façon synchrone, ce qui garde
    // la dernière édition même si l'app est tuée avant la fin de l'écriture IndexedDB.
    const sauverAvantFermeture = () => {
      const t0 = performance.now();
      try { TB.commit(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('ui-base', e); }
      try { TB.save(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('ui-base', e); }
      try { CTRL.saveUI(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('ui-base', e); }
      try { if (typeof KEYS !== 'undefined') KEYS.sauver(); } catch (e) { /* rien */ }
      // [SUSPECTS] durée de cette écriture synchrone sur le fil principal : au journal, à comparer aux retards de la sonde
      try { if (typeof DEV !== 'undefined') DEV.note('app', 'sauvegarde avant fermeture : ' + (performance.now() - t0).toFixed(1) + ' ms'); } catch (e) { /* rien */ }
    };
    window.addEventListener('pagehide', () => { if (!coupe('sauveCache', 'sauvegarde à pagehide')) sauverAvantFermeture(); try { MIDI.ledsOff(); } catch (e) { /* rien */ } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !coupe('sauveCache', 'sauvegarde en arrière-plan')) sauverAvantFermeture(); });
    // [CINÉMATIQUE] l'écran noir laisse place à l'écran d'accueil TAMBOUR (l'application est déjà construite
    // derrière) ; le moteur se charge ensuite sans nouvel écran à toucher. Le son signature s'y joue et le
    // MIXEUR apparaît quand tout est prêt (voir start / CINE.reveler).
    CINE.montrer();
    requestAnimationFrame(frame);
    setTimeout(start, 80);
  }
  return Object.assign(U, { h, img, key, press, drag, pop, closePop, pbtn, seg, toast, local, show, boot, hideTip, fit, tampon, latenceSortie, NAV8 });
})();
