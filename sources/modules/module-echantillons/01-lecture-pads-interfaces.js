  // ================= lecture =================
  const VO = new WeakMap(), PB = new Float32Array(8), SUS = [0, 0, 0, 0, 0, 0, 0, 0];
  // [DÉCLENCHEMENT] banque de pads jouée au clavier (map 1) : 0 NOTE (le pad de la note), 1 VÉLOCITÉ (la force choisit le pad),
  // 2 HASARD, 3 SUIVANT (les pads pleins, dans l'ordre ; le compteur repart au changement de banque). Le pad sort à sa hauteur.
  const TRIG = ['NOTE', 'VÉLOCITÉ', 'HASARD', 'SUIVANT'], NX = [];
  function pickPad(i, B, vel) {
    const full = []; B.zones.forEach((z, k) => { if (z.smp >= 0 || z.mo) full.push(k); }); if (!full.length) return -1;
    const m = B.trig | 0, n = full.length;
    if (m === 1) return full[Math.min(n - 1, Math.floor(clamp(vel, 0, 1) * n))];
    if (m === 2) return full[Math.floor(Math.random() * n) % n];
    let c = NX[i]; if (!c || c.id !== B.id) c = NX[i] = { id: B.id, k: 0 };
    const k = full[c.k % n]; c.k = (c.k + 1) % n; return k;
  }
  function vl(c, i) { let a = VO.get(c); if (!a) { a = Array.from({ length: 8 }, () => []); VO.set(c, a); } return a[i]; }
  function zonesFor(B, p, note, vel, drum) {
    if (!B || !B.zones.length) return [];
    if (!drum && (p.map | 0) === 1) {
      const v = Math.round(vel * 127); let z = B.zones.filter((x) => note >= x.lo && note <= x.hi && v >= x.vlo && v <= x.vhi);
      if (!z.length) z = B.zones.filter((x) => note >= x.lo && note <= x.hi);
      if (!z.length) { let best = null, bd = 1e9; for (const x of B.zones) { const d = Math.abs(x.root - note); if (d < bd) { bd = d; best = x; } } z = best ? [best] : []; }
      return z;
    }
    return [B.zones[((p.smp | 0) % B.zones.length + B.zones.length) % B.zones.length]];
  }
  // bornes jouées d'une zone, en images du tampon (à l'envers : en images du tampon retourné) : le même calcul pour jouer et pour
  // préparer les tampons de boucle à l'avance
  function bornes(z, Z, len, p, RV) {
    let z0 = clamp(z.s0 || 0, 0, len - 1), z1 = clamp(z.e0 || len, z0 + 1, len);
    if (Z) { const w = z1 - z0; z1 = z0 + w * clamp(Z.b == null ? 1 : Z.b, 0, 1); z0 = z0 + w * clamp(Z.a || 0, 0, 1); if (z1 - z0 < 16) z1 = Math.min(len, z0 + 16); }
    const span = z1 - z0;
    let a = z0 + span * clamp(p.start || 0, 0, 1), b = z0 + span * clamp(p.end == null ? 1 : p.end, 0, 1); if (b - a < 16) b = Math.min(len, a + 16);
    if (Z && Z.thru) b = len;   // PLAY THRU : la tranche continue jusqu'à la fin du son d'origine
    if (RV) { const ra = len - b; b = len - a; a = ra; }
    return [a, b];
  }
  // [ALLÈGEMENT] tampons à l'envers et de boucle préparés après l'enregistrement d'une banque, hors du chemin des notes :
  // la première note d'un pad en PING-PONG, FONDU ou À L'ENVERS ne fabrique plus rien
  function preparer(B) {
    setTimeout(() => {
      for (const z of B.zones) {
        const S = z.smp >= 0 ? B.samples[z.smp] : null; if (!S || !S.buf) continue;
        const RV = !!z.rev, buf = RV ? revBuf(S) : S.buf, md = z.md != null ? z.md | 0 : (z.lp ? 2 : 1);
        if (md === 2 && (z.pp || z.xf > 0)) { const ab = bornes(z, z, buf.length, { start: 0, end: 1 }, RV); loopBuf(S, RV, Math.round(ab[0]), Math.round(ab[1]), z.pp ? 'pp' : 'xf', z.xf); }
      }
    }, 0);
  }
  // [ALLÈGEMENT] relevés : voix (en cours, pic, plafond), voix volées, notes en retard ou ignorées, sons écrits, durée du dernier
  // enregistrement, tampons de boucle fabriqués (lus par RÉGLAGES › AUDIO)
  const AUDIT = { voix: 0, pic: 0, cap: 0, volees: 0, retard: 0, ignorees: 0, sons: 0, sauve: 0, boucles: 0 };
  let ctxVif = null;   // contexte audio de l'écoute (pour compter les voix en cours)
  const RETARD_MAX = 0.06;   // une note du séquenceur arrivée plus de 60 ms en retard (fil principal bloqué) n'est pas jouée : pas de rafale
  const capVoix = () => (typeof TB !== 'undefined' && TB.eco && TB.eco.on ? 12 : 32);   // plafond de voix, toutes pistes confondues
  function envAt(V, t) { const e = V.e; if (t <= V.t) return 0; if (t < V.t + e.atk) return e.peak * (t - V.t) / e.atk; return e.peak * e.sus + (e.peak - e.peak * e.sus) * Math.exp(-(t - V.t - e.atk) / e.dk); }
  function release(V, t, r) {
    if (V.rel) return; V.rel = 1; const g = V.g.gain;
    try { if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(envAt(V, t), t); } } catch (e) { /* rien */ }
    g.setTargetAtTime(0, t, Math.max(0.002, r) / 4);
    for (const s of V.src) { try { s.stop(t + r * 1.6 + 0.03); } catch (e) { /* déjà arrêtée */ } }
  }
  // [PAD MIDI] un pad en SORTIE MIDI ne sonne pas : il envoie NOTE ON / OFF (canal, note, sortie du pad) par SMP.sortie,
  // posé par l'interface (ui-sampler.js). Rien n'est envoyé pendant un rendu hors temps réel (export WAV).
  const MV = Array.from({ length: 8 }, () => []);   // notes MIDI tenues, par piste
  function midiMsg(on, x, vel, t, ctx) { if (typeof SMP.sortie === 'function') { try { SMP.sortie({ on, ch: x.ch, n: x.n, v: on ? Math.max(1, Math.round(clamp(vel, 0, 1) * 127)) : 0, dev: x.dev, t }, ctx); } catch (e) { /* rien */ } } }
  function midiPad(i, Z, note, vel, t, A, EM) {
    const c = A.ctx; if (typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext) return null;
    const x = { note, ch: clamp((Z.mch || 1) - 1, 0, 15), n: clamp(Z.mnote == null ? Z.root | 0 : Z.mnote | 0, 0, 127), dev: Z.mdev || '' };
    midiMsg(true, x, vel, t, c);
    if (EM === 0) midiMsg(false, x, 0, t + 0.1, c); else MV[i].push(x);   // ONE-SHOT : note courte ; TENU et BOUCLE : jusqu'au relâchement
    return null;
  }
  function midiOff(i, note, t, c) { const L = MV[i]; for (let k = L.length - 1; k >= 0; k--) if (note == null || L[k].note === note) { midiMsg(false, L[k], 0, t, c); L.splice(k, 1); } }
  // [TRANCHES] même moteur que les pads, mais chaque touche joue une tranche du sample chargé :
  // le clavier part de DO2 (PADN = 36) : cette note joue la tranche 1, la suivante la tranche 2, etc. (64 tranches au plus).
  // Découpe du script CHOP : 'transitoires' (RMS > 0,35 sur des fenêtres de 10 ms, anti-doublon de 50 ms)
  // ou 'grille' (N parts égales). Les bornes sont en secondes, recalculées pour chaque buffer et mémorisées.
  function detectTransients(buf, threshold = 0.35) {
    const data = buf.getChannelData(0), sr = buf.sampleRate;
    const windowSize = Math.floor(sr * 0.01), out = [];
    if (!(windowSize > 0)) return out;
    for (let i = 0; i < data.length; i += windowSize) {
      let sum = 0;
      for (let j = 0; j < windowSize && i + j < data.length; j++) { const x = data[i + j]; sum += x * x; }
      const rms = Math.sqrt(sum / windowSize);
      if (rms > threshold) {
        const t = i / sr;
        if (!out.length || t - out[out.length - 1] > 0.05) out.push(t);
      }
    }
    return out;
  }
  const SLICE_BOUNDS = new WeakMap();
  function sliceBounds(buf, p) {
    const mode = (p && (p.smode | 0)) === 1 ? 'grille' : 'transitoires';
    const n = Math.max(2, Math.min(64, p && p.slices != null ? p.slices | 0 : 16));
    const key = mode + ':' + n;
    let cache = SLICE_BOUNDS.get(buf); if (!cache) { cache = new Map(); SLICE_BOUNDS.set(buf, cache); }
    let bounds = cache.get(key); if (bounds) return bounds;
    const dur = buf.duration;
    if (mode === 'grille') {
      const len = dur / n;
      bounds = Array.from({ length: n }, (_, i) => ({ a: i * len, b: (i + 1) * len }));
    } else {
      const ts = detectTransients(buf, 0.35).slice(0, 64);
      bounds = ts.map((t, i) => ({ a: t, b: i + 1 < ts.length ? ts[i + 1] : dur }));
    }
    cache.set(key, bounds);
    return bounds;
  }
  // [TRANCHE] chacune des 64 tranches a ses propres réglages, stockés à part de ceux de la piste dans
  // p.sliceParams (tableau clairsemé : une tranche jamais touchée garde les valeurs par défaut).
  // La lecture (mode TENU par défaut), l'attaque / la relâche, le début / la fin, l'envers, l'accord,
  // le filtre et l'échantillon sont donc indépendants d'une tranche à l'autre ; les réglages globaux
  // de la piste restent le repli. cut >= 19 kHz laisse le filtre contourné (BYPASS).
  const SLICE_R = { smp: [0, 9999], map: [0, 1], cut: [20, 20000], mode: [0, 2], start: [0, 1], end: [0, 1], rev: [0, 1], tune: [-24, 24], atk: [0.001, 4], rel: [0.01, 6] };
  function sliceDefaults(p) {
    // héritage des réglages de la piste, sauf la lecture qui part en TENU pour chaque tranche
    return { smp: p && p.smp | 0, map: p && p.map | 0, cut: (p && p.cut) || 20000, mode: 1,
      start: (p && p.start) || 0, end: p && p.end != null ? p.end : 1, rev: p && p.rev ? 1 : 0, tune: (p && p.tune) || 0,
      atk: p && p.atk != null ? p.atk : 0.001, rel: p && p.rel != null ? p.rel : 0.08 };
  }
  function sliceAt(p, k) {
    k = Math.max(0, Math.min(63, k | 0));
    const arr = p && Array.isArray(p.sliceParams) ? p.sliceParams : null;
    const o = arr && arr[k] && typeof arr[k] === 'object' ? arr[k] : null;
    return o ? Object.assign(sliceDefaults(p), o) : sliceDefaults(p);
  }
  function sliceParam(p, k, key) { return sliceAt(p, k)[key]; }
  function setSliceParam(p, k, key, v) {
    if (!p || !SLICE_R[key]) return;
    if (!Array.isArray(p.sliceParams)) p.sliceParams = [];
    k = Math.max(0, Math.min(63, k | 0));
    const o = p.sliceParams[k] && typeof p.sliceParams[k] === 'object' ? p.sliceParams[k] : (p.sliceParams[k] = sliceDefaults(p));
    const d = sliceDefaults(p);
    for (const k2 in d) if (o[k2] == null) o[k2] = d[k2];
    o[key] = clamp(+v || 0, SLICE_R[key][0], SLICE_R[key][1]);
    return o[key];
  }
  function sliceInfo(kv, p, idx) {
    const B = BANKS.get(p.bank); if (!B || !B.zones.length) return null;
    const n = B.zones.length, bi = (((p.smp | 0) % n) + n) % n, bz = B.zones[bi];
    if (!bz || !(bz.smp >= 0) || !B.samples[bz.smp] || !B.samples[bz.smp].buf) return null;
    // nombre de touches utiles : celui de l'échantillon de la piste (la matrice et le clavier s'y accordent)
    const bS = B.samples[bz.smp], bbuf = p.rev ? revBuf(bS) : bS.buf;
    const count = sliceBounds(bbuf, p).length;
    // échantillon propre à CETTE tranche, puis ses propres bornes (même découpe que la piste)
    const sp = sliceAt(p, idx), zi = ((((sp.smp | 0) % n) + n) % n), z = B.zones[zi];
    if (!z || !(z.smp >= 0) || !B.samples[z.smp] || !B.samples[z.smp].buf) return null;
    const S = B.samples[z.smp], q = Object.assign({}, p, sp), buf = q.rev ? revBuf(S) : S.buf;
    const bounds = sliceBounds(buf, q);
    if (!bounds.length) return null;
    return { buf, sr: buf.sampleRate, bounds, count, at: ((idx % bounds.length) + bounds.length) % bounds.length };
  }
  function playSlice(i, note, vel, t, A) {
    const c = A.ctx, G = A.G; if (!c || !G) return null;
    const kv = A.S.kit.v[i], p = kv.p;
    const idx = (note | 0) - PADN;
    const si = sliceInfo(kv, p, idx); if (!si || idx < 0 || idx >= si.count) return null;
    // [TRANCHE JOUÉE] en jeu réel, la tranche déclenchée devient la tranche choisie de la piste :
    // le graphe des tranches et son cadre la mettent ainsi en évidence pendant qu'elle sonne.
    if (!(typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext)) p.slice = idx;
    const L = vl(c, i), poly = Math.max(1, p.poly | 0);
    while (L.length >= poly) { const o = L.shift(); release(o, t, 0.006); }
    if (!(typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext)) {
      const all = VO.get(c), cap = capVoix(); let tot = 0; for (const x of all) tot += x.length; AUDIT.cap = cap; ctxVif = c;
      while (tot >= cap) { let oi = -1, ot = Infinity; all.forEach((x, k) => { if (x.length && x[0].t < ot) { ot = x[0].t; oi = k; } }); if (oi < 0) break; release(all[oi].shift(), t, 0.006); AUDIT.volees++; tot--; }
      AUDIT.voix = tot + 1; if (AUDIT.voix > AUDIT.pic) AUDIT.pic = AUDIT.voix;
    }
    const sp = sliceAt(p, idx), peak = (1 - p.vel + p.vel * clamp(vel, 0, 1.5)) * (p.gain == null ? 1 : p.gain);
    const sb = si.bounds[si.at];
    let a = sb.a * si.sr, b = sb.b * si.sr;
    const span = b - a;
    a += span * clamp(sp.start || 0, 0, 1);
    b = sb.a * si.sr + span * clamp(sp.end == null ? 1 : sp.end, 0, 1);
    a = Math.max(0, Math.round(a)); b = Math.min(si.buf.length, Math.round(b));
    if (b - a < 16) b = Math.min(si.buf.length, a + 16);
    if (b <= a) return null;
    const dur = (b - a) / si.sr;
    // LECTURE : 0 ONE-SHOT, 1 TENU (valeur par défaut des tranches), 2 BOUCLE. TENU et BOUCLE suivent
    // le relâchement de la touche ; ONE-SHOT joue la tranche jusqu'au bout.
    const EM = clamp(sp.mode | 0, 0, 2), boucle = EM === 2;
    const atk = Math.max(0.001, sp.atk == null ? 0.001 : +sp.atk || 0.001);
    const atkR = boucle ? atk : Math.min(atk, Math.max(0.001, dur * 0.5));
    const V = { note, t, src: [], nodes: [], rel: 0, rl: EM !== 0, grp: 0, lp: 0, relT: sp.rel != null ? sp.rel : p.rel, e: { peak, atk, sus: 1, dk: 1 } };
    const g = c.createGain(); V.g = g; let out = g;
    const cut = clamp(sp.cut == null ? 20000 : sp.cut, 20, c.sampleRate * 0.45);
    if ((p.ftype | 0) > 0 || cut < 19000) { const f = c.createBiquadFilter(); f.type = ['lowpass', 'highpass', 'bandpass'][p.ftype | 0] || 'lowpass'; f.frequency.value = cut; f.Q.value = 0.7 + (p.res || 0) * 18; g.connect(f); out = f; V.nodes.push(f); }
    out.connect(G.V[i].inp);
    // attaque propre à la tranche (1 ms au minimum) et fondu de 2 ms à la fin : la tranche ne claque pas
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + atkR);
    if (!boucle && dur > 0.004) { g.gain.setValueAtTime(peak, t + dur - 0.002); g.gain.linearRampToValueAtTime(0, t + dur); }
    const src = c.createBufferSource(); src.buffer = si.buf; src.connect(g);
    src._r = Math.pow(2, (sp.tune || 0) / 12); src.playbackRate.value = src._r;
    try {
      if (boucle) { src.loop = true; src.loopStart = a / si.sr; src.loopEnd = b / si.sr; src.start(t, a / si.sr); }
      else src.start(t, a / si.sr, dur);
    } catch (e) { try { g.disconnect(); } catch (x) { /* rien */ } return null; }
    src.onended = () => { const k = L.indexOf(V); if (k >= 0) L.splice(k, 1); for (const n of [g, ...V.nodes, ...V.src]) { try { n.disconnect(); } catch (e) { /* rien */ } } };
    V.src.push(src); L.push(V); return V;
  }
  function play(i, note, vel, t, drum, A) {
    const c = A.ctx, G = A.G; if (!c || !G) return null;
    const kv = A.S.kit.v[i], p = kv.p, B = BANKS.get(p.bank); let zs;
    if ((p.tranches | 0) === 1) return playSlice(i, note, vel, t, A);
    // [CLAVIER · TRANCHES] un loop (banque à une seule zone, hors banque de pads) joué au clavier :
    // chaque touche (note − racine) joue sa tranche, au lieu du sample entier transposé.
    if ((p.map | 0) === 1 && B && B.zones && B.zones.length === 1) return playSlice(i, note, vel, t, A);
    zs = zonesFor(B, p, note, vel, drum); let nat = false;
    if (B && B.pads && !drum && (p.map | 0) === 1 && (B.trig | 0) > 0) { const k = pickPad(i, B, vel); if (k >= 0) { zs = [B.zones[k]]; nat = true; } }
    if (!zs.length) return null;
    // [PADS] banque de pads : chaque pad a ses réglages (début / fin, à l'envers, boucle, attaque, release, filtre, groupe de coupure)
    const Z = B.pads ? zs[0] : null;
    // [PAD JOUÉ] prévient l'interface du pad déclenché (clavier, MIDI, séquenceur…) pour que la matrice,
    // la page TRANCHE, les paramètres et le graph suivent le slice qui sonne ; rien pendant un rendu hors ligne.
    if (Z && B.pads && (p.map | 0) === 1 && !drum && typeof SMP.padVue === 'function'
      && !(typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext)) {
      const kz = B.zones.indexOf(Z);
      if (kz >= 0) { try { SMP.padVue(i, B, kz); } catch (e) { /* rien */ } }
    }
    if (Z && Z.mo) return midiPad(i, Z, note, vel, t, A, Z.md != null ? Z.md | 0 : (Z.lp ? 2 : 1));
    if (Z && !(Z.smp >= 0)) return null;
    const L = vl(c, i), poly = B.pads && B.mono ? 1 : Math.max(1, p.poly | 0);   // MONO de la banque : une voix à la fois
    if (Z && Z.grp > 0) for (const o of L.slice()) if (o.grp === Z.grp) release(o, t, 0.008);
    while (L.length >= poly) { const o = L.shift(); release(o, t, 0.006); }
    // [ALLÈGEMENT] plafond de voix sur toutes les pistes (12 en ÉCO, 32 sinon) : la voix la plus ancienne cède sa place
    if (!(typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext)) {
      const all = VO.get(c), cap = capVoix(); let tot = 0; for (const x of all) tot += x.length; AUDIT.cap = cap; ctxVif = c;
      while (tot >= cap) { let oi = -1, ot = Infinity; all.forEach((x, k) => { if (x.length && x[0].t < ot) { ot = x[0].t; oi = k; } }); if (oi < 0) break; release(all[oi].shift(), t, 0.006); AUDIT.volees++; tot--; }
      AUDIT.voix = tot + 1; if (AUDIT.voix > AUDIT.pic) AUDIT.pic = AUDIT.voix;
    }
    const peak = (1 - p.vel + p.vel * clamp(vel, 0, 1.5)) * (p.gain == null ? 1 : p.gain), atk = Math.max(0.001, Z ? Z.atk || 0.001 : p.atk || 0.001);
    // mode de lecture : par pad (md : 0 ONE-SHOT, 1 TENU, 2 BOUCLE) ; par défaut TENU (pas de boucle qui part toute seule) ; sans md, on garde l'ancien réglage lp
    const EM = Z ? (Z.md != null ? Z.md | 0 : (Z.lp ? 2 : 1)) : (p.mode | 0);
    // DECAY du pad (Z.dk, en secondes) : le son s'éteint tout seul après l'attaque, quelle que soit la durée de la note
    const DK = Z && Z.dk > 0 ? Math.max(0.01, +Z.dk) : 0;
    const V = { note, t, src: [], nodes: [], rel: 0, rl: EM !== 0, grp: Z ? Z.grp | 0 : 0, lp: Z ? Z.lp | 0 : 0, relT: Z ? Z.rel : null, e: { peak, atk, sus: DK ? 0 : clamp(p.sus == null ? 1 : p.sus, 0, 1), dk: DK ? DK / 3 : Math.max(0.005, p.dec || 1) / 3 } };
    const g = c.createGain(); V.g = g; let out = g;
    if (Z && Z.cut < 0.99) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 40 * Math.pow(500, clamp(Z.cut, 0, 1)); f.Q.value = 0.9; g.connect(f); out = f; V.nodes.push(f); }
    else if ((p.ftype | 0) > 0 || (p.cut || 20000) < 19000) { const f = c.createBiquadFilter(); f.type = ['lowpass', 'highpass', 'bandpass'][p.ftype | 0] || 'lowpass'; f.frequency.value = clamp(p.cut || 20000, 20, c.sampleRate * 0.45); f.Q.value = 0.7 + (p.res || 0) * 18; g.connect(f); out = f; V.nodes.push(f); }
    out.connect(G.V[i].inp);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + atk); g.gain.setTargetAtTime(peak * V.e.sus, t + atk, V.e.dk);   // (DECAY : sus 0)
    const loopOK = !drum && (Z ? EM === 2 : (p.mode | 0) === 2), RV = Z ? !!Z.rev : !!p.rev;
    let left = 0;
    for (const z of zs) {
      const S = B.samples[z.smp]; if (!S || !S.buf) continue;
      const buf = RV ? revBuf(S) : S.buf, len = buf.length, sr = buf.sampleRate;
      const ab = bornes(z, Z, len, p, RV), a = ab[0], b = ab[1];
      // boucle du pad en PING-PONG ou avec FONDU : tampon de boucle tout prêt (il faut le choisir avant de créer la source)
      const LB = loopOK && Z && (Z.pp || Z.xf > 0) ? loopBuf(S, RV, Math.round(a), Math.round(b), Z.pp ? 'pp' : 'xf', Z.xf) : null;
      const src = c.createBufferSource(); src.buffer = LB ? LB.buf : buf;
      const semis = (drum ? note : nat ? 0 : note - z.root) + (p.tune || 0) + (z.tune || 0) / 100;
      src._r = Math.pow(2, semis / 12); src.playbackRate.value = src._r * Math.pow(2, PB[i] / 12);
      const zg = c.createGain(); zg.gain.value = z.gain == null ? 1 : z.gain; src.connect(zg);
      const pan = clamp((z.pan || 0) + (p.pan || 0), -1, 1);
      if (pan && c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = pan; zg.connect(pn); pn.connect(g); V.nodes.push(pn); } else zg.connect(g);
      if (LB) { src.loop = true; src.loopStart = LB.ls; src.loopEnd = LB.le; src.start(t, 0); }
      else if (loopOK) { src.loop = true; const lp = !RV && !Z && z.loop && z.loop[1] > z.loop[0] ? z.loop : [a, b]; src.loopStart = lp[0] / sr; src.loopEnd = lp[1] / sr; src.start(t, a / sr); }
      else src.start(t, a / sr, (b - a) / sr);
      if (DK) { try { src.stop(t + atk + DK * 1.6 + 0.02); } catch (e) { /* rien */ } }
      left++; src.onended = () => { if (--left > 0) return; const k = L.indexOf(V); if (k >= 0) L.splice(k, 1); for (const n of [g, ...V.nodes, ...V.src]) { try { n.disconnect(); } catch (e) { /* rien */ } } };
      V.src.push(src); V.nodes.push(zg);
    }
    if (!V.src.length) { try { g.disconnect(); } catch (e) { /* rien */ } return null; }
    L.push(V); return V;
  }
  function allOff(A, i) { const c = A && A.ctx; if (!c) return; const a = VO.get(c); if (!a) return; a.forEach((L, k) => { if (i != null && k !== i) return; for (const V of L.slice()) release(V, c.currentTime, 0.02); }); }
  const player = {
    init(A) { load(); },
    hit(i, t, vel, nt, A) { play(i, nt || 0, vel, t, true, A); },
    msg(i, m, A) {
      const c = A.ctx; if (!c) return; const t = m.t == null ? c.currentTime : Math.max(m.t, c.currentTime), kv = A.S.kit.v[i];
      // [ALLÈGEMENT] note du séquenceur arrivée en retard : jouée tout de suite (moins de 60 ms), sinon ignorée (pas de rafale)
      if (m.y === 'on' && m.t != null && m.t < c.currentTime - 0.002) { if (c.currentTime - m.t > RETARD_MAX) { AUDIT.ignorees++; return; } AUDIT.retard++; }
      switch (m.y) {
        case 'on': play(i, m.n, m.v == null ? 1 : m.v, t, false, A); break;
        case 'off': if (MV[i].length) midiOff(i, m.n, t, c); if (SUS[i]) { for (const V of vl(c, i)) if (V.note === m.n) V.held = 1; break; } for (const V of vl(c, i)) if (V.note === m.n && !V.rel && V.t <= t + 1e-4 && V.rl) release(V, t, Math.max(0.005, V.relT != null ? V.relT : kv.p.rel || 0.08)); break;
        case 'all': allOff(A, i); if (MV[i].length) midiOff(i, null, t, c); break;
        case 'pb': PB[i] = m.v || 0; for (const V of vl(c, i)) for (const s of V.src) s.playbackRate.setTargetAtTime(s._r * Math.pow(2, PB[i] / 12), c.currentTime, 0.01); break;
        case 'sus': SUS[i] = m.v ? 1 : 0; if (!SUS[i]) for (const V of vl(c, i)) if (V.held) release(V, c.currentTime, Math.max(0.005, kv.p.rel || 0.08)); break;
      }
    },
    allOff,
    // portrait du son : l'échantillon de la zone jouée (de DÉBUT à FIN), ramené à la fréquence demandée
    preview(i, o, A) {
      const kv = A.S.kit.v[i], p = kv.p, B = BANKS.get(p.bank), z = zonesFor(B, p, kv.root || 60, 0.85, i < 4)[0];
      if (!z) return { d: new Float32Array(Math.ceil(o.sec * o.sr)), sr: o.sr };
      const buf = B.samples[z.smp].buf, src = buf.getChannelData(0), sr = buf.sampleRate, z0 = z.s0 || 0, z1 = Math.min(buf.length, z.e0 || buf.length), span = z1 - z0;
      let a = z0 + span * clamp(p.start || 0, 0, 1), b = z0 + span * clamp(p.end == null ? 1 : p.end, 0, 1); if (b <= a) b = a + 1;
      const n = Math.min(Math.ceil(o.sec * o.sr), Math.ceil((b - a) / sr * o.sr)), d = new Float32Array(Math.ceil(o.sec * o.sr)), st = sr / o.sr;
      for (let k = 0; k < n; k++) { const x = p.rev ? b - k * st : a + k * st; d[k] = src[x | 0] || 0; }
      return { d, sr: o.sr };
    }
  };
  load();
  // ================= [PADS] façon Koala : banques « kit » de 16 pads (notes 36 à 51), réglages par pad =================
  const PADN = 36;
  const padZone = (k) => ({ n: 'PAD ' + (k + 1), md: 1, smp: -1, root: PADN + k, lo: PADN + k, hi: PADN + k, vlo: 0, vhi: 127, tune: 0, loop: null, s0: 0, e0: 0, gain: 1, pan: 0, a: 0, b: 1, rev: 0, lp: 0, atk: 0.001, rel: 0.05, cut: 1, grp: 0, pp: 0, xf: 0, thru: 0, dk: 0, mo: 0, tts: null });   // tts : null = pad sans mot figé (remet à zéro un ancien mot sur padSet / padClear / padSlice)
  async function padsNew(name) { return add({ name, kind: 'kit', pads: 1, samples: [], zones: Array.from({ length: 16 }, (_, k) => padZone(k)) }); }
  // enregistre la banque (les échantillons qui ne servent plus sont retirés)
  async function padsSave(B) {
    const t0 = performance.now();
    const used = [...new Set(B.zones.map((z) => z.smp).filter((x) => x >= 0))], map = new Map(used.map((x, j) => [x, j]));
    B.samples = used.map((x) => B.samples[x]); B.zones.forEach((z) => { if (z.smp >= 0) z.smp = map.get(z.smp); });
    B.size = B.samples.reduce((a, S) => a + S.buf.length * S.buf.numberOfChannels * 4, 0); changed();
    // l'audio d'un son ne s'écrit qu'une fois (son neuf, ou banque de la version 1)
    for (const S of B.samples) {
      if (!S.sid) S.sid = uid(); if (S.saved) continue;
      try { await dbPutSon({ id: S.sid, sr: S.buf.sampleRate, ch: Array.from({ length: S.buf.numberOfChannels }, (_, c) => S.buf.getChannelData(c).slice()) }); S.saved = true; AUDIT.sons++; }
      catch (e) { B.temp = true; }
    }
    const rec = { id: B.id, name: B.name, kind: 'kit', pads: 1, trig: B.trig | 0, mono: B.mono | 0, date: B.date || Date.now(), zones: B.zones.map((z) => Object.assign({}, z)),
      samples: B.samples.map((S) => ({ n: S.n, sid: S.sid })) };
    try { await dbPut(rec); } catch (e) { B.temp = true; }
    AUDIT.sauve = Math.round(performance.now() - t0); preparer(B);
    return B;
  }
  // met un son (AudioBuffer, ou { ch:[Float32Array…], sr }) sur le pad k
  async function padSet(B, k, src, name) {
    const buf = src instanceof AudioBuffer ? src : mkBuf(src.ch, src.sr); B.samples.push({ n: name || 'SON', buf });
    Object.assign(B.zones[k], padZone(k), { n: (name || 'SON').toUpperCase().slice(0, 24), smp: B.samples.length - 1, s0: 0, e0: buf.length });
    return padsSave(B);
  }
  // DÉTECTION DE LA RACINE : hauteur fondamentale du passage central (autocorrélation normalisée, 40 Hz – 2 kHz),
  // prend la plus courte période forte (évite l'octave du dessous) → note MIDI la plus proche. null si son non tonal.
  function detectRoot(chs, sr, s0, e0) {
    const len = e0 - s0; if (!sr || !chs.length || len < 2048) return null;
    const N = Math.min(8192, len >> 1), st = s0 + ((len - N) >> 1), x = new Float32Array(N);
    for (const c of chs) for (let i = 0; i < N; i++) x[i] += c[st + i] / chs.length;
    let e = 0; for (let i = 0; i < N; i++) e += x[i] * x[i]; if (e < 1e-6) return null;
    const lo = Math.max(2, Math.floor(sr / 2000)), hi = Math.min(N >> 1, Math.ceil(sr / 40)), r = new Float32Array(hi + 2);
    let best = 0;
    for (let l = lo; l <= hi; l++) {
      let a = 0, eh = 0, et = 0;
      for (let i = 0; i + l < N; i++) { const u = x[i], v = x[i + l]; a += u * v; eh += u * u; et += v * v; }
      r[l] = eh > 0 && et > 0 ? a / Math.sqrt(eh * et) : 0; if (r[l] > best) best = r[l];
    }
    if (best < 0.8) return null;
    for (let l = lo + 1; l < hi; l++) if (r[l] >= 0.9 * best && r[l] >= r[l - 1] && r[l] >= r[l + 1]) {
      const f = sr / l, note = Math.max(0, Math.min(127, Math.round(69 + 12 * Math.log2(f / 440))));
      return { note, f, conf: best };
    }
    return null;
  }
  // RACINE AUTO : règle la racine du pad (RACINE) sur la hauteur détectée ; le pad se transpose en conséquence
  async function padDetectRoot(B, k) {
    const z = B.zones[k], S = z && B.samples[z.smp]; if (!S || !S.buf) return null;
    const d = S.buf, chs = []; for (let c = 0; c < d.numberOfChannels; c++) chs.push(d.getChannelData(c));
    const r = detectRoot(chs, d.sampleRate, z.s0 || 0, z.e0 || d.length);
    if (r) { z.root = r.note; await padsSave(B); }
    return r;
  }
  // NORMALISER : règle le gain du pad pour que son pic (dans la zone, entre rognage et fin) soit à −0,4 dB ; plafond 4 (×4)
  async function padNormalize(B, k) {
    const z = B.zones[k], S = z && B.samples[z.smp]; if (!S || !S.buf) return 0;
    const d = S.buf, w = (z.e0 || d.length) - (z.s0 || 0), a = Math.round((z.s0 || 0) + w * (z.a || 0)), b = Math.round((z.s0 || 0) + w * (z.b == null ? 1 : z.b));
    let pk = 0; for (let c = 0; c < d.numberOfChannels; c++) { const x = d.getChannelData(c); for (let i = a; i < b; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v; } }
    if (pk < 1e-6) return z.gain == null ? 1 : z.gain;
    z.gain = Math.min(4, 0.95 / pk); await padsSave(B); return z.gain;
  }
  // RECADRER : le début et la fin choisis sur la forme d'onde deviennent les vraies bornes du pad (sans toucher au son)
  async function padCrop(B, k) {
    const z = B.zones[k]; if (!(z && z.smp >= 0)) return false;
    const s0 = z.s0 || 0, w = (z.e0 || 0) - s0, a = z.a || 0, b = z.b == null ? 1 : z.b;
    z.s0 = Math.round(s0 + w * a); z.e0 = Math.round(s0 + w * b); z.a = 0; z.b = 1;
    await padsSave(B); return true;
  }
  // CROP GÉNÉRAL : applique le DÉBUT / FIN de tous les pads qui partagent le même son (les tranches
  // d'une découpe sur les banques A à D) en une seule opération, puis remet leurs marqueurs à 0 / 1.
  async function padCropMany(list, ref) {
    let n = 0;
    for (const B of list || []) {
      if (!B || !B.zones) continue;
      let touched = false;
      for (const z of B.zones) {
        if (!z || !(z.smp >= 0)) continue;
        const S = B.samples && B.samples[z.smp]; if (!S || !S.buf) continue;
        if (ref && S !== ref && !(ref.sid != null && S.sid === ref.sid)) continue;
        const a = clamp(z.a || 0, 0, 1), b = clamp(z.b == null ? 1 : z.b, 0, 1);
        if (a <= 0 && b >= 1) continue;
        const s0 = z.s0 || 0, w = (z.e0 || S.buf.length) - s0;
        const na = Math.round(s0 + w * a), nb = Math.round(s0 + w * b);
        if (nb - na < 16) continue;
        z.s0 = na; z.e0 = nb; z.a = 0; z.b = 1; touched = true; n++;
      }
      if (touched) await padsSave(B);
    }
    return n;
  }
  // ---- ÉTIREMENT (hors ligne) : durée × f sans changer la hauteur. HQ = vocodeur de phase (N 2048) ; EXTRÊME = gros FFT à phases aléatoires (esprit PaulStretch, N 8192) ----
  const FTAB = {};
  function fftTab(n) { if (!FTAB[n]) { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let k = 0; k < n / 2; k++) { c[k] = Math.cos(2 * Math.PI * k / n); s[k] = Math.sin(2 * Math.PI * k / n); } FTAB[n] = { c, s }; } return FTAB[n]; }
  function fft(re, im, inv) {
    const n = re.length, T = fftTab(n), sg = inv ? 1 : -1;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) { const half = len >> 1, st = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
        const wr = T.c[k * st], wi = sg * T.s[k * st], a = i + k, b = a + half;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  const hann = (N) => Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const pause = () => new Promise((r) => setTimeout(r, 0));
  // vocodeur de phase : analyse à pas Ha, synthèse à pas Ha × f ; les phases avancent au rythme de la fréquence réelle de chaque raie
  async function stretchPV(x, f) {
    const N = 2048, Ha = N / 4, Hs = Math.max(1, Math.round(Ha * f)), W = hann(N), half = N / 2 + 1;
    const frames = Math.max(1, Math.floor((x.length - N) / Ha) + 1), out = new Float64Array(frames * Hs + N), nrm = new Float64Array(frames * Hs + N);
    let prev = new Float64Array(half), syn = new Float64Array(half), first = true;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let j = 0; j < frames; j++) {
      const p = j * Ha; for (let i = 0; i < N; i++) { re[i] = (x[p + i] || 0) * W[i]; im[i] = 0; }
      fft(re, im, false);
      const mag = new Float64Array(half), ph = new Float64Array(half);
      for (let k = 0; k < half; k++) { mag[k] = Math.hypot(re[k], im[k]); ph[k] = Math.atan2(im[k], re[k]); }
      for (let k = 0; k < half; k++) {
        if (first) { syn[k] = ph[k]; continue; }
        let d = ph[k] - prev[k] - 2 * Math.PI * k * Ha / N; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
        syn[k] += (2 * Math.PI * k * Ha / N + d) * (Hs / Ha);
      }
      first = false; prev = ph;
      for (let k = 0; k < half; k++) { re[k] = mag[k] * Math.cos(syn[k]); im[k] = mag[k] * Math.sin(syn[k]); if (k > 0 && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
      fft(re, im, true);
      const o = j * Hs; for (let i = 0; i < N; i++) { out[o + i] += re[i] * W[i]; nrm[o + i] += W[i] * W[i]; }
      if (j % 200 === 199) await pause();
    }
    // normalisation : au début et à la fin, le recouvrement est faible ; on plafonne le diviseur (0,5) pour ne pas exploser
    const res = new Float64Array(out.length); for (let i = 0; i < res.length; i++) res[i] = out[i] / Math.max(nrm[i], 0.5);
    return res;
  }
  // PaulStretch : gros FFT (8192), chaque trame lit la source plus lentement et garde son spectre avec des phases aléatoires
  async function stretchPS(x, f) {
    const N = 8192, Hs = N / 4, W = hann(N), outLen = Math.round(x.length * f), frames = Math.max(1, Math.ceil(outLen / Hs));
    const out = new Float64Array(frames * Hs + N), nrm = new Float64Array(frames * Hs + N), re = new Float64Array(N), im = new Float64Array(N);
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let j = 0; j < frames; j++) {
      const p = Math.round(j * Hs / f);
      for (let i = 0; i < N; i++) { re[i] = (x[p + i] || 0) * W[i]; im[i] = 0; }
      fft(re, im, false);
      for (let k = 1; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]), a = 2 * Math.PI * rnd(); re[k] = m * Math.cos(a); im[k] = m * Math.sin(a); re[N - k] = re[k]; im[N - k] = -im[k]; }
      im[0] = 0; im[N / 2] = 0;
      fft(re, im, true);
      const o = j * Hs; for (let i = 0; i < N; i++) { out[o + i] += re[i] * W[i]; nrm[o + i] += W[i] * W[i]; }
      if (j % 100 === 99) await pause();
    }
    const res = new Float64Array(outLen); for (let i = 0; i < outLen; i++) res[i] = out[i] / Math.max(nrm[i], 0.5); return res;
  }
  // ÉTIRER LE PAD : crée un nouveau son (la zone recadrée, étirée) et le donne au pad ; le son d'origine reste intact
  async function padStretch(B, k, f, mode) {
    const z = B.zones[k], S = z && B.samples[z.smp]; if (!S || !S.buf) return 0;
    const d = S.buf, sr = d.sampleRate, s0 = z.s0 || 0, w = (z.e0 || d.length) - s0;
    const a = Math.round(s0 + w * (z.a || 0)), b = Math.round(s0 + w * (z.b == null ? 1 : z.b));
    const outCh = []; for (let c = 0; c < d.numberOfChannels; c++) outCh.push(mode === 'ps' ? await stretchPS(d.getChannelData(c).subarray(a, b), f) : await stretchPV(d.getChannelData(c).subarray(a, b), f));
    const len = outCh[0].length, base = (z.n || 'SON').replace(/ ×.*$/, '');
    B.samples.push({ n: base.slice(0, 18) + ' ×' + f, buf: mkBuf(outCh.map((x) => Float32Array.from(x)), sr) });
    Object.assign(z, { smp: B.samples.length - 1, s0: 0, e0: len, a: 0, b: 1, loop: null });
    await padsSave(B); return len / sr;
  }
  async function padClear(B, k) { Object.assign(B.zones[k], padZone(k)); return padsSave(B); }
  // [TRANCHES · PRÉCISION] un transitoire est placé sur son premier échantillon : on part du pic de
  // l'attaque et on remonte tant que l'enveloppe reste au-dessus de 10 % de ce pic, au lieu de couper
  // au début de la fenêtre d'analyse de 10 ms.
  function refineOnset(d, a, b, rough, sr, hop) {
    const back = Math.max(1, Math.round(sr * 0.02));
    const lo = Math.max(a, rough - back), hi = Math.min(b, rough + hop);
    let pk = 0, pi = rough;
    for (let j = Math.max(a, rough); j < hi; j++) { const v = Math.abs(d[j]); if (v > pk) { pk = v; pi = j; } }
    if (pk < 1e-7) return rough;
    const th = pk * 0.1, fs = Math.max(1, Math.round(sr * 0.0005));
    let j = pi, onset = pi;
    while (j > lo) {
      const s = Math.max(lo, j - fs + 1);
      let m = 0; for (let q = s; q <= j; q++) { const v = Math.abs(d[q]); if (v > m) m = v; }
      if (m < th) break;
      onset = s; j = s - 1;
    }
    const e = Math.min(hi, onset + fs);
    for (let q = onset; q < e; q++) if (Math.abs(d[q]) >= th) return q;
    return onset;
  }
  // découpe le son du pad k sur les pads k, k+1… : mode 'grille' (n morceaux égaux) ou 'attaques' (au plus n morceaux).
  // En 'attaques', la première coupe est le premier transitoire (silence de tête ignoré) et chaque coupe suivante
  // est le début du transitoire suivant : la tranche s'arrête donc avant le transitoire d'après, sans résidu.
  function onsets(d, a, b, sr, max) {
    const lim = Math.max(1, max | 0);
    const hop = Math.max(64, Math.round(sr * 0.01)), E = [];
    for (let i = a; i < b; i += hop) { let s = 0; for (let j = i; j < Math.min(b, i + hop); j++) s += d[j] * d[j]; E.push(Math.sqrt(s / hop)); }
    if (!E.length) return [];
    let pk = 1e-9; for (const v of E) if (v > pk) pk = v;
    const out = [], gap = Math.round(0.06 * sr / hop);
    let last = -Infinity;
    if (E[0] >= pk * 0.12) { out.push(a); last = 0; }   // le son commence déjà dans la première fenêtre
    for (let i = 1; i < E.length && out.length < lim; i++) {
      const prev = (i >= 2 ? (E[i - 1] + E[i - 2]) / 2 : E[i - 1]) + pk * 0.02;
      if (E[i] > prev * 2 && E[i] > pk * 0.12 && i - last >= gap) {
        const on = refineOnset(d, a, b, Math.max(a, a + i * hop), sr, hop);
        if (!out.length || on - out[out.length - 1] > sr * 0.03) { out.push(on); last = i; }
      }
    }
    return out.slice(0, lim);
  }
  // découpe la zone srcK de srcB sur les pads de dstB à partir de start, puis sur suite :
  // mode 'grille' (n morceaux égaux) ou 'attaques' (au plus n morceaux, points de coupe analysés).
  // Le son source est partagé par référence ; srcB n'est pas modifié si dstB est une autre banque.
  async function sliceTo(srcB, srcK, mode, n, dstB, start, suite, resetAll) {
    const z = srcB.zones[srcK], S = z && (z.smp >= 0) && srcB.samples[z.smp]; if (!S || !S.buf) return 0;
    const d = S.buf.getChannelData(0), sr = S.buf.sampleRate, k0 = Math.max(0, start | 0);
    const pos = []; for (let j = k0; j < dstB.zones.length; j++) pos.push([dstB, j]);
    for (const X of suite || []) if (X && X !== dstB && X.pads) for (let j = 0; j < X.zones.length; j++) pos.push([X, j]);
    const s0 = z.s0 || 0, e0 = z.e0 || S.buf.length, w = e0 - s0;
    const a = Math.round(s0 + w * (z.a || 0)), b = Math.round(s0 + w * (z.b == null ? 1 : z.b));
    const room = Math.min(64, pos.length), m = Math.min(Math.max(1, n | 0), room);
    let cuts = mode === 'attaques' ? onsets(d, a, b, sr, Math.min(n || 16, room)) : Array.from({ length: m }, (_, j) => Math.round(a + (b - a) * j / m));
    if (!cuts.length) cuts = [a];
    const base = String(z.n || 'SON').replace(/ · \d+$/, ''), touched = new Set();
    // LOAD d'un sample : toute la matrice des pads repart neutre (sons et réglages par défaut) avant d'écrire les tranches.
    if (resetAll) for (const X of new Set([dstB].concat((suite || []).filter(Boolean)))) {
      if (!X || !X.zones) continue;
      X.samples = []; for (let q = 0; q < X.zones.length; q++) Object.assign(X.zones[q], padZone(q)); touched.add(X);
    }
    cuts.forEach((c0, j) => {
      const [X, q] = pos[j], c1 = j + 1 < cuts.length ? cuts[j + 1] : b;
      let si = X.samples.indexOf(S); if (si < 0) { X.samples.push(S); si = X.samples.length - 1; }   // le même son, partagé
      Object.assign(X.zones[q], padZone(q), { n: base.slice(0, 18) + ' · ' + (j + 1), smp: si, s0: c0, e0: Math.max(c0 + 16, c1) }); touched.add(X);
    });
    for (const X of touched) await padsSave(X);
    return cuts.length;
  }
  // suite : banques qui prennent la suite quand les pads de B ne suffisent pas (découpe EQUAL jusqu'à 64 : banques B, C, D…)
  async function padSlice(B, k, mode, n, suite) { return sliceTo(B, k, mode, n, B, k, suite); }
  // [LOOP → PADS] découpe le sample d'une banque (src) et écrit les tranches dans une autre banque de pads (dst)
  async function padSliceTo(srcB, srcK, mode, n, dstB, start, suite, resetAll) { return sliceTo(srcB, srcK, mode, n, dstB, start, suite, resetAll); }
  // coupes automatiques (début du 1er transitoire, puis chaque transitoire suivant) plafonnées à max :
  // sert à vérifier avant la découpe si le sample dépasse la capacité des pads (64 slices au maximum).
  function autoCuts(srcB, srcK, max) {
    const z = srcB && srcB.zones ? srcB.zones[srcK] : null, S = z && z.smp >= 0 && srcB.samples ? srcB.samples[z.smp] : null;
    if (!S || !S.buf) return [];
    const d = S.buf.getChannelData(0), sr = S.buf.sampleRate, s0 = z.s0 || 0, e0 = z.e0 || S.buf.length, w = e0 - s0;
    const a = Math.round(s0 + w * (z.a || 0)), b = Math.round(s0 + w * (z.b == null ? 1 : z.b));
    return onsets(d, a, b, sr, max || 64);
  }
  return {
    player, boucle, TRIG, sliceBounds, sliceParam, setSliceParam, sliceDefaults, get audit() { const a = ctxVif && VO.get(ctxVif); return Object.assign({}, AUDIT, { voix: a ? a.reduce((n, x) => n + x.length, 0) : 0 }); }, importFiles, padsNew, padsSave, padSet, padClear, padSlice, padSliceTo, autoCuts, padNormalize, padDetectRoot, detectRoot, padCrop, padCropMany, padStretch, PADN, mkBuf, remove, rename, load, kitOrder, noteInName, parseWav, parseAiff, parseSf2, parseSfz, unzip, decode,
    get rev() { return rev; }, on: (f) => subs.push(f),
    list: () => [...BANKS.values()].sort((a, b) => (b.date || 0) - (a.date || 0)), get: (id) => BANKS.get(id) || null,
    names: (id) => { const B = BANKS.get(id); return B ? B.zones.map((z) => z.n) : []; }
  };
})();
if (typeof self !== 'undefined') self.SMP = SMP;

