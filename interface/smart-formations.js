/* TAMBOUR·5 — interface · formations intelligentes (ÉDITION › SONS › STYLES INTELLIGENTS).
 * Une formation associe un TYPE de piste, un preset généré et un mode intelligent (accord, strum,
 * auto, évolution, tambour). « SON DANS LE STYLE » appelle SMART.genererPourInstrument(), applique
 * le preset à la piste, active le mode et auditionne le motif généré. L'option SURPRISE tire une
 * formation au hasard pour combiner tous les outils de TAMBOUR (sons, modes, anti-répétition).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const SMARTFORM = (() => {
  'use strict';
  const ROUTES = (typeof INSTRUMENT_ROUTING !== 'undefined') ? INSTRUMENT_ROUTING : {};

  const liste = () => (typeof TB_SMART_FORMATIONS !== 'undefined' && Array.isArray(TB_SMART_FORMATIONS))
    ? TB_SMART_FORMATIONS : [];
  const etiquette = (id) => {
    const f = liste().find((x) => x.id === id);
    return f ? f.n : id;
  };
  const est = (id) => liste().some((f) => f.id === id);

  // [BUNDLE] une formation n'est proposée que si le moteur de la piste peut prendre son type (liste blanche du rôle).
  // Hors rôle du bundle, le moteur garde sa règle historique : batterie seulement sur T1–T4.
  function estPossible(i, id) {
    if (id === 'SURPRISE') return true;
    const route = ROUTES[id];
    if (!route) return false;
    const kv = (typeof ETAT !== 'undefined' && ETAT.kit && ETAT.kit.v) ? ETAT.kit.v[i] : null;
    if (!route.type || !kv || kv.type === route.type) return true;
    return typeof TB !== 'undefined' && typeof TB.types === 'function'
      ? TB.types(i).some((t) => t.id === route.type)
      : (route.type !== 'drum' || i < 4);
  }

  // SURPRISE : une formation possible est tirée au hasard à chaque appui
  function tirer(id, i) {
    if (id !== 'SURPRISE') return id;
    const L = liste().filter((f) => f.id !== 'SURPRISE' && estPossible(i, f.id));
    return L.length ? L[Math.floor(Math.random() * L.length)].id : 'PIANO-ACCORD';
  }

  // applique le preset généré : preset nommé du moteur quand il existe, sinon copie complète du voice
  function appliquerPreset(i, r) {
    if (typeof TB === 'undefined' || !r || !r.preset) return false;
    const g = r.preset;
    const famille = r.famille;
    const kv = ETAT.kit.v[i];

    // presets fixes : le moteur remet le son à neuf avec ses valeurs par défaut
    if (famille === 'fm' || famille === 'nappe') {
      const L = (TB.preset && TB.preset.list) ? TB.preset.list(famille) : [];
      if (g.nom && L.includes(g.nom) && TB.preset.module) return !!TB.preset.module(i, g.nom);
    } else if (famille === 'voix') {
      const L = (TB.preset && TB.preset.list) ? TB.preset.list('voix') : [];
      if (g.nom && L.includes(g.nom) && TB.preset.voix) return !!TB.preset.voix(i, g.nom);
    } else if (famille === 'animal') {
      const L = (TB.preset && TB.preset.list) ? TB.preset.list('animal') : [];
      if (g.nom && L.includes(g.nom) && TB.preset.animal) return !!TB.preset.animal(i, g.nom);
    }

    if (!TB.voice || typeof TB.voice.get !== 'function' || typeof TB.voice.set !== 'function') return false;
    const nk = TB.voice.get(i);
    if (!nk) return false;

    if (famille === 'drum') {
      if (kv.type !== 'drum') return false;
      // garder le mix courant (drive / send / level), genDrum part de 0
      const garde = { drive: nk.p.drive, send: nk.p.send, level: nk.p.level };
      nk.p = Object.assign({}, nk.p, g.p || {});
      if (garde.drive != null) nk.p.drive = garde.drive;
      if (garde.send != null) nk.p.send = garde.send;
      if (garde.level != null) nk.p.level = garde.level;
      if (g.algo != null) nk.algo = g.algo;
      if (g.mode != null) nk.mode = g.mode;
      if (g.filt != null) nk.filt = g.filt;
      nk.style = g.style || '';
      nk.char = g.char || '';
      nk.preset = '';
      return !!TB.voice.set(i, nk);
    }
    if (kv.type === 'drum') return false;
    nk.p = Object.assign({}, nk.p, g.p || {});
    // le module 303 attend acut/ares : les alias cut/res du catalogue ne doivent pas doubler
    if (famille === 'acid') { delete nk.p.cut; delete nk.p.res; }
    if (g.root != null) nk.root = g.root;
    nk.style = g.style || '';
    nk.preset = '';
    return !!TB.voice.set(i, nk);
  }

  // audition du motif généré : le son et le motif sont entendus ensemble
  function jouerMotif(i, r) {
    if (typeof TB === 'undefined' || !TB.ctx || !r || !r.motif) return;
    const bpm = (typeof ETAT !== 'undefined' && ETAT.transport && ETAT.transport.bpm)
      || (TB.S && TB.S.bpm) || 120;
    const secBeat = 60 / bpm;
    const batterie = ETAT.kit.v[i].type === 'drum';
    const jouer = (note, vel, delai) => {
      const d = Math.max(0, Number(delai) || 0);
      const v = Math.max(0.05, Math.min(1.2, vel));
      setTimeout(() => {
        try {
          if (batterie) TB.hit(i, v, Math.round((note == null ? 60 : note) - 60));
          else {
            const n = Math.max(0, Math.min(127, Math.round(note)));
            TB.noteOn(i, n, v);
            setTimeout(() => { try { TB.noteOff(i, n); } catch (e) { /* rien */ } }, 520);
          }
        } catch (e) { /* moteur pas prêt */ }
      }, d * 1000);
    };
    const motif = r.motif;

    // pattern batterie multi-pistes : on joue la piste du preset généré, sur deux mesures
    if (Array.isArray(motif.tracks) && motif.tracks.length) {
      const style = r.preset && r.preset.style;
      const tr = motif.tracks.find((x) => x.preset === style) || motif.tracks[0];
      if (!tr || !Array.isArray(tr.events)) return;
      for (let m = 0; m < 2; m++) {
        for (const e of tr.events) {
          const delai = ((Number(e.timing) || 0) + m) * 4 * secBeat;   // 1.0 = une mesure 4/4
          jouer(e.note, (e.velocity == null ? 110 : e.velocity) / 127, delai);
        }
      }
      return;
    }

    // accompagnement AUTO : rôles demandés par la formation (sinon principale)
    if (motif.type === 'auto' || Array.isArray(motif.principale) || Array.isArray(motif.cordes)
      || Array.isArray(motif.basse)) {
      const roles = (r.cfg && Array.isArray(r.cfg.audition) && r.cfg.audition.length)
        ? r.cfg.audition : ['principale'];
      for (const role of roles) {
        const evts = motif[role];
        if (!Array.isArray(evts)) continue;
        for (const e of evts) {
          if (!e || e.note == null) continue;
          jouer(e.note, (e.velocity == null ? 110 : e.velocity) / 127, Number(e.timing) || 0);
        }
      }
      return;
    }

    // accord, strum, évolution, note, figure tambour : timings déjà en secondes
    if (Array.isArray(motif.notes)) {
      for (const e of motif.notes) {
        if (!e || e.note == null) continue;
        jouer(e.note, (e.velocity == null ? 110 : e.velocity) / 127, Number(e.timing) || 0);
      }
    }
  }

  /**
   * Génère et applique une formation sur une piste : type, preset, mode intelligent et audition.
   * @returns {object|null} résultat de SMART.genererPourInstrument(), enrichi de formation / formationLabel
   */
  function genererPourPiste(i, idDemande) {
    if (typeof SMART === 'undefined' || typeof SMART.genererPourInstrument !== 'function') return null;
    if (typeof ETAT === 'undefined' || !ETAT.kit || !ETAT.kit.v || !ETAT.kit.v[i]) return null;
    const id = tirer(idDemande, i);
    const route = ROUTES[id];
    if (!route) return null;

    const cible = route.type || ETAT.kit.v[i].type;
    if (ETAT.kit.v[i].type !== cible) {
      if (typeof TB.setType !== 'function' || !TB.setType(i, cible)) return null;
      if (typeof UI !== 'undefined' && UI.kitRev != null) UI.kitRev++;
    }

    const r = SMART.genererPourInstrument(id, null, {});
    if (!r) return null;
    const applique = appliquerPreset(i, r);
    if (!applique) return r;

    // le mode et les réglages de la formation deviennent ceux du clavier intelligent
    try {
      SMART.setMode(route.motifDefaut || 'note');
      const c = route.cfg || {};
      if (c.role != null) SMART.parametres.role = c.role;
      if (c.styleAuto != null) SMART.parametres.style = c.styleAuto;
      if (c.accordType != null) SMART.parametres.accordType = c.accordType;
      if (c.strum) Object.assign(SMART.parametres.strum, c.strum);
    } catch (e) { /* le motif reste jouable */ }
    if (typeof CTRL !== 'undefined' && typeof CTRL.emit === 'function') CTRL.emit('state', 'modes');

    try { jouerMotif(i, r); } catch (e) { /* rien */ }
    r.formation = id;
    r.formationLabel = route.label || id;
    return r;
  }

  return { liste, est, etiquette, estPossible, tirer, appliquerPreset, jouerMotif, genererPourPiste };
})();
if (typeof globalThis !== 'undefined') globalThis.SMARTFORM = SMARTFORM;
if (typeof module !== 'undefined' && module.exports) module.exports = SMARTFORM;
