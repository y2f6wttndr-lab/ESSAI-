/* FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN.
 * Découpé dans sources/ui/ui-pistes/ ; relancer : node outils/assembler.js
 */
/* TAMBOUR·5 — interface : écran 8 PISTES (écran d'édition + 8 tranches, SMC à l'écran ou SMC branché)
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const PISTES = (() => {
  'use strict';
  const { h, img, key, press, drag, pbtn, seg, toast, clamp, COL } = UI;
  const D = Math.PI / 180;
  // une teinte par piste : mêmes couleurs que le graphe du démasquage et les rangées de la matrice
  const ROWC = ['#FF4040', '#FF8A1E', '#FFD21C', '#46E04A', '#1FD6EA', '#3D7DFF', '#A55CFF', '#FF4FB8'];
  // [COULEURS ÉCRAN 3D] bleu (textes et plan), vert (courbe), ambre (forme d'onde) : réglés dans
  // RÉGLAGES › APPARENCE (CUBECOL). Repli sur les teintes d'origine si le module n'est pas chargé.
  const cubeC = (k, a) => {
    if (typeof CUBECOL !== 'undefined') return CUBECOL.rgba(k, a);
    const f = { bleu: '130,185,225', vert: '51,255,102', ambre: '255,196,92' }[k] || '255,255,255';
    return 'rgba(' + f + ',' + (a == null ? 1 : a) + ')';
  };
  const cubeRGB = (k) => {
    if (typeof CUBECOL !== 'undefined') return CUBECOL.rgb(k);
    return { bleu: [130, 185, 225], vert: [51, 255, 102], ambre: [255, 196, 92] }[k] || [255, 255, 255];
  };
  const cubeHex = (k) => {
    if (typeof CUBECOL !== 'undefined') return CUBECOL.hex(k);
    return { bleu: '#82B9E1', vert: '#33FF66', ambre: '#FFC45C' }[k] || '#FFFFFF';
  };
  // effets globaux : ST.fxMode vaut true (bouton GLOBAL, page FX GLOB.) — avant, l'écran attendait 1 et ses molettes restaient vides
  const GLOB = () => !!ST.fxMode && ST.fxMode !== 2;
  let E = null; // écran d'édition
  let sonsBox = null, sonsI = -1;   // [ÉCRAN] choix des sons affiché DANS la dalle, en haut, sans surcouche
  const S = []; // tranches

  // ---------- molettes ambre de l'écran d'édition ----------
  function arcPath(a, b, r = 17, c = 23) {
    if (Math.abs(b - a) < 0.004) return '';
    const lo = Math.min(a, b), hi = Math.max(a, b), A0 = (-135 + 270 * lo) * D, A1 = (-135 + 270 * hi) * D;
    const p = (q) => (c + r * Math.sin(q)).toFixed(1) + ' ' + (c - r * Math.cos(q)).toFixed(1);
    return `M${p(A0)} A${r} ${r} 0 ${270 * (hi - lo) > 180 ? 1 : 0} 1 ${p(A1)}`;
  }
  function amberKnob(k) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 46 46'); svg.setAttribute('width', '58'); svg.setAttribute('height', '58'); svg.setAttribute('class', 'ak-svg');
    const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const x in a) e.setAttribute(x, a[x]); svg.append(e); return e; };
    // couleur par CSS : elle suit la couleur de l'écran (et, en 8 BITS, celle de la case où la molette est posée)
    mk('circle', { cx: 23, cy: 23, r: 17, fill: 'none', style: 'stroke: rgba(var(--amb-rgb), .22)', 'stroke-width': 3 });
    const arc = mk('path', { fill: 'none', style: 'stroke: var(--amb)', 'stroke-width': 3, 'stroke-linecap': 'round' });
    const tick = mk('path', { style: 'stroke: var(--amb)', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
    const gh = mk('circle', { r: 2.6, fill: '#BFE7FF', opacity: 0 });
    const lab = h('div', { class: 'ak-l' }), val = h('div', { class: 'ak-v' }), vp = h('span', { class: 'ak-vp' });
    const cell = h('div', { class: 'ak', role: 'slider' }, svg, h('div', { class: 'ak-lr' }, vp, lab), val);
    cell._k = k; cell._last = null; cell._tap = null;
    drag(cell, () => cell._id, { range: 170, menu: { slot: k }, tap: () => { if (cell._tap) cell._tap(); } });
    cell.sync = () => {
      const id = cell._id;
      if (!id) { if (cell._last !== 'x') { cell._last = 'x'; arc.setAttribute('d', ''); tick.setAttribute('d', ''); lab.textContent = ''; val.textContent = ''; cell.classList.add('empty'); } return; }
      const x = CTRL.get01(id), t = CTRL.text(id), g = MIDI.ghost(id), sig = x.toFixed(4) + t + (g == null ? '' : g.toFixed(3));
      if (sig === cell._last) return; cell._last = sig; cell.classList.remove('empty');
      const m = CTRL.meta(id), bip = !!(m && (m.bip || (m.min < 0 && m.max > 0)));
      arc.setAttribute('d', arcPath(bip ? 0.5 : 0, x));
      const a = (-135 + 270 * x) * D; tick.setAttribute('d', `M23 23 L${(23 + 9 * Math.sin(a)).toFixed(1)} ${(23 - 9 * Math.cos(a)).toFixed(1)}`);
      if (g != null) { const b = (-135 + 270 * g) * D; gh.setAttribute('cx', (23 + 17 * Math.sin(b)).toFixed(1)); gh.setAttribute('cy', (23 - 17 * Math.cos(b)).toFixed(1)); gh.setAttribute('opacity', 1); }
      else gh.setAttribute('opacity', 0);
      val.textContent = t;
    };
    cell.setMeta = (id, label) => { cell._id = id; cell._last = null; lab.textContent = label || ''; };
    cell.setVpot = (on) => { vp.textContent = on ? 'V' + (k + 1) + ' ' : ''; };
    // [ÉCRAN] libellé, valeur et position (0–1) de la molette, repris en bas du petit écran de la tranche
    cell.info = () => (cell._id ? { l: lab.textContent, v: val.textContent, x: CTRL.get01(cell._id) } : null);
    return cell;
  }
    let motSel = 0;   // [MOTS ≠ ÉCHANTILLONS] pad (0–63) choisi dans la matrice MOTS : indépendant de la sélection du sampler (ST.ech) ; déclaré ici pour précéder tous les fragments qui le lisent
  // ---------- écran d'édition ----------
  function buildEdit() {
    const chip = h('button', { class: 'chip solid' }, 'ÉDITION');
    const pageL = h('button', { class: 'chip-a', 'aria-label': 'Page précédente' }, '◀'), pageR = h('button', { class: 'chip-a', 'aria-label': 'Page suivante' }, '▶');
    // [MOLETTES] le libellé de page est un simple affichage : seuls les flèches ◀ ▶ changent de page.
    const pageT = h('span', { class: 'lcdt', style: 'cursor:default' }, 'PAGE 1 / 3');
    const pageCtl = h('div', { class: 'ed-pg' }, pageL, pageT, pageR);
    const fx = h('button', { class: 'chip', 'aria-label': 'Effets globaux (delay, réverb, master)' }, 'GLOBAL'), tfx = h('button', { class: 'chip', 'aria-label': 'Effets de la piste' }, 'FX');
    // une seule image : le son (calque du fond) et, par-dessus, la courbe de la page et ses poignées (calque du haut, transparent)
    const scope = h('canvas', { class: 'scope', width: 832, height: 432 });
    const envT = h('span', { class: 'chip ed-envt' }, 'ENVELOPPE');
    const env = h('canvas', { class: 'env', width: 832, height: 432 });
    // grille 8×8 : les 64 pas de la piste choisie
    const pat = h('canvas', { class: 'pat', width: 432, height: 432 });
    const GM = ['MOTIF', 'SEQ', 'MÉMOIRE', 'CHAÎNE', 'COUCHES', 'PATTERN', 'SONG', 'SMART KEY', 'PAD XY'];
    // [COUCHES] ST.edLay > 0 : la grille MOTIF dessine et modifie les pas de cette couche (et non la base)
    const LY = () => ST.edLay | 0, SS = (i) => (LY() ? TB.couches.get(i, LY()).s : TB.S.pat.t[i].s);
    const patT = h('button', { class: 'chip solid', 'aria-label': 'Mode de la matrice 8×8' }, GM[ST.edGrid | 0] || 'MOTIF'), patL = h('button', { class: 'lcdt', 'aria-label': 'Longueur / chaîne' }, '16 PAS');
    // [MOTIF ×2] doubler la longueur du motif de la piste en cours (les pas sont recopiés à la suite, jusqu'à 64 pas)
    const patX2 = h('button', { class: 'lcdt ed-x2', 'aria-label': 'Doubler le motif de la piste (×2)' }, '×2');
    press(patX2, { tap: () => {
      const i = ST.sel, T = TB.S.pat.t[i];
      if ((T.len | 0) >= 64) { toast('T' + (i + 1) + ' · DÉJÀ 64 PAS'); return; }
      CTRL.fire('len:' + i + ':x2');
      toast('T' + (i + 1) + ' · MOTIF ×2 · ' + T.len + ' PAS'); patSig = ''; CTRL.emit('pattern', i);
    } });
    const GMCOL = ['#FFB13D', '#33C8D8', '#9B5CF0', '#46C35A', '#E85CB4', '#FF8A1E', '#3D7DFF', '#20D6A5', '#FF5C7A'];
    const smartKeys = new Map();   // [SMART KEY] pointerId → case jouée
    let gmT = 0, gmMaxT = 0, gmAnimStart = 0, gmAnimColor = '#FFB13D', gmStopAt = 0;
    const gmAge = () => {
      if (!gmAnimStart) return 0;
      let a = Math.max(0, 1 - ((performance.now() - gmAnimStart) % 700) / 700);
      if (gmStopAt) a *= Math.max(0, 1 - (performance.now() - gmStopAt) / 260);
      return a;
    };
    function gmOverlay() {
      const a = gmAge(); if (!a) return;
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8, phase = 1 - a;
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 64; k++) {
        const wave = ((k % 8) + (k >> 3)) / 14, al = Math.max(0, 1 - Math.abs(phase - wave) * 5) * 0.6 * a;
        if (al <= 0) continue; c.globalAlpha = al; c.fillStyle = gmAnimColor;
        c.fillRect((k % 8) * (cs + gap), (k >> 3) * (cs + gap), cs, cs);
      }
      c.restore();
    }
    function gmStop() {
      clearTimeout(gmT); clearTimeout(gmMaxT); if (!gmAnimStart) return;
      gmStopAt = performance.now();
      if (typeof mid !== 'undefined' && mid) { mid.classList.add('gm-out'); mid.classList.remove('gm-flash'); }
      patSig = '';
      gmT = setTimeout(() => { gmAnimStart = 0; gmStopAt = 0; if (mid) mid.classList.remove('gm-out'); patSig = ''; }, 280);
    }
    function gmFlash(k) {
      if (typeof mid === 'undefined' || !mid) return;
      const c = GMCOL[k | 0] || GMCOL[0];
      clearTimeout(gmT); clearTimeout(gmMaxT); gmStopAt = 0; gmAnimStart = performance.now(); gmAnimColor = c;
      gmMaxT = setTimeout(gmStop, 2000);
      mid.classList.remove('gm-out'); mid.style.setProperty('--gm-c', c);
      patT.style.setProperty('--gm-c', c);
      mid.classList.remove('gm-flash'); void mid.offsetWidth; mid.classList.add('gm-flash');
    }
    // infos du son, du tempo, du pattern et du song, en haut à gauche de l'image
    const info = h('div', { class: 'ed-info' });
    const xyB = h('button', { class: 'chip', 'aria-label': 'Molettes ou pad XY' }, 'XY');
    press(xyB, { tap: () => { ST.knobXY = !ST.knobXY; CTRL.saveSoon(); requestAnimationFrame(fitGraph); } });
    const knobs = [...Array(8)].map((_, k) => amberKnob(k));
    const projT = h('span', { class: 'lcdt ed-proj' }, '');
    // [EFFETS] les boutons FX et GLOBAL se placent au-dessus du graphe, à la place du nom du projet ;
    // XY reste à sa place, en bout de la ligne des pages de l'écran d'édition.
    const projInfo = h('div', { class: 'ed-projline', 'aria-label': 'Effets, pages et effets globaux' }, tfx, pageCtl, fx);
    // compteur de mesures depuis le début de la lecture, à droite de MOTIF
    const measT = h('span', { class: 'lcdt ed-meas', 'aria-label': 'Compteur de bars' }, 'BAR 1');
    let measOn = false, measBeats = 0, measNum = 1, measLastBeat = 0;
    const edPages = h('div', { class: 'ed-pages' }, xyB), head = h('div', { class: 'ed-head' }, chip, projT, edPages);
    const gh = h('div', { class: 'ed-gh' }, h('div', { class: 'ed-gh-left' }, patT, measT), h('div', { class: 'ed-gh-tools' }, patX2, patL));
    const ghRow = h('div', { class: 'ed-ghrow' }, projInfo, gh);
    const edImg = h('div', { class: 'ed-img' }, scope, env, envT, info);
    // [ÉCRAN À GAUCHE · 3D] visualiseur spatial : cube filaire fixe et plan flottant (voir drawCube plus bas).
    // (le graphe et la matrice gardent leur place ; en mode 4 PISTES il part avec la colonne gauche)
    const cube = h('canvas', { class: 'cube-cv', width: 840, height: 716 });
    const cubx = cube.getContext('2d');
    // [MODE CUBE] liste des paramètres : même repère que le cube, son canevas déborde la colonne gauche jusqu'à la matrice
    const pcv = h('canvas', { class: 'cube-params-cv', width: 1000, height: 716 });
    const pcx = pcv.getContext('2d');
    const vide = h('div', { class: 'ed-vide', role: 'slider', 'aria-label': 'Fader de la piste (glisser dans la profondeur du cube) · double-tap sur le graph : zoom 2D', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '50' }, cube, pcv);
    const left = h('div', { class: 'ed-left' }, head, edImg, vide);
    const mid = h('div', { class: 'ed-grid' }, ghRow, pat);
    // [MIXEUR] l'en-tête MOTIF suit la largeur de la matrice carrée : bouton à gauche au-dessus d'elle.
    if (typeof ResizeObserver !== 'undefined') {
      let gw = -1;
      const ro = new ResizeObserver(() => { const w = pat.offsetWidth; if (w && w !== gw) { gw = w; gh.style.width = w + 'px'; } });
      ro.observe(pat);
    }
  // [GRAPHE] en paysage, le grand graphe occupe 4 cases de la matrice de haut (la moitié de sa hauteur)
  // et s'étend vers la droite jusqu'à la matrice ; son bord gauche et son haut ne bougent pas.
  // Le pad XY se range juste dessous, aligné sur ses bords gauche et droit. Les mesures viennent de l'écran (mis à l'échelle par transform) : on les ramène
  // aux pixels de la dalle avant de poser left / top / width / height.
    function fitGraph() {
      const st = edImg.style;
      if (document.documentElement.classList.contains('p4')) { st.cssText = ''; grid.style.cssText = ''; return; }
      const ri = inner.getBoundingClientRect(), rm = pat.getBoundingClientRect(), rl = left.getBoundingClientRect();
      if (!ri.width || !rm.width || !rl.width) return;
      const sc = ri.width / (inner.offsetWidth || ri.width) || 1;
      const X = (r) => (r.left - ri.left) / sc, Y = (r) => (r.top - ri.top) / sc;
      const rlR = X(rl) + rl.width / sc, rmT = Y(rm), rmH = rm.height / sc;
      // [MODE CUBE] le canevas de la liste va du bord gauche de la colonne gauche au bord gauche de la matrice ;
      // il dépasse donc la colonne gauche, et la liste se place dans l'espace libre entre le graph et la matrice.
      pcv.style.width = Math.max(0, Math.round(X(rm) - X(rl))) + 'px';
      const prL = X(projInfo.getBoundingClientRect());                 // début de l'en-tête de la matrice
      const gap = 10, zoneL = Math.max(rlR + gap, prL);   // ≈ 2 mm entre la colonne gauche et la matrice
      const side = Math.max(48, Math.round(rmH / 2));    // 4 cases de la matrice 8×8 en hauteur
      // le graphe s'agrandit vers la droite : son bord gauche reste à zoneL, son bord droit rejoint la matrice
      const mL = X(rm), gW = Math.max(side, Math.round(mL - gap - zoneL));
      projInfo.style.width = gW + 'px';                    // la barre FX · pages · GLOBAL épouse la largeur du graphe
      st.position = 'absolute'; st.flex = 'none'; st.width = gW + 'px'; st.height = side + 'px';
      st.left = Math.round(zoneL) + 'px'; st.top = Math.round(rmT) + 'px';
      st.right = 'auto'; st.bottom = 'auto'; st.margin = '0'; st.zIndex = '2';
      // le pad XY prend place juste sous le graphe, aligné sur sa largeur, même hauteur
      if (ST.knobXY) { grid.style.cssText = 'position:absolute;flex:none;grid-column:auto;grid-row:auto;left:' + Math.round(zoneL) + 'px;top:' + Math.round(rmT + side) + 'px;width:' + gW + 'px;height:' + side + 'px;margin:0;z-index:2;'; }
      else grid.style.cssText = '';
    }
    // [XY] à la place des 8 molettes : un pad façon Kaoss. X et Y = deux des 8 réglages de la page (toucher l'étiquette pour changer) ;
    // lâcher = retour aux valeurs d'avant, sauf HOLD. Bouton XY (en haut) : molettes ⇄ pad.
    const xyCv = h('canvas', { class: 'kx-cv', width: 680, height: 400 }), xyc = xyCv.getContext('2d');
    const xL = h('button', { class: 'kx-l kx-x' }), yL = h('button', { class: 'kx-l kx-y' }), xyHold = h('button', { class: 'kx-l kx-h' }, 'HOLD');
    const kaoss = h('div', { class: 'kx' }, xyCv, xL, yL, xyHold); kaoss.style.display = 'none';
    if (!Array.isArray(ST.xyA)) ST.xyA = [0, 1];
    const xyId = (a) => knobs[ST.xyA[a]] && knobs[ST.xyA[a]]._id;
    const nextK = (a) => { for (let d = 1; d <= 8; d++) { const n = (ST.xyA[a] + d) % 8; if (knobs[n]._id && n !== ST.xyA[1 - a]) { ST.xyA[a] = n; break; } } CTRL.saveSoon(); };
    press(xL, { tap: () => nextK(0) }); press(yL, { tap: () => nextK(1) }); press(xyHold, { tap: () => { ST.xyHold = !ST.xyHold; CTRL.saveSoon(); } });
    let xyP = null; const trail = [];
    const xySet = (e) => { const r = xyCv.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width), y = clamp(1 - (e.clientY - r.top) / r.height), a = xyId(0), b = xyId(1);
      if (a) CTRL.set01(a, x, 'ui'); if (b) CTRL.set01(b, y, 'ui'); trail.push({ x, y, t: performance.now() }); if (trail.length > 40) trail.shift(); };
    xyCv.style.touchAction = 'none';
    xyCv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { xyCv.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      const a = xyId(0), b = xyId(1); xyP = { a, b, va: a ? CTRL.get01(a) : 0, vb: b ? CTRL.get01(b) : 0 }; xySet(e); });
    xyCv.addEventListener('pointermove', (e) => { if (xyP) xySet(e); });
    const xyUp = () => { if (!xyP) return; if (!ST.xyHold) { if (xyP.a) CTRL.set01(xyP.a, xyP.va, 'ui'); if (xyP.b) CTRL.set01(xyP.b, xyP.vb, 'ui'); } xyP = null; CTRL.commitSoon(400); };
    xyCv.addEventListener('pointerup', xyUp); xyCv.addEventListener('pointercancel', xyUp); xyCv.addEventListener('lostpointercapture', xyUp);
    // [ÉCRAN] le pad XY prend la couleur de l'écran choisie (P3, P4, B43, AMBRE…), comme les autres écrans ;
    // la valeur est relue jusqu'à quatre fois par seconde pour suivre un changement de couleur sans recalcul à chaque image.
    let xyRGB = '255,177,61', xyRGBT = -1e9;
    function xyCouleur(now) {
      if (now - xyRGBT > 250) {
        const v = getComputedStyle(xyCv).getPropertyValue('--amb-rgb').trim();
        xyRGB = v || '255,177,61'; xyRGBT = now;
      }
      return xyRGB;
    }
    function drawXY(now) {
      const c = xyc, W = xyCv.width, H = xyCv.height, a = xyId(0), b = xyId(1);
      const RGB = xyCouleur(now);
      // [FOND] le pad laisse voir le fond du grand écran (aucun aplat noir ni dégradé propre)
      c.clearRect(0, 0, W, H);
      c.strokeStyle = 'rgba(' + RGB + ',.12)'; c.lineWidth = 1; for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(i * W / 8, 0); c.lineTo(i * W / 8, H); c.stroke(); } for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(0, i * H / 5); c.lineTo(W, i * H / 5); c.stroke(); }
      for (const p of trail) { const age = (now - p.t) / 700; if (age > 1) continue; c.fillStyle = 'rgba(' + RGB + ',' + (0.35 * (1 - age)).toFixed(3) + ')'; c.beginPath(); c.arc(p.x * W, (1 - p.y) * H, 26 * (1 - age) + 4, 0, 7); c.fill(); }
      const x = a ? CTRL.get01(a) : 0.5, y = b ? CTRL.get01(b) : 0.5, px = x * W, py = (1 - y) * H;
      const rg = c.createRadialGradient(px, py, 0, px, py, xyP ? 70 : 40); rg.addColorStop(0, 'rgba(' + RGB + ',' + (xyP ? '.95' : '.55') + ')'); rg.addColorStop(1, 'rgba(' + RGB + ',0)');
      c.fillStyle = rg; c.beginPath(); c.arc(px, py, xyP ? 70 : 40, 0, 7); c.fill();
      c.strokeStyle = 'rgba(' + RGB + ',.35)'; c.beginPath(); c.moveTo(px, 0); c.lineTo(px, H); c.moveTo(0, py); c.lineTo(W, py); c.stroke();
      const lx = 'X · ' + (a ? CTRL.meta(a).lbl + ' ' + CTRL.text(a) : '—'), ly = 'Y · ' + (b ? CTRL.meta(b).lbl + ' ' + CTRL.text(b) : '—');
      if (xL.textContent !== lx) xL.textContent = lx; if (yL.textContent !== ly) yL.textContent = ly; xyHold.classList.toggle('on', !!ST.xyHold);
    }
    const grid = h('div', { class: 'ed-knobs' }, knobs, kaoss);
    const inner = h('div', { class: 'ed-inner' }, left, mid, grid);
    // [GRAPHE] le carré se cale sur la matrice : on observe la dalle et la matrice une fois qu'elles existent
    if (typeof ResizeObserver !== 'undefined') {
      const rog = new ResizeObserver(fitGraph);
      rog.observe(inner); rog.observe(pat);
    }
    window.addEventListener('resize', fitGraph);
    // [ÉCRAN] le choix des sons est un bloc DANS la dalle, en haut, sans papier ni surcouche : il remplace
    // la forme d'onde, la matrice et les molettes le temps du choix (elles reviennent à la fermeture).
    sonsBox = h('div', { class: 'ed-sons', role: 'dialog', 'aria-label': 'Choix des sons' });
    inner.prepend(sonsBox);
    // [CLAVIER] la page CLAVIER se montre aussi dans la dalle : son élément vient ici (voir ui-base.js)
    const clavBox = h('div', { class: 'ed-clav' });
    inner.append(clavBox);
    // vitre et lunette du tube : un rendu 3D posé par-dessus la dalle (il ne bloque aucun geste)
    const el = h('div', { class: 'edit' }, inner, img('3d/ecran-crt.webp', '', 'ed-glass'), img('bezel.webp', '', 'ed-bezel'));
    el._potInfo = (k) => (knobs[k | 0] && knobs[k | 0].info ? knobs[k | 0].info() : null);
    // ---------- [MODE 4 PISTES] le même écran rangé en carré (ui-quatre.js) : les mêmes éléments changent de place ----------
    // [MATRICE] une seule fonction pour changer de mode : la rangée tactile et l'action MIDI « matmode » passent par là
    // (plus de duplication entre les deux chemins).
    function setGm(k) {
      k = Math.max(0, Math.min(GM.length - 1, k | 0));
      if (k !== 7) releaseSmartKeys();
      ST.edGrid = k; ST.page = 0; if (k === 5 || k === 6 || k === 7 || k === 8) { ST.edLay = 0; patPage = 0; }
      // MOTIF, SEQ et CHAÎNE : les molettes de l'écran prennent la page PISTE · PAS de leur mode
      ST.seqPots = (k === 0 || k === 1 || k === 3) ? 1 : 0;
      patT.textContent = GM[k]; patSig = ''; gmFlash(k); CTRL.saveSoon();
    }
    const modeB = GM.map((n, k) => { const b = h('button', { class: 'p4m', 'aria-label': 'Matrice : ' + n }, n);
      press(b, { down: () => setGm(k), up: () => gmStop(), id: 'matmode:' + k }); return b; });
    // les modes de la matrice sont mappables au MIDI (LEARN)
    CTRL.ext('matmode', { fire(r, on) { if (on === false) return; const k = +r.arg | 0; if (k < 0 || k >= GM.length) return; setGm(k); CTRL.emit('state', 'page'); }, label: (r) => 'MODE MATRICE ' + (GM[+r.arg | 0] || '') });
    let slotConf = -1;
    const slots = [...Array(64)].map((_, k) => {
      const b = h('button', { class: 'p4s', 'aria-label': 'Séquence ' + (k + 1) + ' du song' }, String(k + 1));
      press(b, {
        tap: () => { if (typeof NET !== 'undefined' && NET.remote) { NET.send('seqslot:' + k, true); toast('SÉQUENCE ' + (k + 1) + ' SUR L’AUTRE iPAD'); return; }
          if (!TB.bank.list[k]) { toast('SÉQUENCE ' + (k + 1) + ' VIDE · APPUI LONG : Y RANGER LA SÉQUENCE EN COURS'); return; }
          TB.bank.load(k, false); CTRL.applyMutes(); toast(TB.playing ? 'SÉQUENCE ' + (k + 1) + ' À LA MESURE SUIVANTE' : 'SÉQUENCE ' + (k + 1)); },
        long: () => { if (TB.bank.list[k] && TB.bank.slot !== k && slotConf !== k) { slotConf = k; toast('SÉQUENCE ' + (k + 1) + ' PLEINE · APPUI LONG ENCORE POUR REMPLACER'); return; }
          slotConf = -1; TB.bank.store(k); TB.save(); toast('SÉQUENCE EN COURS → ' + (k + 1)); }
      });
      return b;
    });
    const songT = h('span', { class: 'lcdt' }, ''), fxBox = h('div', { class: 'p4fb' });
    const titre = (t, extra) => h('div', { class: 'p4h' }, h('span', { class: 'chip solid' }, t), extra || null);
    // en haut de l'écran : quelles pistes (toucher = 1–4 ⇄ 5–8), le tempo (glisser), la mémoire
    const bankC = h('button', { class: 'chip p4-bank', 'aria-label': 'Page à l’écran : toucher pour changer (PAGE A / PAGE B)' }, 'PAGE A');
    // pistes à l'écran : 1–4 ⇄ 5–8 ; en 4 PISTES, le choix des pistes qui tournent et de leur moteur
    press(bankC, { tap: () => { if (QUATRE.quatre()) QUATRE.choix(bankC); else QUATRE.banque((ST.p4b | 0) ? 0 : 1); }, long: () => QUATRE.choix(bankC) });
    const bpmT = h('span', { class: 'lcdt p4-bpm', role: 'slider', 'aria-label': 'Tempo (glisser vers le haut ou le bas)' }, '120 BPM');
    drag(bpmT, () => 'bpm', { range: 400, axis: 'y' });
    const memC = h('button', { class: 'chip', 'aria-label': 'Mémoire : sons et séquences' }, 'MÉMOIRE'); press(memC, { tap: () => MEM.open(memC) });
    const p4head = h('div', { class: 'p4-head' }), p4mat = h('div', { class: 'p4cel p4-mat' });
    const p4editBox = h('div', { class: 'p4-edit-box' }), p4fxBox = h('div', { class: 'p4-fx-box' });
    const p4padsBox = h('div', { class: 'p4-pads-box' });
    const p4xy = h('div', { class: 'p4cel p4-xy' }, titre('XY', h('span', { class: 'lcdt' }, 'PAD')));
    const kg1 = h('div', { class: 'p4kg' }), kg2 = h('div', { class: 'p4kg' });   // conteneurs des rotatifs (le paysage les reprend)
    const p4bot = h('div', { class: 'p4-bot' },
      h('div', { class: 'p4cel p4-bloc' }, titre('BLOC 1', h('span', { class: 'lcdt' }, '1 – 4')), kg1),
      h('div', { class: 'p4cel p4-bloc' }, titre('BLOC 2', h('span', { class: 'lcdt' }, '5 – 8')), kg2));
    // [PORTRAIT] page CLAVIER : la vue déjà codée avec ACCORDS (tonalité + transposition) et ARPÈGE, puis le clavier du kit
    let p4ton = null, p4arp = null;
    if (typeof KEYS !== 'undefined' && KEYS.tonalPanel) p4ton = KEYS.tonalPanel(true);
    if (typeof TB !== 'undefined' && TB.arp) {
      const box = h('div', { class: 'p4-arp' });
      const GATES = [0.25, 0.5, 0.75, 1];
      const syn = (i) => ETAT.kit.v[i].type !== 'drum';
      const track = () => { const i = ST.sel | 0; if (syn(i)) return i; for (let k = 0; k < 8; k++) if (syn(k)) return k; return 0; };
      let sig = '';
      const draw = () => {
        const i = track(), C = TB.arp.get(i), s = i + '|' + JSON.stringify(C); if (s === sig) return; sig = s;
        box.textContent = '';
        const set = (o) => { TB.arp.set(i, o); TB.save(); sig = ''; draw(); };
        const row = (k2, ...c) => h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, k2), ...c);
        const g = GATES.reduce((a, b) => (Math.abs(b - C.gate) < Math.abs(a - C.gate) ? b : a));
        const modes = seg(TB.arp.MODES, C.mode, (v) => set({ mode: v })); modes.classList.add('wrap');
        // [ARPÈGE → RÉGLAGE] même rangée CIBLE que l'écran CLAVIER (notes, filtre, morphing, tout réglage)
        const cibleRow = (typeof KEYS !== 'undefined' && KEYS.arpCible) ? KEYS.arpCible(i, C, set) : [];
        const rows = [
          h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'ARPÈGE'), seg(['NON', 'OUI'], C.on, (v) => set({ on: v })), h('span', { class: 'tn-k sm' }, 'MAINTIEN'), seg(['NON', 'OUI'], C.latch, (v) => set({ latch: v }))),
          row('MODE', modes),
          row('VITESSE', seg(TB.arp.RATES, C.rate, (v) => set({ rate: v }))),
          row('OCTAVES', seg([1, 2, 3, 4].map((n) => ({ n: String(n), v: n })), C.oct, (v) => set({ oct: v }))),
          h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'CIBLE'), ...cibleRow)];
        if (!C.dest) rows.push(row('DURÉE', seg(GATES.map((x) => ({ n: Math.round(x * 100) + ' %', v: x })), g, (v) => set({ gate: v }))));
        box.append(...rows);
      };
      draw();
      p4arp = { el: box, sync: draw };
    }
    const p4kb = (typeof KIT !== 'undefined' && KIT.clavier) ? KIT.clavier({ piste: () => (typeof ST !== 'undefined' ? ST.sel | 0 : 0) }) : null;
    const p4panels = h('div', { class: 'p4-clav-panels' }, p4ton, p4arp ? p4arp.el : null);
    // clavier AZERTY de l'écran (T3) : il remplace le clavier de notes et écrit le texte du TTS
    const AZ = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN', 'ÉÈÀÇ\'?!'];
    const azEl = h('div', { class: 'p4-az' });
    for (const r of AZ) {
      const row = h('div', { class: 'p4-az-r' });
      for (const ch of r) {
        const b = h('button', { class: 'p4-az-k', 'aria-label': 'Lettre ' + ch }, ch);
        press(b, { tap: () => CTRL.fire('parole:lettre:' + ch.charCodeAt(0)) });
        row.append(b);
      }
      azEl.append(row);
    }
    { const row = h('div', { class: 'p4-az-r' });
      const bw = h('button', { class: 'p4-az-k wide' }, 'ESPACE'); press(bw, { tap: () => CTRL.fire('parole:espace') });
      const br = h('button', { class: 'p4-az-k' }, '⌫'); press(br, { tap: () => CTRL.fire('parole:retour') });
      const bv = h('button', { class: 'p4-az-k' }, 'TOUT EFFACER'); press(bv, { tap: () => CTRL.fire('parole:vider') });
      row.append(bw, br, bv); azEl.append(row); }
    // en page CLAVIER, T1–T4 changent la VUE dans l'écran (sans fenêtre) : ACCORD · ARPÈGES · TTS · FREDONNE
    let p4cview = 'accord', p4tts = null, p4fred = null;
    const p4cfBtns = [];
    function setClavView(v) {
      p4cview = v;
      if (v === 'tts' && !p4tts && typeof PAROLE !== 'undefined') {
        p4tts = PAROLE.vue({ pad: () => ({ B: 0, k: 0, nom: 'A1' }), fixe: true }); p4tts.el.classList.add('on'); p4panels.append(p4tts.el);
        // le clavier AZERTY du bas marche aussi ; le champ reste saisissable au clavier iPad,
        // mais on ne l'ouvre pas automatiquement en arrivant sur la vue (il masquerait ÉCOUTER)
        const inp = p4tts.el.querySelector('input.par-txt');
        if (inp) { inp.blur(); setTimeout(() => { if (document.activeElement === inp) inp.blur(); }, 300); }
      }
      if (v === 'fred' && !p4fred && typeof FREDONNE !== 'undefined') { p4fred = FREDONNE.vue({ quitter: () => { if (p4fred && p4fred.exit) p4fred.exit(); setClavView('accord'); } }); p4fred.el.classList.add('on'); p4panels.append(p4fred.el); }
      if (p4ton) p4ton.classList.toggle('off', v !== 'accord');
      if (p4arp) p4arp.el.classList.toggle('off', v !== 'arp');
      if (p4tts) p4tts.el.classList.toggle('off', v !== 'tts');
      if (p4fred) p4fred.el.classList.toggle('off', v !== 'fred');
      const act = { accord: 0, arp: 1, tts: 2, fred: 3 }[v];
      p4cfBtns.forEach((b, k) => b.classList.toggle('on', k === act));
      // T3 (TTS) et T4 (FREDONNE) : le menu a besoin de toute la hauteur → pas de clavier de notes
      if (azEl) azEl.style.display = (v === 'tts') ? 'flex' : 'none';
      if (p4kb) p4kb.el.style.display = (v === 'tts' || v === 'fred') ? 'none' : '';
    }
    el._syncClav = () => { if (p4cview === 'tts' && p4tts && p4tts.sync) p4tts.sync(); if (p4cview === 'fred' && p4fred && p4fred.sync) p4fred.sync(); };
    // adapte chaque menu du clavier à la hauteur disponible : tout doit s'afficher, sans coupe
    el._fitClav = () => {
      const W = p4panels.clientWidth, H = p4panels.clientHeight; if (!W || !H) return;
      if (p4panels.scrollTop) p4panels.scrollTop = 0;   // pas de décalage vertical qui couperait le haut du menu
      const node = p4cview === 'accord' ? p4ton : p4cview === 'arp' ? (p4arp && p4arp.el) : p4cview === 'tts' ? (p4tts && p4tts.el) : (p4fred && p4fred.el);
      p4panels.querySelectorAll(':scope > *').forEach((n) => { n.style.transform = ''; n.style.width = ''; n.style.transformOrigin = ''; });
      if (!node) return;
      // [PORTRAIT] le panneau Réglages (tonalité, arpège…) doit tenir EN ENTIER : on le réduit pour la largeur ET la hauteur.
      const w = Math.max(node.scrollWidth || 0, node.offsetWidth || 0), h = node.offsetHeight || 0;
      if (w <= W + 1 && h <= H + 1) return;
      const s = Math.max(.5, Math.min(1, W / Math.max(1, w), H / Math.max(1, h)));
      node.style.transformOrigin = 'top left';
      node.style.transform = 'scale(' + s + ')';
      node.style.width = (100 / s) + '%';
    };
    const p4kbBox = h('div', { class: 'p4-kb-box' }, p4panels, p4kb ? p4kb.el : null, azEl);
    const p4regBox = h('div', { class: 'p4-reg-box' });
    el._regBox = p4regBox;
    el._kb = p4kb; el._ton = p4ton; el._arp = p4arp;
    const p4 = h('div', { class: 'p4e' }, p4head, h('div', { class: 'p4-g' },
      h('div', { class: 'p4-col' }, p4kbBox, p4regBox, p4editBox, p4fxBox, p4padsBox, p4mat)), p4bot);
    el._fxBox = p4fxBox;
    el._padsBox = p4padsBox;
    let p4on = false;
    el._p4 = (on) => {
      on = !!on; if (on === p4on) return; p4on = on;
      if (on) {
        p4head.append(chip, projT, bankC, bpmT, memC, pageCtl); p4editBox.append(edImg); p4mat.append(gh, pat); p4xy.append(kaoss); fxBox.append(tfx, fx);
        kg1.append(...knobs.slice(0, 4)); kg2.append(...knobs.slice(4));
        left.remove(); mid.remove(); grid.remove(); inner.append(p4);
      } else {
        // [ROTATION] les écrans accueillis (RÉGLAGES, EFFETS, PADS) retournent chez eux AVANT que .p4e ne quitte la page
        const maison = UI.screens && UI.screens.pistes ? UI.screens.pistes.el.parentNode : null;
        const sortir = (S2, box, cls) => { if (maison && S2 && S2.el && S2.el.parentNode === box) { maison.append(S2.el); S2.el.classList.remove(cls); S2.el.style.cssText = ''; } };
        sortir(UI.screens && UI.screens.reglages, p4regBox, 'p4-embed');
        sortir(UI.screens && UI.screens.effets, p4fxBox, 'p4-embed-fx');
        sortir(UI.screens && UI.screens.sampler, p4padsBox, 'p4-embed-pads');
        projInfo.append(tfx, pageCtl, fx); edPages.append(xyB); head.append(chip, projT, matCtl, edPages);
        left.append(head, edImg, vide); ghRow.append(gh); mid.append(ghRow, pat); grid.append(...knobs, kaoss);
        p4.remove(); inner.append(left, mid, grid);
      }
      sig = ''; envSig = ''; patSig = '';
    };
    function p4frame(now) {
      const gm = ST.edGrid | 0; modeB.forEach((b, k) => b.classList.toggle('on', k === gm));
      const L = TB.bank.list, cur = TB.bank.slot, pd = TB.bank.pending, bl = Math.floor(now / 250) % 2;
      slots.forEach((b, k) => { b.classList.toggle('full', !!L[k]); b.classList.toggle('cur', cur === k); b.classList.toggle('pend', pd === k && !!bl); });
      const t = (cur >= 0 ? 'SÉQ. ' + (cur + 1) : 'SÉQ. –') + (pd >= 0 ? ' → ' + (pd + 1) : '') + ' · ' + L.filter((x) => x).length + '/64';
      if (songT.textContent !== t) songT.textContent = t;
      const b = ST.p4b | 0, bt = QUATRE.quatre() ? '4 PISTES · ' + TB.pistes.actives.map((x, i) => (x ? 'T' + (i + 1) : '')).filter(Boolean).join(' ') : 'PAGE ' + (b ? 'B' : 'A') + ' · T' + (b * 4 + 1) + '–T' + (b * 4 + 4); if (bankC.textContent !== bt) bankC.textContent = bt;
      const v = Math.round(TB.S.bpm) + ' BPM'; if (bpmT.textContent !== v) bpmT.textContent = v;
    }
    // [RÉGLAGES DU SON] les huit potentiomètres montrent les pages du SON de la piste choisie : on revient au son
    // (pas aux effets), page 1, et on referme la dalle SONS si elle était ouverte (c'est elle qui masquait les molettes).
    // Le chip du son comme le petit graph d'une tranche rendent TOUJOURS les 8 molettes au son, même en
    // MOTIF / SEQ / CHAÎNE (le bouton MOTIF, lui, les rend au séquenceur).
    function reglagesSon() {
      closeSons();
      const i = ST.sel, gm = ST.edGrid | 0;
      ST.seqPots = 0;   // [MOTIF] le chip du son rend toujours les molettes au son ; le bouton MOTIF les rend au séquenceur
      ST.fxMode = 0;
      if (gm === 4) { ST.edGrid = 0; ST.edLay = 0; patPage = 0; }
      ST.page = 0;
      if (typeof PAGES !== 'undefined') PAGES.go('edit');
      patT.textContent = GM[ST.edGrid | 0] || 'MOTIF'; patSig = '';
      CTRL.emit('state', 'page'); relabel();
      toast('RÉGLAGES DU SON · T' + (i + 1) + ' ' + TB.NAMES[i]);
    }
    // chip du TYPE DE SON (au-dessus du graph) : appui court = les réglages des 8 molettes, appui long = le choix du son
    chip._tip = 'APPUI COURT : LES RÉGLAGES DU SON (LES 8 MOLETTES) · APPUI LONG : LE CHOIX DU SON (MOTEUR, BANQUE, PRESETS, STYLE)';
    press(chip, { tap: () => reglagesSon(), long: () => sounds(chip, ST.sel) });
    // [MOTIF] premier appui (ou appui après une pause de 3 s) : la matrice MOTIF et ses 4 potentiomètres
    // (longueur, résolution, sens, décalage). En SEQ : probabilité, ratchet, transpose, hauteur, durée, accent, position, copy.
    // Les appuis rapprochés font ensuite défiler les pages de la matrice : MOTIF → SEQ → MÉMOIRE → CHAÎNE → …
    let motifT = 0;
    press(patT, { down: () => {
      const t = performance.now(), repos = t - motifT > 3000; motifT = t;
      if (repos) {
        closeSons();
        ST.seqPots = 1; setGm(0);   // MOTIF, page 1 (setGm borne l'index et remet ST.page à 0)
        ST.fxMode = 0; ST.edLay = 0;
        if (typeof PAGES !== 'undefined') PAGES.go('edit', { quiet: true });
        return;
      }
      setGm(((ST.edGrid | 0) + 1) % GM.length);
      ST.seqPots = (ST.edGrid === 0 || ST.edGrid === 1 || ST.edGrid === 3) ? 1 : 0;
    }, up: () => gmStop() });
    press(patL, { tap: () => {
      const gm = ST.edGrid | 0;
      if (gm === 3) { const g = TB.motif.get(ST.sel); TB.motif.chainOn(ST.sel, g.chainOn ? 0 : 1); TB.save(); patSig = ''; toast(g.chainOn ? 'CHAÎNE COUPÉE' : 'CHAÎNE EN LECTURE'); }
      else if (gm === 5) { patPage = patPage ? 0 : 1; patSig = ''; toast('PATTERN · PAS ' + (patPage * 8 + 1) + '–' + (patPage * 8 + 8)); }
      else if (gm === 6) toast('SONG · SÉQUENCE ' + ((TB.bank.slot | 0) + 1) + ' · ' + TB.bank.list.filter((x) => x).length + '/64');
      else if (gm === 7) {   // [SMART KEY] l'étiquette de la matrice fait défiler les modes intelligents
        if (typeof SMART === 'undefined') return;
        const ordre = ['note', 'accord', 'strum', 'auto', 'evolution', 'tambour'];
        const n = ordre[(ordre.indexOf(SMART.mode) + 1) % ordre.length];
        SMART.setMode(n); CTRL.emit('state', 'modes'); patSig = '';
        toast('SMART KEY · ' + n.toUpperCase() + (n === 'note' ? ' · CLAVIER CLASSIQUE' : ''));
      }
      else if (gm === 8) { ST.xyHold = !ST.xyHold; CTRL.saveSoon(); patSig = ''; toast('PAD XY · HOLD ' + (ST.xyHold ? 'OUI' : 'NON')); }   // [PAD XY] l'étiquette allume / coupe HOLD
    } });
    press(pageL, { tap: () => CTRL.fire('page:-1') });
    press(pageR, { tap: () => CTRL.fire('page:+1') });
    press(fx, { tap: () => CTRL.fire('fxmode') });
    press(tfx, { tap: () => CTRL.fire('trkfx:sel') });
    const sx = scope.getContext('2d'), ex = env.getContext('2d');
    const hist = new Float32Array(240); let hp = 0, sig = '', envSig = '';
    function relabel() {
      // [MATRICE] en MOTIF, SEQ et CHAÎNE, les molettes prennent les pages de séquence (même défilement ◀ ▶ qu'en ÉDITION)
      const gm = ST.edGrid | 0, seqK = CTRL.seqPotActive();   // même prédicat que resolve('slot:n') : l'écran montre ce que les V-pots tournent
      const SQP = [{ n: 'PISTE · PAS', k: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => '@sq:' + n) }, { n: 'NOTES DE LA RANGÉE', k: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => '@sn:' + n) }];
      const LYP = [{ n: 'COUCHE ' + ((ST.edLay | 0) + 1) + ' · T' + (ST.sel + 1), k: ['@ly:0', '@ly:1', '@ly:2'] }];
      const i = ST.sel, pgs = !ST.fxMode && gm === 4 ? LYP : seqK ? SQP : ST.fxMode === 2 ? PARAMS.trackFxPages(i) : ST.fxMode ? PARAMS.FXPAGES : PARAMS.pages(i); ST.page = Math.min(ST.page, pgs.length - 1);
      const pg = pgs[ST.page]; ST.pageN = pgs.length;
      chip.textContent = ST.fxMode === 2 ? 'FX · T' + (i + 1) + ' ' + TB.NAMES[i] : ST.fxMode ? 'EFFETS GLOBAUX' : 'T' + (i + 1) + ' ' + TB.NAMES[i];
      fx.classList.toggle('solid', GLOB()); tfx.classList.toggle('solid', ST.fxMode === 2);
      pageT.textContent = (ST.page + 1) + '/' + pgs.length + ' ' + pg.n.replace(/^EFFETS PISTE · /, '');
      knobs.forEach((c, k) => {
        const key = pg.k[k];
        c._tap = null; c.classList.remove('pas-sel');
        if (!key) { c.setMeta(null, ''); return; }
        // « # » = cible directe (shuf, grv, galgo, bpm) ; « @ » = page virtuelle ; « pad:… » = réglage du pad/slice ;
        // sinon réglage de piste ou effet global
        const id = key[0] === '@' || key[0] === '#' ? key.slice(1) : key.indexOf(':') >= 0 ? key : GLOB() ? 'fx:' + key : 'p:' + i + ':' + key, m = CTRL.meta(id);
        c.setMeta(m ? id : null, m ? m.lbl : '');
        // [NOTES DE LA RANGÉE] un appui simple sur la molette d'un pas le sélectionne (sans changer sa note) :
        // la page PISTE · PAS règle alors sa PROBABILITÉ, son RATCHET et sa DURÉE (le dernier pas touché).
        const sn = /^@sn:(\d+)$/.exec(key || '');
        if (sn) {
          const step = ((ST.stepRow | 0) * 8) + (+sn[1] | 0);
          c._tap = () => { ST.stepLast = step; ST.stepRow = step >> 3; patSig = ''; CTRL.emit('pattern', i); toast('PAS ' + (step + 1) + ' SÉLECTIONNÉ · PAGE PISTE · PAS : PROBABILITÉ, RATCHET, DURÉE'); };
          c.classList.toggle('pas-sel', step === (ST.stepLast | 0));
        }
        // [MATRICE] un appui simple sur une molette en MOTIF / SEQ / CHAÎNE affiche immédiatement le réglage du mode
        // (MOTIF : longueur, résolution, sens, décalage · CHAÎNE : song, tempo, résolution, jump · SEQ : les 8 réglages du pas).
        else if (/^@sq:(\d+)$/.test(key || '')) {
          c._tap = () => {
            const g = ST.edGrid | 0;
            if (g !== 0 && g !== 1 && g !== 3) return;
            if (!ST.seqPots) { ST.seqPots = 1; relabel(); }
            const rid = key.slice(1), m2 = CTRL.meta(rid);
            if (m2) toast('MATRICE · ' + m2.lbl + ' · ' + (m2.fmt ? m2.fmt(CTRL.get(rid)) : ''));
          };
        }
      });
      envSig = '';
    }
    // ---- grand écran : PORTRAIT DU SON (rendu réel de la piste choisie : le coup de batterie, ou une note de synthé),
    // recalculé dès qu'un réglage bouge, avec un fondu de l'ancien au nouveau ; le son en cours de lecture passe par-dessus ;
    // le réglage qu'on vient de toucher s'affiche en grand. En EFFETS GLOBAUX : le niveau de sortie.
    const PW = 420, PD = 320;
    const P = { env: new Float32Array(PW), envT: new Float32Array(PW), det: new Float32Array(PD), detT: new Float32Array(PD), sig: '', busy: false, want: true, last: 0, dur: 0.7, ok: true, note: '', cost: 0 };
    const portraitSig = () => { const kv = ETAT.kit.v[ST.sel]; return ST.sel + '|' + kv.type + '|' + kv.algo + '|' + kv.mode + '|' + kv.filt + '|' + kv.root + '|' + JSON.stringify(kv.p); };
    function analyse(d, sr, kv) {
      let pk = 1e-6, end = d.length;
      for (let k = 0; k < d.length; k++) { const v = Math.abs(d[k]); if (v > pk) pk = v; }
      if (kv.type === 'drum') {
        // filtre et drive de la tranche (ils ne sont pas dans le rendu du coup)
        const p = kv.p, fc = 20 * Math.pow(1000, p.cutoff == null ? 1 : p.cutoff), a = 1 - Math.exp(-2 * Math.PI * Math.min(fc, sr * 0.45) / sr), ft = kv.filt | 0, dr = 1 + (p.drive || 0) * 8;
        let l1 = 0, l2 = 0; const o = new Float32Array(d.length); pk = 1e-6;
        for (let k = 0; k < d.length; k++) { l1 += (d[k] - l1) * a; l2 += (l1 - l2) * a; let y = ft === 2 ? d[k] - l2 : ft === 1 ? l1 - l2 : l2; if (dr > 1.01) y = Math.tanh(y * dr); o[k] = y; const v = Math.abs(y); if (v > pk) pk = v; }
        d = o; const th = pk * 0.001; while (end > sr * 0.12 && Math.abs(d[end - 1]) < th) end--; end = Math.min(d.length, Math.max(Math.round(sr * 0.12), end + Math.round(sr * 0.02)));
      }
      for (let c = 0; c < PW; c++) { const a = Math.floor(c * end / PW), b = Math.max(a + 1, Math.floor((c + 1) * end / PW)); let m = 0; for (let k = a; k < b && k < d.length; k++) { const v = Math.abs(d[k]); if (v > m) m = v; } P.envT[c] = m / pk; }
      const one = kv.type === 'drum' || (kv.type === 'sample' && ST.sel < 4);
      const f0 = one ? 0 : 440 * Math.pow(2, (TB.tonal.stepNote(ST.sel, 0) - 69) / 12), span = Math.max(16, f0 ? Math.min(end * 0.5, sr / f0 * 3) : Math.min(end * 0.5, sr * 0.03)), s0 = one ? 0 : Math.floor(end * 0.22);
      let dp = 1e-6; for (let k = 0; k < span; k++) dp = Math.max(dp, Math.abs(d[s0 + k] || 0));
      for (let c = 0; c < PD; c++) { const x = s0 + c * span / PD, k = Math.floor(x), f = x - k; P.detT[c] = ((d[k] || 0) * (1 - f) + (d[k + 1] || 0) * f) / dp; }
      P.dur = end / sr; P.note = f0 ? PARAMS.note(TB.tonal.stepNote(ST.sel, 0)) : '';
    }
    async function renderPortrait() {
      P.busy = true; P.want = false; P.last = performance.now(); const i = ST.sel, kv = ETAT.kit.v[i];
      const t0 = performance.now();
      try { const r = await TB.preview(i, { sr: TB.KIND[i] === 'drum' ? 12000 : 11025, sec: 0.7 }); if (i === ST.sel) { analyse(r.d, r.sr, kv); P.dirty = true; } }
      catch (e) { P.ok = false; console.warn('portrait du son indisponible', e); }
      finally { P.busy = false; P.cost = performance.now() - t0; }
    }
    // trait lumineux sans flou (le flou des canevas coûtait la moitié du temps de l'écran)
    function glow(c, w) { c.save(); c.globalAlpha = 0.22; c.lineWidth = w * 3; c.stroke(); c.restore(); c.lineWidth = w; c.stroke(); }
    function drawLevel() {
      const W = scope.width, H = scope.height, c = sx;
      const pk = TB.ctx ? Math.pow(10, TB.meter() / 20) * 1.4 : 0;
      hist[hp] = Math.min(1, Math.pow(pk, 0.6)); hp = (hp + 1) % hist.length;
      c.clearRect(0, 0, W, H);
      const mid = H / 2, n = hist.length, sxk = W / (n - 1);
      c.beginPath(); c.moveTo(0, mid);
      for (let k = 0; k < n; k++) c.lineTo(k * sxk, mid - hist[(hp + k) % n] * mid * 0.92);
      for (let k = n - 1; k >= 0; k--) c.lineTo(k * sxk, mid + hist[(hp + k) % n] * mid * 0.92);
      c.closePath(); c.fillStyle = cubeC('vert', .20); c.fill();
      c.strokeStyle = cubeC('vert'); c.beginPath(); for (let k = 0; k < n; k++) { const y = mid - hist[(hp + k) % n] * mid * 0.92; k ? c.lineTo(k * sxk, y) : c.moveTo(0, y); } glow(c, 3);
    }
    // calque du portrait : redessiné seulement quand il change
    const pc = document.createElement('canvas'); pc.width = scope.width; pc.height = scope.height; const px = pc.getContext('2d');
    function drawPortraitLayer() {
      const W = pc.width, H = pc.height, c = px, mid = H / 2, x0 = 8, xE = W - 8, sx = (xE - x0) / (PW - 1);
      c.clearRect(0, 0, W, H);
      c.strokeStyle = cubeC('vert', .12); c.lineWidth = 2; c.beginPath();
      for (let k = 1; k < 10; k++) { const x = x0 + (xE - x0) * k / 10; c.moveTo(x, 8); c.lineTo(x, H - 8); } c.moveTo(x0, mid); c.lineTo(xE, mid); c.stroke();
      c.beginPath(); c.moveTo(x0, mid);
      for (let k = 0; k < PW; k++) c.lineTo(x0 + k * sx, mid - P.env[k] * mid * 0.9);
      for (let k = PW - 1; k >= 0; k--) c.lineTo(x0 + k * sx, mid + P.env[k] * mid * 0.9);
      // planche GA-1 : l'enveloppe du son en trait ambre foncé (#C07D16), un voile très léger dessous
      c.closePath(); c.fillStyle = cubeC('ambre', .12); c.fill();
      c.strokeStyle = cubeC('ambre', .85); c.beginPath(); for (let k = 0; k < PW; k++) { const y = mid - P.env[k] * mid * 0.9, x = x0 + k * sx; k ? c.lineTo(x, y) : c.moveTo(x, y); } glow(c, 2.2);
      c.font = '20px "Share Tech Mono", monospace'; c.fillStyle = cubeC('ambre', .75);
      c.fillText(P.dur < 1 ? Math.round(P.dur * 1000) + ' ms' : P.dur.toFixed(2).replace('.', ',') + ' s', 12, H - 12);
      if (P.note) { c.textAlign = 'right'; c.fillText(P.note, W - 34, H - 12); c.textAlign = 'left'; }
    }
    let seenT = -1, seenSel = -1, seenRev = -1, seenCol = '', chgT = 0, liveWas = false, ovWas = false, busyWas = false;
    function drawScope(now) {
      const W = scope.width, H = scope.height, c = sx;
      // [TRANCHES] la matrice des tranches reste dessinée dans le grand graphe (graphes de démasquage retirés)
      if (typeof sliceGraphState === 'function' && sliceGraphState()) { drawMorph(now); overlay(now); return; }
      if (GLOB() || !P.ok) { drawLevel(); overlay(now); P.dirty = true; return; }
      // nouveau portrait seulement quand l'utilisateur change le son (pas pendant la lecture des automations)
      const L = ST.lastTouch, lt = L ? L.t : 0;
      if (lt !== seenT || ST.sel !== seenSel || UI.kitRev !== seenRev) {
        seenT = lt; seenRev = UI.kitRev; if (ST.sel !== seenSel) { seenSel = ST.sel; P.sig = ''; }
        const s = portraitSig(); if (s !== P.sig) { P.sig = s; P.want = true; chgT = now; }
      }
      const drum = TB.KIND[ST.sel] === 'drum', playing = !!(TB.ctx && TB.playing);
      // [stabilité] l'aperçu est rendu hors de l'écran (Worker) et rythmé selon ce qu'il coûte : à l'arrêt, il suit le geste aussi vite
      // que l'appareil le permet ; pendant la lecture, il laisse la priorité au son (au plus 1/7 d'un cœur) et la forme d'onde en direct suit le geste
      const gap = playing ? Math.max(drum ? 150 : 400, P.cost * (drum ? 4 : 6)) : Math.max(drum ? 50 : 80, P.cost * 1.5);
      if (P.want && !P.busy && (now - P.last > gap || (now - chgT > 250 && now - P.last > P.cost * 2))) renderPortrait();
      let mv = 0; for (let k = 0; k < PW; k++) { const d = P.envT[k] - P.env[k]; P.env[k] += d * 0.28; mv += Math.abs(d); } for (let k = 0; k < PD; k++) { const d = P.detT[k] - P.det[k]; P.det[k] += d * 0.28; mv += Math.abs(d); }
      const anim = mv > 0.02;
      const colSig = cubeHex('ambre') + '|' + cubeHex('vert'), colChanged = colSig !== seenCol;
      if (anim || P.dirty || colChanged) { drawPortraitLayer(); P.dirty = anim; }
      const a = TB.ctx && TB.playing ? TB.scope(ST.sel) : null; let pk = 0; if (a) for (let k = 0; k < a.length; k += 4) { const v = Math.abs(a[k]); if (v > pk) pk = v; }
      const live = !!a && pk > 0.003, ov = !!L && now - L.t < 1500, busy = P.busy;
      // rien ne bouge : on garde l'image telle quelle
      if (!anim && !live && !liveWas && !ov && !ovWas && busy === busyWas && !drawScope.force && !colChanged) return;
      // [stabilité] le son qui joue seul : la forme d'onde en direct est redessinée à chaque image, et seulement sa partie de l'écran (un tiers des pixels)
      drawScope.force = false; liveWas = live; ovWas = ov; busyWas = busy; seenCol = colSig;
      const mid = H / 2, x2 = 8, w2 = W - 16;
      c.clearRect(0, 0, W, H); c.drawImage(pc, 0, 0);
      if (live) {
        // fenêtre : 3 périodes de la note (synthé) ou 30 ms (batterie), calée sur un passage par zéro montant → l'image tient en place
        const sr = TB.ctx.sampleRate, f0 = drum ? 0 : 440 * Math.pow(2, (TB.tonal.stepNote(ST.sel, 0) - 69) / 12);
        const span = Math.round(Math.max(sr * 0.004, Math.min(a.length * 0.5, f0 ? sr / f0 * 3 : sr * 0.03)));
        let k0 = 0; for (let k = 1; k < a.length - span; k++) if (a[k - 1] < 0 && a[k] >= 0) { k0 = k; break; }
        let pw = 0; for (let k = k0; k < k0 + span; k++) { const v = Math.abs(a[k]); if (v > pw) pw = v; }
        c.fillStyle = 'rgba(12,8,4,.5)'; c.fillRect(0, 0, W, H);
        const g = 0.9 / Math.max(0.05, pw), stp = Math.max(1, Math.ceil(span / 320));
        c.beginPath(); for (let k = 0; k <= span; k += stp) { const x = x2 + (k / span) * w2, y = mid - a[k0 + k] * g * mid * 0.82; k ? c.lineTo(x, y) : c.moveTo(x, y); }
        // planche GA-1 : la forme d'onde principale en ambre vif (#F5A623) avec son halo lumineux
        c.save(); c.strokeStyle = cubeC('ambre'); c.globalAlpha = 0.18; c.lineWidth = 12; c.stroke(); c.globalAlpha = 0.35; c.lineWidth = 6; c.stroke(); c.restore();
        c.strokeStyle = cubeC('ambre'); c.lineWidth = 3.2; c.stroke();
        c.font = '18px "Share Tech Mono", monospace'; c.fillStyle = cubeC('ambre', .8); c.fillText('DIRECT', 150, H - 12);
      }
      if (busy || anim) { c.fillStyle = cubeC('vert', .85); c.beginPath(); c.arc(W - 18, H - 18, 5, 0, 7); c.fill(); }
      overlay(now);
    }
    drawScope.force = true;
    // le réglage qu'on vient de toucher (écran, MIDI, SMC) : en grand pendant une seconde
    function overlay(now) {
      const L = ST.lastTouch; if (!L) return; const age = now - L.t; if (age > 1500) return;
      const r = CTRL.resolve(L.id); if (!r || (r.kind === 'p' && r.i !== ST.sel)) return;
      const a = age < 900 ? 1 : 1 - (age - 900) / 600, c = sx, W = scope.width;
      const lab = CTRL.label(L.id).replace(/^T\d \S+ · /, ''), val = CTRL.text(L.id);
      c.save(); c.globalAlpha = a; c.fillStyle = 'rgba(12,8,4,.78)'; c.fillRect(6, 6, Math.min(W * 0.58, 30 + (lab.length + val.length + 3) * 19), 52);
      c.font = '34px "Share Tech Mono", monospace'; c.fillStyle = cubeC('ambre'); c.fillText(lab + '  ' + val, 18, 44); c.restore();
    }
    // ---- courbe de droite : elle montre ce que règle la page affichée, et se redessine dès qu'un de ces réglages bouge ----
    // ADSR (FILTRE · ENV, VOIX, MIX, principal des synthés) · enveloppes des opérateurs FM · LFO + enveloppe 2 (MODULATION)
    // DECAY de la batterie (decay, click, punch, courbure, bruit, saturation, crush) · FILTRE (MIX batterie) · RÉVERB, DELAY, COMPRESSEUR (EFFETS)
    // ADSR et opérateurs : les trois poignées se tirent au doigt (attaque, decay + sustain, relâche).
    const tw = (t) => clamp(Math.log10(Math.max(0, t) * 1000 + 1) / Math.log10(6001));
    const twInv = (a) => (Math.pow(6001, clamp(a)) - 1) / 1000;
    let view = null, handles = [];
    function curveView() {
      const i = ST.sel, kv = ETAT.kit.v[i];
      if (ST.fxMode === 2) return { v: 'ins', t: ['EQ · FILTRE', 'GRAIN · DRIVE · COMP', 'DÉMASQUAGE'][ST.page | 0] || '' };
      if (ST.fxMode) {
        const n = PARAMS.FXPAGES[Math.min(ST.page, PARAMS.FXPAGES.length - 1)].n;
        if (n.startsWith('MASTERING')) { const P = TB.mastering.presets[ETAT.kit.mstr.pre | 0]; return { v: 'mstr', t: 'MASTERING · ' + (P ? P.n : '') }; }
        if (n.startsWith('GROOVE') || n.startsWith('SON SIGNATURE') || n.startsWith('DÉMASQUAGE')) return { v: 'none', t: n };
        if (n.startsWith('ENVOIS')) return { v: 'sends', t: n };
        return { v: n.startsWith('DELAY') ? 'delay' : n.startsWith('BUS') ? 'bus' : 'rev', t: n.startsWith('DELAY') ? 'DELAY' : n.startsWith('BUS') ? 'COMPRESSEUR BUS' : 'RÉVERB · COMP' };
      }
      const pg = PARAMS.pages(i)[ST.page] || { k: [] }, ks = pg.k;
      if (kv.type === 'drum') return ks.includes('cutoff') ? { v: 'dfilt', t: 'FILTRE' } : { v: 'drum', t: 'DECAY' };
      const op = ks.map((k) => /^op(\d)\./.exec(k || '')).find((m) => m);
      if (kv.type === 'fm' && op) { const n = ks[0] && /^op\d\./.test(ks[0]) ? +op[1] : 0; return { v: 'ops', n, t: n ? 'OPÉRATEUR ' + n : 'OPÉRATEURS', keys: n ? ['a', 'd', 's', 'r'].map((x) => 'op' + n + '.' + x) : null }; }
      if (ks.includes('lfoRate')) return { v: 'mod', t: 'LFO · ENV 2' };
      return { v: 'adsr', t: 'ENVELOPPE', keys: ['atk', 'dec', 'sus', 'rel'], filt: ks.includes('cut') };
    }
    function sigOf(V) {
      const kv = ETAT.kit.v[ST.sel], K = ETAT.kit;
      if (ST.fxMode === 2) return V.v + V.t + ST.sel + JSON.stringify(kv.fx || {});
      if (ST.fxMode && V.v === 'mstr') { const m = TB.mastering.state; return V.v + JSON.stringify(K.mstr) + (m ? [m.lu, m.ag, m.lr, m.gr].map((x) => Math.round(x * 2)).join(',') + m.g.map((x) => Math.round(x * 4)).join(',') : '-'); }
      if (ST.fxMode && V.v === 'sends') return V.v + K.pfxs.join('');
      if (ST.fxMode) return V.v + JSON.stringify(V.v === 'delay' ? K.bbd : V.v === 'bus' ? K.bus : [K.rev, K.mst]);
      return V.v + (V.n || '') + ST.sel + kv.algo + '|' + kv.mode + '|' + kv.filt + JSON.stringify(kv.p);
    }
    // une enveloppe ADSR → 4 points (x, y) sur 0..1
    function adsrPts(a, d, su, r, lv = 1) {
      const ta = 0.04 + tw(a) * 0.26, td = ta + 0.03 + tw(d) * 0.27, ts = 0.7, tr = Math.min(1, ts + 0.03 + tw(r) * 0.27);
      return [[0, 0], [ta, lv], [td, su * lv], [ts, su * lv], [tr, 0]];
    }
    function drawEnv() {
      const V = curveView(), s = sigOf(V) + (document.body.classList.contains('leger') ? 'L' : '') + '|' + cubeHex('vert') + cubeHex('ambre');
      if (envT.textContent !== V.t) envT.textContent = V.t;
      if (s === envSig) return; envSig = s; view = V; handles = [];
      const i = ST.sel, kv = ETAT.kit.v[i], p = kv.p || {}, K = ETAT.kit;
      const W = env.width, H = env.height, c = ex, pad = 16, lt = document.body.classList.contains('leger');
      const X = (u) => pad + u * (W - 2 * pad), Y = (v) => H - pad - v * (H - 2 * pad);
      c.clearRect(0, 0, W, H);   // calque transparent posé sur le son : pas de quadrillage à lui
      const line = (pts, o = {}) => {
        if (!pts.length) return;
        c.save(); c.beginPath(); pts.forEach(([u, v], k) => (k ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v))));
        if (o.fill) { const q = pts[pts.length - 1]; c.lineTo(X(q[0]), Y(0)); c.lineTo(X(pts[0][0]), Y(0)); c.closePath(); c.fillStyle = o.fill; c.fill(); c.beginPath(); pts.forEach(([u, v], k) => (k ? c.lineTo(X(u), Y(v)) : c.moveTo(X(u), Y(v)))); }
        if (o.dash) c.setLineDash(o.dash);
        c.strokeStyle = o.col || cubeC('vert'); c.lineWidth = o.w || 3.5; c.globalAlpha = o.a == null ? 1 : o.a;
        if (!o.thin && !lt) { c.save(); c.globalAlpha = 0.22; c.lineWidth = (o.w || 3) * 3; c.stroke(); c.restore(); }
        c.stroke(); c.restore();
      };
      const fn = (f, n = 90) => { const a = []; for (let k = 0; k <= n; k++) { const u = k / n; a.push([u, clamp(f(u), -0.02, 1.05)]); } return a; };
      const knob = (pts, keys, idx) => { c.save(); c.fillStyle = cubeC('vert'); for (const k of idx) { c.beginPath(); c.arc(X(pts[k][0]), Y(pts[k][1]), 8, 0, 7); c.fill(); handles.push({ k, x: X(pts[k][0]), y: Y(pts[k][1]) }); } c.restore(); view.keys = keys; };
      const txt = (t, x, y) => { c.save(); c.font = '20px "Share Tech Mono", monospace'; c.fillStyle = cubeC('ambre', .75); c.fillText(t, x, y); c.restore(); };
      const filterResp = (fc, res, type, o) => line(fn((u) => {
        const f = 20 * Math.pow(1000, u), r = f / Math.max(20, fc), q = 0.7 + res * 7;
        const lp = 1 / Math.sqrt(Math.pow(1 - r * r, 2) + Math.pow(r / q, 2)), hp = r * r * lp, bp = (r / q) * lp;
        const m = type === 1 ? hp : type === 2 ? bp * q * 0.7 : type === 6 ? lp * lp : lp;
        return 0.62 + Math.log10(Math.max(1e-4, m)) * 0.28;
      }, 120), o);
      switch (V.v) {
        case 'none': break;   // [GLOBAL] pages sans courbe (groove, son signature, démasquage)
        case 'adsr': {
          if (V.filt) filterResp(p.cut || 18000, p.res || 0, p.ftype | 0, { w: 2, a: 0.45, thin: true, dash: [6, 6] });
          const pts = adsrPts(p.atk == null ? 0.005 : p.atk, p.dec == null ? 0.3 : p.dec, p.sus == null ? 1 : p.sus, p.rel == null ? 0.3 : p.rel);
          line(pts, { fill: cubeC('vert', .2) }); knob(pts, V.keys, [1, 2, 4]);
          if (V.filt) txt('FILTRE', W - 96, 78);
          break;
        }
        case 'ops': {
          const ops = p.ops || [];
          ops.forEach((o, k) => {
            const on = !V.n || V.n === k + 1, pts = adsrPts(o.a, o.d, o.s, o.r, clamp(o.lvl == null ? 0.8 : o.lvl));
            line(pts, { w: on && V.n ? 3.5 : 2.2, a: on ? 1 : 0.28, thin: !on, fill: on && V.n ? cubeC('vert', .2) : null });
            if (!V.n) txt(String(k + 1), X(pts[1][0]) - 5, Y(pts[1][1]) - 8);
            if (V.n === k + 1) knob(pts, V.keys, [1, 2, 4]);
          });
          break;
        }
        case 'mod': {
          const e2 = adsrPts(p.a2 == null ? 0.01 : p.a2, p.d2 == null ? 0.4 : p.d2, p.s2 || 0, p.r2 == null ? 0.3 : p.r2, Math.abs(p.envAmt || 0));
          line(e2, { w: 2.2, a: 0.55, thin: true, dash: [8, 6] });
          const rate = p.lfoRate || 5, cyc = clamp(rate * 1.2, 0.4, 28, 0), dep = p.lfoDepth || 0, fade = (p.lfoFade || 0) / 2.4, wv = p.lfoWave | 0;
          let sh = 0, last = -1;
          const wave = (dd, gf) => fn((u) => {
            const ph = u * cyc, f = ph - Math.floor(ph), k = Math.floor(ph);
            if (k !== last) { last = k; const r = Math.sin(k * 12.9898 + 4.1) * 43758.5453; sh = (r - Math.floor(r)) * 2 - 1; }
            const w = [Math.sin(2 * Math.PI * f), 1 - 4 * Math.abs(f - 0.5), 2 * f - 1, f < 0.5 ? 1 : -1, sh, Math.sin(2 * Math.PI * f) * 0.6 + sh * 0.4][wv] || 0;
            const g = gf && fade > 0 ? clamp(u / fade) : 1;
            return 0.5 + w * dd * g * 0.45;
          }, 240);
          line(wave(1, false), { w: 1.5, a: 0.22, thin: true }); last = -1;
          line(wave(dep, true), { w: 3 });
          break;
        }
        case 'drum': {
          const d = 0.06 + (p.decay || 0) * 0.9, pc = 0.45 + (p.pcurve == null ? 0.5 : p.pcurve) * 1.3, cl = p.click || 0, pu = p.punch || 0, st = p.sat || 0, cr = p.crush || 0;
          const lv = cr > 0.02 ? Math.max(3, Math.round(Math.pow(2, 7 - cr * 5.2))) : 0;
          const amp = (u) => {
            let y = u < 0.012 ? u / 0.012 : Math.pow(Math.exp(-(u - 0.012) / (d * 0.4)), pc);
            y *= 1 + pu * 0.35 * Math.exp(-u / 0.06);
            y += cl * 0.5 * Math.exp(-u / 0.008);
            if (st > 0) y = Math.tanh(y * (1 + st * 3)) / Math.tanh(1 + st * 3);
            y = y * 0.82;
            if (lv) y = Math.round(y * lv) / lv;
            return y;
          };
          if ((p.noise || 0) > 0.01) line(fn((u) => (p.noise || 0) * 0.7 * Math.exp(-u / (0.03 + (p.ndec || 0.3) * 0.5)) * (0.75 + 0.25 * Math.sin(u * 230))), { w: 2, a: 0.5, thin: true });
          if ((p.var || 0) > 0.02) for (const o of [-1, 1]) line(fn((u) => amp(u * (1 + o * p.var * 0.25))), { w: 1.5, a: 0.3, thin: true });
          line(fn(amp, 120), { fill: cubeC('vert', .2) });
          const A = TB.ALGOS[kv.algo], pe = A && A.p ? A.p.findIndex((n) => /pitch/i.test(n)) : -1;
          if (pe >= 0) { const amt = p[pe ? 'p2' : 'p1'] || 0; line(fn((u) => 0.35 + amt * 0.6 * Math.exp(-u / 0.05)), { w: 2, a: 0.6, thin: true, dash: [6, 5] }); txt('PITCH', W - 86, 78); }
          break;
        }
        case 'dfilt': {
          const fc = 20 * Math.pow(1000, p.cutoff == null ? 1 : p.cutoff);
          filterResp(fc, 0.15, [0, 2, 1][kv.filt | 0] | 0, { fill: cubeC('vert', .18) });
          txt(fc >= 1000 ? (fc / 1000).toFixed(1) + ' kHz' : Math.round(fc) + ' Hz', 22, 30);
          break;
        }
        case 'rev': {
          const r = K.rev, d = 0.08 + r.size * 0.85, p0 = r.pre * 0.22, g = 0.35 + r.ret * 0.6;
          line(fn((u) => (u < p0 ? 0 : g * Math.exp(-(u - p0) / (d * 0.4)) * (1 - r.damp * 0.3 * Math.min(1, (u - p0) * 3)))), { fill: cubeC('vert', .2) });
          const m = K.mst, th = -m.thr * 40, ra = 1 + m.amt * 11;
          c.save(); c.strokeStyle = cubeC('vert', .35); c.lineWidth = 1.5; c.strokeRect(W - 132, 12, 118, 118); c.restore();
          const ix = (u) => W - 132 + u * 118, iy = (v) => 130 - v * 118;
          c.save(); c.beginPath(); for (let k = 0; k <= 40; k++) { const db = -48 + k * 1.2, o = db < th ? db : th + (db - th) / ra, u = k / 40, v = clamp((o + 48) / 48); k ? c.lineTo(ix(u), iy(v)) : c.moveTo(ix(u), iy(v)); }
          c.strokeStyle = cubeC('vert'); c.lineWidth = 2.5; c.stroke(); c.restore();
          break;
        }
        case 'mstr': {
          // haut : correction d'EQ du mastering (4 bandes, ±12 dB) ; bas : sonie visée et mesurée, gain auto, compression, limiteur ; à droite : sonie de sortie
          const m = TB.mastering.state, M = ETAT.kit.mstr, P = TB.mastering.params(), on = M.on && m;
          const g = on ? m.g : [0, 0, 0, 0], R0 = W - 40, top = 18, bot = H * 0.5, Xf = (f) => pad + Math.log(f / 20) / Math.log(1000) * (R0 - pad), Yd = (d) => (top + bot) / 2 - d / 12 * (bot - top) / 2;
          const resp = (f) => { const r1 = f / 100, r4 = f / 8000, b2 = Math.log2(f / 300), b3 = Math.log2(f / 2500);
            return g[0] / (1 + r1 * r1) + g[3] * (r4 * r4) / (1 + r4 * r4) + g[1] * Math.exp(-b2 * b2 / 0.9) + g[2] * Math.exp(-b3 * b3 / 1.1); };
          c.save(); c.strokeStyle = cubeC('vert', .35); c.setLineDash([6, 6]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(pad, Yd(0)); c.lineTo(R0, Yd(0)); c.stroke(); c.restore();
          c.save(); c.beginPath(); for (let k = 0; k <= 100; k++) { const f = 20 * Math.pow(1000, k / 100), x = Xf(f), y = Yd(resp(f)); k ? c.lineTo(x, y) : c.moveTo(x, y); }
          c.strokeStyle = cubeC('vert'); c.lineWidth = 3.5; c.globalAlpha = on ? 1 : 0.35; c.stroke(); c.restore();
          [['100', 100], ['300', 300], ['2,5k', 2500], ['8k', 8000]].forEach(([t, f]) => txt(t, Xf(f) - 14, bot + 26));
          if (!M.on) { txt('MASTERING ARRÊTÉ', pad, bot + 80); txt('V1 = MARCHE', pad, bot + 112); break; }
          const f1 = (x) => (x > 0 ? '+' : '') + x.toFixed(1);
          txt('VISÉ ' + P.lu.toFixed(1) + ' LUFS', pad, bot + 70);
          txt('MIX  ' + (m ? m.lu.toFixed(1) : '—') + '  GAIN ' + (m ? f1(m.ag) : '—'), pad, bot + 102);
          txt('COMP ' + (m ? '-' + m.gr.toFixed(1) : '—') + '  LIM ' + (m ? '-' + m.lr.toFixed(1) : '—'), pad, bot + 134);
          if (m) { const v = clamp((m.out + 30) / 30); c.save(); c.fillStyle = cubeC('vert', .2); c.fillRect(W - 28, top, 14, H - 2 * top); c.fillStyle = cubeC('vert'); c.fillRect(W - 28, top + (H - 2 * top) * (1 - v), 14, (H - 2 * top) * v); c.restore(); }
          break;
        }
        case 'sends': {
          // pistes envoyées aux effets de jeu (pleines) ou directes (vides)
          const n = 9, bw = (W - 2 * pad) / n;
          for (let k = 0; k < n; k++) {
            const on = !!ETAT.kit.pfxs[k], x = pad + k * bw + 6, w = bw - 12, y = 34, h = H - 80;
            c.save(); c.strokeStyle = cubeC('vert'); c.lineWidth = 2.5; c.globalAlpha = on ? 1 : 0.4; c.strokeRect(x, y, w, h);
            if (on) { c.fillStyle = cubeC('vert', .3); c.fillRect(x, y, w, h); }
            c.restore(); txt(k < 8 ? String(k + 1) : 'R', x + w / 2 - 6, H - 18);
          }
          break;
        }
        case 'delay': {
          const b = K.bbd, sp = 0.06 + b.time * 0.3, fb = b.fb * 0.9;
          let a = 0.35 + b.ret * 0.6;
          c.save(); c.lineCap = 'round';
          c.strokeStyle = cubeC('vert'); c.lineWidth = 6; c.globalAlpha = 0.95; c.beginPath(); c.moveTo(X(0.02), Y(0)); c.lineTo(X(0.02), Y(0.95)); c.stroke();
          for (let k = 1, u = 0.02 + sp; u < 1 && a > 0.01; k++, u += sp * (1 + Math.sin(k * 1.7) * b.mdepth * 0.08)) {
            c.globalAlpha = 0.85; c.lineWidth = 5; c.strokeStyle = `rgba(255,${Math.round(140 + b.tone * 60)},61,1)`;
            c.beginPath(); c.moveTo(X(u), Y(0)); c.lineTo(X(u), Y(a)); c.stroke(); a *= fb * (0.75 + b.tone * 0.25);
          }
          c.restore();
          break;
        }
        case 'ins': {
          const F = Object.assign({}, TB.FXDEF, kv.fx || {});
          if (ST.page === 0) {
            const fm = 200 * Math.pow(25, F.mf), fl = F.flt, fc = fl < 0 ? 20000 * Math.pow(60 / 20000, -fl) : 20 * Math.pow(400, fl), q = 0.7 + F.res * 11;
            const db = (f) => { const r1 = f / 150, r3 = f / 5000, lm = Math.log2(f / fm); let g = F.lo * 18 / (1 + r1 * r1) + F.hi * 18 * (r3 * r3) / (1 + r3 * r3) + F.mid * 18 * Math.exp(-lm * lm / 0.5);
              if (Math.abs(fl) > 0.01) { const r = f / fc, lp = 1 / Math.sqrt(Math.pow(1 - r * r, 2) + Math.pow(r / q, 2)); g += 20 * Math.log10(Math.max(1e-4, fl < 0 ? lp : r * r * lp)); } return g; };
            line([[0, 0.5], [1, 0.5]], { w: 1.5, a: 0.35, thin: true, dash: [6, 6] });
            line(fn((u) => clamp(0.5 + db(20 * Math.pow(1000, u)) / 48, 0, 1), 140), { fill: cubeC('vert', .18) });
            if (Math.abs(F.lfd) > 0.01 && Math.abs(fl) > 0.01) txt('LFO', W - 70, 78);
          } else if (ST.page === 2) {
            // [DÉMASQUAGE] cloche manuelle de la piste : fréquence ciblée et gain (± dB, Q 1,4)
            const F = Object.assign({}, TB.FXDEF, kv.fx || {}), fc = clamp(+F.dmqf || 1000, 20, 20000), g = clamp(+F.dmqg || 0, -18, 18);
            const dB = (f) => g * Math.exp(-Math.pow(Math.log2(f / fc) / 0.7, 2));
            line([[0, 0.5], [1, 0.5]], { w: 1.5, a: 0.35, thin: true, dash: [6, 6] });
            line(fn((u) => clamp(0.5 + dB(20 * Math.pow(1000, u)) / 36, 0, 1), 140), { fill: cubeC('vert', .18) });
            txt(PARAMS.fmt(PARAMS.INS['fx.dmqf'], fc) + '  ' + PARAMS.fmt(PARAMS.INS['fx.dmqg'], g), 16, H - 18);
          } else {
            const g = Math.pow(10, F.drv * 36 / 20), q = F.bits > 0.01 ? Math.pow(2, Math.round(23 - 21 * F.bits) / 4) : 0;
            line([[0, 0], [1, 1]], { w: 1.5, a: 0.35, thin: true, dash: [6, 6] });
            line(fn((u) => { let y = u * 2 - 1; if (q) y = Math.round(y * q) / q; if (F.drv > 0.01) y = Math.tanh(y * g) / Math.tanh(g); return clamp((y + 1) / 2); }, 160), { fill: cubeC('vert', .14) });
            if (F.cmp > 0.01) txt('COMP ' + Math.round(F.cmp * 100) + ' %', 16, 30);
            if (F.sr > 0.01) txt(PARAMS.fmt(PARAMS.INS['fx.sr'], F.sr), 16, H - 18);
          }
          break;
        }
        case 'bus': {
          const B = K.bus, th = -B.thr * 36, ra = 1 + B.amt * 7;
          line(fn((u) => { const db = -48 + u * 48, o = db < th ? db : th + (db - th) / ra; return clamp((o + 48) / 48); }), { fill: cubeC('vert', .14) });
          line([[0, 0], [1, 1]], { w: 1.5, a: 0.35, thin: true, dash: [6, 6] });
          break;
        }
      }
    }
    // poignées de l'enveloppe : glisser au doigt
    {
      let g = null;
      const pt = (e) => { const r = env.getBoundingClientRect(); return { x: (e.clientX - r.left) * env.width / r.width, y: (e.clientY - r.top) * env.height / r.height }; };
      env.style.touchAction = 'none';
      env.addEventListener('pointerdown', (e) => {
        if (!view || !view.keys || !handles.length) return;
        const q = pt(e); let best = null, bd = 60;
        for (const hd of handles) { const d = Math.hypot(hd.x - q.x, hd.y - q.y); if (d < bd) { bd = d; best = hd; } }
        if (!best) return; e.preventDefault(); e.stopPropagation();
        try { env.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
        g = { id: e.pointerId, k: best.k, keys: view.keys.slice() };
      });
      env.addEventListener('pointermove', (e) => {
        if (!g || e.pointerId !== g.id) return;
        const q = pt(e), pad = 16, u = clamp((q.x - pad) / (env.width - 2 * pad)), v = clamp((env.height - pad - q.y) / (env.height - 2 * pad));
        const i = ST.sel, kv = ETAT.kit.v[i], ids = g.keys.map((k) => 'p:' + i + ':' + k);
        const get = (k) => { const m = /^op(\d)\.(\w)$/.exec(k); return m ? kv.p.ops[+m[1] - 1][m[2]] : kv.p[k]; };
        const lvl = (() => { const m = /^op(\d)\./.exec(g.keys[0]); return m ? clamp(kv.p.ops[+m[1] - 1].lvl || 0.8) : 1; })();
        const setv = (n, val) => { const m = CTRL.meta(ids[n]); if (m) CTRL.set01(ids[n], PARAMS.to01(m, val), 'ui'); };
        const ta = 0.04 + tw(get(g.keys[0])) * 0.26;
        if (g.k === 1) setv(0, Math.max(0.001, twInv((u - 0.04) / 0.26)));
        else if (g.k === 2) { setv(1, Math.max(0.01, twInv((u - ta - 0.03) / 0.27))); setv(2, clamp(v / Math.max(0.05, lvl))); }
        else if (g.k === 4) setv(3, Math.max(0.01, twInv((u - 0.73) / 0.27)));
      });
      const up = (e) => { if (g && e.pointerId === g.id) { g = null; CTRL.gestureEnd(); } };
      env.addEventListener('pointerup', up); env.addEventListener('pointercancel', up); env.addEventListener('lostpointercapture', up);
    }
    // ---------- [ÉCRAN 3D · CUBE] visualiseur spatial (Torso S-4 adapté aux réglages TAMBOUR) ----------
    // Cube filaire fixe (aucune rotation, aucune mise à l'échelle) et plan translucide à l'intérieur, sur lequel est plaqué
    // le graph de la piste (onde + enveloppe, les mêmes canevas que l'ancien rectangle de graph, désormais masqué en paysage) :
    //   PROFONDEUR Z → fader de la piste (NIVEAU, ou le fader de la page en cours) : + en avant, − en arrière ; glisser dans le cube
    //   SPREAD → écart/image stéréo de la piste (largeur de la fenêtre) ; l'angle de la fenêtre flottante reste FIXE
    //   SIZE   → niveau de la piste (échelle ; au maximum, la fenêtre remplit la face du cube) · REVERB → retour de réverb
    //   DAMP   → amortissement de la réverb (cyan → bleu nuit) · TILT absent de TAMBOUR : plan horizontal
    //   halo du plan ∝ niveau instantané de la piste (densité de grain perçue) ; arêtes pulsées pendant la lecture.
    const CUBE = { last: 0, beat: 0.5, fv: 0.5, z: 0, asp: 1.25, scale: 0.6, rev: 0, damp: 0.5, glow: 0, pulse: 0, zd: [1, 0], flat: 0, f: 0, fvel: 0, kickT: 10, q: null };
    const cubeParam = (k) => {
      try {
        const id = 'p:' + ST.sel + ':' + k, m = CTRL.meta(id); if (!m) return null;
        const v = TB.getParam(ST.sel, k);
        return v == null || isNaN(v) ? null : clamp(PARAMS.to01(m, v));
      } catch (e) { return null; }
    };
    const cubeMix = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
    // [FADER] glisser dans le cube le long de la profondeur (+Z = avant) règle le fader de la piste : + en avant, − en arrière
    // [2D] double-tap sur le graph : la face avant pivote et zoome jusqu'à remplir le panneau (sortie du cube) ; double-tap à nouveau : retour 3D
    const cubeFader = () => { try { return PAGES.faderId(PAGES.cur(), ST.sel); } catch (e) { return 'lvl:' + ST.sel; } };
    let cubeDrag = null, cubeTap = null, cubeSlice = null, cubeCard = null;
    const cubeInQuad = (x, y, q) => {
      if (!q) return false; let sign = 0;
      for (let k = 0; k < 4; k++) {
        const a = q[k], b = q[(k + 1) & 3], cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
        if (Math.abs(cr) > 1e-3) { const sg = cr > 0 ? 1 : -1; if (!sign) sign = sg; else if (sg !== sign) return false; }
      }
      return true;
    };
    // [MATRICE SAMPLE] carré 8 × 8 dessiné à plat (même géométrie que drawFlatSliceMatrix / flatSliceCellAt) :
    // sert à réserver le double-tap de retour au cube 3D à la marge autour de la matrice (zone rouge).
    const inFlatMatrix = (x, y, W, H) => {
      const side = Math.max(80, Math.min(W, H));
      const x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      return x >= x0 && x <= x0 + side && y >= y0 && y <= y0 + side;
    };
    // [MATRICE SAMPLE] la souris redevient une flèche sur les cases de la matrice ; la croix de déplacement
    // reste sur le cube et sa marge, où glisser règle le fader de la piste.
    const cubeHover = (e) => {
      const r = cube.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const kx = cube.clientWidth / r.width, ky = cube.clientHeight / r.height;
      const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky, W = cube.clientWidth, H = cube.clientHeight;
      const flat = CUBE.flat && (flatPadState() || flatSliceState());
      const surMatrice = (flat && inFlatMatrix(lx, ly, W, H)) || cubeSliceCellAt(lx, ly, W, H) >= 0;
      cube.style.cursor = surMatrice ? 'default' : '';
    };
    cube.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      try { cube.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      // [TRANCHES · ASSIGNATION] toucher une case de la matrice des tranches (à plat ou dans le cube)
      // choisit et joue cette tranche au lieu de régler le fader ; le reste du cube garde son geste.
      {
        const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
        const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky;
        // un appui dans la matrice annule un début de double-tap : le retour au cube 3D ne part que de la marge
        if (CUBE.flat && inFlatMatrix(lx, ly, cube.clientWidth, cube.clientHeight)) cubeTap = null;
        const k = cubeSliceCellAt(lx, ly, cube.clientWidth, cube.clientHeight);
        if (k >= 0) {
          const pad = !!flatPadState(), i = ST.sel, nt = pad ? padMatrixHit(i, k, 0.9) : sliceMatrixHit(i, k, 0.9);
          // [MOLETTES] la case touchée devient le pad/tranche réglé par les 8 molettes :
          // on revient sur la page du son, en tête de liste (TRANCHE · <pad> ou ÉCHANTILLON · TRANCHE #k).
          ST.page = 0; ST.fxMode = 0; ST.seqPots = 0; CTRL.emit('state', 'page');
          cubeSlice = { id: e.pointerId, i, k, note: nt };
          // [TRANCHE → MOTIF] la tranche choisie passe « en main » : un toucher sur un pas du motif la pose (voir 02-matrice)
          if (!pad && (ST.edGrid | 0) === 0 && (ST.edLay | 0) === 0) toast('TRANCHE ' + (k + 1) + ' EN MAIN · TOUCHEZ UN PAS DU MOTIF');
          if (pad && (ST.edGrid | 0) === 0 && (ST.edLay | 0) === 0) {
            const mot = padWord(k, i);
            toast((padsMotsDe(i) ? 'MOT ' : 'PAD ') + 'ABCD'[k >> 4] + ((k & 15) + 1) + (mot ? ' · ' + mot : '') + ' EN MAIN · TOUCHEZ UN PAS DU MOTIF');
          }
          // [PROPRIÉTÉS DE LA TRANCHE] toucher une case de la matrice des tranches affiche, à droite
          // dans la zone PARAMÈTRES, les propriétés de la tranche choisie (numéro, note, début, fin, durée…).
          cubeCard = pad ? null : { i, k };
          return;
        }
        cubeCard = null;   // toucher hors matrice : la liste des réglages de la page revient
      }
      const fid = cubeFader();
      cubeDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, fid, val: clamp(CTRL.get01(fid) || 0), moved: 0, t0: performance.now() };
    });
    cube.addEventListener('pointermove', (e) => {
      if (!cubeSlice && !cubeDrag) cubeHover(e);
      if (cubeSlice && e.pointerId === cubeSlice.id) {
        e.preventDefault(); e.stopPropagation();
        const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
        const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky;
        const k = cubeSliceCellAt(lx, ly, cube.clientWidth, cube.clientHeight);
        if (k >= 0 && k !== cubeSlice.k) {
          const g = cubeSlice, nt = flatPadState() ? padMatrixHit(g.i, k, 0.9) : sliceMatrixHit(g.i, k, 0.9);
          if (g.note != null) { try { TB.noteOff(g.i, g.note); } catch (x) { /* rien */ } }
          g.k = k; g.note = nt;
          if (cubeCard) cubeCard.k = k;
        }
        return;
      }
      if (!cubeDrag || e.pointerId !== cubeDrag.id) return;
      e.preventDefault(); e.stopPropagation();
      const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
      const dx = (e.clientX - cubeDrag.x) * kx, dy = (e.clientY - cubeDrag.y) * ky, len = Math.hypot(dx, dy);
      cubeDrag.moved = Math.max(cubeDrag.moved, len);
      if (len < 8) return;   // un tap (ou un petit tremblement) ne bouge pas le fader
      const along = dx * CUBE.zd[0] + dy * CUBE.zd[1];
      const span = Math.max(110, Math.min(cube.clientWidth, cube.clientHeight) * 0.6);
      CTRL.set01(cubeDrag.fid, clamp(cubeDrag.val + along / span), 'ui');
    });
    const cubeUp = (e) => {
      if (cubeSlice && e.pointerId === cubeSlice.id) {
        const g = cubeSlice; cubeSlice = null;
        // [MATRICE TACTILE] un appui bref (ou un clic) laisse au moins 80 ms à la tranche pour s'entendre :
        // la note est relâchée un peu plus tard, comme dans la matrice de l'écran SAMPLER.
        if (g.note != null) setTimeout(() => { try { TB.noteOff(g.i, g.note); } catch (x) { /* rien */ } }, 80);
        if (e.type === 'pointerup') CTRL.gestureEnd();
        return;
      }
      if (!cubeDrag || e.pointerId !== cubeDrag.id) return;
      const d = cubeDrag; cubeDrag = null; CTRL.gestureEnd();
      if (e.type !== 'pointerup' || d.moved >= 8 || performance.now() - d.t0 > 400) return;
      const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
      const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky;
      if (!cubeInQuad(lx, ly, CUBE.q)) return;   // le double-tap ne compte que sur le graph
      // [MATRICE SAMPLE] à plat, le retour au cube 3D se fait dans la marge (zone rouge), jamais sur la matrice
      if (CUBE.flat && inFlatMatrix(lx, ly, cube.clientWidth, cube.clientHeight)) { cubeTap = null; return; }
      const now = performance.now();
      if (cubeTap && now - cubeTap.t < 450 && Math.hypot(lx - cubeTap.x, ly - cubeTap.y) < 48) {
        cubeTap = null; CUBE.flat = CUBE.flat ? 0 : 1; CUBE.kickT = 0;   // sortie / retour du cube + rebond
      } else cubeTap = { t: now, x: lx, y: ly };
    };
    cube.addEventListener('pointerup', cubeUp); cube.addEventListener('pointercancel', cubeUp); cube.addEventListener('lostpointercapture', cubeUp);
    cube.addEventListener('pointerleave', () => { if (!cubeSlice && !cubeDrag) cube.style.cursor = ''; });
    // [MODE CUBE · PARAMÈTRES] la liste est rendue à part (netteté, mise en page adaptée à la place disponible)
    // puis plaquée sur la face : quadrilatère en perspective dans le cube, rectangle à plat en grand graphe.
    const cubeLists = { cube: { cv: null, key: '' }, flat: { cv: null, key: '' } };
    // [CADRE · GRAPH DU SAMPLE] état du sample de la piste choisie pour le petit graphe au-dessus de la liste
    // (identifiant de tampon stable pour la clé de cache, tranches et zone de lecture de la piste).
    const cubeBufIds = new WeakMap(); let cubeBufSeq = 0;
    const cubeBufId = (buf) => { let id = cubeBufIds.get(buf); if (!id) { id = ++cubeBufSeq; cubeBufIds.set(buf, id); } return id; };
    const cubeSampleGraph = (i, selOverride) => {
      try {
        const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
        if (!kv || kv.type !== 'sample' || typeof SMP === 'undefined' || !SMP.get) return null;
        const p = kv.p || {};
        let B = SMP.get(p.bank), zi = null, padSel = false;
        // [PADS] en JEU = CLAVIER et MODE DÉCOUPE = PADS, une case de la matrice est un pad : le graphe
        // montre le son de ce pad (ST.ech.sel, la case touchée), pas la zone p.smp de la piste.
        const e = ST.ech && typeof ST.ech === 'object' ? ST.ech : null;
        if ((p.map | 0) === 1 && (p.tranches | 0) !== 1 && e && typeof PADS !== 'undefined' && PADS.banks) {
          // pad du graphe : sélection du sampler (ST.ech) pour les pads d'échantillons, sélection MOTS (motSel) pour une banque MOTS
          const mots = padsMotsDe(i), gsel = (mots ? motSel : (e.sel | 0)) | 0;
          const PB = (mots ? PADS.ttsBanks : PADS.banks)[gsel >> 4], k = gsel & 15;
          if (PB && PB.id === p.bank && PB.zones && PB.zones[k] && PB.zones[k].smp >= 0) { B = PB; zi = k; padSel = true; }
        }
        if (!B || !B.zones || !B.zones.length) return null;
        const nz = B.zones.length;
        if (zi == null) zi = (((p.smp | 0) % nz) + nz) % nz;
        const z = B.zones[zi];
        const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
        if (!S || !S.buf) return null;
        const buf = S.buf;
        // [TRANCHE DU PAD] les pads d'une découpe partagent le même tampon : la tranche est la zone
        // s0…e0 du pad (ajustée par a/b), pas un tampon différent.
        const bsr = +buf.sampleRate || 44100, blen = buf.length | 0, bdur = +buf.duration || blen / bsr || 1;
        const za = clamp(z.s0 == null ? 0 : +z.s0, 0, blen), zb = clamp(z.e0 == null ? blen : +z.e0, za + 1, blen);
        const zaa = za + (zb - za) * clamp(z.a || 0, 0, 1), zbb = za + (zb - za) * clamp(z.b == null ? 1 : +z.b, 0, 1);
        const zone = [clamp(zaa / bsr, 0, bdur), clamp(Math.max(zaa + 1, zbb) / bsr, 0, bdur)];
        // un pad est déjà une tranche du son d'origine : pas de redécoupage du son du pad
        const bounds = (!padSel && typeof SMP.sliceBounds === 'function') ? SMP.sliceBounds(buf, p) : null;
        const count = bounds && bounds.length ? bounds.length : 1;
        const sel = Math.max(0, Math.min(count - 1, selOverride == null ? (p.slice | 0) : (selOverride | 0)));
        return { buf, bounds, count, sel, pad: padSel, padZone: padSel ? zi : -1, zone, tranches: (p.tranches | 0) === 1,
          start: clamp(p.start == null ? 0 : +p.start, 0, 1), end: p.end == null ? 1 : clamp(+p.end, 0, 1), color: ROWC[i] || '#FFC56A' };
      } catch (e) { return null; }
    };
    // [CADRE · GRAPH DU SAMPLE/SLICE] petit cadre en tête du panneau : il montre la tranche sélectionnée
    // en zoom (toute la largeur du cadre), avec en bas un bandeau du sample entier où cette tranche est
    // repérée ; sans tranches, le sample entier. DÉBUT/FIN assombrissent le hors-zone et le contour de la
    // tranche prend la couleur de la piste. Dessiné dans la résolution logique du panneau (net une fois plaqué).
    const cubeDrawSampleGraph = (x, g, gx, gy, gw, gh) => {
      if (!(gw > 8 && gh > 6)) return;
      const buf = g.buf, n = buf.length | 0;
      if (!n) return;
      const sr = +buf.sampleRate || 44100, dur = +buf.duration || n / sr || 1;
      const hasBounds = !!(g.bounds && g.bounds.length), sb = hasBounds ? (g.bounds[g.sel] || g.bounds[0]) : null;
      // tranche affichée : bornes des tranches (mode TRANCHES) ou zone s0…e0 du pad sélectionné
      const za = g.zone ? clamp(g.zone[0], 0, dur) : 0, zb = g.zone ? clamp(g.zone[1], 0, dur) : dur;
      const zoneSub = !hasBounds && !(za <= 0.0005 && zb >= dur - 0.0005);
      let ts0 = sb ? clamp(+sb.a || 0, 0, dur) : (zoneSub ? za : 0), ts1 = sb ? clamp(+sb.b || dur, 0, dur) : (zoneSub ? zb : dur);
      if (!(ts1 > ts0)) { ts0 = 0; ts1 = dur; }
      const framed = hasBounds || zoneSub;   // une tranche (ou une zone de pad) est mise en évidence
      const span = Math.max(1 / sr, ts1 - ts0), tx = (t) => gx + 2 + clamp((t - ts0) / span, 0, 1) * (gw - 4);
      x.save();
      // cadre seul : le graphe du sample / de la tranche laisse voir le fond de l'écran (pas de fond noir)
      x.strokeStyle = cubeC('bleu', .40); x.lineWidth = 1; x.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
      x.beginPath(); x.rect(gx + 1, gy + 1, gw - 2, gh - 2); x.clip();
      // bandeau du sample entier (si une tranche est affichée) : la tranche choisie y est repérée
      const stripH = framed && gh >= 26 ? Math.max(5, Math.round(gh * 0.20)) : 0;
      const mainT = gy + 1, mainB = gy + gh - 1 - stripH;
      const mid = (mainT + mainB) / 2, half = Math.max(2, (mainB - mainT) / 2 - 2);
      // voile de la tranche sélectionnée derrière la forme d'onde
      if (framed) { x.fillStyle = cubeC('bleu', .10); x.fillRect(gx + 1, mainT, gw - 2, mainB - mainT); }
      // ligne du zéro
      x.strokeStyle = cubeC('bleu', .18); x.lineWidth = 1;
      x.beginPath(); x.moveTo(gx + 2, mid); x.lineTo(gx + gw - 2, mid); x.stroke();
      // enveloppe (min/max par colonne) de la tranche choisie : elle remplit la largeur du cadre
      const data = buf.getChannelData(0), i0 = Math.max(0, Math.floor(ts0 / dur * n)), i1 = Math.min(n, Math.max(i0 + 1, Math.ceil(ts1 / dur * n)));
      const cols = Math.max(8, Math.round(gw - 4)), wspan = gw - 4, step = Math.max(1, Math.floor((i1 - i0) / 220000));
      const lo = new Float32Array(cols), hi = new Float32Array(cols);
      let peak = 1e-6;
      for (let c = 0; c < cols; c++) {
        const a = i0 + Math.floor(c * (i1 - i0) / cols), b = Math.max(a + 1, i0 + Math.floor((c + 1) * (i1 - i0) / cols));
        let mn = 0, mx = 0;
        for (let k = a; k < b && k < i1; k += step) { const v = data[k]; if (v < mn) mn = v; else if (v > mx) mx = v; }
        lo[c] = mn; hi[c] = mx; const p2 = Math.max(-mn, mx); if (p2 > peak) peak = p2;
      }
      const gain = half / Math.max(0.06, peak);
      x.fillStyle = cubeC('bleu', .92);
      for (let c = 0; c < cols; c++) {
        const px = gx + 2 + (c / cols) * wspan, y1 = mid - hi[c] * gain, y2 = mid - lo[c] * gain;
        x.fillRect(px, Math.min(y1, mid), Math.max(1, wspan / cols + 0.5), Math.max(1, y2 - y1));
      }
      // zone de lecture : DÉBUT / FIN assombrissent le reste dans la tranche affichée
      const sT0 = ts0 + span * g.start, sT1 = ts0 + span * g.end;
      if (g.start > 0.001) { const xs = tx(sT0); if (xs > gx + 2) { x.fillStyle = 'rgba(4,8,7,.58)'; x.fillRect(gx + 1, mainT, Math.min(xs, gx + gw - 1) - gx - 1, mainB - mainT); } }
      if (g.end < 0.999) { const xe = tx(sT1); if (xe < gx + gw - 2) { x.fillStyle = 'rgba(4,8,7,.58)'; const xa = Math.max(xe, gx + 1); x.fillRect(xa, mainT, gx + gw - 1 - xa, mainB - mainT); } }
      // contour de la tranche affichée dans la couleur de la piste
      if (framed) {
        x.strokeStyle = g.color; x.lineWidth = Math.max(1, gh * 0.03);
        x.strokeRect(gx + 1.5, mainT + 0.5, gw - 3, Math.max(1, mainB - mainT - 1));
      }
      // bandeau : sample entier en miniature + tranche choisie repérée
      if (stripH) {
        const sy = mainB, sh = gy + gh - 1 - sy, ox = (t) => gx + 2 + clamp(t / dur, 0, 1) * wspan;
        x.fillStyle = 'rgba(10,18,16,.85)'; x.fillRect(gx + 1, sy, gw - 2, sh);
        x.strokeStyle = cubeC('bleu', .22); x.lineWidth = 1; x.beginPath(); x.moveTo(gx + 1, sy + 0.5); x.lineTo(gx + gw - 1, sy + 0.5); x.stroke();
        // mini forme d'onde du son entier
        const mc = Math.max(8, Math.round(gw - 4)), mstep = Math.max(1, Math.floor(n / 220000)), mo = new Float32Array(mc), mp = new Float32Array(mc);
        let mpe = 1e-6;
        for (let c = 0; c < mc; c++) {
          const a = Math.floor(c * n / mc), b = Math.max(a + 1, Math.floor((c + 1) * n / mc));
          let mn = 0, mx = 0;
          for (let k = a; k < b && k < n; k += mstep) { const v = data[k]; if (v < mn) mn = v; else if (v > mx) mx = v; }
          mo[c] = mn; mp[c] = mx; const p2 = Math.max(-mn, mx); if (p2 > mpe) mpe = p2;
        }
        const mmid = sy + sh / 2, mg = Math.max(1, sh / 2 - 1) / Math.max(0.06, mpe);
        x.fillStyle = cubeC('bleu', .45);
        for (let c = 0; c < mc; c++) {
          const px = gx + 2 + (c / mc) * wspan, y1 = mmid - mp[c] * mg, y2 = mmid - mo[c] * mg;
          x.fillRect(px, Math.min(y1, mmid), Math.max(1, wspan / mc + 0.5), Math.max(1, y2 - y1));
        }
        // séparateurs des tranches (repères discrets) et fenêtre de la tranche affichée
        if (g.bounds && g.bounds.length > 1) {
          x.strokeStyle = cubeC('bleu', .22); x.lineWidth = 1; x.beginPath();
          for (let b = 1; b < g.bounds.length; b++) { const px = Math.round(ox(g.bounds[b].a)) + 0.5; x.moveTo(px, sy + 0.5); x.lineTo(px, gy + gh - 1); }
          x.stroke();
        }
        const oa = ox(ts0), ob = ox(ts1);
        x.fillStyle = cubeC('bleu', .22); x.fillRect(oa, sy + 1, Math.max(1.5, ob - oa), sh - 1);
        x.strokeStyle = g.color; x.lineWidth = Math.max(1, sh * 0.14); x.strokeRect(oa + 0.5, sy + 0.5, Math.max(1.5, ob - oa - 1), sh - 1);
      }
      x.restore();
    };
    const cubeListPanel = (slot, W, H, rows, title) => {
      const head = title || 'PARAMÈTRES';
      // [TRANCHE JOUÉE] la tranche déclenchée (clavier, MIDI, séquenceur, matrice) met à jour p.slice :
      // la carte suit ce changement pour que le graph et les propriétés montrent la tranche qui sonne.
      const kvSel = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[ST.sel] : null;
      if (cubeCard && cubeCard.i === ST.sel && kvSel && kvSel.p) {
        const pv = kvSel.p.slice | 0; if ((cubeCard.k | 0) !== pv) cubeCard.k = pv;
      }
      // [CADRE] le graphe du sample suit la tranche touchée dans la matrice (cubeCard), même avant que p.slice change
      const g = cubeSampleGraph(ST.sel, cubeCard && cubeCard.i === ST.sel ? cubeCard.k : null);
      const gsb = g && g.bounds && g.bounds[g.sel];
      const gsig = g ? cubeBufId(g.buf) + ':' + (g.buf.length | 0) + ':' + g.sel + ':' + g.count + ':' + (g.tranches ? 1 : 0) + ':' + (g.padZone | 0)
        + ':' + Math.round(g.start * 1000) + ':' + Math.round(g.end * 1000)
        + ':' + Math.round((gsb ? gsb.a : 0) * 10000) + ':' + Math.round((gsb ? gsb.b : 0) * 10000)
        + ':' + Math.round((g.zone ? g.zone[0] : 0) * 10000) + ':' + Math.round((g.zone ? g.zone[1] : 0) * 10000) : '';
      const cache = cubeLists[slot], key = Math.round(W) + 'x' + Math.round(H) + '|' + head + '|' + rows.map((r) => r[0] + '=' + r[1]).join('|') + '|g=' + gsig + '|c=' + cubeHex('bleu');
      if (!cache.cv) cache.cv = document.createElement('canvas');
      if (cache.key === key) return cache.cv;
      cache.key = key;
      const S = 2, cv = cache.cv, w = Math.max(24, Math.round(W)), h = Math.max(24, Math.round(H));
      cv.width = Math.round(w * S); cv.height = Math.round(h * S);
      const x = cv.getContext('2d'); x.setTransform(S, 0, 0, S, 0, 0); x.clearRect(0, 0, w, h);
      const padX = Math.max(8, w * 0.045), padY = Math.max(7, h * 0.045);
      // [CADRE · GRAPH] petit cadre au-dessus du texte (seulement pour une piste ÉCHANTILLONS et si la place le permet)
      let top = padY;
      if (g && h >= 120) {
        const gh = clamp(h * 0.20, 22, 60);
        cubeDrawSampleGraph(x, g, padX, top, w - 2 * padX, gh);
        top += gh + Math.max(5, padY * 0.7);
      }
      let headerF = clamp(Math.min(w * 0.055, h * 0.060), 9, 18);
      let rowF = clamp(Math.min(w * 0.088, h * 0.085), 10, 27);
      // largeur réelle du texte : la colonne des noms et celle des valeurs doivent tenir côte à côte
      x.font = rowF + 'px "Share Tech Mono", monospace';
      let needW = 0; for (const r of rows) needW = Math.max(needW, x.measureText(r[0]).width + x.measureText(r[1]).width);
      const maxW = w - 2 * padX - Math.max(6, w * 0.025);
      if (needW > maxW) rowF = Math.max(8, rowF * maxW / needW);
      x.font = headerF + 'px "Share Tech Mono", monospace';
      const needH = x.measureText(head).width, maxH = w - 2 * padX;
      if (needH > maxH) headerF = Math.max(7, headerF * maxH / needH);
      // en-tête, filet et lignes : mêmes couleurs que le reste de l'écran (cyan pâle sur fond noir)
      x.textAlign = 'left'; x.textBaseline = 'top';
      x.font = headerF + 'px "Share Tech Mono", monospace'; x.fillStyle = cubeC('bleu', .70);
      x.fillText(head, padX, top);
      const ruleY = top + headerF * 1.55;
      x.strokeStyle = cubeC('bleu', .22); x.lineWidth = Math.max(1, headerF * 0.08);
      x.beginPath(); x.moveTo(padX, ruleY); x.lineTo(w - padX, ruleY); x.stroke();
      const rowsTop = ruleY + Math.max(6, rowF * 0.55), rowsH = Math.max(16, h - padY - rowsTop), pitch = rowsH / rows.length;
      rowF = Math.max(8, Math.min(rowF, pitch * 0.68));
      x.font = rowF + 'px "Share Tech Mono", monospace'; x.textBaseline = 'middle';
      rows.forEach((r, k) => {
        const yy = rowsTop + (k + 0.5) * pitch;
        x.textAlign = 'left'; x.fillStyle = cubeC('bleu', .74); x.fillText(r[0], padX, yy);
        x.textAlign = 'right'; x.fillStyle = cubeC('bleu', .98); x.fillText(r[1], w - padX, yy);
      });
      return cv;
    };
    // Plaque l'image de la liste sur un quadrilatère (TL, TR, BR, BL) par petits triangles : le texte
    // suit ainsi exactement les bords du plan (haut et bas convergent vers la droite comme la face du cube).
    const cubeWarpList = (ctx, img, q) => {
      const sw = img.width, sh = img.height, N = 4;
      const pt = (u, v) => [(1 - u) * (1 - v) * q[0][0] + u * (1 - v) * q[1][0] + u * v * q[2][0] + (1 - u) * v * q[3][0],
        (1 - u) * (1 - v) * q[0][1] + u * (1 - v) * q[1][1] + u * v * q[2][1] + (1 - u) * v * q[3][1]];
      const tri = (s0, s1, s2, p0, p1, p2) => {
        const ex = s1[0] - s0[0], ey = s1[1] - s0[1], fx = s2[0] - s0[0], fy = s2[1] - s0[1];
        const det = ex * fy - fx * ey; if (Math.abs(det) < 1e-6) return;
        const gx = p1[0] - p0[0], gy = p1[1] - p0[1], hx = p2[0] - p0[0], hy = p2[1] - p0[1];
        const a = (gx * fy - hx * ey) / det, c = (hx * ex - gx * fx) / det;
        const b = (gy * fy - hy * ey) / det, d = (hy * ex - gy * fx) / det;
        const e = p0[0] - a * s0[0] - c * s0[1], f = p0[1] - b * s0[0] - d * s0[1];
        const cx = (p0[0] + p1[0] + p2[0]) / 3, cy = (p0[1] + p1[1] + p2[1]) / 3, grow = (p) => {
          const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1, k = (l + 0.7) / l;
          return [cx + dx * k, cy + dy * k];
        };
        const A = grow(p0), B = grow(p1), C = grow(p2);
        // ne dessine que la partie de l'image utile au triangle (et un pixel de marge pour l'anticrénelage)
        const sx0 = clamp(Math.floor(Math.min(s0[0], s1[0], s2[0])) - 1, 0, sw), sy0 = clamp(Math.floor(Math.min(s0[1], s1[1], s2[1])) - 1, 0, sh);
        const sx1 = clamp(Math.ceil(Math.max(s0[0], s1[0], s2[0])) + 1, 0, sw), sy1 = clamp(Math.ceil(Math.max(s0[1], s1[1], s2[1])) + 1, 0, sh);
        ctx.save();
        ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.closePath(); ctx.clip();
        ctx.transform(a, b, c, d, e, f); ctx.drawImage(img, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0, sy0, sx1 - sx0, sy1 - sy0);
        ctx.restore();
      };
      for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
        const u0 = k / N, u1 = (k + 1) / N, v0 = r / N, v1 = (r + 1) / N;
        const s00 = [u0 * sw, v0 * sh], s10 = [u1 * sw, v0 * sh], s01 = [u0 * sw, v1 * sh], s11 = [u1 * sw, v1 * sh];
        const p00 = pt(u0, v0), p10 = pt(u1, v0), p01 = pt(u0, v1), p11 = pt(u1, v1);
        tri(s00, s10, s11, p00, p10, p11); tri(s00, s11, s01, p00, p11, p01);
      }
    };
    // Ajuste l'affine 2D qui transforme les sommets du cube au repos en ses sommets animés : la liste
    // plaquée à côté du cube subit ainsi exactement le même flottement / rebond que le cube.
    const cubeAffineFit = (src, dst) => {
      const n = src.length;
      let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, bx = 0, by = 0, b0 = 0, dx = 0, dy = 0, d0 = 0;
      for (let i = 0; i < n; i++) {
        const X = src[i][0], Y = src[i][1], Xd = dst[i][0], Yd = dst[i][1];
        sxx += X * X; sxy += X * Y; syy += Y * Y; sx += X; sy += Y;
        bx += X * Xd; by += Y * Xd; b0 += Xd; dx += X * Yd; dy += Y * Yd; d0 += Yd;
      }
      const aug = [[sxx, sxy, sx, bx, dx], [sxy, syy, sy, by, dy], [sx, sy, n, b0, d0]];
      for (let col = 0; col < 3; col++) {
        let piv = col; for (let r = col + 1; r < 3; r++) if (Math.abs(aug[r][col]) > Math.abs(aug[piv][col])) piv = r;
        if (Math.abs(aug[piv][col]) < 1e-9) return null;
        const row = aug[col]; aug[col] = aug[piv]; aug[piv] = row;
        const div = aug[col][col]; for (let k = col; k < 5; k++) aug[col][k] /= div;
        for (let r = 0; r < 3; r++) {
          if (r === col) continue;
          const f = aug[r][col]; if (!f) continue;
          for (let k = col; k < 5; k++) aug[r][k] -= f * aug[col][k];
        }
      }
      return { a: aug[0][3], c: aug[1][3], e: aug[2][3], b: aug[0][4], d: aug[1][4], f: aug[2][4] };
    };
    function drawCube(now) {
      if (p4on || !vide.offsetWidth) return;   // hors écran (4 PISTES, sons, clavier) : rien à dessiner
      const cw = vide.clientWidth, ch = vide.clientHeight; if (!cw || !ch) return;
      // 1,5 au plus : le cube reste net sur iPad sans payer un canevas Retina plein cadre à chaque image
      const dpr = Math.min(1.5, window.devicePixelRatio || 1), pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
      if (cube.width !== pw || cube.height !== ph) { cube.width = pw; cube.height = ph; }
      // [MODE CUBE] le canevas de la liste partage le repère du cube et s'étend jusqu'à la matrice
      const pwc = pcv.clientWidth || cw, phc = pcv.clientHeight || ch;
      const ppw = Math.round(pwc * dpr), pph = Math.round(phc * dpr);
      if (pcv.width !== ppw || pcv.height !== pph) { pcv.width = ppw; pcv.height = pph; }
      const c = cubx, pc = pcx, tNow = now == null ? performance.now() : now;
      let dt = (tNow - CUBE.last) / 1000; CUBE.last = tNow;
      if (!(dt > 0)) dt = 1 / 60; dt = Math.min(dt, 0.08);
      const ease = 1 - Math.exp(-dt / 0.13);   // lissage ~130 ms
      // animation double-tap : ressort légèrement sous-amorti (rebond) de 0 (cube 3D) à 1 (face 2D plein cadre)
      const fl = CUBE.flat ? 1 : 0, sdt = Math.min(dt, 0.033);
      CUBE.fvel += ((fl - CUBE.f) * 220 - CUBE.fvel * 18) * sdt;
      CUBE.f += CUBE.fvel * sdt;
      if (Math.abs(fl - CUBE.f) < 0.001 && Math.abs(CUBE.fvel) < 0.001) { CUBE.f = fl; CUBE.fvel = 0; }
      const ef = CUBE.f;   // peut dépasser 0/1 : c'est le rebond de la face
      const cf = clamp(CUBE.f, 0, 1), cubeA = 1 - cf * cf;   // le cube s'efface (fondu monotone)
      // rebond magnétique du cube déclenché au double-tap : pulsation + légère rotation amorties
      CUBE.kickT += dt;
      const kick = CUBE.kickT < 2 ? Math.exp(-5 * CUBE.kickT) * Math.cos(14 * CUBE.kickT) : 0;
      // respiration / flottement permanent du cube (petite échelle et léger lacet), en plus du rebond du double-tap
      const idle = tNow * 0.001, kScale = (1 + 0.12 * kick) * (1 + 0.015 * Math.sin(idle * 1.4)), kWob = 0.11 * kick + 0.025 * Math.sin(idle * 0.8);
      // réglages réels : piste choisie + réverb globale
      let spread = cubeParam('spread'); if (spread == null) spread = cubeParam('img'); if (spread == null) spread = cubeParam('pan'); if (spread == null) spread = 0.5;
      const level = clamp(CTRL.get01('lvl:' + ST.sel) || 0);
      const RV = ETAT.kit.rev || {}, rev = clamp(+RV.ret || 0), damp = clamp(+RV.damp || 0);
      const db = TB.ctx ? TB.level(ST.sel) : -120, live = db > -90 ? Math.min(1, Math.pow(Math.pow(10, db / 20), 0.6) * 1.4) : 0;
      // position dans la mesure : sert seulement à la pulsation des arêtes
      let beat = CUBE.beat;
      if (TB.playing && TB.transport && TB.transport.beat) { const b = TB.transport.beat(); if (b != null) beat = b - Math.floor(b); }
      CUBE.beat = beat;
      // profondeur du cube = fader de la piste : + devant (+Z), − derrière (−Z)
      const fid = cubeFader(), fvTarget = clamp(CTRL.get01(fid) || 0);
      CUBE.fv += (fvTarget - CUBE.fv) * ease;
      CUBE.z = (CUBE.fv - 0.5) * 1.9;   // fader 0 → près de la face arrière, 1 → près de la face avant
      CUBE.asp += ((1.25 + 0.9 * spread) - CUBE.asp) * ease;   // SPREAD élargit la fenêtre, sans changer son angle
      CUBE.scale += (0.96 * (0.18 + 0.82 * level) - CUBE.scale) * ease;   // demi-hauteur ; 0,96 au gain maximum = face du cube
      CUBE.rev += (rev - CUBE.rev) * ease;
      CUBE.damp += (damp - CUBE.damp) * ease;
      CUBE.glow += (live - CUBE.glow) * ease;
      CUBE.pulse += ((TB.playing ? 0.5 + 0.5 * Math.sin(beat * Math.PI * 4) : 0) - CUBE.pulse) * ease;
      const rv = CUBE.rev, dp = CUBE.damp, alpha = 0.9 - 0.62 * rv;
      // [COULEURS ÉCRAN 3D] le plan suit le bleu réglé (clair → nuit avec DAMP)
      const bc = cubeRGB('bleu');
      const colA = cubeMix(bc, [Math.round(bc[0] * .10), Math.round(bc[1] * .10), Math.round(bc[2] * .14) + 8], dp);
      const colB = cubeMix([Math.round(bc[0] * .80), Math.round(bc[1] * .80), Math.round(bc[2] * .80)], [Math.round(bc[0] * .05), Math.round(bc[1] * .05), Math.round(bc[2] * .08) + 4], dp);
      // [PETITS ÉCRANS] par défaut, la liste de droite est le miroir exact des 8 petits écrans des tranches :
      // même page, mêmes libellés et mêmes valeurs, dans l'ordre T1…T8 (molettes SMC / table PAGES.vpotInfo).
      // Quand une case de la matrice des tranches est touchée, elle affiche les propriétés de cette tranche.
      let listRows = [], listTitle = '';
      try {
        // [TRANCHE CHOISIE] une case de la matrice des tranches a été touchée : la zone texte montre
        // les propriétés de cette tranche, pas les 8 réglages de la page en cours.
        const picked = cubeCard && cubeCard.i === ST.sel ? (flatSliceState() || sliceGraphState()) : null;
        if (picked) {
          const rows = cubeSliceCard(cubeCard.i, cubeCard.k);
          if (rows) { listRows = rows; listTitle = 'PROPRIÉTÉS · TRANCHE #' + ((cubeCard.k | 0) + 1); }
        }
      } catch (e) { /* rien */ }
      if (!listRows.length) try {
        const pg = PAGES.cur();
        for (let i = 0; i < 8; i++) {
          const pi = PAGES.vpotInfo(pg, i);
          if (pi) listRows.push(['T' + (i + 1) + ' · ' + (pi.l || '—'), pi.v || '—']);
        }
      } catch (e) { /* rien */ }
      if (!listRows.length) listRows.push(['—', '—']);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      // pas de fond propre : le canvas est transparent, le cube flotte sur la dalle de l'écran
      c.clearRect(0, 0, cw, ch);
      // le canevas de la liste est transparent lui aussi et redessiné à chaque image, dans le même repère
      pc.setTransform(dpr, 0, 0, dpr, 0, 0); pc.clearRect(0, 0, pwc, phc);
      // caméra fixe en trois quarts : le cube ne tourne jamais
      const minS = Math.min(cw, ch), cy = Math.cos(-0.56), sy = Math.sin(-0.56), cp = Math.cos(0.31), sp = Math.sin(0.31), CD = 4.4, FS = minS * 0.95;
      const project = (x, y, z) => {
        const xr = x * cy - z * sy, zr = x * sy + z * cy;
        const yr = y * cp - zr * sp, z2 = y * sp + zr * cp;
        const f = FS / (CD - z2);
        return [cw * 0.5 + xr * f, ch * 0.5 - yr * f, z2];
      };
      // direction écran de la profondeur +Z (pour que le glissement suive l'avant/arrière du cube)
      { const a = project(0, 0, 0), b = project(0, 0, 0.5), zdx = b[0] - a[0], zdy = b[1] - a[1], zl = Math.hypot(zdx, zdy) || 1;
        CUBE.zd[0] = zdx / zl; CUBE.zd[1] = zdy / zl; }
      // cube filaire : 8 sommets, 12 arêtes, blanc fixe (pulsation légère pendant la lecture)
      const V = [], V0 = [], ckw = Math.cos(kWob), skw = Math.sin(kWob), ckp = Math.cos(kWob * 0.6), skp = Math.sin(kWob * 0.6);
      for (let k = 0; k < 8; k++) {
        const x0 = (k & 1) ? 1 : -1, y0 = (k & 2) ? 1 : -1, z0 = (k & 4) ? 1 : -1;
        V0.push(project(x0, y0, z0));
        const x1 = x0 * ckw - z0 * skw, z1 = x0 * skw + z0 * ckw;
        const y1 = y0 * ckp - z1 * skp, z2 = y0 * skp + z1 * ckp;
        V.push(project(x1 * kScale, y1 * kScale, z2 * kScale));
      }
      const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
      if (cubeA > 0.001) {
        c.save(); c.strokeStyle = 'rgba(255,255,255,' + Math.min(1, (0.58 + 0.22 * CUBE.pulse + 0.18 * Math.max(0, kick)) * cubeA).toFixed(3) + ')'; c.lineWidth = 1.15; c.lineJoin = 'round';
        c.beginPath(); for (const [a, b] of edges) { c.moveTo(V[a][0], V[a][1]); c.lineTo(V[b][0], V[b][1]); } c.stroke(); c.restore();
      }
      // fenêtre flottante : angle FIXE face à la caméra, largeur réglée par SPREAD, profondeur par le fader, échelle par SIZE.
      // Largeur et hauteur sont plafonnées séparément à la face du cube (±0,96) : au gain maximum, les deux atteignent
      // la face, donc la fenêtre la remplit entièrement (elle devient carrée à ce moment-là).
      const ASPECT = CUBE.asp;
      const lim = 0.96, h = Math.min(lim, Math.max(0.12, CUBE.scale)), w = Math.min(lim, h * ASPECT);
      const q3 = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => project(x, y, CUBE.z));
      // pendant l'animation, la face avant pivote et zoome de sa position 3D vers le panneau entier (vue 2D à plat)
      const q2 = [[1, 1], [cw - 1, 1], [cw - 1, ch - 1], [1, ch - 1]];
      const q = q3.map((p, k) => [p[0] + (q2[k][0] - p[0]) * ef, p[1] + (q2[k][1] - p[1]) * ef]);
      CUBE.q = q;
      const topx = (q[0][0] + q[1][0]) / 2, topy = (q[0][1] + q[1][1]) / 2, botx = (q[2][0] + q[3][0]) / 2, boty = (q[2][1] + q[3][1]) / 2;
      const path = (pts) => { c.beginPath(); pts.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
      const cxq = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cyq = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      // halo de réverb : copies agrandies très transparentes (flou/ghost)
      if (rv > 0.04) {
        c.save(); c.fillStyle = 'rgba(' + colA.join(',') + ',' + (alpha * 0.22 * rv).toFixed(3) + ')';
        for (let g = 0; g < 2; g++) { const sc = 1 + (0.05 + 0.07 * g) * rv; path(q.map((p) => [cxq + (p[0] - cxq) * sc, cyq + (p[1] - cyq) * sc])); c.fill(); }
        c.restore();
      }
      // fond sombre du plan, teinté du dégradé cyan → bleu (DAMP) ; halo selon le niveau instantané
      const grad = c.createLinearGradient(topx, topy, botx, boty);
      grad.addColorStop(0, 'rgba(' + colA.map((x) => Math.round(x * 0.18)).join(',') + ',' + (alpha * 0.9).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(' + colB.map((x) => Math.round(x * 0.18)).join(',') + ',' + (alpha * 0.9).toFixed(3) + ')');
      c.save();
      c.shadowColor = 'rgba(' + colA.join(',') + ',' + (0.35 + 0.35 * CUBE.glow).toFixed(3) + ')';
      c.shadowBlur = 7 + 10 * CUBE.glow + 18 * rv;
      c.fillStyle = grad; path(q); c.fill();
      c.restore();
      // graph plaqué sur le plan : transformation affine des 3 coins (haut-gauche, haut-droite, bas-gauche), puis découpe au plan
      // (réglage RÉGLAGES › FORME D'ONDE = CACHÉE : le plan reste, sans le graph)
      if (ST.onde !== 'non') {
        // le graph est étiré à la taille exacte de la fenêtre flottante : il remplit toute la fenêtre, sans bande sombre
        const gW = scope.width, gH = scope.height;
        const dx1 = q[1][0] - q[0][0], dy1 = q[1][1] - q[0][1], dx3 = q[3][0] - q[0][0], dy3 = q[3][1] - q[0][1];
        c.save(); path(q); c.clip();
        c.globalAlpha = Math.max(0.18, alpha);
        c.transform(dx1 / gW, dy1 / gW, dx3 / gH, dy3 / gH, q[0][0], q[0][1]);
        c.drawImage(scope, 0, 0); if (!sliceGraphState()) c.drawImage(env, 0, 0);
        c.restore();
      }
      // liseré lumineux du plan (cyan/bleu, plus vif avec le niveau instantané)
      c.save(); c.shadowColor = 'rgba(' + colA.join(',') + ',' + (0.35 + 0.35 * CUBE.glow).toFixed(3) + ')'; c.shadowBlur = 6 + 8 * CUBE.glow;
      c.strokeStyle = cubeC('bleu', (0.35 + 0.45 * alpha).toFixed(3)); c.lineWidth = 1.1; c.lineJoin = 'round'; path(q); c.stroke(); c.restore();
      // rappel du geste
      c.save(); c.textBaseline = 'top'; c.font = '9px "Share Tech Mono", monospace'; c.fillStyle = cubeC('bleu', .40);
      c.fillText(cf > 0.5 ? '2× TAP · RETOUR 3D' : 'GLISSER · FADER · 2× TAP 3D', 10, ch - 14);
      c.restore();
      // [TRANCHES · DEUXIÈME MATRICE] double-tap sur le cube en piste ÉCHANTILLONS : le graphe (cube, plan,
      // ondes) laisse la place à la matrice 8 × 8 des tranches, à gauche de la matrice des pas.
      const fm = flatPadState() || flatSliceState();
      if (fm) drawFlatSliceMatrix(c, fm, cw, ch, clamp(CUBE.f, 0, 1));
      // [MODE CUBE] paramètres en texte sur le même plan que la face, dans l'espace libre entre le graph et la matrice.
      // - dans le cube : la liste prolonge la face à droite, avec les pentes du haut et du bas de cette face (le
      //   quadrilatère se resserre donc vers la droite comme le plan en perspective), ses bords gauche et droit
      //   inclinés comme l'arête avant-droite du cube (le texte reste parallèle à cette arête), et le zoom de sa profondeur ;
      // - en grand graphe (double-tap) : la liste est posée à plat et remplit tout l'espace libre jusqu'à la matrice.
      // Les deux versions se fondent l'une dans l'autre avec le même ressort que la face (cf).
      {
        const gapW = pwc - cw;                 // espace libre entre la colonne gauche et la matrice
        if (gapW > 40) {
          // pentes du haut et du bas de la face du graph : la liste prolonge ces deux arêtes vers la droite
          const ax = q3[1][0] - q3[0][0], ay = q3[1][1] - q3[0][1], bx = q3[2][0] - q3[3][0], by = q3[2][1] - q3[3][1];
          const sT = Math.abs(ax) > 1e-3 ? ay / ax : 0, sB = Math.abs(bx) > 1e-3 ? by / bx : 0;
          // inclinaison de l'arête verticale avant-droite du cube (sommets 7 en haut, 5 en bas) : les bords
          // gauche et droit de la liste, donc le texte qui y est plaqué, sont parallèles à cette arête
          const vx = V0[5][0] - V0[7][0], vy = V0[5][1] - V0[7][1];
          const sV = Math.abs(vy) > 1e-3 ? vx / vy : 0;
          // bord droit du cube filaire AU REPOS : la liste est calée à sa droite, puis reçoit l'animation du cube
          let cubeRight = -1e9; for (const p of V0) if (p[0] > cubeRight) cubeRight = p[0];
          const le = Math.hypot(ax, ay) || 1, margin = 10;
          const gapRight = cw + gapW - margin;
          const x0 = Math.min(cubeRight + Math.max(10, 0.12 * le), gapRight - 70);
          const zoom = CD / (CD - CUBE.z * cy * cp);          // même zoom de profondeur que la face
          const faceCy = (q3[0][1] + q3[1][1] + q3[2][1] + q3[3][1]) * 0.25;
          const maxH = Math.max(80, ch - 24);
          let listH = clamp(ch * 0.66 * zoom, 0.46 * ch, 0.80 * ch); listH = Math.min(listH, maxH);
          const listCy = clamp(faceCy, listH * 0.5 + 6, ch - listH * 0.5 - 6);
          let yT = listCy - listH * 0.5, yB = listCy + listH * 0.5;
          // la largeur s'arrête avant la matrice et reste dans le canevas, même si les pentes sont fortes
          let lw = gapRight - x0;
          if (sT < -1e-4) lw = Math.min(lw, (yT - 6) / -sT);
          if (sT > 1e-4) lw = Math.min(lw, (ch - 6 - yT) / sT);
          if (sB > 1e-4) lw = Math.min(lw, (ch - 6 - yB) / sB);
          if (sB < -1e-4) lw = Math.min(lw, (yB - 6) / -sB);
          if (lw > 60) {
            const qC0 = [[x0, yT], [x0 + lw, yT + sT * lw],
              [x0 + lw + sV * (listH + (sB - sT) * lw), yB + sB * lw], [x0 + sV * listH, yB]];
            // même flottement / rebond que le cube : l'affine ajusté sur ses 8 sommets entraîne toute la liste
            const af = cubeAffineFit(V0, V);
            const qC = af ? qC0.map((p) => [af.a * p[0] + af.c * p[1] + af.e, af.b * p[0] + af.d * p[1] + af.f]) : qC0;
            // cible 2D à plat : tout l'espace libre entre le grand graphe et la matrice
            const tw = gapW - 16, th = Math.max(70, ch - 24), tx = cw + 8, ty = (ch - th) * 0.5;
            const aCube = 1 - cf, aFlat = cf;
            if (aCube > 0.002) {
              const img = cubeListPanel('cube', lw, listH, listRows, listTitle);
              pc.save(); pc.globalAlpha = aCube; cubeWarpList(pc, img, qC); pc.restore();
            }
            if (aFlat > 0.002) {
              const img = cubeListPanel('flat', tw, th, listRows, listTitle);
              pc.save(); pc.globalAlpha = aFlat; pc.drawImage(img, tx, ty, tw, th); pc.restore();
            }
          }
        }
      }
      const aria = String(Math.round(fvTarget * 100));
      if (CUBE.aria !== aria) { CUBE.aria = aria; vide.setAttribute('aria-valuenow', aria); }
    }
    // ===== [GRAND GRAPHE] pièce jointe : la matrice des tranches du sample choisi =====
    // [TRANCHES] grand graphe : quand la piste choisie est ÉCHANTILLONS en mode TRANCHES, le graphe laisse
    // la place à la matrice des tranches de son sample (8 × 8, 64 tranches au plus).
    function sliceCountOf(buf, p) {
      return (typeof SMP !== 'undefined' && SMP.sliceBounds) ? SMP.sliceBounds(buf, p).length
        : Math.max(1, Math.min(64, Math.ceil(buf.length / (buf.sampleRate * 0.01))));
    }
    // [PADS PAR PAGE] la matrice sample 8 × 8 montre 8, 16 ou 64 pads/tranches par page :
    // mode 8 = 8 pages (slices 1–8, 9–16, … 57–64), pads 2 × 2 (4 × 2) ; mode 16 = 4 pages
    // (slices 1–16, 17–32, 33–48, 49–64), pads 2 × 2 (4 × 4) ; mode 64 = 1 page, 64 pads d'une case (8 × 8).
    // Les pads se lisent dans l'ordre (gauche → droite, puis rangée suivante) : une case = un pad/slice.
    const MATPADS = [8, 16, 64];
    const matPadsCount = () => { const v = ST.matPads | 0; return MATPADS.indexOf(v) >= 0 ? v : 64; };
    const matPadPages = (n) => 64 / n;
    const matPadPage = (n) => { const pages = 64 / n; return Math.max(0, Math.min(pages - 1, ST.matPage | 0)); };
    // [GRILLE DES PADS] pads carrés : 2 × 2 cases en mode 8/16 (4 pads par rangée ; en mode 8 seules les
    // deux premières rangées sont utilisées, le bas reste vide), 1 case en mode 64 (8 pads par rangée).
    function matTiling(n) { return n >= 64 ? { bc: 1, br: 1 } : { bc: 2, br: 2 }; }
    // [CARRÉS COLORÉS] une teinte distincte par pad/bloc de la page, dans l'ordre :
    // chaque page déploie tout le cercle des teintes (8, 16 ou 64 couleurs).
    function matPadColor(g, n) {
      return 'hsl(' + Math.round((g | 0) * 360 / n) + ', 88%, 58%)';
    }
    // [PADS PAR PAGE] quand on change de page de pads, la piste suit la banque de la première case
    // de la page : le clavier (DO2 = note 36) joue alors la première case de la matrice affichée.
    function matSyncBank() {
      const np = matPadsCount(), page = matPadPage(np);
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) === 1 || (kv.p.map | 0) !== 1) return;
      const banksP = padBanksOf(i); if (!banksP) return;
      const bi = (page * np) >> 4, B = banksP[bi]; if (!B) return;
      if (banksP === PADS.banks && ST.ech && typeof ST.ech === 'object') ST.ech.bank = bi;
      if (kv.p.bank !== B.id) { TB.setParam(i, 'bank', B.id); TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit'); }
    }
    // [PADS PAR PAGE] barre de sélection au-dessus de la matrice sample : 8, 16 ou 64 pads par page,
    // et sélecteur de pages (8 pads = 8 pages, 16 pads = 4 pages, 64 pads = 1 page).
    function matCtlBuild() {
      const el = h('div', { class: 'mat-ctl', 'aria-label': 'Pads par page de la matrice sample' });
      const seg = h('div', { class: 'mat-seg' });
      const btns = MATPADS.map((v) => {
        const b = h('button', { class: 'mat-b', 'aria-label': v + ' pads par page' }, String(v));
        press(b, { tap: () => {
          // la page affichée suit le pad choisi : changer de mode garde le pad courant visible
          const st = flatPadState() || flatSliceState();
          ST.matPads = v;
          ST.matPage = st ? Math.max(0, Math.min(matPadPages(v) - 1, Math.floor((st.sel | 0) / v))) : 0;
          matSyncBank();
          CTRL.saveSoon();
        } });
        seg.append(b); return b;
      });
      const pgL = h('button', { class: 'mat-b', 'aria-label': 'Page de pads précédente' }, '◀');
      const pgT = h('span', { class: 'mat-l' }, '1/1');
      const pgR = h('button', { class: 'mat-b', 'aria-label': 'Page de pads suivante' }, '▶');
      const pg = h('div', { class: 'mat-pg' }, pgL, pgT, pgR);
      el.append(h('span', { class: 'mat-k' }, 'PADS'), seg, pg);
      press(pgL, { tap: () => { const np = matPadsCount(), pages = matPadPages(np); ST.matPage = (matPadPage(np) - 1 + pages) % pages; matSyncBank(); CTRL.saveSoon(); } });
      press(pgR, { tap: () => { const np = matPadsCount(), pages = matPadPages(np); ST.matPage = (matPadPage(np) + 1) % pages; matSyncBank(); CTRL.saveSoon(); } });
      return { el, btns, pg, pgL, pgT, pgR };
    }
    const matUi = matCtlBuild(), matCtl = matUi.el, matPadBtns = matUi.btns, matPg = matUi.pg, matPgL = matUi.pgL, matPgT = matUi.pgT, matPgR = matUi.pgR;
    head.insertBefore(matCtl, edPages);
    let matOn = false, matSig = '', matBankKey = '';
    // [TRANCHE → MOTIF] tranche choisie sur la matrice des tranches, « en main » jusqu'à sa pose sur un pas du motif : { i, k }.
    // Chaque pas demande un nouveau choix : la pose vide la main (voir 02-matrice, placeSliceOnStep).
    let sliceArm = null;
    // [PAD → MOTIF] pad choisi sur la matrice des pads/TTS, « en main » jusqu'à sa pose sur un pas du motif : { i, k }.
    let padArm = null;
    // [MOTS ≠ ÉCHANTILLONS] une piste TEXT TO SPEECH, ou une piste ÉCHANTILLONS qui joue une banque MOTS (mot déjà posé sur un pas),
    // lit les banques MOTS A à D ; toutes les autres pistes lisent les banques PADS A à D. Les deux matrices ne partagent aucun pad.
    function padsMotsDe(i) {
      if (typeof PADS === 'undefined' || !PADS.ttsBanks) return false;
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      return !!kv && (kv.type === 'tts' || (kv.type === 'sample' && !!PADS.isTtsBank && PADS.isTtsBank(kv.p.bank)));
    }
    function padBanksOf(i) {
      if (typeof PADS === 'undefined' || !PADS.banks) return null;
      return padsMotsDe(i) ? PADS.ttsBanks : PADS.banks;
    }
    // nom lisible d'un pad de la piste i (mot TTS figé pour une banque MOTS, sinon nom de l'échantillon)
    function padWord(k, i) {
      const banksP = padBanksOf(i == null ? ST.sel : i); if (!banksP) return '';
      const b = k >> 4, p = k & 15, B = banksP[b], z = B && B.zones && B.zones[p];
      return z ? String((z.tts && z.tts.t) || z.n || '').toUpperCase() : '';
    }
    function sliceGraphState() {
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) !== 1) return null;
      if (typeof SMP === 'undefined' || !SMP.get) return null;
      const B = SMP.get(kv.p.bank); if (!B || !B.zones || !B.zones.length) return null;
      const nz = B.zones.length, zi = (((kv.p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      if (!S || !S.buf) return null;
      const count = sliceCountOf(S.buf, kv.p);
      const sel = Math.max(0, Math.min(count - 1, kv.p.slice | 0));
      return { i, count, sel, label: (B.name || 'BANQUE') + ' · ' + (z.n || 'SON') };
    }
    // [TRANCHES · DEUXIÈME MATRICE] double-tap sur le cube d'une piste ÉCHANTILLONS : le graphe s'efface
    // et la colonne de gauche devient une vraie matrice 8 × 8 des tranches du sample,
    // dessinée directement sur le canevas du cube, à la taille de la colonne : cellules carrées, comme la matrice
    // des pas à droite. CUBE.f donne le fondu pendant le zoom 3D ⇄ 2D.
    function flatSliceState() {
      if (!CUBE.flat && !(CUBE.f > 0.01)) return null;
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample') return null;
      const none = { i, count: 0, sel: 0, label: 'AUCUN ÉCHANTILLON' };
      if (typeof SMP === 'undefined' || !SMP.get) return none;
      const B = SMP.get(kv.p.bank); if (!B || !B.zones || !B.zones.length) return none;
      const nz = B.zones.length, zi = (((kv.p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      const label = (B.name || 'BANQUE') + ' · ' + (z && z.n ? z.n : 'SON');
      if (!S || !S.buf) return { i, count: 0, sel: 0, label };
      const count = sliceCountOf(S.buf, kv.p);
      const sel = Math.max(0, Math.min(count - 1, kv.p.slice | 0));
      return { i, count, sel, label };
    }
    // [PADS · MATRICE 8 × 8] en JEU = CLAVIER et MODE DÉCOUPE = PADS, la matrice à plat montre les 64 pads
    // du sampler (A1 → D16, deux rangées par banque) : les cases des sons assignés sont remplies, les autres
    // restent vides. 16 tranches chargées sur PADS A remplissent donc les 16 premières cases.
    function flatPadState() {
      if (!CUBE.flat && !(CUBE.f > 0.01)) return null;
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv) return null;
      // [PISTE TTS] une piste TEXT TO SPEECH (ou ÉCHANTILLONS jouant une banque MOTS) montre la matrice des MOTS A–D,
      // à part de celle des pads d'échantillons : choisir un mot figé et le poser dans le motif (la piste passe alors en ÉCHANTILLONS/MOTS).
      const estTts = padsMotsDe(i);
      if (!estTts && (kv.type !== 'sample' || (kv.p.tranches | 0) === 1 || (kv.p.map | 0) !== 1)) return null;
      if (typeof PADS === 'undefined' || !PADS.banks) return null;
      const banks = estTts ? PADS.ttsBanks : PADS.banks;
      if (!banks.some(Boolean)) { try { if (estTts ? PADS.ensureTts : PADS.ensure) (estTts ? PADS.ensureTts : PADS.ensure)(); } catch (e) { /* rien */ } return null; }
      const full = new Uint8Array(64); let n = 0;
      for (let b = 0; b < 4; b++) {
        const X = banks[b]; if (!X || !X.zones) continue;
        for (let k = 0; k < Math.min(16, X.zones.length); k++) {
          const z = X.zones[k];
          if (z && (z.smp >= 0 || z.mo)) { full[b * 16 + k] = 1; n++; }
        }
      }
      const e = ST.ech && typeof ST.ech === 'object' ? ST.ech : {};
      const sel = estTts ? Math.max(0, Math.min(63, motSel | 0)) : Math.max(0, Math.min(63, (e.bank | 0) * 16 + (e.sel & 15)));
      const ttsFlag = estTts;
      return { i, full, count: n, sel, tts: ttsFlag, label: (ttsFlag ? 'MOTS TTS A–D · ' : 'PADS A–D · ') + n + (ttsFlag ? ' MOT' : ' SON') + (n > 1 ? 'S' : '') };
    }
    // [TRANCHE · PROPRIÉTÉS] lignes affichées dans la zone PARAMÈTRES quand une case de la matrice
    // des tranches est touchée : numéro, note, début, fin, durée, mode de découpe, échantillon et piste.
    // Renvoie null si la tranche n'existe plus (sample changé, piste changée…).
    function cubeSliceCard(i, k) {
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample') return null;
      const p = kv.p || {};
      const B = (typeof SMP !== 'undefined' && SMP.get) ? SMP.get(p.bank) : null;
      if (!B || !B.zones || !B.zones.length) return null;
      const nz = B.zones.length, zi = (((p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      if (!S || !S.buf) return null;
      const bounds = (typeof SMP.sliceBounds === 'function') ? SMP.sliceBounds(S.buf, p) : null;
      if (!bounds || !bounds.length) return null;
      const n = Math.max(0, Math.min(bounds.length - 1, k | 0)), sb = bounds[n] || { a: 0, b: S.buf.duration || 0 };
      const sec = (v) => { v = +v || 0; return v < 1 ? Math.round(v * 1000) + ' MS' : v.toFixed(2).replace('.', ',') + ' S'; };
      const NOTES = (typeof TB !== 'undefined' && TB.tonal && TB.tonal.NOTES) || ['DO', 'DO#', 'RÉ', 'RÉ#', 'MI', 'FA', 'FA#', 'SOL', 'SOL#', 'LA', 'LA#', 'SI'];
      const nt = ((typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36) | 0) + n, nom = NOTES[((nt % 12) + 12) % 12] + (Math.floor(nt / 12) - 1);
      const label = String((B.name || 'BANQUE') + ' · ' + ((z && z.n) || 'SON')).toUpperCase();
      return [['T1 · TRANCHE', '#' + (n + 1) + ' / ' + bounds.length], ['T2 · NOTE', nom], ['T3 · DÉBUT', sec(sb.a)],
        ['T4 · FIN', sec(sb.b)], ['T5 · DURÉE', sec(sb.b - sb.a)], ['T6 · MODE', (p.smode | 0) === 1 ? 'GRILLE' : 'TRANSITOIRES'],
        ['T7 · ÉCHANTILLON', label], ['T8 · PISTE', 'T' + (i + 1)]];
    }
    function drawFlatSliceMatrix(c, s, W, H, a) {
      // même dessin que la matrice des pas (canvas 432, écart 6, bord 2) : mêmes cellules, mêmes teintes.
      // [CARRÉS COLORÉS] chaque pad/slice disponible est un bloc de cases de sa propre couleur, dans l'ordre ;
      // le pad courant est plein en blanc (comme la tête de lecture), les pads vides restent éteints.
      // [FOND DES CASES] les cases de la page reprennent le damier de la matrice des pas (drawPat) : .16 / .09
      // dans la couleur de la matrice et contour .38, pour que la matrice sample ne ressemble plus à un
      // motif de 64 cases vides ; les cases hors page (bas du mode 8) restent transparentes, contour .12.
      // [PADS PAR PAGE] en mode 8 la page affiche 8 pads (4 × 2) sur les deux premières rangées, en
      // mode 16 elle affiche 16 pads (4 × 4) qui remplissent la grille, en mode 64 les 64 pads (8 × 8)
      // d'une case chacun ; chaque pad reste carré.
      // La grille carrée prend toute la hauteur disponible de la colonne (même taille que la matrice de droite).
      const A = a == null ? 1 : a, n = 8;
      const armed = s.full
        ? ((padArm && padArm.i === s.i) ? (padArm.k | 0) : -1)
        : ((sliceArm && sliceArm.i === s.i) ? (sliceArm.k | 0) : -1);
      const np = matPadsCount(), page = matPadPage(np);
      const tl = matTiling(np), pcols = 8 / tl.bc;
      const side = Math.max(80, Math.min(W, H)), u = side / 432, gap = 6 * u;
      const cell = (side - gap * 7) / n, halo = 5 * u;
      const x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      c.save();
      c.clearRect(0, 0, W, H);
      // [FOND] pas de fond plein : la matrice des tranches laisse voir le fond de l'écran / du cube
      c.globalAlpha = A;
      for (let k = 0; k < 64; k++) {
        const r = k >> 3, q = k & 7, x = x0 + q * (cell + gap), y = y0 + r * (cell + gap);
        const g = Math.floor(r / tl.br) * pcols + Math.floor(q / tl.bc), idx = page * np + g;
        const inP = g < np, inL = inP && (s.full ? !!s.full[idx] : idx < s.count), here = inL && idx === s.sel, main = inL && idx === armed;
        const col = matPadColor(g, np);
        // [FOND DES CASES] même damier que la matrice des pas : case de la page visible, même vide
        if (inP) { c.globalAlpha = A; c.fillStyle = (k % 4 === 0) ? CTRL.rgba('.16') : CTRL.rgba('.09'); c.fillRect(x, y, cell, cell); }
        if (inL) {
          // case du pad disponible : couleur de son pad ; pad courant : blanc avec halo
          if (here) { c.globalAlpha = A * 0.35; c.fillStyle = col; c.fillRect(x - halo, y - halo, cell + halo * 2, cell + halo * 2); }
          c.globalAlpha = here ? A : A * (s.full ? 0.82 : 1);
          c.fillStyle = here ? '#FFFFFF' : col;
          c.fillRect(x, y, cell, cell);
        }
        c.globalAlpha = A; c.lineWidth = (here ? 4 : 2) * u;
        c.strokeStyle = here ? '#FFF2D6' : inP ? CTRL.rgba('.38') : CTRL.rgba('.12');
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cell - c.lineWidth, cell - c.lineWidth);
        // [TRANCHE → MOTIF] tranche « en main » : cadre orange épais, distinct du blanc de la tranche qui sonne
        if (main) {
          c.globalAlpha = A; c.strokeStyle = '#FF7A2F'; c.lineWidth = 5 * u;
          c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cell - c.lineWidth, cell - c.lineWidth);
        }
      }
      // [TTS] le mot de chaque pad, écrit dans sa case (les tranches d'échantillon gardent leurs couleurs seules)
      if (s.tts) {
        const fs = Math.max(8, Math.min(15, Math.round(cell * 0.26)));
        c.font = '700 ' + fs + 'px system-ui, "Hiragino Sans", "Yu Gothic", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let k = 0; k < 64; k++) {
          const r = k >> 3, q = k & 7;
          if (q % tl.bc !== 0 || r % tl.br !== 0) continue;
          const x = x0 + q * (cell + gap), y = y0 + r * (cell + gap);
          const g = Math.floor(r / tl.br) * pcols + Math.floor(q / tl.bc), idx = page * np + g;
          if (g >= np || (s.full ? !s.full[idx] : idx >= s.count)) continue;
          const mot = padWord(idx); if (!mot) continue;
          const bw = cell * tl.bc + gap * (tl.bc - 1), bh = cell * tl.br + gap * (tl.br - 1);
          const maxc = Math.max(2, Math.floor(bw / (fs * 0.62)));
          c.globalAlpha = A * (idx === s.sel ? 1 : 0.9);
          c.fillStyle = idx === s.sel ? '#120C06' : 'rgba(12,9,6,.86)';
          c.fillText(mot.slice(0, maxc), x + bw / 2, y + bh / 2 + 1);
        }
        c.globalAlpha = A;
      }
      c.restore();
    }
    // [TRANCHES · ASSIGNATION] chaque case k de la matrice (0–63) est la tranche k+1 : elle est
    // assignée à DO2 + k sur le clavier (PADN = 36). Toucher une case la choisit (p.slice) et la
    // joue, glisser d'une case à l'autre enchaîne les tranches ; au-delà du nombre de tranches, rien.
    // Retourne la case sous (lx, ly) pour la matrice dessinée par drawFlatSliceMatrix, sinon -1.
    function flatSliceCellAt(lx, ly, W, H, count, full) {
      const n = 8, side = Math.max(80, Math.min(W, H)), u = side / 432, gap = 6 * u;
      const cell = (side - gap * 7) / n, x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      // [PADS PAR PAGE] la case appartient au pad de la page (carré 2 × 2 en mode 8/16, case unique en
      // mode 64) ; en mode 8, les rangées du bas (au-delà des 8 pads) ne déclenchent rien.
      // [UNE CASE PAR PAD] en modes 8 et 16, le pad est une seule case : les gouttières entre ses 4 sous-cases
      // lui appartiennent, seules celles entre deux pads séparent les cases.
      const np = matPadsCount(), page = matPadPage(np), tl = matTiling(np), pcols = 8 / tl.bc;
      const bw = cell * tl.bc + gap * (tl.bc - 1), bh = cell * tl.br + gap * (tl.br - 1);
      const sx = cell * tl.bc + gap * tl.bc, sy = cell * tl.br + gap * tl.br;
      const q = Math.floor((lx - x0) / sx), r = Math.floor((ly - y0) / sy);
      if (q < 0 || r < 0 || q >= pcols || r >= 8 / tl.br) return -1;
      if (lx - x0 - q * sx > bw || ly - y0 - r * sy > bh) return -1;
      const g = r * pcols + q, idx = page * np + g;
      if (g >= np) return -1;
      return full ? (full[idx] ? idx : -1) : idx < count ? idx : -1;
    }
    // Même chose pour la matrice du grand graphe (dessinée par drawSliceMatrix dans le repère du canevas scope).
    function scopeSliceCellAt(lx, ly, W, H, count) {
      const n = 8, grid = Math.min(W - 90, H - 84), cell = grid / n, gap = Math.max(2, Math.round(cell * 0.07));
      const x0 = Math.round((W - grid) / 2), y0 = Math.round((H - grid) / 2) - 4;
      const q = Math.floor((lx - x0) / cell), r = Math.floor((ly - y0) / cell);
      if (q < 0 || r < 0 || q >= n || r >= n) return -1;
      if (lx < x0 + q * cell + gap / 2 || lx > x0 + (q + 1) * cell - gap / 2) return -1;
      if (ly < y0 + r * cell + gap / 2 || ly > y0 + (r + 1) * cell - gap / 2) return -1;
      const k = r * n + q;
      return k < count ? k : -1;
    }
    // [TRANCHES · ASSIGNATION] le grand graphe est plaqué sur le plan par une transformation AFFINE
    // (drawImage transformé par les coins q0, q1, q3) ; le repère de la souris se fait avec ces trois coins,
    // sinon les cases du bas à droite ne tombent pas sur le dessin (le q2 projeté n'est pas A + B - C en 3D).
    function cubeAffineUV(px, py, q) {
      if (!q) return null;
      const A = q[0], B = q[1], C = q[3];
      const ex = B[0] - A[0], ey = B[1] - A[1], fx = C[0] - A[0], fy = C[1] - A[1];
      const det = ex * fy - ey * fx; if (!det) return null;
      const dx = px - A[0], dy = py - A[1];
      return [(dx * fy - dy * fx) / det, (ex * dy - ey * dx) / det];
    }
    // Case de tranche sous un point du canevas du cube : matrice à plat (colonne gauche) ou matrice du grand
    // graphe en 3D. Renvoie -1 hors matrice ou sur une case sans tranche.
    function cubeSliceCellAt(lx, ly, W, H) {
      const pm = flatPadState(), fm = flatSliceState();
      if (pm) return flatSliceCellAt(lx, ly, W, H, 0, pm.full);
      if (fm) return fm.count ? flatSliceCellAt(lx, ly, W, H, fm.count) : -1;
      const gs = sliceGraphState();
      if (!gs || !CUBE.q) return -1;
      const uv = cubeAffineUV(lx, ly, CUBE.q);
      if (!uv) return -1;
      if (uv[0] < 0 || uv[0] > 1 || uv[1] < 0 || uv[1] > 1) return -1;
      return scopeSliceCellAt(uv[0] * scope.width, uv[1] * scope.height, scope.width, scope.height, gs.count);
    }
    // Assigne la tranche k à la piste i et la joue (note racine + k) ; en mode PADS, la piste passe d'abord en
    // TRANCHES pour que la case sonne la tranche. Renvoie la note tenue (à relâcher) ou null.
    function sliceMatrixHit(i, k, vel) {
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || k < 0) return null;
      if ((kv.p.tranches | 0) !== 1) { TB.setParam(i, 'tranches', 1); toast('T' + (i + 1) + ' · TRANCHES'); }
      TB.setParam(i, 'slice', k); TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
      sliceArm = { i, k: k | 0 };   // [TRANCHE → MOTIF] la tranche choisie reste « en main » jusqu'à sa pose sur un pas
      padArm = null;
      const nt = ((typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36) | 0) + k;
      try { if (TB.ctx) TB.noteOn(i, nt, vel == null ? 0.9 : vel); } catch (e) { /* rien */ }
      return nt;
    }
    // [PADS · MATRICE] toucher une case de la matrice des pads choisit ce pad, relie la piste à sa banque
    // (A à D) et le joue ; la case reste ensuite la sélection du sampler. Renvoie la note tenue.
    function padMatrixHit(i, k, vel) {
      const banksP = padBanksOf(i); if (!banksP || k < 0 || k > 63) return null;
      const mots = banksP === PADS.ttsBanks;
      const b = k >> 4, p = k & 15, B = banksP[b], z = B && B.zones ? B.zones[p] : null; if (!z || (!(z.smp >= 0) && !z.mo)) return null;
      // la sélection du sampler (ST.ech) ne bouge que pour les pads d'échantillons ; les mots ont la leur (motSel)
      if (mots) motSel = k | 0;
      else if (ST.ech && typeof ST.ech === 'object') { ST.ech.bank = b; ST.ech.sel = k; if (i >= 4) ST.ech.track = i; }
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      const etaitTts = !!(kv && kv.type === 'tts');
      if (kv && (kv.type !== 'sample' || kv.p.bank !== B.id || (kv.p.map | 0) !== 1)) {
        if (kv.type !== 'sample') TB.setType(i, 'sample');
        TB.setParam(i, 'bank', B.id); TB.setParam(i, 'map', 1); TB.setParam(i, 'mode', 0); TB.setParam(i, 'poly', 16); TB.setParam(i, 'smp', p);
        TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
        if (etaitTts) toast('T' + (i + 1) + ' · TEXT TO SPEECH → ÉCHANTILLONS (BANQUE MOTS) · LES MOTS SONT SÉQUENÇABLES');
      }
      padArm = { i, k: k | 0 };   // [PAD → MOTIF] ce pad reste « en main » jusqu'à sa pose sur un pas
      sliceArm = null;
      const nt = SMP.PADN + p;
      try { if (TB.ctx) TB.noteOn(i, nt, vel == null ? 0.9 : vel); } catch (e) { /* rien */ }
      return nt;
    }
    function drawSliceMatrix(s) {
      const W = scope.width, H = scope.height, c = sx, col = ROWC[s.i] || '#FFC56A';
      c.clearRect(0, 0, W, H);   // [FOND] pas de fond plein : le plan du cube reste visible derrière les tranches
      const n = 8, grid = Math.min(W - 90, H - 84), cell = grid / n;
      const x0 = Math.round((W - grid) / 2), y0 = Math.round((H - grid) / 2) - 4, gap = Math.max(2, Math.round(cell * 0.07));
      c.save();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '600 ' + Math.max(11, Math.round(cell * 0.28)) + 'px "Share Tech Mono", monospace';
      const armed = sliceArm && sliceArm.i === s.i ? (sliceArm.k | 0) : -1;
      for (let k = 0; k < 64; k++) {
        const r = Math.floor(k / n), q = k % n, x = x0 + q * cell + gap / 2, y = y0 + r * cell + gap / 2, z = cell - gap;
        const rc = ROWC[r] || col;   // [COULEUR PAR RANGÉE] même palette que la matrice du séquenceur (rouge → rose)
        if (k < s.count) {
          const on = k === s.sel, main = k === armed;
          c.globalAlpha = on ? 0.75 : 0.35; c.fillStyle = on ? '#FFFFFF' : rc; c.fillRect(x, y, z, z);
          c.globalAlpha = 0.95; c.strokeStyle = on ? '#FFFFFF' : rc; c.lineWidth = on ? 3 : 1.4; c.strokeRect(x + 1, y + 1, z - 2, z - 2);
          c.globalAlpha = on ? 1 : 0.85; c.fillStyle = on ? '#FFFFFF' : rc; c.fillText(String(k + 1), x + z / 2, y + z / 2 + 1);
          // [TRANCHE → MOTIF] tranche « en main » : cadre orange épais, distinct du blanc de la tranche qui sonne
          if (main) {
            c.save(); c.globalAlpha = 1; c.strokeStyle = '#FF7A2F'; c.lineWidth = Math.max(3, cell * 0.12);
            c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, z - c.lineWidth, z - c.lineWidth); c.restore();
          }
        } else {
          c.globalAlpha = 0.25; c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.strokeRect(x + 1, y + 1, z - 2, z - 2);
        }
      }
      c.restore();
      c.save();
      c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '500 13px "Share Tech Mono", monospace';
      c.fillText(String(s.label).toUpperCase().slice(0, 40), W / 2, 20);
      c.fillStyle = armed >= 0 && armed < s.count ? '#FF7A2F' : col; c.font = '600 15px "Share Tech Mono", monospace';
      c.fillText(armed >= 0 && armed < s.count
        ? 'TRANCHE #' + (armed + 1) + ' EN MAIN · TOUCHEZ UN PAS DU MOTIF'
        : 'TRANCHES · T' + (s.i + 1) + ' · #' + (s.sel + 1) + ' / ' + s.count + ' · TOUCHER = JOUER', W / 2, H - 16);
      c.restore();
    }
    function drawMorph(now) {
      // pièce jointe au graphe : la matrice des tranches de la piste choisie (toucher une case la joue, voir cubeSliceCellAt)
      const gs = sliceGraphState();
      if (gs) { drawSliceMatrix(gs); return; }
      sx.clearRect(0, 0, scope.width, scope.height);
    }
    // ---- grille 8×8 : les 64 pas de la piste choisie (rangée 1 = pas 1–8 … rangée 8 = pas 57–64) ----
    // toucher : allumer / éteindre (au-delà de la longueur, la piste s'allonge) · glisser : peindre · appui long : accent
    const pgx = pat.getContext('2d'); let patSig = '', touchK = -1, seenEcran = null;
    // [SHIFT] touche SHIFT tenue (écran ou clavier physique) : la case s'efface avec toutes ses propriétés
    const gridShift = (e) => (e && e.shiftKey) || (typeof KIT !== 'undefined' && KIT.shiftOn ? KIT.shiftOn() : !!ST.shift);
    // pas allumés en couleurs vives, une teinte par rangée (comme les pads RVB d'un contrôleur) : ils ressortent sur l'ambre de l'écran
    pat._tip = () => (ST.edGrid | 0) === 8
      ? 'PAD XY : la matrice est un grand pad tactile (façon Kaoss)\nX = le réglage choisi pour l’axe X · Y = celui de l’axe Y · relâcher remet les valeurs d’avant sauf HOLD\nToucher en haut à gauche change l’axe X · en bas à gauche l’axe Y · en haut à droite HOLD'
      : (ST.edGrid | 0) === 7
        ? 'SMART KEY : 8 rangées = T1–T8 · 8 colonnes = notes de la gamme en cours\nToucher = jouer avec le mode intelligent actif · la piste s’enregistre si elle est armée'
        : 'MOTIF DE LA PISTE : 64 pas, 8 rangées de 8\nToucher : allumer / éteindre · glisser : peindre plusieurs pas · appui long : accent\nSHIFT + case : efface le pas et ses propriétés (ratchet, durée, hauteur…)\nMarqueurs : carré = accent · S = figure intelligente · R + nombre = ratchet';
    // [SMART] marqueurs des pas : carré blanc = accent (existant), S = figure intelligente, R + nombre = ratchet.
    function drawStepMarks(c, x, y, cs, st, here) {
      if (!st || here) return;
      const sm = Array.isArray(st.sm) && st.sm.length;
      const rat = Math.max(1, Math.min(4, st.rat | 0 || 1));
      if (!sm && rat <= 1) return;
      const font = getComputedStyle(document.body).getPropertyValue('--lcd') || 'sans-serif';
      c.save(); c.fillStyle = '#FFF2D6'; c.textBaseline = 'middle';
      if (sm) {
        c.textAlign = 'center'; c.font = '700 ' + Math.round(cs * 0.24) + 'px ' + font;
        c.fillText('S', x + cs * 0.8, y + cs * 0.24);
      }
      if (rat > 1) {
        c.textAlign = 'left'; c.font = '700 ' + Math.round(cs * 0.18) + 'px ' + font;
        c.fillText('R' + rat, x + cs * 0.12, y + cs * 0.82);
      }
      c.restore();
    }
    function setStep(i, k, on, audition) {
      if (LY()) { TB.couches.step(i, LY(), k, on); if (on && audition && !TB.playing) CTRL.audition(i); CTRL.emit('pattern', i); CTRL.commitSoon(300); patSig = ''; return; }
      const T = TB.S.pat.t[i], st = T.s[k];
      if (on && k >= T.len) { T.len = Math.min(64, Math.ceil((k + 1) / 8) * 8); TB.seq.resync(i); toast('LONGUEUR T' + (i + 1) + ' → ' + T.len + ' PAS'); }
      st.on = on ? 1 : 0; if (!on) st.acc = 0;
      if (!on) delete st.sm;   // [SMART] retirer le pas retire aussi sa figure intelligente
      if (typeof NET !== 'undefined' && NET.remote) NET.send('pas:' + i + ':' + k, !!on);   // [TÉLÉCOMMANDE] le pas part vers l'autre iPad
      ST.stepLast = k; ST.stepRow = k >> 3; if (on && audition && !TB.playing) MODES.auditionStep(i, k);
      CTRL.emit('pattern', i); CTRL.commitSoon(300);
    }
    // [SHIFT] efface entièrement le pas : on, accent, ratchet, probabilité, hasard, hauteur,
    // durée, transposition, verrou et figure intelligente sont remis aux valeurs par défaut.
    function clearStep(i, k) {
      if (LY()) {
        const st = SS(i)[k];
        if (st) { st.on = 0; st.acc = 0; st.nt = 0; delete st.sm; }
        patSig = ''; CTRL.emit('pattern', i); CTRL.commitSoon(250); return;
      }
      const T = TB.S.pat.t[i]; if (!T || !T.s[k]) return;
      T.s[k] = (TB.seq && TB.seq.newStep) ? TB.seq.newStep() : { on: 0, acc: 0, rat: 1, pr: 0, odds: 0, lk: null, nt: 0, gt: 1 };
      ST.stepLast = k; ST.stepRow = k >> 3;
      if (typeof NET !== 'undefined' && NET.remote) NET.send('pas:' + i + ':' + k, false);
      patSig = '';
      toast('PAS ' + (k + 1) + ' EFFACÉ · PROPRIÉTÉS REMISES À ZÉRO');
      CTRL.emit('pattern', i); CTRL.commitSoon(300);
    }
    // [TRANCHE → MOTIF] pose la tranche « en main » sur le pas k du motif de la piste i : le pas s'allume et
    // garde la note de cette tranche (DO2 + n° de tranche, même codage que « VERS LE MOTIF » du sampler).
    function placeSliceOnStep(i, k, arm) {
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null, gs = sliceGraphState();
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) !== 1 || !gs || gs.i !== i) return false;
      const s = arm.k | 0; if (s < 0 || s >= gs.count) return false;
      const T = TB.S.pat.t[i], st = T.s[k]; if (!st) return false;
      const padn = (typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36) | 0;
      if (k >= T.len) { T.len = Math.min(64, Math.ceil((k + 1) / 8) * 8); TB.seq.resync(i); toast('LONGUEUR T' + (i + 1) + ' → ' + T.len + ' PAS'); }
      st.on = 1; delete st.sm;   // un pas-figure ne doit pas remplacer la tranche posée par ses anciens événements
      st.nt = padn + s - (kv.root | 0) - (st.tr | 0);
      ST.stepLast = k; ST.stepRow = k >> 3;
      if (typeof NET !== 'undefined' && NET.remote) NET.send('pas:' + i + ':' + k, true);
      patSig = '';
      if (!TB.playing) MODES.auditionStep(i, k);
      toast('T' + (i + 1) + ' · PAS ' + (k + 1) + ' ← TRANCHE ' + (s + 1));
      CTRL.emit('pattern', i); CTRL.commitSoon(300);
      return true;
    }
    // [PAD → MOTIF] pose le pad « en main » (mot TTS figé d'une banque MOTS, ou son échantillon d'une banque PADS) sur le pas k de la piste i.
    // Une piste TTS devient ÉCHANTILLONS (banque MOTS) pour que le pas joue le mot ; le pas garde la note du pad.
    function placePadOnStep(i, k, arm) {
      const banksP = padBanksOf(i);
      if (!banksP || !arm || k < 0 || k > 63) return false;
      const mots = banksP === PADS.ttsBanks;
      const kk = arm.k | 0, b = kk >> 4, p = kk & 15;
      if (kk < 0 || kk > 63) return false;
      const B = banksP[b], z = B && B.zones ? B.zones[p] : null;
      if (!B || !z || (!(z.smp >= 0) && !z.mo)) return false;
      let kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null; if (!kv) return false;
      if (kv.type !== 'sample') { if (!TB.setType(i, 'sample')) return false; kv = ETAT.kit.v[i]; }
      if (kv.p.bank !== B.id || (kv.p.map | 0) !== 1 || (kv.p.tranches | 0) === 1) {
        TB.setParam(i, 'bank', B.id); TB.setParam(i, 'map', 1); TB.setParam(i, 'mode', 0); TB.setParam(i, 'poly', 16);
        TB.setParam(i, 'tranches', 0); TB.setParam(i, 'smp', 0);
        TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
      }
      const T = TB.S.pat.t[i], st = T.s[k]; if (!st) return false;
      const padn = (typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36) | 0;
      if (k >= T.len) { T.len = Math.min(64, Math.ceil((k + 1) / 8) * 8); TB.seq.resync(i); toast('LONGUEUR T' + (i + 1) + ' → ' + T.len + ' PAS'); }
      st.on = 1; delete st.sm;
      st.nt = padn + p - (kv.root | 0) - (st.tr | 0);
      ST.stepLast = k; ST.stepRow = k >> 3;
      if (typeof NET !== 'undefined' && NET.remote) NET.send('pas:' + i + ':' + k, true);
      patSig = '';
      if (!TB.playing) MODES.auditionStep(i, k);
      toast('T' + (i + 1) + ' · PAS ' + (k + 1) + (mots ? ' ← MOT ' : ' ← PAD ') + 'ABCD'[b] + (p + 1));
      CTRL.emit('pattern', i); CTRL.commitSoon(300);
      return true;
    }
    function stepAcc(i, k) {
      if (LY()) { const st = SS(i)[k]; TB.couches.step(i, LY(), k, 1, !st.acc); toast('COUCHE ' + (LY() + 1) + ' · PAS ' + (k + 1) + (st.acc ? ' · ACCENT' : ' · SANS ACCENT')); patSig = ''; CTRL.commitSoon(300); return; }
      const T = TB.S.pat.t[i]; if (k >= T.len) return; const st = T.s[k];
      if (!st.on) { st.on = 1; st.acc = 1; } else st.acc = st.acc ? 0 : 1;
      if (typeof NET !== 'undefined' && NET.remote) NET.send('pasacc:' + i + ':' + k, !!st.acc);
      toast('PAS ' + (k + 1) + (st.acc ? ' · ACCENT' : ' · SANS ACCENT')); CTRL.emit('pattern', i); CTRL.commitSoon(300);
    }
    {
      let g = null;
      const cellAt = (e) => { const r = pat.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; return x < 0 || y < 0 || x >= 1 || y >= 1 ? -1 : Math.floor(y * 8) * 8 + Math.floor(x * 8); };
      pat.style.touchAction = 'none';
      pat.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const gm0 = ST.edGrid | 0;
        if (gm0 !== 7 && g) {
          if (g.id === e.pointerId) return;
          if (pat.hasPointerCapture && pat.hasPointerCapture(g.id)) return;   // vrai multi-doigt : le premier doigt garde la main
          clearTimeout(g.t); g = null; touchK = -1; patSig = '';              // doigt perdu : on libère la matrice
        }
        if (gm0 === 8) { matXYDown(e); return; }
        const k = cellAt(e); if (k < 0) return; e.preventDefault();
        try { pat.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
        if (gm0 === 7) {   // SMART KEY : plusieurs doigts à la fois, chaque pad est une touche de la piste de sa rangée
          const r = k >> 3, rc = pat.getBoundingClientRect();
          if (ST.sel !== r) CTRL.fire('sel:' + r);
          const yf = (e.clientY - rc.top) / Math.max(1, rc.height) * 8 - r;
          const vel = 0.3 + 0.7 * Math.max(0, Math.min(1, yf));
          smartKeys.set(e.pointerId, { k, r });
          patSig = '';
          KEYS.start('sk' + e.pointerId, KEYS.smartKeyNote(r, k & 7), vel, r);
          return;
        }
        if (gridShift(e)) {   // [SHIFT] effacement de la case (pas, mémoire, chaîne, automation ou séquence)
          const i = ST.sel;
          if (gm0 === 0 || gm0 === 1) { clearStep(i, k); return; }
          if (gm0 === 2) { if (TB.motif.clear(i, k)) { TB.save(); UI.kitRev++; CTRL.emit('pattern', i); toast('MÉMOIRE ' + (k + 1) + ' EFFACÉE'); } patSig = ''; return; }
          if (gm0 === 3) {
            if (k < 16) {
              const c = TB.motif.get(i).chain;
              if (c[k]) { c[k] = 0; TB.motif.chain(i, c); TB.save(); toast('CHAÎNE · CASE ' + (k + 1) + ' VIDÉE'); }
            } else {
              const j = k - 16;
              if (TB.motif.clear(i, j)) { TB.save(); UI.kitRev++; CTRL.emit('pattern', i); toast('MÉMOIRE ' + (j + 1) + ' EFFACÉE'); }
            }
            patSig = ''; return;
          }
          if (gm0 === 4) { eraseAuto(k >> 3, k & 7); patSig = ''; return; }
          if (gm0 === 5) { clearStep(k >> 3, patPage * 8 + (k & 7)); return; }
          if (gm0 === 6) { if (TB.bank.list[k]) { TB.bank.clear(k); toast('SÉQUENCE ' + (k + 1) + ' VIDÉE'); } patSig = ''; return; }
        }
        // [TRANCHE → MOTIF] une tranche est « en main » : le toucher d'un pas la pose et vide la main.
        // Chaque pas demande donc un nouveau choix de tranche ; sans tranche en main, le pas s'allume / s'éteint comme avant.
        if (gm0 === 0 && LY() === 0 && sliceArm && sliceArm.i === ST.sel) {
          const arm = sliceArm; sliceArm = null;
          if (!placeSliceOnStep(ST.sel, k, arm)) { toast('TRANCHE INDISPONIBLE · CHOISISSEZ-EN UNE AUTRE'); patSig = ''; }
          return;
        }
        // [PAD → MOTIF] un pad (mot TTS ou échantillon) est « en main » : le toucher d'un pas le pose et vide la main.
        if (gm0 === 0 && LY() === 0 && padArm && padArm.i === ST.sel) {
          const arm = padArm; padArm = null;
          if (!placePadOnStep(ST.sel, k, arm)) { toast('PAD INDISPONIBLE · CHOISISSEZ-EN UN AUTRE'); patSig = ''; }
          return;
        }
        touchK = k; patSig = '';
        const i = ST.sel, gm = ST.edGrid | 0;
        if (gm) { // SEQ / MÉMOIRE / CHAÎNE : toucher et appui long, pas de peinture
          g = { id: e.pointerId, i, k, gm, moved: true, long: false, done: new Set([k]) };
          g.t = setTimeout(() => { if (g) { g.long = true; gridLong(g.i, g.k, g.gm); } }, 480); return; }
        g = { id: e.pointerId, i, k, val: SS(i)[k].on ? 0 : 1, moved: false, long: false, done: new Set([k]) };
        g.t = setTimeout(() => { if (g && !g.moved) { g.long = true; stepAcc(g.i, g.k); } }, 480);
      });
      pat.addEventListener('pointermove', (e) => {
        if (matXY) { matXYMove(e); return; }
        if (!g || e.pointerId !== g.id || g.long || g.gm) return; const k = cellAt(e); if (k < 0 || g.done.has(k)) return;
        if (!g.moved) { g.moved = true; clearTimeout(g.t); setStep(g.i, g.k, g.val); }
        g.done.add(k); setStep(g.i, k, g.val);
      });
      const end = (e) => {
        if (smartKeys.has(e.pointerId)) { KEYS.stop('sk' + e.pointerId); smartKeys.delete(e.pointerId); patSig = ''; return; }
        if (matXY) { matXYUp(e); return; }
        if (!g || e.pointerId !== g.id) return; clearTimeout(g.t);
        touchK = -1; patSig = '';
        if (g.gm && !g.long && e.type === 'pointerup') gridTap(g.i, g.k, g.gm);
        else if (!g.gm && !g.moved && !g.long && e.type === 'pointerup') setStep(g.i, g.k, g.val, true);
        g = null;
      };
      pat.addEventListener('pointerup', end); pat.addEventListener('pointercancel', end);
      pat.addEventListener('lostpointercapture', end);
      // [TACTILE] un doigt relâché hors de la matrice (capture perdue, app en arrière-plan) doit terminer le geste :
      // sans cela, la garde « g » ci-dessus bloquerait toute nouvelle touche sur la grille.
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      const abandon = () => { if (matXY) matXYUp(); if (g) { clearTimeout(g.t); g = null; } touchK = -1; patSig = ''; releaseSmartKeys(); };
      window.addEventListener('blur', abandon);
      document.addEventListener('visibilitychange', () => { if (document.hidden) abandon(); });
      pat.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    // ---- modes de la matrice ----
    // SEQ : toucher = choisir le pas (molettes page PISTE · PAS, ou NOTES de sa rangée) ; appui long = l'allumer / l'éteindre
    // MÉMOIRE : toucher = rappeler la mémoire (motif + son) ; appui long = enregistrer ici
    // CHAÎNE : rangées 1–2 = les 16 cases de la chaîne (toucher = y mettre la mémoire choisie, appui long = vider) ;
    //          rangées 3–8 = mémoires 1–48 (toucher = la choisir) ; toucher l'étiquette en haut = chaîne en lecture / coupée
    let pick = 0, patPage = 0;
    // [PAD XY] la matrice 8×8 devient un grand pad XY façon Kaoss. X et Y pilotent les deux réglages choisis
    // pour le pad XY de l’écran (mêmes cibles que le bouton XY, ST.xyA), avec la même trace et le même HOLD.
    // Coins tactiles : X (haut gauche), Y (bas gauche), HOLD (haut droite). Relâcher remet les valeurs d’avant, sauf HOLD.
    let matXY = null;
    const xyCoin = (u, v) => (u < 0.6 && v < 0.18) ? 'x' : (u < 0.6 && v > 0.82) ? 'y' : (u > 0.7 && v < 0.18) ? 'h' : '';
    function matXYDown(e) {
      if (e.button > 0) return;
      e.preventDefault();
      const r = pat.getBoundingClientRect(), u = clamp((e.clientX - r.left) / r.width), v = clamp((e.clientY - r.top) / r.height), coin = xyCoin(u, v);
      if (coin === 'x' || coin === 'y') {
        const a = coin === 'x' ? 0 : 1; nextK(a);
        const m = CTRL.meta(xyId(a)); toast((a ? 'AXE Y · ' : 'AXE X · ') + (m ? m.lbl : '—'));
        patSig = ''; return;
      }
      if (coin === 'h') { ST.xyHold = !ST.xyHold; CTRL.saveSoon(); toast('PAD XY · HOLD ' + (ST.xyHold ? 'OUI' : 'NON')); patSig = ''; return; }
      if (matXY) return;
      try { pat.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      const a = xyId(0), b = xyId(1);
      matXY = { id: e.pointerId, a, b, va: a ? CTRL.get01(a) : 0, vb: b ? CTRL.get01(b) : 0 };
      matXYSet(e);
    }
    function matXYSet(e) {
      const r = pat.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width), y = clamp(1 - (e.clientY - r.top) / r.height);
      if (matXY.a) CTRL.set01(matXY.a, x, 'ui'); if (matXY.b) CTRL.set01(matXY.b, y, 'ui');
      trail.push({ x, y, t: performance.now() }); if (trail.length > 40) trail.shift();
      patSig = '';
    }
    function matXYMove(e) { if (matXY && e.pointerId === matXY.id) matXYSet(e); }
    function matXYUp(e) {
      if (!matXY || (e && e.pointerId !== matXY.id)) return;
      if (!ST.xyHold) { if (matXY.a) CTRL.set01(matXY.a, matXY.va, 'ui'); if (matXY.b) CTRL.set01(matXY.b, matXY.vb, 'ui'); }
      matXY = null; CTRL.commitSoon(400); patSig = '';
    }
    function touchGlow() {
      if (touchK < 0) return;
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8;
      const x = (touchK % 8) * (cs + gap), y = (touchK >> 3) * (cs + gap);
      c.save(); c.lineWidth = 4; c.strokeStyle = '#FFF2D6'; c.shadowColor = gmAnimColor; c.shadowBlur = 18;
      c.strokeRect(x + 2, y + 2, cs - 4, cs - 4); c.restore();
    }
    // COUCHES : rangée = piste, colonne = couche (0 = BASE, 1–7 = couches d'automation).
    // Appui long = armer l'enregistrement de l'automation de cette couche (la case clignote) ;
    // un clic pendant qu'elle clignote = arrêter et enregistrer ; un clic court ensuite = couper / remettre l'automation.
    function drawLay() {
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8, bl = Math.floor(performance.now() / 250) % 2;
      const AUL = ST.auLay ? ST.auLay.i * 8 + ST.auLay.k : -1;
      let s = 'L' + bl + ST.sel + LY() + TB.couches.filling + '|a' + AUL + '|g' + Math.round(gmAge() * 12) + '|t' + touchK; const A = TB.couches.all();
      for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) { const L = A[r][q]; s += (L.want ? 1 : 0) + '' + (L.at ? 1 : 0) + (q && TB.couches.has(r, q) ? 1 : 0) + L.w; }
      for (let r = 0; r < 8; r++) s += (TB.S.pat.t[r] && TB.S.pat.t[r].auOn !== 0 ? 1 : 0);
      if (s === patSig) return; patSig = s;
      const lt = ST.auLay ? '● AUTOMATION' : 'COUCHES'; if (patL.textContent !== lt) patL.textContent = lt;
      c.clearRect(0, 0, W, W); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + Math.round(cs * 0.2) + 'px ' + getComputedStyle(document.body).getPropertyValue('--lcd');
      for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
        const L = A[r][q], x = q * (cs + gap), y = r * (cs + gap);
        const armed = ST.auLay && ST.auLay.i === r && ST.auLay.k === q;
        // [COUCHES] une couche encore vide doit clignoter dès qu'elle est armée : armed compte comme « existe »
        const has = q === 0 || TB.couches.has(r, q) || armed;
        // [COUCHES] la BASE n'est plus une sourdine : la case montre l'état de l'automation du motif (auOn).
        const on = armed ? !!bl : q === 0 ? (TB.S.pat.t[r] && TB.S.pat.t[r].auOn !== 0) : L.at ? !!bl : !!L.want;
        c.fillStyle = has ? (on ? ROWC[r] : CTRL.rgba('.22')) : CTRL.rgba('.06'); c.fillRect(x, y, cs, cs);
        c.fillStyle = on && has ? '#140c05' : CTRL.amb(); c.fillText(q ? (has ? TB.couches.W[L.w] : '') : 'BASE', x + cs / 2, y + cs / 2);
        const sel = r === ST.sel && q === LY(); c.lineWidth = armed ? 4 : sel ? 4 : 2;
        c.strokeStyle = armed ? '#FFF2D6' : sel ? '#7FD8FF' : CTRL.rgba('.3');
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cs - c.lineWidth, cs - c.lineWidth);
        if (armed) { c.strokeStyle = '#FF7A2F'; c.lineWidth = 2; c.strokeRect(x + 5, y + 5, cs - 10, cs - 10); }
      }
      gmOverlay(); touchGlow();
    }
    // [COUCHES] SHIFT + appui sur une case : efface l'automation de cette case (les pas de la couche restent).
    function eraseAuto(r, q) {
      if (ST.auLay && ST.auLay.i === r && ST.auLay.k === q) { ST.auLay = null; if (typeof AUTO !== 'undefined') AUTO.endRec(); }
      if (q === 0) { const T = TB.S.pat.t[r]; if (T) { delete T.au; T.auOn = 0; } }
      else { const L = TB.couches.get(r, q); if (L) delete L.au; }
      CTRL.pickTrack(r); ST.edLay = q; patSig = ''; TB.save();
      CTRL.emit('pattern', r); CTRL.emit('state', 'all'); CTRL.commitSoon(250);
    }
    function gridTap(i, k, gm) {
      if (gm === 5) {
        const r = k >> 3, q = k & 7, step = patPage * 8 + q;
        CTRL.pickTrack(r); ST.edLay = 0; ST.stepLast = step;
        setStep(r, step, !(TB.S.pat.t[r].s[step] && TB.S.pat.t[r].s[step].on), true);
        patSig = ''; CTRL.emit('state', 'all'); return;
      }
      if (gm === 6) {
        if (!TB.bank.list[k]) { toast('SÉQUENCE ' + (k + 1) + ' VIDE · APPUI LONG POUR Y RANGER LA SÉQUENCE EN COURS'); patSig = ''; return; }
        TB.bank.load(k, false); CTRL.applyMutes(); toast(TB.playing ? 'SÉQUENCE ' + (k + 1) + ' À LA MESURE SUIVANTE' : 'SÉQUENCE ' + (k + 1)); patSig = ''; return;
      }
      if (gm === 4) {
        const r = k >> 3, q = k & 7;
        if (ST.shift) { eraseAuto(r, q); return; }
        // [COUCHES] clic sur la couche en cours d'enregistrement : on arrête et on garde l'automation
        if (ST.auLay && ST.auLay.i === r && ST.auLay.k === q) {
          ST.auLay = null; if (typeof AUTO !== 'undefined') AUTO.endRec();
          ST.edLay = 0; TB.commit(); TB.save(); patSig = ''; CTRL.emit('state', 'all');
          toast('AUTOMATION ENREGISTRÉE · T' + (r + 1) + ' · COUCHE ' + (q + 1));
          return;
        }
        if (q) {
          const on = TB.couches.toggle(r, q); CTRL.pickTrack(r); ST.edLay = q; TB.save(); patSig = '';
          toast('T' + (r + 1) + ' · AUTOMATION COUCHE ' + (q + 1) + (on ? ' REMISE' : ' COUPÉE'));
          return;
        }
        const on = TB.couches.toggle(r, q); CTRL.pickTrack(r); ST.edLay = q; TB.save(); patSig = '';
        toast('T' + (r + 1) + ' · BASE' + (on ? ' ON' : ' OFF') + (TB.playing ? ' · ' + TB.dj.LAUNCH[TB.dj.launch] : ''));
        return;
      }
      if (gm === 1) { ST.stepLast = k; ST.stepRow = k >> 3; const st = TB.S.pat.t[i].s[k]; if (st.on && !TB.playing) MODES.auditionStep(i, k); patSig = ''; CTRL.emit('pattern', i); return; }
      if (gm === 2) { if (TB.motif.load(i, k)) { TB.save(); UI.kitRev++; CTRL.syncFromPattern(); CTRL.emit('pattern', i); toast('T' + (i + 1) + ' ← MÉMOIRE ' + (k + 1) + ' (MOTIF COMPLET + SON)'); } else toast('MÉMOIRE ' + (k + 1) + ' VIDE · APPUI LONG = ENREGISTRER ICI'); patSig = ''; return; }
      if (k >= 16) { pick = k - 16; toast('MÉMOIRE ' + (pick + 1) + ' CHOISIE · TOUCHEZ UNE CASE DE LA CHAÎNE'); patSig = ''; return; }
      const c = TB.motif.get(i).chain; c[k] = pick + 1; TB.motif.chain(i, c); TB.save(); patSig = '';
    }
    function gridLong(i, k, gm) {
      if (gm === 5) { const r = k >> 3, q = k & 7, step = patPage * 8 + q; CTRL.pickTrack(r); ST.edLay = 0; stepAcc(r, step); patSig = ''; return; }
      if (gm === 6) { TB.bank.store(k); TB.save(); toast('SÉQUENCE EN COURS → ' + (k + 1)); patSig = ''; return; }
      if (gm === 4) {
        const r = k >> 3, q = k & 7;
        if (ST.shift) { eraseAuto(r, q); return; }
        CTRL.pickTrack(r);
        // [COUCHES] la BASE (colonne 0) s'arme comme les couches 1–7 : son automation s'écrit dans le motif de base.
        // Tant que la case clignote, l'automation de la piste est enregistrée : si la lecture est arrêtée, on la lance.
        // La photo de l'état de la piste est prise ici, à l'appui long, avant tout geste d'enregistrement.
        if (typeof AUTO !== 'undefined' && AUTO.armLay) AUTO.armLay(r, q);
        ST.edLay = q; ST.auLay = { i: r, k: q };
        if (!TB.playing) TB.play();
        patSig = ''; gmFlash(4); CTRL.emit('state', 'all'); CTRL.saveSoon();
        return;
      }
      if (gm === 1) { setStep(i, k, !TB.S.pat.t[i].s[k].on); patSig = ''; return; }
      if (gm === 2) { TB.motif.store(i, k); TB.save(); toast('MÉMOIRE ' + (k + 1) + ' ← T' + (i + 1) + ' (MOTIF COMPLET + SON)'); patSig = ''; return; }
      if (k < 16) { const c = TB.motif.get(i).chain; c[k] = 0; TB.motif.chain(i, c); TB.save(); patSig = ''; }
    }
    function drawGridAlt(gm) {
      const i = ST.sel, G = TB.motif.get(i), c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8;
      const s = gm + '|' + i + '|' + G.slot + '|' + G.chainOn + '|' + G.pos + '|' + pick + '|' + G.chain.join() + '|' + G.slots.map((x) => (x ? 1 : 0)).join('') + '|g' + Math.round(gmAge() * 12);
      if (s === patSig) return; patSig = s;
      const lt = gm === 2 ? 'MÉM. ' + ((G.slot | 0) + 1) : G.chainOn ? 'CHAÎNE ON' : 'CHAÎNE OFF'; if (patL.textContent !== lt) patL.textContent = lt;
      c.clearRect(0, 0, W, W); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 ' + Math.round(cs * 0.36) + 'px ' + getComputedStyle(document.body).getPropertyValue('--lcd');
      for (let k = 0; k < 64; k++) {
        const x = (k % 8) * (cs + gap), y = (k >> 3) * (cs + gap);
        let fill = CTRL.rgba('.08'), txt = '', col = CTRL.amb(), hot = false;
        if (gm === 2) { if (G.slots[k]) { fill = ROWC[k >> 3]; txt = String(k + 1); col = '#140c05'; } hot = (G.slot | 0) === k; }
        else if (k < 16) { const v = G.chain[k]; if (v) { fill = ROWC[(v - 1) >> 3]; txt = String(v); col = '#140c05'; } else fill = CTRL.rgba('.16'); hot = G.chainOn && G.pos === k; }
        else { const j = k - 16; if (G.slots[j]) { fill = CTRL.rgba('.35'); txt = String(j + 1); } hot = pick === j; }
        c.fillStyle = fill; c.fillRect(x, y, cs, cs);
        if (txt) { c.fillStyle = col; c.fillText(txt, x + cs / 2, y + cs / 2 + 1); }
        c.lineWidth = hot ? 4 : 2; c.strokeStyle = hot ? '#FFF2D6' : CTRL.rgba('.3'); c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cs - c.lineWidth, cs - c.lineWidth);
      }
      gmOverlay(); touchGlow();
    }
    // PATTERN : les 8 pistes sur 8 pas (page 1–8 ou 9–16) ; une rangée = une piste, sa couleur = celle de la matrice
    function drawPatternAll() {
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8, i = ST.sel;
      let s = 'P' + patPage + '|' + i + '|' + ST.stepLast + '|' + (TB.playing ? 1 : 0);
      for (let r = 0; r < 8; r++) { const T = TB.S.pat.t[r], len = Math.max(1, T.len | 0); s += '|' + len + ',' + (TB.playing ? (ST.pos[r] | 0) : -1); for (let q = 0; q < 8; q++) { const st = T.s[patPage * 8 + q] || {}; s += (st.on ? 1 : 0) + '' + (st.acc ? 1 : 0); } }
      if (s === patSig) return; patSig = s;
      const lt = 'PAS ' + (patPage * 8 + 1) + '–' + (patPage * 8 + 8); if (patL.textContent !== lt) patL.textContent = lt;
      c.clearRect(0, 0, W, W); c.textAlign = 'center'; c.textBaseline = 'middle';
      const lcd = getComputedStyle(document.body).getPropertyValue('--lcd');
      c.font = '700 ' + Math.round(cs * 0.28) + 'px ' + lcd;
      for (let r = 0; r < 8; r++) {
        const T = TB.S.pat.t[r], len = Math.max(1, T.len | 0), here = TB.playing ? (ST.pos[r] | 0) : -1;
        for (let q = 0; q < 8; q++) {
          const k = patPage * 8 + q, st = T.s[k] || {}, x = q * (cs + gap), y = r * (cs + gap), inL = k < len;
          c.fillStyle = inL ? (st.on ? ROWC[r] : CTRL.rgba('.1')) : CTRL.rgba('.04');
          c.fillRect(x, y, cs, cs);
          if (st.on && st.acc) { c.fillStyle = '#FFF6E2'; const z = cs * 0.3; c.fillRect(x + (cs - z) / 2, y + (cs - z) / 2, z, z); }
          if (st.on && inL) drawStepMarks(c, x, y, cs, st, here === k);
          if (q === 0) { c.fillStyle = st.on ? '#140C05' : ROWC[r]; c.fillText('T' + (r + 1), x + cs * 0.27, y + cs * 0.27); }
          if (here === k) { c.fillStyle = 'rgba(255,242,214,.35)'; c.fillRect(x, y, cs, cs); }
          const sel = r === i; c.lineWidth = sel ? 3 : 1.5; c.strokeStyle = sel ? ROWC[r] : CTRL.rgba('.28');
          c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cs - c.lineWidth, cs - c.lineWidth);
        }
      }
      gmOverlay(); touchGlow();
    }
    // SONG : les 64 séquences du morceau sur la grille 8×8 ; toucher = jouer, appui long = y ranger la séquence en cours
    function drawSong() {
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8;
      const L = TB.bank.list, cur = TB.bank.slot | 0, pd = TB.bank.pending | 0, bl = Math.floor(performance.now() / 250) % 2;
      let s = 'S|' + cur + '|' + pd + '|' + bl + '|'; for (let k = 0; k < 64; k++) s += L[k] ? 1 : 0;
      if (s === patSig) return; patSig = s;
      const n = L.filter((x) => x).length, lt = 'SONG · ' + n + '/64'; if (patL.textContent !== lt) patL.textContent = lt;
      c.clearRect(0, 0, W, W); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 ' + Math.round(cs * 0.38) + 'px ' + getComputedStyle(document.body).getPropertyValue('--lcd');
      for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
        const k = r * 8 + q, x = q * (cs + gap), y = r * (cs + gap), on = !!L[k];
        c.fillStyle = on ? ROWC[q] : CTRL.rgba('.1');
        c.fillRect(x, y, cs, cs);
        c.fillStyle = on ? '#140C05' : CTRL.amb(); c.fillText(String(k + 1), x + cs / 2, y + cs / 2 + 1);
        const hot = cur === k, pend = pd === k && bl;
        c.lineWidth = hot ? 4 : pend ? 3 : 1.5; c.strokeStyle = hot ? '#FFF2D6' : pend ? '#FFCF7C' : CTRL.rgba('.28');
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cs - c.lineWidth, cs - c.lineWidth);
      }
      gmOverlay(); touchGlow();
    }
    // [SMART KEY] la grille devient un instrument : rangée = piste (T1–T8), colonne = note de la gamme en cours.
    // Chaque pad passe par KEYS.start (même moteur que le clavier) : le mode intelligent actif s'applique,
    // et la figure s'enregistre dans le pas courant si la piste est armée / en lecture.
    function releaseSmartKeys() {
      if (!smartKeys.size) return;
      for (const id of [...smartKeys.keys()]) { try { KEYS.stop('sk' + id); } catch (e) { /* rien */ } smartKeys.delete(id); }
      patSig = ''; touchK = -1;
    }
    function drawSmartKeys() {
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8;
      const held = new Set([...smartKeys.values()].map((v) => v.k));
      let s = 'K7|' + ST.sel + '|' + (typeof SMART !== 'undefined' ? SMART.mode + (SMART.actif ? '1' : '0') : '-') + '|';
      for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) s += (typeof KEYS !== 'undefined' && KEYS.smartKeyNote ? KEYS.smartKeyNote(r, q) : '') + ',';
      s += (ST.arm ? ST.arm.map((x) => (x ? 1 : 0)).join('') : '') + '|' + [...held].join(',');
      if (s === patSig) return; patSig = s;
      const lt = 'SMART KEY · ' + (typeof SMART !== 'undefined' && SMART.actif ? SMART.mode.toUpperCase() : 'NOTE') + ' ▸';
      if (patL.textContent !== lt) patL.textContent = lt;
      const lcd = getComputedStyle(document.body).getPropertyValue('--lcd');
      c.clearRect(0, 0, W, W); c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let r = 0; r < 8; r++) {
        const rowOn = r === ST.sel, rec = !!(ST.arm && ST.arm[r]);
        for (let q = 0; q < 8; q++) {
          const k = r * 8 + q, x = q * (cs + gap), y = r * (cs + gap);
          const n = typeof KEYS !== 'undefined' && KEYS.smartKeyNote ? KEYS.smartKeyNote(r, q) : 60;
          const hot = held.has(k);
          c.globalAlpha = hot ? 0.96 : rowOn ? 0.4 : 0.18;
          c.fillStyle = ROWC[r]; c.fillRect(x, y, cs, cs); c.globalAlpha = 1;
          c.font = '700 ' + Math.round(cs * 0.27) + 'px ' + lcd;
          c.fillStyle = hot ? '#140C05' : '#FFF2D6';
          c.fillText(TB.tonal.NOTES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1), x + cs / 2, y + cs / 2 + 1);
          if (q === 0) {
            c.textAlign = 'left'; c.font = '700 ' + Math.round(cs * 0.17) + 'px ' + lcd; c.fillStyle = 'rgba(20,12,5,.75)';
            c.fillText('T' + (r + 1), x + cs * 0.12, y + cs * 0.19);
            c.textAlign = 'center';
          }
          if (rec) {
            c.fillStyle = '#FFF2D6'; c.beginPath(); c.arc(x + cs * 0.86, y + cs * 0.16, Math.max(2, cs * 0.055), 0, 7); c.fill();
            c.fillStyle = '#FF2A2A'; c.beginPath(); c.arc(x + cs * 0.86, y + cs * 0.16, Math.max(1.2, cs * 0.032), 0, 7); c.fill();
          }
          c.lineWidth = hot ? 4 : rowOn ? 3 : 1.5;
          c.strokeStyle = hot ? '#FFF2D6' : rowOn ? ROWC[r] : CTRL.rgba('.3');
          c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cs - c.lineWidth, cs - c.lineWidth);
        }
      }
      gmOverlay();
    }
    // [PAD XY] la grille devient un grand pad tactile : quadrillage discret, traînée, halo et réticule.
    // En haut à gauche : l'axe X (toucher = changer de réglage) ; en bas à gauche : l'axe Y ; en haut à
    // droite : HOLD. Les deux axes sont les mêmes cibles que le pad XY de l'écran (bouton XY, ST.xyA).
    function drawMatXY() {
      const now = performance.now(), c = pgx, W = pat.width, H = pat.height, RGB = xyCouleur(now), a = xyId(0), b = xyId(1);
      const lt = 'HOLD ' + (ST.xyHold ? 'ON' : 'OFF'); if (patL.textContent !== lt) patL.textContent = lt;
      c.clearRect(0, 0, W, H);
      c.strokeStyle = 'rgba(' + RGB + ',.13)'; c.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        c.beginPath(); c.moveTo(i * W / 8, 0); c.lineTo(i * W / 8, H); c.stroke();
        c.beginPath(); c.moveTo(0, i * H / 8); c.lineTo(W, i * H / 8); c.stroke();
      }
      for (const p of trail) {
        const age = (now - p.t) / 700; if (age > 1) continue;
        c.fillStyle = 'rgba(' + RGB + ',' + (0.34 * (1 - age)).toFixed(3) + ')';
        c.beginPath(); c.arc(p.x * W, (1 - p.y) * H, W * (.019 + .07 * (1 - age)), 0, 7); c.fill();
      }
      const x = a ? CTRL.get01(a) : .5, y = b ? CTRL.get01(b) : .5, px = x * W, py = (1 - y) * H, R = matXY ? W * .17 : W * .1;
      const rg = c.createRadialGradient(px, py, 0, px, py, R);
      rg.addColorStop(0, 'rgba(' + RGB + ',' + (matXY ? '.95' : '.55') + ')'); rg.addColorStop(1, 'rgba(' + RGB + ',0)');
      c.fillStyle = rg; c.beginPath(); c.arc(px, py, R, 0, 7); c.fill();
      c.strokeStyle = 'rgba(' + RGB + ',.35)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(px, 0); c.lineTo(px, H); c.moveTo(0, py); c.lineTo(W, py); c.stroke();
      c.fillStyle = 'rgba(' + RGB + ',.95)'; c.beginPath(); c.arc(px, py, W * .016, 0, 7); c.fill();
      const fs = Math.round(W * .027), pad = Math.round(W * .019), lh = Math.round(W * .072);
      const lcd = getComputedStyle(document.body).getPropertyValue('--lcd');
      c.font = '700 ' + fs + 'px ' + lcd; c.textBaseline = 'middle'; c.textAlign = 'left';
      const tX = 'X · ' + (a ? CTRL.meta(a).lbl + ' ' + CTRL.text(a) : '—');
      const tY = 'Y · ' + (b ? CTRL.meta(b).lbl + ' ' + CTRL.text(b) : '—');
      const larg = W * .55 - pad * 2;
      const ell = (t, mw) => { if (c.measureText(t).width <= mw) return t; let s = t; while (s.length > 1 && c.measureText(s + '…').width > mw) s = s.slice(0, -1); return s + '…'; };
      const coin = (txt, x0, y0, col) => { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x0, y0, larg + pad * 2, lh); c.fillStyle = col; c.fillText(ell(txt, larg), x0 + pad, y0 + lh / 2 + 1); };
      coin(tX, pad, pad, 'rgb(' + RGB + ')');
      coin(tY, pad, H - pad - lh, 'rgb(' + RGB + ')');
      const holdW = W * .22;
      c.fillStyle = ST.xyHold ? 'rgba(' + RGB + ',.9)' : 'rgba(0,0,0,.5)'; c.fillRect(W - pad - holdW, pad, holdW, lh);
      c.textAlign = 'right'; c.fillStyle = ST.xyHold ? '#160d05' : 'rgba(' + RGB + ',.7)';
      c.fillText('HOLD', W - pad * 2, pad + lh / 2 + 1); c.textAlign = 'left';
      if (!a && !b) { c.textAlign = 'center'; c.fillStyle = 'rgba(' + RGB + ',.8)'; c.font = '700 ' + Math.round(W * .035) + 'px ' + lcd; c.fillText('AUCUN AXE SUR CETTE PAGE', W / 2, H / 2); c.textAlign = 'left'; }
      gmOverlay();
    }
    // redessinée seulement quand un pas, la longueur ou la tête de lecture change
    function drawPat() {
      const gm = ST.edGrid | 0;
      // [MOTIF ×2] le bouton ×2 n'a de sens que sur le motif / la séquence de la piste
      patX2.style.display = gm === 0 || gm === 1 ? '' : 'none';
      // [COUCHES] le bouton LAYERS clignote tant qu'une couche est armée (jusqu'au prochain appui sur la case)
      mid.classList.toggle('lay-arm', gm === 4 && !!ST.auLay);
      if (gm === 2 || gm === 3) { drawGridAlt(gm); return; }
      if (gm === 4) { drawLay(); return; }
      if (gm === 5) { drawPatternAll(); return; }
      if (gm === 6) { drawSong(); return; }
      if (gm === 7) { drawSmartKeys(); return; }
      if (gm === 8) { drawMatXY(); return; }
      const SX = SS(ST.sel);
      const i = ST.sel, T = TB.S.pat.t[i], len = T.len, pos = TB.playing ? ST.pos[i] : -1;
      let s = gm + '|' + ST.stepLast + '|' + i + '|' + len + '|' + pos + '|' + LY() + '|g' + Math.round(gmAge() * 12) + '|t' + touchK + '|'; for (let k = 0; k < 64; k++) { const st = SX[k]; s += st.on ? (st.acc ? 'A' : 'o') : '.'; }
      if (s === patSig) return; patSig = s;
      const lt = LY() ? 'COUCHE ' + (LY() + 1) : len + ' PAS'; if (patL.textContent !== lt) patL.textContent = lt;
      const c = pgx, W = pat.width, gap = 6, cs = (W - gap * 7) / 8;
      c.clearRect(0, 0, W, W);
      for (let k = 0; k < 64; k++) {
        const x = (k % 8) * (cs + gap), y = (k >> 3) * (cs + gap), st = SX[k], inL = k < len, here = k === pos;
        if (inL) { c.fillStyle = (k % 4 === 0) ? CTRL.rgba('.16') : CTRL.rgba('.09'); c.fillRect(x, y, cs, cs); }
        if (st.on) {
          // pas allumé : couleur de sa rangée, avec un halo ; accent : cœur blanc ; hors longueur : couleur éteinte
          const col = ROWC[k >> 3];
          if (inL) { c.globalAlpha = 0.35; c.fillStyle = col; c.fillRect(x - 5, y - 5, cs + 10, cs + 10); c.globalAlpha = 1; }
          c.globalAlpha = inL ? 1 : 0.3; c.fillStyle = here ? '#FFFFFF' : col; c.fillRect(x, y, cs, cs); c.globalAlpha = 1;
          if (inL && st.acc && !here) { c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(x + cs * 0.28, y + cs * 0.28, cs * 0.44, cs * 0.44); }
          if (inL) drawStepMarks(c, x, y, cs, st, here);
        }
        const selk = (gm === 0 || gm === 1) && k === ST.stepLast;
        c.lineWidth = here || selk ? 4 : 2; c.strokeStyle = selk ? '#7FD8FF' : here ? '#FFF2D6' : inL ? CTRL.rgba('.38') : CTRL.rgba('.12');
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cs - c.lineWidth, cs - c.lineWidth);
      }
      gmOverlay(); touchGlow();
    }
    let fr = 0;
    // [4 PISTES] une seule rangée de 8 rectangles de sélection (T1 à T8) sous l'écran, aux 8 couleurs de la matrice
    // (affichage seul : elle ne change plus la piste choisie)
    // Page MATRICE : les 8 modes de la matrice (MOTIF à SMART KEY). Page CLAVIER : T1 ACCORD · T2 ARPÈGES · T3 TTS · T4 FREDONNE,
    // puis T5 OCT − · T6 OCT + · T7 GAMME · T8 REC.
    const sel8 = h('div', { class: 'p4-sel8' });
    const CF = [
      ['ACCORD', () => setClavView('accord')],
      ['ARPÈGES', () => setClavView('arp')],
      ...(typeof PAROLE !== 'undefined' ? [['TTS', () => setClavView('tts')]] : [['—', () => {}]]),
      ...(typeof FREDONNE !== 'undefined' ? [['FREDONNE', () => setClavView('fred')]] : [['—', () => {}]]),
      ['OCT −', () => KEYS.oct(-1)],
      ['OCT +', () => KEYS.oct(1)],
      ['GAMME', () => { KEYS.KB.snap = KEYS.KB.snap ? 0 : 1; CTRL.saveSoon(); }],
      ['REC', () => CTRL.fire('arm:' + ST.sel)]
    ];
    // page RÉGLAGES : les 8 boutons deviennent les sections (AIDE sur appui long du 8e)
    const RF = [['SKIN', 'skin'], ['SYNCHRO', 'sync'], ['AUDIO', 'audio'], ['MIDI', 'midi'], ['PAGES', 'pages'], ['MÉM.', 'memoire'], ['MANETTES', 'manettes'], ['DÉV.', 'dev']];
    const p4rBtns = [];
    const syncRegBtns = () => { const s = ST.regSection || 'midi'; p4rBtns.forEach((b, k) => b.classList.toggle('on', RF[k][1] === s)); };
    const openReg = (s) => { if (typeof REG !== 'undefined' && REG.open) REG.open(s); ST.regSection = s; CTRL.saveSoon(); syncRegBtns(); };
    // page EFFETS : les 5 boutons de l'écran (STRAWBERRY, VANILLA, MOTEUR, HOLD, TOUT COUPER) passent sur T1–T5
    const FXF = [
      ['STRAW.', () => { ST.fxView = 'bars'; CTRL.fire('pfxpage:0'); }],
      ['VANILLA', () => { ST.fxView = 'bars'; CTRL.fire('pfxpage:1'); }],
      ['MOTEUR', () => { ST.fxView = ST.fxView === 'moteur' ? 'bars' : 'moteur'; ST.dirty = true; }],
      ['HOLD', () => CTRL.fire('pfxhold')],
      ['COUPER', () => CTRL.fire('pfxkill')]
    ];
    const p4fBtns = [];
    // SHIFT : la rangée devient les raccourcis de pages
    const PF = [
      ['MIX.', () => { ST.p4pads = 0; PAGES.go('mix'); }],
      ['ÉDIT.', () => { ST.p4pads = 0; PAGES.go('edit'); }],
      ['EFFETS', () => { ST.p4pads = 0; PAGES.go('fx'); }],
      ['CLAVIER', () => { ST.p4pads = 0; PAGES.go('clav'); }],
      ['MORPH.', () => { ST.p4pads = 0; PAGES.go('morph'); }],
      ['DJ', () => { ST.p4pads = 0; if (UI.screens && UI.screens.dj) UI.show('dj'); else UI.toast('DJ INDISPONIBLE'); }],
      ['RÉGL.', () => { ST.p4pads = 0; PAGES.go('reg'); }],
      ['PADS', () => { ST.p4pads = ST.p4pads ? 0 : 1; if (ST.p4pads && ST.tab !== 'pistes') UI.show('pistes'); CTRL.saveSoon(); }]
    ];
    const p4pBtns = [];
    for (let i = 0; i < 8; i++) {
      const tile = h('div', { class: 'p4-sel' + (i < modeB.length ? '' : ' vide') });
      tile.style.setProperty('--c', ROWC[i]);   // la couleur de la rangée i de la matrice
      if (i < modeB.length) { modeB[i].classList.add('in-sel'); tile.append(modeB[i]); }
      const cb = h('button', { class: 'cfunc', 'aria-label': CF[i][0] + ' (clavier)' }, CF[i][0]); if (CF[i][0] === '—') cb.style.display = 'none';
      press(cb, { tap: () => CF[i][1](cb) });
      p4cfBtns.push(cb);
      tile.append(cb);
      // page RÉGLAGES : les 8 boutons deviennent les sections de réglages
      const rb = h('button', { class: 'rfunc', 'aria-label': 'Réglages · ' + RF[i][1] }, RF[i][0]);
      press(rb, { tap: () => openReg(RF[i][1]), long: i === 7 ? () => openReg('aide') : undefined });
      p4rBtns.push(rb); tile.append(rb);
      // page EFFETS : T1–T5 = les 5 commandes d'effets
      const fb = h('button', { class: 'ffunc', 'aria-label': 'Effets · ' + (FXF[i] ? FXF[i][0] : '') }, FXF[i] ? FXF[i][0] : '');
      if (FXF[i]) press(fb, { tap: FXF[i][1] });
      p4fBtns.push(fb); tile.append(fb);
      // SHIFT : raccourcis de pages sur T1–T8
      const pb = h('button', { class: 'pfunc', 'aria-label': 'Page ' + (PF[i][0] || '') }, PF[i][0]);
      if (PF[i][0]) press(pb, { tap: PF[i][1] });
      p4pBtns.push(pb); tile.append(pb);
      sel8.append(tile);
    }
    // [PAD XY] 9e mode : son propre bouton dans la rangée du mode 4 PISTES (9 colonnes sur MIXEUR / ÉDITION,
    // caché sur les pages où la rangée sert à autre chose : CLAVIER, RÉGLAGES, EFFETS, SHIFT).
    {
      const tile = h('div', { class: 'p4-sel p4-sel-xy' });
      tile.style.setProperty('--c', GMCOL[8] || ROWC[0]);
      modeB[8].classList.add('in-sel'); tile.append(modeB[8]);
      sel8.append(tile); sel8.classList.add('neuf');
    }
    setClavView('accord'); syncRegBtns();
    el._syncFx = () => { const bars = (ST.fxView || 'bars') !== 'moteur'; p4fBtns.forEach((b, k) => { if (k < 3) b.classList.toggle('on', k === 2 ? !bars : (bars && (ST.pfxPage | 0) === k)); }); };
    el._syncShift = () => { if (p4pBtns[7]) p4pBtns[7].classList.toggle('on', !!ST.p4pads); };
    el._sel8 = sel8; el._syncReg = syncRegBtns;   // la rangée reste sous l'écran, au-dessus des tranches
    E = {
      el,
      reglagesSon,
      frame() {
        const kv = ETAT.kit.v[ST.sel];
        // [TRANCHE → MOTIF] la tranche « en main » ne survit ni au changement de piste, ni au choix d'un autre mode de matrice
        if (sliceArm && (sliceArm.i !== ST.sel || (ST.edGrid | 0) !== 0 || LY() !== 0 || !kv || kv.type !== 'sample' || (kv.p.tranches | 0) !== 1)) sliceArm = null;
        if (padArm && (padArm.i !== ST.sel || (ST.edGrid | 0) !== 0 || LY() !== 0 || !kv || kv.type !== 'sample' || (kv.p.tranches | 0) === 1 || (kv.p.map | 0) !== 1)) padArm = null;
        const s = [ST.sel, ST.page, ST.fxMode, kv.type, kv.algo, kv.p && kv.p.mode, kv.p && kv.p.lang,
          kv.p && kv.p.slice, ST.ech && ST.ech.bank, ST.ech && ST.ech.sel,
          UI.kitRev, ST.edGrid | 0, ST.edLay | 0, ST.seqPots ? 1 : 0, ST.stepLast | 0, ST.stepRow | 0, ST.projet].join('|');
        fx.classList.toggle('solid', GLOB()); tfx.classList.toggle('solid', ST.fxMode === 2);
        if (s !== sig) { sig = s; relabel(); }
        // en MODE 4 PISTES, molettes et pad XY sont tous deux à l'écran
        const br = ST.smc === 'branche', kxy = !!ST.knobXY && !p4on, kd = kxy ? 'none' : '', xd = ST.knobXY || p4on ? '' : 'none';
        knobs.forEach((c) => { c.setVpot(br); c.sync(); if (c.style.display !== kd) c.style.display = kd; });
        if (kaoss.style.display !== xd) { kaoss.style.display = xd; grid.classList.toggle('xy', kxy); xyB.classList.toggle('solid', !!ST.knobXY); }
        if (ST.knobXY || p4on) drawXY(performance.now());
        if (p4on) { p4frame(performance.now()); }
        fr++; if (!document.body.classList.contains('leger') || fr % 2) drawScope(performance.now());
        // [COULEUR D'ÉCRAN] le cadre de la matrice suit le thème : on la redessine dès que la couleur change
        if (seenEcran !== ST.ecran) { seenEcran = ST.ecran; patSig = ''; }
        drawEnv(); drawPat();
        // [PADS PAR PAGE] le sélecteur n'apparaît que quand la matrice sample à plat est affichée
        {
          const on = !p4on && !!(flatPadState() || flatSliceState());
          if (on !== matOn) { matOn = on; matCtl.classList.toggle('on', on); projT.style.display = on ? 'none' : ''; }
          const np = matPadsCount(), pages = matPadPages(np), pg = matPadPage(np), ms = np + '|' + pg;
          if (ms !== matSig) {
            matSig = ms;
            matPadBtns.forEach((b) => b.classList.toggle('on', (+b.textContent) === np));
            matPgT.textContent = (pg + 1) + '/' + pages;
            matPg.classList.toggle('hide', pages <= 1);
            matPgL.disabled = pg <= 0; matPgR.disabled = pg >= pages - 1;
          }
          // la piste suit la première case de la page de pads : DO2 (note 36) joue cette case
          if (on) { const bk = ST.sel + '|' + ms; if (bk !== matBankKey) { matBankKey = bk; matSyncBank(); } }
          else matBankKey = '';
        }
        if (!p4on && (!document.body.classList.contains('leger') || fr % 2 === 0)) drawCube(performance.now());   // [ÉCRAN 3D] cube + plan démasqué, dans l'écran gauche
        { const kv2 = ETAT.kit.v[ST.sel], G = TB.motif.get(ST.sel), sl = TB.bank.slot, pd = TB.bank.pending;
          const t = String(kv2.preset || kv2.style || TB.NAMES[ST.sel]).toUpperCase() + (ST.edLay ? ' · COUCHE ' + (ST.edLay + 1) : '') + ' · ' + Math.round(TB.S.bpm * 10) / 10 + ' BPM · PATTERN ' + (sl >= 0 ? sl + 1 : '–') + (pd >= 0 ? ' → ' + (pd + 1) : '') + ' · MÉM. ' + ((G.slot | 0) + 1) + (G.chainOn ? ' · CHAÎNE ' + (G.pos + 1) : '') + ' · SONG ' + TB.bank.list.filter((x) => x).length + '/64';
          if (info.textContent !== t) info.textContent = t; }
        // compteur de mesures : se remet à 1 au départ de la lecture, puis avance à chaque mesure (4 temps)
        { const on = !!TB.playing;
          if (!on) { if (measOn) { measOn = false; measBeats = 0; measNum = 1; } }
          else if (!measOn) { measOn = true; measBeats = 0; measNum = 1; measLastBeat = UI.beat || 0; }
          else if (UI.beat && UI.beat !== measLastBeat) {
            measLastBeat = UI.beat;
            if (measBeats > 0 && measBeats % 4 === 0) measNum++;
            measBeats++;
          }
          const mt = 'BAR ' + measNum; if (measT.textContent !== mt) measT.textContent = mt; }
      }
    };
    return el;
  }
  // ---------- choix des sons (styles, caractères, presets) DANS l'écran d'édition ----------
  // [ÉCRAN] plus de bulle ni de papier : le panneau remplace le contenu de la dalle, en haut ; toucher ✕ ou ÉDITION referme.
  function closeSons() {
    if (!sonsBox) return;
    sonsBox.classList.remove('on');
    if (sonsBox.parentNode) sonsBox.parentNode.classList.remove('sons');
    const ed = sonsBox.closest && sonsBox.closest('.edit'); if (ed) ed.classList.remove('sons');
    sonsI = -1;
  }
  // cut : couper les notes en cours (ouverture du panneau ou changement de piste) ; les redessins
  // qui suivent un choix (moteur, preset, banque) ne coupent PAS l'essai sonore lancé par l'appelant.
  function renderSons(i, cut) {
    if (!sonsBox) return;
    const kv = ETAT.kit.v[i], st = TB.styles(i);
    sonsI = i; sonsBox.textContent = '';
    if (cut) { try { if (typeof TB !== 'undefined' && TB.allOff) TB.allOff(); } catch (e) { /* rien */ } }
    UI.closePop();
    const x = h('button', { class: 'pop-x', 'aria-label': 'Fermer', title: 'Fermer' }, '✕');
    press(x, { tap: closeSons });
    const sousTitre = h('div', { class: 'pop-v' }, CTRL.presetName(i));
    sonsBox.append(x, h('div', { class: 'pop-t' }, 'SONS · T' + (i + 1) + ' ' + TB.NAMES[i]), sousTitre);
    // moteur de la piste (modules compris) et banques d'échantillons (ui-sons.js)
    // rouvrir sans perdre l'endroit où l'on était (listes de presets longues)
    const reopen = () => { const y = sonsBox.scrollTop; setTimeout(() => { if (sonsI !== i) return; renderSons(i); sonsBox.scrollTop = y; }, 30); };
    // [TTS] Text to speech : le panneau SONS accueille la vue TTS complète (langues, voix, clavier, écoute,
    // enregistrement) et la matrice des pads (4 banques × 16), chaque pad gardant sa phrase figée, sa langue et sa voix.
    if (kv.type === 'tts' && i >= 4 && typeof PAROLE !== 'undefined' && PAROLE.panneauSons) {
      const head = h('div', { class: 'sons-tts-head' });
      SONS.engineRow(head, i, reopen);
      if (st.styles.length) head.append(h('div', { class: 'pop-s' }, 'STYLE'), seg([{ n: 'TOUS', v: '' }].concat(st.styles.map((x) => ({ n: x.n.toUpperCase(), v: x.id }))), ST.styles[i] || '', (v) => { ST.styles[i] = v; CTRL.saveSoon(); }));
      sonsBox.append(head, PAROLE.panneauSons(i, { reopen, titre: sousTitre }));
      // les actions du son restent accessibles sous la matrice et la vue TTS
      const rowT = h('div', { class: 'pop-row' });
      rowT.append(pbtn('ENREGISTRER SON + MOTIF', () => { const s = ST.sel | 0; const nm = MEM.freeName ? MEM.freeName(s) : 'T' + (s + 1); if (MEM.saveSound(s, nm, true)) toast('SON + MOTIF ENREGISTRÉS : ' + nm + ' · T' + (s + 1)); }),
        pbtn('SON DANS LE STYLE', () => { CTRL.fire('rstyle:' + i); UI.kitRev++; reopen(); }),
        pbtn('TOUT ALÉATOIRE', () => { CTRL.fire('rfull:' + i); UI.kitRev++; }), pbtn('◀ PRESET', () => { CTRL.fire('preset:' + i + ':-1'); UI.kitRev++; }),
        pbtn('PRESET ▶', () => { CTRL.fire('preset:' + i + ':+1'); UI.kitRev++; }));
      sonsBox.append(rowT);
      sonsBox.classList.add('on');
      if (sonsBox.parentNode) sonsBox.parentNode.classList.add('sons');
      const ed = sonsBox.closest && sonsBox.closest('.edit'); if (ed) ed.classList.add('sons');
      sonsBox.scrollTop = 0;
      return;
    }
    // [SONS] deux colonnes : moteur + banque + styles à gauche, caractère + presets + actions à droite
    const cols = h('div', { class: 'sons-cols' }), colL = h('div', { class: 'sons-col' }), colR = h('div', { class: 'sons-col' });
    cols.append(colL, colR);
    sonsBox.append(cols);
    SONS.engineRow(colL, i, reopen); SONS.bankUI(colL, i, reopen);
    const formations = (typeof SMARTFORM !== 'undefined') ? SMARTFORM.liste().filter((f) => SMARTFORM.estPossible(i, f.id)) : [];
    const idsFormation = new Set(formations.map((f) => f.id));
    const styleCourant = ST.styles[i] || '';
    if (st.styles.length) colL.append(h('div', { class: 'pop-s' }, 'STYLE'), seg([{ n: 'TOUS', v: '' }].concat(st.styles.map((x) => ({ n: x.n.toUpperCase(), v: x.id }))), idsFormation.has(styleCourant) ? '' : styleCourant, (v) => { ST.styles[i] = v; CTRL.saveSoon(); }));
    // [STYLES INTELLIGENTS] formations son + motif de l'ÉDITION : le bouton SON DANS LE STYLE les génère
    if (formations.length) {
      colL.append(h('div', { class: 'pop-s' }, 'STYLES INTELLIGENTS · SON + MOTIF'),
        seg([{ n: 'AUCUN', v: '' }].concat(formations.map((f) => ({ n: f.n, v: f.id }))), idsFormation.has(styleCourant) ? styleCourant : '', (v) => { ST.styles[i] = v; CTRL.saveSoon(); }));
    }
    if (st.caracteres) {
      colR.append(h('div', { class: 'pop-s' }, 'CARACTÈRE'));
      colR.append(seg([{ n: 'LIBRE', v: '' }].concat(st.caracteres.map((x) => ({ n: x.n.toUpperCase(), v: x.id }))), ST.chars[i] || '', (v) => { ST.chars[i] = v; CTRL.saveSoon(); }));
    }
    const list = TB.preset.list(kv.type);
    if (list.length) {
      // le style du preset s'affiche à côté de PRESETS : c'est lui que reprend « SON DANS LE STYLE »
      const sl = st.styles.find((x) => x.id === kv.style), pTitle = 'PRESETS' + (sl ? ' · ' + sl.n.toUpperCase() : '');
      colR.append(h('div', { class: 'pop-s' }, pTitle));
      colR.append(seg(list.map((n) => ({ n, v: n })), kv.preset || '', (n) => {
        if (kv.type === 'voix') TB.preset.voix(i, n); else if (kv.type === 'animal') TB.preset.animal(i, n); else TB.preset.module(i, n);
        ST.styles[i] = kv.style || '';   // STYLE suit le preset choisi (sinon TOUS)
        TB.commit(); TB.save(); CTRL.saveSoon();
        CTRL.audition(i); UI.kitRev++; reopen();
      }));
    }
    // [SAMPLES] en mode ÉCHANTILLONS : arborescence du dossier TAMBOUR/SAMPLES + PRÉCOUTER (ui-sons.js)
    if (SONS.samplesUI && kv.type === 'sample') SONS.samplesUI(colR, i, reopen);
    // [SONS DnB] générateur de basses Drum & Bass (ui-sons.js) : sous-genre + GÉNÉRER, le preset
    // créé entre dans PRESETS (ci-dessus) et répond à PRESET ◀ ▶ (controle.js : TB.preset.list)
    if (SONS.dnbUI) SONS.dnbUI(colR, i, reopen);
    if (kv.type === 'voix' || kv.type === 'tts') {
      const inp = h('input', { class: 'txt', type: 'text', value: kv.p.text || '', placeholder: kv.type === 'tts' ? 'texte dit par la voix (PHRASE = TEXTE LIBRE)' : 'texte chanté (langue FR / EN US / ES / JA, paroles = TEXTE)', maxlength: 120 });
      inp.addEventListener('change', () => { TB.setParam(i, 'text', inp.value); TB.commit(); TB.save(); });
      colR.append(h('div', { class: 'pop-s' }, 'TEXTE'), inp);
    }
    const row = h('div', { class: 'pop-row' });
    // [PISTE] enregistrer d'un coup le son ET le motif de cette piste (rappelés ensemble depuis MÉMOIRE › SONS)
    colR.append(h('div', { class: 'pop-row' }, pbtn('ENREGISTRER SON + MOTIF', () => { const s = ST.sel | 0; const nm = MEM.freeName ? MEM.freeName(s) : 'T' + (s + 1); if (MEM.saveSound(s, nm, true)) toast('SON + MOTIF ENREGISTRÉS : ' + nm + ' · T' + (s + 1)); })));
    row.append(pbtn('SON DANS LE STYLE', () => { CTRL.fire('rstyle:' + i); UI.kitRev++; reopen(); }), pbtn('TOUT ALÉATOIRE', () => { CTRL.fire('rfull:' + i); UI.kitRev++; }),
      pbtn('◀ PRESET', () => { CTRL.fire('preset:' + i + ':-1'); UI.kitRev++; }), pbtn('PRESET ▶', () => { CTRL.fire('preset:' + i + ':+1'); UI.kitRev++; }));
    colR.append(row);
    sonsBox.classList.add('on');
    if (sonsBox.parentNode) sonsBox.parentNode.classList.add('sons');
    const ed = sonsBox.closest && sonsBox.closest('.edit'); if (ed) ed.classList.add('sons');
    sonsBox.scrollTop = 0;
  }
  function sounds(anchor, i) {
    if (!sonsBox) return;
    if (sonsBox.classList.contains('on') && sonsI === i) { closeSons(); return; }
    renderSons(i, true);
  }
  // [SONS ⇄ TRANCHES] le choix du son reste ouvert pendant qu'on change de piste (toucher une tranche, une touche EDIT,
  // le SMC…) : il se rouvre aussitôt sur la piste choisie, et « ENREGISTRER SON + MOTIF » enregistre cette piste-là.
  ETAT.abonner(() => {
    if (sonsBox && sonsBox.classList.contains('on') && sonsI !== (ST.sel | 0)) renderSons(ST.sel | 0, true);
  });

  // ---------- tranches ----------
  // touches de tranche à l'écran : exactement les boutons du SMC dans la page en cours (pages.js) ; appui long = MIDI learn de la cible
  function chanKey(b, row, i) {
    let B = null;
    const idOf = () => { const R = PAGES.rowDef(null, row); return R && R.id ? R.id(i) : null; };
    // une touche qui a un menu (page MORPHING) agit au relâché, pour que l'appui long ouvre le menu sans déclencher l'action
    press(b, {
      down: () => { B = PAGES.rowDef(null, row); if (B && B.down && !B.tap) B.down(i); CTRL.emit('state', 'btn'); },
      up: () => { if (B && B.up) B.up(i); B = null; },
      tap: () => { const R = PAGES.rowDef(null, row); if (R && R.tap) { R.tap(i); CTRL.emit('state', 'btn'); } },
      long: () => { const R = PAGES.rowDef(null, row); if (R && R.menu) R.menu(b, i); },
      id: idOf,
      tip: () => { const R = PAGES.rowDef(null, row); return R ? (row === 'SEL' ? '■' : row) + ' (bouton ' + (row === 'SEL' ? 'carré' : row) + ' de la tranche ' + (i + 1) + ' du SMC) · ' + R.t + ' · page ' + PAGES.name(PAGES.cur()) + (R.id ? '\nAppui long : APPRENDRE MIDI' : '') : null; }
    });
  }
  function keyView(k, row, i, pg) {
    const R = PAGES.rowDef(pg, row); k.setOn(!!(R && R.on && R.on(i)));
    // [SMC] les touches de tranche gardent les lettres du boîtier (M, S, R, ■), pas le libellé de la page
    k.setLabel(row === 'SEL' ? '■' : row); k.classList.remove('sm', 'xs');
  }
  // nom de la piste, en tête de l'écran de la tranche (le point s'allume à chaque coup) ; toucher = choisir la piste
  function oname(i) {
    const dot = h('i', { class: 'odot', style: '--c:' + COL[i] }), nm = h('span', { class: 'onm' }, 'T' + (i + 1) + ' ' + TB.NAMES[i]);
    const el = h('div', { class: 'oname' }, dot, nm); el._dot = dot;
    // le nom suit le moteur de la piste (TB.NAMES change avec TB.setType, une ambiance ou un son rappelé)
    el._sync = () => { const t = 'T' + (i + 1) + ' ' + TB.NAMES[i]; if (nm.textContent !== t) nm.textContent = t; };
    return el;
  }
  function stripEcran(i) {
    // [DÉMASQUAGE] la fente du fader montre le gain (−18 dB → presque sombre, 0 dB → moyen, +18 dB → vif) ;
    // sa couleur est celle de la matrice (COULEUR DE L'ÉCRAN), comme le VU-mètre : plus de teintes par fréquence.
    const dmqGainK = (g) => { const x = clamp((+g || 0) / 18, -1, 1); return x >= 0 ? 0.5 + 0.5 * x : 0.5 + 0.4 * x; };
    // fader rendu en 3D : platine peinte (fente traversante), lumière de la fente (démasquage), chapeau alu
    // [VUE MÈTRE] un VU-mètre est intégré dans la fente : barre qui monte du bas, dans la couleur de la matrice
    // (--vu-c = CTRL.amb(), la couleur de l'écran) ; la fente elle-même (--led) prend la même teinte.
    const led = h('div', { class: 'fled' }), spill = h('div', { class: 'fspill' });
    const vu = h('i', { class: 'fvu', 'aria-hidden': 'true' });
    const fimg = img('3d/fader-platine.webp', '', 'fplate'), cap = img('3d/fader-chapeau.webp', '', 'fcap'), gh = h('div', { class: 'fghost' });
    const fx0 = (ETAT.kit.v[i] && ETAT.kit.v[i].fx) || {};
    const matC = CTRL.amb();   // [COULEURS ÉCRANS] couleur de la matrice = couleur de l'écran, commune à tous les faders
    const fz = h('div', { class: 'fzone', role: 'slider', 'aria-label': 'Niveau T' + (i + 1), style: '--led:' + matC + ';--ledk:' + dmqGainK(+fx0.dmqg || 0).toFixed(2) + ';--vu-c:' + matC }, led, fimg, vu, spill, gh, cap);
    const fid = () => PAGES.faderId(PAGES.cur(), i);
    drag(fz, fid, { range: 108, axis: 'y' });
    const kE = key(30, 38, 'k_small', 'k_small_on', '■', { cls: 'smck' }), kM = key(30, 38, 'k_small', 'k_small_on', 'M', { cls: 'smck' }), kS = key(30, 38, 'k_small', 'k_small_on', 'S', { cls: 'smck' }), kR = key(30, 38, 'k_small', 'k_small_on', 'R', { cls: 'smck' });
    chanKey(kE, 'SEL', i); chanKey(kM, 'M', i); chanKey(kS, 'S', i); chanKey(kR, 'R', i);
    // [GRAPHE] le petit écran montre la forme d'onde de la piste et, en bas, la valeur de la molette de même rang
    // (les 8 potentiomètres du grand écran sont masqués) ; le nom reste sur les tranches SMC branchées
    const spark = h('canvas', { width: 244, height: 170, class: 'spark' });
    spark.style.color = 'var(--cube-ambre)';   // [COULEURS ÉCRANS] halo de la mini-onde : ambre réglable
    const plab = h('div', { class: 'slab' }), pgauge = h('div', { class: 'sgauge' }, h('i'), h('b')), pnum = h('div', { class: 'snum' });
    const sval = h('div', { class: 'sval' }, plab, pgauge, pnum);
    // [COULEURS ÉCRANS] jauge en vert, libellé et valeur en bleu : voir interface/colors.css (--cube-vert, --cube-bleu)
    const oled = h('div', { class: 'oled small2', role: 'button', 'aria-label': 'Choisir T' + (i + 1) }, spark, sval, h('div', { class: 'pix' }));
    // [PETIT GRAPH] toucher le graphique d'une tranche choisit la piste ET rend les 8 potentiomètres
    // aux paramètres du son de cette piste (même si les molettes étaient sur la matrice ou les effets).
    press(oled, { tap: () => { CTRL.fire('sel:' + i); if (E && E.reglagesSon) E.reglagesSon(true); } });
    // [MIXEUR] plus de bouton FILTRE sous les faders : la tranche s'arrête à la plaque du fader
    const el = h('div', { class: 'strip ecran' }, oled, h('div', { class: 'sfader' }, fz, h('div', { class: 'ksmc' }, kM, kS, kR, kE)));
    let last = '', lastVal = '', lastDmq = '', lastVu = '', sel = null, vuLvl = 0, wf = new Float32Array(128), grapheOn = true;
    const sx = spark.getContext('2d');
    // graph de la tranche : la forme d'onde réelle de la piste, comme dans le démasquage (couleur de la piste + numéro T1…T8)
    function drawMiniWave(lv01) {
      // [8 GRAPH PETITS ÉCRANS] interrupteur DÉVELOPPEUR : OFF = plus de TB.scope ni de tracé, on n'efface le canevas qu'une fois.
      const on = typeof DEV === 'undefined' || !DEV.petitsGraphs || DEV.petitsGraphs() !== false;
      if (!on) {
        if (grapheOn) { grapheOn = false; sx.clearRect(0, 0, spark.width, spark.height); }
        return;
      }
      grapheOn = true;
      const W = spark.width, H = spark.height, mid = H / 2;
      sx.clearRect(0, 0, W, H);
      let a = null; if (TB.ctx && TB.scope) { try { a = TB.scope(i, wf); } catch (e) { a = null; } }
      let pk = 0; if (a) for (let k = 0; k < a.length; k++) { const v = Math.abs(a[k]); if (v > pk) pk = v; }
      const x0 = 36, w = W - x0 - 4, live = !!a && pk > 0.0001 && lv01 > 0.02;
      // [COULEURS ÉCRANS] mini-onde en ambre, numéro T1…T8 en bleu (mêmes teintes que le cube et le grand écran)
      sx.save(); sx.strokeStyle = cubeC('ambre'); sx.fillStyle = cubeC('bleu'); sx.lineCap = 'round'; sx.lineJoin = 'round';
      sx.font = '600 20px "Share Tech Mono", monospace'; sx.textBaseline = 'middle'; sx.globalAlpha = 0.9;
      sx.fillText('T' + (i + 1), 4, mid);
      if (live) {
        const n = a.length, gain = 0.9 / Math.max(0.05, pk);
        sx.globalAlpha = 0.6 + lv01 * 0.4; sx.lineWidth = 2 + lv01 * 2.5;
        sx.beginPath();
        for (let k = 0; k < n; k++) {
          const x = x0 + (k / (n - 1)) * w, v = Math.max(-1, Math.min(1, a[k] * gain));
          const y = mid - v * H * 0.42 * (0.5 + lv01 * 0.5);
          if (k) sx.lineTo(x, y); else sx.moveTo(x, y);
        }
        sx.stroke();
      } else {
        sx.globalAlpha = 0.28; sx.lineWidth = 1.5; sx.beginPath(); sx.moveTo(x0, mid); sx.lineTo(x0 + w, mid); sx.stroke();
      }
      sx.restore();
    }
    return {
      el, i,
      frame(now) {
        const isSel = ST.sel === i; if (isSel !== sel) { sel = isSel; el.classList.toggle('sel', isSel); }
        const pg = PAGES.cur();
        keyView(kE, 'SEL', i, pg); keyView(kM, 'M', i, pg); keyView(kS, 'S', i, pg); keyView(kR, 'R', i, pg);
        el.classList.toggle('soloed-out', CTRL.anySolo() && !ST.solo[i]); el.classList.toggle('dort', !TB.pistes.ok(i));
        // [SMC ⇄ ÉCRAN] SOURCE UNIQUE : le petit écran montre exactement ce que la molette SMC de même rang
        // règle dans la PAGE EN COURS, via la même table que le routage MIDI (pages.js : vpotInfo) — la même
        // que celle lue par les molettes du SMC (midi.js : PAGES.vpot(PAGES.cur(), …)). Molettes et écrans ne
        // peuvent donc plus diverger, y compris en ÉDITION / CLAVIER (slot:n), MIXEUR (FILTRE, PANO…), EFFETS, etc.
        const pi = PAGES.vpotInfo(pg, i);
        if (pi) {
          if (plab.textContent !== pi.l) plab.textContent = pi.l;
          if (pnum.textContent !== pi.v) pnum.textContent = pi.v;
          const xv = clamp(pi.x).toFixed(3);
          if (xv !== lastVal) { lastVal = xv; sval.style.setProperty('--v', xv); }
          if (sval.style.display) sval.style.display = '';
        } else if (sval.style.display !== 'none') { sval.style.display = 'none'; lastVal = ''; }
        const f = fid(), x = CTRL.get01(f), g = MIDI.ghost(f), s = f + x.toFixed(4) + g;
        if (s !== last) {
          // course du chapeau : centre de y 30 (haut) à y 136 (bas), chapeau 40 px : 10 px de marge en haut et en bas dans la plaque
          last = s; cap.style.top = (24 + (1 - x) * 108).toFixed(1) + 'px';
          gh.style.display = g == null ? 'none' : 'block'; if (g != null) gh.style.top = (39 + (1 - g) * 108).toFixed(1) + 'px';
        }
        // [TEMPS RÉEL] le graphe suit la forme d'onde à chaque image, comme un oscilloscope
        const db = TB.ctx ? TB.level(i) : -120, lv01 = db > -90 ? Math.min(1, Math.pow(Math.pow(10, db / 20), 0.6) * 1.4) : 0;
        // [DÉMASQUAGE] la fente suit le GAIN (intensité) ; sa couleur reste celle de la matrice (couleur de l'écran)
        const fx = (ETAT.kit.v[i] && ETAT.kit.v[i].fx) || {}, gn = clamp(+fx.dmqg || 0, -18, 18);
        const morph = pg === 'morph', matNow = CTRL.amb();
        const ds = matNow + '|' + gn + '|' + (morph ? 'm' : '');
        if (ds !== lastDmq) {
          lastDmq = ds;
          fz.style.setProperty('--led', matNow);
          fz.style.setProperty('--ledk', dmqGainK(gn).toFixed(2));
          fz.style.setProperty('--vu-c', matNow);
        }
        // [VUE MÈTRE] VU-mètre de la piste dans la fente : −48 dB (éteint) → 0 dB (fente pleine), attaque rapide, retombée lente
        // [MORPHING] la fente reste entièrement éclairée (barre pleine) ; c'est le chapeau du fader qui repère la position
        // A → B ; la teinte reste celle de la matrice (couleur de l'écran).
        let vuCible;
        if (morph) { vuLvl = 1; vuCible = 1; }
        else {
          vuCible = db > -48 ? clamp((db + 48) / 48, 0, 1) : 0;
          vuLvl = vuCible > vuLvl ? vuLvl + (vuCible - vuLvl) * 0.55 : vuLvl + (vuCible - vuLvl) * 0.10;
          if (Math.abs(vuLvl - vuCible) < 0.002) vuLvl = vuCible;
        }
        const vus = vuLvl.toFixed(3);
        if (vus !== lastVu) { lastVu = vus; vu.style.setProperty('--vu', vus); }
        drawMiniWave(lv01);
      }
    };
  }
  // MACRO : une molette qui règle d'un coup un ou plusieurs réglages de la piste (chacun entre un minimum et un maximum).
  // Appui long : APPRENDRE MIDI (affecter un bouton du contrôleur) et ASSIGNER (choisir ce qu'elle règle).
  function macroKnob(i, k) {
    const id = 'mac:' + i + ':' + k, rot = h('div', { class: 'rotor' }, h('i')), kn = h('div', { class: 'k62 mk', role: 'slider', 'aria-label': 'Macro ' + (k + 1) + ' T' + (i + 1) }, img('knob.png', '', ''), rot);
    const lab = h('span', { class: 'mkl' }), val = h('span', { class: 'mkv' });
    drag(kn, () => id, { range: 150, menu: { more: (p) => MACRO.editor(p, i, k) } });
    const el = h('div', { class: 'mac' }, kn, lab, val); let last = '';
    return { el, frame() { const x = CTRL.get01(id), n = MACRO.name(i, k), s = x.toFixed(3) + n; if (s === last) return; last = s; rot.style.transform = 'rotate(' + (-135 + 270 * x).toFixed(1) + 'deg)'; lab.textContent = n; val.textContent = Math.round(x * 100) + ' %'; } };
  }
  function pad(label) {
    const off = img('pad_off.png', ''), warm = img('pad_warm.png', '', 'pw'), red = img('pad_red.png', '', 'pr');
    const el = h('button', { class: 'pad', 'aria-label': label }, off, warm, red, h('span', {}, label));
    el._st = ''; el.set = (s) => { if (s === el._st) return; el._st = s; el.classList.toggle('warm', s === 'warm'); el.classList.toggle('red', s === 'red'); };
    return el;
  }
  function stripBranche(i) {
    const on = oname(i);
    // voyants des 4 boutons de la tranche du SMC (M orange, S bleu, R rouge, ■ blanc), dans la page en cours
    const lamps = ['M', 'S', 'R', 'SEL'].map((r) => h('i', { class: 'olamp l' + r }));
    const l1 = h('div', { class: 'otx' }), l2 = h('div', { class: 'otx' }), l3 = h('div', { class: 'otx pre' });
    const oled = h('div', { class: 'oled big', role: 'button', 'aria-label': 'Choisir T' + (i + 1) }, on, h('div', { class: 'olamps' }, ...lamps), l1, l2, l3, h('div', { class: 'pix' }));
    press(oled, { tap: () => CTRL.fire('sel:' + i) });
    const pJ = pad('JOUER'), pS = pad('STYLE'), pA = pad('ALÉA'), pM = pad('MOTIF');
    const hitT = [0, 0, 0, 0];
    let held = false;
    press(pJ, { down: () => { held = true; CTRL.fire('trig:' + i); }, up: () => { held = false; CTRL.fire('trig:' + i, false); } });
    press(pS, { tap: () => { hitT[1] = performance.now(); CTRL.fire('rstyle:' + i); UI.kitRev++; }, long: () => sounds(pS, i) });
    press(pA, { tap: () => { hitT[2] = performance.now(); CTRL.fire('rfull:' + i); UI.kitRev++; } });
    press(pM, { tap: () => { hitT[3] = performance.now(); CTRL.fire('rpat:' + i); } });
    const tray = h('div', { class: 'tray' }, img('tray_paper.png', 'display:block;width:122px;height:120px'), pJ, pS, pA, pM);
    const macs = [0, 1, 2, 3].map((k) => macroKnob(i, k));
    const cB = key(58, 44, 'cap_blue', null, '◀', { cls: 'cap', icon: true, aria: 'Preset précédent' }), cT = key(58, 44, 'cap_teal', null, '▶', { cls: 'cap', icon: true, aria: 'Preset suivant' });
    press(cB, { tap: () => { CTRL.fire('preset:' + i + ':-1'); UI.kitRev++; } });
    press(cT, { tap: () => { CTRL.fire('preset:' + i + ':+1'); UI.kitRev++; } });
    const el = h('div', { class: 'strip branche' }, oled, tray,
      h('div', { class: 'pres' }, h('span', { class: 'kl' }, 'PRESET'), h('div', { class: 'k2' }, cB, cT)),
      h('div', { class: 'macs' }, ...macs.map((m) => m.el)));
    let last = '';
    return {
      el, i,
      frame(now) {
        on._dot.classList.toggle('hit', now - ST.flash[i] < 110); on._sync();
        for (const m of macs) m.frame();
        el.classList.toggle('sel', ST.sel === i);
        el.classList.toggle('soloed-out', CTRL.anySolo() && !ST.solo[i]);
        pJ.set(ST.arm[i] ? 'red' : held || now - ST.flash[i] < 130 ? 'warm' : '');
        pS.set(now - hitT[1] < 260 ? 'warm' : ''); pA.set(now - hitT[2] < 260 ? 'warm' : ''); pM.set(now - hitT[3] < 260 ? 'warm' : '');
        const pg = PAGES.cur(); lamps.forEach((el2, k) => { const R = PAGES.rowDef(pg, ['M', 'S', 'R', 'SEL'][k]); el2.classList.toggle('on', !!(R && R.on && R.on(i))); });
        // [SMC ⇄ ÉCRAN] la ligne de la molette montre ce que le V-pot de la tranche règle réellement dans la page en cours
        const fid = PAGES.faderId(pg, i), vi = PAGES.vpotInfo(pg, i), x = CTRL.get01(fid), g = MIDI.ghost(fid), pn = CTRL.presetName(i);
        const s = fid + x.toFixed(3) + g + (vi ? vi.l + '|' + vi.v : '') + pn + ST.userMute[i] + ST.solo[i];
        if (s !== last) {
          last = s;
          l1.textContent = (fid.startsWith('morph') ? 'MORPH ' + CTRL.text(fid) : 'NIV ' + Math.round(x * 100) + ' %') + (g != null ? ' ◂' + Math.round(g * 100) : '') + (ST.userMute[i] ? ' MUTE' : ST.solo[i] ? ' SOLO' : '');
          const sk = vi ? ({ FILTRE: 'FILT', 'ENVOI FX': 'ENV', NIVEAU: 'NIV' }[vi.l] || vi.l.slice(0, 6)) : '—';
          l2.textContent = vi ? sk + ' ' + vi.v : '—';
          l3.textContent = pn.length > 17 ? pn.slice(0, 16) + '…' : pn;
        }
      }
    };
  }

  // pistes masquées (RÉGLAGES › PAGES DU SMC › PISTES AFFICHÉES) : on les retire de la grille, leurs boutons restent dans l'état
  // [MODE 4 PISTES] seulement les 4 pistes de la banque (1–4 ou 5–8) ; [4 PISTES] quand des pistes ne tournent pas, seulement celles qui tournent
  let hideSig = '';
  function applyHide() {
    const p4 = typeof QUATRE !== 'undefined' && QUATRE.actif(), b = ST.p4b | 0, A = TB.pistes.actives, act = A.some((x) => !x);
    const H = act && (!p4 || A.filter(Boolean).length <= 4) ? A.map((x) => !x) : p4 ? S.map((_, i) => Math.floor(i / 4) !== b) : (ST.hideT || []), vis = S.filter((s, i) => !H[i]);
    const sig = (p4 ? 'p4' + b : '') + (act ? 'a' : '') + H.map((x) => (x ? 1 : 0)).join('') + S.length;
    if (sig === hideSig) return; hideSig = sig;
    S.forEach((s, i) => { s.el.style.display = H[i] ? 'none' : ''; s.el.classList.remove('nb'); });
    if (vis.length) vis[0].el.classList.add('nb');
    const cols = S[0] && S[0].el.parentNode; if (cols) cols.style.gridTemplateColumns = 'repeat(' + Math.max(1, vis.length) + ', minmax(0, 1fr))';
  }

  function build() {
    const edit = buildEdit();
    const title = h('span', { class: 'sec-t' });
    const cols = h('div', { class: 'cols' });
    const kbBas = h('div', { class: 'kb-bas' });
    const el = h('section', { class: 'scr pistes' }, edit, edit._sel8 || null, h('div', { class: 'bottom' }, cols, kbBas));
    let mode = null;
    function rebuild() {
      mode = ST.smc; cols.textContent = ''; S.length = 0; hideSig = '';
      for (let i = 0; i < 8; i++) { const s = mode === 'branche' ? stripBranche(i) : stripEcran(i); S.push(s); cols.append(s.el); }
      title.textContent = mode === 'branche' ? 'EXTENSION DU SMC BRANCHÉ · LES FADERS ET LES V-POTS SONT SUR LE BOÎTIER (V1–V8 = MOLETTES DE L’ÉCRAN)' : 'TRANCHES · LE SMC À L’ÉCRAN';
      el.classList.toggle('mode-branche', mode === 'branche');
    }
    rebuild();
    return {
      el,
      frame(now) {
        if (mode !== ST.smc) rebuild();
        edit.classList.toggle('grille-grande', ST.grille === 'grande'); edit.classList.toggle('sans-onde', ST.onde === 'non');
        const pg = PAGES.cur(); el.classList.toggle('pg-edit', pg === 'edit');
        if (edit._pg !== pg) { edit._pg = pg; if (edit._kb && edit._kb.stopAll) edit._kb.stopAll(); if (typeof UI !== 'undefined' && UI.screens && UI.screens.clavier && UI.screens.clavier.stopAll) UI.screens.clavier.stopAll(); } el.classList.toggle('pg-morph', pg === 'morph'); el.classList.toggle('pg-mix', pg === 'mix');
        el.classList.toggle('pg-clav', pg === 'clav');
        el.classList.toggle('pg-shift', !!ST.p4shift);
        // [PORTRAIT] page RÉGLAGES : l'écran réglages est monté DANS l'écran de la matrice
        el.classList.toggle('pg-reg', pg === 'reg');
        {
          const R = UI.screens && UI.screens.reglages, box = edit._regBox;
          if (R && box) {
            const p4act = typeof QUATRE !== 'undefined' && QUATRE.actif && QUATRE.actif();
            if (p4act && pg === 'reg') {
              if (R.el.parentNode !== box) { box.append(R.el); R.el.classList.add('p4-embed'); if (R.enter) R.enter(); }
              if (R.frame) R.frame(now);
              // la section réglages est réduite pour tenir ENTIÈRE dans l'écran (CRT), sans défilement
              const rb = R.el.querySelector('.rbody'), rs = R.el.querySelector('.rscreen');
              if (rb && rs) {
                rb.style.transform = ''; rb.style.width = ''; rs.scrollTop = 0;
                const sh = rb.scrollHeight, ch = rs.clientHeight;
                if (sh > ch + 2 && sh > 0 && ch > 0) {
                  const sc = Math.max(0.5, ch / sh);
                  rb.style.transformOrigin = 'top left'; rb.style.transform = 'scale(' + sc + ')'; rb.style.width = (100 / sc) + '%';
                }
              }
            } else if (R.el.parentNode === box) {
              const m = UI.screens.pistes && UI.screens.pistes.el ? UI.screens.pistes.el.parentNode : null;
              if (m) m.append(R.el); R.el.classList.remove('p4-embed');
            }
          }
        }
        if (pg === 'clav') { if (sonsBox && sonsBox.classList.contains('on')) closeSons(); if (edit._ton) edit._ton.sync(); if (edit._arp) edit._arp.sync(); if (edit._kb) edit._kb.sync(); if (typeof UI !== 'undefined' && UI.screens && UI.screens.clavier && UI.screens.clavier.frame && !document.documentElement.classList.contains('p4')) UI.screens.clavier.frame(now); if (edit._syncClav) edit._syncClav(); if (edit._fitClav) edit._fitClav(); }
        if (pg === 'reg' && edit._syncReg) edit._syncReg();
        if (pg === 'fx' && edit._syncFx) edit._syncFx();
        // [PORTRAIT] page EFFETS : l'écran effets (paysage) est monté dans l'écran de la matrice, réduit pour tenir
        el.classList.toggle('pg-fx', pg === 'fx');
        {
          const E2 = UI.screens && UI.screens.effets, box = edit._fxBox;
          if (E2 && box) {
            const p4act = typeof QUATRE !== 'undefined' && QUATRE.actif && QUATRE.actif();
            if (p4act && pg === 'fx') {
              if (E2.el.parentNode !== box) { box.append(E2.el); E2.el.classList.add('p4-embed-fx'); if (E2.enter) E2.enter(); }
              const W = 1180, H = 820, bw = box.clientWidth || 648, bh = box.clientHeight || 594;
              const s = Math.min(bw / W, bh / H);
              E2.el.style.position = 'absolute'; E2.el.style.width = W + 'px'; E2.el.style.height = H + 'px';
              E2.el.style.transformOrigin = 'top left'; E2.el.style.transform = 'scale(' + s + ')';
              E2.el.style.left = Math.max(0, (bw - W * s) / 2) + 'px'; E2.el.style.top = Math.max(0, (bh - H * s) / 2) + 'px';
              if (E2.frame) E2.frame(now);
            } else if (E2.el.parentNode === box) {
              const m = UI.screens.pistes && UI.screens.pistes.el ? UI.screens.pistes.el.parentNode : null;
              if (m) m.append(E2.el); E2.el.classList.remove('p4-embed-fx');
              E2.el.style.cssText = '';
            }
          }
        }
        // [PORTRAIT] PADS : le sampler est monté dans l'écran de la matrice, réduit pour tenir
        el.classList.toggle('pg-pads', !!ST.p4pads);
        {
          const S2 = UI.screens && UI.screens.sampler, box = edit._padsBox;
          if (S2 && box) {
            const p4act = typeof QUATRE !== 'undefined' && QUATRE.actif && QUATRE.actif();
            if (p4act && ST.p4pads) {
              if (S2.el.parentNode !== box) { box.append(S2.el); S2.el.classList.add('p4-embed-pads'); if (S2.enter) S2.enter(); }
              const W = 1180, H = 820, bw = box.clientWidth || 648, bh = box.clientHeight || 594;
              const sc = Math.min(bw / W, bh / H);
              S2.el.style.position = 'absolute'; S2.el.style.width = W + 'px'; S2.el.style.height = H + 'px';
              S2.el.style.transformOrigin = 'top left'; S2.el.style.transform = 'scale(' + sc + ')';
              S2.el.style.left = Math.max(0, (bw - W * sc) / 2) + 'px'; S2.el.style.top = Math.max(0, (bh - H * sc) / 2) + 'px';
              if (S2.frame) S2.frame(now);
            } else if (S2.el.parentNode === box) {
              const m = UI.screens.pistes && UI.screens.pistes.el ? UI.screens.pistes.el.parentNode : null;
              if (m) m.append(S2.el); S2.el.classList.remove('p4-embed-pads');
              S2.el.style.cssText = '';
            }
          }
        }
        if (edit._syncShift) edit._syncShift();
        E.frame(now); for (const s of S) s.frame(now);
        applyHide();
      },
      enter() { }
    };
  }
  return { build, sounds, p4: (on) => { if (E && E.el && E.el._p4) E.el._p4(on); hideSig = ''; } };
})();
