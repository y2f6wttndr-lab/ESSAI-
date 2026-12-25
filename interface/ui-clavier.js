/* TAMBOUR·5 — interface : écran CLAVIER (jouer et enregistrer des notes au doigt) et TONALITÉ (note racine + gamme pour toute la séquence)
 * Clavier : 2 octaves + 1 do, plusieurs doigts à la fois, glissando (glisser d'une touche à l'autre), vélocité selon l'endroit touché
 *           (haut de la touche = doux, bas = fort), octave ◀ ▶ par piste, touches hors gamme grisées et ramenées sur la gamme.
 * Enregistrement : EN DIRECT (piste armée, pendant la lecture, la durée tenue devient la durée du pas)
 *                  PAS À PAS (à l'arrêt : chaque note remplit le pas sous le curseur puis le curseur avance).
 * ARPÈGE (toutes les pistes synthé, 1 à 8) : les touches tenues forment l'accord égrené. CIBLE — l'arpège peut aussi piloter un
 *   réglage (filtre, morphing, n'importe quel réglage de la piste) : chaque pas envoie alors une valeur entre DE et À.
 * Clavier d'ordinateur (écran CLAVIER) : touches physiques A W S E D F T G Y H U J K O L P ; = do → ré♯ de l'octave suivante,
 *   Z / X = octave − / +  (sur un clavier AZERTY ce sont les touches Q Z S E D F T G Y H U J K O L P et W / X).
 * MODES DE JEU (SMART) : NOTE, ACCORD, STRUM (accord égrené, motif et vitesse), AUTO, ÉVOLUTION, TAMBOUR.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const KEYS = (() => {
  'use strict';
  const { h, key, press, pop, pbtn, seg, toast, clamp } = UI;
  const NW = 15, WPC = [0, 2, 4, 5, 7, 9, 11], BPC = [1, 3, -1, 6, 8, 10, -1];
  const KB = { base: [], step: 0, gt: 1, mode: 0, snap: 1, act: new Map() }; // mode 0 = en direct, 1 = pas à pas
  const GT = [0.25, 0.5, 1, 2, 4, 8];
  // [MÉMOIRE CLAVIER] les réglages de l'écran CLAVIER (octave de chaque piste, mode d'enregistrement, durée des notes,
  // accordage) sont gardés d'un lancement à l'autre : ils reparaissent au démarrage de TAMBOUR. Écrits au changement
  // et figés à la fermeture / arrière-plan par UI (sauverAvantFermeture appelle KEYS.sauver()).
  const CLE_KB = 'tambour5.clavier.v1';
  function sauver() {
    try { return STORE.ecrireJson(CLE_KB, { base: KB.base, step: KB.step | 0, gt: KB.gt, mode: KB.mode, snap: KB.snap }); }
    catch (e) { if (typeof journal !== 'undefined' && journal.avertir) journal.avertir('ui-clavier', e); return false; }
  }
  function charger() {
    try {
      const o = STORE.lireJson(CLE_KB, null); if (!o || typeof o !== 'object') return false;
      if (Array.isArray(o.base)) for (let i = 0; i < 8; i++) if (Number.isFinite(+o.base[i])) KB.base[i] = clamp(+o.base[i], 0, 96);
      if (Number.isFinite(+o.step)) KB.step = Math.max(0, +o.step | 0);
      if (GT.includes(+o.gt)) KB.gt = +o.gt;
      if (+o.mode === 1) KB.mode = 1;
      if (o.snap != null) KB.snap = o.snap ? 1 : 0;
      return true;
    } catch (e) { if (typeof journal !== 'undefined' && journal.avertir) journal.avertir('ui-clavier', e); return false; }
  }
  charger();   // tout de suite : les panneaux bâtis plus tard (build, oct, pas à pas) trouvent les valeurs de la veille
  const N = () => TB.tonal.NOTES;
  const noteName = (n) => N()[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  const save = () => { TB.commit(); TB.save(); };
  // [PADS/TRANCHES] piste ÉCHANTILLONS dont le clavier joue des tranches fixes : la 1re touche est le pad A1
  // (note 36) pour une banque de pads, ou DO2 (note 36) pour les tranches (DO2 + k = tranche k).
  const ancreClavier = (kv) => {
    if (!kv || kv.type !== 'sample' || typeof SMP === 'undefined' || !SMP.get) return null;
    const B = SMP.get(kv.p.bank); if (!B) return null;
    if ((kv.p.tranches | 0) === 1) return clamp(SMP.PADN, 0, 96);
    if ((kv.p.map | 0) === 1) return B.pads ? clamp(SMP.PADN, 0, 96) : ((B.zones && B.zones.length === 1) ? clamp(SMP.PADN, 0, 96) : null);
    return null;
  };
  const baseOf = (i) => {
    const kv = ETAT.kit.v[i], a = ancreClavier(kv);
    if (a != null) return a;
    if (KB.base[i] != null) return KB.base[i];
    return kv.type === 'drum' ? 48 : 12 * Math.floor((kv.root - 6) / 12);
  };
  // [PAGES DE PADS] sur une banque de pads, la page de la matrice décale le clavier dans la banque
  // (A1–A8, A9–A16…). Sur des tranches (TRANCHES ou loop à une zone), le clavier part toujours de
  // DO2 (note 36) = tranche 1 : la page de la matrice ne le décale pas.
  const pageTranches = (kv) => {
    if (!kv || kv.type !== 'sample') return 0;
    const p = kv.p || {}, B = (typeof SMP !== 'undefined' && SMP.get) ? SMP.get(p.bank) : null;
    const tranches = (p.tranches | 0) === 1 || ((p.map | 0) === 1 && B && B.zones && B.zones.length === 1 && !B.pads);
    const pads = !tranches && (p.map | 0) === 1 && B && B.pads;
    if (!tranches && !pads) return 0;
    const st = (typeof ST !== 'undefined' && ST) ? ST : null; if (!st) return 0;
    const np = [8, 16, 64].includes(st.matPads | 0) ? st.matPads | 0 : 64;
    const pages = 64 / np, pg = Math.max(0, Math.min(pages - 1, st.matPage | 0));
    return tranches ? 0 : (pg * np) % 16;
  };
  const tonOn = () => !!TB.tonal.get().on;
  const played = (n, i = ST.sel) => (tonOn() && KB.snap && !TB.tonal.fixe(i) ? TB.tonal.snap(n, ETAT.kit.v[i].mr) : n);
  // [SMART KEY] note de la case col (0–7) de la rangée-piste i : 8 degrés de la gamme en cours,
  // ou 8 demi-tons si la tonalité est coupée. Sert à la matrice SMART KEY (ui-pistes.js).
  function smartKeyNote(i, col) {
    const c = Math.max(0, Math.min(7, col | 0));
    let off = c;
    if (tonOn()) {
      let sc = [0, 2, 4, 5, 7, 9, 11];
      try { const T = TB.tonal.get(), S = TB.tonal.SCALES[T.sc]; if (S && S.i && S.i.length) sc = S.i; } catch (e) { /* gamme majeure */ }
      off = 12 * Math.floor(c / sc.length) + sc[c % sc.length];
    }
    return clamp(baseOf(i) + off, 0, 127);
  }

  // ---------- tonalité (le panneau de l'écran CLAVIER) ----------
  function tonalPanel(compact) {
    const el = h('div', { class: 'tonal' + (compact ? ' compact' : '') });
    let sig = '';
    const build = () => {
      const T = TB.tonal.get(), S = TB.tonal.SCALES; el.textContent = '';
      const set = (o) => { TB.tonal.set(o); TB.save(); CTRL.emit('state', 'ton'); };
      el.append(h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'ACCORDER LA SÉQUENCE'), seg(['NON', 'OUI'], T.on ? 1 : 0, (v) => set({ on: v })),
        h('span', { class: 'tn-k sm' }, 'BATTERIES AUSSI'), seg(['NON', 'OUI'], T.drums ? 1 : 0, (v) => set({ drums: v }))));
      el.append(h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'NOTE RACINE'), seg(N().map((n, k) => ({ n, v: k })), T.root, (v) => set({ root: v, on: 1 }))));
      // racine maîtresse de la piste choisie : son accord suit cette note au lieu de la racine globale
      const mr = ETAT.kit.v[ST.sel].mr, pk = h('button', { class: 'sbtn' }, mr == null ? 'GLOBALE' : N()[mr]);
      press(pk, { tap: () => { TB.tonal.setMR(ST.sel, mr == null ? 0 : mr === 11 ? null : mr + 1); TB.save(); CTRL.emit('state', 'ton'); } });
      el.append(h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'RACINE PISTE ' + (ST.sel + 1)), pk, h('span', { class: 'tn-note' }, 'Racine maîtresse de cette piste : son accord suit cette note.')));
      // [MISE EN PAGE] « tn-wrap » et non « top » : la classe « top » est aussi celle de la barre du haut de l'app
      // (hauteur fixe de 76 px, position relative, z-index). Elle faisait déborder la rangée GAMME sur NOTES.
      el.append(h('div', { class: 'tn-row tn-wrap' }, h('span', { class: 'tn-k' }, 'GAMME'), seg(S.map((x, k) => ({ n: x.n.toUpperCase(), v: k })), T.sc, (v) => set({ sc: v, on: 1 }))));
      const sc = S[T.sc].i, cells = h('div', { class: 'tn-strip' + (T.on ? '' : ' off') });
      for (let k = 0; k < 12; k++) {
        const pc = (T.root + k) % 12, inn = sc.includes(k);
        cells.append(h('span', { class: 'tn-c' + (inn ? ' in' : '') + (k === 0 ? ' root' : '') }, N()[pc]));
      }
      el.append(h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'NOTES'), cells));
      const tr = TB.transpose.get(), tp = (d) => { if (d === 0) TB.transpose.reset(); else TB.transpose.by(d); TB.save(); CTRL.emit('state', 'ton'); };
      const sb = (t, d) => { const b = h('button', { class: 'sbtn' }, t); press(b, { tap: () => tp(d) }); return b; };
      el.append(h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'TRANSPOSER'), sb('OCT −', -12), sb('−1', -1),
        h('span', { class: 'tn-tr' + (tr ? ' on' : '') }, (tr > 0 ? '+' : '') + tr + ' DT' + (tr && T.on ? ' · ' + N()[T.root] : '')), sb('+1', 1), sb('OCT +', 12), sb('0', 0)));
      // [TRANSPOSE MOTIF] transposition propre à la piste choisie (en plus de la transposition globale)
      if (ETAT.kit.v[ST.sel].type !== 'drum') {
        const mt = TB.transpose.motif(ST.sel), mp = (d) => { if (d === 0) TB.transpose.motifReset(ST.sel); else TB.transpose.motifBy(ST.sel, d); TB.save(); CTRL.emit('state', 'ton'); };
        const msb = (t, d) => { const b = h('button', { class: 'sbtn' }, t); press(b, { tap: () => mp(d) }); return b; };
        el.append(h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'MOTIF T' + (ST.sel + 1)), msb('OCT −', -12), msb('−1', -1),
          h('span', { class: 'tn-tr' + (mt ? ' on' : '') }, (mt > 0 ? '+' : '') + mt + ' DT'), msb('+1', 1), msb('OCT +', 12), msb('0', 0)));
        if (!compact) el.append(h('div', { class: 'tn-note' }, 'MOTIF T' + (ST.sel + 1) + ' : décale uniquement le motif de cette piste, sans le réécrire ; s’ajoute à la transposition globale.'));
      }
      if (!compact) el.append(h('div', { class: 'tn-note' }, 'TRANSPOSER décale toute la séquence (pistes synthé 1 à 8) sans la réécrire ; avec l’accordage, la note racine suit.'));
      if (!compact) el.append(h('div', { class: 'tn-note' }, T.on
        ? 'Pistes synthé : chaque note est ramenée sur la gamme à la lecture (les motifs ne sont pas modifiés : couper l’accordage rend les notes d’origine).' + (T.drums ? ' Batteries : hauteur de base posée sur la note de la gamme la plus proche.' : '')
        : 'Choisissez une note racine et une gamme : toute la séquence et les 8 pistes s’y accordent.'));
    };
    el.sync = () => { const T = TB.tonal.get(), s = T.on + '|' + T.root + '|' + T.sc + '|' + T.drums + '|' + TB.transpose.get() + '|' + ST.sel + '|' + ETAT.kit.v[ST.sel].mr + '|' + TB.transpose.motif(ST.sel); if (s !== sig) { sig = s; build(); } };
    el.sync();
    return el;
  }
  function tonalPop(anchor) {
    pop(anchor, (p) => {
      p.classList.add('wide', 'xwide');
      p.append(h('div', { class: 'pop-t' }, 'TONALITÉ · TOUTE LA SÉQUENCE'));
      const t = tonalPanel(); p.append(t);
      const tick = () => { if (!p.isConnected) return; t.sync(); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    });
  }

  const oct = (d) => { const i = ST.sel; KB.base[i] = clamp(baseOf(i) + 12 * d, 0, 96); sauver(); toast('OCTAVE ' + noteName(baseOf(i)) + '–' + noteName(baseOf(i) + 24)); };

  // ---------- jouer une note (écran, clavier d'ordinateur, page CLAVIER du SMC) ----------
  // Mode intelligent actif (SMART, moteur/modes/smartMode.js) : la touche déclenche un accord /
  // un accompagnement / une couche au lieu d'une note brute. T1-T8 et le flux classique sont intacts.
  // TAMBOUR : sur une piste batterie, une figure percussive est envoyée à TB.hit (sans noteOff).
  // [LATENCE] un événement à l'instant 0 part tout de suite ; setTimeout(0) ajoutait une attente
  // d'un tour de boucle sur chaque touche dans les modes ACCORD / TAMBOUR / AUTO.
  function planifier(fn, ms) {
    if (!(ms > 0)) { fn(); return; }
    setTimeout(fn, ms);
  }
  // [AUTO] session d'accompagnement : minuteries et notes suivies pour tout couper au relâchement
  // de la dernière touche ou au changement de mode.
  const AUTO_SND = { gen: 0, timers: new Set(), notes: new Map(), seq: 0 };
  function autoStop() {
    AUTO_SND.gen++;
    for (const t of AUTO_SND.timers) clearTimeout(t);
    AUTO_SND.timers.clear();
    for (const v of AUTO_SND.notes.values()) { try { TB.noteOff(v.i, v.n, TB.ctx ? TB.ctx.currentTime : undefined); } catch (e) { /* rien */ } }
    AUTO_SND.notes.clear();
  }
  function autoTimer(fn, ms, gen) {
    if (gen !== AUTO_SND.gen) return;
    if (!(ms > 0)) { try { fn(); } catch (e) { /* rien */ } return; }
    const t = setTimeout(() => { AUTO_SND.timers.delete(t); if (gen !== AUTO_SND.gen) return; try { fn(); } catch (e) { /* rien */ } }, ms);
    AUTO_SND.timers.add(t);
  }
  function autoNoteOn(i, n, vel, dur, gen) {
    if (gen !== AUTO_SND.gen) return;
    const key = (++AUTO_SND.seq) + ':' + i + ':' + n;
    // heure explicite = lecture directe : les notes de l'accompagnement ne sont pas capturées par l'arpège
    try { TB.noteOn(i, n, vel, TB.ctx ? TB.ctx.currentTime : undefined); } catch (e) { return; }
    AUTO_SND.notes.set(key, { i, n });
    autoTimer(() => { if (!AUTO_SND.notes.delete(key)) return; try { TB.noteOff(i, n, TB.ctx ? TB.ctx.currentTime : undefined); } catch (e) { /* rien */ } }, Math.max(90, dur), gen);
  }
  function planifierTambour(i, fig, vel, autoGen) {
    if (!fig || !fig.notes) return;
    for (const e of fig.notes) {
      const nt = Math.max(-96, Math.min(96, Math.round((e.note != null ? e.note : 60) - 60)));
      const v = Math.max(0, Math.min(1, ((e.velocity == null ? 110 : e.velocity) / 127) * vel));
      const ms = Math.max(0, (e.timing || 0) * 1000);
      const go = () => { try { TB.hit(i, v, nt); } catch (err) { /* moteur pas prêt */ } };
      if (autoGen != null) autoTimer(go, ms, autoGen); else planifier(go, ms);
    }
  }
  function smartAutoTambour(i, n, vel) {
    planifierTambour(i, SMART.genererMotifTambour(n, SMART.parametres.style), vel, AUTO_SND.gen);
  }
  function smartJoue(i, n, vel) {
    const S = SMART, kv = ETAT.kit.v[i];
    // [ARPÈGE] sur une piste où l'arpège est allumé, la touche brute est laissée à l'arpège :
    // elle forme l'accord tenu, le mode de jeu ne la transforme pas (aucun conflit noteOff / arpège).
    if (kv.type !== 'drum' && typeof TB.arp !== 'undefined' && TB.arp.get(i).on) return false;
    let comp = null; const comportement = () => comp || (comp = S.comportementPreset(i));
    S.figure = null;   // [SMART] événements de la dernière figure (pour l'enregistrement dans le séquenceur)
    if (kv.type === 'drum') {
      S.lastNote = n;
      if (S.mode === 'strum') return false;   // [STRUM] une batterie n'a pas de cordes : coup simple
      if (S.mode === 'tambour') { const fig = S.genererTambour(n); S.figure = fig.notes; planifierTambour(i, fig, vel); return true; }
      if (S.mode === 'accord') { const fig = S.genererAccordTambour(n, S.parametres.accordType); S.figure = fig.notes; planifierTambour(i, fig, vel); return true; }
      if (S.mode === 'auto') { smartAutoTambour(i, n, vel); return true; }
      if (S.mode === 'evolution') { const fig = S.genererCoucheTambour(n, S.couches.length + 1); S.figure = fig.notes; planifierTambour(i, fig, vel); return true; }
      return false;
    }
    if (S.mode === 'accord') {
      const acc = S.genererAccord(n, comportement().accord || {}, S.parametres.accordType);
      S.figure = acc.notes;
      for (const e of acc.notes) {
        const nn = Math.max(0, Math.min(127, e.note));
        planifier(() => {
          TB.noteOn(i, nn, (e.velocity || 127) / 127 * vel);
          setTimeout(() => TB.noteOff(i, nn), Math.max(90, 420 * S.parametres.duree));
        }, Math.max(0, (e.timing || 0) * 1000));
      }
      return true;
    }
    if (S.mode === 'strum') {
      const st = S.genererStrum(n, S.parametres.accordType);
      S.figure = st.notes;
      for (const e of st.notes) {
        const nn = Math.max(0, Math.min(127, e.note));
        planifier(() => {
          TB.noteOn(i, nn, (e.velocity || 127) / 127 * vel);
          setTimeout(() => TB.noteOff(i, nn), Math.max(90, 420 * S.parametres.duree));
        }, Math.max(0, (e.timing || 0) * 1000));
      }
      return true;
    }
    if (S.mode === 'auto') {
      S.lastNote = n;
      smartAutoJoue(i, n, vel, comportement());
      return true;
    }
    if (S.mode === 'evolution') {
      const c = S.genererCouche(n, comportement().evolution || {}, S.couches.length + 1);
      S.figure = c.notes.map((nn) => ({ note: nn, timing: 0, velocity: c.velocity || 127 }));
      for (const nn of c.notes) {
        const q = Math.max(0, Math.min(127, nn));
        TB.noteOn(i, q, (c.velocity || 127) / 127 * vel);
        setTimeout(() => TB.noteOff(i, q), 520);
      }
      // les couches déjà empilées continuent de sonner à chaque appui (cumul visible à l'oreille)
      return true;
    }
    return false;
  }
  // AUTO : la note guidée déclenche l'accompagnement complet sur les pistes choisies
  function smartAutoJoue(i, n, vel, comp) {
    if (ETAT.kit.v[i].type === 'drum') { smartAutoTambour(i, n, vel); return; }
    const S = SMART, style = S.parametres.style, acc = S.genererAccompagnement(n, comp.auto || {}, style);
    const role = S.parametres.role, gen = AUTO_SND.gen;
    const pisteCible = { '1': 0, '7': 6, 'batterie': 0, 'toutes': -1 }[S.parametres.pistes];
    const jouerSur = (pisteIdx, evts, transposeOct = 0) => {
      if (pisteIdx < 0 || pisteIdx > 7) return;
      for (const e of evts) {
        const nn = Math.max(0, Math.min(127, (e.note | 0) + transposeOct * 12));
        const v = (e.velocity || 127) / 127 * vel * ((role === 'basse' && nn < 48) ? 0.9 : 0.8);
        autoTimer(() => autoNoteOn(pisteIdx, nn, v, 380, gen), Math.max(0, (e.timing || 0) * 1000), gen);
      }
    };
    // rôle du clavier : guide → la note principale est jouée par l'accompagnement (start() ne la joue pas en AUTO)
    if (role === 'guide') autoNoteOn(i, n, vel, 380, gen);
    else jouerSur(i, acc.principale);
    if (style === 'orchestre') { jouerSur(2, acc.cordes); jouerSur(3, acc.vents); jouerSur(4, acc.harpe); }
    if (style === 'jazz') { jouerSur(0, acc.basse, -12); jouerSur(5, acc.drum); if (role !== 'guide') jouerSur(3, acc.principale); }
    if (style === 'cinema') { jouerSur(1, acc.pad, -12); jouerSur(6, acc.percussion); }
    if (style === 'world') { jouerSur(7, acc.rhythm); jouerSur(2, acc.melody); }
    if (pisteCible >= 0 && pisteCible !== i) jouerSur(pisteCible, acc.principale);
  }
  // horloge AUTO : tant que la touche est tenue, l'accompagnement se répète au tempo (note guide = dernière touchée)
  if (typeof SMART !== 'undefined') {
    SMART.onAutoStop = () => { try { autoStop(); } catch (e) { /* rien */ } };
    SMART.onAutoTick = (tick) => {
      try {
        if (!TB.ctx || SMART.mode !== 'auto') return;
        const i = ST.sel, comp = SMART.comportementPreset(i);
        smartAutoJoue(i, SMART.lastNote, 0.7, comp);
      } catch (e) { /* rien */ }
    };
  }

  function start(pid, note, vel, track) {
    const i = track == null ? ST.sel : track, kv = ETAT.kit.v[i], n = played(note + pageTranches(kv), i);
    if (!TB.ctx) { toast('TOUCHEZ L’ÉCRAN DE DÉMARRAGE POUR ALLUMER LE SON'); return; }
    // [AUTO] l'accompagnement n'existe que tant qu'une touche est tenue ; un nouvel appui repart proprement.
    if (typeof SMART !== 'undefined' && SMART.mode === 'auto') { autoStop(); SMART.autoPress(pid); SMART.lastNote = n; }
    let smart = false;
    if (typeof SMART !== 'undefined' && SMART.actif) smart = smartJoue(i, n, vel);
    if (!smart) {
      if (kv.type === 'drum') TB.hit(i, vel, n - 60); else TB.noteOn(i, n, vel);
    }
    const fig = smart && SMART.figure ? SMART.figure : null;
    let rec = null;
    if (KB.mode === 1 && !TB.playing) stepWrite(i, n, vel, fig);
    else rec = CTRL.record(i, n, vel, false, fig);
    KB.act.set(pid, { i, n, note, rec, drum: kv.type === 'drum', smart });
    ST.flash[i] = performance.now();
  }
  function stop(pid) {
    const a = KB.act.get(pid); if (!a) return; KB.act.delete(pid);
    if (!a.drum && !a.smart) TB.noteOff(a.i, a.n);
    if (a.rec) CTRL.recordEnd(a.rec);
    if (typeof SMART !== 'undefined' && SMART.mode === 'auto') SMART.autoRelease(pid);
  }
  function stepWrite(i, n, vel, events) {
    const T = TB.S.pat.t[i], kv = ETAT.kit.v[i], L = Math.max(1, T.len), k = KB.step % L, st = T.s[k];
    st.on = 1; st.acc = vel > 0.86 ? 1 : 0; st.nt = Math.round(kv.type === 'drum' ? n - 60 : n - kv.root - TB.transpose.get() - TB.transpose.motif(i));   // sans plafond : une note hors ±24 demi-tons reste juste
    st.gt = KB.gt;
    const sm = events && events.length ? CTRL.smartFigure(i, events) : null;
    if (sm) st.sm = sm; else delete st.sm;
    KB.step = (k + 1) % L; save();
  }

  // ---------- [ARPÈGE → RÉGLAGE] la cible ----------
  // Les notes (défaut) ou un réglage de la piste (filtre, morphing, n'importe lequel). Chaque pas envoie alors une
  // valeur entre DE et À : la hauteur du pas donne la position, le mode donne la forme, la vitesse la cadence
  // (moteur : arpPos/arpSched ; application : CTRL.mod, depuis ui-base). Servi aux deux panneaux d'arpège
  // (écran CLAVIER et page CLAVIER en portrait) par arpCible().
  const CIBLES = (i) => [{ n: 'NOTE', v: '' }, { n: 'FILTRE', v: 'cut:' + i }, { n: 'MORPH A/B', v: 'morph:' + i }];
  // rangée CIBLE : uniquement des boutons directs, sans menu déroulant ni popup
  function arpCible(i, C, set) {
    const CE = CIBLES(i), cur = String(C.dest || ''), dedans = CE.some((x) => x.v === cur);
    const cible = seg(CE, dedans ? cur : '·', (v) => set({ dest: v }));
    return [cible];
  }

  // ---------- écran ----------
  function build() {
    // en-tête : piste jouée, octave, mode d'enregistrement
    // [PISTE] chaque touche dit SON numéro de piste (T1 … T8) et, dessous, le moteur (module) qui y tourne.
    // Sans le numéro, les libellés (FM, VOIX, 303, ANIMAUX…) se lisaient comme des modules et non comme des pistes.
    const tk = [], tkMod = [];
    for (let i = 0; i < 8; i++) {
      const mod = h('i', {}, TB.NAMES[i]);
      const b = key(54, 44, 'k_sel', 'k_sel_on', h('span', { class: 'kb-tl' }, h('b', {}, 'T' + (i + 1)), mod),
        { aria: 'Piste ' + (i + 1) + ' · ' + TB.NAMES[i] });
      b.classList.add('kb-trackbtn');
      press(b, { tap: () => { CTRL.fire('sel:' + i); CTRL.audition(i); } }); tk.push(b); tkMod.push(mod);
    }
    const octV = h('span', { class: 'kb-oct' }, '');
    const oL = key(44, 44, 'k_small', 'k_small_on', '◀', { icon: true, aria: 'Octave plus grave' }), oR = key(44, 44, 'k_small', 'k_small_on', '▶', { icon: true, aria: 'Octave plus aiguë' });
    oL.classList.add('kb-arrow'); oR.classList.add('kb-arrow');
    press(oL, { tap: () => oct(-1) }); press(oR, { tap: () => oct(1) });
    const recK = key(70, 44, 'k_rec', 'k_rec_on', 'REC', { aria: 'Armer la piste choisie' });
    recK.classList.add('kb-actbtn');
    press(recK, { tap: () => { CTRL.fire('arm:' + ST.sel); if (ST.arm[ST.sel] && !TB.playing && KB.mode === 0) toast('PISTE ARMÉE · LANCEZ LA LECTURE ▶ POUR ENREGISTRER EN DIRECT (OU CHOISISSEZ PAS À PAS ICI)'); } });
    const snapK = key(84, 44, 'k_sel', 'k_sel_on', 'SUR GAMME', { aria: 'Ramener les touches sur la gamme' });
    snapK.classList.add('kb-actbtn');
    const memK = key(90, 44, 'k_small', 'k_small_on', 'MÉMOIRE', { aria: 'Mémoire : sons, kits, patterns, motif, songs, projet, boucles, ambiances' });
    memK.classList.add('kb-actbtn');
    press(memK, { tap: () => MEM.open(memK), tip: 'MÉMOIRE : SONS, KITS, PATTERNS, MOTIF, SONGS, PROJET, BOUCLES, AMBIANCES' });
    const ttsK = key(70, 44, 'k_small', 'k_small_on', 'TTS', { aria: 'Text to speech : phrase, voix, écoute, enregistrement sur le pad' });
    ttsK.classList.add('kb-actbtn');
    press(ttsK, { tap: () => {
      if (typeof PAROLE === 'undefined') { toast('TEXTE-PAROLE ABSENT'); return; }
      PAROLE.pop(ttsK);
    }, tip: 'TTS : ÉCRIRE UNE PHRASE, CHOISIR LA VOIX, ÉCOUTER, ENREGISTRER SUR LE PAD' });
    press(snapK, { tap: () => { KB.snap = KB.snap ? 0 : 1; sauver(); if (KB.snap && !tonOn()) toast('ACCORDAGE COUPÉ · CHOISISSEZ UNE GAMME À GAUCHE'); } });
    const head = h('div', { class: 'kb-head' }, h('span', { class: 'sec-t' }, 'PISTE'), ...tk, h('div', { class: 'vsep' }),
      h('span', { class: 'sec-t' }, 'OCTAVE'), oL, octV, oR, h('div', { class: 'vsep' }), recK, snapK);

    // panneau tonalité : posé à plat dans le bandeau de commandes, sans cadre ni surcouche
    const ton = tonalPanel(true);
    const tTitle = h('div', { class: 'kb-deck-title' }, 'TONALITÉ');

    // ---------- 🎮 MODES DE JEU (panneau ajouté dans l'espace libre, sous le bandeau T1-T8) ----------
    // T1-T8 ne sont PAS modifiés : ce panneau pilote uniquement SMART (moteur/modes/smartMode.js).
    let modesBox = null;
    if (typeof SMART !== 'undefined') {
      const seg2 = (opts, cur, on) => { const s = seg(opts.map((o) => ({ n: o[0], v: o[1] })), cur, on); s.classList.add('wrap'); return s; };
      const st = SMART.parametres;
      const MODE_ORDER = [['NOTE', 'note'], ['ACCORD', 'accord'], ['STRUM', 'strum'], ['AUTO', 'auto'], ['ÉVOLUTION', 'evolution'], ['TAMBOUR', 'tambour']];
      const modesRow = seg2(MODE_ORDER, SMART.mode, (v) => {
        SMART.setMode(v); CTRL.emit('state', 'modes'); toast('MODE ' + v.toUpperCase() + (v === 'note' ? ' · CLAVIER CLASSIQUE' : ''));
      });
      // [MODE NOTE] un vrai contenu à gauche pour ne pas laisser la colonne vide
      const smNote = h('div', { class: 'sm-sub' },
        h('div', { class: 'tn-k sm' }, 'MODE NOTE'),
        h('div', { class: 'tn-note' }, 'Le clavier joue la note brute de la piste choisie. Activez SUR GAMME pour ramener les touches sur la gamme.'),
        h('div', { class: 'tn-note' }, 'Glissez le doigt d’une touche à l’autre pour un glissando ; touchez plus bas pour plus de vélocité.'),
        h('div', { class: 'tn-note' }, 'Plusieurs doigts peuvent jouer ensemble.'));
      const accordInfo = h('div', { class: 'tn-note' }, '');
      const smAccord = h('div', { class: 'sm-sub' });
      smAccord.append(h('div', { class: 'tn-k sm' }, 'TYPE D’ACCORD'),
        seg2([['Root', 'root'], ['1er', '1er'], ['2ème', '2ème'], ['7ème', '7ème'], ['9ème', '9ème'], ['Arpège', 'arpège']], st.accordType, (v) => { st.accordType = v; }),
        h('div', { class: 'tn-k sm' }, 'VOICING'),
        seg2([['Bloc', 'bloc'], ['Ouvert', 'ouvert'], ['Serré', 'serré'], ['Spread', 'spread']], st.voicing, (v) => { st.voicing = v; }),
        h('div', { class: 'tn-k sm' }, 'DURÉE'),
        seg2([['25 %', 0.25], ['50 %', 0.5], ['75 %', 0.75], ['100 %', 1]], st.duree, (v) => { st.duree = v; }),
        accordInfo);
      // [STRUM] motif de coups et vitesse : valeurs de départ reprises du préréglage du son actif
      const stS = st.strum || (st.strum = { pattern: 'down-up', speed: '8th' });
      const strumInfo = h('div', { class: 'tn-note' }, '');
      const smStrum = h('div', { class: 'sm-sub' });
      let strumSig = '';
      const drawStrum = () => {
        smStrum.textContent = '';
        const motif = seg([['DESCENDANT', 'down'], ['MONTANT', 'up'], ['DESCENDANT-MONTANT', 'down-up'], ['MONTANT-DESCENDANT', 'up-down']].map((o) => ({ n: o[0], v: o[1] })), stS.pattern, (v) => { stS.pattern = v; drawStrum(); });
        motif.classList.add('wrap');
        const vitesse = seg([['1/8', '8th'], ['1/16', '16th'], ['1/8 T', '8th-triplet'], ['1/16 T', '16th-triplet']].map((o) => ({ n: o[0], v: o[1] })), stS.speed, (v) => { stS.speed = v; drawStrum(); });
        vitesse.classList.add('wrap');
        smStrum.append(h('div', { class: 'tn-k sm' }, 'MOTIF'), motif, h('div', { class: 'tn-k sm' }, 'VITESSE'), vitesse, strumInfo);
        strumSig = stS.pattern + '|' + stS.speed;
      };
      drawStrum();
      const autoInfo = h('div', { class: 'tn-note' }, '');
      const smAuto = h('div', { class: 'sm-sub' });
      smAuto.append(h('div', { class: 'tn-k sm' }, 'STYLE'),
        seg2([['Orchestre', 'orchestre'], ['Jazz', 'jazz'], ['Cinéma', 'cinema'], ['World', 'world']], st.style, (v) => { st.style = v; SMART._autoStart(); }),
        h('div', { class: 'tn-k sm' }, 'PISTES ACCOMPAGNÉES'),
        seg2([['Piste 1', '1'], ['Piste 7', '7'], ['Batterie', 'batterie'], ['Toutes', 'toutes']], st.pistes, (v) => { st.pistes = v; }),
        h('div', { class: 'tn-k sm' }, 'RÔLE DU CLAVIER'),
        seg2([['Guide', 'guide'], ['Accord', 'accord'], ['Mélodie', 'melodie'], ['Basse', 'basse']], st.role, (v) => { st.role = v; }),
        autoInfo);
      const smEvo = h('div', { class: 'sm-sub' });
      const evoInfo = h('span', { class: 'tn-note' }, '');
      const coupeBtn = h('button', { class: 'sbtn' }, 'TOUT COUPER');   // reset : même geste que la SÉCURITÉ existante
      press(coupeBtn, { tap: () => { SMART.evolutionLayerReset(); toast('COUCHES COUPÉES'); } });
      smEvo.append(h('div', { class: 'tn-k sm' }, 'ACCUMULATION'),
        seg2([['Cumul', 'cumul'], ['Remplace', 'remplace'], ['Fusion', 'fusion']], st.accumulation, (v) => { st.accumulation = v; }),
        h('div', { class: 'tn-k sm' }, 'COMPLEXITÉ MAX'),
        seg2([['Simple', 'simple'], ['Modéré', 'modere'], ['Riche', 'riche'], ['Maxi', 'maxi']], st.complexite, (v) => { st.complexite = v; }),
        h('div', { class: 'tn-row' }, h('span', { class: 'tn-k sm' }, 'RESET'), coupeBtn, evoInfo));
      // ---------- TAMBOUR : fonctions live sur une piste batterie ----------
      const smTambour = h('div', { class: 'sm-sub' });
      const tambourInfo = h('div', { class: 'tn-note' }, '');
      const stT = st.tambour || (st.tambour = { roulement: 2, flam: 0.4, ghost: 0, accent: 0.5 });
      const fillBtn = h('button', { class: 'sbtn' }, 'FILL');
      press(fillBtn, { tap: () => {
        const i = ST.sel, kv = ETAT.kit.v[i];
        if (kv.type !== 'drum') { toast('CHOISISSEZ UNE PISTE BATTERIE POUR LE REMPLISSAGE'); return; }
        if (!TB.ctx) { toast('TOUCHEZ L’ÉCRAN DE DÉMARRAGE POUR ALLUMER LE SON'); return; }
        const n = SMART.lastNote != null ? SMART.lastNote : baseOf(i), fig = SMART.genererFill(n);
        planifierTambour(i, fig, 0.9);
        // [SMART] en direct sur une piste armée, le FILL s'écrit comme une figure dans le pas courant.
        if (TB.playing && (ST.arm[i] || ST.rec || ST.recHold)) CTRL.record(i, n, 0.9, false, fig.notes);
      } });
      smTambour.append(
        h('div', { class: 'tn-k sm' }, 'ROULEMENT'),
        seg2([['1', 1], ['2', 2], ['4', 4], ['8', 8]], stT.roulement, (v) => { stT.roulement = v; }),
        h('div', { class: 'tn-k sm' }, 'FLAM'),
        seg2([['OFF', 0], ['LÉGER', 0.45], ['FORT', 0.8]], stT.flam, (v) => { stT.flam = v; }),
        h('div', { class: 'tn-k sm' }, 'GHOST'),
        seg2([['OFF', 0], ['LÉGER', 0.35], ['FORT', 0.7]], stT.ghost, (v) => { stT.ghost = v; }),
        h('div', { class: 'tn-k sm' }, 'ACCENT'),
        seg2([['OFF', 0], ['MOYEN', 0.5], ['FORT', 1]], stT.accent, (v) => { stT.accent = v; }),
        h('div', { class: 'tn-row' }, h('span', { class: 'tn-k sm' }, 'REMPLISSAGE'), fillBtn),
        tambourInfo);
      const sl = (label, k) => {
        const val = h('span', { class: 'sm-v' }, Math.round(st[k] * 100) + '%');
        const inp = h('input', { type: 'range', min: 0, max: 100, value: Math.round(st[k] * 100) });
        inp.addEventListener('input', () => { st[k] = (+inp.value) / 100; val.textContent = inp.value + '%'; });
        return h('div', { class: 'sm-slider' }, h('label', {}, label), inp, val);
      };
      const smParams = h('div', { class: 'sm-params' }, sl('INTENSITY', 'intensity'), sl('SWING', 'swing'), sl('HUMANIZE', 'humanize'));
      modesBox = h('div', { class: 'kb-pane kb-pane-modes sm-scr' }, modesRow, smNote, smAccord, smStrum, smAuto, smEvo, smTambour, smParams);
      modesBox.sync = () => {
        [...modesRow.children].forEach((b, k) => b.classList.toggle('on', MODE_ORDER[k][1] === SMART.mode));
        smNote.style.display = SMART.mode === 'note' ? '' : 'none';
        smAccord.style.display = SMART.mode === 'accord' ? '' : 'none';
        smStrum.style.display = SMART.mode === 'strum' ? '' : 'none';
        smAuto.style.display = SMART.mode === 'auto' ? '' : 'none';
        smEvo.style.display = SMART.mode === 'evolution' ? '' : 'none';
        smTambour.style.display = SMART.mode === 'tambour' ? '' : 'none';
        smParams.style.display = '';   // les réglages restent visibles : la colonne droite ne se vide jamais
        modesBox.classList.toggle('mode-on', !!SMART.actif);
        evoInfo.textContent = SMART.mode === 'evolution' ? SMART.couches.length + ' / ' + SMART.complexiteMax + ' COUCHES' : '';
        const drum = ETAT.kit.v[ST.sel].type === 'drum';
        accordInfo.textContent = drum ? 'PISTE BATTERIE : 1ER = FLAM · 2ÈME = DOUBLE · 7ÈME = ROULEMENT · 9ÈME = LONG · ARPÈGE = FILL.' : '';
        strumInfo.textContent = drum ? 'PISTE BATTERIE : LE MODE STRUM JOUE UN COUP SIMPLE.' : 'UNE TOUCHE JOUE L’ACCORD ÉGRENÉ SELON LE MOTIF ET LA VITESSE. LE PRÉRÉGLAGE DE LA PISTE FOURNIT LES VALEURS DE DÉPART.';
        if (stS.pattern + '|' + stS.speed !== strumSig) drawStrum();
        autoInfo.textContent = drum ? 'PISTE BATTERIE : LE STYLE CHOISI GÉNÈRE UN MOTIF RÉPÉTÉ SUR CETTE PISTE.' : '';
        tambourInfo.textContent = drum
          ? 'ROULEMENT = SUITE DE COUPS · FLAM = NOTE DE GRÂCE · GHOST = COUPS ÉTOUFFÉS · ACCENT = CONTRASTE.'
          : 'FONCTIONS TAMBOUR : CHOISISSEZ UNE PISTE BATTERIE' + (TB.perimetre && TB.perimetre.routage === 'rythme' ? '' : ' (T1–T4)') + '.';
      };
      modesBox.sync();
    }

    // panneau enregistrement
    const modeSeg = h('div', { class: 'kb-slot' });
    const drawMode = () => { modeSeg.textContent = ''; modeSeg.append(seg(['EN DIRECT', 'PAS À PAS'], KB.mode, (v) => { KB.mode = v; sauver(); drawMode(); })); };
    drawMode();
    const gtSeg = seg(GT.map((g) => ({ n: String(g).replace('0.25', '¼').replace('0.5', '½'), v: g })), KB.gt, (v) => { KB.gt = v; sauver(); });
    const curV = h('span', { class: 'kb-lcd' }, ''), help = h('div', { class: 'tn-note' }, '');
    const mv = (d) => { const L = Math.max(1, TB.S.pat.t[ST.sel].len); KB.step = ((KB.step + d) % L + L) % L; };
    const rest = () => { const T = TB.S.pat.t[ST.sel], L = Math.max(1, T.len), k = KB.step % L; T.s[k].on = 0; T.s[k].acc = 0; mv(1); save(); };
    const bL = h('button', { class: 'sbtn sq' }, '◀'), bR = h('button', { class: 'sbtn sq' }, '▶'), bS = h('button', { class: 'sbtn' }, 'SILENCE');
    const strip = h('div', { class: 'kb-strip' }), cells = [];
    for (let c = 0; c < 16; c++) {
      const b = h('div', { class: 'kb-cell' }, h('b', {}, String(c + 1)), h('span', {}, ''));
      press(b, { tap: () => { const L = TB.S.pat.t[ST.sel].len, k = Math.floor(KB.step / 16) * 16 + c; if (k < L) KB.step = k; } });
      strip.append(b); cells.push(b);
    }
    const recBody = h('div', { class: 'rec-body' },
      h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'MODE'), modeSeg),
      h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'CURSEUR'), bL, curV, bR, bS),
      strip,
      h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'DURÉE (PAS)'), gtSeg),
      help);
    press(bL, { tap: () => mv(-1) }); press(bR, { tap: () => mv(1) }); press(bS, { tap: rest });

    // panneau arpège (toutes les pistes synthé) : les touches tenues forment l'accord que l'arpège égrène, calé sur le tempo (voir sources/moteur/21-arpege.js)
    const aBody = h('div', { class: 'arp-body' });
    const GATES = [0.25, 0.5, 0.75, 1];
    // [CLAVIER INTÉGRÉ] ENREGISTREMENT, ARPÈGE et MODES DE JEU sont des vues du même bandeau à plat
    // (plus de cadres séparés) ; l'onglet ARPÈGE est créé plus bas avec les autres vues.
    let vArp = null;
    let aSig = '';
    const arpSync = () => {
      const i = ST.sel, syn = ETAT.kit.v[i].type !== 'drum', C = syn ? TB.arp.get(i) : null;
      // libellé fixe : seul le voyant change, pour que la barre de menus ne bouge pas quand l'arpège tourne
      if (vArp) vArp.classList.toggle('arp-on', !!(C && C.on));
      const sig = i + '|' + (C ? JSON.stringify(C) : '-'); if (sig === aSig) return; aSig = sig; aBody.textContent = '';
      if (!C) { aBody.append(h('div', { class: 'tn-note' }, 'L’ARPÈGE JOUE SUR TOUTES LES PISTES SYNTHÉ (1 À 8) : CHOISISSEZ UNE PISTE SYNTHÉ OU ÉCHANTILLON.')); return; }
      const set = (o) => { TB.arp.set(i, o); TB.save(); };
      const row = (k, ...c) => h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, k), ...c);
      const g = GATES.reduce((a, b) => (Math.abs(b - C.gate) < Math.abs(a - C.gate) ? b : a));
      const modes = seg(TB.arp.MODES, C.mode, (v) => set({ mode: v })); modes.classList.add('wrap');
      const [cible, autre] = arpCible(i, C, set);
      // [SÉCURITÉ] une note tenue peut survivre à un STOP quand MAINTIEN est actif : ce bouton coupe TOUT
      // (moteur, arpèges, MIDI) sans avoir à quitter l'écran ni à retrouver le panneau RÉGLAGES.
      const coupe = h('button', { class: 'sbtn' }, 'TOUT COUPER');
      press(coupe, { tap: () => { MIDI.panic(); toast('NOTES COUPÉES'); } });
      const rows = [
        row('SÉCURITÉ', coupe),
        row('ARPÈGE', seg(['NON', 'OUI'], C.on, (v) => set({ on: v })), h('span', { class: 'tn-k sm' }, 'MAINTIEN'), seg(['NON', 'OUI'], C.latch, (v) => set({ latch: v }))),
        row('MODE', modes),
        row('VITESSE', seg(TB.arp.RATES, C.rate, (v) => set({ rate: v }))),
        row('OCTAVES', seg(['1', '2', '3', '4'].map((n, k) => ({ n, v: k + 1 })), C.oct, (v) => set({ oct: v }))),
        row('CIBLE', cible, autre)];
      // la durée d'une note n'a pas de sens quand l'arpège pilote un réglage
      if (!C.dest) rows.push(row('DURÉE', seg(GATES.map((x) => ({ n: Math.round(x * 100) + ' %', v: x })), g, (v) => set({ gate: v }))));
      aBody.append(...rows);
    };

    // clavier : zone SÉQUENCES (16 touches, de do à ré♯ : 4 pages de 16 pour les 64 séquences), puis le clavier normal
    const kbd = h('div', { class: 'kbd', role: 'group', 'aria-label': 'Clavier' });
    kbd._tip = 'CLAVIER de la piste choisie · haut de la touche = doux, bas = fort · glisser = glissando · plusieurs doigts\nSMC page CLAVIER : 4 rangées = 4 octaves de la gamme · ordinateur : A W S E D F T G Y H U J K O L P';
    let W = 1108, HH = 330, bh = HH * 0.6; const ZW = 9;
    let keys = [], zsig = '', kbdBox = null;
    function layout() {
      kbd.textContent = ''; keys = []; lastSig = ''; zsig = '';
      const z = !!ST.kbZone, gap = z ? 16 : 0, nw = NW + (z ? ZW : 0), ww = (W - gap) / nw, bw = ww * 0.62;
      const X = (w) => w * ww + (z && w >= ZW ? gap : 0);
      const base = z ? Math.max(0, Math.min(3, ST.kbZonePage | 0)) * 16 : 0;
      if (z) {
        for (let w = 0; w < ZW; w++) {
          const k = 12 * Math.floor(w / 7) + WPC[w % 7];
          const hue = (((k % 12) + 12) % 12) * 30;
          const e = h('div', { class: 'kw zq', style: `left:${X(w).toFixed(2)}px;width:${(ww - 3).toFixed(2)}px;--kb-c:hsl(${hue},100%,55%)` }, h('i', { class: 'zled' }), h('b', {}, String(base + k + 1)), h('span', {}, ''));
          kbd.append(e); keys.push({ e, seq: base + k, black: false, x0: X(w), x1: X(w) + ww });
        }
        for (let w = 0; w < ZW; w++) {
          const b = BPC[w % 7]; if (b < 0) continue; const k = 12 * Math.floor(w / 7) + b; if (k > 15) continue;
          const hue = (((k % 12) + 12) % 12) * 30, x = X(w) + ww - bw / 2, e = h('div', { class: 'kb zq', style: `left:${x.toFixed(2)}px;width:${bw.toFixed(2)}px;--kb-c:hsl(${hue},100%,55%)` }, h('i', { class: 'zled' }), h('b', {}, String(base + k + 1)));
          kbd.append(e); keys.push({ e, seq: base + k, black: true, x0: x, x1: x + bw });
        }
        kbd.append(h('div', { class: 'kb-split', style: `left:${(X(ZW) - gap).toFixed(2)}px;width:${gap}px` }));
      }
      const o = z ? ZW : 0;
      for (let w = 0; w < NW; w++) {
        const off = 12 * Math.floor(w / 7) + WPC[w % 7], hue = (((off % 12) + 12) % 12) * 30;
        const e = h('div', { class: 'kw', style: `left:${X(o + w).toFixed(2)}px;width:${(ww - 3).toFixed(2)}px;--kb-c:hsl(${hue},100%,55%)` }, h('i', { class: 'dot' }), h('span', {}, ''));
        kbd.append(e); keys.push({ e, w, black: false, off, x0: X(o + w), x1: X(o + w) + ww });
      }
      for (let w = 0; w < NW - 1; w++) {
        const b = BPC[w % 7]; if (b < 0) continue;
        const off = 12 * Math.floor(w / 7) + b, hue = (((off % 12) + 12) % 12) * 30, x = X(o + w) + ww - bw / 2;
        const e = h('div', { class: 'kb', style: `left:${x.toFixed(2)}px;width:${bw.toFixed(2)}px;--kb-c:hsl(${hue},100%,55%)` }, h('i', { class: 'dot' }));
        kbd.append(e); keys.push({ e, w, black: true, off, x0: x, x1: x + bw });
      }
      kbd.append(h('div', { class: 'kb-felt' }));
      kbd.classList.toggle('zone', z);
    }
    // [CLAVIER] le clavier prend toute la place que lui laisse la dalle : sa taille suit la zone disponible
    function fit() {
      if (!kbdBox) return;
      const cs = getComputedStyle(kbdBox), pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
      const w = Math.round(kbdBox.clientWidth), h = Math.round(kbdBox.clientHeight - pt - pb);
      if (w < 120 || h < 80) return;
      if (w === W && Math.abs(h - HH) < 0.6) return;
      W = w; HH = h; bh = HH * 0.6;
      kbd.style.width = W + 'px'; kbd.style.height = HH + 'px';
      layout();
    }
    const at = (ev) => {
      const r = kbd.getBoundingClientRect(), x = (ev.clientX - r.left) * W / Math.max(1, r.width), y = (ev.clientY - r.top) * HH / Math.max(1, r.height);
      if (x < 0 || x >= W || y < 0 || y > HH) return null;
      if (y < bh) for (const k of keys) if (k.black && x >= k.x0 && x < k.x1) return { k, vel: 0.3 + 0.7 * clamp(y / bh) };
      for (const k of keys) if (!k.black && x >= k.x0 && x < k.x1) return { k, vel: 0.3 + 0.7 * clamp(y / HH) };
      return null;
    };
    // une touche de la zone : toucher = jouer la séquence (à la mesure suivante pendant la lecture) ; appui long = enregistrer / vider
    const zp = new Map();
    function zoneMenu(k) {
      const z = keys.find((x) => x.seq === k); if (!z) return;
      pop(z.e, (p) => {
        const full = !!TB.bank.list[k];
        p.append(h('div', { class: 'pop-t' }, 'SÉQUENCE ' + (k + 1) + (TB.bank.slot === k ? ' (EN COURS)' : full ? '' : ' (VIDE)')),
          h('div', { class: 'pop-row' }, pbtn('JOUER', () => { CTRL.fire('seqslot:' + k); UI.closePop(); }),
            pbtn('ENREGISTRER LA SÉQUENCE EN COURS ICI', () => { TB.bank.store(k); toast('SÉQUENCE EN COURS → ' + (k + 1)); UI.closePop(); }),
            full ? pbtn('VIDER', () => { TB.bank.clear(k); toast('EMPLACEMENT ' + (k + 1) + ' VIDÉ'); UI.closePop(); }, 'warn') : null));
      }, { cls: 'clavier-pop' });
    }
    const curKey = new Map();
    kbd.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return; e.preventDefault(); e.stopPropagation();
      try { kbd.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      const a = at(e); if (!a) return;
      if (a.k.seq != null) {
        const z = { k: a.k.seq, e: a.k.e, long: false };
        z.timer = setTimeout(() => { z.long = true; a.k.e.classList.remove('on'); zoneMenu(z.k); }, 480);
        a.k.e.classList.add('on'); zp.set(e.pointerId, z); return;
      }
      curKey.set(e.pointerId, a.k); start(e.pointerId, baseOf(ST.sel) + a.k.off, a.vel);
    });
    kbd.addEventListener('pointermove', (e) => {
      if (zp.has(e.pointerId) || !curKey.has(e.pointerId)) return;
      const a = at(e); if (!a || a.k === curKey.get(e.pointerId)) return;
      stop(e.pointerId); curKey.set(e.pointerId, a.k);
      if (a.k.seq == null) start(e.pointerId, baseOf(ST.sel) + a.k.off, a.vel);
    });
    const end = (e) => {
      const z = zp.get(e.pointerId);
      if (z) { zp.delete(e.pointerId); clearTimeout(z.timer); z.e.classList.remove('on'); if (!z.long && e.type === 'pointerup') CTRL.fire('seqslot:' + z.k); return; }
      if (!curKey.has(e.pointerId)) return; curKey.delete(e.pointerId); stop(e.pointerId);
    };
    kbd.addEventListener('pointerup', end); kbd.addEventListener('pointercancel', end); kbd.addEventListener('lostpointercapture', end);
    kbd.addEventListener('contextmenu', (e) => e.preventDefault());

    // clavier d'ordinateur (positions physiques)
    const CODES = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
    document.addEventListener('keydown', (e) => {
      const clavPage = ST.tab === 'clavier' || (ST.tab === 'pistes' && typeof PAGES !== 'undefined' && PAGES.cur && PAGES.cur() === 'clav' && !document.documentElement.classList.contains('p4'));
      if (!clavPage || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.code === 'KeyZ') { oct(-1); return; } if (e.code === 'KeyX') { oct(1); return; }
      const k = CODES.indexOf(e.code); if (k < 0) return;
      e.preventDefault(); start('k' + e.code, baseOf(ST.sel) + k, 0.8);
    });
    document.addEventListener('keyup', (e) => { if (KB.act.has('k' + e.code)) stop('k' + e.code); });
    window.addEventListener('blur', () => { for (const pid of [...KB.act.keys()]) stop(pid); curKey.clear(); });

    const zoneK = key(84, 44, 'k_sel', 'k_sel_on', 'SÉQ. 1–16', { aria: 'Zone séquences en bas du clavier (appui long : page suivante)' });
    zoneK.classList.add('kb-actbtn');
    press(zoneK, { tap: () => { ST.kbZone = ST.kbZone ? 0 : 1; layout(); CTRL.saveSoon(); },
      long: () => { ST.kbZone = 1; ST.kbZonePage = ((ST.kbZonePage | 0) + 1) % 4; layout(); CTRL.saveSoon(); const b = (ST.kbZonePage | 0) * 16 + 1; toast('SÉQUENCES ' + b + '–' + (b + 15)); } });
    // ÉPINGLER : le clavier reste affiché en bandeau sur les autres écrans (et continue à jouer la piste choisie)
    const pinK = key(84, 44, 'k_sel', 'k_sel_on', 'ÉPINGLER', { aria: 'Garder le clavier affiché sur les autres écrans' });
    pinK.classList.add('kb-actbtn');
    // le bandeau lui-même est le composant clavier du kit (ui-base.js), pas cet écran : ÉPINGLER = action CTRL « kbpin » (apprenable)
    press(pinK, { tap: () => CTRL.fire('kbpin'), id: 'kbpin' });
    // [UNE SEULE LIGNE] MÉMOIRE et TTS rejoignent les autres commandes dans l'en-tête compact.
    head.append(zoneK, pinK, memK); if (typeof PAROLE !== 'undefined') head.append(ttsK);
    // [CLAVIER INTÉGRÉ] un seul bandeau de commandes, à plat : TONALITÉ, ENREGISTREMENT, ARPÈGE et
    // MODES DE JEU sont des vues posées dans la même surface, sans cadres ni panneaux superposés.
    const panes = [
      { id: 'accords', label: 'ACCORDS', el: ton },
      { id: 'enreg', label: 'ENREGISTREMENT', el: recBody },
      { id: 'arpege', label: 'ARPÈGE', el: aBody }
    ];
    if (modesBox) panes.push({ id: 'modes', label: 'MODES DE JEU', el: modesBox });
    const showView = (id) => {
      KB.view = id;
      panes.forEach((p) => { p.el.classList.toggle('on', p.id === id); p.tab.classList.toggle('on', p.id === id); p.tab.setAttribute('aria-selected', p.id === id ? 'true' : 'false'); });
      if (id === 'arpege') arpSync();
      deck.scrollTop = 0;   // chaque menu s'ouvre en haut, sans rester sur un défilement hérité du précédent
    };
    const views = panes.map((p) => {
      p.el.classList.add('kb-pane', 'kb-pane-' + p.id);
      p.tab = h('button', { class: 'kb-view', role: 'tab', 'aria-selected': 'false' }, p.label);
      if (p.id === 'arpege') p.tab._tip = 'ARPÈGE de la piste choisie (1 à 8, hors batterie) · les touches tenues (écran, clavier MIDI, SMC) forment l’accord · MAINTIEN : l’accord reste après avoir lâché';
      press(p.tab, { tap: () => showView(p.id) });
      return p.tab;
    });
    vArp = panes.find((p) => p.id === 'arpege').tab;
    const viewbar = h('div', { class: 'kb-views', role: 'tablist' }, tTitle, ...views);
    const deck = h('div', { class: 'kb-deck' }, ...panes.map((p) => p.el));
    const mid = h('div', { class: 'kb-mid' }, viewbar, deck);
    showView(panes.some((p) => p.id === KB.view) ? KB.view : 'accords');
    const kbdCase = h('div', { class: 'kbd-case' }, kbd);
    kbdBox = kbdCase;
    const el = h('section', { class: 'scr clav' }, head, mid, kbdCase);
    let lastSig = '';
    layout();
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => fit()); ro.observe(kbdCase); }
    return {
      el,
      stopAll() {
        for (const pid of [...KB.act.keys()]) stop(pid);
        for (const [pid, z] of [...zp]) { clearTimeout(z.timer); z.e.classList.remove('on'); zp.delete(pid); }
        curKey.clear();
      },
      frame() {
        fit();
        const i = ST.sel, kv = ETAT.kit.v[i], baseRaw = baseOf(i), base = baseRaw + pageTranches(kv), T = TB.S.pat.t[i], L = Math.max(1, T.len);
        tk.forEach((b, n) => b.setOn(n === i));
        tkMod.forEach((m, n) => { const t = TB.NAMES[n]; if (m.textContent !== t) m.textContent = t; });   // le moteur de la piste change → l'étiquette suit
        recK.setOn(!!ST.arm[i]); snapK.setOn(!!KB.snap && tonOn()); zoneK.setOn(!!ST.kbZone); pinK.setOn(!!ST.kbPin);
        { const b = (Math.max(0, Math.min(3, ST.kbZonePage | 0)) * 16) + 1; zoneK.setLabel('SÉQ. ' + b + '–' + (b + 15)); }
        // zone séquences : en cours (allumée), en attente (clignote), pleine (point), vide
        if (ST.kbZone) {
          const L = TB.bank.list, cur = TB.bank.slot, pd = TB.bank.pending, bl = Math.floor(performance.now() / 250) % 2;
          const zs = cur + '|' + pd + '|' + bl + '|' + L.map((x) => (x ? 1 : 0)).join('');
          if (zs !== zsig) { zsig = zs; for (const k of keys) if (k.seq != null) { k.e.classList.toggle('full', !!L[k.seq]); k.e.classList.toggle('cur', k.seq === cur); k.e.classList.toggle('pend', k.seq === pd && !!bl); } }
        }
        octV.textContent = noteName(base) + '–' + noteName(base + 24);
        ton.sync(); arpSync(); if (modesBox) modesBox.sync(); { const T0 = TB.tonal.get(), t = 'TONALITÉ · ' + (T0.on ? N()[T0.root] + ' ' + TB.tonal.SCALES[T0.sc].n.toUpperCase() : 'COUPÉE'); if (tTitle.textContent !== t) tTitle.textContent = t; }
        if (KB.step >= L) KB.step = 0;
        curV.textContent = 'PAS ' + (KB.step + 1) + ' / ' + L;
        // touches : gamme, racine, enfoncées
        const pressed = new Set(); for (const a of KB.act.values()) if (a.i === i) pressed.add(a.note - baseRaw);
        const t0 = TB.tonal.get(), sig = [i, base, t0.on, t0.root, t0.sc, KB.snap, ETAT.kit.v[i].mr, [...pressed].join(',')].join('|');
        if (sig !== lastSig) {
          lastSig = sig;
          for (const k of keys) {
            if (k.seq != null) continue;
            const n = base + k.off, pc = ((n % 12) + 12) % 12, inn = TB.tonal.inKey(n);
            k.e.classList.toggle('on', pressed.has(k.off));
            k.e.classList.toggle('in', !!t0.on && inn); k.e.classList.toggle('root', !!t0.on && pc === t0.root);
            k.e.classList.toggle('out', !!t0.on && !!KB.snap && !inn);
            if (!k.black) k.e.lastChild.textContent = pc === 0 ? noteName(n) : N()[pc];
          }
        }
        // bande des 16 pas autour du curseur
        const pg = Math.floor(KB.step / 16) * 16, pos = ST.pos[i];
        cells.forEach((c, n) => {
          const k = pg + n, st = T.s[k], inL = k < L;
          const txt = inL && st.on ? (kv.type === 'drum' ? (st.nt ? (st.nt > 0 ? '+' : '') + st.nt : '●') : noteName(TB.tonal.stepNote(i, st.nt || 0))) : '';
          c.lastChild.textContent = txt; c.firstChild.textContent = String(k + 1);
          c.classList.toggle('cur', KB.mode === 1 && k === KB.step); c.classList.toggle('on', inL && !!st.on);
          c.classList.toggle('x', !inL); c.classList.toggle('ph', TB.playing && pos === k);
        });
        help.textContent = KB.mode === 1
          ? (TB.playing ? 'PAS À PAS fonctionne à l’arrêt : arrêtez la lecture (■) pour saisir.' : 'Chaque note jouée remplit le pas sous le curseur, puis le curseur avance. SILENCE = pas vide.')
          : (ST.arm[i] ? (TB.playing ? 'Enregistrement en direct sur T' + (i + 1) + ' : jouez, la durée tenue est gardée.' : 'Piste armée : lancez la lecture ▶ pour enregistrer.') : 'Touchez REC pour armer la piste, puis lancez la lecture ▶.');
      },
      enter() { lastSig = ''; }
    };
  }
  return { build, tonalPop, tonalPanel, start, stop, baseOf, ancreClavier, oct, KB, arpCible, smartKeyNote, sauver, charger };
})();
