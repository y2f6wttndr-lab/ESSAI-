  // ---------- écran d'édition ----------
  function buildEdit() {
    const chip = h('button', { class: 'chip solid' }, 'ÉDITION');
    const pageL = h('button', { class: 'chip-a', 'aria-label': 'Page précédente' }, '◀'), pageR = h('button', { class: 'chip-a', 'aria-label': 'Page suivante' }, '▶');
    const pageT = h('span', { class: 'lcdt' }, 'PAGE 1 / 3');
    const pageCtl = h('div', { class: 'ed-pg' }, pageL, pageT, pageR);
    const fx = h('button', { class: 'chip', 'aria-label': 'Effets globaux (delay, réverb, master)' }, 'GLOBAL'), tfx = h('button', { class: 'chip', 'aria-label': 'Effets de la piste' }, 'FX');
    // une seule image : le son (calque du fond) et, par-dessus, la courbe de la page et ses poignées (calque du haut, transparent)
    const scope = h('canvas', { class: 'scope', width: 832, height: 432 });
    const envT = h('span', { class: 'chip ed-envt' }, 'ENVELOPPE');
    const env = h('canvas', { class: 'env', width: 832, height: 432 });
    // grille 8×8 : les 64 pas de la piste choisie
    const pat = h('canvas', { class: 'pat', width: 432, height: 432 });
    const GM = ['MOTIF', 'SEQ', 'MÉMOIRE', 'CHAÎNE', 'COUCHES', 'PATTERN', 'SONG', 'SMART KEY'];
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
    const GMCOL = ['#FFB13D', '#33C8D8', '#9B5CF0', '#46C35A', '#E85CB4', '#FF8A1E', '#3D7DFF', '#20D6A5'];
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
      ST.edGrid = k; ST.page = 0; if (k === 5 || k === 6 || k === 7) { ST.edLay = 0; patPage = 0; }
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
    // (pas aux effets), à la matrice MOTIF (SEQ, CHAÎNE et COUCHES prennent les molettes pour leurs propres pages),
    // page 1, et on referme la dalle SONS si elle était ouverte (c'est elle qui masquait les molettes).
    // [PETIT GRAPH] appelée avec force depuis le graphique d'une tranche : les 8 potentiomètres repassent
    // TOUJOURS aux paramètres du son de la piste choisie, même en MOTIF / SEQ / CHAÎNE ou en EFFETS.
    function reglagesSon(force) {
      closeSons();
      const i = ST.sel, gm = ST.edGrid | 0;
      // [MATRICE] en MOTIF (molettes séquence), SEQ et CHAÎNE, les potentiomètres gardent les réglages de la matrice :
      // cliquer sur le chip du son ne doit pas les rendre au son dans ces modes-là.
      if (force || (gm !== 0 && gm !== 1 && gm !== 3)) ST.seqPots = 0;   // [MOTIF] le chip du son rend les molettes au son (le bouton MOTIF les rend au séquenceur)
      ST.fxMode = 0;
      if (gm === 4) { ST.edGrid = 0; ST.edLay = 0; patPage = 0; }
      ST.page = 0;
      if (typeof PAGES !== 'undefined') PAGES.go('edit');
      patT.textContent = GM[ST.edGrid | 0] || 'MOTIF'; patSig = '';
      CTRL.emit('state', 'page'); relabel();
      toast(!force && gm === 0 && ST.seqPots ? 'RÉGLAGES DU SÉQUENCEUR · T' + (i + 1) : !force && gm === 1 ? 'RÉGLAGES SEQ · T' + (i + 1) : !force && gm === 3 ? 'RÉGLAGES CHAÎNE · T' + (i + 1) : 'RÉGLAGES DU SON · T' + (i + 1) + ' ' + TB.NAMES[i]);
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
    } });
    press(pageL, { tap: () => CTRL.fire('page:-1') });
    press(pageR, { tap: () => CTRL.fire('page:+1') });
    press(pageT, { tap: () => CTRL.fire('page:+1') });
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
