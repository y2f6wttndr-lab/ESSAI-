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
