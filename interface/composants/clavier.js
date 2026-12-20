/* TAMBOUR·5 — nouvelle interface : CLAVIER du kit (deux octaves et une note), maquettes validées.
 * Sert au bandeau CLAVIER ÉPINGLÉ (sous tous les écrans), à l'écran 3 (accordage) et à l'écran 6 (clavier plein) du sampler.
 * Plusieurs doigts, glissando (le doigt qui glisse change de note) ; la note passe par la gamme de la piste si la tonalité
 * est allumée (racine maîtresse de la piste) ; elle s'enregistre dans les pas comme au clavier (CTRL.record).
 * Touches de la gamme marquées en magenta, touches jouées allumées. OCTAVE − / + : cibles CTRL « kboct:-1 » et « kboct:+1 ».
 * Couleur du clavier (ST.kbCouleur, commune à toutes les instances) : NOTE = teinte fixe par demi-ton ; ACCORD = teinte de
 * l'accord tenu + touches de l'accord cerclées ; CLASSIQUE = l'ancien magenta. Le bouton COUL. de l'en-tête (et celui de la
 * façade portrait) fait défiler les modes ; cible CTRL « kbcoul » pour le MIDI learn.
 * KIT.clavier({ piste, titre, note }) : piste() → piste jouée (0–7) ; titre() → texte de l'en-tête (facultatif) ;
 * note(n, vel) → appelée à chaque touche jouée (facultatif : FREDONNE s'en sert pour corriger la note choisie).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
KIT.clavier = (o) => {
  'use strict';
  const { h, press, clamp } = UI;
  const WHITE = [0, 2, 4, 5, 7, 9, 11], N = () => TB.tonal.NOTES;
  const nom = (n) => N()[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  // [PADS/TRANCHES] piste ÉCHANTILLONS à tranches fixes : le clavier part du pad A1 (note 36) pour une banque
  // de pads, ou de DO2 (note 36) pour les tranches (DO2 + k = tranche k) ; les autres pistes gardent l'octave choisie.
  const base = () => {
    const i = o.piste(), kv = i != null && ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
    if (kv && kv.type === 'sample' && typeof SMP !== 'undefined' && SMP.get) {
      const B = SMP.get(kv.p.bank);
      if (B) {
        if ((kv.p.tranches | 0) === 1) return clamp(SMP.PADN, 0, 96);
        if ((kv.p.map | 0) === 1) return B.pads ? clamp(SMP.PADN, 0, 96) : ((B.zones && B.zones.length === 1) ? clamp(SMP.PADN, 0, 96) : 48 + 12 * (ST.kbOct | 0));
      }
    }
    return 48 + 12 * (ST.kbOct | 0);
  };
  // [PAGES DE PADS] sur une banque de pads, la page de la matrice décale le clavier dans la banque
  // (A1–A8, A9–A16…). Sur des tranches, le clavier part toujours de DO2 (note 36) = tranche 1 : la
  // page de la matrice ne le décale pas.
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
  // couleurs du clavier : NOTE = une couleur fixe par demi-ton ; ACCORD = la couleur de l'accord tenu
  const COUL = ['note', 'accord', 'classique'];
  const CHORDS = [
    { name: 'M', intervals: [0, 4, 7] }, { name: 'm', intervals: [0, 3, 7] },
    { name: 'dim', intervals: [0, 3, 6] }, { name: 'aug', intervals: [0, 4, 8] },
    { name: 'sus2', intervals: [0, 2, 7] }, { name: 'sus4', intervals: [0, 5, 7] },
    { name: '7', intervals: [0, 4, 7, 10] }, { name: 'M7', intervals: [0, 4, 7, 11] },
    { name: 'm7', intervals: [0, 3, 7, 10] }, { name: 'm7♭5', intervals: [0, 3, 6, 10] },
    { name: 'dim7', intervals: [0, 3, 6, 9] }, { name: '6', intervals: [0, 4, 7, 9] },
    { name: 'm6', intervals: [0, 3, 7, 9] }, { name: '7sus4', intervals: [0, 5, 7, 10] },
    { name: 'add9', intervals: [0, 2, 4, 7] }, { name: '9', intervals: [0, 2, 4, 7, 10] },
    { name: 'M9', intervals: [0, 2, 4, 7, 11] }, { name: 'm9', intervals: [0, 2, 3, 7, 10] }
  ];
  const pcDe = (off) => ((off % 12) + 12) % 12;
  const varNote = (pc) => 'var(--tb-note-' + pcDe(pc) + ')';
  const modeCouleur = () => (COUL.includes(ST.kbCouleur) ? ST.kbCouleur : 'note');
  // l'accord est cherché sur les touches tenues (positions du clavier) ; les couleurs viennent de jetons.css
  function accordDe(offs) {
    const pcs = new Set();
    let bass = 99;
    for (const off of offs) { pcs.add(pcDe(off)); if (off < bass) bass = off; }
    if (pcs.size < 2) return null;
    const bassPc = pcDe(bass);
    let best = null;
    for (const tpl of CHORDS) {
      for (let root = 0; root < 12; root++) {
        const tones = new Set(tpl.intervals.map((i) => (root + i) % 12));
        let present = 0, extra = 0;
        for (const pc of pcs) { if (tones.has(pc)) present++; else extra++; }
        if (present < 2) continue;
        const missing = tones.size - present;
        let score = present * 2 - extra * 2.5 - missing * 0.6;
        if (root === bassPc) score += 0.4;
        if (!best || score > best.score + 1e-9) best = { root, tones, score };
      }
    }
    return best ? { root: best.root, tones: best.tones, color: varNote(best.root) } : null;
  }
  // 25 touches : 15 blanches, 10 noires posées à cheval sur deux blanches
  const kb = h('div', { class: 'kit-kb' }), keys = [];
  let wi = 0;
  for (let off = 0; off <= 24; off++) {
    const pc = pcDe(off), white = WHITE.includes(pc), lab = h('span', { class: 'kit-kb-n' });
    const e = h('div', { class: 'kit-key ' + (white ? 'w' : 'b'), 'data-off': off }, lab);
    e.style.setProperty('--kb-c', varNote(pc));
    if (white) { e.style.left = (wi * 100 / 15) + '%'; wi++; } else e.style.left = 'calc(' + (wi * 100 / 15) + '% - ' + (100 / 15 * 0.31) + '%)';
    kb.append(e); keys.push({ e, off, white, lab, pc });
  }
  const tl = h('span', { class: 'kit-kb-t' }), oct = h('span', { class: 'kit-kb-o' });
  const cb = h('button', { class: 'kit-btn kit-kb-c', title: 'Couleur du clavier : par note, par accord ou classique', 'aria-label': 'Couleur du clavier' }, '');
  press(cb, { tap: () => { KIT.kbCouleur.suivant(); sig = ''; sync(); } });
  const om = h('button', { class: 'kit-btn' }, 'OCT −'), op = h('button', { class: 'kit-btn' }, 'OCT +');
  press(om, { tap: () => CTRL.fire('kboct:-1'), id: 'kboct:-1' }); press(op, { tap: () => CTRL.fire('kboct:+1'), id: 'kboct:+1' });
  // [FERMER] la croix du clavier ÉPINGLÉ : elle referme le bandeau sur place, sans repasser par l'écran CLAVIER
  // (o.fermer n'est donnée QUE par le bandeau ; les claviers du sampler et du portrait n'en ont pas).
  const fx = o.fermer ? h('button', { class: 'kit-btn kit-kb-x', 'aria-label': 'Fermer le clavier épinglé', title: 'Fermer le clavier épinglé' }, '✕') : null;
  if (fx) press(fx, { tap: () => o.fermer() });
  const el = h('div', { class: 'kit-clavier' }, h('div', { class: 'kit-kb-h' }, tl, cb, om, oct, op, fx), kb);

  // ---- jeu : un doigt = une note ; le doigt qui glisse passe d'une touche à l'autre ----
  const act = new Map();   // pointerId → { i, n, rec, off }
  const keyAt = (x, y) => { const t = document.elementFromPoint(x, y); const k = t && t.closest && t.closest('.kit-key'); return k && kb.contains(k) ? +k.dataset.off : null; };
  function start(pid, off, y) {
    if (!TB.ctx || off == null) return;
    const i = o.piste(), kv = ETAT.kit.v[i], raw = base() + off + pageTranches(kv), n = TB.tonal.get().on && !TB.tonal.fixe(i) ? TB.tonal.snap(raw, kv.mr) : raw;
    const r = kb.getBoundingClientRect(), vel = clamp(0.55 + 0.45 * (y - r.top) / Math.max(1, r.height), 0.3, 1);
    let rec = null;
    if (TB.KIND[i] === 'drum') { TB.hit(i, vel, n - 60); CTRL.record(i, n, vel); }
    else { TB.noteOn(i, n, vel); rec = CTRL.record(i, n, vel); }
    act.set(pid, { i, n, rec, off }); sig = '';
    if (o.note) o.note(n, vel);
  }
  function stop(pid) {
    const a = act.get(pid); if (!a) return; act.delete(pid); sig = '';
    if (TB.KIND[a.i] !== 'drum') { TB.noteOff(a.i, a.n); if (a.rec) CTRL.recordEnd(a.rec); }
  }
  kb.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; e.preventDefault(); e.stopPropagation();
    try { kb.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
    if (TB.ctx && TB.ctx.state !== 'running') TB.ctx.resume().catch(() => {});
    start(e.pointerId, keyAt(e.clientX, e.clientY), e.clientY);
  });
  kb.addEventListener('pointermove', (e) => { const a = act.get(e.pointerId); if (!a) return; const off = keyAt(e.clientX, e.clientY); if (off != null && off !== a.off) { stop(e.pointerId); start(e.pointerId, off, e.clientY); } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) kb.addEventListener(ev, (e) => stop(e.pointerId));
  kb.addEventListener('contextmenu', (e) => e.preventDefault());

  let sig = '';
  function sync() {
    const i = o.piste(), kv = ETAT.kit.v[i], b = base() + pageTranches(kv), T = TB.tonal.get();
    KIT.txt(tl, o.titre ? o.titre() : 'CLAVIER · T' + (i + 1) + ' ' + TB.NAMES[i]); KIT.txt(oct, nom(b) + '–' + nom(b + 24));
    const pr = new Set(); for (const a of act.values()) pr.add(a.off);
    const mode = modeCouleur();
    const s = [i, b, T.on, T.root, T.sc, kv.mr, mode, [...pr].join(',')].join('|'); if (s === sig) return; sig = s;
    const chord = mode === 'accord' ? accordDe(pr) : null;
    kb.dataset.couleur = mode;
    KIT.txt(cb, KIT.kbCouleur.libelle(mode));
    // gamme de LA piste : racine maîtresse de la piste si elle en a une, sinon la racine de la séquence
    const sc = (TB.tonal.SCALES[T.sc] || TB.tonal.SCALES[0]).i, R = kv.mr == null ? T.root | 0 : kv.mr;
    for (const k of keys) {
      const n = b + k.off;
      const ct = !!chord && chord.tones.has(k.pc);
      k.e.style.setProperty('--kb-c', ct ? chord.color : varNote(k.pc));
      KIT.cls(k.e, 'gamme', !!T.on && sc.includes(((n - R) % 12 + 12) % 12)); KIT.cls(k.e, 'on', pr.has(k.off));
      KIT.cls(k.e, 'ct', ct);
      KIT.txt(k.lab, k.white && n % 12 === 0 ? nom(n) : '');
    }
  }
  return {
    el,
    stopAll() { for (const pid of [...act.keys()]) stop(pid); },
    sync
  };
};
// couleur des claviers du kit, commune à toutes les instances ; apprenable au MIDI par la cible « kbcoul »
KIT.kbCouleur = (() => {
  const LISTE = ['note', 'accord', 'classique'];
  const LIB = { note: 'COUL. NOTE', accord: 'COUL. ACCORD', classique: 'COUL. CLASSIQUE' };
  const get = () => (LISTE.includes(ST.kbCouleur) ? ST.kbCouleur : 'note');
  const libelle = (m) => LIB[m || get()] || LIB.note;
  function suivant() {
    const k = LISTE.indexOf(get());
    ST.kbCouleur = LISTE[(k + 1) % LISTE.length];
    if (typeof CTRL !== 'undefined') { try { CTRL.saveSoon(); CTRL.emit('state', 'kbCouleur'); } catch (e) { /* rien */ } }
    return ST.kbCouleur;
  }
  return { LISTE, get, libelle, suivant };
})();
CTRL.ext('kbcoul', {
  fire(r, on) {
    if (on === false) return;
    const m = String(r.arg == null ? '' : r.arg);
    if (KIT.kbCouleur.LISTE.includes(m)) {
      ST.kbCouleur = m;
      try { CTRL.saveSoon(); CTRL.emit('state', 'kbCouleur'); } catch (e) { /* rien */ }
    } else KIT.kbCouleur.suivant();
  },
  label: () => 'CLAVIER · COULEUR (NOTE / ACCORD / CLASSIQUE)'
});
// octave des claviers du kit (toutes les instances), apprenable au MIDI
CTRL.ext('kboct', {
  fire(r, on) { if (on === false) return; ST.kbOct = Math.max(-3, Math.min(3, (ST.kbOct | 0) + (+r.arg || 0))); },
  label: (r) => 'CLAVIER · OCTAVE ' + (+r.arg > 0 ? '+' : '−')
});
