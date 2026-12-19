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
    // [MODE CUBE] réglage d'écart de la piste choisie (mêmes replis que le visualiseur), pour sa valeur en texte
    const cubeSpreadId = () => {
      for (const k of ['spread', 'img', 'pan']) { const id = 'p:' + ST.sel + ':' + k; if (CTRL.meta(id)) return id; }
      return null;
    };
    let cubeDrag = null, cubeTap = null, cubeSlice = null;
    const cubeInQuad = (x, y, q) => {
      if (!q) return false; let sign = 0;
      for (let k = 0; k < 4; k++) {
        const a = q[k], b = q[(k + 1) & 3], cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
        if (Math.abs(cr) > 1e-3) { const sg = cr > 0 ? 1 : -1; if (!sign) sign = sg; else if (sg !== sign) return false; }
      }
      return true;
    };
    cube.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      try { cube.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      // [TRANCHES 10 ms · ASSIGNATION] toucher une case de la matrice des tranches (à plat ou dans le cube)
      // choisit et joue cette tranche au lieu de régler le fader ; le reste du cube garde son geste.
      {
        const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
        const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky;
        const k = cubeSliceCellAt(lx, ly, cube.clientWidth, cube.clientHeight);
        if (k >= 0) {
          const i = ST.sel, nt = sliceMatrixHit(i, k, 0.9);
          cubeSlice = { id: e.pointerId, i, k, note: nt };
          return;
        }
      }
      const fid = cubeFader();
      cubeDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, fid, val: clamp(CTRL.get01(fid) || 0), moved: 0, t0: performance.now() };
    });
    cube.addEventListener('pointermove', (e) => {
      if (cubeSlice && e.pointerId === cubeSlice.id) {
        e.preventDefault(); e.stopPropagation();
        const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
        const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky;
        const k = cubeSliceCellAt(lx, ly, cube.clientWidth, cube.clientHeight);
        if (k >= 0 && k !== cubeSlice.k) {
          const g = cubeSlice, nt = sliceMatrixHit(g.i, k, 0.9);
          if (g.note != null) { try { TB.noteOff(g.i, g.note); } catch (x) { /* rien */ } }
          g.k = k; g.note = nt;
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
        if (g.note != null) { try { TB.noteOff(g.i, g.note); } catch (x) { /* rien */ } }
        if (e.type === 'pointerup') CTRL.gestureEnd();
        return;
      }
      if (!cubeDrag || e.pointerId !== cubeDrag.id) return;
      const d = cubeDrag; cubeDrag = null; CTRL.gestureEnd();
      if (e.type !== 'pointerup' || d.moved >= 8 || performance.now() - d.t0 > 400) return;
      const r = cube.getBoundingClientRect(), kx = r.width ? cube.clientWidth / r.width : 1, ky = r.height ? cube.clientHeight / r.height : 1;
      const lx = (e.clientX - r.left) * kx, ly = (e.clientY - r.top) * ky;
      if (!cubeInQuad(lx, ly, CUBE.q)) return;   // le double-tap ne compte que sur le graph
      const now = performance.now();
      if (cubeTap && now - cubeTap.t < 450 && Math.hypot(lx - cubeTap.x, ly - cubeTap.y) < 48) {
        cubeTap = null; CUBE.flat = CUBE.flat ? 0 : 1; CUBE.kickT = 0;   // sortie / retour du cube + rebond
      } else cubeTap = { t: now, x: lx, y: ly };
    };
    cube.addEventListener('pointerup', cubeUp); cube.addEventListener('pointercancel', cubeUp); cube.addEventListener('lostpointercapture', cubeUp);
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
      const spreadId = cubeSpreadId();
      CUBE.fv += (fvTarget - CUBE.fv) * ease;
      CUBE.z = (CUBE.fv - 0.5) * 1.9;   // fader 0 → près de la face arrière, 1 → près de la face avant
      CUBE.asp += ((1.25 + 0.9 * spread) - CUBE.asp) * ease;   // SPREAD élargit la fenêtre, sans changer son angle
      CUBE.scale += (0.96 * (0.18 + 0.82 * level) - CUBE.scale) * ease;   // demi-hauteur ; 0,96 au gain maximum = face du cube
      CUBE.rev += (rev - CUBE.rev) * ease;
      CUBE.damp += (damp - CUBE.damp) * ease;
      CUBE.glow += (live - CUBE.glow) * ease;
      CUBE.pulse += ((TB.playing ? 0.5 + 0.5 * Math.sin(beat * Math.PI * 4) : 0) - CUBE.pulse) * ease;
      const rv = CUBE.rev, dp = CUBE.damp, alpha = 0.9 - 0.62 * rv;
      const colA = cubeMix([0, 255, 255], [0, 0, 51], dp), colB = cubeMix([0, 102, 204], [0, 0, 26], dp);
      // [MODE CUBE] liste des réglages à droite du cube : mêmes valeurs que celles qui pilotent le visualiseur
      const listRows = [
        ['PROFONDEUR', CTRL.text(fid) || '—'],
        ['ÉCART', spreadId ? (CTRL.text(spreadId) || '—') : '—'],
        ['TAILLE', CTRL.text('lvl:' + ST.sel) || '—'],
        ['RÉVERB', CTRL.text('fx:rev.ret') || '—'],
        ['AMORT.', CTRL.text('fx:rev.damp') || '—']
      ];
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
      const V = [], ckw = Math.cos(kWob), skw = Math.sin(kWob), ckp = Math.cos(kWob * 0.6), skp = Math.sin(kWob * 0.6);
      for (let k = 0; k < 8; k++) {
        const x0 = (k & 1) ? 1 : -1, y0 = (k & 2) ? 1 : -1, z0 = (k & 4) ? 1 : -1;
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
      c.strokeStyle = 'rgba(190,248,255,' + (0.35 + 0.45 * alpha).toFixed(3) + ')'; c.lineWidth = 1.1; c.lineJoin = 'round'; path(q); c.stroke(); c.restore();
      // rappel du geste
      c.save(); c.textBaseline = 'top'; c.font = '9px "Share Tech Mono", monospace'; c.fillStyle = 'rgba(130,185,225,.40)';
      c.fillText(cf > 0.5 ? '2× TAP · RETOUR 3D' : 'GLISSER · FADER · 2× TAP 3D', 10, ch - 14);
      c.restore();
      // [TRANCHES 10 ms · DEUXIÈME MATRICE] double-tap sur le cube en piste ÉCHANTILLONS : le graphe (cube, plan,
      // ondes) laisse la place à la matrice 8 × 8 des tranches de 10 ms, à gauche de la matrice des pas.
      const fm = flatSliceState();
      if (fm) drawFlatSliceMatrix(c, fm, cw, ch, clamp(CUBE.f, 0, 1));
      // [MODE CUBE] paramètres en texte sur le même plan que la face, dans l'espace libre entre le graph et la matrice.
      // Le canevas des paramètres partage le repère du cube : la liste prend l'orientation du plan (q3), suit le zoom
      // avant (profondeur de la face) puis, avec le même ressort que la face (ef), elle se pose à plat entre les deux.
      {
        const gapW = pwc - cw;                 // espace libre entre la colonne gauche et la matrice
        if (gapW > 40) {
          const LW = 200, LH = 176;            // espace local de la liste (aspect fixe)
          const tw = Math.min(LW, gapW - 32), th = tw * (LH / LW);
          const gcx = cw + gapW * 0.5, gcy = clamp(cubeGapCy || ch * 0.5, th * 0.5 + 6, ch - th * 0.5 - 6);
          // cible 2D à plat : rectangle droit centré entre le graph et la matrice
          const t2 = [[gcx - tw / 2, gcy - th / 2], [gcx + tw / 2, gcy - th / 2], [gcx + tw / 2, gcy + th / 2], [gcx - tw / 2, gcy + th / 2]];
          // orientation du plan de la face (arêtes q3) et même zoom de profondeur qu'elle
          const ex = q3[1][0] - q3[0][0], ey = q3[1][1] - q3[0][1], fx = q3[3][0] - q3[0][0], fy = q3[3][1] - q3[0][1];
          const le = Math.hypot(ex, ey) || 1, lf = Math.hypot(fx, fy) || 1;
          const ux = ex / le, uy = ey / le, vx = fx / lf, vy = fy / lf;
          // la liste est collée à droite de la face, sur le même plan : elle se déplace et zoome avec elle.
          // Sa taille suit le zoom avant (profondeur), sans devenir illisible quand la face (SIZE) rétrécit.
          const zoom = CD / (CD - CUBE.z * cy * cp);
          const hh = th * zoom * 0.5, hw = tw * zoom * 0.5;
          const gl = Math.max(10, 0.12 * le);                   // petit écart entre le cube et la liste
          // bord droit du cube filaire (rebond compris) : la liste reste toujours à sa droite
          let cubeRight = -1e9; for (const p of V) if (p[0] > cubeRight) cubeRight = p[0];
          const c3x = (q3[0][0] + q3[1][0] + q3[2][0] + q3[3][0]) * 0.25, c3y = (q3[0][1] + q3[1][1] + q3[2][1] + q3[3][1]) * 0.25;
          // on avance sur l'axe horizontal du plan (u) jusqu'à dépasser le cube, puis on centre la liste
          const t0 = (cubeRight + gl - c3x) / (ux || 1);
          const lx = c3x + ux * (t0 + hw), ly = c3y + uy * (t0 + hw);
          const l3 = [
            [lx - ux * hw - vx * hh, ly - uy * hw - vy * hh],
            [lx + ux * hw - vx * hh, ly + uy * hw - vy * hh],
            [lx + ux * hw + vx * hh, ly + uy * hw + vy * hh],
            [lx - ux * hw + vx * hh, ly - uy * hw + vy * hh]
          ];
          const lp = l3.map((p, k) => [p[0] + (t2[k][0] - p[0]) * ef, p[1] + (t2[k][1] - p[1]) * ef]);
          // texte plaqué sur le plan : transformation affine des trois coins, puis découpe au plan
          pc.save();
          pc.beginPath(); lp.forEach((p, k) => (k ? pc.lineTo(p[0], p[1]) : pc.moveTo(p[0], p[1]))); pc.closePath(); pc.clip();
          const dx1 = lp[1][0] - lp[0][0], dy1 = lp[1][1] - lp[0][1], dx3 = lp[3][0] - lp[0][0], dy3 = lp[3][1] - lp[0][1];
          pc.transform(dx1 / LW, dy1 / LW, dx3 / LH, dy3 / LH, lp[0][0], lp[0][1]);
          pc.textBaseline = 'top'; pc.textAlign = 'left';
          pc.font = '10px "Share Tech Mono", monospace'; pc.fillStyle = 'rgba(130,185,225,.60)';
          pc.fillText('PARAMÈTRES', 12, 10);
          pc.strokeStyle = 'rgba(165,225,255,.18)'; pc.lineWidth = 1;
          pc.beginPath(); pc.moveTo(12, 26); pc.lineTo(LW - 12, 26); pc.stroke();
          pc.font = '13px "Share Tech Mono", monospace';
          listRows.forEach((r, k) => {
            const y = 36 + k * 25;
            pc.textAlign = 'left'; pc.fillStyle = 'rgba(130,185,225,.62)'; pc.fillText(r[0], 12, y);
            pc.textAlign = 'right'; pc.fillStyle = 'rgba(165,225,255,.95)'; pc.fillText(r[1], LW - 12, y);
          });
          pc.restore();
        }
      }
      const aria = String(Math.round(fvTarget * 100));
      if (CUBE.aria !== aria) { CUBE.aria = aria; vide.setAttribute('aria-valuenow', aria); }
    }
