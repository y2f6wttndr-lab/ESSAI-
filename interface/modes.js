/* TAMBOUR·5 — interface : outils de la séquence (grille 8×8 de l'écran ÉDITION), de la sauvegarde, du MORPHING, des EFFETS DE JEU et des MACROS
 * Les pages du SMC (et de l'écran) sont dans pages.js : ce fichier ne fait que fournir les gestes et les réglages qu'elles utilisent.
 * Grille 8×8 : les 8 molettes changent de fonction selon le mode de la matrice et la page :
 *   MOTIF  = longueur, résolution, sens, décalage du motif (V1–V4) ;
 *   CHAÎNE = numéro de song, tempo de la 1re case, résolution du song, jump 1/16 (V1–V4) ;
 *   SEQ    = probabilité, ratchet, transpose, hauteur, durée, accent, position et copy du dernier pas touché (V1–V8) ;
 *   page NOTES DE LA RANGÉE = la hauteur des 8 pas de la rangée active.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const MODES = (() => {
  'use strict';
  const clamp = TBX.clamp;
  const toast = (t) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(t); };
  const save = () => { TB.commit(); TB.save(); };
  const W = 32;

  // ancienne commande « layer:… » (affectations MIDI d'avant les pages) : elle ouvre la page correspondante
  function setLayer(L) { if (typeof PAGES !== 'undefined') PAGES.go({ pas: 'edit', morph: 'morph', save: 'reg', mix: 'mix' }[L] || 'mix'); }

  // ---------- séquence (piste choisie) ----------
  const stepT = () => TB.S.pat.t[ST.sel];
  function auditionStep(i, idx) {
    if (!TB.ctx) return; const st = TB.S.pat.t[i].s[idx], T = TB.S.pat.t[i], tr = st.tr || 0;
    // [SMART] un pas-figure se réécoute avec tous ses événements, pas seulement sa note de base.
    if (Array.isArray(st.sm) && st.sm.length) {
      const dur = 60 / TB.S.bpm / 4 * DIVS[T.div] / MULS[T.mul];
      for (const e of st.sm) {
        if (!e) continue;
        const v = Math.max(0.05, Math.min(1, e.v == null ? 0.8 : +e.v)) * (st.acc ? 1 : 0.8);
        setTimeout(() => {
          if (TB.KIND[i] === 'drum') TB.hit(i, v, TB.tonal.stepNote(i, (e.nt || 0) + tr));
          else { const n = TB.tonal.stepNote(i, (e.nt || 0) + tr); TB.noteOn(i, n, v); setTimeout(() => TB.noteOff(i, n), Math.max(90, dur * 850)); }
        }, Math.max(0, +e.o || 0) * dur * 1000);
      }
      return;
    }
    if (TB.KIND[i] === 'drum') TB.hit(i, st.acc ? 1 : 0.8, TB.tonal.stepNote(i, (st.nt || 0) + tr));
    else { const n = TB.tonal.stepNote(i, (st.nt || 0) + tr); TB.noteOn(i, n, 0.8); setTimeout(() => TB.noteOff(i, n), 260); }
  }
  // résolution (quantisation) du pas de la piste : change la vitesse de lecture de la piste
  function span(i) { const T = TB.S.pat.t[i], d = PARAMS.RESL[PARAMS.resOf(T)], q = [1, 2, 4, 4 / 3, 3 / 2][T.div] / [1, 2, 3, 4, 8][T.mul], bars = W * q / 16; return { n: d.n, bars }; }
  function res(i, d) {
    const T = TB.S.pat.t[i], r = PARAMS.resOf(T), n = clamp(r + d, 0, PARAMS.RESL.length - 1), R = PARAMS.RESL[n];
    T.div = R.div; T.mul = R.mul; TB.seq.resync(i); save();
    const s = span(i); toast('T' + (i + 1) + ' · PAS DE ' + R.n + ' · 32 BOUTONS = ' + (s.bars >= 1 ? +s.bars.toFixed(2) + ' MESURE' + (s.bars > 1 ? 'S' : '') : +(s.bars * 4).toFixed(2) + ' TEMPS'));
  }
  function lenTrack(i, f) {
    const T = TB.S.pat.t[i], L = T.len;
    if (f > 1) { if (L >= 64) { toast('DÉJÀ 64 PAS'); return; } const nl = Math.min(64, L * 2); for (let j = L; j < nl; j++) T.s[j] = JSON.parse(JSON.stringify(T.s[j - L]));
      if (T.au) for (const id in T.au) { const a = T.au[id], q = a.length / 64; for (let j = L * q; j < nl * q; j++) a[j] = a[j - L * q]; } T.len = nl; }
    else T.len = Math.max(1, Math.floor(L / 2));
    TB.seq.resync(i); save(); toast('T' + (i + 1) + ' · ' + T.len + ' PAS');
  }
  // [DÉCALAGE] le motif est physiquement tourné ; on garde en plus le nombre de pas de rotation par piste
  // (affichage seulement) pour que le petit écran de la molette 4 montre une position et non un curseur figé.
  const ROT = new Array(8).fill(0);
  function rot(i, d) { const T = TB.S.pat.t[i], L = T.len, a = T.s.slice(0, L); T.s.splice(0, L, ...a.map((_, k) => a[(k - d + L) % L])); ROT[i] = ((ROT[i] | 0) + (d | 0)); save(); toast('T' + (i + 1) + ' DÉCALÉE ' + (d > 0 ? '▶' : '◀')); }
  const rotInfo = () => { const T = stepT(), L = Math.max(1, T.len | 0), r = ((ROT[ST.sel] | 0) % L + L) % L; return { L, r }; };

  // encodeurs de la grille 8×8 : la page « PISTE · PAS » change avec le mode de la matrice (voir encSet plus bas) ;
  // la page « NOTES DE LA RANGÉE » garde la hauteur des 8 pas de la rangée active.
  const GTS = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64], PRL = ['100 %', '90 %', '50 %', '25 %', '10 %'], MODEL = ['AVANT', 'ARRIÈRE', 'PING-PONG', 'HASARD'];
  const lastStep = () => { const T = stepT(), k = ST.stepLast; return k >= 0 && k < 64 ? T.s[k] : null; };
  const rowIdx = (n) => (ST.stepRow | 0) * 8 + n;
  function noteText(i, nt) { return TB.KIND[i] === 'drum' ? (nt > 0 ? '+' : '') + nt : PARAMS.note(TB.tonal.stepNote(i, nt)); }
  const SNOTE = [...Array(8)].map((_, n) => ({
    l: () => 'PAS ' + (rowIdx(n) + 1),
    v: () => { const T = stepT(), k = rowIdx(n); return k < 64 ? noteText(ST.sel, T.s[k].nt || 0) + (T.s[k].on && k < T.len ? '' : ' ·') : '—'; },
    x: () => { const k = rowIdx(n); return k < 64 ? ((stepT().s[k].nt || 0) + 24) / 48 : 0.5; },
    d: (s) => { const T = stepT(), k = rowIdx(n); if (k > 63) return; const st = T.s[k]; st.nt = clamp((st.nt || 0) + s, -24, 24); delete st.sm;
      if (!st.on) { if (k >= T.len) { T.len = Math.min(64, Math.ceil((k + 1) / 8) * 8); TB.seq.resync(ST.sel); } st.on = 1; }
      ST.stepLast = k; if (!TB.playing) auditionStep(ST.sel, k); }
  }));
  const SPAR = [
    { l: () => 'LONGUEUR', v: () => stepT().len + ' PAS', x: () => (stepT().len - 1) / 63, d: (s) => { const T = stepT(); T.len = clamp(T.len + s, 1, 64); TB.seq.resync(ST.sel); } },
    { l: () => 'RÉSOLUTION', v: () => span(ST.sel).n, x: () => PARAMS.resOf(stepT()) / (PARAMS.RESL.length - 1), d: (s) => res(ST.sel, s), slow: 2 },
    { l: () => 'SENS', v: () => MODEL[stepT().mode], x: () => stepT().mode / 3, d: (s) => { const T = stepT(); T.mode = (T.mode + s + 4) % 4; }, slow: 3 },
    { l: () => 'DÉCALAGE', v: () => { const o = rotInfo(); return o.r + ' PAS'; }, x: () => { const o = rotInfo(); return o.L > 1 ? o.r / (o.L - 1) : 0; }, d: (s) => rot(ST.sel, s), slow: 2 }];
  // [MATRICE · SEQ] déplacement d'un pas sur la grille 8×8 : échange la case du dernier pas touché avec sa voisine.
  function stepSwap(i, k, to) {
    if (k < 0 || k > 63 || to < 0 || to > 63 || to === k) return false;
    const T = stepT(), st = T.s[k]; T.s[k] = T.s[to]; T.s[to] = st;
    ST.stepLast = to; ST.stepRow = to >> 3;
    if (typeof CTRL !== 'undefined' && CTRL.commitSoon) CTRL.commitSoon(250);
    if (typeof CTRL !== 'undefined' && CTRL.emit) CTRL.emit('pattern', i);
    return true;
  }
  // [MATRICE · SEQ · COPY] la molette COPY clone le dernier pas touché sur la première case libre dans le sens du geste.
  // Elle ne déplace pas le pas sélectionné : POSITION (molette 7) et COPY (molette 8) restent deux réglages distincts.
  const LASTCOPY = new Array(8).fill(null);
  function stepCopy(i, k, dir) {
    const T = stepT();
    if (k < 0 || k > 63) return -1;
    let to = k + (dir > 0 ? 1 : -1);
    if (to < 0 || to > 63) return -1;
    if (T.s[to] && T.s[to].on) {
      let j = to;
      while (j >= 0 && j < 64 && T.s[j] && T.s[j].on) j += dir > 0 ? 1 : -1;
      if (j < 0 || j >= 64) return -1;
      to = j;
    }
    T.s[to] = JSON.parse(JSON.stringify(T.s[k]));
    LASTCOPY[i] = to;
    if (typeof CTRL !== 'undefined' && CTRL.commitSoon) CTRL.commitSoon(250);
    if (typeof CTRL !== 'undefined' && CTRL.emit) CTRL.emit('pattern', i);
    return to;
  }
  const SSEQ = [
    { l: () => 'PROBABILITÉ', v: () => { const st = lastStep(); return st ? PRL[st.pr | 0] : '—'; }, x: () => { const st = lastStep(); return st ? 1 - (st.pr | 0) / 4 : 0; }, d: (s) => { const st = lastStep(); if (st) st.pr = clamp((st.pr | 0) - s, 0, 4); }, slow: 3 },
    { l: () => 'RATCHET', v: () => { const st = lastStep(); return st ? '×' + st.rat : '—'; }, x: () => { const st = lastStep(); return st ? (st.rat - 1) / 3 : 0; }, d: (s) => { const st = lastStep(); if (st) st.rat = clamp(st.rat + s, 1, 4); }, slow: 3 },
    { l: () => 'TRANSPOSE', v: () => { const st = lastStep(); if (!st) return '—'; const v = st.tr | 0; return (v > 0 ? '+' : '') + v + ' DT'; },
      x: () => { const st = lastStep(); return st ? (clamp(st.tr | 0, -24, 24) + 24) / 48 : 0.5; },
      d: (s) => { const st = lastStep(); if (!st) return; st.tr = clamp((st.tr | 0) + s, -24, 24); if (!TB.playing) auditionStep(ST.sel, ST.stepLast); }, slow: 2 },
    { l: () => 'HAUTEUR', v: () => { const st = lastStep(); return st ? noteText(ST.sel, st.nt || 0) : '—'; },
      x: () => { const st = lastStep(); return st ? ((st.nt || 0) + 24) / 48 : 0.5; },
      d: (s) => { const st = lastStep(); if (!st) return; st.nt = clamp((st.nt || 0) + s, -24, 24); delete st.sm; if (!TB.playing) auditionStep(ST.sel, ST.stepLast); }, slow: 2 },
    { l: () => 'DURÉE', v: () => { const st = lastStep(); return st ? String(st.gt || 1).replace('.', ',') + ' PAS' : '—'; },
      x: () => { const st = lastStep(); return st ? Math.max(0, GTS.indexOf(st.gt || 1)) / (GTS.length - 1) : 0; },
      d: (s) => { const st = lastStep(); if (!st) return; const k = Math.max(0, GTS.indexOf(st.gt || 1)); st.gt = GTS[clamp(k + s, 0, GTS.length - 1)]; }, slow: 3 },
    { l: () => 'ACCENT', v: () => { const st = lastStep(); return st ? (st.acc ? 'OUI' : 'NON') : '—'; }, x: () => { const st = lastStep(); return st && st.acc ? 1 : 0; }, d: (s) => { const st = lastStep(); if (st) st.acc = s > 0 ? 1 : 0; }, slow: 2 },
    { l: () => 'POSITION', v: () => { const k = ST.stepLast | 0; return k >= 0 && k < 64 ? 'PAS ' + (k + 1) + '/64' : '—'; },
      x: () => { const k = ST.stepLast | 0; return k >= 0 && k < 64 ? k / 63 : 0; },
      d: (s) => { const i = ST.sel, k = ST.stepLast | 0; if (k < 0 || k > 63) return;
        stepSwap(i, k, clamp(k + s, 0, 63)); }, slow: 2 },
    { l: () => 'COPY', v: () => { const to = LASTCOPY[ST.sel]; return to == null ? 'PRÊT' : 'COPIE → ' + (to + 1); },
      x: () => { const to = LASTCOPY[ST.sel]; return to == null ? 0.5 : to / 63; },
      d: (s) => { const i = ST.sel, k = ST.stepLast | 0; if (k < 0 || k > 63) return;
        const to = stepCopy(i, k, s);
        if (to >= 0 && typeof toast === 'function') toast('COPIE DU PAS ' + (k + 1) + ' → ' + (to + 1));
      }, slow: 2 }];
  // [MATRICE · CHAÎNE] les huit potentiomètres règlent la chaîne de motifs de la piste choisie :
  // n°1 = NUMÉRO DE LA SONG courante (slot 1–64), n°2 = TEMPO SUIT LA PREMIÈRE CASE ON/OFF,
  // n°3 = RÉSOLUTION DU SONG, n°4 = JUMP : départ à une division 1/16 du song.
  const chainT = () => TB.motif.get(ST.sel);
  const trkT = () => TB.S.pat.t[ST.sel];   // la piste courante (mêmes champs que stepT(), avec slot / jump)
  const CHAIN = [
    { l: () => 'NUMÉRO SONG', v: () => String((chainT().slot | 0) + 1) + '/64', x: () => (chainT().slot | 0) / 63,
      d: (s) => { const k = clamp((chainT().slot | 0) + s, 0, 63); if (TB.motif.load(ST.sel, k)) save(); } },
    { l: () => 'TEMPO · 1RE CASE', v: () => (trkT().tFollow ? 'OUI' : 'NON'), x: () => trkT().tFollow ? 1 : 0,
      d: (s) => { const T = trkT(); T.tFollow = s > 0 ? 1 : 0; save(); toast('TEMPO ' + (T.tFollow ? 'SUIT LA PREMIÈRE CASE DE LA CHAÎNE' : 'LIBRE')); } },
    { l: () => 'RÉSOLUTION SONG', v: () => span(ST.sel).n, x: () => PARAMS.resOf(stepT()) / (PARAMS.RESL.length - 1), d: (s) => res(ST.sel, s), slow: 2 },
    { l: () => 'JUMP 1/16', v: () => { const j = clamp(trkT().jump | 0, 0, 15); return j ? '1/16 · DIVISION ' + (j + 1) : 'DÉBUT'; }, x: () => clamp(trkT().jump | 0, 0, 15) / 15,
      d: (s) => { const T = trkT(); T.jump = clamp((T.jump | 0) + s, 0, 15); save(); } }];
  // [MATRICE] la page « PISTE · PAS » prend les molettes de SON mode : MOTIF (4), CHAÎNE (4) ou SEQ (8).
  // La page « NOTES DE LA RANGÉE » (set = false) garde les 8 hauteurs de la rangée active.
  const encSet = (set) => {
    if (!set) return SNOTE;
    const gm = ST.edGrid | 0;
    if (gm === 1) return SSEQ;
    if (gm === 3) return CHAIN;
    return SPAR;
  };

  // ---------- sauvegarde ----------
  function saveSlot(k) { TB.bank.store(k); toast('SÉQUENCE ' + (k + 1) + ' ENREGISTRÉE'); CTRL.emit('state', 'bank'); }
  function loadSlot(k) { if (!TB.bank.list[k]) { toast('SÉQUENCE ' + (k + 1) + ' VIDE'); return; } TB.bank.load(k, false); CTRL.applyMutes(); toast(TB.playing ? 'SÉQUENCE ' + (k + 1) + ' À LA MESURE SUIVANTE' : 'SÉQUENCE ' + (k + 1)); }
  function saveSound(i) { if (typeof MEM === 'undefined') return; const n = MEM.freeName(i); if (!MEM.saveSound(i, n)) return; toast('SON T' + (i + 1) + ' ENREGISTRÉ : ' + n); ST.savedFlash = [i, performance.now()]; }
  function slotStep(d) { const L = TB.bank.list, s = TB.bank.slot; for (let j = 1; j <= 64; j++) { const k = ((s < 0 ? (d > 0 ? -1 : 0) : s) + d * j + 64) % 64; if (L[k]) { loadSlot(k); return; } } toast('AUCUNE SÉQUENCE ENREGISTRÉE'); }

  // ---------- actions supplémentaires (appelées par CTRL.fire) ----------
  function act(r, on) {
    const a = r.arg, i = a === 'sel' || a == null || isNaN(+a) ? ST.sel : +a;
    switch (r.name) {
      case 'layer': setLayer(a); return true;
      case 'pg': if (typeof PAGES !== 'undefined') PAGES.go(a); return true;
      case 'res': res(ST.sel, +a || 0); return true;
      case 'rot': rot(ST.sel, +a || 0); return true;
      case 'len': lenTrack(i, r.arg2 === 'x2' ? 2 : 0.5); return true;
      case 'double': TB.seq.double(); TB.save(); toast('MOTIFS DOUBLÉS'); return true;
      case 'pfxpage': ST.pfxPage = a === '+1' ? 1 - (ST.pfxPage | 0) : +a | 0; return true;
      case 'pfxhold': ST.pfxHold = !ST.pfxHold; if (!ST.pfxHold) PFXC.releaseAll(); return true;
      case 'pfxkill': PFXC.killAll(); return true;
      case 'pfx': PFXC.press(Math.max(0, Math.min(15, +a | 0))); return true;
      case 'mem': if (typeof MEM !== 'undefined' && typeof UI !== 'undefined') MEM.open(null); return true;
      case 'seqslot': if (a === '+1' || a === '-1') { slotStep(+a); return true; } return false;
    }
    return false;
  }

  return { encSet, setLayer, act, noteText, rowIdx, span, W, saveSlot, saveSound, loadSlot, res, auditionStep };
})();

/* ---------- MORPHING : chaque piste garde un son A et un son B ; le fader (ou la cible morph:<piste>) passe de l'un à l'autre ---------- */
const MORPH = (() => {
  'use strict';
  const A = Array(8).fill(null), B = Array(8).fill(null), X = Array(8).fill(0), pend = new Set();
  let raf = 0;
  const toast = (t) => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(t); };
  const LOGK = new Set(['cut', 'lfoRate', 'atk', 'dec', 'rel', 'a2', 'd2', 'r2', 'rate', 'fhz', 'a', 'd', 'r']);
  function metaOf(i, path) { try { return PARAMS.meta(i, path); } catch (e) { return null; } }
  function mix(i, a, b, x, path, key) {
    if (typeof a === 'number' && typeof b === 'number') {
      const m = metaOf(i, path);
      if (m && (m.type === 'enum')) return x < 0.5 ? a : b;
      if (m && m.type === 'int') return Math.round(a + (b - a) * x);
      if ((m && m.type === 'log') || (LOGK.has(key) && a > 0 && b > 0)) return a > 0 && b > 0 ? a * Math.pow(b / a, x) : a + (b - a) * x;
      return a + (b - a) * x;
    }
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && path === 'ops') return a.map((o, k) => obj(i, o, b[k], x, 'op' + (k + 1) + '.'));
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) return obj(i, a, b, x, path === 'mix' ? 'mix.' : path === 'fx' ? 'fx.' : '');
    return x < 0.5 ? a : b;
  }
  function obj(i, a, b, x, pre) { const o = {}; for (const k in a) o[k] = k in b ? mix(i, a[k], b[k], x, pre ? pre + k : k, k) : a[k]; return o; }
  function blend(i, x) {
    const a = A[i], b = B[i]; if (!a || !b || a.type !== b.type) return null;
    const o = JSON.parse(JSON.stringify(a));
    if (a.type === 'drum') { for (const k of ['algo', 'mode', 'filt']) o[k] = x < 0.5 ? a[k] : b[k]; o.p = obj(i, a.p, b.p, x, ''); }
    else { o.p = obj(i, a.p, b.p, x, ''); o.mix = obj(i, a.mix, b.mix, x, 'mix.'); o.root = x < 0.5 ? a.root : b.root; }
    o.fx = obj(i, a.fx || TB.FXDEF, b.fx || TB.FXDEF, x, 'fx.');
    return o;
  }
  // [MORPHING] B par défaut = variation contrôlée de A : filtre plus sombre/plus résonant et LFO plus profond,
  // pour que le fader A → B fasse immédiatement entendre un changement, même sans avoir appuyé sur « PRENDRE B ».
  function variation(base) {
    if (!base) return null;
    let b; try { b = JSON.parse(JSON.stringify(base)); } catch (e) { return null; }
    const p = b.p;
    if (p && typeof p === 'object') {
      if (typeof p.cut === 'number') p.cut = Math.max(120, Math.min(20000, p.cut * 0.42));
      if (typeof p.res === 'number') p.res = Math.min(0.92, (p.res || 0) + 0.28);
      if (typeof p.lfoRate === 'number') p.lfoRate = Math.max(0.05, Math.min(30, (p.lfoRate || 5) * 0.45));
      if (typeof p.lfoWave === 'number') p.lfoWave = ((p.lfoWave | 0) + 1) % 6;
      if (typeof p.lfoDest === 'number') p.lfoDest = 1;            // LFO → CUT
      if (typeof p.lfoDepth === 'number') p.lfoDepth = Math.max(0.18, Math.min(0.85, (p.lfoDepth || 0) + 0.32));
      if (typeof p.lfoMode === 'number') p.lfoMode = 0;            // déclenché par note
      if (b.type === 'drum') {
        if (typeof p.tune === 'number') p.tune = Math.max(0, Math.min(1, p.tune + 0.12));
        if (typeof p.decay === 'number') p.decay = Math.max(0.05, Math.min(0.95, p.decay - 0.08));
      }
    }
    if (b.mix && typeof b.mix === 'object' && typeof b.mix.send === 'number') b.mix.send = Math.min(1, b.mix.send + 0.18);
    return b;
  }
  function flush() { raf = 0; for (const i of pend) { const o = blend(i, X[i]); if (o) TB.morphSet(i, o); } pend.clear(); if (typeof UI !== 'undefined') UI.kitRev++; }
  // immediate = true : applique tout de suite (pas d'arpège / modulation cadencée) ; sinon regroupé à 30 ms pour le fader
  function set(i, x, immediate) {
    X[i] = Math.max(0, Math.min(1, x));
    if (immediate) {
      pend.delete(i);
      if (!B[i]) ensure(i);
      const o = blend(i, X[i]); if (o) TB.morphSet(i, o);
      if (typeof UI !== 'undefined') UI.kitRev++;
      return;
    }
    pend.add(i); if (!raf) raf = setTimeout(flush, 30);
  }
  // [MORPHING] A = le son actuel de chaque piste (les 8 pistes sont mappées sur A) ; B reste VIDE jusqu'à l'appui sur B.
  // Plus de son B tiré au hasard tout seul : on modifie le son, puis on appuie sur B pour le mémoriser.
  function ensure(i) {
    if (!A[i]) A[i] = TB.voice.get(i);
    if (!B[i] && A[i]) B[i] = variation(A[i]);
  }
  return {
    A, B, X, set, get: (i) => X[i], ensure,
    enter() { for (let i = 0; i < 8; i++) { const cur = TB.voice.get(i); if (!cur) continue; if (!B[i] || B[i].type !== cur.type) B[i] = variation(cur); A[i] = cur; X[i] = 0; } },
    // le son modifié est mémorisé comme B de la piste (l'appui B) ; A garde le son d'entrée
    cap(i) { B[i] = TB.voice.get(i); set(i, 1); },
    exit() { flush(); TB.commit(); TB.save(); },
    capA(i) { A[i] = TB.voice.get(i); X[i] = 0; toast('T' + (i + 1) + ' · SON A PRIS'); },
    capB(i) { B[i] = TB.voice.get(i); X[i] = 1; toast('T' + (i + 1) + ' · SON B PRIS'); },
    randB(i) { if (!A[i]) A[i] = TB.voice.get(i); B[i] = TB.random.clone(i, ST.styles[i], ST.chars[i]); set(i, 1); setTimeout(() => CTRL.audition(i), 60); toast('T' + (i + 1) + ' · NOUVEAU SON B (FADER = A → B)'); },
    swap(i) { const t = A[i]; A[i] = B[i]; B[i] = t; set(i, X[i]); toast('T' + (i + 1) + ' · A ⇄ B'); },
    has: (i) => [!!A[i], !!B[i]]
  };
})();

