/* TAMBOUR·5 — moteur · MODES DE JEU INTELLIGENTS (SMART)
 * NOTE / ACCORD / STRUM / AUTO / ÉVOLUTION / TAMBOUR : le clavier et les pistes T1-T8 restent INTACTS.
 * STRUM : l'accord est égrené selon un motif de coups (descendant, montant, aller-retour) et une vitesse.
 * TAMBOUR : sur une piste batterie, chaque appui devient une figure percussive (roulement, flam,
 * ghost, accent) ; ACCORD / AUTO / ÉVOLUTION produisent aussi des figures au lieu de hauteurs.
 * Ce module s'insère entre l'appui d'une touche et TB.noteOn : il transforme la note
 * en accord, en accompagnement ou en couche cumulative selon le mode actif et le
 * comportement intelligent préréglé du son de la piste (presetSmartBehavior).
 * API globale : SMART (instance SmartModeEngine), TB_SMART_BEHAVIOR (mapping preset × mode).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
'use strict';

// ---------- mapping Préréglage × Mode Intelligent (ne modifie pas T1-T8 : données seules) ----------
const TB_SMART_BEHAVIOR = {
  // Presets Acoustiques
  'PIANO-FELT-01': {
    accord: { voicing: 'bloc', spread: 'large', inversion: 'root' },
    auto: { role: 'harmony', pattern: 'comping' },
    evolution: { addExtensions: true, varyVelocity: true }
  },
  'GUITARE-NYLON-02': {
    accord: { voicing: 'barre', position: 'open' },
    strum: { pattern: 'down-up', speed: '8th' },
    auto: { role: 'rhythm', pattern: 'folkscape' },
    evolution: { muting: true, dynamics: true }
  },
  'CORDES-LEGATO-03': {
    accord: { voicing: 'close', spread: 'tight' },
    swell: { attack: 0.4, release: 0.6 },
    auto: { role: 'pad', pattern: 'swell' },
    evolution: { vibrato: true, bowPressure: true }
  },
  'FUTE-BOIS-04': {
    accord: { voicing: 'melody', range: '1oct' },
    legato: { overlap: 0.1 },
    auto: { role: 'melody', pattern: 'ornamented' },
    evolution: { trill: true, pitchBend: true }
  },
  // Presets T1-T8 (les presets existants : mapping seul, les sélecteurs ne bougent pas)
  'T1-BLN': { auto: { role: 'bass', pattern: 'walking' } },
  'T2-VOIX': { auto: { role: 'melody', pattern: 'vocalise' } },
  'T3-303': { auto: { role: 'bass', pattern: 'acid' } },
  'T4-BLN': { auto: { role: 'bass', pattern: 'simple' } },
  'T5-BLN': { auto: { role: 'bass', pattern: 'sub' } },
  'T6-ANIMAUX': { auto: { role: 'fx', pattern: 'random' } },
  'T7-TTS': { auto: { role: 'voice', pattern: 'speech' } },
  'T8-FM': { auto: { role: 'lead', pattern: 'FM' } }
};

// ---------- routage des pistes vers une famille de générateurs (données seules) ----------
// Le point d'entrée genererPourInstrument(pid, mode) lit cette table : les sélecteurs T1-T8
// et les noms de presets existants ne changent pas.
const INSTRUMENT_ROUTING = {
  'T1-BLN':           { famille: 'drum',   styleDefaut: 'boombap', motifDefaut: 'tambour' },
  'T4-BLN':           { famille: 'drum',   styleDefaut: 'rock',    motifDefaut: 'tambour' },
  'T5-BLN':           { famille: 'drum',   styleDefaut: 'house',   motifDefaut: 'tambour' },
  'T2-VOIX':          { famille: 'voix',   styleDefaut: 'chant',   motifDefaut: 'auto' },
  'T3-303':           { famille: 'acid',   styleDefaut: 'acid',    motifDefaut: 'tambour' },
  'T6-ANIMAUX':       { famille: 'animal', styleDefaut: 'oiseau',  motifDefaut: 'evolution' },
  'T7-TTS':           { famille: 'voix',   styleDefaut: 'parle',   motifDefaut: 'auto' },
  'T8-FM':            { famille: 'fm',     styleDefaut: 'cloche',  motifDefaut: 'accord' },
  'PIANO-FELT-01':    { famille: 'fm',     styleDefaut: 'epiano',  motifDefaut: 'accord' },
  'GUITARE-NYLON-02': { famille: 'fm',     styleDefaut: 'pluck',   motifDefaut: 'strum' },
  'CORDES-LEGATO-03': { famille: 'nappe',  styleDefaut: 'cordes',  motifDefaut: 'auto' },
  'FUTE-BOIS-04':     { famille: 'fm',     styleDefaut: 'cuivre',  motifDefaut: 'auto' },
  // Formations intelligentes proposées dans ÉDITION › SONS › STYLES INTELLIGENTS :
  // la famille, le style de son et le mode de motif sont générés puis APPLIQUÉS par l'interface.
  'BASSE-ACOUSTIQUE': { famille: 'fm',     styleDefaut: 'basse',    motifDefaut: 'auto',      type: 'fm',     label: 'LIGNE DE BASSE ACOUSTIQUE', cfg: { styleAuto: 'jazz', role: 'basse', audition: ['basse'] } },
  '303-ARPEGE':       { famille: 'acid',   styleDefaut: 'acid',     motifDefaut: 'accord',    type: 'acid',   label: '303 ARPÈGE',                cfg: { accordType: 'arpège' } },
  'GUITARE-STRUM':    { famille: 'fm',     styleDefaut: 'pluck',    motifDefaut: 'strum',     type: 'fm',     label: 'GUITARE STRUM',             cfg: { strum: { pattern: 'down-up', speed: '8th' } } },
  'NAPPE-EVOLUTIVE':  { famille: 'nappe',  styleDefaut: 'evolutive',motifDefaut: 'evolution', type: 'nappe',  label: 'NAPPE ÉVOLUTIVE' },
  'HI-HAT-LOOP':      { famille: 'drum',   styleDefaut: 'hihat',    motifDefaut: 'tambour',   type: 'drum',   label: 'HI HAT LOOP' },
  'PIANO-ACCORD':     { famille: 'fm',     styleDefaut: 'epiano',   motifDefaut: 'accord',    type: 'fm',     label: 'PIANO ACCORD',              cfg: { accordType: '1er' } },
  'BATTERIE-BOOMBAP': { famille: 'drum',   styleDefaut: 'boombap',  motifDefaut: 'tambour',   type: 'drum',   label: 'BATTERIE BOOMBAP' },
  'CORDES-PAD':       { famille: 'nappe',  styleDefaut: 'cordes',   motifDefaut: 'auto',      type: 'nappe',  label: 'CORDES PAD',                cfg: { styleAuto: 'orchestre', audition: ['cordes'] } },
  'CUIVRE-MELODIE':   { famille: 'fm',     styleDefaut: 'cuivre',   motifDefaut: 'auto',      type: 'fm',     label: 'CUIVRE MÉLODIE',            cfg: { styleAuto: 'orchestre', audition: ['vents'] } },
  'VOIX-CHANT':       { famille: 'voix',   styleDefaut: 'chant',    motifDefaut: 'auto',      type: 'voix',   label: 'VOIX CHANT',                cfg: { styleAuto: 'orchestre', audition: ['principale'] } },
  'ANIMAUX-EVOLUTION':{ famille: 'animal', styleDefaut: 'oiseau',   motifDefaut: 'evolution', type: 'animal', label: 'ANIMAUX ÉVOLUTION' }
};

// Liste ordonnée des styles intelligents proposés dans le panneau SONS (ÉDITION).
// SURPRISE n'a pas de route : l'interface tire une des autres formations à chaque appui.
const TB_SMART_FORMATIONS = [
  'BASSE-ACOUSTIQUE', '303-ARPEGE', 'GUITARE-STRUM', 'NAPPE-EVOLUTIVE', 'HI-HAT-LOOP', 'PIANO-ACCORD',
  'BATTERIE-BOOMBAP', 'CORDES-PAD', 'CUIVRE-MELODIE', 'VOIX-CHANT', 'ANIMAUX-EVOLUTION', 'SURPRISE'
].map((id) => ({
  id,
  n: id === 'SURPRISE'
    ? 'ALÉATOIRE · TOUS OUTILS'
    : ((INSTRUMENT_ROUTING[id] && INSTRUMENT_ROUTING[id].label) || id)
}));

// clés de stockage pour les alias de presets (nom de patch → clé du mapping)
const SMART_ALIAS_KEY = 'tambour5.smart.alias';
const SMART_ALIAS_ANCIEN = 'tb-smart-alias';
let SMART_ALIASES = null;   // [LATENCE] lu une seule fois : plus de localStorage/JSON.parse à chaque touche
function smartAliases() {
  if (SMART_ALIASES) return SMART_ALIASES;
  let a = STORE.lireJson(SMART_ALIAS_KEY, null);
  if (!a || typeof a !== 'object') {
    const ancien = STORE.lireJson(SMART_ALIAS_ANCIEN, null);
    if (ancien && typeof ancien === 'object') {
      a = ancien;
      if (STORE.ecrireJson(SMART_ALIAS_KEY, a)) STORE.retirer(SMART_ALIAS_ANCIEN);
    }
  }
  SMART_ALIASES = a && typeof a === 'object' ? a : {};
  return SMART_ALIASES;
}
function smartSetAlias(presetName, key) {
  const a = smartAliases(); a[String(presetName)] = String(key);
  STORE.ecrireJson(SMART_ALIAS_KEY, a);
}

// ---------- moteur intelligent ----------
class SmartModeEngine {
  constructor() {
    this.actif = false;
    this.mode = 'note'; // note | accord | auto | evolution | tambour
    this.parametres = {
      accordType: 'root',     // root | 1er | 2ème | 7ème | 9ème | arpège
      strum: { pattern: 'down-up', speed: '8th' }, // STRUM : motif de coups et vitesse (1/8, 1/16, triolets…)
      voicing: 'bloc',        // bloc | ouvert | serré | spread
      style: 'orchestre',     // orchestre | jazz | cinema | world
      role: 'guide',          // guide | accord | melodie | basse
      pistes: '1',            // 1 | 7 | batterie | toutes
      accumulation: 'cumul',  // cumul | remplace | fusion
      complexite: 'modere',   // simple(2) | modere(4) | riche(6) | maxi(8)
      duree: 1,               // 0.25 | 0.5 | 0.75 | 1 (fraction de la durée tenue)
      intensity: 0.4,
      swing: 0.25,
      humanize: 0.6,
      evolutionLayer: 0,
      tambour: {
        roulement: 2,   // 1 | 2 | 4 | 8 : nombre de coups par appui
        flam: 0.4,      // 0..1 : note de grâce avant le coup principal
        ghost: 0,       // 0..1 : coups étouffés entre les coups
        accent: 0.5     // 0..1 : contraste coup principal / coups secondaires
      }
    };
    this.couches = [];        // ÉVOLUTION : notes actives des couches empilées
    this.autoTimer = null;    // AUTO : horloge d'accompagnement (battements)
    this.autoTick = 0;
    this.autoHeld = new Set(); // AUTO : touches actuellement tenues (l'horloge ne tourne que pour elles)
    this.lastNote = 60;       // dernière note guidant l'accompagnement
    this.figure = null;       // dernière figure générée pour la piste choisie (enregistrement SMART)
  }

  toggle() {
    this.actif = !this.actif;
    if (!this.actif) this.setMode('note');
    return this.actif;
  }

  setMode(mode) {
    const avant = this.mode;
    this.mode = mode;
    this.actif = mode !== 'note';
    if (mode === 'evolution') this.evolutionLayerReset();
    if (mode === 'strum') this._chargerStrum();
    if (mode === 'auto') {
      // AUTO ne démarre pas tout seul : l'horloge suit les touches tenues (autoPress / autoRelease).
      if (!this.autoHeld.size) this._autoStop();
    } else {
      this.autoHeld.clear();
      this._autoStop();
      if (avant === 'auto' && typeof this.onAutoStop === 'function') {
        try { this.onAutoStop(); } catch (e) { /* rien */ }
      }
    }
    return mode;
  }

  // Une touche est enfoncée en mode AUTO : l'horloge d'accompagnement démarre (ou continue).
  autoPress(pid) {
    if (this.mode !== 'auto') return;
    this.autoHeld.add(pid == null ? 'main' : String(pid));
    this._autoStart();
  }

  // Une touche est relâchée : si c'était la dernière, l'accompagnement s'arrête immédiatement.
  autoRelease(pid) {
    if (this.mode !== 'auto') return;
    this.autoHeld.delete(pid == null ? 'main' : String(pid));
    if (this.autoHeld.size) return;
    this._autoStop();
    if (typeof this.onAutoStop === 'function') {
      try { this.onAutoStop(); } catch (e) { /* rien */ }
    }
  }

  // ---------- tonalité : gamme actuelle (demi-tons relatifs à la racine) ----------
  _echelle() {
    try {
      const T = TB.tonal.get();
      if (T.on) { const S = TB.tonal.SCALES[T.sc]; if (S && S.i) return { deg: S.i.slice(), root: T.root | 0 }; }
    } catch (e) { /* rien */ }
    return { deg: [0, 2, 4, 5, 7, 9, 11], root: 0 }; // majeure par défaut
  }

  // ramener une note sur la gamme (même règle que TB.tonal.snap : plus proche, à égalité la plus grave)
  quantifier(midiNote) {
    const { deg, root } = this._echelle();
    const rel = midiNote - root, o = Math.floor(rel / 12), pc = rel - o * 12;
    let best = 0, bd = 99;
    for (const d of deg.concat([12])) for (const x of [d, d - 12]) {
      const dd = Math.abs(pc - x);
      if (dd < bd || (dd === bd && x < best)) { bd = dd; best = x; }
    }
    return root + o * 12 + best;
  }

  // degré de la note dans la gamme (index)
  _degre(note) {
    const { deg, root } = this._echelle();
    const pc = (((note - root) % 12) + 12) % 12;
    let idx = deg.indexOf(pc); if (idx < 0) idx = 0;
    return { idx, oct: Math.floor((note - root) / 12), deg, root };
  }

  // empiler des tierces diatoniques : triade = degrés +0/+2/+4, 7ème → +6, 9ème → +8…
  _empile(note, nbNotes) {
    const g = this._degre(note);
    const out = [];
    for (let k = 0; k < nbNotes; k++) {
      const d = g.deg[(g.idx + k * 2) % g.deg.length];
      const octaveShift = Math.floor((g.idx + k * 2) / g.deg.length);
      out.push(g.root + 12 * (g.oct + octaveShift) + d);
    }
    return out;
  }

  triade(note) { return this._empile(note, 3); }
  triadeRenversement(note, r) {
    const t = this.triade(note);
    for (let k = 0; k < (r | 0); k++) { t[0] += 12; t.sort((a, b) => a - b); }
    return t;
  }
  accord7(note) { return this._empile(note, 4); }
  accord9(note) { return this._empile(note, 5); }

  // ---------- ACCORD / STRUM : générer un accord au lieu d'une note ----------
  // notes d'un accord selon le type choisi (sans voicing ni timing)
  notesAccord(midiNote, accordType) {
    const noteQuantifiee = this.quantifier(midiNote);
    switch (accordType) {
      case '1er': return this.triade(noteQuantifiee);
      case '2ème': return this.triadeRenversement(noteQuantifiee, 1);
      case '7ème': return this.accord7(noteQuantifiee);
      case '9ème': return this.accord9(noteQuantifiee);
      case 'arpège': return this.triade(noteQuantifiee);
      case 'root':
      default: return [noteQuantifiee];
    }
  }

  genererAccord(midiNote, comportementAccord, accordType) {
    let evts = this.appliquerVoicing(this.notesAccord(midiNote, accordType), this.parametres.voicing);
    if (accordType === 'arpège') evts = evts.map((e, i) => ({ ...e, timing: i * 0.07 })); // effet arpège interne
    evts = this.applySwing(evts, this.parametres.swing);
    evts = this.applyHumanize(evts, this.parametres.humanize);
    return { notes: evts, duration: this.parametres.duree };
  }

  // ---------- STRUM : accord égrené, motif de coups et vitesse ----------
  // Même vocabulaire que le mapping des préréglages (ex. GUITARE-NYLON-02 → down-up / 8th).
  _strumDirections(pattern) {
    switch (pattern) {
      case 'up': return [-1];
      case 'down-up': return [1, -1];
      case 'up-down': return [-1, 1];
      case 'down-up-down': return [1, -1, 1];
      case 'up-down-up': return [-1, 1, -1];
      case 'down':
      default: return [1];
    }
  }

  // écart entre deux coups, en temps : 1/8 = un demi-temps, 1/16 = un quart, triolet = un tiers…
  _strumBeats(speed) {
    return { '8th': 0.5, '16th': 0.25, '8th-triplet': 1 / 3, '16th-triplet': 1 / 6, '32nd': 0.125 }[speed] || 0.5;
  }

  // le préréglage du son de la piste fournit les valeurs de départ du mode STRUM (s'il en a)
  _chargerStrum() {
    try {
      const i = (typeof ST !== 'undefined' && ST.sel != null) ? ST.sel : 0;
      const s = (this.comportementPreset(i) || {}).strum;
      if (!s) return;
      if (['down', 'up', 'down-up', 'up-down', 'down-up-down', 'up-down-up'].includes(s.pattern)) this.parametres.strum.pattern = s.pattern;
      if (['8th', '16th', '8th-triplet', '16th-triplet', '32nd'].includes(s.speed)) this.parametres.strum.speed = s.speed;
    } catch (e) { /* préréglage indisponible */ }
  }

  // STRUM : un appui = le motif de coups sur l'accord, chaque coup étalé de la corde la plus grave à la plus aiguë.
  genererStrum(midiNote, accordType) {
    // un STRUM est un accord : « root » et « arpège » jouent la triade
    const type = (!accordType || accordType === 'root' || accordType === 'arpège') ? '1er' : accordType;
    let base = this.appliquerVoicing(this.notesAccord(midiNote, type), this.parametres.voicing).map((e) => e.note);
    base = [...new Set(base)].sort((a, b) => a - b);
    const p = this.parametres.strum || {};
    const dirs = this._strumDirections(p.pattern);
    const bpm = (typeof TB !== 'undefined' && TB.S && +TB.S.bpm) || 120;
    const gap = (60 / bpm) * this._strumBeats(p.speed);          // secondes entre deux coups
    const spread = Math.max(0.006, Math.min(0.06, gap * 0.14));  // secondes entre deux notes d'un même coup
    const out = [];
    dirs.forEach((dir, s) => {
      const ordre = dir < 0 ? base.slice().reverse() : base;      // descendant : grave → aigu ; montant : l'inverse
      const swing = s % 2 === 1 ? (this.parametres.swing || 0) * 0.05 : 0;
      ordre.forEach((note, k) => {
        out.push({ note, timing: s * gap + swing + k * spread, velocity: dir < 0 ? 108 : 127 });
      });
    });
    const notes = this.applyHumanize(out, this.parametres.humanize);
    notes.sort((a, b) => (a.timing - b.timing) || (a.note - b.note));
    return { notes, duration: this.parametres.duree };
  }

  // ---------- TAMBOUR : figures percussives (roulement, flam, ghost, accent) ----------
  // Une seule méthode fabrique toutes les figures ; cfg = { roulement, flam, ghost, accent, spanFactor }.
  genererTambour(midiNote, cfg) {
    const p = Object.assign({}, this.parametres.tambour, cfg || {});
    const n = Math.max(1, Math.min(16, Math.round(+p.roulement) || 1));
    const flam = Math.max(0, Math.min(1, +p.flam || 0));
    const ghost = Math.max(0, Math.min(1, +p.ghost || 0));
    const accent = Math.max(0, Math.min(1, +p.accent || 0));
    const spanFactor = Math.max(0.25, Math.min(2.5, +p.spanFactor || 1));
    const span = Math.max(0.12, Math.min(1.4, 0.5 * (+this.parametres.duree || 1) * spanFactor));
    const step = span / n;
    const out = [];
    let t = 0;
    if (flam > 0) {
      out.push({ note: midiNote, timing: 0, velocity: Math.round(40 + 55 * flam) });
      t = 0.018 + 0.018 * flam;
    }
    for (let k = 0; k < n; k++) {
      const v = k === 0 ? 127 : Math.round(118 - 30 * accent);
      out.push({ note: midiNote, timing: t + k * step, velocity: v });
    }
    if (ghost > 0) {
      const nb = ghost > 0.6 ? 2 : 1;
      for (let k = 0; k < n; k++) for (let g = 1; g <= nb; g++) {
        out.push({ note: midiNote, timing: t + k * step + step * g / (nb + 1), velocity: Math.round(28 + 44 * ghost) });
      }
    }
    out.sort((a, b) => a.timing - b.timing);
    const notes = this.applyHumanize(this.applySwing(out, this.parametres.swing), this.parametres.humanize);
    return { notes, duration: 0 };
  }

  // ACCORD sur piste batterie : les six types deviennent six figures (voir l'info du panneau MODES DE JEU).
  genererAccordTambour(midiNote, accordType) {
    const spanFactor = { serré: 0.55, bloc: 1, ouvert: 1.45, spread: 1.9 }[this.parametres.voicing] || 1;
    const figures = {
      root: { roulement: 1, flam: 0, ghost: 0, accent: 0 },
      '1er': { roulement: 1, flam: 0.7, ghost: 0, accent: 0.6 },
      '2ème': { roulement: 2, flam: 0, ghost: 0, accent: 0.5 },
      '7ème': { roulement: 4, flam: 0, ghost: 0, accent: 0.6 },
      '9ème': { roulement: 8, flam: 0, ghost: 0, accent: 0.6 },
      'arpège': { roulement: 4, flam: 0.5, ghost: 0.6, accent: 0.6 }
    };
    return this.genererTambour(midiNote, Object.assign({ spanFactor }, figures[accordType] || figures.root));
  }

  // ÉVOLUTION sur piste batterie : la figure s'épaissit couche après couche (même logique d'accumulation).
  genererCoucheTambour(midiNote, layer) {
    const max = this.complexiteMax;
    let L = Math.max(1, Math.min(max, layer | 0));
    if (this.parametres.accumulation === 'remplace') { this.couches = []; L = 1; }
    else if (this.parametres.accumulation === 'fusion') L = Math.max(1, Math.ceil(L / 2));
    const figures = [
      { roulement: 1, flam: 0, ghost: 0, accent: 0.3 },
      { roulement: 1, flam: 0.7, ghost: 0, accent: 0.5 },
      { roulement: 2, flam: 0, ghost: 0.3, accent: 0.4 },
      { roulement: 4, flam: 0, ghost: 0, accent: 0.5 },
      { roulement: 4, flam: 0, ghost: 0.6, accent: 0.5 },
      { roulement: 8, flam: 0, ghost: 0.3, accent: 0.6 },
      { roulement: 8, flam: 0.7, ghost: 0, accent: 0.6 },
      { roulement: 8, flam: 0.7, ghost: 0.7, accent: 0.8 }
    ];
    const fig = this.genererTambour(midiNote, figures[Math.min(7, L - 1)]);
    this.couches.push([]);
    while (this.couches.length > max) this.couches.shift();
    this.parametres.evolutionLayer = this.couches.length;
    return fig;
  }

  // REMPLISSAGE : un roulement de 8 coups qui monte en intensité (bouton FILL du panneau TAMBOUR).
  genererFill(midiNote) {
    const fig = this.genererTambour(midiNote, { roulement: 8, flam: 0.5, ghost: 0.15, accent: 0.9, spanFactor: 1.7 });
    const n = fig.notes.length;
    fig.notes.forEach((e, k) => { e.velocity = Math.min(127, Math.round(e.velocity * (0.74 + 0.26 * k / Math.max(1, n - 1)))); });
    return fig;
  }

  // AUTO sur piste batterie : un motif d'accompagnement répété par l'horloge, propre au style.
  genererMotifTambour(midiNote, style) {
    const motifs = {
      orchestre: [[0, 0.86], [0.5, 0.78], [0.75, 0.84], [0.875, 0.92]],
      jazz: [[0, 0.9], [0.25, 0.62], [0.5, 0.86], [0.75, 0.7]],
      cinema: [[0, 1], [0.5, 0.92], [0.75, 0.82]],
      world: [[0, 0.9], [0.33, 0.74], [0.5, 0.86], [0.66, 0.78], [0.83, 0.7]]
    };
    const tab = motifs[style] || motifs.orchestre;
    let evts = tab.map(([timing, v]) => ({ note: midiNote, timing, velocity: Math.round(v * 127) }));
    evts = this.applySwing(evts, this.parametres.swing);
    evts = this.applyHumanize(evts, this.parametres.humanize);
    return { notes: evts, duration: 0 };
  }

  // ---------- AUTO : accompagnement basé sur le style ----------
  genererAccompagnement(midiNote, comportementAuto, style) {
    const g = this._degre(this.quantifier(midiNote));
    const res = { principale: [], cordes: [], vents: [], harpe: [], basse: [], drum: [], pad: [], percussion: [], rhythm: [], melody: [] };

    // rôle du clavier : la note choisie devient la racine de l'accord d'accompagnement
    const base = g.root + 12 * g.oct + g.deg[g.idx];
    const tri = this.triade(base);
    res.principale = this.appliquerVoicing(tri, this.parametres.voicing);

    if (style === 'orchestre') {
      res.cordes = this.appliquerVoicing(this.accord7(tri[0]), 'serré');                    // nappe de cordes
      res.vents = this.appliquerVoicing([tri[0] + 12, tri[2] + 12], 'bloc');                // vents en tierce haute
      res.harpe = this.arpegier(tri, 'montee').map((e, k) => ({ ...e, timing: e.timing + k * 0.06 }));
    } else if (style === 'jazz') {
      res.basse = this.genererWalkingBass(tri[0]);                                          // marche sur les degrés
      res.drum = [{ note: 42, timing: 0.0 }, { note: 46, timing: 0.25 }, { note: 42, timing: 0.5 }, { note: 46, timing: 0.75 }];
      res.principale = this.appliquerVoicing(this.accord7(tri[0]), 'ouvert');               // comping 7ème
    } else if (style === 'cinema') {
      res.pad = this.appliquerVoicing([tri[0] - 12, tri[0]], 'bloc');                        // nappe grave
      res.percussion = [{ note: 36, timing: 0 }, { note: 36, timing: 0.5 }, { note: 38, timing: 0.75 }];
    } else if (style === 'world') {
      res.rhythm = [{ note: 45, timing: 0 }, { note: 48, timing: 0.33 }, { note: 45, timing: 0.5 }, { note: 48, timing: 0.66 }, { note: 45, timing: 0.83 }];
      res.melody = this.arpegier(this.accord7(tri[0]), 'hasard');
    }
    return res;
  }

  genererWalkingBass(fondamentale) {
    const { deg, root } = this._echelle();
    const g = this._degre(fondamentale);
    const pas = [0, 2, 4, 5].map((k) => {
      const d = deg[(g.idx + k) % deg.length];
      return root + 12 * (g.oct - 2) + d;
    });
    return this.appliquerVoicing(pas, 'bloc').map((e, i) => ({ ...e, timing: i * 0.25 }));
  }

  arpegier(notes, forme) {
    let seq = notes.slice();
    if (forme === 'descente') seq.reverse();
    if (forme === 'hasard') seq.sort(() => Math.random() - 0.5);
    return seq.map((n, i) => ({ note: n, timing: i * 0.08, velocity: 110 }));
  }

  // ---------- ÉVOLUTION : chaque appui ajoute une couche ----------
  get complexiteMax() {
    return { simple: 2, modere: 4, riche: 6, maxi: 8 }[this.parametres.complexite] || 4;
  }

  genererCouche(midiNote, comportementEvolution, layer) {
    const noteQuantifiee = this.quantifier(midiNote);
    let notes;
    switch (layer) {
      case 1: notes = [noteQuantifiee]; break;
      case 2: notes = [noteQuantifiee, this._empile(noteQuantifiee, 2)[1]]; break;
      case 3: notes = this.triade(noteQuantifiee); break;
      case 4: notes = this.accord7(noteQuantifiee); break;
      case 5: notes = this.arpegier(this.triade(noteQuantifiee), 'hasard').map((e) => e.note); break;
      case 6: notes = this.arpegier(this.accord7(noteQuantifiee), 'hasard').map((e) => e.note); break;
      case 7: notes = this.accord9(noteQuantifiee); break;
      case 8: notes = this._empile(noteQuantifiee, 7); break; // ≈ 13ème
      default: notes = [noteQuantifiee];
    }
    // accumulation : cumul = on garde tout ; remplace = une seule couche ; fusion = couches mélangées allégées
    const uniq = [...new Set(notes)];
    if (this.parametres.accumulation === 'remplace') this.couches = [uniq];
    else if (this.parametres.accumulation === 'fusion' && this.couches.length) {
      const last = this.couches[this.couches.length - 1];
      this.couches.push([...new Set(last.concat(uniq))].filter((_, k) => k % 2 === 0 || uniq.includes(_)));
    } else this.couches.push(uniq);
    while (this.couches.length > this.complexiteMax) this.couches.shift();
    this.parametres.evolutionLayer = this.couches.length;
    return { notes: uniq, velocity: Math.round(100 + Math.random() * 55) };
  }

  evolutionLayerReset() {
    this.couches = [];
    this.parametres.evolutionLayer = 0;
  }

  // ---------- transformations rythmiques / dynamiques ----------
  appliquerVoicing(notes, voicing) {
    switch (voicing) {
      case 'ouvert': return notes.map((n, i) => ({ note: n + (i * 12), timing: i * 0.05, velocity: 127 }));
      case 'serré': return notes.map((n, i) => ({ note: n + i, timing: i * 0.02, velocity: 127 }));
      case 'spread': return notes.map((n, i) => ({ note: n + (i * 7), timing: i * 0.03, velocity: 127 }));
      case 'bloc':
      default: return notes.map((n) => ({ note: n, timing: 0, velocity: 127 }));
    }
  }

  applySwing(evs, swingAmount) {
    return evs.map((e, i) => ({ ...e, timing: (e.timing || 0) + (i % 2 === 1 ? swingAmount * 0.05 : 0) }));
  }

  applyHumanize(evs, amount) {
    return evs.map((e) => ({ ...e, velocity: Math.round(Math.min(127, (e.velocity || 127) * (0.85 + Math.random() * 0.3 * amount))) }));
  }

  // ---------- comportement du preset actif (sans toucher aux sélecteurs T1-T8) ----------
  comportementPreset(i) {
    const cles = [];
    try {
      const nom = (typeof TB !== 'undefined' && TB.NAMES && TB.NAMES[i]) || '';
      const kv = TB.S.kit.v[i], patch = kv && (kv.patch || kv.preset || kv.nom);
      cles.push(patch, 'T' + (i + 1) + '-' + String(nom).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
      const al = smartAliases(); if (patch && al[patch]) cles.push(al[patch]);
    } catch (e) { /* rien */ }
    for (const c of cles) if (c && TB_SMART_BEHAVIOR[c]) return TB_SMART_BEHAVIOR[c];
    return {};
  }

  // ---------- horloge AUTO : rejoue l'accompagnement tant qu'AUTO est actif ----------
  _autoStart() {
    // ne démarre que si le mode AUTO est actif ET qu'au moins une touche est tenue.
    if (this.mode !== 'auto' || !this.autoHeld.size || this.autoTimer) return;
    const self = this;
    const bpmNow = () => (typeof TB !== 'undefined' && TB.S && TB.S.bpm) ? (+TB.S.bpm || 120) : 120;
    const period = () => Math.max(60, (60000 / bpmNow()) * 2); // deux temps, relu à chaque battement
    const tick = () => {
      self.autoTimer = null;
      if (self.mode !== 'auto' || !self.autoHeld.size) return;
      if (typeof self.onAutoTick === 'function') self.onAutoTick(self.autoTick++);
      if (self.mode !== 'auto' || !self.autoHeld.size || self.autoTimer) return;
      self.autoTimer = setTimeout(tick, period());
    };
    this.autoTimer = setTimeout(tick, period());
  }
  _autoStop() { if (this.autoTimer) { clearTimeout(this.autoTimer); this.autoTimer = null; } this.autoTick = 0; }
}

const SMART = new SmartModeEngine();

// Export navigateur + Node : les générateurs de presets/motifs sont dans smartGenerateurs.js.
if (typeof self !== 'undefined') self.SMART = SMART;
if (typeof module !== 'undefined' && module.exports) {
  try {
    require('./smartGenerateurs.js')(SmartModeEngine, { INSTRUMENT_ROUTING, TB_SMART_BEHAVIOR });
  } catch (e) { /* générateurs absents : le moteur de base reste utilisable */ }
  module.exports = SMART;
}
