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