TB_MODULE({
  id: 'sample', n: 'ÉCHANTILLONS', court: 'SAMPLES', pistes: 'toutes', root: 60,
  mix: { drive: 0, send: 0.05, level: 0.75 },
  defaults: () => ({ bank: '', smp: 0, map: 0, tranches: 0, smode: 0, slices: 16, slice: 0, mode: 0, start: 0, end: 1, rev: 0, tune: 0, atk: 0.001, dec: 1, sus: 1, rel: 0.08, cut: 20000, res: 0, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8, sliceParams: [] }),
  labels: [['smp', 'start', 'end', 'tune'], ['atk', 'rel', 'cut', 'res']],
  ui: (H) => ({
    smp: Object.assign(H.en(['—'], 'ÉCHANTILLON'), { dynf: (kv) => { const n = SMP.names(kv.p.bank); return n.length ? n.map((x) => x.toUpperCase().slice(0, 18)) : ['—']; } }),
    map: H.en(['1 SON', 'CLAVIER'], 'JEU'), tranches: H.en(['PADS', 'TRANCHES'], 'MODE DÉCOUPE'),
    cut: H.log(20, 20000, 'FILTRE', (x) => (x >= 19000 ? 'BYPASS' : H.hz(x))),
    smode: H.en(['TRANSITOIRES', 'GRILLE'], 'DÉCOUPE'), slices: H.int(2, 64, 'TRANCHES', (x) => x), mode: H.en(['ONE-SHOT', 'TENU', 'BOUCLE'], 'LECTURE'),
    start: H.lin(0, 1, 'DÉBUT', H.pct), end: Object.assign(H.lin(0, 1, 'FIN', H.pct), { def: 1 }), rev: H.en(['NON', 'OUI'], 'À L’ENVERS'),
    ftype: H.en(['PASSE-BAS', 'PASSE-HAUT', 'PASSE-BANDE'], 'TYPE FILTRE'), poly: H.int(1, 16, 'POLYPHONIE', (x) => x),
    dec: H.log(0.01, 10, 'DECAY', H.sec), sus: Object.assign(H.lin(0, 1, 'SUSTAIN', H.pct), { def: 1 })
  }),
  pages: (P) => [{ n: 'ÉCHANTILLON', k: ['atk', 'rel', 'cut', 'mode', 'start', 'end', 'rev', 'tune', 'vel'] }, { n: 'ENVELOPPE · FILTRE', k: ['atk', 'dec', 'sus', 'rel', 'cut', 'res', 'ftype', 'poly'] }, { n: 'MIX', k: P.MIX }, { n: 'DÉCOUPE', k: ['tranches', 'smode', 'slices'] }],
  macros: [{ n: 'FILTRE', d: [['cut', 0.3, 1]] }, { n: 'ACCORD', d: [['tune', 0.35, 0.65]] }, { n: 'LONGUEUR', d: [['end', 0.08, 1]] }, { n: 'ESPACE', d: [['mix.send', 0, 0.8]] }],
  // familles de lecture : mêmes idées que les presets, pour « SON DANS LE STYLE »
  styles: { droit: { n: 'Droit' }, coupe: { n: 'Coupé' }, nappe: { n: 'Nappe' }, boucle: { n: 'Boucle' }, lofi: { n: 'Lo-fi' }, etire: { n: 'Étiré' } },
  presets: {
    'ORIGINAL': { start: 0, end: 1, rev: 0, mode: 0, tune: 0, atk: 0.001, dec: 1, sus: 1, rel: 0.08, cut: 20000, res: 0, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8 },
    'COURT': { start: 0, end: 0.35, rev: 0, mode: 0, tune: 0, atk: 0.001, dec: 0.2, sus: 0, rel: 0.03, cut: 12000, res: 0.1, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8 },
    'NAPPE': { start: 0, end: 1, rev: 0, mode: 1, tune: 0, atk: 0.15, dec: 1, sus: 0.9, rel: 0.8, cut: 6000, res: 0.1, ftype: 0, vel: 0.5, gain: 1, pan: 0, poly: 8 },
    'BOUCLE': { start: 0, end: 1, rev: 0, mode: 2, tune: 0, atk: 0.08, dec: 0.6, sus: 1, rel: 0.4, cut: 9000, res: 0.08, ftype: 0, vel: 0.6, gain: 1, pan: 0, poly: 8 },
    'REVERSE': { start: 0, end: 1, rev: 1, mode: 0, tune: 0, atk: 0.05, dec: 1, sus: 0.8, rel: 0.5, cut: 9000, res: 0.05, ftype: 0, vel: 0.6, gain: 1, pan: 0, poly: 8 },
    'LO-FI': { start: 0, end: 1, rev: 0, mode: 0, tune: -5, atk: 0.01, dec: 1, sus: 1, rel: 0.12, cut: 2200, res: 0.2, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8 },
    'SUB': { start: 0, end: 0.8, rev: 0, mode: 0, tune: -12, atk: 0.02, dec: 1, sus: 1, rel: 0.3, cut: 800, res: 0.1, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8 },
    'ÉTIRÉ': { start: 0, end: 0.08, rev: 0, mode: 1, tune: 0, atk: 0.2, dec: 2, sus: 0.8, rel: 1.5, cut: 5000, res: 0.12, ftype: 0, vel: 0.5, gain: 1, pan: 0, poly: 8 },
    'GRAIN': { start: 0.05, end: 0.5, rev: 0, mode: 0, tune: 0, atk: 0.001, dec: 0.4, sus: 0.5, rel: 0.15, cut: 3500, res: 0.45, ftype: 2, vel: 0.8, gain: 1, pan: 0, poly: 8 },
    'ESPACE': { start: 0, end: 1, rev: 0, mode: 1, tune: 0, atk: 0.3, dec: 1.2, sus: 0.9, rel: 1.2, cut: 5000, res: 0.25, ftype: 0, vel: 0.55, gain: 1, pan: 0, poly: 8 } },
  presetStyles: { 'ORIGINAL': 'droit', 'COURT': 'coupe', 'NAPPE': 'nappe', 'BOUCLE': 'boucle', 'REVERSE': 'etire',
    'LO-FI': 'lofi', 'SUB': 'droit', 'ÉTIRÉ': 'etire', 'GRAIN': 'coupe', 'ESPACE': 'nappe' },
  random(kv, style, w, R) {
    const p = kv.p, u = (a, b) => a + R() * (b - a), lw = Math.max(1, w || 1), n = SMP.names(p.bank).length;
    if (n) p.smp = R() * n | 0;
    const S = {
      droit: { start: 0, end: 1, rev: 0, mode: 0, tune: 0, atk: 0.001, dec: 1, sus: 1, rel: 0.08, cut: 20000, res: 0, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8 },
      coupe: { start: [0, 0.1], end: [0.15, 0.5], rev: 0, mode: 0, tune: 0, atk: 0.001, dec: [0.2, 5], sus: [0, 0.3], rel: [0.02, 1], cut: [3000, 12000], res: 0.1, ftype: 0, vel: 0.7, gain: 1, pan: 0, poly: 8 },
      nappe: { start: 0, end: 1, rev: 0, mode: 1, tune: 0, atk: [0.1, 2], dec: [0.5, 2], sus: 0.9, rel: [0.5, 2], cut: [2000, 8000], res: 0.1, ftype: 0, vel: 0.5, gain: 1, pan: 0, poly: 8 },
      boucle: { start: 0, end: 1, rev: 0, mode: 2, tune: 0, atk: 0.05, dec: 1, sus: 1, rel: 0.2, cut: [4000, 12000], res: 0.08, ftype: 0, vel: 0.6, gain: 1, pan: 0, poly: 8 },
      lofi: { start: 0, end: 1, rev: 0, mode: 0, tune: [-7, -2], atk: 0.005, dec: 1, sus: 1, rel: 0.1, cut: [800, 2500], res: 0.2, ftype: 0, vel: 0.75, gain: 1, pan: 0, poly: 8 },
      etire: { start: 0, end: [0.05, 0.3], rev: 0, mode: 1, tune: 0, atk: [0.2, 2], dec: [1, 3], sus: 0.8, rel: [1, 3], cut: [2000, 9000], res: 0.12, ftype: 0, vel: 0.5, gain: 1, pan: 0, poly: 8 }
    }[style] || null;
    if (S) {
      for (const k in S) {
        const v = S[k];
        if (Array.isArray(v)) p[k] = k === 'tune' ? Math.round(u(v[0] * lw, v[1] * lw)) : u(v[0] - (v[1] - v[0]) * (lw - 1) * 0.2, v[1] + (v[1] - v[0]) * (lw - 1) * 0.2);
        else p[k] = v;
      }
      if (R() < 0.12) p.rev = 1;
      if (R() < 0.25) p.start = Math.min(p.start, u(0, 0.2));
      p.start = Math.max(0, Math.min(0.95, p.start)); p.end = Math.max(0, Math.min(1, p.end));
    } else {
      // TOUT ALÉATOIRE : lecture, boucle, envers, étirement, filtre et enveloppe tirés très large.
      p.mode = R() * 3 | 0; p.start = R() < 0.3 ? u(0, 0.35) : 0;
      p.end = Math.min(1, p.start + u(0.12, 0.95)); p.rev = R() < 0.35 ? 1 : 0;
      p.tune = Math.round(u(-12, 12) * Math.min(2, lw)); p.atk = R() < 0.5 ? u(0.001, 0.08) : u(0.1, 2.5);
      p.dec = u(0.05, 6); p.sus = R() < 0.5 ? u(0, 1) : 0.9; p.rel = u(0.01, 3);
      p.cut = 300 * Math.pow(55, R()); p.res = u(0, 0.9); p.ftype = R() < 0.6 ? 0 : [1, 2, 3, 5, 6][R() * 5 | 0];
      p.vel = u(0.3, 1); p.pan = R() < 0.5 ? u(-0.7, 0.7) : 0; p.poly = 1 + (R() * 8 | 0); p.gain = u(0.8, 1.1);
    }
    const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
    p.start = cl(p.start, 0, 0.98); p.end = cl(p.end, 0, 1);
    if (p.end < p.start + 0.02) p.end = cl(p.start + 0.02, 0, 1);
    p.sus = cl(p.sus, 0, 1); p.cut = cl(p.cut, 20, 20000); p.res = cl(p.res, 0, 0.99);
    p.atk = cl(p.atk, 0.001, 4); p.dec = cl(p.dec, 0.01, 10); p.rel = cl(p.rel, 0.01, 6);
    p.tune = cl(p.tune, -24, 24); p.vel = cl(p.vel, 0, 1); p.gain = cl(p.gain, 0, 2); p.pan = cl(p.pan, -1, 1);
    kv.style = style || '';
    return kv;
  },
  // ◀ ▶ PRESET : échantillon précédent / suivant de la banque
  step(kv, d) { const n = SMP.names(kv.p.bank).length; if (n) kv.p.smp = ((kv.p.smp | 0) + d + n) % n; return n > 0; },
  // [PADS] une banque de pads jouée au clavier (JEU CLAVIER) : chaque note est un pad ; ni la gamme ni la transposition ne les déplacent
  // [TRANCHES] idem pour les tranches : en TRANCHES, ou en CLAVIER sur un loop à une seule zone, note − racine = tranche
  fixe(kv) { const B = SMP.get(kv.p.bank); return (kv.p.tranches | 0) === 1 || ((kv.p.map | 0) === 1 && !!B && (!!B.pads || (B.zones && B.zones.length === 1))); },
  desc(kv) { const B = SMP.get(kv.p.bank); if (!B) return 'AUCUNE BANQUE · TOUCHEZ Tn'; const z = B.zones[(kv.p.smp | 0) % Math.max(1, B.zones.length)]; return ((kv.p.tranches | 0) === 1 ? ((kv.p.smode | 0) === 1 ? 'TRANCHES GRILLE' : 'TRANCHES TRANSITOIRES') : kv.p.map === 1 ? B.name + ' · CLAVIER' : z ? z.n : B.name).toUpperCase(); },
  player: SMP.player
});
