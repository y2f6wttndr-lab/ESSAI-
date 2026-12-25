/* TAMBOUR·5 — écran FACEPLATE : 16 PADS, MATRICE, CLAVIER et ÉDITION à fenêtres
 * déplaçables/redimensionnables, DANS l'écran CRT du mode 4 PISTES.
 * Aucune surcouche au-dessus de la façade : tout est dans .p4e.
 * Licence : GPL-3.0 (voir CREDITS.md). */
const FACEPLATE = (() => {
  'use strict';
  const CLE = 'tambour5.faceplate.cadres', CLEM = 'tambour5.faceplate.mode';
  const UX = 686 / 20, UY = 666 / 20;
  // mêmes couleurs de rangée que la matrice du MIXEUR en paysage (ui-pistes.js) : T1 rouge … T8 rose
  const ROWC = ['#FF4040', '#FF8A1E', '#FFD21C', '#46E04A', '#1FD6EA', '#3D7DFF', '#A55CFF', '#FF4FB8'];
  const MODS = [
    { id: 'acid', n: '303' }, { id: 'bassline', n: 'BLN' },
    { id: 'sample', n: 'SAMPLES' }, { id: 'tts', n: 'TTS' },
  ];
  const DEF = [
    { m: 'acid', x: 1, y: 1, w: 16, h: 15 },
    { m: 'bassline', x: 18, y: 1, w: 16, h: 15 },
    { m: 'sample', x: 1, y: 17, w: 16, h: 15 },
    { m: 'tts', x: 18, y: 17, w: 16, h: 15 },
  ];
  const lireCadres = () => {
    try {
      const d = JSON.parse(STORE.lireTexte(CLE) || '[]');
      if (Array.isArray(d) && d.length === 4 && d.every((c) => c && c.m && MODS.some((m) => m.id === c.m))) {
        return d.map((c) => ({ m: c.m, x: +c.x || 0, y: +c.y || 0, w: Math.max(6, +c.w || 16), h: Math.max(6, +c.h || 15) }));
      }
    } catch (e) { /* rien */ }
    return DEF.map((c) => Object.assign({}, c));
  };
  let cadres = lireCadres();
  let mode = 'pads';
  try { const m = STORE.lireTexte(CLEM); if (['pads', 'mat', 'keys', 'edit'].includes(m)) mode = m; } catch (e) { /* rien */ }
  // [LIEN] #clavier / #matrice (avec #portrait) ouvrent directement une vue : ...#portrait-clavier, ...#portrait-matrice
  try { if (/(^|[#&])clavier\b/i.test(location.hash)) { mode = 'keys'; STORE.ecrireTexte(CLEM, mode); } } catch (e) { /* rien */ }
  try { if (/(^|[#&])matrice\b/i.test(location.hash)) { mode = 'mat'; STORE.ecrireTexte(CLEM, mode); } } catch (e) { /* rien */ }
  let shell = null, bar = null, views = {}, box = null, btn = null, drag = null, edit = false, layers = null;

  const pct = (v, n) => (v / n * 100).toFixed(3) + '%';
  const apply = (el, c) => {
    el.style.left = pct(c.x, UX); el.style.top = pct(c.y, UY);
    el.style.width = pct(c.w, UX); el.style.height = pct(c.h, UY);
  };
  const save = () => { try { STORE.ecrireTexte(CLE, JSON.stringify(cadres)); } catch (e) { /* plein */ } };
  const trackOf = (m) => {
    if (!window.TB || !TB.S || !ETAT.kit) return -1;
    for (let i = 0; i < 8; i++) if (ETAT.kit.v[i] && ETAT.kit.v[i].type === m) return i;
    return { acid: 2, bassline: 3, sample: 0, tts: 6 }[m] ?? -1;
  };
  const modName = (id) => (MODS.find((m) => m.id === id) || MODS[0]).n;

  // ---------- coquille dans l'écran .p4e ----------
  function creer() {
    const p4 = document.querySelector('.p4e'); if (!p4) return false;
    if (shell && shell.isConnected) return true;
    shell = document.createElement('div'); shell.className = 'fp-shell fp-hidden';
    bar = document.createElement('div'); bar.className = 'fp-modebar';
    [['pads', '16 PADS'], ['mat', 'MATRICE'], ['keys', 'CLAVIER'], ['edit', 'ÉDITION']].forEach(([id, n]) => {
      const b = document.createElement('button'); b.textContent = n; b.dataset.m = id;
      b.addEventListener('click', () => { mode = id; try { STORE.ecrireTexte(CLEM, mode); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-faceplate', e); } update(); });
      bar.append(b);
    });
    views.pads = document.createElement('div'); views.pads.className = 'fp-view fp-pads';
    views.mat = document.createElement('div'); views.mat.className = 'fp-view fp-mat';
    views.keys = document.createElement('div'); views.keys.className = 'fp-view fp-kb';
    views.edit = document.createElement('div'); views.edit.className = 'fp-view fp-edition';
    box = document.createElement('div'); box.className = 'fp-cadres';
    cadres.forEach((c, k) => card(c, k));
    btn = document.createElement('button'); btn.className = 'fp-edit-btn'; btn.textContent = 'ÉDITER';
    btn.addEventListener('click', () => { edit = !edit; btn.textContent = edit ? 'TERMINER' : 'ÉDITER'; box.classList.toggle('fp-edit', edit); [...box.querySelectorAll('.fp-card')].forEach(paint); });
    views.edit.append(box, btn);
    shell.append(bar, views.pads, views.mat, views.keys, views.edit);
    p4.append(shell);
    buildPads(); buildMat(); buildKeys();
    return true;
  }

  // ---------- 16 pads ----------
  function buildPads() {
    views.pads.textContent = '';
    for (let i = 0; i < 16; i++) {
      const b = document.createElement('button'); b.className = 'fp-pad'; b.textContent = String(i + 1);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); b.classList.add('on');
        try { TB.noteOn((typeof ST !== 'undefined' ? ST.sel : 0) | 0, 48 + i, .85); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('ui-faceplate', e); }
        setTimeout(() => { b.classList.remove('on'); try { TB.noteOff((typeof ST !== 'undefined' ? ST.sel : 0) | 0, 48 + i); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('ui-faceplate', e); } }, 180);
      });
      views.pads.append(b);
    }
    const l = document.createElement('div'); l.className = 'fp-view-lab'; l.textContent = '16 PADS · PISTE SÉLECTIONNÉE · NOTES 48–63';
    views.pads.append(l);
  }

  // ---------- matrice : PATTERN (8 pistes) · SONG (64 séquences) · MOTIF (64 pas de la piste) ----------
  let matMode = 'motif', matCells = [], matModeBtns = [], matGrid = null, matPress = null;
  // [TEMPS] repère de temps des mesures : XY (mesure × temps × pas) ⇄ MOTIF (chronomètre du motif), en haut de la matrice
  let matTimeB = null, matTimeOn = true;
  try { matTimeOn = STORE.lireTexte('tambour5.faceplate.temps') !== '0'; } catch (e) { /* rien */ }
  const DIVS = [1, 2, 4, 4 / 3, 3 / 2], MULS = [1, 2, 3, 4, 8];   // mêmes tables que le moteur (moteur.js)
  const MAT_MODES = [['pattern', 'PATTERN'], ['song', 'SONG'], ['motif', 'MOTIF']];
  const matTrack = () => ST.sel | 0;
  const matAt = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest ? t.closest('.fp-mx-c') : null; };
  // [SHIFT] touche SHIFT tenue (écran ou clavier physique) : vider la case au lieu de la jouer / la peindre
  const matShift = (e) => (e && e.shiftKey) || (typeof KIT !== 'undefined' && KIT.shiftOn ? KIT.shiftOn() : !!ST.shift);
  function matClearStep(t, k) {
    const st = TB.S.pat.t[t] && TB.S.pat.t[t].s[k]; if (!st) return false;
    st.on = 0; st.acc = 0; delete st.sm; return true;
  }

  function buildMat() {
    const { h, press } = UI;
    views.mat.textContent = ''; matCells = []; matModeBtns = [];
    const bar = h('div', { class: 'fp-mx-modes' });
    MAT_MODES.forEach(([id, n]) => {
      const b = h('button', { class: 'fp-mx-mode' }, n);
      press(b, { tap: () => { matMode = id; syncMatMode(); matRender(); } });
      bar.append(b); matModeBtns.push(b);
    });
    matTimeB = h('button', { class: 'fp-mx-time', 'aria-label': 'Repère de temps des mesures : mesure · temps · pas, ou chronomètre du motif' }, '');
    press(matTimeB, { tap: () => { matTimeOn = !matTimeOn; try { STORE.ecrireTexte('tambour5.faceplate.temps', matTimeOn ? '1' : '0'); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-faceplate', e); } timeSync(); } });
    const t1 = h('span', { class: 'fp-mx-t' }, ''), t2 = h('span', { class: 'fp-mx-o' }, '');
    const top = h('div', { class: 'fp-mx-top' }, matTimeB, t1, t2);
    matGrid = h('div', { class: 'fp-mx' });
    views.mat.append(bar, top, matGrid);
    views.mat._t = t1; views.mat._o = t2;
    matGrid.addEventListener('pointerdown', matDown);
    matGrid.addEventListener('pointermove', matMove);
    matGrid.addEventListener('pointerup', matUp);
    matGrid.addEventListener('pointercancel', matUp);
    matGrid.addEventListener('lostpointercapture', matUp);
    window.addEventListener('pointerup', matUp);
    window.addEventListener('pointercancel', matUp);
    const abandonMat = () => { if (matPress) { clearTimeout(matPress.timer); matPress = null; } };
    window.addEventListener('blur', abandonMat);
    document.addEventListener('visibilitychange', () => { if (document.hidden) abandonMat(); });
    syncMatMode(); matRender();
  }
  function syncMatMode() { matModeBtns.forEach((b, k) => b.classList.toggle('on', MAT_MODES[k][0] === matMode)); }
  function matRender() {
    const { h } = UI;
    matGrid.textContent = ''; matCells = [];
    matGrid.className = 'fp-mx' + (matMode === 'pattern' ? ' fp-mx-pat' : matMode === 'song' ? ' fp-mx-song' : '');
    if (matMode === 'pattern') {
      for (let t = 0; t < 8; t++) for (let k = 0; k < 16; k++) {
        const b = h('button', { class: 'fp-mx-c', 'data-t': t, 'data-k': k, 'aria-label': 'T' + (t + 1) + ' pas ' + (k + 1) });
        b.style.setProperty('--c', ROWC[t]); matGrid.append(b); matCells.push(b);
      }
    } else if (matMode === 'song') {
      for (let k = 0; k < 64; k++) { const b = h('button', { class: 'fp-mx-c', 'data-k': k, 'aria-label': 'Séquence ' + (k + 1) }, String(k + 1)); matGrid.append(b); matCells.push(b); }
    } else {
      for (let k = 0; k < 64; k++) {
        const b = h('button', { class: 'fp-mx-c', 'data-k': k, 'aria-label': 'Pas ' + (k + 1) });
        b.style.setProperty('--c', ROWC[k >> 3]); matGrid.append(b); matCells.push(b);
      }
    }
    matSync();
  }
  function matSync() {
    const i = matTrack(), T = TB.S.pat.t[i];
    matCells.forEach((b) => {
      const k = +b.dataset.k; b.className = 'fp-mx-c';
      if (matMode === 'song') {
        b.classList.toggle('on', !!TB.bank.list[k]); b.classList.toggle('cur', TB.bank.slot === k); b.textContent = String(k + 1); return;
      }
      if (matMode === 'pattern') {
        const t = +b.dataset.t, TT = TB.S.pat.t[t], len = Math.max(1, TT.len | 0), st = TT.s[k] || {};
        b.classList.toggle('on', !!st.on && k < len); b.classList.toggle('out', k >= len);
        b.classList.toggle('sm', !!(st.on && st.sm && st.sm.length) && k < len);
        b.classList.toggle('rat', !!(st.on && (st.rat | 0) > 1) && k < len);
        b.dataset.rat = String(Math.max(1, Math.min(4, st.rat | 0 || 1)));
        b.classList.toggle('sel', t === i); b.classList.toggle('here', TB.playing && ST.pos[t] === k);
        return;
      }
      const len = Math.max(1, T.len | 0), st = T.s[k] || {}, pos = TB.playing ? ST.pos[i] : -1;
      b.classList.toggle('on', !!st.on && k < len); b.classList.toggle('acc', !!(st.on && st.acc) && k < len);
      b.classList.toggle('sm', !!(st.on && st.sm && st.sm.length) && k < len);
      b.classList.toggle('rat', !!(st.on && (st.rat | 0) > 1) && k < len);
      b.dataset.rat = String(Math.max(1, Math.min(4, st.rat | 0 || 1)));
      b.classList.toggle('out', k >= len); b.classList.toggle('here', k === pos); b.classList.toggle('sel', k === (ST.stepLast | 0));
    });
    const t = matMode === 'song' ? 'SONG · SÉQUENCE ' + ((TB.bank.slot | 0) + 1) + ' · ' + TB.bank.list.filter((x) => x).length + '/64'
      : matMode === 'pattern' ? 'PATTERN · 8 PISTES × 16 PAS · T' + (i + 1) + ' ' + TB.NAMES[i]
        : 'MOTIF · T' + (i + 1) + ' ' + TB.NAMES[i] + ' · ' + Math.max(1, T.len | 0) + ' PAS';
    if (views.mat._t && views.mat._t.textContent !== t) views.mat._t.textContent = t;
    const o = matMode === 'song' ? 'TOUCHER = JOUER · APPUI LONG = RANGER LA SÉQUENCE EN COURS · SHIFT = EFFACER'
      : matMode === 'pattern' ? 'TOUCHER = ALLUMER / ÉTEINDRE · SHIFT = EFFACER'
        : 'TOUCHER = ALLUMER · GLISSER = PEINDRE · SHIFT = EFFACER';
    if (views.mat._o && views.mat._o.textContent !== o) views.mat._o.textContent = o;
    timeSync();
  }
  // ---------- [TEMPS] repère de temps des mesures entre XY et MOTIF (bandeau du haut de la matrice) ----------
  // MODE MESURE (défaut) : où l'on est dans la mesure — mesure depuis ▶ · temps 1–4 · pas du motif — et secondes restantes avant la fin du motif.
  // MODE CHRONO (en touchant le repère) : secondes écoulées depuis le début du motif / durée réelle d'un tour complet, en BPM.
  function stepDur(i) {
    const T = TB.S.pat.t[i];
    return 60 / (TB.S.bpm || 120) / 4 * ((DIVS[T.div] == null ? 1 : DIVS[T.div]) / (MULS[T.mul] == null ? 1 : MULS[T.mul]));
  }
  const fmtT = (s) => { s = Math.max(0, +s || 0); return s < 10 ? s.toFixed(2).replace('.', ',') : s < 60 ? s.toFixed(1).replace('.', ',') : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  function timeSync() {
    if (!matTimeB) return;
    matTimeB.classList.toggle('on', matTimeOn);
    let t = '—';
    try {
      const i = matTrack(), T = TB.S.pat.t[i], len = Math.max(1, T.len | 0), sd = stepDur(i);
      if (matTimeOn) {
        const pos = TB.playing ? (((ST.pos[i] | 0) % len) + len) % len : -1;
        t = TB.playing
          ? '⏱ MESURE ' + (Math.floor(pos / 4) + 1) + ' · TEMPS ' + (pos % 4 + 1) + ' · PAS ' + (pos + 1) + '/' + len + ' · RESTE ' + fmtT(sd * (len - pos))
          : '⏱ ARRÊT · ' + fmtT(sd * len) + ' PAR TOUR · PROCHAIN PAS DANS —';
      } else {
        const pos = TB.playing ? (((ST.pos[i] | 0) % len) + len) % len : 0;
        t = '⏱ ' + fmtT(pos * sd) + ' / ' + fmtT(len * sd) + ' · PAS ' + (pos + 1) + '/' + len + ' · ' + Math.round(TB.S.bpm) + ' BPM';
      }
    } catch (e) { /* rien */ }
    if (matTimeB.textContent !== t) matTimeB.textContent = t;
  }
  function matDown(e) {
    e.preventDefault();
    // [TACTILE] un doigt précédent jamais relâché (capture perdue, app en arrière-plan) ne doit pas bloquer la matrice.
    if (matPress) {
      if (matPress.pid != null && matPress.pid !== e.pointerId && matGrid.hasPointerCapture && matGrid.hasPointerCapture(matPress.pid)) return;   // deuxième doigt : le premier garde la main
      clearTimeout(matPress.timer); matPress = null;
    }
    const c = matAt(e); if (!c) return;
    const k = +c.dataset.k;
    try { matGrid.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
    if (matShift(e)) {
      if (matMode === 'song') {
        if (TB.bank.list[k]) { TB.bank.clear(k); UI.toast('SÉQUENCE ' + (k + 1) + ' VIDÉE'); matSync(); }
        return;
      }
      const t = matMode === 'pattern' ? +c.dataset.t : (ST.sel | 0);
      if (matClearStep(t, k)) {
        ST.stepLast = k; if (t === (ST.sel | 0)) ST.stepRow = k >> 3;
        TB.commit(); TB.save(); matSync();
      }
      return;
    }
    if (matMode === 'song') {
      matPress = { k, long: false, pid: e.pointerId };
      matPress.timer = setTimeout(() => { if (matPress) { matPress.long = true; TB.bank.store(k); TB.save(); UI.toast('SÉQUENCE EN COURS → ' + (k + 1)); matSync(); } }, 520);
      return;
    }
    if (matMode === 'pattern') {
      const t = +c.dataset.t, st = TB.S.pat.t[t].s[k]; st.on = st.on ? 0 : 1; if (!st.on) { st.acc = 0; delete st.sm; } ST.stepLast = k;
      if (t === (ST.sel | 0)) ST.stepRow = k >> 3;
      matPress = { dirty: true, pid: e.pointerId }; matSync(); return;
    }
    const st = TB.S.pat.t[ST.sel | 0].s[k];
    matPress = { v: st && st.on ? 0 : 1, k, pid: e.pointerId };
    const s2 = TB.S.pat.t[ST.sel | 0].s[k]; s2.on = matPress.v; if (!matPress.v) { s2.acc = 0; delete s2.sm; } ST.stepLast = k; ST.stepRow = k >> 3;
    matSync();
  }
  function matMove(e) {
    if (!matPress || matPress.pid !== e.pointerId || matPress.v == null) return;
    const c = matAt(e); if (!c) return;
    const k = +c.dataset.k; if (k === matPress.k) return;
    matPress.k = k; const s2 = TB.S.pat.t[ST.sel | 0].s[k]; s2.on = matPress.v; if (!matPress.v) { s2.acc = 0; delete s2.sm; } ST.stepLast = k; matSync();
  }
  function matUp(e) {
    if (!matPress) return;
    if (e && e.pointerId != null && matPress.pid != null && e.pointerId !== matPress.pid) return;
    const p = matPress; matPress = null; clearTimeout(p.timer);
    if (p.v != null || p.dirty) { TB.commit(); TB.save(); }
    else if (!p.long && e.type === 'pointerup') {
      if (TB.bank.list[p.k]) { CTRL.fire('seqslot:' + p.k); UI.toast('SÉQUENCE ' + (p.k + 1) + ' À LA MESURE SUIVANTE'); }
      else UI.toast('SÉQUENCE ' + (p.k + 1) + ' VIDE · APPUI LONG POUR Y RANGER LA SÉQUENCE EN COURS');
    }
    try { if (e && e.pointerId != null) matGrid.releasePointerCapture(e.pointerId); } catch (x) { /* rien */ }
  }
  const updateMat = matSync;

  // ---------- clavier en portrait : toutes les fonctions de l'écran CLAVIER, en colonne ----------
  // Pistes + REC · octave, SUR GAMME, MÉMOIRE, TTS, ÉPINGLER · onglets ACCORDS / ENREGISTREMENT / ARPÈGE ·
  // bande des 64 séquences · clavier du kit. Rien n'est réduit : chaque panneau est lisible.
  let kbKit = null, ton = null, arp = null, recP = null, clavSync = null, seqBtns = [];
  const nomNote = (n) => TB.tonal.NOTES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  const GT = [0.25, 0.5, 1, 2, 4, 8];
  const synTrack = (i) => ETAT.kit.v[i].type !== 'drum';
  // l'arpège tourne sur toutes les pistes synthé (1 à 8) : on affiche TOUJOURS ses réglages,
  // sur la piste choisie si elle est synthé, sinon sur la première piste synthé
  const arpTrack = () => { const i = ST.sel | 0; if (synTrack(i)) return i; for (let k = 0; k < 8; k++) if (synTrack(k)) return k; return 0; };

  function buildArp() {
    const { h, seg } = UI;
    const box = h('div', { class: 'fp-arp' });
    let sig = '';
    const draw = () => {
      const i = arpTrack(), C = TB.arp.get(i), direct = i === (ST.sel | 0);
      const s = i + '|' + JSON.stringify(C); if (s === sig) return; sig = s;
      box.textContent = '';
      const set = (o) => { TB.arp.set(i, o); TB.save(); sig = ''; draw(); };
      const row = (k, ...c) => h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, k), ...c);
      const GATES = [0.25, 0.5, 0.75, 1];
      const g = GATES.reduce((a, b) => (Math.abs(b - C.gate) < Math.abs(a - C.gate) ? b : a));
      const modes = seg(TB.arp.MODES, C.mode, (v) => set({ mode: v })); modes.classList.add('wrap');
      box.append(
        h('div', { class: 'tn-note' }, 'T' + (i + 1) + ' ' + TB.NAMES[i] + (direct ? '' : ' · LA PISTE CHOISIE N’EST PAS SYNTHÉ') + (C.on ? ' · ARPÈGE ALLUMÉ' : ' · ARPÈGE ÉTEINT')),
        h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, 'ARPÈGE'), seg(['NON', 'OUI'], C.on, (v) => set({ on: v })), h('span', { class: 'tn-k sm' }, 'MAINTIEN'), seg(['NON', 'OUI'], C.latch, (v) => set({ latch: v }))),
        row('MODE', modes),
        row('VITESSE', seg(TB.arp.RATES, C.rate, (v) => set({ rate: v }))),
        row('OCTAVES', seg([1, 2, 3, 4].map((n) => ({ n: String(n), v: n })), C.oct, (v) => set({ oct: v }))),
        row('DURÉE', seg(GATES.map((x) => ({ n: Math.round(x * 100) + ' %', v: x })), g, (v) => set({ gate: v }))));
    };
    draw();
    return { el: box, sync: draw };
  }

  // ENREGISTREMENT : mêmes réglages que l'écran CLAVIER (KB est exposé par ui-clavier.js)
  function buildRec() {
    const { h, seg, press } = UI;
    const box = h('div', { class: 'fp-rec' });
    let sig = '';
    const draw = () => {
      const kb = KEYS.KB, i = ST.sel | 0, T = TB.S.pat.t[i], L = Math.max(1, T.len);
      const step = ((kb.step | 0) % L + L) % L, pg = Math.floor(step / 16) * 16;
      let ps = ''; for (let k = pg; k < pg + 16; k++) { const st = T.s[k]; ps += (st && st.on ? 1 : 0) + '.' + ((st && st.nt) || 0) + '.'; }
      const s = [i, L, kb.mode | 0, step, kb.gt, ST.arm[i] ? 1 : 0, TB.playing ? 1 : 0, ps].join('|');
      if (s === sig) return; sig = s;
      box.textContent = '';
      const row = (k, ...c) => h('div', { class: 'tn-row' }, h('span', { class: 'tn-k' }, k), ...c);
      const mv = (d) => { kb.step = (step + d + L) % L; sig = ''; draw(); };
      const bL = h('button', { class: 'sbtn' }, '◀'), bR = h('button', { class: 'sbtn' }, '▶'), bS = h('button', { class: 'sbtn' }, 'SILENCE');
      press(bL, { tap: () => mv(-1) }); press(bR, { tap: () => mv(1) });
      press(bS, { tap: () => { const st = T.s[step]; st.on = 0; st.acc = 0; delete st.sm; mv(1); TB.commit(); TB.save(); } });
      const kv = ETAT.kit.v[i], strip = h('div', { class: 'kb-strip' });
      for (let c = 0; c < 16; c++) {
        const k = pg + c, st = T.s[k], inL = k < L;
        const cell = h('div', { class: 'kb-cell' + (kb.mode === 1 && k === step ? ' cur' : '') + (inL && st.on ? ' on' : '') + (inL ? '' : ' x') },
          h('b', {}, String(k + 1)),
          h('span', {}, inL && st.on ? (kv.type === 'drum' ? (st.nt ? (st.nt > 0 ? '+' : '') + st.nt : '●') : nomNote(TB.tonal.stepNote(i, st.nt || 0))) : ''));
        press(cell, { tap: () => { if (k < L) { kb.step = k; sig = ''; draw(); } } });
        strip.append(cell);
      }
      box.append(
        row('MODE', seg(['EN DIRECT', 'PAS À PAS'], kb.mode | 0, (v) => { kb.mode = v; sig = ''; draw(); })),
        row('CURSEUR', bL, h('span', { class: 'kb-lcd' }, 'PAS ' + (step + 1) + ' / ' + L), bR, bS),
        strip,
        row('DURÉE (PAS)', seg(GT.map((x) => ({ n: String(x).replace('0.25', '¼').replace('0.5', '½'), v: x })), kb.gt, (v) => { kb.gt = v; sig = ''; draw(); })),
        h('div', { class: 'tn-note' }, kb.mode === 1 ? (TB.playing ? 'PAS À PAS : ARRÊTEZ LA LECTURE POUR SAISIR.' : 'CHAQUE NOTE REMPLIT LE PAS SOUS LE CURSEUR, PUIS IL AVANCE. SILENCE = PAS VIDE.') : (ST.arm[i] ? (TB.playing ? 'ENREGISTREMENT EN DIRECT SUR T' + (i + 1) + '. JOUEZ, LA DURÉE TENUE EST GARDÉE.' : 'PISTE ARMÉE : LANCEZ LA LECTURE ▶.') : 'TOUCHEZ REC POUR ARMER LA PISTE, PUIS ▶.')));
    };
    draw();
    return { el: box, sync: draw };
  }

  function buildKeys() {
    const { h, press } = UI;
    views.keys.textContent = '';
    kbKit = ton = arp = recP = clavSync = null; seqBtns = [];   // (tks et tkMod sont rebâtis à chaque fois, plus bas)
    if (typeof KEYS === 'undefined' || !KEYS.tonalPanel || typeof KIT === 'undefined' || !KIT.clavier) return;

    // --- ligne 1 : pistes + REC ---
    // [PISTE] le numéro de piste passe devant (T1 … T8) et le moteur (module) reste dessous : les huit touches
    // se lisaient « FM, VOIX, 303… », donc comme des modules, alors qu'elles choisissent bien les PISTES.
    const rowT = h('div', { class: 'fp-clav-row' });
    const tks = [], tkMod = [];
    for (let i = 0; i < 8; i++) {
      const mod = h('i', {}, TB.NAMES[i]);
      const b = h('button', { class: 'fp-tk', 'aria-label': 'Piste ' + (i + 1) + ' · ' + TB.NAMES[i] },
        h('span', { class: 'kb-tl' }, h('b', {}, 'T' + (i + 1)), mod));
      press(b, { tap: () => { CTRL.fire('sel:' + i); CTRL.audition(i); } });
      rowT.append(b); tks.push(b); tkMod.push(mod);
    }
    const rec = h('button', { class: 'fp-tk fp-tk-rec', 'aria-label': 'Armer la piste' }, 'REC');
    press(rec, { tap: () => CTRL.fire('arm:' + ST.sel) });
    rowT.append(rec);

    // --- ligne 2 : octave, SUR GAMME, MÉMOIRE, TTS, ÉPINGLER ---
    const octV = h('span', { class: 'fp-oct' }, '');
    const oL = h('button', { class: 'fp-tk fp-tk-sm', 'aria-label': 'Octave plus grave' }, '◀');
    const oR = h('button', { class: 'fp-tk fp-tk-sm', 'aria-label': 'Octave plus aiguë' }, '▶');
    press(oL, { tap: () => KEYS.oct(-1) }); press(oR, { tap: () => KEYS.oct(1) });
    const gam = h('button', { class: 'fp-tk fp-tk-w' }, 'SUR GAMME');
    press(gam, { tap: () => { KEYS.KB.snap = KEYS.KB.snap ? 0 : 1; CTRL.saveSoon(); if (clavSync) clavSync(); } });
    const coulB = h('button', { class: 'fp-tk fp-tk-w', title: 'Couleur du clavier : par note, par accord ou classique', 'aria-label': 'Couleur du clavier' }, '');
    press(coulB, { tap: () => { KIT.kbCouleur.suivant(); if (clavSync) clavSync(); } });
    const mem = h('button', { class: 'fp-tk fp-tk-w' }, 'MÉMOIRE');
    press(mem, { tap: () => { if (typeof MEM !== 'undefined') MEM.open(mem); } });
    const tts = h('button', { class: 'fp-tk fp-tk-w' }, 'TTS');
    press(tts, { tap: () => {
      if (typeof PAROLE === 'undefined') { UI.toast('TEXTE-PAROLE ABSENT'); return; }
      PAROLE.pop(tts);
    } });
    const pin = h('button', { class: 'fp-tk fp-tk-w' }, 'ÉPINGLER');
    press(pin, { tap: () => { CTRL.fire('kbpin'); if (ST.kbPin) UI.toast('CLAVIER ÉPINGLÉ · LE BANDEAU S’AFFICHE EN PAYSAGE (PAS EN PORTRAIT)'); } });
    const rowO = h('div', { class: 'fp-clav-row' }, h('span', { class: 'fp-clav-lab' }, 'OCTAVE'), oL, octV, oR, gam, coulB, mem, ...(typeof PAROLE !== 'undefined' ? [tts] : []), pin);

    // --- onglets ACCORDS / ENREGISTREMENT / ARPÈGE ---
    ton = KEYS.tonalPanel(true);
    recP = buildRec();
    arp = buildArp();
    const bA = h('button', { class: 'fp-clav-tab on' }, 'ACCORDS');
    const bE = h('button', { class: 'fp-clav-tab' }, 'ENREG.');
    const bR = h('button', { class: 'fp-clav-tab' }, 'ARPÈGE');
    const tabs = [bA, bE, bR];
    const show = (a) => {
      tabs.forEach((b, k) => b.classList.toggle('on', k === a));
      ton.classList.toggle('off', a !== 0); recP.el.classList.toggle('off', a !== 1); arp.el.classList.toggle('off', a !== 2);
    };
    press(bA, { tap: () => show(0) }); press(bE, { tap: () => show(1) }); press(bR, { tap: () => show(2) }); show(0);
    const panels = h('div', { class: 'fp-clav-panels' }, ton, recP.el, arp.el);

    // --- bande des 64 séquences (toucher = jouer, appui long = y ranger la séquence en cours) ---
    const seqRow = h('div', { class: 'fp-clav-seq' });
    for (let k = 0; k < 64; k++) {
      const b = h('button', { class: 'fp-seq', 'aria-label': 'Séquence ' + (k + 1) }, String(k + 1));
      press(b, {
        tap: () => {
          if (!TB.bank.list[k]) { UI.toast('SÉQUENCE ' + (k + 1) + ' VIDE · APPUI LONG POUR Y RANGER LA SÉQUENCE EN COURS'); return; }
          CTRL.fire('seqslot:' + k);
        },
        long: () => { TB.bank.store(k); TB.save(); UI.toast('SÉQUENCE EN COURS → ' + (k + 1)); if (clavSync) clavSync(); }
      });
      seqRow.append(b); seqBtns.push(b);
    }

    // --- clavier du kit ---
    kbKit = KIT.clavier({ piste: () => (typeof ST !== 'undefined' ? ST.sel | 0 : 0) });

    views.keys.append(h('div', { class: 'fp-clav' }, rowT, rowO, h('div', { class: 'fp-clav-tabs' }, bA, bE, bR), panels, seqRow, kbKit.el));
    clavSync = () => {
      tks.forEach((b, i) => b.classList.toggle('on', ST.sel === i));
      tkMod.forEach((m, i) => { const t = TB.NAMES[i]; if (m.textContent !== t) m.textContent = t; });   // le moteur de la piste change → l'étiquette suit
      rec.classList.toggle('on', !!ST.arm[ST.sel]);
      gam.classList.toggle('on', !!KEYS.KB.snap);
      KIT.txt(coulB, KIT.kbCouleur.libelle());
      pin.classList.toggle('on', !!ST.kbPin);
      const base = KEYS.baseOf(ST.sel);
      octV.textContent = nomNote(base) + '–' + nomNote(base + 24);
      seqBtns.forEach((b, k) => { b.classList.toggle('on', TB.bank.slot === k); b.classList.toggle('full', !!TB.bank.list[k]); });
      bR.textContent = 'ARPÈGE' + (TB.arp.get(arpTrack()).on ? ' ●' : '');
      ton.sync(); recP.sync(); arp.sync(); kbKit.sync();
    };
    clavSync();
  }

  // clavier d'ordinateur, seulement quand la vue CLAVIER du portrait est à l'écran
  const CODES = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
  document.addEventListener('keydown', (e) => {
    if (mode !== 'keys' || !document.documentElement.classList.contains('p4')) return;
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (typeof KEYS === 'undefined' || !KEYS.start) return;
    if (e.code === 'KeyZ') { KEYS.oct(-1); return; } if (e.code === 'KeyX') { KEYS.oct(1); return; }
    const k = CODES.indexOf(e.code); if (k < 0) return;
    e.preventDefault(); KEYS.start('fp' + e.code, KEYS.baseOf(ST.sel) + k, 0.8);
  });
  document.addEventListener('keyup', (e) => { if (typeof KEYS !== 'undefined' && KEYS.stop) KEYS.stop('fp' + e.code); });

  // ---------- édition des quatre fenêtres ----------
  function card(c, k) {
    const el = document.createElement('div');
    el.className = 'fp-card';
    // Balisage statique, sans donnée utilisateur ni interpolation.
    el.innerHTML = '<div class="fp-head"><span class="fp-n"></span><span class="fp-t"></span><button class="fp-swap" aria-label="Changer le module">⇄</button></div>' +
      '<div class="fp-body"><div class="fp-sub"><span class="fp-track"></span><span class="fp-type"></span></div>' +
      '<div class="fp-meter"><i></i></div><div class="fp-steps"></div><div class="fp-foot"></div></div>' +
      '<div class="fp-resize" aria-label="Redimensionner"></div>';
    const steps = el.querySelector('.fp-steps');
    for (let s = 0; s < 32; s++) { const d = document.createElement('i'); d.className = 'fp-step'; steps.append(d); }
    el._c = c; el._k = k; apply(el, c);
    const head = el.querySelector('.fp-head'), swap = el.querySelector('.fp-swap'), rz = el.querySelector('.fp-resize');
    swap.addEventListener('pointerdown', (e) => e.stopPropagation());
    swap.addEventListener('click', (e) => {
      e.stopPropagation(); const i = MODS.findIndex((m) => m.id === c.m);
      c.m = MODS[(i + 1) % MODS.length].id; save(); paint(el); update();
    });
    head.addEventListener('pointerdown', (e) => {
      if (!edit) { el._tap = true; return; }
      if (e.target === swap) return;
      e.preventDefault(); e.stopPropagation();
      const r = box.getBoundingClientRect();
      drag = { el, c, mode: 'move', x: e.clientX, y: e.clientY, x0: c.x, y0: c.y, w: r.width, h: r.height };
      try { head.setPointerCapture(e.pointerId); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-faceplate', e); }
    });
    el.addEventListener('pointerup', () => {
      if (!edit && el._tap) { el._tap = false; const i = trackOf(c.m); if (i >= 0 && typeof CTRL !== 'undefined') CTRL.fire('sel:' + i); }
      if (drag && drag.el === el) { drag = null; save(); }
    });
    el.addEventListener('pointercancel', () => { el._tap = false; drag = null; });
    rz.addEventListener('pointerdown', (e) => {
      if (!edit) return; e.preventDefault(); e.stopPropagation();
      const r = box.getBoundingClientRect();
      drag = { el, c, mode: 'size', x: e.clientX, y: e.clientY, w0: c.w, h0: c.h, w: r.width, h: r.height };
      try { rz.setPointerCapture(e.pointerId); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-faceplate', e); }
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || drag.el !== el) return;
      const dx = (e.clientX - drag.x) / drag.w * UX, dy = (e.clientY - drag.y) / drag.h * UY;
      if (drag.mode === 'move') {
        c.x = Math.max(0, Math.min(UX - c.w, drag.x0 + dx)); c.y = Math.max(0, Math.min(UY - c.h, drag.y0 + dy));
      } else {
        c.w = Math.max(6, Math.min(UX - c.x, drag.w0 + dx)); c.h = Math.max(5, Math.min(UY - c.y, drag.h0 + dy));
      }
      c.x = Math.round(c.x); c.y = Math.round(c.y); c.w = Math.round(c.w); c.h = Math.round(c.h); apply(el, c);
    });
    box.append(el);
    return el;
  }
  function paint(el) {
    const c = el._c, i = trackOf(c.m), kv = i >= 0 && TB.S && ETAT.kit ? ETAT.kit.v[i] : null;
    el.querySelector('.fp-n').textContent = modName(c.m);
    el.querySelector('.fp-t').textContent = i >= 0 ? 'T' + (i + 1) : '—';
    el.querySelector('.fp-track').textContent = i >= 0 ? 'T' + (i + 1) + ' · ' + (TB.NAMES[i] || '') : 'AUCUNE PISTE';
    el.querySelector('.fp-type').textContent = kv ? String(kv.type || '').toUpperCase() : '';
    el.querySelector('.fp-foot').textContent = c.w + '×' + c.h + ' · ' + (edit ? 'GLISSER / REDIMENSIONNER' : 'TOUCHER POUR CHOISIR');
    el.classList.toggle('fp-edit', edit);
  }
  function updateFrames() {
    if (!box) return;
    box.querySelectorAll('.fp-card').forEach((el) => {
      const c = el._c, i = trackOf(c.m); paint(el);
      const st = el.querySelectorAll('.fp-step'), kv = i >= 0 && TB.S ? TB.S.pat.t[i] : null;
      for (let s = 0; s < 32; s++) st[s].classList.toggle('on', !!(kv && kv.s && kv.s[s] && kv.s[s].on));
      const lv = el.querySelector('.fp-meter i'); let db = -60;
      try { db = i >= 0 ? TB.level(i) : -60; } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('ui-faceplate', e); }
      lv.style.width = Math.max(0, Math.min(100, (db + 60) / 60 * 100)).toFixed(1) + '%';
    });
  }

  // ---------- boucle ----------
  function update() {
    if (!creer()) return;
    // l'écran à vues (16 PADS · MATRICE · CLAVIER · ÉDITION) est celui du skin FACEPLATE PORTRAIT.
    // Sans ce skin, le mode 4 PISTES garde son écran carré : le même écran que le paysage, rangé en carré.
    const on = document.documentElement.classList.contains('sk-faceplate') && typeof ST !== 'undefined' && ST.tab === 'pistes';
    const p4 = document.querySelector('.p4e'); if (p4) p4.classList.toggle('fp-p4', on);
    const app = document.getElementById('app');
    if (app && (!layers || !layers.isConnected)) {
      layers = document.createElement('div'); layers.className = 'fp-layers';
      ['l-reflets','l-bord'].forEach((c) => { const i = document.createElement('i'); i.className = c; layers.append(i); });
      app.append(layers);
    }
    if (layers) layers.classList.toggle('on', document.documentElement.classList.contains('sk-faceplate') && document.documentElement.classList.contains('p4'));
    // hors skin FACEPLATE (ou hors de l'écran des pistes), la coquille ne doit pas rester dans le flux :
    // elle prenait la place du mode 4 PISTES et écrasait son écran.
    if (!on) { if (!shell.classList.contains('fp-hidden')) shell.classList.add('fp-hidden'); return; }
    shell.classList.remove('fp-hidden');
    bar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    for (const k in views) views[k].classList.toggle('fp-hidden', k !== mode);
    edit = mode === 'edit';
    if (btn) btn.style.display = 'none';
    if (mode === 'mat') updateMat(); else timeSync();
    if (mode === 'keys') { if (clavSync) clavSync(); }
    if (mode === 'edit') updateFrames();
  }
  function boot() { update(); setInterval(update, 250); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
  return { update, get mode() { return mode; }, get cadres() { return cadres; } };
})();
