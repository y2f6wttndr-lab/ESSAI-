/* TAMBOUR·5 — interface : état de l'interface et cibles réglables
 * Tout ce qui se règle (au doigt, au MIDI, au SMC-Mixer) passe par CTRL, avec un identifiant de cible :
 *   p:<piste|sel>:<réglage>   un réglage d'une piste (sel = piste sélectionnée)
 *   lvl:<piste|sel>  cut:<…>  send:<…>  res:<…>   niveau, filtre, envoi, résonance (batterie ou synthé)
 *   slot:<0..7>      le n-ième réglage de la page affichée de la piste sélectionnée
 *   fx:<chemin>      effets (bbd.time, rev.size, mst.vol…)   bpm  shuf  grv   réglages généraux
 *   morph:<p>        position du morphing A → B de la piste · pfxx:<0..15> réglage d'un effet de jeu
 *   actions : play stop playstop rec (● armé, latché) recv (enregistrement à la volée tant qu'on appuie) undo redo  mute:<p> solo:<p> arm:<p> sel:<p|+1|-1> trig:<p>
 *             edit:<p> (piste + son) trkfx:<p|sel> (effets de la piste) tab:<écran> pg:<mix|edit|clav|fx|morph|reg|+1|-1> (page commune écran + SMC, voir pages.js)
 *             transp:<+1|-1|+12|-12|0>  seqslot:<0..63> (jouer une des 64 séquences)
 *             rstyle:<p> rfull:<p> rpat:<p> preset:<p>:<+1|-1> page:<+1|-1> fxmode reset:<cible>
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const ST = {
  tab: 'pistes', sel: 5, smc: 'ecran', page: 0, fxMode: false, seqPots: false,   // [MOTIF] molettes = réglages du séquenceur
  userMute: [0, 0, 0, 0, 0, 0, 0, 0], solo: [0, 0, 0, 0, 0, 0, 0, 0], arm: [0, 0, 0, 0, 0, 0, 0, 0],
  rec: 0, recHold: 0, shift: 0, layer: 'mix', fxView: 'bars', fxEng: 0, barBas: true, stepLast: -1, pfxPage: 0, pfxHold: false, ctrls: {}, ledMode: 'notes', ledHold: 150, stepRow: 0, metro: { mode: 0, vol: 0.6, pref: 1 },
  mpage: 'mix', mixBank: 0, learnMode: false, tips: false, p4mode: 'auto', padMirror: false,   // [ROTATION] AUTO = suit l'iPad (portrait debout, paysage tourné) · [PAD K16-N3] padMirror = gestes du miroir (coupés : le pad est un contrôleur)
  kbZone: 1, kbZonePage: 0, kbPin: 0, kbCouleur: 'note', auTool: 0, auLay: null, auView: [0, 0, 0, 0, 0, 0, 0, 0], auLane: [null, null, null, null, null, null, null, null],   // auLay = couche d'automation armée {i,k}
  clavSeq: 0, clavSeqPage: 0,   // [SÉQUENCEUR 32 PAS] page CLAVIER du SMC : 0 = clavier 32 notes, 1 = les 32 pas de la piste (page 0 = pas 1–32, 1 = 33–64)
  styles: [], chars: [], smcNames: {}, light: false, autoSmc: true, smcProfile: true, smcSwap: false, clockIn: 0, clockOut: false, linkRole: 'bi',   // [LINK] 'bi' = bidirectionnel (défaut), 'maitre' = cet iPad décide, 'esclave' = il obéit
  sonsDecoupe: 'auto',   // [LOOP → PADS] découpe du loop en CLAVIER : 'auto' (attaques analysées) ou 2, 4, 8, 16, 32, 64 morceaux égaux
  matPads: 64, matPage: 0,   // [PADS PAR PAGE] matrice sample : 8, 16 ou 64 pads carrés par page et page courante
  pos: [-1, -1, -1, -1, -1, -1, -1, -1], flash: [0, 0, 0, 0, 0, 0, 0, 0], regSection: 'role', cubeCols: null,
  listeners: [], dirty: false
};
const CTRL = (() => {
  'use strict';
  let DEF = null;
  const DIVS = [1, 2, 4, 4 / 3, 3 / 2], MULS = [1, 2, 3, 4, 8];
  const G = {
    bpm: { type: 'int', min: 40, max: 240, lbl: 'TEMPO', fmt: (x) => Math.round(x) + ' BPM' },
    shuf: { type: 'lin', min: 0, max: 1, lbl: 'SWING (SHUFFLE)', fmt: (x) => Math.round(x * 100) + ' %' },
    grv: { type: 'lin', min: 0, max: 1, lbl: 'GROOVE', fmt: (x) => Math.round(x * 100) + ' %' },
    // [GLOBAL] algorithme du groove : 3 grilles fournies + le hasard
    galgo: { type: 'int', min: 0, max: 3, lbl: 'GROOVE ALGO', fmt: (x) => ['GROOVE 1', 'GROOVE 2', 'GROOVE 3', 'HASARD'][Math.max(0, Math.min(3, x | 0))] }
  };
  const emit = (what, id) => { for (const f of ST.listeners) try { f(what, id); } catch (e) { console.error(e); } };
  const track = (a) => (a === 'sel' || a == null ? ST.sel : +a);
  // cibles ajoutées par les écrans de la nouvelle interface : préfixe → { meta(a), get(a), set(a, v) } ou { fire(r, on), label(r) }
  const EXT = Object.create(null);
  // [MATRICE] modes dont les huit molettes règlent le séquenceur : MOTIF (0), SEQ (1), CHAÎNE (3).
  // Table unique — ui-pistes.js (setGm) et ctrl ci-dessous la partagent, plus de liste recopiée qui diverge.
  const GM_SEQ_POT = [0, 1, 3];
  // [MATRICE · PRÉDICAT UNIQUE] les huit molettes règlent-elles le séquenceur du mode de la matrice ?
  // MOTIF (0), SEQ (1) et CHAÎNE (3), hors EFFETS, avec les molettes rendues au séquenceur (ST.seqPots).
  // Une seule source de vérité : resolve('slot:n'), pages.js et ui-pistes.js passent tous par là,
  // plus de conditions recopiées qui peuvent diverger (labels d'un côté, cibles de l'autre).
  function seqPotActive() { return !ST.fxMode && !!ST.seqPots && GM_SEQ_POT.includes(ST.edGrid | 0); }
  // molette hors de la fenêtre active du mode (MÉMOIRE, PATTERN…) : repli explicite sur le set MOTIF (SPAR),
  // jamais une retombée implicite qui change de sens selon l'historique des boutons.
  // index de molette → cible, borné à la TAILLE RÉELLE du set du mode courant (SPAR et CHAIN n'ont que 4 entrées :
  // sans ce garde, les molettes 5–8 en MOTIF/CHAÎNE retombaient silencieusement sur un réglage de son incohérent).
  function sqTarget(n) {
    n = Math.max(0, Math.min(7, n | 0));
    if (typeof MODES !== 'undefined' && MODES.encSet) { const len = MODES.encSet(true).length; if (n >= len) return null; }
    return 'sq:' + n;   // identifiant résolu par resolve() (« @sq: » n'est que la clé de page virtuelle de l'écran : il tombait sur une action vide)
  }
  function resolve(id) {
    if (!id) return null;
    const a = String(id).split(':');
    switch (a[0]) {
      case 'p': return { kind: 'p', i: track(a[1]), key: a.slice(2).join(':') };
      case 'lvl': case 'cut': case 'send': case 'res': {
        // « res:-1 » / « res:+1 » ne sont pas des réglages de piste mais les ACTIONS « RÉSOLUTION ◀ / ▶ » (modes.js) :
        // sans ce garde, resolve() lisait une piste inexistante (kit.v[-1].type) et levait une TypeError à chaque image.
        if (a[0] === 'res' && /^[+-]/.test(String(a[1] == null ? '' : a[1]))) return { kind: 'act', name: 'res', arg: a[1], arg2: a[2], a };
        const i = track(a[1]), kv = ETAT.kit.v[i];
        if (!kv) return null;                       // piste inexistante (identifiant périmé) : cible ignorée au lieu de lever
        const drum = kv.type === 'drum', md = TB.modules && TB.modules[kv.type], al = (md && md.alias) || {};
        const key = { lvl: drum ? 'level' : 'mix.level', cut: drum ? 'cutoff' : al.cut || 'cut', send: drum ? 'send' : 'mix.send', res: drum ? null : al.res || 'res' }[a[0]];
        return key ? { kind: 'p', i, key } : null;
      }
      case 'slot': {
        if (ST.fxMode === 2) { const pg = PARAMS.trackFxPages(ST.sel), key = pg[Math.min(ST.page, pg.length - 1)].k[+a[1]]; return key ? { kind: 'p', i: ST.sel, key } : null; }
        if (ST.fxMode) { const pg = PARAMS.FXPAGES[Math.min(ST.page, PARAMS.FXPAGES.length - 1)], k = pg.k[+a[1]]; if (!k) return null; if (k[0] === '#') return resolve(k.slice(1)); return { kind: 'fx', path: k }; }
        // [MATRICE] MOTIF, SEQ et CHAÎNE : les molettes montrent les réglages du séquenceur (page PISTE · PAS ou NOTES DE LA RANGÉE)
        // même prédicat que l'affichage (CTRL.seqPotActive) ; page 0 = le set du mode, borne à sa taille réelle.
        if (seqPotActive()) {
          if ((ST.page | 0) !== 0) return { kind: 'sq', set: false, n: Math.max(0, Math.min(7, +a[1] | 0)) };
          const t = sqTarget(+a[1] | 0);
          if (t) return resolve(t);
          return null;   // molette hors du set du mode (MOTIF / CHAÎNE n'ont que 4 réglages) : ignorée, jamais un réglage de son détourné
        }
        // [COUCHES] matrice en mode COUCHES : les trois premières molettes règlent la couche (QUAND, 1 TOUR SUR N, HASARD),
        // comme les molettes ambre de l'écran (page virtuelle « COUCHE n » de relabel) ; les autres n'ont pas de cible.
        if ((ST.edGrid | 0) === 4) return (+a[1] | 0) < 3 ? { kind: 'ly', n: +a[1] | 0 } : null;
        const pgs = PARAMS.pages(ST.sel), pg = pgs[Math.min(ST.page, pgs.length - 1)], key = pg.k[+a[1]];
        // clé déjà qualifiée (pad:… pour une tranche, ou @…/…) : cible directe, sinon réglage de la piste
        if (key && key.indexOf(':') >= 0) return resolve(key);
        return key ? { kind: 'p', i: ST.sel, key } : null;
      }
      // [PAGES GLOBALES] « fx:#shuf » n'est pas un réglage du kit : le dièse renvoie à une cible résolue par son
      // identifiant COMPLET (tempo, shuffle, groove, algorithme, mais aussi p:sel:fx.dmqf pour la piste choisie).
      case 'fx': { const rest = String(id).slice(3); return rest.charAt(0) === '#' ? resolve(rest.slice(1)) : { kind: 'fx', path: a[1] }; }
      // [ÉCRAN AMBRE] molettes de séquence : sq:0–7 = les réglages du mode de la matrice (voir MODES.encSet)
      case 'ly': return { kind: 'ly', n: Math.max(0, Math.min(2, +a[1] | 0)) };
      case 'sq': case 'sn': return typeof MODES !== 'undefined' && MODES.encSet ? { kind: 'sq', set: a[0] === 'sq', n: Math.max(0, Math.min(7, +a[1] | 0)) } : null;
      // [DJ] crossfader, sa courbe, pitch et volume des platines (dj:xf, dj:curve, dj:pitch:0|1, dj:vol:0|1) : apprenables au MIDI (Mixfader, SMC…)
      case 'dj': return ['xf', 'curve', 'pitch', 'vol'].includes(a[1]) && TB.dj ? { kind: 'dj', key: a[1], k: a[2] == null ? 0 : Math.max(0, Math.min(1, +a[2] | 0)) } : null;
      case 'bpm': case 'shuf': case 'grv': case 'galgo': return { kind: 'g', key: a[0] };
      case 'morph': return { kind: 'm', i: track(a[1]) };
      case 'pfxx': return { kind: 'pf', k: Math.max(0, Math.min(15, +a[1] | 0)) };
      case 'mac': return { kind: 'mc', i: track(a[1]), k: Math.max(0, Math.min(3, +a[2] | 0)) };
      default: {
        // [NOUVELLE INTERFACE] cibles déclarées par un écran (CTRL.ext) : réglages (meta/get/set) ou actions (fire)
        const X = EXT[a[0]];
        if (X) return X.meta ? { kind: 'x', x: X, a, key: String(id) } : { kind: 'act', name: a[0], arg: a[1], arg2: a[2], x: X, a };
        return { kind: 'act', name: a[0], arg: a[1], arg2: a[2] };
      }
    }
  }
  function meta(r) {
    if (!r) return null;
    if (r.kind === 'p') return PARAMS.meta(r.i, r.key);
    if (r.kind === 'fx') return PARAMS.fxMeta(r.path);
    if (r.kind === 'g') return G[r.key];
    if (r.kind === 'm') return { type: 'lin', min: 0, max: 1, lbl: 'MORPH A → B', fmt: (x) => (x < 0.02 ? 'A' : x > 0.98 ? 'B' : Math.round(x * 100) + ' %') };
    if (r.kind === 'pf') return { type: 'lin', min: 0, max: 1, lbl: 'FX ' + TB.pfx.name(r.k), fmt: (x) => PARAMS.pfxText(TB.pfx.effect(r.k), x) };
    if (r.kind === 'ly') { const L = TB.couches.get(ST.sel, ST.edLay | 0); return r.n > 2 ? null : { type: 'lin', min: 0, max: 1, lbl: ['QUAND', '1 TOUR SUR N', 'HASARD'][r.n], fmt: () => [TB.couches.W[L.w], 'N = ' + L.n, L.p + ' %'][r.n] }; }
    if (r.kind === 'sq') { const E = MODES.encSet(r.set)[r.n]; return E ? { type: 'lin', min: 0, max: 1, lbl: E.l(), fmt: () => E.v() } : null; }
    if (r.kind === 'dj') { const D = 'AB'[r.k];
      if (r.key === 'xf') return { type: 'lin', min: 0, max: 1, lbl: 'CROSSFADER', fmt: (x) => (x < 0.02 ? 'A' : x > 0.98 ? 'B' : Math.round(x * 100) + ' %'), def: 0.5 };
      // [COURBE] largeur de la coupure : 0 = DOUCE (puissance constante), 1 = SCRATCH (coupure nette, comme avant)
      if (r.key === 'curve') return { type: 'lin', min: 0, max: 1, lbl: 'COURBE DU CROSSFADER', fmt: (x) => (x < 0.005 ? 'DOUCE' : x > 0.995 ? 'SCRATCH' : Math.round(x * 100) + ' %'), def: 1 };
      if (r.key === 'pitch') { const R = TB.dj.range; return { type: 'lin', min: -R, max: R, lbl: 'PITCH ' + D, fmt: (x) => (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + ' %', def: 0 }; }
      return { type: 'lin', min: 0, max: 1, lbl: 'VOLUME ' + D, fmt: (x) => Math.round(x * 100) + ' %', def: 1 }; }
    if (r.kind === 'mc') return { type: 'lin', min: 0, max: 1, lbl: 'MACRO ' + (r.k + 1) + ' ' + MACRO.name(r.i, r.k), fmt: (x) => Math.round(x * 100) + ' %', def: 0.5 };
    if (r.kind === 'x') return r.x.meta(r.a);
    return null;
  }
  function getV(r) {
    if (r.kind === 'p') return TB.getParam(r.i, r.key);
    if (r.kind === 'fx') { const [x, y] = r.path.split('.'); return ETAT.kit[x][y]; }
    if (r.kind === 'm') return MORPH.get(r.i);
    if (r.kind === 'pf') return TB.pfx.x[r.k];
    if (r.kind === 'mc') return MACRO.get(r.i, r.k);
    if (r.kind === 'ly') { const L = TB.couches.get(ST.sel, ST.edLay | 0); return [L.w / 7, (L.n - 2) / 14, L.p / 100][r.n] || 0; }
    if (r.kind === 'sq') { const E = MODES.encSet(r.set)[r.n]; return E ? Math.max(0, Math.min(1, E.x())) : 0; }
    if (r.kind === 'dj') return r.key === 'xf' ? TB.dj.xf : r.key === 'curve' ? TB.dj.cut : r.key === 'pitch' ? TB.dj.deck(r.k).pitch : TB.dj.deck(r.k).vl;
    if (r.kind === 'x') return r.x.get(r.a);
    if (r.key === 'bpm') return TB.S.bpm;
    if (r.key === 'shuf') return TB.S.pat.shuf;
    if (r.key === 'grv') return TB.S.pat.grv;
    if (r.key === 'galgo') return TB.S.pat.galgo | 0;
  }
  function setV(r, v) {
    if (r.kind === 'p') {
      TB.setParam(r.i, r.key, v);
      if (r.key === 'algo') { const kv = ETAT.kit.v[r.i]; if (kv.mode >= TB.ALGOS[v].modes.length) TB.setParam(r.i, 'mode', 0); }
      return;
    }
    if (r.kind === 'fx') { TB.setFx(r.path, v); return; }
    if (r.kind === 'm') { MORPH.set(r.i, v); return; }
    if (r.kind === 'pf') { PFXC.move(r.k, v); return; }
    if (r.kind === 'mc') { MACRO.set(r.i, r.k, v); return; }
    if (r.kind === 'ly') { const o = [{ w: Math.round(v * 7) }, { n: Math.round(2 + v * 14) }, { p: Math.round(v * 100) }][r.n]; if (o) TB.couches.set(ST.sel, ST.edLay | 0, o); return; }
    if (r.kind === 'sq') { const E = MODES.encSet(r.set)[r.n]; if (!E) return; let g = 0, x = E.x(); while (g++ < 64 && Math.abs(v - x) > 0.5 / 64) { E.d(v > x ? 1 : -1); const y = E.x(); if (y === x) break; if ((v - y) * (v - x) < 0) { if (Math.abs(v - y) > Math.abs(v - x)) E.d(v > y ? 1 : -1); break; } x = y; } CTRL.emit('pattern', ST.sel); return; }
    if (r.kind === 'dj') { if (r.key === 'xf') TB.dj.setXf(v); else if (r.key === 'curve') TB.dj.setCut(v); else if (r.key === 'pitch') TB.dj.pitch(r.k, v); else TB.dj.vol(r.k, v); return; }
    if (r.kind === 'x') { r.x.set(r.a, v); return; }
    if (r.key === 'bpm') TB.setBpm(v); else if (r.key === 'shuf') TB.S.pat.shuf = v; else if (r.key === 'grv') TB.S.pat.grv = v; else if (r.key === 'galgo') TB.S.pat.galgo = Math.max(0, Math.min(3, v | 0));
  }
  function getPath(o, k) { const ks = k.split('.'); if (ks.length === 2) { const m = ks[0].match(/^op(\d)$/); if (m) return o.ops[+m[1] - 1][ks[1]]; return o[ks[0]][ks[1]]; } return o[k]; }
  function defaultOf(r) {
    if (!DEF) DEF = TB.defaults.kit();
    if (r.kind === 'p') { const kv = DEF.v[r.i]; if (kv.type === 'drum') return r.key in kv ? kv[r.key] : kv.p[r.key]; if (r.key.startsWith('mix.')) return kv.mix[r.key.slice(4)]; if (r.key === 'root') return kv.root; return getPath(kv.p, r.key); }
    if (r.kind === 'fx') { const [x, y] = r.path.split('.'); return DEF[x][y]; }
    return { bpm: 120, shuf: 0, grv: 0, galgo: 0 }[r.key];
  }
  // ---- validation des modifications (annuler / rétablir) ----
  let commitT = 0;
  function commitSoon(ms) { clearTimeout(commitT); commitT = setTimeout(() => { TB.commit(); TB.save(); saveSoon(); }, ms == null ? 450 : ms); }
  const api = {
    resolve, meta: (id) => meta(resolve(id)),
    seqPotActive, sqTarget, GM_SEQ: GM_SEQ_POT,   // [MATRICE] prédicat, cible et table des modes séquenceur (controle.js, pages.js, ui-pistes.js)
    isAction: (id) => { const r = resolve(id); return !!r && r.kind === 'act'; },
    get: (id) => { const r = resolve(id); return r && r.kind !== 'act' ? getV(r) : null; },
    get01(id) { const r = resolve(id), m = meta(r); if (!m) return 0; return PARAMS.to01(m, getV(r)); },
    set01(id, x, src) {
      const r = resolve(id), m = meta(r); if (!m) return;
      const v = PARAMS.from01(m, x); if (v === getV(r)) return;
      if (src !== 'auto' && typeof AUTO !== 'undefined' && AUTO.before) AUTO.before(id, r);
      setV(r, v);
      if (src !== 'auto' && typeof AUTO !== 'undefined' && r.kind !== 'm' && r.kind !== 'pf' && r.kind !== 'x') AUTO.touch(id, r, PARAMS.to01(m, v), src);
      if (src !== 'auto') ST.lastTouch = { id, t: performance.now() };
      if (src !== 'midi' && typeof MIDI !== 'undefined') MIDI.uncatch(r);
      emit('value', id); if (src === 'midi') commitSoon(600);
    },
    // [MOLETTES DU SMC · SÉQUENCEUR] un cran d'encodeur relatif = un pas de la cible discrète
    // (LONGUEUR, RÉSOLUTION, SENS, PROBABILITÉ, RATCHET, DURÉE, ACCENT…). Passer par set01() / from01()
    // annulait ce pas quand l'écart d'un état au suivant dépasse le delta d'un cran (0,5/64 en absolu).
    step(id, dir) {
      const r = resolve(id); if (!r) return;
      const s = dir > 0 ? 1 : dir < 0 ? -1 : 0; if (!s) return;
      if (r.kind === 'sq') {
        const E = (typeof MODES !== 'undefined' && MODES.encSet) ? MODES.encSet(r.set)[r.n] : null;
        if (!E) return;
        if (typeof AUTO !== 'undefined' && AUTO.before) AUTO.before(id, r);
        E.d(s);
        ST.lastTouch = { id, t: performance.now() };
        emit('value', id);
        commitSoon(300);
        return;
      }
      this.set01(id, this.get01(id) + s / 64, 'midi');
    },
    // valeur écrite par un modulateur (arpège, cible de réglage) : appliquée sans toucher à l'automation, à
    // l'historique ni au MIDI learn — c'est une modulation, pas un geste de l'utilisateur
    mod(id, x) {
      const r = resolve(id), m = meta(r); if (!m) return;
      const xx = Math.max(0, Math.min(1, +x || 0));
      if (r.kind === 'm' && typeof MORPH !== 'undefined') { MORPH.ensure(r.i); MORPH.set(r.i, xx, true); emit('value', id); return; }
      const v = PARAMS.from01(m, xx);
      if (v === getV(r)) return;
      setV(r, v); emit('value', id);
    },
    setValue(id, v) { const r = resolve(id); if (!r || r.kind === 'act') return; setV(r, v); emit('value', id); commitSoon(); },
    nudge(id, d) { this.set01(id, this.get01(id) + d, 'midi'); },
    text(id) { const r = resolve(id), m = meta(r); return m ? PARAMS.fmt(m, getV(r)) : ''; },
    label(id) {
      const r = resolve(id); if (!r) return '—';
      if (r.kind === 'act') return actLabel(r);
      const m = meta(r); if (!m) return '—';
      return (r.kind === 'p' || r.kind === 'mc' || r.kind === 'm' ? 'T' + (r.i + 1) + ' ' + TB.NAMES[r.i] + ' · ' : '') + m.lbl;
    },
    reset(id) { const r = resolve(id); if (!r || r.kind === 'act') return; let d = defaultOf(r); if (d == null) { const m = meta(r); d = m && m.def; } if (d == null) return; setV(r, d); emit('value', id); commitSoon(); },
    gestureEnd() { if (typeof AUTO !== 'undefined') AUTO.release(); commitSoon(80); },
    // déclarer des cibles (réglages ou actions) pour le MIDI learn et le SMC : CTRL.ext('smp', { meta, get, set }) ou CTRL.ext('ech', { fire, label })
    ext(prefix, def) { EXT[prefix] = def; },
    fire, emit, commitSoon, DIVS, MULS
  };
  function actLabel(r) {
    if (r.x) return r.x.label ? r.x.label(r) : r.name.toUpperCase();
    const t = r.arg != null && !isNaN(+r.arg) ? ' T' + (+r.arg + 1) : '';
    const L = { play: 'LECTURE', stop: 'STOP', playstop: 'LECTURE / STOP', rec: 'ENREGISTREMENT ● (ARMÉ)', recv: 'ENREGISTREMENT À LA VOLÉE (TENIR)', metro: 'MÉTRONOME', shift: 'SHIFT', edit: 'CARRÉ : PISTE + SON', trkfx: 'EFFETS DE LA PISTE', tab: 'ÉCRAN',
      layer: 'PAGE', pg: 'PAGE', res: 'RÉSOLUTION DU PAS', rot: 'DÉCALER LA PISTE', len: 'LONGUEUR', double: 'DOUBLER LES MOTIFS', pfxpage: 'PAGE DES EFFETS DE JEU', pfxs: 'ENVOI AUX EFFETS DE JEU', pfxhold: 'HOLD DES EFFETS', pfxkill: 'COUPER LES EFFETS', mem: 'MÉMOIRE', transp: 'TRANSPOSER', seqslot: 'SÉQUENCE', undo: 'ANNULER', redo: 'RÉTABLIR', mute: 'SOURDINE', solo: 'SOLO',
      arm: 'ENREGISTREMENT', kbpin: 'CLAVIER ÉPINGLÉ', sel: 'SÉLECTION', trig: 'JOUER', rstyle: 'SON DANS LE STYLE', rfull: 'TOUT ALÉATOIRE', rpat: 'MOTIF ALÉATOIRE', preset: 'PRESET',
      page: 'PAGE D’ÉDITION', fxmode: 'PAGE EFFETS', reset: 'VALEUR PAR DÉFAUT' };
    if (r.name === 'seqslot') return r.arg === '+1' || r.arg === '-1' ? 'SÉQUENCE ' + (r.arg === '+1' ? 'SUIVANTE' : 'PRÉCÉDENTE') : 'JOUER LA SÉQUENCE ' + ((+r.arg | 0) + 1);
    if (r.name === 'tab') return 'ÉCRAN ' + String(r.arg || '').toUpperCase();
    // [COURBE] action du bouton HAMSTER de l'écran DJ, apprenable comme les autres
    if (r.name === 'djinv') return 'INVERSER LE CROSSFADER';
    if (/^dj/.test(r.name)) { const D = ' ' + 'AB'[+r.arg | 0];
      if (r.name === 'djpad') return 'PAD ' + ((+r.arg2 | 0) + 1) + D; if (r.name === 'djmode') return 'MODE DES PADS ' + ['HOT CUE', 'BOUCLE', 'ROLL', 'PATTERNS', 'CLAVIER', 'FX', 'COUCHES', 'SCRATCH'][+r.arg2 | 0] + D;
      // [GRILLE] les commandes de la grille intelligente de chaque platine (noms CTRL de la règle 8)
      if (r.name === 'djtap') return 'TAP LE TEMPO' + D;
      if (r.name === 'djbpm') { const db = parseFloat(r.arg2) || 0; return 'TEMPO ' + (db > 0 ? '+' : '') + String(db).replace('.', ',') + ' BPM' + D; }
      if (r.name === 'djnudge') return ((+r.arg2 | 0) < 0 ? 'RETENIR LE DISQUE (TENIR)' : 'POUSSER LE DISQUE (TENIR)') + D;
      if (r.name === 'djstart') return 'DÉBUT DE MESURE (MARQUEUR)' + D;
      if (r.name === 'djbar') return 'TEMPS FORT DE LA MESURE ' + ((+r.arg2 | 0) < 0 ? '−1' : '+1') + D;
      if (r.name === 'djquant') return 'QUANTISATION ' + ((TB.dj && TB.dj.QN) ? (TB.dj.QN[+r.arg2 | 0] || '') : (+r.arg2 | 0)) + D;
      if (r.name === 'djhalf') return 'TEMPO ×½ (DEMI-TEMPS)' + D;
      if (r.name === 'djdouble') return 'TEMPO ×2 (DOUBLE TEMPS)' + D;
      if (r.name === 'djstretch') return ((+r.arg2 | 0) ? 'HAUTEUR CONSERVÉE (TIME STRETCH)' : 'PITCH (VITESSE = HAUTEUR)') + D;
      if (r.name === 'djsttoggle') return 'TIME STRETCH (MARCHE / ARRÊT)' + D;
      if (r.name === 'djgrid') return 'GRILLE : MODE ÉDITION SUR LA FORME D’ONDE' + D;
      if (r.name === 'djgridreset') return 'GRILLE DE L’ANALYSE' + D;
      // [MAÎTRE / ESCLAVE] le tour de contrôle du SYNC : maître, suivi, départ, points
      if (r.name === 'djmaster') return 'MAÎTRE : ' + ['TAMBOUR', 'PLATINE A', 'PLATINE B'][(+r.arg | 0) + 1];
      if (r.name === 'djhome') return 'RETOUR AU DÉBUT' + D;
      if (r.name === 'djsetpoint') return 'POSER LE POINT DE CUE' + D;
      if (r.name === 'djsync') return 'SYNC · SUIVRE LE MAÎTRE' + D;
      return { djplay: 'LECTURE', djcue: 'CUE · RETOUR AU POINT', djsrc: 'SOURCE VINYLE / INTERNE', djfollow: 'TAMBOUR SUIT LA PLATINE' }[r.name] + D; }
    if (r.name === 'pfxs') return +r.arg === 8 ? 'ENVOI DES RETOURS AUX EFFETS DE JEU' : 'ENVOI AUX EFFETS DE JEU' + t;
    if (r.name === 'pfx') return 'EFFET DE JEU ' + TB.pfx.name(+r.arg | 0) + ' (TENIR)';
    if (r.name === 'layer') return { pas: 'PAGE ÉDITION', save: 'PAGE RÉGLAGES', morph: 'PAGE MORPHING' }[r.arg] || 'PAGE';
    if (r.name === 'pg') return r.arg === '+1' ? 'PAGE SUIVANTE' : r.arg === '-1' ? 'PAGE PRÉCÉDENTE' : 'PAGE ' + (typeof PAGES !== 'undefined' ? PAGES.name(r.arg) : r.arg);
    if (r.name === 'transp') return 'TRANSPOSER ' + (r.arg === '0' ? '(ANNULER)' : r.arg);
    if (r.name === 'mtransp') return 'TRANSPOSER MOTIF ' + (r.arg === '0' ? '(ANNULER)' : r.arg);
    return (L[r.name] || r.name.toUpperCase()) + t + (r.name === 'preset' || r.name === 'page' ? ' ' + (r.arg2 || r.arg) : '');
  }
  // ---- actions (boutons) ----
  const held = new Map();
  // vel : vélocité (0–1) d'une note MIDI apprise ou d'un pad touché ; absente = jeu par défaut
  function fire(id, on, vel) {
    const r = resolve(id); if (!r || r.kind !== 'act') return;
    const i = r.arg != null && !isNaN(+r.arg) ? +r.arg : ST.sel;
    if (r.x) { r.x.fire(r, on, vel); if (on !== false) { emit('state', id); saveSoon(); } return; }
    if (on === false) {
      if (r.name === 'trig') release(i);
      else if (r.name === 'recv') { ST.recHold = 0; if (typeof AUTO !== 'undefined') AUTO.endRec(); emit('state', id); }
      else if (r.name === 'shift') { ST.shift = 0; emit('state', id); if (typeof MIDI !== 'undefined' && MIDI.syncLeds) MIDI.syncLeds(); }
      else if (r.name === 'pfx' && typeof PFXC !== 'undefined') { PFXC.release(Math.max(0, Math.min(15, +r.arg | 0))); emit('state', id); }
      else if (r.name === 'djpad') TB.dj.pad(+r.arg | 0, +r.arg2 | 0, false);   // [DJ] ROLL : relâcher le pad reprend la lecture
      else if (r.name === 'djnudge') TB.dj.bend(+r.arg | 0, 0);   // [GRILLE] ◀ / ▶ relâchés : la platine reprend sa vitesse
      return;
    }
    if (typeof MODES !== 'undefined' && MODES.act(r, on)) { emit('state', id); saveSoon(); return; }
    switch (r.name) {
      case 'recv': ST.recHold = 1; if (typeof AUTO !== 'undefined' && AUTO.armLay) for (let k = 0; k < 8; k++) AUTO.armLay(k, ST.edLay | 0); if (!TB.playing) { TB.play(); } break;
      case 'metro': { const M = ST.metro; M.mode = M.mode ? 0 : (M.pref || 1); TB.metro.set(M); if (typeof UI !== 'undefined') UI.toast(M.mode ? 'MÉTRONOME ' + (M.mode === 2 ? 'PENDANT L’ENREGISTREMENT' : 'ALLUMÉ') : 'MÉTRONOME ÉTEINT'); break; }
      // [SHIFT] la touche ne RESTE PLUS allumée : elle est allumée UNIQUEMENT PENDANT L'APPUI (momentané).
      // « toggle » (touche écran relâchée en fin d'appui, ou flèche ▶ du SMC pressée) devient momentané ;
      // un appui sans relâché (true) allume, le relâchement (false, plus haut) éteint.
      case 'shift': ST.shift = (on === 'toggle' || on === true || on === 1) ? 1 : 0; if (typeof MIDI !== 'undefined' && MIDI.syncLeds) MIDI.syncLeds(); break;
      case 'tab': if (typeof UI !== 'undefined') UI.show(r.arg); break;
      case 'edit': select(i); ST.fxMode = 0; ST.page = 0; if (ST.tab === 'reglages' && typeof UI !== 'undefined') UI.show('pistes'); break;
      case 'trkfx': { const was = ST.fxMode === 2 && ST.sel === i; select(i); ST.fxMode = was ? 0 : 2; ST.page = 0; if (!was && typeof UI !== 'undefined') UI.toast('EFFETS DE LA PISTE T' + (i + 1) + ' ' + TB.NAMES[i] + ' · LES 8 MOLETTES LES RÈGLENT'); break; }
      case 'play': TB.play(); break;
      case 'stop': TB.stop(); ST.pos.fill(-1); if (typeof AUTO !== 'undefined') AUTO.clearHist(); break;
      case 'playstop': if (TB.playing) { TB.stop(); ST.pos.fill(-1); if (typeof AUTO !== 'undefined') AUTO.clearHist(); } else TB.play(); break;
      case 'rec': ST.rec = ST.rec ? 0 : 1; if (ST.rec && typeof AUTO !== 'undefined' && AUTO.armLay) for (let k = 0; k < 8; k++) AUTO.armLay(k, ST.edLay | 0); if (!ST.rec && typeof AUTO !== 'undefined') AUTO.endRec();
        if (typeof UI !== 'undefined') UI.toast(ST.rec ? (TB.playing ? '● ENREGISTREMENT : NOTES ET GESTES' : '● ARMÉ · ▶ OU UNE NOTE LANCE L’ENREGISTREMENT') : 'ENREGISTREMENT ARRÊTÉ'); break;
      case 'transp': { if (r.arg === '0') TB.transpose.reset(); else TB.transpose.by(+r.arg || 0); TB.save(); const v = TB.transpose.get(); if (typeof UI !== 'undefined') UI.toast('TRANSPOSITION ' + (v > 0 ? '+' : '') + v); break; }
      case 'mtransp': { const i = ST.sel; if (r.arg === '0') TB.transpose.motifReset(i); else TB.transpose.motifBy(i, +r.arg || 0); TB.save(); const v = TB.transpose.motif(i); if (typeof UI !== 'undefined') UI.toast('MOTIF T' + (i + 1) + ' · TRANSPOSITION ' + (v > 0 ? '+' : '') + v); break; }
      case 'seqslot': TB.bank.load(Math.max(0, Math.min(63, +r.arg | 0)), true); syncMutesFromUI(); break;
      case 'undo': if (TB.undo()) { syncFromPattern(); TB.save(); } break;
      case 'redo': if (TB.redo()) { syncFromPattern(); TB.save(); } break;
      case 'mute': ST.userMute[i] = ST.userMute[i] ? 0 : 1; applyMutes(); commitSoon(); break;
      case 'solo': ST.solo[i] = ST.solo[i] ? 0 : 1; applyMutes(); if (typeof AUTO !== 'undefined') AUTO.touchAct('solo:' + i, i, ST.solo[i]); break;
      case 'arm': ST.arm[i] = ST.arm[i] ? 0 : 1; if (ST.arm[i] && typeof AUTO !== 'undefined' && AUTO.armLay) AUTO.armLay(i, ST.edLay | 0); break;
      // CLAVIER (bouton physique) : le clavier en bandeau sur tous les écrans, sans page à part.
      //   L'épinglage ne change pas la page du SMC : SHIFT + onglet CLAVIER met le SMC en mode clavier.
      case 'kbpin': ST.kbPin = ST.kbPin ? 0 : 1;
        if (typeof UI !== 'undefined') UI.toast(ST.kbPin ? 'CLAVIER ÉPINGLÉ · BANDEAU AFFICHÉ' : 'CLAVIER RANGÉ'); break;
      // ▲ ▼ : piste suivante / précédente ; en 4 PISTES, seulement parmi les pistes qui tournent
      case 'sel': { const A = TB.pistes.actives, d = r.arg === '+1' ? 1 : r.arg === '-1' ? 7 : 0; let n = d ? (ST.sel + d) % 8 : i;
        if (d) for (let g = 0; g < 8 && !A[n]; g++) n = (n + d) % 8; select(n); break; }
      case 'trig': trigger(i, vel); break;
      case 'rstyle': {
        // ÉDITION › SONS : un style intelligent remplace le tirage de style par une formation complète
        // (type de piste + preset généré + mode intelligent + audition du motif).
        if (typeof SMARTFORM !== 'undefined' && SMARTFORM.est(ST.styles[i])) {
          const r = SMARTFORM.genererPourPiste(i, ST.styles[i]);
          if (r) { TB.commit(); TB.save(); if (typeof UI !== 'undefined' && UI.kitRev != null) UI.kitRev++; }
          break;
        }
        TB.random.style(i, ST.styles[i], ST.chars[i]); ST.styles[i] = ETAT.kit.v[i].style || ST.styles[i]; audition(i); break;
      }
      case 'rfull': {
        // style intelligent ALÉATOIRE sélectionné : le tirage complet combine type, preset, mode et motif
        if (typeof SMARTFORM !== 'undefined' && ST.styles[i] === 'SURPRISE') {
          const r = SMARTFORM.genererPourPiste(i, 'SURPRISE');
          if (r) { TB.commit(); TB.save(); if (typeof UI !== 'undefined' && UI.kitRev != null) UI.kitRev++; }
          break;
        }
        TB.random.full(i, ST.styles[i], ST.chars[i]); audition(i); break;
      }
      case 'rpat': TB.random.pattern(i); break;
      case 'preset': presetStep(i, r.arg2 === '-1' ? -1 : 1); break;
      case 'page': { const n = ST.pageN ? ST.pageN : ST.fxMode === 2 ? PARAMS.trackFxPages(ST.sel).length : ST.fxMode ? PARAMS.FXPAGES.length : PARAMS.pages(ST.sel).length; ST.page = (ST.page + (r.arg === '-1' ? -1 : 1) + n) % n; break; }
      case 'fxmode': ST.fxMode = !ST.fxMode; ST.page = 0; break;
      case 'pfxs': { const k = Math.max(0, Math.min(8, +r.arg | 0)), on = !ETAT.kit.pfxs[k]; TB.pfx.send(k, on); commitSoon();
        if (typeof UI !== 'undefined') UI.toast((k < 8 ? 'T' + (k + 1) + ' ' + TB.NAMES[k] : 'RETOURS DELAY · RÉVERB') + (on ? ' → EFFETS DE JEU' : ' : DIRECT (SANS EFFETS DE JEU)')); break; }
      case 'reset': api.reset(id.slice(6)); return;
      // [DJ] platines A (0) et B (1) : lecture, cue, sync, source, pads (djpad:platine:pad), mode des pads, TAMBOUR SUIT
      case 'djplay': TB.dj.play(+r.arg | 0); break;
      case 'djinv': TB.dj.ham(); if (typeof UI !== 'undefined') UI.toast(TB.dj.hamster ? 'CROSSFADER INVERSÉ (HAMSTER)' : 'CROSSFADER NORMAL'); break;
      case 'djcue': TB.dj.cue(+r.arg | 0); break;
      case 'djsync': { const k = +r.arg | 0, d = TB.dj.deck(k);
        if (d.src >= 2) { if (typeof UI !== 'undefined') UI.toast('SYNC : CETTE SOURCE N’A RIEN À CALER'); }
        else if (!(d.bpm > 0)) { if (typeof UI !== 'undefined') UI.toast('SYNC INDISPONIBLE · BPM INCONNU · TAP OU SAISIE'); }
        else TB.dj.sync(k); break; }
      // [MAÎTRE / ESCLAVE] maître (TAMBOUR / A / B), retour au début, pose du point de cue
      case 'djmaster': TB.dj.master(Math.max(-1, Math.min(1, +r.arg | 0))); break;
      case 'djhome': TB.dj.home(+r.arg | 0); break;
      case 'djsetpoint': TB.dj.cueSet(+r.arg | 0); break;
      case 'djsrc': { const k = +r.arg | 0; TB.dj.src(k, TB.dj.deck(k).src ? 0 : 1); break; }
      case 'djfollow': TB.dj.follow(+r.arg | 0); break;
      case 'djpad': TB.dj.pad(+r.arg | 0, +r.arg2 | 0, true); break;
      case 'djmode': TB.dj.padMode(+r.arg | 0, +r.arg2 | 0); break;
      // [GRILLE] la grille intelligente de chaque platine : TAP, ±BPM, ◀ / ▶ (tenue), début de mesure, temps fort,
      // quantisation, interprétation ½ / ×2, bulle GRILLE, retour à la grille de l'analyse. Tout est nommé (règle 8).
      case 'djtap': TB.dj.tap(+r.arg | 0); break;
      case 'djbpm': { const k = +r.arg | 0, d = TB.dj.deck(k), db = parseFloat(r.arg2); if (d.n && isFinite(db)) TB.dj.setBpm(k, (d.bpm || 120) + db); break; }
      case 'djnudge': TB.dj.bend(+r.arg | 0, (+r.arg2 | 0) < 0 ? -1 : 1); break;
      case 'djstart': { const k = +r.arg | 0; TB.dj.startMarker(k); if (typeof UI !== 'undefined') UI.toast('PLATINE ' + 'AB'[k] + ' · DÉBUT DE MESURE AU POINT DE LECTURE'); break; }
      case 'djbar': TB.dj.bar(+r.arg | 0, (+r.arg2 | 0) < 0 ? -1 : 1); break;
      case 'djquant': { const k = +r.arg | 0, q = Math.max(0, Math.min(4, +r.arg2 | 0)); TB.dj.setQuant(k, q); if (typeof UI !== 'undefined') UI.toast('PLATINE ' + 'AB'[k] + ' · QUANTISATION ' + TB.dj.QN[q]); break; }
      case 'djstretch': { const k = +r.arg | 0, m = (+r.arg2 | 0) ? 1 : 0; TB.dj.stretch(k, m); if (typeof UI !== 'undefined') UI.toast('PLATINE ' + 'AB'[k] + (m ? ' · HAUTEUR CONSERVÉE (TIME STRETCH)' : ' · PITCH (VITESSE = HAUTEUR)')); break; }
      case 'djsttoggle': { const k = +r.arg | 0, m = TB.dj.deck(k).stretch ? 0 : 1; TB.dj.stretch(k, m); if (typeof UI !== 'undefined') UI.toast('PLATINE ' + 'AB'[k] + (m ? ' · TIME STRETCH ACTIVÉ (HAUTEUR CONSERVÉE)' : ' · TIME STRETCH COUPÉ (PITCH)')); break; }
      case 'djhalf': TB.dj.tempoX(+r.arg | 0, 0.5); break;
      case 'djdouble': TB.dj.tempoX(+r.arg | 0, 2); break;
      case 'djgrid': if (typeof DJUI !== 'undefined' && DJUI.gridMenu) DJUI.gridMenu(+r.arg | 0); break;
      case 'djgridreset': { const k = +r.arg | 0; TB.dj.gridReset(k); if (typeof UI !== 'undefined') UI.toast('PLATINE ' + 'AB'[k] + ' · GRILLE DE L’ANALYSE'); break; }
    }
    emit('state', id); saveSoon();
  }
  function syncMidiTrack(old, n) {
    if (TB.S.midi.mode === 0) { TB.S.midi.target = n; if (typeof MIDI !== 'undefined') MIDI.retarget(old, n); }
  }
  function select(n) {
    const old = ST.sel; if (n === old) return;
    // [MATRICE · MOLETTES SÉQUENCEUR] changer de piste ne rend JAMAIS les molettes au moteur audio quand le mode
    // de la matrice les a prises pour le séquenceur (MOTIF : longueur, résolution, sens, décalage · SEQ : les 8
    // réglages du pas · CHAÎNE : ses 4 réglages). ST.seqPots ne dépend pas de la piste, il survit à la sélection ;
    // seul setGm / EFFETS / reglagesSon(force) le change.
    ST.sel = n; ST.page = 0; ST.fxMode = false;
    syncMidiTrack(old, n);
  }
  // [MATRICE] toucher une rangée choisit sa piste sans remettre la page de molettes à zéro (SEQ : NOTES DE LA RANGÉE) ;
  // le routage MIDI suit quand même la nouvelle piste.
  function pickTrack(n) {
    n = n | 0; if (n < 0 || n > 7 || n === ST.sel) return;
    const old = ST.sel; ST.sel = n; syncMidiTrack(old, n);
  }
  function syncMutesFromUI() { applyMutes(); }
  function applyMutes() {
    const anySolo = ST.solo.some((x) => x);
    TB.S.pat.t.forEach((T, i) => { T.mute = ST.userMute[i] || (anySolo && !ST.solo[i]) ? 1 : 0; });
  }
  function syncFromPattern() {
    // après annuler / chargement : les sourdines du motif redeviennent les sourdines de l'interface
    ST.solo.fill(0); TB.S.pat.t.forEach((T, i) => { ST.userMute[i] = T.mute ? 1 : 0; });
    emit('all');
  }
  function audition(i) {
    const kv = ETAT.kit.v[i]; if (!TB.ctx) return;
    if (kv.type === 'drum') TB.hit(i, 0.95); else { const n = TB.tonal.stepNote(i, 0); TB.noteOn(i, n, 0.85); setTimeout(() => TB.noteOff(i, n), 650); }
  }
  // JOUER une piste : avec la vélocité du contrôleur MIDI quand il y en a une
  function trigger(i, vel) {
    const kv = ETAT.kit.v[i]; if (!TB.ctx) return;
    if (kv.type === 'drum') { const v = vel == null ? 0.95 : vel; TB.hit(i, v); record(i, null, v, true); }
    else { const v = vel == null ? 0.85 : vel; if (held.has(i)) TB.noteOff(i, held.get(i)); const n = TB.tonal.stepNote(i, 0); held.set(i, n); TB.noteOn(i, n, v); record(i, null, v, true); }
  }
  function release(i) { if (held.has(i)) { TB.noteOff(i, held.get(i)); held.delete(i); } }
  function presetStep(i, dir) {
    const kv = ETAT.kit.v[i], md = TB.modules && TB.modules[kv.type];
    // ÉCHANTILLONS : ◀ ▶ PRESET garde son rôle d'origine (échantillon suivant dans la banque)
    if (md && md.step && TB.preset.list(kv.type).length === 0) { TB.commit(); if (md.step(kv, dir)) { TB.commit(); TB.save(); audition(i); } return; }
    if (md && md.step && typeof SMP !== 'undefined' && SMP.names(kv.p.bank).length) { TB.commit(); if (md.step(kv, dir)) { TB.commit(); TB.save(); audition(i); } return; }
    if (kv.type === 'drum') { const n = TB.ALGOS.length, a = (kv.algo + dir + n) % n; TB.setParam(i, 'algo', a); TB.setParam(i, 'mode', 0); TB.commit(); audition(i); return; }
    // tous les moteurs à presets : module (TB-303, BASSLINE, TTS…), VOIX, ANIMAUX, FM, NAPPES
    const list = TB.preset.list(kv.type);
    if (list.length) {
      const k = list.indexOf(kv.preset), n = list[(k + dir + list.length) % list.length];
      if (kv.type === 'voix') TB.preset.voix(i, n); else if (kv.type === 'animal') TB.preset.animal(i, n); else TB.preset.module(i, n);
      ST.styles[i] = kv.style || '';   // le bouton STYLE suit le preset choisi
      saveSoon(); TB.commit(); TB.save(); audition(i); return;
    }
    if (kv.type === 'fm') { TB.setParam(i, 'alg', (((kv.p.alg | 0) + dir) % 8 + 8) % 8); TB.commit(); audition(i); return; }
    TB.setParam(i, 'eng', (((kv.p.eng | 0) + dir) % 4 + 4) % 4); TB.commit(); audition(i);
  }
  api.presetName = (i) => {
    const kv = ETAT.kit.v[i], md = TB.modules && TB.modules[kv.type];
    if (md) return md.desc ? ((kv.preset ? kv.preset + ' · ' : '') + md.desc(kv)) : (kv.preset || md.n + (kv.style ? ' · ' + kv.style.toUpperCase() : ''));
    if (kv.type === 'drum') return TB.ALGOS[kv.algo].n.toUpperCase() + ' · ' + (TB.ALGOS[kv.algo].modes[kv.mode] || '').toUpperCase();
    if (kv.type === 'voix' || kv.type === 'animal') return kv.preset || (kv.style ? 'STYLE ' + kv.style.toUpperCase() : (kv.type === 'animal' ? TB.AMODES[kv.p.mode | 0] : 'VOIX LIBRE'));
    // FM et NAPPES sans preset retenu : on nomme le son d'après le style tiré (« SON DANS LE STYLE »),
    // sinon l'affichage resterait « FM · ALGO 5 » alors que le caractère du son vient du style choisi
    if (kv.type === 'fm') { const sn = kv.style && TB_STYLES.FSTY[kv.style] ? TB_STYLES.FSTY[kv.style].n : ''; return kv.preset || ('FM' + (sn ? ' · ' + sn.toUpperCase() : ' · ALGO ' + ((kv.p.alg | 0) + 1))); }
    if (kv.type === 'nappe') { const sn = kv.style && TB_STYLES.NSTY[kv.style] ? TB_STYLES.NSTY[kv.style].n : ''; return kv.preset || (sn ? 'NAPPE · ' + sn.toUpperCase() : ['SUPERSAW', 'CORDES PWM', 'CRISTAL', 'DRONE'][kv.p.eng | 0] + ' · ' + TB.CHORDS_N[kv.p.chord | 0].toUpperCase()); }
    return kv.preset || (['SUPERSAW', 'CORDES PWM', 'CRISTAL', 'DRONE'][kv.p.eng | 0] + ' · ' + TB.CHORDS_N[kv.p.chord | 0].toUpperCase());
  };
  api.presetStep = presetStep; api.select = select; api.pickTrack = pickTrack; api.applyMutes = applyMutes; api.syncFromPattern = syncFromPattern; api.audition = audition;
  api.anySolo = () => ST.solo.some((x) => x);
  api.mutedNow = (i) => !!TB.S.pat.t[i].mute;

  // ---- enregistrement en direct dans les pas (pistes armées, pendant la lecture) ----
  const hist = Array.from({ length: 8 }, () => []);
  api.onPos = (e) => { const h = hist[e.v]; h.push({ pos: e.pos, t: e.t }); if (h.length > 32) h.shift(); if (typeof AUTO !== 'undefined') AUTO.onPos(e); };
  // demi-tons pour un pas : relatif à la racine de la piste et à la transposition, SANS plafond (un plafond à ±24 transposait les notes hors plage)
  // piste de pads (TB.tonal.fixe) : la note écrite est le pad, sans la transposition
  const ntOf = (kv, note, i) => Math.round(kv.type === 'drum' ? note - 60 : note - kv.root - (i != null && TB.tonal.fixe && TB.tonal.fixe(i) ? 0 : TB.transpose.get() + (i != null ? TB.transpose.motif(i) : 0)));
  // [SMART] une figure intelligente se range dans le pas : o = retard en pas, nt = note relative à la piste, v = vélocité 0..1.
  function smartFigure(i, events, dur) {
    const kv = ETAT.kit.v[i], T = TB.S.pat.t[i];
    const d = dur || (60 / TB.S.bpm / 4 * (DIVS[T.div] || DIVS[0]) / (MULS[T.mul] || MULS[0]));
    const out = [];
    if (Array.isArray(events)) for (const e of events) {
      if (!e || e.note == null) continue;
      out.push({
        o: Math.max(0, +e.timing || 0) / d,
        nt: ntOf(kv, +e.note, i),
        v: Math.max(0, Math.min(1, (e.velocity == null ? 127 : +e.velocity) / 127))
      });
    }
    return out.length ? out : null;
  }
  function record(i, note, vel, fromPad, smartEvents) {
    if (!TB.ctx || !(ST.arm[i] || ST.rec || ST.recHold)) return;
    // [ARPÈGE] arpège allumé : la touche tenue ne s'écrit pas, ce sont les notes de l'arpège qui s'écrivent (recordArp)
    const arp = TB.KIND[i] !== 'drum' && TB.arp && TB.arp.get(i).on;
    if (!TB.playing) {
      if (!ST.rec) return;
      // ● armé : la note lance la lecture et s'écrit au premier pas
      TB.play(); if (arp) return; const T = TB.S.pat.t[i], st = T.s[0], kv = ETAT.kit.v[i], dur = 60 / TB.S.bpm / 4 * DIVS[T.div] / MULS[T.mul];
      st.on = 1; st.acc = vel > 0.86 ? 1 : 0; if (note != null) st.nt = ntOf(kv, note, i); st.gt = 1;
      const sm0 = smartEvents ? smartFigure(i, smartEvents, dur) : null; if (sm0) st.sm = sm0; else delete st.sm;
      emit('pattern', i); commitSoon(300); return { i, k: 0, t: TB.ctx.currentTime, dur, st };
    }
    if (arp) return;
    const h = hist[i]; if (!h.length) return;
    const now = TB.ctx.currentTime; let best = h[0];
    for (const x of h) if (Math.abs(x.t - now) < Math.abs(best.t - now)) best = x;
    const T = TB.S.pat.t[i], dur = 60 / TB.S.bpm / 4 * DIVS[T.div] / MULS[T.mul], len = Math.max(1, T.len);
    const k = ((best.pos + Math.round((now - best.t) / dur)) % len + len) % len, st = T.s[k], kv = ETAT.kit.v[i];
    st.on = 1; st.acc = vel > 0.86 ? 1 : 0;
    if (note != null) st.nt = ntOf(kv, note, i);
    st.gt = 1;
    const sm = smartEvents ? smartFigure(i, smartEvents, dur) : null; if (sm) st.sm = sm; else delete st.sm;
    emit('pattern', i); commitSoon(300);
    return { i, k, t: now, dur, st };
  }
  // fin d'une note enregistrée : sa durée tenue devient la durée du pas (synthés et batteries : la batterie
  // n'a pas de note-off, mais le pas enregistré garde la durée tenue pour son GATE)
  const GTS = [0.25, 0.5, 1, 2, 3, 4, 8, 16];
  function recordEnd(r) {
    if (!r || !TB.ctx) return;
    const n = (TB.ctx.currentTime - r.t) / r.dur; let best = 1, bd = 1e9;
    for (const g of GTS) { const d = Math.abs(Math.log(Math.max(0.05, n) / g)); if (d < bd) { bd = d; best = g; } }
    r.st.gt = best; emit('pattern', r.i); commitSoon(300);
  }
  // [ARPÈGE] chaque note de l'arpège s'écrit sur le pas le plus proche de son heure, avec sa vélocité et sa durée (GATE).
  // Un arpège plus rapide que la grille de la piste (1/32 sur des pas en 1/16) ne garde qu'une note par pas.
  function recordArp(e) {
    const i = e.v;
    if (!TB.ctx || !TB.playing || !(ST.arm[i] || ST.rec || ST.recHold)) return;
    const h = hist[i]; if (!h.length) return;
    let best = h[0];
    for (const x of h) if (Math.abs(x.t - e.t) < Math.abs(best.t - e.t)) best = x;
    const T = TB.S.pat.t[i], kv = ETAT.kit.v[i], dur = 60 / TB.S.bpm / 4 * DIVS[T.div] / MULS[T.mul], len = Math.max(1, T.len);
    const k = ((best.pos + Math.round((e.t - best.t) / dur)) % len + len) % len, st = T.s[k];
    // les octaves de l'arpège peuvent dépasser ±24 demi-tons : la note est ramenée par octaves dans la plage des pas
    let nt = e.n - kv.root - TB.transpose.get() - TB.transpose.motif(i); while (nt > 24) nt -= 12; while (nt < -24) nt += 12;
    st.on = 1; st.acc = (e.vel || 0.8) > 0.86 ? 1 : 0; st.nt = nt;
    delete st.sm;   // [SMART] l'arpège réécrit le pas : il remplace une éventuelle figure intelligente
    const n = (e.g || dur) / dur; let g = 1, bd = 1e9;
    for (const x of GTS) { const d = Math.abs(Math.log(Math.max(0.05, n) / x)); if (d < bd) { bd = d; g = x; } }
    st.gt = g;
    emit('pattern', i); commitSoon(300);
  }
  api.record = record; api.recordEnd = recordEnd; api.recordArp = recordArp; api.smartFigure = smartFigure;

  // ---- sauvegarde de l'interface (le motif et les sons sont sauvés par le moteur) ----
  const KEY = 'tambour5.interface.v1';
  let saveT = 0;
  function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveUI, 800); }
  function saveUI() {
    try {
      const o = { sel: ST.sel, smc: ST.smc, smcNames: ST.smcNames, styles: ST.styles, chars: ST.chars, light: ST.light, autoSmc: ST.autoSmc, smcProfile: ST.smcProfile, smcSwap: ST.smcSwap,
        clockIn: ST.clockIn, clockOut: ST.clockOut, linkRole: ST.linkRole, userMute: ST.userMute, kbZone: ST.kbZone, kbZonePage: ST.kbZonePage, kbPin: ST.kbPin, kbCouleur: ST.kbCouleur, auView: ST.auView, ctrls: ST.ctrls, ledMode: ST.ledMode, ledHold: ST.ledHold, pfxPage: ST.pfxPage, metro: ST.metro, clavSeq: ST.clavSeq, clavSeqPage: ST.clavSeqPage, sonsDecoupe: ST.sonsDecoupe, matPads: ST.matPads, matPage: ST.matPage,
        mpage: ST.mpage, mixBank: ST.mixBank, tips: ST.tips, barBas: ST.barBas, hideT: ST.hideT, projet: ST.projet, ecran: ST.ecran, grille: ST.grille, onde: ST.onde, fxView: ST.fxView, fxEng: ST.fxEng, netOut: ST.netOut, persoId: ST.persoId, knobXY: ST.knobXY, xyA: ST.xyA, xyHold: ST.xyHold, p4mode: ST.p4mode, p4b: ST.p4b, ecranStyle: ST.ecranStyle, ech: ST.ech, kbOct: ST.kbOct, jeu: ST.jeu, netMode: ST.netMode, quatreAuto: ST.quatreAuto, padMirror: ST.padMirror,
        entrees: ST.entrees, veille: ST.veille, facade: ST.facade, fondEcran: ST.fondEcran, cubeCols: ST.cubeCols,   // options SANS MIDI, veille de l'iPad, couleur de façade, fond des écrans, couleurs de l'écran 3D
        fre: ST.fre,                                                  // FREDONNE : entrée micro choisie, rôle, gain, sons appris
        p4selAlt: ST.p4selAlt,
        maps: typeof MIDI !== 'undefined' ? MIDI.exportMaps() : [] };
      STORE.ecrireTexte(KEY, JSON.stringify(o));
    } catch (e) { /* stockage indisponible : on continue sans */ }
  }
  function loadUI() {
    try {
      const s = STORE.lireTexte(KEY); if (!s) return false; const o = JSON.parse(s);
      for (const k of ['sel', 'smc', 'smcNames', 'styles', 'chars', 'light', 'autoSmc', 'smcProfile', 'smcSwap', 'clockIn', 'clockOut', 'linkRole', 'userMute', 'kbZone', 'kbZonePage', 'kbPin', 'kbCouleur', 'auView', 'ctrls', 'ledMode', 'ledHold', 'pfxPage', 'metro', 'mpage', 'mixBank', 'tips', 'barBas', 'hideT', 'projet', 'ecran', 'grille', 'onde', 'fxView', 'fxEng', 'netOut', 'persoId', 'knobXY', 'xyA', 'xyHold', 'p4mode', 'p4b', 'p4selAlt', 'ecranStyle', 'ech', 'kbOct', 'jeu', 'netMode', 'quatreAuto', 'entrees', 'veille', 'facade', 'fondEcran', 'cubeCols', 'fre', 'padMirror', 'clavSeq', 'clavSeqPage', 'sonsDecoupe', 'matPads', 'matPage']) if (o[k] != null) ST[k] = o[k];
      // [ROTATION] une seule fois : les copies installées avant la rotation automatique gardaient p4mode 'oui'
      // (portrait forcé, y compris à plat). On repasse ce réglage en AUTO pour que l'iPad puisse pivoter ;
      // ensuite le choix de l'utilisateur (AUTO / TOUJOURS / JAMAIS) reste tel quel.
      try {
        if (!STORE.lireTexte('tambour5.rotation.v1')) {
          if (ST.p4mode === 'oui') { ST.p4mode = 'auto'; saveSoon(); }
          STORE.ecrireTexte('tambour5.rotation.v1', '1');
        }
      } catch (e) { /* stockage indisponible : on garde le réglage lu */ }
      if (ST.metro) TB.metro.set(ST.metro);
      if (!['notes', 'carre', 'reprise', 'eteint'].includes(ST.ledMode)) ST.ledMode = 'notes';
      if (o.maps && typeof MIDI !== 'undefined') MIDI.importMaps(o.maps);
      return true;
    } catch (e) { return false; }
  }
  api.saveSoon = saveSoon; api.saveUI = saveUI; api.loadUI = loadUI;
  // couleur de l'écran : l'ambre des écrans et des témoins devient la couleur choisie (variables CSS)
  // [PHOSPHORES] P3 (vert émeraude), P4 (blanc-vert) et B43 (bleu-vert) reprennent les teintes
  // des tubes cathodiques rétro ; l'ancienne liste VERT / BLEU / BLANC reste lisible dans les sauvegardes.
  const ECRANS = { AMBRE: ['#FFB13D', '255,177,61'], P3: ['#33FF66', '51,255,102'], P4: ['#D4FFDD', '212,255,221'], B43: ['#66CCFF', '102,204,255'], ROSE: ['#FF9EC7', '255,158,199'], '8 BITS': ['#29ADFF', '41,173,255'] };
  const ECRANS_ANCIENS = { VERT: 'P3', BLEU: 'B43', BLANC: 'P4' };
  api.ECRANS = ECRANS;
  // une couleur de la liste, ou #RRGGBB (posée par un skin généré) ; sans choix enregistré : l'écran 8 BITS
  const coul = (n) => { const k = ECRANS_ANCIENS[n] || n; return ECRANS[k] || (/^#[0-9a-f]{6}$/i.test(n || '') ? [n, [1, 3, 5].map((k) => parseInt(n.slice(k, k + 2), 16)).join(',')] : null); };
  api.amb = () => (coul(ST.ecran) || ECRANS['8 BITS'])[0];
  api.rgba = (a) => 'rgba(' + (coul(ST.ecran) || ECRANS['8 BITS'])[1] + ',' + a + ')';
  api.applyEcran = (n) => {
    if (n) ST.ecran = n;
    if (ECRANS_ANCIENS[ST.ecran]) ST.ecran = ECRANS_ANCIENS[ST.ecran];
    if (!coul(ST.ecran)) ST.ecran = '8 BITS';
    const c = coul(ST.ecran), r = document.documentElement.style;
    r.setProperty('--amb', c[0]); r.setProperty('--amb-rgb', c[1]);
    if (typeof CUBECOL !== 'undefined' && CUBECOL.apply) CUBECOL.apply();   // [COULEURS ÉCRANS] le vert suit la couleur de l'écran
    if (typeof CRT !== 'undefined') CRT.apply();   // style de l'écran (CRT 80, 8 BITS)
  };
  // [FOND ÉCRAN] couleur de fond commune à tous les écrans de l'interface (grand écran, RÉGLAGES, CLAVIER, EFFETS,
  // SAMPLER, BPM…) et aux 8 petits écrans des tranches : la classe posée sur <html> active les règles de style.css.
  // Sans choix enregistré, rien n'est posé : chaque écran garde son fond d'origine.
  api.applyFondEcran = () => {
    const R = document.documentElement;
    const c = /^#[0-9a-f]{6}$/i.test(ST.fondEcran || '') ? ST.fondEcran : '';
    if (c) { R.style.setProperty('--fond-ecran', c); R.classList.add('fond-ecran'); }
    else { R.style.removeProperty('--fond-ecran'); R.classList.remove('fond-ecran'); }
  };
  // [EXPORT PROJET v2] le fichier emporte aussi la bibliothèque (KITS, PATTERNS, SONGS), en plus de la bibliothèque
  // des SONS déjà rangée dans `interface.sons`. Asynchrone : lecture IndexedDB de la bibliothèque.
  api.projectJSON = async () => {
    let lib = null;
    if (typeof TB !== 'undefined' && TB.lib && TB.lib.export) lib = JSON.parse(await TB.lib.export());
    return JSON.stringify({ format: 'tambour5-projet', version: 2, nom: ST.projet, moteur: JSON.parse(TB.toJSON()), lib,
      interface: { styles: ST.styles, chars: ST.chars, maps: typeof MIDI !== 'undefined' ? MIDI.exportMaps() : [], sons: typeof MEM !== 'undefined' ? MEM.lib() : null } }, null, 1);
  };
  api.loadProject = async (str) => {
    let j; try { j = JSON.parse(str); } catch (e) { throw new Error('Fichier JSON illisible'); }
    if (!j || typeof j !== 'object') throw new Error('Fichier de projet invalide');
    if (j.format === 'tambour5-projet') {
      // [VALIDATION] seules les clés connues sont lues ; les autres sont ignorées avec un avertissement.
      const OK = ['format', 'version', 'nom', 'moteur', 'interface', 'lib'];
      for (const k in j) if (!OK.includes(k)) console.warn('[TAMBOUR] champ de projet ignoré : ' + k);
      if (!j.moteur || typeof j.moteur !== 'object') throw new Error('Projet sans moteur');
      if (j.nom) ST.projet = j.nom;
      TB.load(j.moteur);
      if (j.lib && typeof TB !== 'undefined') {
        let L = j.lib; if (typeof L === 'string') { try { L = JSON.parse(L); } catch (e) { L = null; } }
        if (L && L.format === 'tambour5-lib' && Array.isArray(L.items) && TB.lib && TB.lib.import) {
          const r = await TB.lib.import(L);
          if (r && r.ignores) console.warn('[TAMBOUR] bibliothèque importée : ' + r.ignores + ' élément(s) ignoré(s)');
        } else if (L && typeof MEM !== 'undefined') MEM.merge(L);   // bibliothèque des sons au format de ui-memoire
      }
      if (j.interface) {
        if (j.interface.styles) ST.styles = j.interface.styles;
        if (j.interface.sons && typeof MEM !== 'undefined') MEM.merge(j.interface.sons);
        if (j.interface.chars) ST.chars = j.interface.chars;
        if (j.interface.maps && typeof MIDI !== 'undefined') MIDI.importMaps(j.interface.maps);
      }
    }
    else TB.load(j);
    if (typeof AUTO !== 'undefined' && AUTO.resetManual) AUTO.resetManual();
    syncFromPattern(); saveUI();
  };
  return api;
})();