/* ---------- EFFETS DE JEU : appui (momentané), maintien (HOLD), enregistrement en courbe ---------- */
const PFXC = (() => {
  'use strict';
  const held = new Set(), latched = new Set();
  function engage(k, x) { TB.pfx.set(k, 1, x); if (typeof AUTO !== 'undefined') AUTO.touchPfx(k); }
  return {
    press(k, x) { held.add(k); engage(k, x); },
    move(k, x) { TB.pfx.set(k, null, x); if (typeof AUTO !== 'undefined') AUTO.touchPfx(k); },
    release(k) { held.delete(k); if (ST.pfxHold || latched.has(k)) { latched.add(k); return; } TB.pfx.set(k, 0); if (typeof AUTO !== 'undefined') AUTO.touchPfx(k); },
    latch(k) { if (latched.has(k) || (TB.pfx.on[k] && !held.has(k))) { latched.delete(k); TB.pfx.set(k, 0); } else { latched.add(k); TB.pfx.set(k, 1); } if (typeof AUTO !== 'undefined') AUTO.touchPfx(k); },
    releaseAll() { for (const k of latched) if (!held.has(k)) TB.pfx.set(k, 0); latched.clear(); },
    // [CHOIX] l'effet d'une barre vient de changer (ou d'être échangé) : oublie le doigt / le maintien de cette case
    forget(k) { held.delete(k); latched.delete(k); },
    killAll() { held.clear(); latched.clear(); TB.pfx.kill(); },
    isLatched: (k) => latched.has(k), isHeld: (k) => held.has(k)
  };
})();

