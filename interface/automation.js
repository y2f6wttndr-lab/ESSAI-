/* TAMBOUR·5 — interface : courbes d'automation (tout ce qu'on touche pendant l'enregistrement, rejoué ensuite)
 * Chaque ligne du séquenceur (piste) garde ses courbes dans le motif : TB.S.pat.t[i].au = { cible: [256 valeurs] }
 * [COUCHES] quand on enregistre sans avoir armé une case précise, la première courbe écrite crée une couche
 *   libre de la piste dans la matrice COUCHES (8 cases maximum par piste : BASE + 7 couches) et l'allume.
 *   4 points par pas (64 pas), valeur 0..1 (position du réglage), −1 = pas de courbe à cet endroit (le réglage garde sa valeur).
 * Ce qui s'enregistre : tous les réglages (molettes, faders, MIDI, SMC ; les réglages à crans comme l'algorithme compris),
 *   la sourdine et le solo des pistes, les effets de jeu (appui + position). Les notes, elles, s'écrivent dans les pas.
 * Quand : pendant la lecture, tant que l'enregistrement à la volée est tenu (bouton ∿●, ⏸ du SMC), ou avec ● (armé) ou la piste armée.
 *   Au relâché du bouton à la volée, l'enregistrement s'arrête et ce qui vient d'être fait est rejoué tout de suite.
 *   Molette tenue au doigt : la valeur continue de s'écrire ; contrôle MIDI : 0,35 s sans mouvement et la courbe reprend la main.
 *   Sourdine, solo, effets de jeu : la valeur touchée reste écrite jusqu'à la fin de l'enregistrement.
 * Lecture : réglages des synthés programmés à l'avance dans chaque pas (précis, aussi dans l'export WAV) ; réglages du son des
 *   batteries (et algorithme, mode) en verrous du coup ; sourdine au pas près ; le reste suit la lecture à l'écran.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const AUTO = (() => {
  'use strict';
  const RES = 4, N = 64 * RES;
  const held = new Map();          // cible → { i, last, lv, t, src, rec, latch }
  const applied = new Map();       // cible → dernière valeur appliquée en direct
  const sched = new Map();         // cible → dernière valeur programmée (synthés)
  const hist = Array.from({ length: 8 }, () => []);
  const parsed = new Map();
  // [AUTOMATION] état manuel hors automation : mémorisé par cible, rétabli quand plus aucune automation ne la pilote
  const manual = new Map();
  // [ENREGISTREMENT] photo de l'état de la piste prise à l'appui long (avant tout geste d'enregistrement)
  const preRec = new Map();
  let ver = 0;
  const q3 = (x) => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000;
  const ACT = /^(solo|pfx):(\d+)$/;

  function parse(id) {
    let p = parsed.get(id); if (p) return p;
    // [SOURDINE] la sourdine n'est plus automatisable (ni dans les couches ni dans la base) : anciennes courbes ignorées
    if (/^mute:/.test(id)) { p = { id, act: null, n: 0, stepped: true, m: null }; parsed.set(id, p); return p; }
    const a = ACT.exec(id);
    if (a) {
      p = { id, act: a[1], n: +a[2], stepped: true, m: { type: 'act', lbl: a[1] === 'solo' ? 'SOLO' : 'FX ' + TB.pfx.name(+a[2]) } };
      parsed.set(id, p); return p;
    }
    const r = CTRL.resolve(id); p = { id, r, m: CTRL.meta(id) };
    if (r && r.kind === 'mc') p.i = r.i;
    if (r && r.kind === 'p') {
      p.i = r.i; p.key = r.key;
      const drum = ETAT.kit.v[r.i].type === 'drum';
      p.lock = drum && (TB.RK.includes(r.key) || r.key === 'algo' || r.key === 'mode');
      p.timed = !drum && !r.key.startsWith('mix.') && !r.key.startsWith('fx.') && r.key !== 'root';
    }
    p.stepped = !!p.m && (p.m.type === 'enum' || p.m.type === 'int');
    parsed.set(id, p); return p;
  }
  // identifiant stable d'une cible (sans « sel », « slot », « cut:… »)
  function canon(r) {
    if (!r) return null;
    if (r.kind === 'p') return 'p:' + r.i + ':' + r.key;
    if (r.kind === 'fx') return 'fx:' + r.path;
    if (r.kind === 'g' && r.key !== 'bpm') return r.key;
    if (r.kind === 'mc') return 'mac:' + r.i + ':' + r.k;
    return null;
  }
  function automatable(id) {
    if (!id) return false; if (/^mute:/.test(id)) return false; if (ACT.test(id)) return true;
    const m = CTRL.meta(id); return !!m && ['lin', 'log', 'enum', 'int'].includes(m.type) && id !== 'bpm' && !/^p:\d+:(text|mods)$/.test(id);
  }
  function ownerOf(r) {
    if (r && (r.kind === 'p' || r.kind === 'mc')) return r.i;
    if (ST.rec || ST.recHold || ST.arm[ST.sel]) return ST.sel;
    const a = ST.arm.findIndex((x) => x); return a >= 0 ? a : ST.sel;
  }
  // [COUCHES] une couche armée (appui long sur la matrice COUCHES) enregistre l'automation sans armer toute la piste
  const recording = (i) => !!TB.playing && !!TB.ctx && (!!ST.rec || !!ST.recHold || !!ST.arm[i] || !!(ST.auLay && ST.auLay.i === i));

  // ---------- position de lecture (pas fractionnaire) ----------
  function onPos(e) { const h = hist[e.v]; h.push(e); if (h.length > 48) h.shift(); }
  function posNow(i, now) {
    const h = hist[i]; let k = -1;
    for (let n = h.length - 1; n >= 0; n--) if (h[n].t <= now) { k = n; break; }
    if (k < 0) return null;
    const e = h[k], T = TB.S.pat.t[i], f = Math.max(0, Math.min(0.999, (now - e.t) / (e.d || 0.125)));
    let dir = 1;
    if (T.mode === 1) dir = -1; else if (T.mode === 2 && k > 0 && h[k - 1].pos > e.pos) dir = -1;
    const L = Math.max(1, T.len);
    return Math.min(L - 1e-6, dir > 0 ? e.pos + f : e.pos + 1 - f);
  }
  function clearHist() { for (const h of hist) h.length = 0; }

  // ---------- données ----------
  // [COUCHES] ST.edLay > 0 : les courbes s'écrivent dans cette couche (couche d'automation) ; à la lecture, chaque couche allumée
  // remplace, pour ses cibles, les courbes de la base
  // [COUCHES] allocation automatique pendant un enregistrement sans case armée : une couche libre par piste (8 cases max)
  const autoLay = new Map();       // piste → couche allouée pour la session d'enregistrement en cours
  const lastAuto = new Map();      // piste → dernière couche d'automation créée (réutilisée quand les 8 cases sont prises)
  const fullWarn = new Set();      // pistes déjà averties que leurs 8 cases sont occupées
  const recIds = new Map();        // piste → cibles écrites pendant la session d'enregistrement automatique en cours
  const hasAu = (X) => !!(X && X.au && Object.keys(X.au).length);
  function markRec(i, id) { let W = recIds.get(i); if (!W) recIds.set(i, W = new Set()); W.add(id); }
  function freeCell(i) {
    if (autoLay.has(i)) return autoLay.get(i);
    if (!TB.couches || !TB.S) return -1;
    const R = TB.couches.all()[i], T = TB.S.pat.t[i];
    if (!R || !T) return -1;
    let used = hasAu(T) ? 1 : 0;
    for (let k = 1; k < 8; k++) if (hasAu(R[k])) used++;
    if (used >= 8) {
      // les 8 cases (BASE + 7 couches) portent déjà une automation : on ne crée pas de 9e couche et on ne bloque
      // pas l'enregistrement — la valeur est ajoutée à la dernière couche d'automation utilisée sur la piste.
      let k = lastAuto.has(i) ? (lastAuto.get(i) | 0) : -1;
      if (!(k > 0 && R[k] && hasAu(R[k]))) { k = -1; for (let j = 7; j >= 1; j--) if (R[j] && hasAu(R[j])) { k = j; break; } }
      if (k < 0) k = 0;
      autoLay.set(i, k); lastAuto.set(i, k);
      if (k > 0) { const C = R[k]; C.want = 1; C.on = 1; C.at = 0; } else T.auOn = 1;
      if (!fullWarn.has(i)) {
        fullWarn.add(i);
        try { if (typeof UI !== 'undefined' && UI.toast) UI.toast('T' + (i + 1) + ' · 8 COUCHES PLEINES · AUTOMATION DANS ' + (k ? 'COUCHE ' + (k + 1) : 'BASE')); } catch (e) { console.warn(e); }
      }
      const rec = preRec.get(i); if (rec) rec.k = k;
      return k;
    }
    let k = -1;
    // 1) une couche réellement vide (aucun pas, aucune automation) ; 2) la BASE si elle est libre ;
    // 3) une couche qui porte déjà des pas mais pas encore d'automation.
    for (let j = 1; j < 8; j++) { const C = R[j]; if (C && !hasAu(C) && !C.s.some((x) => x && x.on)) { k = j; break; } }
    if (k < 0 && !hasAu(T)) k = 0;
    if (k < 0) for (let j = 1; j < 8; j++) if (R[j] && !hasAu(R[j])) { k = j; break; }
    if (k < 0) return -1;
    autoLay.set(i, k);
    fullWarn.delete(i);
    if (k > 0) lastAuto.set(i, k);
    if (k > 0) {
      const C = R[k]; C.want = 1; C.on = 1; C.at = 0;
      if (typeof CTRL !== 'undefined') CTRL.emit('lay', i, k);
      try { if (typeof UI !== 'undefined' && UI.toast) UI.toast('T' + (i + 1) + ' · AUTOMATION → COUCHE ' + (k + 1)); } catch (e) { console.warn(e); }
    } else {
      T.auOn = 1;
    }
    const rec = preRec.get(i); if (rec) rec.k = k;
    return k;
  }
  // cible d'écriture d'un enregistrement : case armée, couche choisie, sinon couche libre créée pour la piste
  function allocAuto(i) {
    if (!recording(i)) return 0;
    if (ST.auLay && ST.auLay.i === i) return ST.auLay.k | 0;
    if ((ST.edLay | 0) > 0) return ST.edLay | 0;
    return freeCell(i);
  }
  const holder = (i) => {
    let k;
    if (ST.auLay && ST.auLay.i === i) k = ST.auLay.k | 0;
    else if ((ST.edLay | 0) > 0) k = ST.edLay | 0;
    else if (autoLay.has(i) && recording(i)) k = autoLay.get(i);
    else k = 0;
    if (k < 0) return null;
    return k > 0 && TB.couches ? TB.couches.get(i, k) : TB.S.pat.t[i];
  };
  function lanes(i) { const T = holder(i); return T && T.au ? T.au : null; }
  function playLanes(i) {
    const T = TB.S.pat.t[i];
    // [COUCHES] la case BASE active/coupe l'automation du motif (T.auOn) ; la piste BASE n'est plus mutée par cette case.
    const baseOn = !T || T.auOn !== 0;
    const base = baseOn && T && T.au ? T.au : null;
    if (!TB.couches || !TB.S.lay) return base || null;
    let out = base || null; const L = TB.S.lay[i];
    if (L) for (let k = 1; k < 8; k++) { const C = L[k]; if (C && C.au && (C.at ? C.on : C.want) && (C.w !== 7 || TB.couches.filling)) { if (out === base) out = Object.assign({}, base || {}); Object.assign(out, C.au); } }
    // [ENREGISTREMENT] les cibles déjà écrites pendant la session (couche créée automatiquement) ne sont pas rejouées :
    // elles restent à la valeur choisie au lieu d'être ramenées par une ancienne courbe (BASE ou autre couche).
    const W = recIds.get(i);
    if (out && recording(i) && W && W.size) {
      let f = null;
      for (const id of W) if (out[id]) { if (!f) f = Object.assign({}, out); delete f[id]; }
      if (f) out = f;
    }
    return out;
  }
  function ensure(i, id, fill) {
    const T = holder(i); if (!T) return null;
    if (!T.au) T.au = {};
    if (!T.au[id]) { T.au[id] = new Array(N).fill(fill == null ? -1 : q3(fill)); ver++; }
    return T.au[id];
  }
  function list(i) { const a = lanes(i); return a ? Object.keys(a) : []; }
  function count(i) { return list(i).length; }
  function sample(a, p, len, stepped) {
    const L = Math.max(1, len) * RES, x = p * RES, k = Math.floor(x) % L, f = x - Math.floor(x), v0 = a[k];
    if (!(v0 >= 0)) return -1; if (stepped) return v0;
    const v1 = a[(k + 1) % L]; return v1 >= 0 ? v0 + (v1 - v0) * f : v0;
  }
  function write(i, id, x, p, h, stepped) {
    // toute cible écrite pendant un enregistrement (case armée, couche choisie ou couche créée) est masquée
    // de la relecture jusqu'à la fin de la session : l'ancienne courbe ne vient plus écraser la main.
    const autoRec = recording(i);
    if (recording(i)) allocAuto(i);
    const a = ensure(i, id); if (!a) return false;
    const T = TB.S.pat.t[i], L = Math.max(1, T.len) * RES, idx = Math.floor(p * RES) % L;
    x = q3(x);
    if (h && h.last >= 0 && h.last < L) {
      const n = (idx - h.last + L) % L;
      if (n > 0 && n <= L / 2) { for (let s = 1; s <= n; s++) a[(h.last + s) % L] = stepped ? (s < n ? h.lv : x) : q3(h.lv + (x - h.lv) * s / n); }
      else a[idx] = x;
    } else a[idx] = x;
    if (h) { h.last = idx; h.lv = x; }
    if (autoRec) markRec(i, id);
    ver++;
    return true;
  }

  // ---------- enregistrement ----------
  function touch(id0, r, x, src) {
    const id = canon(r); if (!id || /^mute:/.test(id) || !automatable(id)) return;
    if (manual.has(id) && !recording(ownerOf(r))) manual.set(id, x);
    const now = performance.now();
    let h = held.get(id);
    if (!h) { h = { i: ownerOf(r), last: -1, lv: x, rec: false }; held.set(id, h); }
    h.t = now; h.src = src || 'ui';
    if (!recording(h.i)) return;
    markRec(h.i, id);
    const p = posNow(h.i, TB.ctx.currentTime); if (p == null) return;
    if (allocAuto(h.i) < 0) return;
    if (!h.rec) { const a = lanes(h.i); if (!a || !a[id]) ST.auLane[h.i] = id; }
    if (write(h.i, id, x, p, h, parse(id).stepped)) h.rec = true;
  }
  // solo, effets de jeu : la valeur reste écrite jusqu'à la fin de l'enregistrement
  const actVal = (id) => { const P = parse(id); if (P.act === 'solo') return ST.solo[P.n] ? 1 : 0; return TB.pfx.on[P.n] ? 0.02 + 0.98 * TB.pfx.x[P.n] : 0; };
  function latchTouch(id, i) {
    if (/^mute:/.test(id)) return;
    if (manual.has(id) && !recording(i)) manual.set(id, actVal(id));
    let h = held.get(id);
    if (!h) { h = { i, last: -1, lv: actVal(id), rec: false, latch: true }; held.set(id, h); }
    h.t = performance.now(); h.src = 'latch';
    if (!recording(h.i)) return;
    markRec(h.i, id);
    const p = posNow(h.i, TB.ctx.currentTime); if (p == null) return;
    if (allocAuto(h.i) < 0) return;
    if (!h.rec) { const a = lanes(h.i); if (!a || !a[id]) ST.auLane[h.i] = id; }
    if (write(h.i, id, actVal(id), p, h, true)) h.rec = true;
  }
  const touchAct = (id, i) => latchTouch(id, i);
  const touchPfx = (k) => latchTouch('pfx:' + k, ownerOf(null));
  function finish(id, h) {
    held.delete(id); applied.delete(id); sched.delete(id);
    if (h.rec) { CTRL.emit('pattern', h.i); CTRL.commitSoon(250); }
  }
  function release() { for (const [id, h] of held) if (h.src === 'ui') finish(id, h); }
  // fin de l'enregistrement (bouton à la volée relâché, ● arrêté) : tout ce qui vient d'être fait est rejoué
  function endRec() {
    for (const [id, h] of held) { if (h.src === 'ui') { if (h.rec) { h.rec = false; h.last = -1; CTRL.emit('pattern', h.i); CTRL.commitSoon(250); } } else finish(id, h); }
    for (const i of [...autoLay.keys()]) if (!recording(i)) { autoLay.delete(i); fullWarn.delete(i); recIds.delete(i); }
    for (const i of [...fullWarn]) if (!recording(i)) fullWarn.delete(i);
  }

  // ---------- lecture ----------
  // appelé par le moteur à chaque pas de chaque piste (en avance, avec l'heure du pas)
  function hook(i, pos, t, dur) {
    const a = playLanes(i); if (!a) return null;
    let lock = null;
    for (const id in a) {
      if (held.has(id)) continue;
      const P = parse(id); if (P.act || P.i !== i || !P.m) continue;
      snap(id, i);
      const arr = a[id], v = arr[pos * RES];
      if (P.lock) { if (v >= 0) (lock || (lock = {}))[P.key] = PARAMS.from01(P.m, v); continue; }
      if (!P.timed) continue;
      for (let s = 0; s < RES; s++) {
        const x = arr[pos * RES + s]; if (!(x >= 0)) continue;
        const val = PARAMS.from01(P.m, x); if (sched.get(id) === val) continue;
        sched.set(id, val); TB.setParam(i, P.key, val, t + s * dur / RES);
      }
    }
    return lock;
  }
  function applyAct(P, v) {
    if (P.act === 'solo') { const on = v >= 0.5 ? 1 : 0, A = ST.solo; if (A[P.n] !== on) { A[P.n] = on; CTRL.applyMutes(); CTRL.emit('state', P.act); } return; }
    const on = v >= 0.01; if (on) TB.pfx.set(P.n, 1, (v - 0.02) / 0.98); else if (TB.pfx.on[P.n]) TB.pfx.set(P.n, 0);
  }
  // ---------- état manuel hors automation ----------
  function manualVal(id) { const P = parse(id); if (P.act) return actVal(id); return CTRL.get01(id); }
  // [ENREGISTREMENT] photo complète de la piste au moment de l'appui long : cibles automatisables de la piste,
  // effets globaux, macros et actions. C'est l'état à retrouver après la coupure de l'automation.
  function armLay(i, k) {
    i = i | 0;
    autoLay.delete(i); fullWarn.delete(i); recIds.delete(i);
    const pre = new Map();
    const add = (id) => {
      if (!id || /^mute:/.test(id)) return;
      const r = CTRL.resolve(id); if (!r) return;
      const c = canon(r); if (!c || !automatable(c)) return;
      const v = CTRL.get01(c); if (isFinite(v)) pre.set(c, v);
    };
    const addKey = (k, fx) => { if (!k) return; if (fx) add('fx:' + k); else add(k.indexOf(':') >= 0 ? k : 'p:' + i + ':' + k); };
    try { for (const pg of PARAMS.pages(i)) for (const k of pg.k) addKey(k, false); } catch (e) { /* rien */ }
    try { for (const pg of PARAMS.trackFxPages(i)) for (const k of pg.k) addKey(k, false); } catch (e) { /* rien */ }
    try { for (const pg of PARAMS.FXPAGES) for (const k of pg.k) addKey(k, true); } catch (e) { /* rien */ }
    for (let k = 0; k < 4; k++) add('mac:' + i + ':' + k);
    // actions (solo / effets de jeu) : lues par actVal, pas par CTRL.get01
    try { const s = actVal('solo:' + i); if (isFinite(s)) pre.set('solo:' + i, s); } catch (e) { /* rien */ }
    for (let k = 0; k < 16; k++) { try { const v = actVal('pfx:' + k); if (isFinite(v)) pre.set('pfx:' + k, v); } catch (e) { /* rien */ } }
    preRec.set(i, { k: k | 0, pre });
    // les cibles de l'ancienne automation qui jouent déjà à l'appui long : la photo devient leur état normal
    try {
      const active = new Set();
      for (let j = 0; j < 8; j++) { const a = playLanes(j); if (a) for (const id in a) active.add(id); }
      for (const id of active) if (pre.has(id)) manual.set(id, pre.get(id));
    } catch (e) { /* rien */ }
  }
  // mémorise la valeur manuelle AVANT la première écriture de l'automation (la photo d'enregistrement prime pendant celle-ci)
  function snap(id, i) {
    if (/^mute:/.test(id)) return;
    const rec = preRec.get(i), pre = rec && rec.pre;
    if (pre && pre.has(id)) { manual.set(id, pre.get(id)); return; }
    if (manual.has(id)) return;
    const P = parse(id); if (!P.act && !automatable(id)) return;
    const v = manualVal(id); if (isFinite(v)) manual.set(id, v);
  }
  // avant un geste manuel : si la cible est en cours d'enregistrement, sa photo d'appui long sert d'état normal
  function before(id, r) {
    if (!id || /^mute:/.test(id)) return;
    // [IDENTIFIANT] « lvl:0 », « slot:3 », « cut:0 »… : same cible que la courbe canonique « p:0:mix.level » ;
    // sans cela la valeur manuelle était mémorisée sous un identifiant que la lecture d'automation ne reconnaissait
    // pas, et restoreManual() la remettait à chaque trame pendant l'enregistrement (faders et molettes bloqués).
    const cid = canon(r) || id;
    const i = (r && (r.kind === 'p' || r.kind === 'mc')) ? r.i : ownerOf(r);
    if (!recording(i)) return;
    const rec = preRec.get(i), pre = rec && rec.pre;
    if (pre && pre.has(cid)) { manual.set(cid, pre.get(cid)); return; }
    if (manual.has(cid)) return;
    const P = parse(cid); if (!P.act && !automatable(cid)) return;
    const v = CTRL.get01(cid); if (isFinite(v)) manual.set(cid, v);
  }
  function restore(id) {
    const v = manual.get(id); if (v == null) return;
    const P = parse(id);
    manual.delete(id); sched.delete(id); applied.delete(id);
    if (P.act) { applyAct(P, v); return; }
    CTRL.set01(id, v, 'auto');
  }
  // rétablit l'état manuel des cibles qu'aucune automation active ne pilote plus
  function restoreManual() {
    if (!manual.size) return;
    const active = new Set();
    for (let i = 0; i < 8; i++) { const a = playLanes(i); if (a) for (const id in a) active.add(id); }
    for (let i = 0; i < 8; i++) {
      if (!recording(i)) continue;
      // cibles en cours d'écriture : elles sont masquées à la lecture, mais restent « pilotées » pour ne pas
      // être ramenées à leur valeur manuelle d'avant l'enregistrement
      const W = recIds.get(i); if (W) for (const id of W) active.add(id);
      const k = (ST.auLay && ST.auLay.i === i) ? (ST.auLay.k | 0) : ((ST.edLay | 0) > 0 ? (ST.edLay | 0) : -1);
      if (k >= 0) { const C = k > 0 && TB.couches ? TB.couches.get(i, k) : TB.S.pat.t[i]; if (C && C.au) for (const id in C.au) active.add(id); }
    }
    let n = 0;
    for (const id of [...manual.keys()]) if (!active.has(id) && !held.has(id)) { restore(id); n++; }
    if (n) CTRL.commitSoon(250);   // l'état manuel rétabli est persisté (la sauvegarde du clic a lieu avant le retour)
  }
  function resetManual() { manual.clear(); preRec.clear(); sched.clear(); applied.clear(); autoLay.clear(); lastAuto.clear(); fullWarn.clear(); recIds.clear(); }
  function tick() {
    const pnow = performance.now();
    for (const i of [...autoLay.keys()]) if (!recording(i)) { autoLay.delete(i); fullWarn.delete(i); recIds.delete(i); }
    for (const i of [...recIds.keys()]) if (!recording(i)) recIds.delete(i);
    for (const i of [...fullWarn]) if (!recording(i)) fullWarn.delete(i);
    // [ENREGISTREMENT] la photo ne sert que pendant l'enregistrement ; à la fin, elle devient l'état normal des
    // cibles que l'automation enregistrée pilote (les autres n'ont pas été automatisées).
    for (const [i, rec] of [...preRec.entries()]) {
      if (recording(i)) continue;
      const k = rec.k | 0;
      const a = k > 0 && TB.couches ? ((TB.couches.get(i, k) || {}).au) : ((TB.S.pat.t[i] || {}).au);
      if (a) for (const id in a) if (rec.pre.has(id)) manual.set(id, rec.pre.get(id));
      preRec.delete(i);
    }
    restoreManual();
    if (!TB.playing) { if (sched.size) sched.clear(); if (applied.size) applied.clear(); }
    for (const [id, h] of held) {
      if (h.src === 'midi' && pnow - h.t > 350) finish(id, h);
      else if (h.src === 'latch' && (h.rec ? !recording(h.i) : pnow - h.t > 350)) finish(id, h);
    }
    if (!TB.playing || !TB.ctx) { if (held.size) for (const [, h] of held) if (h.rec) { h.rec = false; h.last = -1; CTRL.emit('pattern', h.i); } return; }
    const now = TB.ctx.currentTime;
    // molette tenue au doigt, sourdine / solo / effet touchés : la valeur continue de s'écrire
    for (const [id, h] of held) {
      if (!recording(h.i)) continue;
      const p = posNow(h.i, now); if (p == null) continue;
      const P = parse(id); if (!P.m) continue;
      if (h.src === 'latch') { if (h.rec) write(h.i, id, actVal(id), p, h, true); continue; }
      if (write(h.i, id, CTRL.get01(id), p, h, P.stepped)) h.rec = true;
    }
    for (let i = 0; i < 8; i++) {
      const a = playLanes(i); if (!a) continue;
      let p = null;
      for (const id in a) {
        if (held.has(id)) continue;
        const P = parse(id); if (!P.m || P.timed) continue;
        if (p == null) { p = posNow(i, now); if (p == null) break; }
        const v = sample(a[id], p, TB.S.pat.t[i].len, P.stepped); if (v < 0) continue;
        snap(id, i);
        const o = applied.get(id); if (o != null && Math.abs(o - v) < 0.002) continue;
        applied.set(id, v);
        if (P.act) { applyAct(P, v); continue; }
        if (P.lock) { const val = PARAMS.from01(P.m, v); if (P.key === 'algo' || P.key === 'mode') ETAT.kit.v[i][P.key] = val; else ETAT.kit.v[i].p[P.key] = val; continue; }  // affichage : le son vient du verrou du coup
        CTRL.set01(id, v, 'auto');
      }
    }
  }

  // ---------- édition des courbes (outils ; l'écran qui les affichait a été retiré) ----------
  function setRange(i, id, k0, k1, v0, v1) {
    const a = ensure(i, id), lo = Math.min(k0, k1), hi = Math.max(k0, k1), st = parse(id).stepped;
    for (let k = lo; k <= hi; k++) { const f = hi === lo ? 1 : (k - k0) / (k1 - k0); let v = v0 < 0 ? -1 : q3(v0 + (v1 - v0) * f); if (st && v >= 0) v = v1; a[Math.max(0, Math.min(N - 1, k))] = v; }
    ver++;
  }
  function clearLane(i, id) { const a = lanes(i); if (a && a[id]) { a[id].fill(-1); ver++; } }
  function remove(i, id) { const a = lanes(i); if (a && a[id]) { delete a[id]; if (!Object.keys(a).length) delete holder(i).au; ver++; } applied.delete(id); sched.delete(id); }
  function smooth(i, id) {
    const a = lanes(i) && lanes(i)[id]; if (!a || parse(id).stepped) return;
    const L = Math.max(1, TB.S.pat.t[i].len) * RES, b = a.slice();
    for (let k = 0; k < L; k++) { if (!(a[k] >= 0)) continue; let s = 0, n = 0; for (let d = -2; d <= 2; d++) { const x = a[(k + d + L) % L]; if (x >= 0) { s += x; n++; } } b[k] = q3(s / n); }
    for (let k = 0; k < L; k++) a[k] = b[k]; ver++;
  }
  function add(i, id) { ensure(i, id, ACT.test(id) ? null : CTRL.get01(id)); return id; }
  function label(id) {
    const P = parse(id); if (!P.m) return id;
    if (P.act) return P.m.lbl;
    return (P.r.kind === 'fx' ? 'FX ' : '') + P.m.lbl;
  }
  // points écrits d'une courbe (pour la liste)
  function filled(i, id) { const a = lanes(i) && lanes(i)[id]; if (!a) return 0; const L = Math.max(1, TB.S.pat.t[i].len) * RES; let n = 0; for (let k = 0; k < L; k++) if (a[k] >= 0) n++; return n / L; }
  function valText(id, v) { const P = parse(id); if (P.act === 'solo') return v >= 0.5 ? 'OUI' : 'NON'; if (P.act) return v >= 0.01 ? PARAMS.pfxText(TB.pfx.effect(P.n), (v - 0.02) / 0.98) : 'ARRÊT'; return P.m ? PARAMS.fmt(P.m, PARAMS.from01(P.m, v)) : ''; }

  // [SOURDINE] retire les anciennes courbes mute:i de la base et des couches (elles ne sont plus jouées)
  function stripMute() {
    let n = 0;
    const scan = (X) => { if (!X || !X.au) return; for (const id in X.au) if (/^mute:/.test(id)) { delete X.au[id]; n++; } };
    if (TB.S && TB.S.pat && Array.isArray(TB.S.pat.t)) for (const T of TB.S.pat.t) scan(T);
    if (TB.S && Array.isArray(TB.S.lay)) for (const L of TB.S.lay) if (Array.isArray(L)) for (const X of L) scan(X);
    return n;
  }

  setInterval(tick, 15);
  TB.setAutoHook(hook); TB.setMuteHook(null);
  return { RES, N, touch, touchAct, touchPfx, release, endRec, onPos, posNow, clearHist, lanes, list, count, sample, setRange, clearLane, remove, smooth, add, label, canon, automatable, parse, filled, valText, stripMute, resetManual, armLay, before,
    recording, get ver() { return ver; }, held: (id) => held.has(id), isRecording: () => [...held.values()].some((h) => h.rec) };
})();
