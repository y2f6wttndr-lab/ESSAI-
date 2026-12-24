/* TAMBOUR·5 — interface : écran DJ (bouton DJ de la barre du bas). Le moteur est dans sources/moteur/25-dj.js (TB.dj).
 * Formes d'onde à la Serato : les deux platines défilent sous une tête de lecture fixe (graves rouges, médiums verts, aigus bleus),
 *   grille des temps, hot cues numérotés, boucle en surbrillance ; sous chaque platine, le morceau entier (toucher = aller à cet endroit).
 * Chaque platine : CHARGER un morceau (MP3, WAV, AAC…), INTERNE (▶ CUE, pitch) ou VINYLE (la platine USB et son vinyle timecode),
 *   SYNC (la platine suit TAMBOUR), volume, et 8 pads : HOT CUE (toucher = poser, puis sauter ; appui long = effacer), BOUCLE (1/8 → 16 temps),
 *   ROLL (boucle tant que le pad est tenu, puis la lecture reprend comme si de rien n'était).
 *   Sources : MORCEAU, VINYLE (timecode d'un morceau chargé), THRU, TAMBOUR (graphe du live seul) et TAMBOUR VINYLE
 *   (le mix TAMBOUR est enregistré dans deux disques A/B à la longueur du motif ; A est lu et dessiné, B enregistre en arrière-plan).
 * Centre : TAMBOUR SUIT A / B (le séquenceur prend le tempo et les temps de la platine), écarts de tempo et de phase, crossfader
 *   (courbe réglable en continu, de DOUCE à SCRATCH, et inversion HAMSTER : les deux sont apprenables au MIDI ; le Mixfader s'y
 *   branche par LEARN), ENTRÉE (choix de l'entrée audio, calibrage du timecode).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const DJUI = (() => {
  'use strict';
  const { h, key, press, drag, pop, pbtn, seg, toast, clamp } = UI;
  const AB = 'AB', COLS = ['#E8343B', '#F28C28', '#F5D03B', '#46C35A', '#33C8D8', '#3F7CF0', '#9B5CF0', '#E85CB4'];
  const GM = [null, null];   // [GRILLE] ouverture de la bulle de grille de chaque platine (touche GRILLE ou action MIDI djgrid:k)
  // [GRILLE] mode d'édition direct sur la forme d'onde : premier point posé, puis glissé pour étirer la grille
  const GEDIT = [{ on: false, anchor: null }, { on: false, anchor: null }];
  // une bulle ouverte est fermée par le premier toucher hors d'elle (ui-base) : on retient son état AVANT ce toucher pour que
  // la touche GRILLE puisse servir à la refermer (sans ce cliché, le toucher fermerait la bulle puis la rouvrirait aussitôt)
  const POPG = [null, null], OUVG = [false, false];
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pointerdown', () => {
    for (let i = 0; i < 2; i++) OUVG[i] = !!(POPG[i] && POPG[i].isConnected);
  }, true);
  // 0 MORCEAU · 1 VINYLE (timecode d'un morceau chargé) · 2 THRU · 3 TAMBOUR EN DIRECT · 4 TAMBOUR VINYLE (le timecode pilote le live)
  const PMODES = ['HOT CUE', 'BOUCLE', 'ROLL', 'PATTERNS', 'CLAVIER', 'FX', 'COUCHES', 'SCRATCH'], SRCS = ['MORCEAU', 'VINYLE', 'THRU', 'TAMBOUR', 'TAMBOUR VINYLE'];
  const PREF = 'tambour5.dj.v1';
  // [VINYLE] app iPad : le timecode est lu par le module natif (entrée USB en stéréo, sans le traitement de la voix de WebKit)
  (() => {
    const NP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
    if (!TB.dj.on || !NP || !NP.tcStart || !NP.addListener || !TB.dj.useNative) return;   // [MODULE DJ] coupé : ni timecode ni platine USB
    try { NP.addListener('tc', (e) => TB.dj.ext(e)); NP.addListener('tcerr', (e) => TB.dj.extErr(e)); } catch (e) { return; }
    // [DVS · SORTIE] état de routage natif : entrée USB → sortie iPad ou SORTIE SUR LA PLATINE (relu à chaque changement)
    // [DVS · BRANCHEMENT] la détection USB et la question OUI / NON sont dans interface/dvs-branchement.js (DVSB).
    try { if (NP.audioRoute && NP.addListener) NP.addListener('audioRoute', (e) => routePrendre(e)); } catch (e) { /* rien */ }
    setTimeout(routeLire, 0);
    // ancienne app sans cette fonction : on retombe sur l'entrée de la page (fallback)
    const old = (e) => e && (e.code === 'UNIMPLEMENTED' || /not implemented|unimplemented|n.est pas implément/i.test(e.message || ''));
    TB.dj.useNative({
      start: (o) => NP.tcStart(o).then((r) => {
        // [DVS · TAMPON] journalise la valeur réellement accordée (ioBufferDuration) et la fréquence — même en vinyle.
        if (typeof DEV !== 'undefined' && DEV.note) { try { DEV.note('son', 'tampon vinyle demandé ' + (r.demandeMs != null ? (+r.demandeMs).toFixed(1) : '?') + ' ms · obtenu ' + (r.tamponMs != null ? (+r.tamponMs).toFixed(1) : '?') + ' ms (ioBufferDuration) · ' + Math.round(r.frequence || r.sr || 0) + ' Hz'); } catch (e) { /* rien */ } }
        ROUTE.t = 0; setTimeout(routeLire, 50); setTimeout(routeLire, 600);
        return { ok: true, label: r.input, ch: r.channels, tamponMs: r.tamponMs, frequence: r.frequence };
      }, (e) => ({ ok: false, err: (e && e.message) || String(e), fallback: old(e) })),
      stop: () => NP.tcStop().catch(() => {}),
      set: (o) => NP.tcSet(o).catch(() => {}),
    });
  })();
  // [DVS · BRANCHEMENT SIMPLE] platine USB branchée → « CONTRÔLEUR DVS RECONNU — VOULEZ-VOUS L’ACTIVER ? OUI / NON ».
  // Le module gère les deux mondes : module natif iPad (usbState/usb) et Chrome (navigator.mediaDevices).
  if (typeof DVSB !== 'undefined' && TB.dj.on) {
    const NPb = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
    DVSB.brancher(NPb && NPb.usbState && NPb.addListener ? NPb : null);
  }
  const prefs = (() => { try { return JSON.parse(STORE.lireTexte(PREF)) || {}; } catch (e) { return {}; } })();
  const savePrefs = () => { try { STORE.ecrireTexte(PREF, JSON.stringify(prefs)); } catch (e) { /* rien */ } };
  const fmtT = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
  const fr = (x, d) => x.toFixed(d).replace('.', ',');
  const lenTxt = (b) => (b < 1 ? '1/' + Math.round(1 / b) : String(b));

  // ---------- [DVS · SORTIE] routage natif : entrée USB, sortie iPad ou platine ----------
  // L'application ne doit JAMAIS rester muette sans explication : quand iOS laisse le son sur la platine, on affiche
  // « SORTIE SUR LA PLATINE » (bandeau du milieu + sous-titre de la platine + fenêtre ENTRÉE). Les toast() étant sans effet,
  // c'est ce texte persistant qui explique le silence.
  const ROUTE = { surPlatine: false, refuse: false, forcee: false, tamponMs: null, frequence: null, t: 0, lu: false };
  const NPnative = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
  function routePrendre(r) {
    if (!r) return;
    ROUTE.surPlatine = !!r.sortieSurPlatine; ROUTE.refuse = !!r.sortieIpadRefusee; ROUTE.forcee = !!r.sortieIpadForcee;
    if (r.tamponMs != null) ROUTE.tamponMs = +r.tamponMs; if (r.frequence != null) ROUTE.frequence = +r.frequence;
    ROUTE.lu = true; ROUTE.t = performance.now();
  }
  async function routeLire() { const NP = NPnative(); if (!NP || !NP.audioRoute) return; try { routePrendre(await NP.audioRoute()); } catch (e) { /* pas de module natif */ } }
  function routeTic() { const NP = NPnative(); if (!NP || !NP.audioRoute || !TB.dj.on) return; if (!ROUTE.t || performance.now() - ROUTE.t > 1200) { ROUTE.t = performance.now(); routeLire(); } }
  // phrase affichée à côté de l'état de la platine : SORTIE SUR LA PLATINE est écrit en toutes lettres
  function routeTexte() {
    if (!ROUTE.lu) return '';
    if (ROUTE.forcee) return ' · SORTIE IPAD FORCÉE';
    if (ROUTE.surPlatine) return ' · SORTIE SUR LA PLATINE';
    if (ROUTE.refuse) return ' · iOS REFUSE LA SORTIE IPAD';
    return '';
  }
  // bandeau visible au milieu de l'écran DJ quand le son sort par la platine
  function routeBandeau() {
    if (!ROUTE.lu) return '';
    // [DVS · SORTIE IPAD] repli : iPadOS n’a pas gardé le haut-parleur avec l’entrée USB (dvsSansHautParleur côté natif).
    if (ROUTE.refuse && ROUTE.surPlatine) return 'SORTIE SUR LA PLATINE · L’IPAD N’A PAS PU GARDER SON HAUT-PARLEUR AVEC L’ENTRÉE USB · BRANCHEZ DES ENCEINTES OU UN CASQUE SUR LA SORTIE DE LA PLATINE (OU CENTRE DE CONTRÔLE → TAMBOUR → SORTIE AUDIO → IPAD)';
    if (ROUTE.surPlatine) return 'SORTIE SUR LA PLATINE · iOS ENVOIE LE SON À LA PLATINE, PAS À L’IPAD · BRANCHEZ DES ENCEINTES SUR SA SORTIE (OU UNE INTERFACE AUDIO USB ENTRÉES + SORTIES)';
    if (ROUTE.forcee) return 'SORTIE IPAD FORCÉE · ENTRÉE USB TIMECODE CONSERVÉE';
    if (ROUTE.refuse) return 'SORTIE SUR LA PLATINE · BRANCHEZ DES ENCEINTES SUR SA SORTIE';
    return '';
  }

  // ---------- une platine : en-tête, source, transport, réglages, pads ----------
  // une molette : glisser = régler, MIDI learn quand le mode apprentissage est ouvert
  const knob = (id, lab) => {
    const rot = h('div', { class: 'rotor' }, h('i')), kn = h('div', { class: 'k62' }, UI.img('knob.png', '', ''), rot), v = h('span', { class: 'kv' });
    drag(kn, () => id, { range: 170 });
    const el = h('div', { class: 'kfil' }, kn, h('div', {}, h('span', { class: 'kl' }, lab), v));
    let last = ''; el.sync = () => { const x = CTRL.get01(id), t = CTRL.text(id); if (t + x === last) return; last = t + x; rot.style.transform = 'rotate(' + (-135 + 270 * x).toFixed(1) + 'deg)'; v.textContent = t; };
    return el;
  };
  function deck(k) {
    const D = () => TB.dj.deck(k);
    const file = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.aif,.aiff,.m4a,.aac,.flac,.ogg', style: 'display:none' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; file.value = ''; if (!f) return;
      toast('PLATINE ' + AB[k] + ' · ANALYSE DE « ' + f.name.toUpperCase() + ' »…');
      try { const r = await TB.dj.load(k, await f.arrayBuffer(), f.name.replace(/\.[^.]+$/, '')); toast('PLATINE ' + AB[k] + ' · ' + (r.bpm ? fr(r.bpm, 2) + ' BPM' : 'TEMPO NON TROUVÉ') + ' · ' + fmtT(r.dur)); }
      catch (e) { toast('LECTURE IMPOSSIBLE : FORMAT NON PRIS EN CHARGE PAR CET APPAREIL'); }
    });
    const nm = h('div', { class: 'dj-nm' }, 'PLATINE ' + AB[k] + ' · VIDE'), sub = h('div', { class: 'dj-sub' }, '');
    // [GRILLE] le nombre est le tempo RÉELLEMENT ENTENDU (interprétation ×2 / ½ comprise) ; la ligne dessous dit la confiance
    // de l'analyse (point vert / orange / rouge + « 82 % ») ou « BPM ? » quand le tempo reste inconnu
    const bpmN = h('span', { class: 'dj-bpmn' }, '—'), bpmDot = h('i', { class: 'dj-cdot' }), bpmPct = h('span', { class: 'dj-bpct' }, '');
    const bpm = h('div', { class: 'dj-bpm lcd' }, bpmN, h('span', { class: 'dj-bpms' }, bpmDot, bpmPct));
    const load = key(84, 40, 'k_sel', 'k_sel_on', 'CHARGER', { aria: 'Charger un morceau sur la platine ' + AB[k] });
    // CHARGER : au choix, un fichier ou une boucle enregistrée (MÉMOIRE › BOUCLES)
    press(load, { tap: () => pop(load, async (p) => {
      p.classList.add('wide');
      p.append(h('div', { class: 'pop-t' }, 'CHARGER SUR LA PLATINE ' + AB[k]), h('div', { class: 'pop-row' }, pbtn('UN FICHIER (MP3, WAV…)', () => { UI.closePop(); file.click(); })));
      // SONGS (MÉMOIRE › SONGS) : le projet est remplacé, la platine passe en TAMBOUR (pads = les 16 patterns)
      const sbox = h('div', { class: 'pop-row' }); p.append(h('div', { class: 'pop-s' }, 'SONGS (LE LIVE DE TAMBOUR SUR CETTE PLATINE)'), sbox);
      let SL = []; try { SL = await TB.lib.list('song'); } catch (e) { /* rien */ }
      if (!SL.length) sbox.append(h('div', { class: 'pop-v' }, 'Aucun song : MÉMOIRE › SONGS pour en enregistrer.'));
      SL.slice(0, 24).forEach((x) => sbox.append(pbtn(x.name + (x.bpm ? ' · ' + x.bpm : ''), async () => { UI.closePop();
        try { await TB.lib.load('song', x.name); UI.kitRev++; CTRL.syncFromPattern(); CTRL.emit('state', 'all'); TB.dj.src(k, 3); toast('PLATINE ' + AB[k] + ' · SONG ' + x.name + ' · PADS = SES 16 PATTERNS'); } catch (e) { toast('CHARGEMENT IMPOSSIBLE : ' + e.message); } })));
      const box = h('div', {}); p.append(h('div', { class: 'pop-s' }, 'BOUCLES ENREGISTRÉES'), box);
      let L = []; try { L = await TB.boucles.list(); } catch (e) { /* rien */ }
      if (!L.length) { box.append(h('div', { class: 'pop-v' }, 'Aucune boucle : MÉMOIRE › BOUCLES pour en enregistrer pendant la lecture.')); return; }
      const row = h('div', { class: 'pop-row' }); box.append(row);
      L.slice(0, 24).forEach((b) => row.append(pbtn(b.name, async () => { UI.closePop(); const r = await TB.boucles.toDeck(k, b.id); if (r) toast('PLATINE ' + AB[k] + ' · ' + b.name); })));
    }) });
    const srcBox = h('div', { class: 'dj-src' });
    // [MAÎTRE / ESCLAVE] transport de la platine : ▶, CUE, ⟲ et le bouton TIME STRETCH (hauteur conservée ou non).
    // Le SYNC est un seul bouton au milieu (A ou B) ; les platines n'ont plus leur propre touche SYNC.
    const play = key(52, 40, 'k_sel', 'k_sel_on', '▶', { icon: true, aria: 'Lecture / pause platine ' + AB[k] + ' : en SYNC, le départ est calé sur le maître' }),
      cue = key(52, 40, 'k_sel', 'k_sel_on', 'CUE', { aria: 'CUE platine ' + AB[k] + ' : en lecture, retour au point et pause ; à l’arrêt, poser le point ici (sans aimantation) ; appui long = poser aussi' }),
      hom = key(44, 40, 'k_sel', 'k_sel_on', '⟲', { icon: true, aria: 'Retour au début du morceau, platine ' + AB[k] }),
      stx = key(64, 40, 'k_sel', 'k_sel_on', 'STRETCH', { aria: 'TIME STRETCH : garder la hauteur quand le tempo change' });
    press(play, { tap: () => CTRL.fire('djplay:' + k), id: 'djplay:' + k });
    press(cue, { tap: () => CTRL.fire('djcue:' + k), long: () => CTRL.fire('djsetpoint:' + k), id: 'djcue:' + k });
    press(hom, { tap: () => CTRL.fire('djhome:' + k), id: 'djhome:' + k });
    press(stx, { tap: () => CTRL.fire('djsttoggle:' + k), id: 'djsttoggle:' + k });
    const kp = knob('dj:pitch:' + k, 'PITCH'), kv = knob('dj:vol:' + k, 'VOLUME');
    const modeBox = h('div', { class: 'dj-pm' });
    const pads = [], padBox = h('div', { class: 'dj-pads' }); let padConf = -1;
    for (let i = 0; i < 16; i++) {
      const b = h('button', { class: 'dj-pad', 'aria-label': 'Pad ' + (i + 1) + ' platine ' + AB[k] }, h('b', {}, String(i + 1)), h('span', {}, ''));
      // FX : toucher allume l'effet, glisser module son réglage (haut = fort) ; SCRATCH : toucher retient le disque, glisser le fait avancer/reculer
      b.addEventListener('pointermove', (e) => { if (!e.buttons) return; const r = b.getBoundingClientRect();
        if (D().pm === 5) { const x = clamp(1 - (e.clientY - r.top) / r.height), dy = x - TB.pfx.x[i]; if (dy) TB.dj.fxDrag(k, i, dy); }
        else if (D().pm === 7) { const v = clamp((e.clientX - (b._sx == null ? e.clientX : b._sx)) / r.width * 8, -4, 4); TB.dj.scratch(k, 1, v); } });
      // PATTERNS : toucher = lancer (au lâcher), appui long = enregistrer le pattern en cours ici (deux appuis longs si le pad est plein)
      press(b, { down: (e) => { b._long = false; b._sx = e.clientX; if (D().pm !== 3) CTRL.fire('djpad:' + k + ':' + i, true);
          if (D().pm === 5) { const r = b.getBoundingClientRect(), x = clamp(1 - (e.clientY - r.top) / r.height); TB.dj.fxDrag(k, i, x - TB.pfx.x[i]); } },
        up: () => { if (D().pm === 3) { if (!b._long) CTRL.fire('djpad:' + k + ':' + i, true); return; } CTRL.fire('djpad:' + k + ':' + i, false); }, id: 'djpad:' + k + ':' + i,
        long: () => { b._long = true;
          if (D().pm === 3) { const full = !!TB.bank.list[i]; if (full && padConf !== i && TB.bank.slot !== i) { padConf = i; toast('PATTERN ' + (i + 1) + ' PLEIN · APPUI LONG ENCORE POUR REMPLACER'); return; } padConf = -1; TB.bank.store(i); toast('PATTERN EN COURS → ' + (i + 1)); return; } if (D().pm === 0 && D().cues[i] != null) { TB.dj.cueClear(k, i); toast('HOT CUE ' + (i + 1) + ' EFFACÉ'); } } });
      pads.push(b); padBox.append(b);
    }
    // COUCHES : la matrice 8×8 (rangée = piste, colonne = couche, 1 = BASE) ; toucher = ON / OFF selon LANCEMENT ; FILL tenu = couches « FILL »
    const lays = [], layGrid = h('div', { class: 'dj-lay' }), fillK = key(70, 30, 'k_sel', 'k_sel_on', 'FILL', { aria: 'Tenir pour jouer les couches FILL' });
    press(fillK, { down: () => { TB.couches.fill(true); fillK.setOn(true); }, up: () => { TB.couches.fill(false); fillK.setOn(false); } });
    for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) { const b = h('button', { class: 'dj-lc', 'aria-label': 'Piste ' + (r + 1) + ' couche ' + (q + 1) }, q ? '' : 'T' + (r + 1)); b.style.setProperty('--c', COLS[r]);
      press(b, { tap: () => {
        if (ST.shift) {
          // [COUCHES] SHIFT + case : efface l'automation de cette case (les pas de la couche restent)
          if (ST.auLay && ST.auLay.i === r && ST.auLay.k === q) { ST.auLay = null; if (typeof AUTO !== 'undefined') AUTO.endRec(); }
          if (q === 0) { const T = TB.S.pat.t[r]; if (T) { delete T.au; T.auOn = 0; } }
          else { const L = TB.couches.get(r, q); if (L) delete L.au; }
          TB.save(); CTRL.emit('pattern', r); CTRL.emit('state', 'all'); CTRL.commitSoon(250);
          return;
        }
        TB.couches.toggle(r, q); TB.save();
      } }); lays.push(b); layGrid.append(b); }
    const layBox = h('div', { class: 'dj-layb' }, layGrid, fillK); layBox.style.display = 'none';
    // forme d'onde du morceau entier (dessinée une fois au chargement) : toucher = aller à cet endroit
    const ov = h('canvas', { class: 'dj-ov', width: 520, height: 26 }), ovx = ov.getContext('2d'); let ovImg = null, ovSig = '', ovGrid = null;
    // vue d'ensemble : un appui va à cet endroit, AIMANTÉ sur la grille (le glissé de la grande forme d'onde, lui, reste brut)
    ov.addEventListener('pointerdown', (e) => { const d = D(); if (!d.n) return; const r = ov.getBoundingClientRect(); TB.dj.seekQ(k, clamp((e.clientX - r.left) / r.width) * d.dur); });
    // BPM : saisie fine, TAP, flèches de calage ; l'avertissement apparaît quand le tempo n'a pas été trouvé.
    // Chaque touche porte un nom CTRL (règle 8) : press(...) avec id → MIDI learn, SMC et interface perso.
    const bv = h('span', { class: 'dj-bv' }, '—'), bwarn = h('span', { class: 'dj-bwarn' }, 'BPM NON TROUVÉ · TAP OU SAISIE');
    const ab = (t, id, lab) => { const b = h('button', { class: 'dj-bb', type: 'button', 'aria-label': lab || t }, t); press(b, { tap: () => CTRL.fire(id), id }); return b; };
    // ◀ retenir le disque, ▶ le pousser : la platine ralentit ou accélère tant qu'on garde le doigt dessus (action tenue)
    const nud = (t, s, lab) => { const id = 'djnudge:' + k + ':' + s, b = h('button', { class: 'dj-bb dj-nud', type: 'button', 'aria-label': lab }, t);
      press(b, { down: () => { b.classList.add('on'); CTRL.fire(id, true); }, up: () => { b.classList.remove('on'); CTRL.fire(id, false); }, id }); return b; };
    // [GRILLE] ½ / ×2 (l'alternative trouvée par l'analyse) et la bulle des réglages de grille, sur la ligne de la vue d'ensemble
    const altH = h('button', { class: 'dj-bb dj-altb', type: 'button', 'aria-label': 'Interpréter le morceau en demi-temps' }, '½');
    const altD = h('button', { class: 'dj-bb dj-altb', type: 'button', 'aria-label': 'Interpréter le morceau en double temps' }, '×2');
    const gridQ = h('i', { class: 'dj-gridq' }, 'Q1');
    const gridK = h('button', { class: 'dj-bb dj-gridb', type: 'button', 'aria-label': 'Grille : début de mesure, temps fort, quantisation' }, h('span', { class: 'dj-gridl' }, 'GRILLE'), gridQ);
    press(altH, { tap: () => CTRL.fire('djhalf:' + k), id: 'djhalf:' + k }); press(altD, { tap: () => CTRL.fire('djdouble:' + k), id: 'djdouble:' + k });
    press(gridK, { tap: () => CTRL.fire('djgrid:' + k), id: 'djgrid:' + k });
    altH.style.display = altD.style.display = 'none';   // montrés seulement quand l'analyse propose une alternative
    GM[k] = gridPopToggle;
    const ovRow = h('div', { class: 'dj-ovrow' }, ov, altH, altD, gridK);
    const bpmRow = h('div', { class: 'dj-bpmrow' }, ab('−.1', 'djbpm:' + k + ':-0.1'), ab('−.01', 'djbpm:' + k + ':-0.01'), bv,
      ab('+.01', 'djbpm:' + k + ':0.01'), ab('+.1', 'djbpm:' + k + ':0.1'), ab('TAP', 'djtap:' + k, 'TAP : le tempo au rythme des appuis'),
      nud('◀', -1, 'Retenir le disque (tenir)'), nud('▶', 1, 'Pousser le disque (tenir)'), bwarn);
    const el = h('div', { class: 'dj-deck kb-scr' }, h('div', { class: 'dj-hd' }, h('span', { class: 'dj-l' }, AB[k]), h('div', { class: 'dj-id' }, nm, sub), bpm, load), ovRow,
      h('div', { class: 'dj-ctl' }, play, cue, hom, stx, kp, kv), bpmRow, h('div', { class: 'dj-modes' }, srcBox, modeBox), padBox, layBox, file, h('div', { class: 'rglass' }));
    let sig = '';
    // [GRILLE] la grille de la vue d'ensemble (barres de mesure + marqueur de début) est dessinée à part et gardée en cache :
    // elle ne se refait que si la grille change (bpm, b0, temps fort, durée), pas à chaque image
    function bakeOvGrid(d) {
      if (!ovGrid) { ovGrid = document.createElement('canvas'); ovGrid.width = ov.width; ovGrid.height = ov.height; }
      const g = ovGrid.getContext('2d'), W0 = ovGrid.width, H0 = ovGrid.height;
      g.clearRect(0, 0, W0, H0);
      if (!(d.bpm > 0) || !(d.dur > 0)) return;
      const bt = 60 / d.bpm, mes = 4 * bt, pas = mes / d.dur * W0;
      if (pas >= 4) {   // barres de mesure, seulement si l'espacement les rend lisibles
        g.fillStyle = 'rgba(255,255,255,.3)';
        for (let m = Math.ceil(-d.b0 / mes); ; m++) {
          const t = d.b0 + m * mes; if (t > d.dur) break;
          if (t >= 0) g.fillRect(Math.round(t / d.dur * W0), 0, 2, H0);
        }
      }
      // marqueur de début : fanion orange à b0
      const xb = d.b0 / d.dur * W0;
      if (xb >= 0 && xb <= W0) {
        g.fillStyle = 'rgba(255,177,61,.6)'; g.fillRect(Math.round(xb), 0, 2, H0);
        g.fillStyle = '#FFB13D'; g.beginPath(); g.moveTo(xb, 0); g.lineTo(xb + 13, 5); g.lineTo(xb, 10); g.closePath(); g.fill();
      }
    }
    function drawOv(d) {
      const W = ov.width, H = ov.height, wf = d.wf; ovx.clearRect(0, 0, W, H);
      if (!wf) return;
      const img = ovx.createImageData(W, H), px = new Uint32Array(img.data.buffer);
      for (let x = 0; x < W; x++) {
        const b0 = Math.floor(x / W * wf.n), b1 = Math.max(b0 + 1, Math.floor((x + 1) / W * wf.n)); let a = 0, l = 0, m = 0, hh = 0;
        for (let b = b0; b < b1; b++) { if (wf.a[b] > a) a = wf.a[b]; l += wf.lo[b]; m += wf.mi[b]; hh += wf.hi[b]; }
        const mx = Math.max(l, m, hh, 1), c = (255 << 24) | (Math.round(hh / mx * 255) << 16) | (Math.round(m / mx * 220) << 8) | Math.round(l / mx * 255);
        const hgt = Math.round(a / 255 * (H - 2) / 2), cy = H >> 1;
        for (let y = cy - hgt; y <= cy + hgt; y++) px[y * W + x] = c;
      }
      ovImg = img;
      bakeOvGrid(d);
    }
    // [GRILLE] mode d'édition directe : pas de fenêtre. La touche allume/éteint le mode ; sur la forme d'onde on place
    // le premier point (b0) puis on glisse à gauche/droite pour étirer la grille (BPM). Nouvel appui sur GRILLE = sortie.
    function gridPopToggle() {
      const g = GEDIT[k];
      g.on = !g.on; g.anchor = null;
      toast(g.on ? 'PLATINE ' + AB[k] + ' · GRILLE : TOUCHEZ LA FORME D’ONDE POUR POSER LE PREMIER POINT, PUIS GLISSEZ POUR ÉTIRER'
        : 'PLATINE ' + AB[k] + ' · GRILLE : SORTIE');
      sig = '';
    }
    return {
      el,
      sync() {
        const d = D(), I = TB.dj.info(k), isM = TB.dj.followed === k;
        let s = [d.n, d.name, d.src, d.pm, d.sync, d.arm, d.cue, isM, TB.bank.slot, TB.bank.pending, TB.bank.list.map((x) => (x ? 1 : 0)).join(''), TB.pfx ? TB.pfx.on.join('') + '|' + TB.pfx.slot.join('') : '', TB.dj.kbTrack, Math.floor(performance.now() / 250) % 2, d.cues.map((c) => (c == null ? 0 : 1)).join(''), d.loop ? d.loop.i + ':' + (d.loop.roll ? 1 : 0) : -1, TB.dj.followed, d.stretch, d.scratch, GEDIT[k].on].join('|');
        // [FREEZE] la signature suit l'armement, la capture et les clips WAV (sélection haute / choix bas).
        s += '|' + (d.fz ? [d.fz.sel, d.fz.arm, d.fz.rec, d.fz.pick, d.fz.clips.map((x) => (x ? 1 : 0)).join('')].join(',') : '');
        if (s !== sig) {
          sig = s;
          nm.textContent = d.n ? d.name.toUpperCase() : 'PLATINE ' + AB[k] + ' · VIDE';
          srcBox.textContent = ''; srcBox.append(seg(SRCS, d.src, (v) => {
            TB.dj.src(k, v);
            if ((v === 1 || v === 2 || v === 4) && !TB.dj.inputOn) { toast(SRCS[v] + ' : OUVERTURE DE L’ENTRÉE USB…'); TB.dj.autoInput().then((r) => toast(r.ok ? 'ENTRÉE : ' + (r.label || 'PAR DÉFAUT').toUpperCase() + (r.ch === 1 ? ' · MONO : LE TIMECODE DEMANDE LA STÉRÉO' : '') : 'ENTRÉE REFUSÉE (' + r.err + ') · BRANCHEZ LA PLATINE EN USB ET AUTORISEZ LE MICRO')); }
            if (v === 3) toast('PLATINE ' + AB[k] + ' = TAMBOUR EN DIRECT · ▶ / CUE / ⟲ PILOTENT LE SÉQUENCEUR · LE CROSSFADER COUPE/MIXE LE TAMBOUR DE CE CÔTÉ · PADS = LES 16 PATTERNS');
            if (v === 4) toast('PLATINE ' + AB[k] + ' = TAMBOUR SUR LE VINYLE · ▶ POUR LANCER TAMBOUR · LE VINYLE FAIT AVANCER, RECULER OU ARRÊTER LE SON EN DIRECT · PADS = LES 16 PATTERNS');
          }));
          modeBox.textContent = '';
          // [FREEZE] en TAMBOUR (direct ou vinyle) : SHIFT + SCRATCH arme/désarme FREEZE (libellé clignotant à la place
          // de SCRATCH) ; un appui simple sur FREEZE armé déclenche la capture au début du song.
          const fzSrc = d.src === 3 || d.src === 4;
          const fzs = fzSrc ? (d.fz || null) : null;
          const mSeg = seg(PMODES, d.pm, (v) => {
            if (v === 7 && fzSrc) {
              if (ST.shift) { if (d.pm !== 7) TB.dj.padMode(k, 7); TB.dj.freeze.arm(k); sig = ''; return; }
              if (d.pm === 7 && fzs && fzs.arm) { TB.dj.freeze.start(k); sig = ''; return; }
            }
            CTRL.fire('djmode:' + k + ':' + v);
          });
          modeBox.append(mSeg);
          if (fzSrc && fzs && fzs.arm) { const fb = mSeg.lastChild; fb.textContent = 'FREEZE'; fb.style.color = '#FFB13D'; fb.style.animation = 'recblink .55s steps(2) infinite'; }
          if (d.pm === 4) modeBox.append(seg([...Array(8)].map((_, j) => ({ n: 'T' + (j + 1), v: j })), TB.dj.kbTrack, (v) => { TB.dj.setKbTrack(v); sig = ''; }));
          padBox.classList.toggle('p16', d.pm >= 3); padBox.style.display = d.pm === 6 ? 'none' : ''; layBox.style.display = d.pm === 6 ? '' : 'none';
          const L = TB.bank.list, cur = TB.bank.slot, pnd = TB.bank.pending, bl = Math.floor(performance.now() / 250) % 2, PN = TB.pfx ? [...Array(16)].map((_, i) => TB.pfx.name(i)) : [];
          pads.forEach((b, i) => {
            let t = '', on = false, col = '';
            b.style.display = i < 8 || d.pm >= 3 ? '' : 'none';
            if (d.pm === 3) { t = i === pnd ? 'ATTENTE' : L[i] ? 'PLEIN' : 'VIDE'; on = i === cur || (i === pnd && !!bl); col = L[i] ? COLS[i >> 1] : '#555'; b.style.opacity = L[i] || i === cur ? 1 : 0.55; }
            else if (d.pm === 4) { t = ''; on = false; col = '#46C35A'; b.style.opacity = 1; }
            else if (d.pm === 5) { t = PN[i] || ''; on = !!(TB.pfx && TB.pfx.on[i]); col = i < 8 ? '#E85CB4' : '#F5E6C8'; b.style.opacity = 1; }
            else if (d.pm === 0) { b.style.opacity = 1; t = d.cues[i] == null ? '' : fmtT(d.cues[i]); on = d.cues[i] != null; col = COLS[i]; }
            else if (d.pm === 1) { b.style.opacity = 1; t = lenTxt(TB.dj.LOOPS[i]); on = !!(d.loop && !d.loop.roll && d.loop.i === i); col = '#33C8D8'; }
            else if (d.pm === 7 && (d.src === 3 || d.src === 4) && d.fz) {
              const F = d.fz, bl2 = Math.floor(performance.now() / 250) % 2;
              if (i < 8) { t = 'T' + (i + 1); on = !!(F.sel & (1 << i)); col = COLS[i]; b.style.opacity = 1; }
              else { const j = i - 8, c = F.clips[j]; if (c) { t = 'T' + (j + 1); on = !!(F.pick & (1 << j)) && !!bl2; col = COLS[j]; b.style.opacity = 1; } else { t = '—'; on = false; col = '#555'; b.style.opacity = 0.45; } }
            }
            else if (d.pm === 7) { b.style.opacity = 1; t = 'SCR'; on = !!d.scratch; col = '#C9A227'; }
            else { b.style.opacity = 1; t = lenTxt(TB.dj.ROLLS[i]); on = !!(d.loop && d.loop.roll && d.loop.i === i); col = '#F28C28'; }
            b.lastChild.textContent = t; b.classList.toggle('on', on); b.style.setProperty('--c', col);
          });
          play.style.opacity = d.src && d.src < 3 ? 0.45 : 1; cue.style.opacity = d.src === 2 ? 0.45 : 1;
          if (d.src >= 2) { nm.textContent = d.src === 2 ? 'THRU · SON DE L’ENTRÉE (VRAI DISQUE)' : d.src === 4 ? 'TAMBOUR · VINYLE EN DIRECT' : 'TAMBOUR EN DIRECT'; }
        }
        // [GRILLE] la vue d'ensemble se redessine dès que la grille change (bpm, b0, temps fort, confiance), hors du bloc
        // ci-dessus : un décalage de temps fort doit se voir tout de suite, pas au prochain clignotement
        if (d.wf) { const os = [d.name, d.n, d.bpm, d.b0, d.bar, d.conf].join('|'); if (ovSig !== os) { ovSig = os; drawOv(d); } }
        play.setOn((!!d.play && d.src < 3) || !!(d.arm && Math.floor(performance.now() / 250) % 2) || (d.src >= 3 && !!TB.playing));
        stx.setOn(!!d.stretch);
        gridK.classList.toggle('on', !!GEDIT[k].on);
        cue.setOn(!!d.cueP);   // allumé seulement quand le point a été POSÉ (pas au chargement)
        if (d.pm === 6) { const A = TB.couches.all(), bl = Math.floor(performance.now() / 250) % 2;
          lays.forEach((b, j) => { const r = j >> 3, L = A[r][j & 7], q = j & 7, has = q === 0 || TB.couches.has(r, q), on = q === 0 ? !!(TB.S.pat.t[r] && TB.S.pat.t[r].auOn !== 0) : has && (L.at ? !!bl : !!L.want);
            if (b._s !== on + '' + has) { b._s = on + '' + has; b.classList.toggle('on', on); b.classList.toggle('has', has); } }); }
        // [GRILLE] BPM réellement entendu + confiance de l'analyse ; « BPM ? » et nombre grisé quand le tempo est inconnu.
        // [TAMBOUR] une platine en direct affiche le tempo du séquenceur, sans confiance à montrer : c'est lui qui joue.
        { const live3 = d.src >= 3, conf = I ? (I.conf || 0) : 0, bpmNow = I ? (I.bpm || 0) : 0, okBpm = live3 || (bpmNow > 0 && conf >= 0.2);
          const num = live3 ? fr(TB.S.bpm, 1) : okBpm ? fr(I.tempo > 0 ? I.tempo : bpmNow, 1) : 'BPM ?';
          if (bpmN.textContent !== num) bpmN.textContent = num;
          const cl = 'dj-bpm lcd' + (okBpm ? '' : ' unk'); if (bpm.className !== cl) bpm.className = cl;
          const pct = live3 ? (d.src === 4 ? 'TAMBOUR · VINYLE' : 'TAMBOUR · LIVE') : okBpm ? Math.round(conf * 100) + ' %' + (conf >= 0.7 ? ' ANALYSÉ' : '') : 'TEMPO ?';
          if (bpmPct.textContent !== pct) bpmPct.textContent = pct;
          const cd = 'dj-cdot ' + (live3 ? 'ok' : !okBpm ? 'off' : conf >= 0.7 ? 'ok' : conf >= 0.45 ? 'warn' : 'bad'); if (bpmDot.className !== cd) bpmDot.className = cd;
          // ½ / ×2 seulement quand l'analyse a trouvé une alternative (alt) et que la platine a un tempo
          const hasAlt = !!(d.alt && d.n && d.bpm > 0), disp = hasAlt ? '' : 'none';
          if (altH.style.display !== disp) { altH.style.display = disp; altD.style.display = disp; }
          // quantisation en cours, en clair sur la touche GRILLE (Q– = NON, Q1 = 1 temps, Q4 = 1 mesure…)
          const qi = TB.dj.QUANTS.indexOf(d.quant | 0), qTxt = ['Q–', 'Q1', 'Q4', 'Q8', 'Q16'][qi < 0 ? 0 : qi];
          if (gridQ.textContent !== qTxt) gridQ.textContent = qTxt;
        }
        // [MAÎTRE / ESCLAVE] l'état du transport passe avant la position : armé (le maître ne tourne pas encore), ou
        // maître/esclave, puis la source. En TAMBOUR : le graphe du live, sans un mot sur un routage qui ne change pas.
        let st;
        if (d.arm) st = 'ARMÉ · PART AU DÉPART DU MAÎTRE, CALÉ SUR SON TEMPS';
        else if (d.src === 3) {
          const F = d.fz;
          if (d.pm === 7 && F) st = F.rec ? 'FREEZE · CAPTURE ARMÉE · DÉPART AU DÉBUT DU SONG · PISTES ' + [...Array(8)].map((_, j) => ((F.mask >> j) & 1 ? 'T' + (j + 1) : '')).filter(Boolean).join(' ')
            : F.arm ? 'FREEZE ARMÉ · COCHE LES PISTES SUR LES PADS HAUT · APPUIE SUR FREEZE POUR ENREGISTRER · SHIFT+SCRATCH POUR SORTIR'
            : 'SCRATCH · TAMBOUR → PADS JOUÉS SUR LE ROUTAGE DE LA PLATINE A · SHIFT+SCRATCH = FREEZE';
          else st = 'TAMBOUR EN DIRECT · ' + Math.round(TB.S.bpm * 10) / 10 + ' BPM · PATTERN ' + (TB.bank.slot >= 0 ? TB.bank.slot + 1 : '–') + (TB.bank.pending >= 0 ? ' → ' + (TB.bank.pending + 1) : '') + ' · CROSSFADER SUR CE CÔTÉ';
        }
        else if (d.src === 4) {
          const F = d.fz;
          if (d.pm === 7 && F) st = F.rec ? 'FREEZE · CAPTURE ARMÉE · DÉPART AU DÉBUT DU SONG · PISTES ' + [...Array(8)].map((_, j) => ((F.mask >> j) & 1 ? 'T' + (j + 1) : '')).filter(Boolean).join(' ')
            : F.arm ? 'FREEZE ARMÉ · COCHE LES PISTES SUR LES PADS HAUT · APPUIE SUR FREEZE POUR ENREGISTRER · SHIFT+SCRATCH POUR SORTIR'
            : 'SCRATCH · PADS HAUT = PISTES À GRAVER · PADS BAS = CLIPS WAV · SHIFT+SCRATCH = FREEZE';
          else {
            // [DVS · AIGUILLE] sans timecode valide (aiguille levée / hors sillon) TAMBOUR VINYLE est muet : aucun repli direct.
            // Après verrouillage, un crossfader de l'autre côté coupe le vinyle → on le dit.
            const xg = typeof TB.dj.xfGain === 'function' ? TB.dj.xfGain(k) : 1;
            if (!d.tcLock) st = 'TAMBOUR SUR VINYLE · MUET · AIGUILLE HORS DU TIMECODE' + (TB.dj.inputOn ? ' · POSITIONNEZ L’AIGUILLE SUR LE TIMECODE' : (TB.dj.inputOpening ? ' · OUVERTURE DE L’ENTRÉE USB…' : ' · ENTRÉE FERMÉE · BRANCHEZ LA PLATINE EN USB')) + ' · PADS = LES 16 PATTERNS';
            else if (xg < 0.002) st = 'TAMBOUR SUR VINYLE · CROSSFADER DE L’AUTRE CÔTÉ : SON COUPÉ · RAMENEZ LE CROSSFADER DE CE CÔTÉ';
            else st = 'TAMBOUR SUR VINYLE · ' + (TB.playing ? 'SÉQUENCEUR EN MARCHE' : '▶ POUR LANCER TAMBOUR') + ' · VITESSE ' + fr((d.ss || 0) * 100, 1) + ' % · DISQUES A/B' + (d.v2 ? ' · GRAPHE SUR A' : '') + ' · PADS = LES 16 PATTERNS';
          }
        }
        else if (isM) st = 'MAÎTRE · COMMANDE LE DÉPART, L’ARRÊT ET LE TEMPO DES PLATINES EN SYNC';
        else if (d.src === 2) st = TB.dj.inputOn ? 'ENTRÉE BRANCHÉE · VOLUME ET CROSSFADER ACTIFS' : (TB.dj.inputOpening ? 'OUVERTURE DE L’ENTRÉE USB…' : 'ENTRÉE FERMÉE · BRANCHEZ LA PLATINE EN USB');
        else if (d.src === 1 && !TB.dj.inputOn) st = TB.dj.inputOpening ? 'OUVERTURE DE L’ENTRÉE USB…' : 'ENTRÉE FERMÉE · BRANCHEZ LA PLATINE EN USB';
        else if (I) st = (d.sync ? 'ESCLAVE DU MAÎTRE · ' : '') + fmtT(I.pos) + ' / ' + fmtT(I.dur) + ' · ' + (d.bpm ? fr(d.bpm, 2) + ' BPM' : 'TEMPO ?') + ' · ' + (d.src ? 'VIT. ' + fr(I.speed * 100, 1) + ' %' : 'PITCH ' + (d.pitch >= 0 ? '+' : '') + fr(d.pitch * 100, 1) + ' %');
        else st = 'CHARGER UN MORCEAU';
        st += routeTexte();   // [DVS · SORTIE] SORTIE SUR LA PLATINE / SORTIE IPAD FORCÉE, en clair dans chaque platine
        if (sub.textContent !== st) sub.textContent = st;
        kp.sync(); kv.sync();
        { const bd = D(); const bt2 = bd.bpm ? bd.bpm.toFixed(2) : '—'; if (bv.textContent !== bt2) bv.textContent = bt2; const wv2 = bd.n && !bd.bpm ? '' : 'none'; if (bwarn.style.display !== wv2) bwarn.style.display = wv2; }
        // position sur le morceau entier + grille (barres de mesure, marqueur de début) dessinée en cache
        if (ovImg) { ovx.putImageData(ovImg, 0, 0); if (ovGrid) ovx.drawImage(ovGrid, 0, 0); if (I) { const x = I.pos / I.dur * ov.width; ovx.fillStyle = '#fff'; ovx.fillRect(x - 1, 0, 2, ov.height); d.cues.forEach((c, i) => { if (c != null) { ovx.fillStyle = COLS[i]; ovx.fillRect(c / I.dur * ov.width, 0, 2, 7); } }); if (d.cue != null) { ovx.fillStyle = '#46C35A'; ovx.fillRect(d.cue / I.dur * ov.width - 1, 0, 3, ov.height); } } }
      }
    };
  }

  // ---------- formes d'onde qui défilent (les deux platines), tête de lecture au milieu ----------
  function waves() {
    const W = 1108, H = 250, LH = 118, cv = h('canvas', { class: 'dj-cv', width: W, height: H }), cx = cv.getContext('2d');
    const img = cx.createImageData(W, H), px = new Uint32Array(img.data.buffer);
    let zoom = 6;   // secondes visibles
    const geo = [null, null];   // position de chaque platine dans la grande forme d'onde (mise à jour à chaque dessin)
    let drag = null, gdrag = null, lblFont = '';
    // [TAMBOUR VINYLE · GRAPHE] fantôme prévu par le séquenceur (interface/ui-dj-vinyle.js).
    const ghost = () => DJVINYLE.ghost(TB);
    const police = () => lblFont || (lblFont = getComputedStyle(document.body).getPropertyValue('--lbl'));
    // [SYNC] échelle temporelle de la forme d'onde d'une platine esclave : même espacement des temps et même vitesse
    // de défilement que le maître. pps = pixels par seconde DU MORCEAU ; on le multiplie par bpm_platine / bpm_maître.
    const refBpm = () => { const f = TB.dj.followed; if (f >= 0) { const M = TB.dj.deck(f); if (M && M.bpm > 0) return M.bpm * (M.syncM || 1); } return TB.S.bpm > 0 ? TB.S.bpm : 120; };
    const ppsOf = (k) => { const d = TB.dj.deck(k), p = W / zoom; if (d && d.sync && d.bpm > 0) { const ref = refBpm(); if (ref > 0) return p * (d.bpm * (d.syncM || 1)) / ref; } return p; };
    const toT = (e) => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height, k = y < LH + 7 ? 0 : 1, g = geo[k]; return g && !g.live ? { k, x, t: g.t0 + x / g.pps, pos: g.I.pos, pps: g.pps } : null; };
    // toucher la grande forme d'onde : un APPUI va à cet endroit, aimanté sur la grille (seekQ) ; un GLISSÉ déplace la platine
    // comme un doigt sur le disque (seek brut, sans aimantation : le scratch doit rester libre)
    cv.addEventListener('pointerdown', (e) => { const p = toT(e); if (!p) return; e.preventDefault();
      const ge = GEDIT[p.k];
      if (ge.on) { const d = TB.dj.deck(p.k); if (!d || !d.n) return;
        if (ge.anchor == null) { ge.anchor = p.t; if (TB.dj.gridAnchor) TB.dj.gridAnchor(p.k, p.t); else TB.dj.seekQ(p.k, p.t); }
        gdrag = { k: p.k, t0: p.t, beat0: d.bpm > 0 ? 60 / d.bpm : 0.5, moved: false };
        try { cv.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
        return; }
      drag = { k: p.k, x0: p.x, pos0: p.pos, pps: p.pps, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } });
    cv.addEventListener('pointermove', (e) => {
      if (gdrag) { const p = toT(e); if (!p || p.k !== gdrag.k) return; const dt = p.t - gdrag.t0; if (Math.abs(dt) > 0.004) gdrag.moved = true;
        if (gdrag.moved) { const bt = clamp(gdrag.beat0 + dt, 60 / 250, 60 / 40); TB.dj.setBpm(gdrag.k, 60 / bt); } return; }
      if (!drag) return; const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, dx = x - drag.x0; if (Math.abs(dx) > 3) drag.moved = true; if (drag.moved) TB.dj.seek(drag.k, drag.pos0 - dx / drag.pps); });
    const endDrag = (e) => { if (gdrag) { gdrag = null; return; } if (!drag) return; if (!drag.moved && e.type === 'pointerup') { const p = toT(e); if (p) TB.dj.seekQ(p.k, p.t); } drag = null; };
    cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
    cv.addEventListener('wheel', (e) => { zoom = clamp(zoom * (e.deltaY > 0 ? 1.15 : 1 / 1.15), 2, 24); e.preventDefault(); }, { passive: false });
    function lane(k, y0) {
      const d = TB.dj.deck(k), I = TB.dj.info(k), cy = y0 + LH / 2, bg = 0xFF0E0A07;
      for (let y = y0; y < y0 + LH; y++) px.fill(bg, y * W, y * W + W);
      if (d.src === 4) return laneDisque(k, y0, cy);   // [TAMBOUR VINYLE] le disque A que la tête lit
      if (d.src >= 3) return laneLive(k, y0, cy);   // [TAMBOUR] le graphe du live : lecture seule, aucune interaction
      if (!d.wf || !I) return null;
      const wf = d.wf, bps = TB.dj.BPS, pps = ppsOf(k), t0 = I.pos - W / 2 / pps;
      for (let x = 0; x < W; x++) {
        const b = Math.floor((t0 + x / pps) * bps); if (b < 0 || b >= wf.n) continue;
        const l = wf.lo[b], m = wf.mi[b], hh = wf.hi[b], mx = Math.max(l, m, hh, 1), a = wf.a[b] / 255;
        const past = x < W / 2 ? 0.55 : 1, r = Math.round(l / mx * 255 * past), g = Math.round(m / mx * 210 * past), bl = Math.round(hh / mx * 255 * past);
        const c = (255 << 24) | (bl << 16) | (g << 8) | r, hg = Math.round(a * (LH / 2 - 4));
        for (let y = cy - hg; y <= cy + hg; y++) px[y * W + x] = c;
      }
      return { d, I, pps, t0, cy, y0 };
    }
    const disquePos = (d) => DJVINYLE.disquePos(TB, d);
    // Le disque que la tête lit : crêtes en boucle (passé à gauche, suite à droite), son réellement enregistré dans A.
    function laneDisque(k, y0, cy) {
      const d = TB.dj.deck(k), G = d.vgraph, pps = W / zoom, hpos = disquePos(d), sr = TB.ctx ? TB.ctx.sampleRate : 48000;
      const loopSec = d.vlong > 0 ? d.vlong / sr : 0;
      if (G && d.vlong > 0 && G.ver === d.vver && hpos != null) {
        const pk = G.pk || 1e-6, cols = G.cols;
        for (let x = 0; x < W; x++) {
          let ph = hpos + ((x - W / 2) / pps) / loopSec; ph -= Math.floor(ph);
          let c = Math.floor(ph * cols); if (c < 0) c = 0; else if (c >= cols) c = cols - 1;
          const l = G.lo[c], m = G.mi[c], hh = G.hi[c], mx = Math.max(l, m, hh);
          if (!(mx > 0)) continue;
          const past = x < W / 2 ? 0.55 : 1, r = Math.round(l / mx * 255 * past), g = Math.round(m / mx * 210 * past), bl = Math.round(hh / mx * 255 * past);
          const col = (255 << 24) | (bl << 16) | (g << 8) | r, hg = Math.round(Math.min(1, mx / pk) * (LH / 2 - 4));
          for (let y = cy - hg; y <= cy + hg; y++) px[y * W + x] = col;
        }
      }
      return { d, I: null, pps, t0: 0, cy, y0, live: 2, disque: 1, hpos, loopSec };
    }
    // Grille et fantôme du disque : les frappes prévues, à droite de la tête, dans la couleur de leur piste.
    function marksDisque(L, k) {
      if (!L) return;
      const { y0, hpos, loopSec, pps } = L, d = TB.dj.deck(k);
      if (loopSec > 0 && hpos != null) {
        const hits = ghost().hits, pxPerLoop = loopSec * pps;
        for (const h of hits) {
          let ph = h.ph - hpos; if (ph < 0) ph += 1;
          let x = W / 2 + ph * pxPerLoop; if (x < W / 2 - 1 || x > W + 3) continue;
          for (let n = 0; x < W + 3; n++, x += pxPerLoop) {
            if (x < W / 2 - 1) continue;
            cx.save(); cx.globalAlpha = n ? 0.2 : 0.42; cx.fillStyle = COLS[h.i];
            cx.fillRect(x - 1, y0 + 5, 2, LH - 10);
            cx.globalAlpha = n ? 0.35 : 0.85; cx.fillRect(x - 3, y0 + 5 + (h.i % 4) * 4, 6, 3);
            cx.restore();
          }
        }
      }
      cx.fillStyle = 'rgba(232,52,59,.85)'; cx.fillRect(8, y0 + 6, 48, 12);
      cx.fillStyle = '#fff'; cx.font = '800 9px ' + police(); cx.fillText('VINYLE', 12, y0 + 15);
      cx.fillStyle = CTRL.rgba('.9'); cx.font = '800 13px ' + police();
      const sec = d.vlong > 0 ? d.vlong / (TB.ctx ? TB.ctx.sampleRate : 48000) : 0, sp = Math.round((d.vsp || 0) * 100);
      cx.fillText(AB[k] + ' · TAMBOUR VINYLE · DISQUE A · BOUCLE ' + sec.toFixed(2).replace('.', ',') + ' S · VITESSE ' + sp + ' % · FANTÔME = PAS PRÉVUS', 8, y0 + LH - 12);
    }
    // [TAMBOUR] forme d'onde du LIVE : les mêmes colonnes que les morceaux (graves rouges, médiums verts, aigus bleus),
    // défilées sous la tête de lecture. Elle vient de l'analyseur de la sortie master (TB.dj.live) : le son de TAMBOUR n'est
    // ni atténué, ni réacheminé par la platine — on ne fait QUE le regarder. La grille est celle du séquenceur.
    function laneLive(k, y0, cy) {
      const L = TB.dj.live ? TB.dj.live() : null, pps = W / zoom, t0 = L ? L.t - W / 2 / pps : 0;
      if (L && L.k > -1e8) for (let x = 0; x < W; x++) {
        const c = Math.round((t0 + x / pps) * L.bps); if (c > L.k || c <= L.k - L.n) continue;
        const ix = ((c % L.n) + L.n) % L.n, l = L.lo[ix], m = L.mi[ix], hh = L.hi[ix], mx = Math.max(l, m, hh, 1), a = L.a[ix] / 255;
        const past = x < W / 2 ? 0.55 : 1, r = Math.round(l / mx * 255 * past), g = Math.round(m / mx * 210 * past), bl = Math.round(hh / mx * 255 * past);
        const col = (255 << 24) | (bl << 16) | (g << 8) | r, hg = Math.round(a * (LH / 2 - 4));
        for (let y = cy - hg; y <= cy + hg; y++) px[y * W + x] = col;
      }
      return { d: TB.dj.deck(k), I: null, pps, t0, cy, y0, live: 1 };
    }
    // grille du séquenceur sur la forme d'onde du live : temps, débuts de mesure, numéros de mesure
    function marksLive(L, k) {
      const { pps, y0 } = L, now = TB.transport && TB.transport.beat ? TB.transport.beat() : null;
      const bt = TB.S.bpm > 0 ? 60 / TB.S.bpm : 0;
      if (bt > 0 && now != null) {
        const sp = W / 2 / pps / bt, n0 = Math.ceil(now - sp) - 1, n1 = Math.floor(now + sp) + 1;
        for (let n = n0; n <= n1; n++) {
          const x = W / 2 + (n - now) * bt * pps; if (x < -2 || x > W + 2) continue;
          const pos = ((n % 4) + 4) % 4;
          if (pos === 0) { cx.fillStyle = 'rgba(255,255,255,.55)'; cx.fillRect(x, y0, 2, LH); }
          else if (pos === 2) { cx.fillStyle = 'rgba(255,255,255,.34)'; cx.fillRect(x, y0, 1, 16); cx.fillRect(x, y0 + LH - 16, 1, 16); }
          else { cx.fillStyle = 'rgba(255,255,255,.2)'; cx.fillRect(x, y0, 1, 8); cx.fillRect(x, y0 + LH - 8, 1, 8); }
        }
        if (4 * bt * pps >= 34) {
          cx.font = '700 10px ' + police(); cx.fillStyle = 'rgba(255,236,200,.78)';
          const m0 = Math.floor((now - sp) / 4) - 1, m1 = Math.ceil((now + sp) / 4) + 1;
          for (let m = m0; m <= m1; m++) {
            const x = W / 2 + (4 * m - now) * bt * pps; if (x < 30 || x > W - 8) continue;
            cx.strokeStyle = 'rgba(0,0,0,.85)'; cx.lineWidth = 3; cx.strokeText('M' + (m + 1), x + 4, y0 + 25);
            cx.fillText('M' + (m + 1), x + 4, y0 + 25);
          }
        }
      }
      // badge LIVE + libellé : on dit clairement que c'est le graphe du TAMBOUR, pas une source audio de la platine
      cx.fillStyle = 'rgba(232,52,59,.85)'; cx.fillRect(8, y0 + 6, 34, 12);
      cx.fillStyle = '#fff'; cx.font = '800 9px ' + police(); cx.fillText('LIVE', 13, y0 + 15);
      cx.fillStyle = CTRL.rgba('.9'); cx.font = '800 13px ' + police();
      { const tv = TB.dj.deck(k).src === 4, sp = tv ? Math.round((TB.dj.deck(k).ss || 0) * 100) : 88;
        cx.fillText(AB[k] + ' · ' + (tv ? 'TAMBOUR VINYLE · VITESSE ' + sp + ' % · LE VINYLE PILOTE LE SON' : 'TAMBOUR EN DIRECT · ' + Math.round(TB.S.bpm * 10) / 10 + ' BPM · LE SON NE PASSE PAS PAR LA PLATINE'), 8, y0 + LH - 12); }
    }
    function marks(L, k) {
      if (!L) return;
      const { d, pps, t0, y0 } = L, X = (t) => (t - t0) * pps;
      // [GRILLE] mode édition : ligne du premier point (ou tête de lecture avant le premier toucher) et consigne
      { const ge = GEDIT[k];
        if (ge.on) {
          const ta = ge.anchor != null ? ge.anchor : (L.I ? L.I.pos : d.b0), xa = X(ta);
          if (xa > -30 && xa < W + 30) {
            cx.fillStyle = 'rgba(255,214,0,.95)'; cx.fillRect(xa - 1, y0, 3, LH);
            cx.fillStyle = 'rgba(0,0,0,.78)'; cx.fillRect(xa + 5, y0 + 4, 190, 18);
            cx.fillStyle = '#FFD600'; cx.font = '800 11px ' + police();
            cx.fillText(ge.anchor != null ? 'GRILLE · 1ER POINT · GLISSEZ POUR ÉTIRER' : 'GRILLE · TOUCHEZ POUR POSER LE 1ER POINT', xa + 8, y0 + 17);
          }
        }
      }
      // [GRILLE] temps, temps forts, débuts de mesure et numéros de mesure : l'origine est b0 et le temps fort de la mesure
      // vaut b0 + (bar + 4k) × durée d'un temps — plus de « n % 4 » codé en dur (le temps fort se décale, la grille suit).
      const bt = d.bpm > 0 ? 60 / d.bpm : 0;
      if (bt > 0) {
        const bar = (d.bar | 0) || 0, n0 = Math.ceil((t0 - d.b0) / bt) - 1, n1 = Math.floor((t0 + W / pps - d.b0) / bt) + 1;
        for (let n = n0; n <= n1; n++) {
          const x = X(d.b0 + n * bt); if (x < -2 || x > W + 2) continue;
          const pos = ((n - bar) % 4 + 4) % 4;
          if (pos === 0) { cx.fillStyle = 'rgba(255,255,255,.55)'; cx.fillRect(x, y0, 2, LH); }                     // début de mesure
          else if (pos === 2) { cx.fillStyle = 'rgba(255,255,255,.34)'; cx.fillRect(x, y0, 1, 16); cx.fillRect(x, y0 + LH - 16, 1, 16); }   // temps fort (temps 3)
          else { cx.fillStyle = 'rgba(255,255,255,.2)'; cx.fillRect(x, y0, 1, 8); cx.fillRect(x, y0 + LH - 8, 1, 8); }   // temps
        }
        // numéros de mesure (M1, M2…) là où la place le permet
        if (4 * bt * pps >= 34) {
          cx.font = '700 10px ' + police(); cx.fillStyle = 'rgba(255,236,200,.78)';
          const m0 = Math.floor(((t0 - d.b0) / bt - bar) / 4), m1 = Math.ceil(((t0 + W / pps - d.b0) / bt - bar) / 4);
          for (let m = m0; m <= m1; m++) {
            if (m < 0) continue;   // avant le marqueur de début : pas de numéro
            const x = X(d.b0 + (bar + 4 * m) * bt); if (x < 30 || x > W - 8) continue;
            cx.strokeStyle = 'rgba(0,0,0,.85)'; cx.lineWidth = 3; cx.strokeText('M' + (m + 1), x + 4, y0 + 25);
            cx.fillText('M' + (m + 1), x + 4, y0 + 25);
          }
        }
        // marqueur de début : ligne + fanion triangulaire à b0
        const xb = X(d.b0);
        if (xb >= -10 && xb <= W + 10) {
          cx.fillStyle = 'rgba(255,177,61,.5)'; cx.fillRect(xb, y0, 2, LH);
          cx.fillStyle = '#FFB13D'; cx.beginPath(); cx.moveTo(xb, y0); cx.lineTo(xb + 11, y0 + 5); cx.lineTo(xb, y0 + 10); cx.closePath(); cx.fill();
        }
      }
      if (d.loop) { cx.fillStyle = d.loop.roll ? 'rgba(242,140,40,.22)' : 'rgba(51,200,216,.2)'; const a = X(d.loop.a), b = X(d.loop.b); cx.fillRect(a, y0, b - a, LH); cx.fillStyle = d.loop.roll ? '#F28C28' : '#33C8D8'; cx.fillRect(a, y0, 2, LH); cx.fillRect(b - 2, y0, 2, LH); }
      // [CUE] le POINT DE RETOUR (touche CUE) : un fanion vert sur la forme d'onde — il était mémorisé mais invisible
      if (d.cue != null) { const x = X(d.cue); if (x >= -20 && x <= W + 20) {
        cx.fillStyle = '#46C35A'; cx.fillRect(x, y0, 2, LH); cx.fillRect(x - 14, y0, 14, 13);
        cx.fillStyle = '#0e0a07'; cx.font = '800 11px ' + police(); cx.fillText('C', x - 11, y0 + 11); } }
      d.cues.forEach((c, i) => { if (c == null) return; const x = X(c); if (x < -20 || x > W + 20) return; cx.fillStyle = COLS[i]; cx.fillRect(x, y0, 2, LH); cx.fillRect(x, y0, 16, 14); cx.fillStyle = '#111'; cx.font = '700 11px ' + police(); cx.fillText(String(i + 1), x + 4, y0 + 11); });
      cx.fillStyle = CTRL.rgba('.9'); cx.font = '800 13px ' + police(); cx.fillText(AB[k] + (d.n ? ' · ' + d.name.toUpperCase().slice(0, 48) : ' · CHARGER UN MORCEAU'), 8, y0 + LH - 12);
    }
    return {
      el: cv, sig: '',
      draw() {
        // la signature comprend la grille (bpm, b0, temps fort, confiance) : elle se redessine quand la grille change,
        // et pas à chaque image quand rien ne bouge (la position, elle, suffit quand ça joue). Une platine en TAMBOUR suit
        // la dernière colonne écrite dans l'anneau du live : elle défile donc toute seule, que le morceau joue ou non.
        const gh = ghost();
        const s = [0, 1].map((k) => { const d = TB.dj.deck(k), I = TB.dj.info(k);
          const lv = d.src === 4 ? [d.vver, d.vgraph ? d.vgraph.maj : 0, d.vlong, d.vr, d.vsp, d.vt, d.vmain].join(':') : d.src === 3 && TB.dj.live ? TB.dj.live().k : -1;
          return [I ? I.pos.toFixed(3) : '-', d.n, d.src, d.name, d.cue, d.cues.join(), d.loop ? d.loop.a + ':' + d.loop.b : '', d.bpm, d.b0, d.bar, d.conf, lv, GEDIT[k].on, GEDIT[k].anchor, d.sync, d.syncM, ppsOf(k).toFixed(4)].join('|'); }).join('|') + zoom + '|' + gh.key;
        if (s === this.sig) return; this.sig = s;
        const A = lane(0, 0), B = lane(1, LH + 14);
        geo[0] = A; geo[1] = B;
        for (let y = LH; y < LH + 14; y++) px.fill(0xFF050403, y * W, y * W + W);
        cx.putImageData(img, 0, 0);
        if (A && A.disque) marksDisque(A, 0); else if (A && A.live) marksLive(A, 0); else marks(A, 0);
        if (B && B.disque) marksDisque(B, 1); else if (B && B.live) marksLive(B, 1); else marks(B, 1);
        cx.fillStyle = '#fff'; cx.fillRect(W / 2 - 1, 0, 2, H); cx.fillStyle = 'rgba(255,60,40,.9)'; cx.fillRect(W / 2 - 1, 0, 2, 6); cx.fillRect(W / 2 - 1, H - 6, 2, 6);
      }
    };
  }

  // ---------- entrée audio et timecode ----------
  function inputPop(anchor) {
    pop(anchor, (p) => {
      p.classList.add('wide');
      const body = h('div', {}), live = h('div', { class: 'pop-s dj-live' }, ''), routeEl = h('div', { class: 'pop-s' }, '');
      // [DVS · CALIBRATION GRAPHIQUE] cible / fréquence mesurée / vitesse corrigée : le calage f0 se lit sur la courbe.
      const calCv = h('canvas', { class: 'dvs-graph', width: 1024, height: 460, role: 'img', 'aria-label': 'Courbe de calibration DVS : cible 1,000×, fréquence mesurée et vitesse corrigée' });
      calCv.style.cssText = 'display:block;width:100%;max-width:512px;height:auto;margin:6px 0 2px;border-radius:4px;background:#06141c;';
      const calNote = h('div', { class: 'pop-s' }, 'GRAPHE DVS · CIBLE 1,000× / MESURÉE Hz/1000 / CORRIGÉE Hz/f0 · LE CALAGE f0 RAMÈNE tc SUR 1,000× POUR QUE LE VINYLE NE RATTRAPE PAS LA SÉQUENCE.');
      const calHist = []; let calF0 = TB.dj.f0;
      p.append(h('div', { class: 'pop-t' }, 'ENTRÉE · VINYLE TIMECODE'), live, calNote, calCv, routeEl, body);
      // app iPad : la route choisie par iOS (d'où vient l'entrée, où part la sortie), relue en direct
      const NP = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
      let rT = 0;
      const route = async () => { if (!NP || !NP.audioRoute) return; try { const r = await NP.audioRoute(), nm2 = (l) => (l && l.length ? l.map((x) => x.name + ' (' + String(x.type || '').replace(/^AVAudioSessionPort/, '') + ')').join(', ') : '—').toUpperCase();
        routePrendre(r);
        const so = r.sortieIpadForcee ? ' · SORTIE IPAD FORCÉE (ENTRÉE USB TIMECODE CONSERVÉE)' : r.sortieSurPlatine ? ' · SORTIE SUR LA PLATINE : iOS N’ENVOIE PAS LE SON À L’IPAD — BRANCHEZ DES ENCEINTES SUR SA SORTIE (OU UNE INTERFACE AUDIO USB)' : r.sortieIpadRefusee ? ' · iOS REFUSE LA SORTIE IPAD : BRANCHEZ DES ENCEINTES SUR LA SORTIE DE LA PLATINE' : (TB.dj.inputNative ? ' · VINYLE : ENTRÉE USB TIMECODE → SORTIE CASQUE / HAUT-PARLEUR DE L’IPAD' : '');
        const nonUsb = r.entreeUsbActive === false && TB.dj.inputNative ? ' · ENTRÉE TIMECODE NON USB (' + nm2(r.inputs) + ') : LE MICRO NE DOIT PAS PILOTER LE VINYLE' : '';
        routeEl.textContent = 'iOS · ENTRÉE ' + nm2(r.inputs) + ' · SORTIE ' + nm2(r.outputs) + so + nonUsb
          + (r.tamponMs != null ? ' · TAMPON ACCORDÉ ' + (+r.tamponMs).toFixed(1).replace('.', ',') + ' MS @ ' + Math.round(r.frequence || 0) + ' HZ' : ''); } catch (e) { /* module natif absent */ } };
      const draw = async () => {
        body.textContent = '';
        const devs = await TB.dj.devices();
        const sel = h('select', { class: 'mem-in' }, h('option', { value: '' }, 'AUTOMATIQUE (PLATINE USB EN PRIORITÉ)'), ...devs.map((d) => h('option', { value: d.id }, d.label)));
        sel.value = prefs.dev && devs.some((d) => d.id === prefs.dev) ? prefs.dev : '';
        const go = async () => { prefs.dev = sel.value; savePrefs(); const r = await TB.dj.input(sel.value || 'auto'); toast(r.ok ? 'ENTRÉE BRANCHÉE' + (r.label ? ' : ' + r.label.toUpperCase() : '') + (r.ch === 1 ? ' · MONO : LE TIMECODE DEMANDE LES DEUX CANAUX (STÉRÉO)' : '') : 'ENTRÉE REFUSÉE (' + r.err + ')'); draw(); };
        body.append(h('div', { class: 'pop-row' }, sel, pbtn(TB.dj.inputOn ? 'REBRANCHER' : 'BRANCHER', go), TB.dj.inputOn ? pbtn('DÉBRANCHER', async () => {
          // [TIMECODE PAR MIDI] débrancher coupe aussi la réception réseau, sinon l'entrée restait « ouverte » sans source locale.
          if (typeof DJMIDI !== 'undefined' && TB.dj.netExt) DJMIDI.setRecu(false);
          await TB.dj.input(false); draw();
        }) : ''),
          h('div', { class: 'pop-s' }, TB.dj.inputOn ? 'EN COURS : ' + (TB.dj.inputLabel || 'ENTRÉE PAR DÉFAUT').toUpperCase() + ' · ' + (TB.dj.inputCh || '?') + ' CANAUX' : 'AUCUNE ENTRÉE OUVERTE'),
          h('div', { class: 'pop-s' }, 'TIMECODE : PORTEUSE ' + Math.round(TB.dj.f0) + ' HZ · SENS ' + (TB.dj.dir > 0 ? 'NORMAL' : 'INVERSÉ')),
          h('div', { class: 'pop-row' },
            pbtn('CALIBRER (VINYLE À 33 TOURS, PITCH À 0, 2 S)', () => { if (!TB.dj.inputOn) { toast('BRANCHEZ D’ABORD L’ENTRÉE'); return; } TB.dj.calibrate(0); toast('CALIBRAGE… LAISSEZ TOURNER LE VINYLE'); setTimeout(() => { prefs.f0 = TB.dj.f0; prefs.dir = TB.dj.dir; savePrefs(); draw(); }, 1800); }),
            pbtn('SERATO 1 KHZ', () => { TB.dj.carrier(1000); prefs.f0 = 1000; savePrefs(); draw(); }), pbtn('TRAKTOR 2 KHZ', () => { TB.dj.carrier(2000); prefs.f0 = 2000; savePrefs(); draw(); }),
            pbtn('INVERSER LE SENS', () => { TB.dj.carrier(0, -TB.dj.dir); prefs.dir = TB.dj.dir; savePrefs(); draw(); })),
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'DÉMARRAGE INSTANTANÉ'),
            seg(['OUI', 'NON'], TB.dj.instant ? 0 : 1, (v) => { TB.dj.setInstant(v === 0); prefs.inst = v === 0 ? 1 : 0; savePrefs(); })),
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'ARRÊT INSTANTANÉ'),
            seg(['OUI', 'NON'], TB.dj.instantStop ? 0 : 1, (v) => { TB.dj.setInstantStop(v === 0); prefs.instp = v === 0 ? 1 : 0; savePrefs(); })),
          // [DVS · TAMPON] choix 5 / 10 / 20 ms, défaut 10 ms, respecté aussi en vinyle (tcBuffer → tampon du moteur natif)
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'TAMPON VINYLE'),
            seg([5, 10, 20].map((n) => ({ n: n + ' MS', v: n })), [5, 10, 20].includes(+prefs.dvsMs) ? +prefs.dvsMs : 10, (v) => {
              prefs.dvsMs = v; savePrefs();
              if (NP && NP.tcBuffer) { try { NP.tcBuffer({ ms: v }).then((r) => { if (r && r.tamponMs != null) { ROUTE.tamponMs = +r.tamponMs; ROUTE.frequence = +r.frequence; } draw(); }, () => {}); } catch (e) { /* rien */ } }
              else if (NP && NP.audioBuffer) { try { NP.audioBuffer({ ms: v }).catch(() => {}); } catch (e) { /* rien */ } }
              draw();
            })),
          // [RESTAURATION VINYLE] source VINYLE chargée uniquement : infrason, déclick, expandeur/transitoire, sécurité douce.
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'RESTAURATION VINYLE'),
            seg([{ n: 'NON', v: 0 }, { n: 'DOUX', v: 1 }, { n: 'STANDARD', v: 2 }, { n: 'FORT', v: 3 }], TB.dj.vinylPreset | 0, (v) => { prefs.rest = v; savePrefs(); TB.dj.setVinylRestore(v, TB.dj.vinylRiaa); draw(); })),
          // [RIAA INVERSE] à n'activer que pour une prise PHONO BRUTE (avant préampli RIAA), jamais pour un vinyle déjà égalisé.
          h('div', { class: 'pop-row' }, h('span', { class: 'pop-s' }, 'RIAA INVERSE · PHONO BRUT'),
            seg(['NON', 'OUI'], TB.dj.vinylRiaa ? 1 : 0, (v) => { prefs.riaa = v ? 1 : 0; savePrefs(); TB.dj.setVinylRestore(TB.dj.vinylPreset, !!v); draw(); })),
          h('div', { class: 'pop-s' }, 'RESTAURATION VINYLE (SOURCE VINYLE CHARGÉE SEULEMENT) : INFRASON 12 HZ, DÉCLICK, EXPANSEUR SOUS −26 DBFS + ACCENT DE TRANSIENT, ÉCRÊTAGE DOUX DE SÉCURITÉ. RIAA INVERSE = UNIQUEMENT POUR UNE PRISE PHONO BRUTE (COUPE LE GRAVE, +19 DB À 20 KHZ, −6 DB DE MARGE) ; NE PAS ACTIVER SUR UNE NUMÉRISATION DÉJÀ ÉGALISÉE.'),
          h('div', { class: 'pop-s' }, 'TAMPON VINYLE 5 / 10 / 20 MS (DÉFAUT 10) : LA VALEUR RÉELLEMENT ACCORDÉE (ioBufferDuration) ET LA FRÉQUENCE SONT JOURNALISÉES. TAMBOUR VINYLE LIT LE DISQUE A (LE SON ENTENDU ET DESSINÉ) ET ENREGISTRE EN ARRIÈRE-PLAN LE DISQUE B À LA LONGUEUR DU MOTIF. ÉCHANGE A/B AU DÉBUT DE BOUCLE, MAIN LEVÉE, AVEC UN FONDU DE 12 MS. NI SLIP NI TLAG : APRÈS UN SCRATCH, LA TÊTE REPART DE LÀ OÙ TA MAIN L’A LAISSÉE. PORTEUSE 1000 HZ PAR DÉFAUT : CALIBREZ SELON LE DISQUE UTILISÉ.'),
          h('div', { class: 'pop-s' }, 'PASSEZ LA PLATINE A OU B EN « VINYLE » OU « TAMBOUR VINYLE » : L’ENTRÉE S’OUVRE SEULE SUR LA PLATINE USB. ELLE DOIT ARRIVER EN STÉRÉO, SANS TRAITEMENT.'));
        // [TIMECODE PAR MIDI] réception du flux d'une passerelle iPad mini (réglage persistant, instance qui joue)
        if (typeof DJMIDI !== 'undefined' && DJMIDI.reglages) body.append(DJMIDI.reglages());
      };
      draw();
      const Q = ['PAS DE TIMECODE', 'MONO : VITESSE SEULEMENT, PAS DE MARCHE ARRIÈRE', 'STÉRÉO : AVANT ET ARRIÈRE'];
      const tick = () => { if (!p.isConnected) return;
        const kk = (TB.dj.deck(0).src !== 1 && TB.dj.deck(0).src !== 4 && (TB.dj.deck(1).src === 1 || TB.dj.deck(1).src === 4)) ? 1 : 0, d = TB.dj.deck(kk), db = d.lev > 0 ? 10 * Math.log10(d.lev) : -99;
        live.textContent = TB.dj.inputOn ? 'PLATINE ' + AB[kk] + ' · ' + Q[d.q | 0] + ' · ' + Math.round(Math.abs(d.hz || 0)) + ' HZ · NIVEAU ' + (db > -90 ? Math.round(db) + ' DB' : '—') + ' · VITESSE ' + fr((d.tc || 0) * 100, 1) + ' %' + (d.tcLock ? (d.src === 4 ? ' · DISQUE A LU / DISQUE B EN ARRIÈRE-PLAN · SANS SLIP' : '') : ' · SON DIRECT CONSERVÉ (PAS ENCORE DE TIMECODE VALIDE)') + (TB.dj.calibrating ? ' · CALIBRAGE…' : '') : 'ENTRÉE NON BRANCHÉE';
        // [DVS · CALIBRATION GRAPHIQUE] trace la porteuse et la vitesse réellement appliquée (une mesure / 120 ms).
        {
          const nowMs = performance.now();
          // [DVS · CALIBRATION GRAPHIQUE] f0 vient de changer (CALIBRER, 1 kHz, 2 kHz, INVERSER) : on repart d'une
          // courbe corrigée propre, sans mélanger les anciens tc calculés avec l'ancien f0.
          const f0Change = Math.abs((TB.dj.f0 || 0) - calF0) > 1e-6;
          if (f0Change) { calF0 = TB.dj.f0 || 0; calHist.length = 0; }
          if (!f0Change && d && d.q === 2 && Number.isFinite(d.hz) && Number.isFinite(d.tc) && d.tc > 0.5 && d.tc < 1.5) {
            if (!calHist.length || nowMs - calHist[calHist.length - 1].t >= 50) calHist.push({ t: nowMs, hz: d.hz, tc: d.tc, q: d.q });
            while (calHist.length > DVSCAL.MAXPTS) calHist.shift();
          }
          try { DVSCAL.draw(calCv, calHist, { f0: TB.dj.f0, q: d ? d.q : 0, ch: TB.dj.inputCh }); } catch (e) { /* le graphe ne bloque jamais l'audio */ }
        }
        const now = performance.now(); if (now - rT > 1500) { rT = now; route(); }
        setTimeout(tick, 120); };
      setTimeout(tick, 0);   // la bulle n'est dans la page qu'après sa construction
    });
  }

  // ---------- effets STRAWBERRY / VANILLA (à la place des formes d'onde, bouton EFFETS) ----------
  // [CHOIX] le mode DJ reprend LES 16 CASES DE LA PAGE EFFETS (STRAWBERRY + VANILLA) : mêmes effets, même ordre.
  //   - le nom allume / éteint la case (comme la page EFFETS) ;
  //   - la BARRE : la hauteur du doigt règle l'intensité, l'effet n'est actif que tant qu'on tient le doigt (sauf HOLD) ;
  //   - le choix de l'effet d'une case se fait en page EFFETS (appui long sur le nom de la barre), pas ici.
  function build() {
    // [COURBE] largeur de la coupure du crossfader (DJ.cut) : 0 = DOUCE, 1 = SCRATCH ; gardée d'une séance à l'autre
    if (prefs.cut != null) TB.dj.setCut(prefs.cut); else if (prefs.curve != null) TB.dj.setCurve(prefs.curve);
    if (prefs.f0 || prefs.dir) TB.dj.carrier(prefs.f0 || 0, prefs.dir || 0);
    if (prefs.inst != null) TB.dj.setInstant(!!prefs.inst);
    if (prefs.instp != null) TB.dj.setInstantStop(!!prefs.instp);
    // [DVS] réglages du vinyle : tampon 5 / 10 / 20 ms (défaut 10 ms) respecté aussi en vinyle.
    // Ni SLIP ni TLAG : le disque A/B n'en a plus besoin (ce qui était enregistré dans les préférences est ignoré).
    if (prefs.rest != null) TB.dj.setVinylRestore(+prefs.rest | 0, !!prefs.riaa);   // [RESTAURATION VINYLE] préférence conservée
    { const NP = NPnative(); if (NP && NP.tcBuffer) { try { NP.tcBuffer({ ms: [5, 10, 20].includes(+prefs.dvsMs) ? +prefs.dvsMs : 10 }).catch(() => {}); } catch (e) { /* rien */ } } }
    const routeAvis = h('div', { class: 'dj-sub', style: 'color:#FFB13D;line-height:1.25;margin-top:4px' }, '');
    const wv = waves(), A = deck(0), B = deck(1);
    const wbox = h('div', { class: 'kb-scr dj-wbox' }, wv.el, h('div', { class: 'rglass' }));
    // centre : MAÎTRE / SYNC, écarts, crossfader, entrée
    // [MAÎTRE / ESCLAVE] le bouton SYNC du milieu CHOISIT LE MAÎTRE (TAMBOUR, A ou B) : appui = maître suivant, appui long =
    // menu clair. Les SYNC des platines, eux, ne font qu'une chose : suivre le maître (ou non). Une seule autorité à la fois.
    const folBox = h('div', { class: 'dj-fol' }), folOwner = h('div', { class: 'dj-fowner' }, 'MAÎTRE : TAMBOUR');
    const MN = (v) => (v < 0 ? 'TAMBOUR' : 'PLATINE ' + AB[v]);
    const syncK = key(96, 34, 'k_sel', 'k_sel_on', 'SYNC', { aria: 'SYNC : appui = choisir le maître A ou B (appui long : menu du maître)' });
    const syncM = h('i', { class: 'dj-kmult' }, ''); syncK.append(syncM); folBox.append(syncK);
    const sayMaster = (v) => toast('MAÎTRE : ' + MN(v) + (v < 0 ? ' · LES PLATINES EN SYNC LE SUIVENT (TEMPO, DÉPART, ARRÊT)' : ' · TAMBOUR ET L’AUTRE PLATINE LE SUIVENT'));
    press(syncK, { tap: () => { const c = TB.dj.followed;
      // cycle demandé : éteint → maître A → maître B → éteint
      if (c === 0) { TB.dj.master(1); TB.dj.sync(1, 0); TB.dj.sync(0, 1); toast('SYNC · MAÎTRE B'); }
      else if (c === 1) { TB.dj.sync(0, 0); TB.dj.sync(1, 0); TB.dj.master(-1); toast('SYNC · COUPÉ'); }
      else { TB.dj.master(0); TB.dj.sync(0, 0); TB.dj.sync(1, 1); toast('SYNC · MAÎTRE A'); } }, long: () => pop(syncK, (p) => {
      p.classList.add('wide'); p.append(h('div', { class: 'pop-t' }, 'SYNC · LE MAÎTRE'),
        h('div', { class: 'pop-v' }, 'Le maître donne le TEMPO et commande le DÉPART et l’ARRÊT. Une platine en SYNC ne joue pas tant qu’il ne tourne pas : elle s’arme, puis part calée sur son temps.'));
      const r = h('div', { class: 'pop-row' });
      [-1, 0, 1].forEach((v) => r.append(pbtn(MN(v), () => { UI.closePop(); CTRL.fire('djmaster:' + v); sayMaster(v); }, TB.dj.followed === v ? 'on' : '')));
      p.append(r);
    }) });
    const meters = [0, 1].map((k) => h('div', { class: 'dj-m' }, h('b', {}, AB[k]), h('span', { class: 'dj-mt' }, '—'), h('i', { class: 'dj-mb' }, h('u')), h('span', { class: 'dj-mx' }, '')));
    const xfT = h('div', { class: 'dj-xft' }), xfK = h('div', { class: 'dj-xfk' }), xf = h('div', { class: 'dj-xf', role: 'slider', 'aria-label': 'Crossfader' }, xfT, xfK);
    xf._tip = 'CROSSFADER · LEARN puis bougez le Mixfader (ou un fader du SMC) pour l’y brancher';
    const setX = (e) => { const r = xf.getBoundingClientRect(); CTRL.set01('dj:xf', clamp((e.clientX - r.left - 14) / (r.width - 28)), 'ui'); };
    let drg = false;
    xf.addEventListener('pointerdown', (e) => { e.preventDefault(); if (ST.learnMode) { MIDI.learnStart('dj:xf'); return; } drg = true; try { xf.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } setX(e); });
    xf.addEventListener('pointermove', (e) => { if (drg) setX(e); });
    xf.addEventListener('pointerup', () => { drg = false; }); xf.addEventListener('pointercancel', () => { drg = false; });
    // [COURBE] réglage continu, de DOUCE à SCRATCH : petit curseur horizontal, apprenable au MIDI (« COURBE DU CROSSFADER »)
    const cvT = h('div', { class: 'dj-crt' }), cvH = h('div', { class: 'dj-crk' }), cvV = h('span', { class: 'dj-crvv' }, '—');
    const cv = h('div', { class: 'dj-crv', role: 'slider', 'aria-label': 'Courbe du crossfader' },
      h('span', { class: 'dj-crl' }, 'COURBE'), h('div', { class: 'dj-crs' }, cvT, cvH), cvV);
    const setC = (e) => { const r = cvT.getBoundingClientRect(); CTRL.set01('dj:curve', clamp((e.clientX - r.left) / Math.max(1, r.width)), 'ui'); };
    let cdrg = false;
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (ST.learnMode) { MIDI.learnStart('dj:curve'); return; } cdrg = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } setC(e); });
    cv.addEventListener('pointermove', (e) => { if (cdrg) setC(e); });
    cv.addEventListener('pointerup', () => { cdrg = false; }); cv.addEventListener('pointercancel', () => { cdrg = false; });
    const lnBox = h('div', {}), hamK = key(92, 40, 'k_sel', 'k_sel_on', 'HAMSTER', { aria: 'Inverser le crossfader' });
    press(hamK, { tap: () => CTRL.fire('djinv'), id: 'djinv' });
    // MIXFADER (SDK natif, Bluetooth LE, appli iPad seulement) : son fader pilote le crossfader, comme la souris.
    // Connexion automatique au lancement ; la touche s'allume une fois connecté, un appui relance la recherche.
    const MFX = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
    const MFT = { bluetooth: 'BLUETOOTH ÉTEINT OU PAS PRÊT', recherche: 'RECHERCHE… (FERMEZ MIXFADER DJ)', connexion: 'CONNEXION…', connecte: 'CONNECTÉ AU CROSSFADER', deconnecte: 'DÉCONNECTÉ, NOUVEL ESSAI…', echec: 'ÉCHEC, NOUVEL ESSAI… (FERMEZ MIXFADER DJ)', absent: 'INTROUVABLE, NOUVEL ESSAI… (ALLUMEZ-LE)' };
    const mfK = key(92, 40, 'k_sel', 'k_sel_on', 'MIXFADER', { aria: 'Mixfader Bluetooth sur le crossfader' });
    let mfS = '', mfAsk = 0;
    const mfGo = () => { try { MFX.mixfaderStart(); } catch (e) { toast('MIXFADER : MODULE NATIF ABSENT'); } };
    if (MFX && MFX.addListener) {
      try {
        // le SDK donne 1 quand le fader est à gauche (exemple de Djit) : 1 − valeur = 0 à gauche, comme le crossfader
        MFX.addListener('mixfader', (e) => CTRL.set01('dj:xf', clamp(1 - e.value), 'ui'));
        MFX.addListener('mixfaderState', (e) => {
          const st = e.state; if (st === mfS) return; mfS = st; mfK.setOn(st === 'connecte');
          if (st === 'connecte' || st === 'deconnecte' || Date.now() - mfAsk < 30000) toast('MIXFADER : ' + (MFT[st] || st.toUpperCase()));
        });
        mfGo();
      } catch (e) { /* rien */ }
    }
    press(mfK, { tap: () => {
      if (!MFX || !MFX.addListener) { toast('MIXFADER : SEULEMENT DANS L’APPLI iPAD'); return; }
      mfAsk = Date.now(); toast('MIXFADER : ' + (mfS ? MFT[mfS] || mfS.toUpperCase() : 'RECHERCHE…'));
      if (mfS !== 'connecte') { mfS = ''; mfGo(); }
    } });
    const inK = key(96, 40, 'k_sel', 'k_sel_on', 'ENTRÉE', { aria: 'Entrée audio et timecode' }); const vsel = DJVINYLE.selecteur(TB, UI, AB);
    press(inK, { tap: () => inputPop(inK) });
    const mid = h('div', { class: 'dj-mid kb-scr' }, h('div', { class: 'kb-t' }, 'MAÎTRE · SYNC'), folOwner, folBox,
      h('div', { class: 'kb-t' }, 'CROSSFADER'), xf, cv, h('div', { class: 'dj-xfk2' }, hamK, mfK),
      h('div', { class: 'dj-lnrow' }, h('span', { class: 'kb-t' }, 'LANCEMENT'), lnBox), inK, vsel.el, routeAvis, h('div', { class: 'rglass' }));
    const el = h('section', { class: 'scr dj hidden' }, wbox, h('div', { class: 'dj-row' }, A.el, mid, B.el));
    let cSig = '';
    return {
      el,
      frame() {
        routeTic();   // [DVS · SORTIE] relit le routage natif toutes les ~1,2 s (entrée USB → iPad ou platine)
        { const a = routeBandeau(); if (routeAvis.textContent !== a) routeAvis.textContent = a; }
        wv.draw(); A.sync(); B.sync(); vsel.sync();
        const s = TB.dj.followed + '|' + TB.dj.inputOn + '|' + TB.dj.hamster + '|' + TB.dj.launch + '|' + (TB.sync ? TB.sync.owner : '') + '|' + TB.dj.masterRun() + '|' + TB.dj.deck(0).sync + '|' + TB.dj.deck(1).sync;
        if (s !== cSig) {
          cSig = s;
          // [MAÎTRE / ESCLAVE] qui commande : le maître choisi (TAMBOUR, A, B) et, s'il y a lieu, l'autorité extérieure
          const ow = (TB.sync && TB.sync.owner) || '', mv = TB.dj.followed;
          const ot = ow ? 'TEMPO : ' + ow.toUpperCase() : 'MAÎTRE : ' + MN(mv) + (TB.dj.masterRun() ? ' · EN LECTURE' : ' · À L’ARRÊT');
          if (folOwner.textContent !== ot) folOwner.textContent = ot;
          folOwner.classList.toggle('ext', !!ow); folBox.classList.toggle('ext', !!ow);
          { const t = mv < 0 ? 'T' : AB[mv]; if (syncM.textContent !== t) syncM.textContent = t; syncK.setOn(mv >= 0); }
          inK.setOn(TB.dj.inputOn); hamK.setOn(!!TB.dj.hamster);
          lnBox.textContent = ''; const ln = h('select', { class: 'dj-sel', 'aria-label': 'Lancement des patterns' }, ...TB.dj.LAUNCH.map((n, j) => h('option', { value: j }, n))); ln.value = TB.dj.launch; ln.addEventListener('change', () => { TB.dj.setLaunch(+ln.value); toast('LANCEMENT DES PATTERNS : ' + TB.dj.LAUNCH[+ln.value]); }); lnBox.append(ln);
        }
        // [COURBE] le curseur suit DJ.cut (y compris quand le MIDI ou le SMC la règle) ; la valeur est gardée pour la prochaine séance
        cvH.style.left = 'calc(' + (TB.dj.cut * 100).toFixed(1) + '% - 6px)';
        { const t = CTRL.text('dj:curve'); if (cvV.textContent !== t) cvV.textContent = t; }
        if (prefs.cut !== TB.dj.cut) { prefs.cut = TB.dj.cut; savePrefs(); }
        // [SYNC] tempo réellement entendu (interprétation ×2 / ½ comprise), % de vitesse et phase issue de dPh
        // (elle vient du fil audio quand la PLL est active). On n'affiche pas un écart de tempo faux : c'est le tempo
        // réel qui est montré, pas un Δ qui deviendrait trompeur quand le SYNC interprète en ½ ou ×2.
        meters.forEach((m, k) => {
          const I = TB.dj.info(k), ds = TB.dj.deck(k);
          let t = '—', x = '';
          if (I) {
            const mult = I.mult === 2 ? '×2' : I.mult === 0.5 ? '½' : '×1';
            // [MAÎTRE / ESCLAVE] « MAÎTRE », « SUIT » ou rien (platine libre), puis le tempo réellement entendu
            t = (TB.dj.followed === k ? 'MAÎTRE ' : ds.arm ? 'ARMÉ ' : ds.sync ? 'SUIT ' : '') + (I.tempo > 0 ? fr(I.tempo, 1) + ' BPM' : '—') + ' ' + mult;
            x = 'VIT. ' + fr((I.speed || 0) * 100, 1) + ' %' + (I.dPh != null ? ' · PH ' + (I.dPh >= 0 ? '+' : '') + fr(I.dPh, 2) + ' T' : '') + (ds.arm ? ' · ATTENTE MAÎTRE' : '');
          }
          if (m.children[1].textContent !== t) m.children[1].textContent = t;
          if (m.children[3].textContent !== x) m.children[3].textContent = x;
          const ph = I && I.dPh != null ? I.dPh : 0; m.children[2].firstChild.style.transform = 'translateX(' + (ph * 100).toFixed(1) + '%)';
          m.classList.toggle('ok', !!I && I.dPh != null && Math.abs(I.dPh) < 0.03 && Math.abs(I.dBpm) < 0.1);
        });
        xfK.style.left = 'calc(' + (TB.dj.xf * 100).toFixed(2) + '% - ' + (TB.dj.xf * 28 - 14 + 14).toFixed(1) + 'px + 0px)';
      }
    };
  }
  return { build, gridMenu: (k) => { const f = GM[k | 0]; if (f) f(); } };
})();