/* ---------- MACROS : 4 molettes par piste (8 PISTES, SMC branché), chacune règle un ou plusieurs réglages entre un minimum et un maximum ----------
 * Rangées dans le son de la piste (kv.mac) : elles se sauvent et s'annulent avec lui. Cible MIDI / automation : mac:<piste>:<0..3>. */
const MACRO = (() => {
  'use strict';
  const DEF = {
    drum: [{ n: 'TON', d: [['tune', 0.2, 0.8]] }, { n: 'DECAY', d: [['decay', 0.08, 0.9]] }, { n: 'GRAIN', d: [['sat', 0, 0.8], ['crush', 0, 0.5]] }, { n: 'ESPACE', d: [['send', 0, 0.8]] }],
    syn: [{ n: 'FILTRE', d: [['cut', 0.25, 1]] }, { n: 'RÉSO', d: [['res', 0, 0.85]] }, { n: 'DOUCEUR', d: [['atk', 0, 0.55], ['rel', 0.15, 0.75]] }, { n: 'ESPACE', d: [['mix.send', 0, 0.8]] }]
  };
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const pid = (i, k) => 'p:' + i + ':' + k;
  function list(i) {
    const kv = ETAT.kit.v[i];
    if (!Array.isArray(kv.mac) || kv.mac.length !== 4) {
      const md = TB.modules && TB.modules[kv.type];
      kv.mac = (md && md.macros ? md.macros : DEF[kv.type === 'drum' ? 'drum' : 'syn']).map((m) => ({ n: m.n, x: 0.5, d: m.d.filter(([k]) => CTRL.meta(pid(i, k))).map(([k, a, b]) => ({ k, a, b })) }));
      // position de départ : là où se trouve déjà le premier réglage
      for (const m of kv.mac) { const d = m.d[0]; if (d && d.b !== d.a) m.x = clamp((CTRL.get01(pid(i, d.k)) - d.a) / (d.b - d.a)); }
    }
    return kv.mac;
  }
  function set(i, k, x) {
    const m = list(i)[k]; m.x = clamp(x);
    for (const d of m.d) { const meta = CTRL.meta(pid(i, d.k)); if (meta) TB.setParam(i, d.k, PARAMS.from01(meta, d.a + (d.b - d.a) * m.x)); }
  }
  const name = (i, k) => { const m = list(i)[k]; return m.n || (m.d[0] ? (CTRL.meta(pid(i, m.d[0].k)) || {}).lbl || 'MACRO ' + (k + 1) : 'MACRO ' + (k + 1)); };
  // éditeur (dans le menu de l'appui long)
  function editor(p, i, k) {
    const { h, pbtn, toast } = UI, box = h('div', { class: 'maced' });
    const draw = () => {
      const m = list(i)[k]; box.textContent = '';
      box.append(h('div', { class: 'pop-k' }, 'CE QUE RÈGLE LA MACRO ' + (k + 1) + ' (' + name(i, k) + ')'));
      if (!m.d.length) box.append(h('div', { class: 'pop-v' }, 'Rien pour l’instant.'));
      m.d.forEach((d, j) => {
        const meta = CTRL.meta(pid(i, d.k)), f = (v) => (meta ? PARAMS.fmt(meta, PARAMS.from01(meta, v)) : Math.round(v * 100) + ' %');
        const step = (w, dv) => () => { d[w] = clamp(Math.round((d[w] + dv) * 20) / 20); set(i, k, m.x); CTRL.saveSoon(); TB.commit(); draw(); };
        box.append(h('div', { class: 'macd' }, h('b', {}, meta ? meta.lbl : d.k),
          h('span', {}, 'MIN'), pbtn('−', step('a', -0.05)), h('i', {}, f(d.a)), pbtn('+', step('a', 0.05)),
          h('span', {}, 'MAX'), pbtn('−', step('b', -0.05)), h('i', {}, f(d.b)), pbtn('+', step('b', 0.05)),
          pbtn('RETIRER', () => { m.d.splice(j, 1); TB.commit(); draw(); })));
      });
      const L = ST.lastTouch, r = L && CTRL.resolve(L.id), row = h('div', { class: 'pop-row' });
      if (r && r.kind === 'p' && r.i === i && !m.d.some((d) => d.k === r.key) && m.d.length < 6)
        row.append(pbtn('AJOUTER : ' + (CTRL.meta(L.id) || {}).lbl, () => { m.d.push({ k: r.key, a: 0, b: 1 }); if (!m.n) m.n = ''; TB.commit(); draw(); }));
      const pages = PARAMS.pages(i).concat(PARAMS.trackFxPages(i)), keys = [...new Set(pages.flatMap((pg) => pg.k).filter(Boolean))].filter((x) => CTRL.meta(pid(i, x)) && !m.d.some((d) => d.k === x));
      const sel = h('select', { class: 'macsel', 'aria-label': 'Ajouter un réglage' }, h('option', { value: '' }, 'AJOUTER UN RÉGLAGE…'), ...keys.map((x) => h('option', { value: x }, CTRL.meta(pid(i, x)).lbl)));
      sel.addEventListener('change', () => { if (!sel.value) return; m.d.push({ k: sel.value, a: 0, b: 1 }); TB.commit(); draw(); });
      row.append(sel, pbtn('PAR DÉFAUT', () => { delete ETAT.kit.v[i].mac; list(i); TB.commit(); draw(); toast('MACROS DE T' + (i + 1) + ' PAR DÉFAUT'); }));
      box.append(row, h('div', { class: 'pop-v' }, 'Astuce : touchez d’abord une molette de l’écran d’édition, puis revenez ici : « AJOUTER » la propose.'));
    };
    draw(); p.append(box);
  }
  return { list, set, name, editor, get: (i, k) => list(i)[k].x };
})();
