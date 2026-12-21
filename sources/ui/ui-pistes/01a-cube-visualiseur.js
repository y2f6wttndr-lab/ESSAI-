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
