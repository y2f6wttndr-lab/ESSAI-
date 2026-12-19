/* TAMBOUR·5 — schéma partagé des paramètres de génération.
 * Chargé avant moteur/aleatoire.js et avant l'interface : le moteur et l'UI
 * lisent les mêmes plages. Contient aussi le RNG seedé de la génération, les
 * contrôles de qualité (R1/R2), les ancres (R3) et le journal des replis (R4).
 */
const TB_RNG = (() => {
  'use strict';
  let etat = 0;
  try {
    const c = (typeof crypto !== 'undefined' && crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint32Array(1))[0] : null;
    const t = ((Date.now() ^ ((typeof performance !== 'undefined' ? performance.now() : 0) * 1000)) >>> 0);
    etat = (c != null ? c : t) || 0x9e3779b9;
  } catch (e) { etat = 0x9e3779b9; }
  function graine(x) {
    const n = Number(x);
    etat = (Number.isFinite(n) ? n : Date.now()) >>> 0;
    return etat;
  }
  function random() {
    etat = (etat + 0x6D2B79F5) | 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return { graine, random, get etat() { return etat; } };
})();

const PARAM_SCHEMA = (() => {
  'use strict';
  const N = (d) => ({ min: 0, max: 1, u: 'normalisé', defaut: d });
  const B = (d) => ({ min: -1, max: 1, u: 'lin', defaut: d });
  const D = (min, max, u, d) => ({ min, max, u, defaut: d });
  const I = (min, max, d) => ({ min, max, u: 'ent', defaut: d, int: true });
  const T = () => ({ type: 'texte' });
  const L = () => ({ type: 'liste' });

  const COMMUN = {
    gain: D(0, 2, 'lin', 1), tune: D(-48, 48, 'demi-tons', 0), pan: B(0), img: N(1), vel: N(.8),
    atk: D(0, 4, 's', .005), dec: D(.001, 8, 's', .3), sus: N(1), rel: D(.001, 8, 's', .3),
    envDest: I(0, 3, 0), envAmt: B(0), a2: D(0, 4, 's', .01), d2: D(.001, 8, 's', .4), s2: N(0), r2: D(.001, 8, 's', .3),
    lfoRate: D(.01, 50, 'Hz', 5), lfoWave: I(0, 7, 0), lfoMode: I(0, 1, 0), lfoFade: D(0, 8, 's', 0),
    lfoDest: I(0, 8, 0), lfoDepth: N(0), lfoPhase: N(0),
    ftype: I(0, 7, 0), cut: D(20, 20000, 'Hz', 18000), res: N(0), keytrk: N(0),
    vmode: I(0, 3, 0), poly: I(1, 32, 8), glide: D(0, 2, 's', 0), prio: I(0, 2, 0), uniN: I(1, 16, 4), uniDet: D(0, 60, 'cents', 12),
    mods: L()
  };
  const OPS = {
    ratio: D(.25, 16, 'lin', 1), fix: I(0, 1, 0), fhz: D(20, 8000, 'Hz', 440), det: D(-25, 25, 'cents', 0),
    lvl: N(.8), a: D(0, 8, 's', .002), d: D(.001, 8, 's', .5), s: N(.5), r: D(.001, 8, 's', .3),
    fb: N(0), vel: N(.3), wave: I(0, 4, 0)
  };

  const DRUM = {
    tune: N(.5), decay: N(.4), p1: N(.5), p2: N(.5), click: N(0), punch: N(0), pcurve: N(.5), sat: N(0),
    noise: N(0), ndec: N(.3), ncol: N(.6), crush: N(0), var: N(0), cutoff: N(1), drive: N(0), send: N(0),
    level: D(0, 2, 'lin', .8), velb: N(0), pan: B(0), nt: D(-48, 48, 'demi-tons', 0), q: I(0, 1, 0)
  };
  const VOIX = Object.assign({}, COMMUN, {
    vowel: N(.45), vowel2: N(.1), talk: N(0), shift: B(0), buzz: N(.5), breath: N(.1), reso: N(.5), rand: N(.2),
    lang: I(0, 4, 0), lyric: I(0, 8, 0), text: T(), cons: N(.5), pos: I(0, 127, 0), artic: N(.7), loop: I(0, 1, 0), theme: I(0, 16, 0)
  });
  const ANIMAL = Object.assign({}, COMMUN, {
    mode: I(0, 4, 0), press: N(.7), chaos: N(.1), size: D(-48, 48, 'demi-tons', 0), sweep: B(0),
    rate: D(.01, 80, 'Hz', 4), group: I(0, 32, 0), temp: D(0, 45, '°C', 22), touch: N(0), couple: N(0), cap: N(.25),
    hyst: B(.35), fm: D(0, 100, '%', 20), cgroup: N(0), click: N(1), q: N(.7), detune: N(.1), buzz: N(.5),
    drift: N(.3), dopplr: N(.3), mouth: N(.5), rough: N(.1), air: N(.2)
  });
  const NAPPE = Object.assign({}, COMMUN, {
    eng: I(0, 3, 0), chord: I(0, 15, 3), inv: I(0, 3, 0), spread: N(0), uni: I(1, 16, 5), det: D(0, 60, 'cents', 16),
    width: N(.85), sub: N(0), mid: N(.2), tex: N(.4), evo: N(.3), evoAmt: N(.4), fbreath: N(.25), chorus: N(.3)
  });
  const FM = Object.assign({}, COMMUN, {
    alg: I(0, 7, 0), bright: D(.4, 1.8, 'lin', 1), ks: N(.3), ops: { type: 'liste', ops: OPS }
  });
  const ACIDE = Object.assign({}, COMMUN, {
    wave: I(0, 1, 0), acut: N(.3), ares: N(.72), envm: N(.55), adec: N(.38), acc: N(.65), dist: N(.18), glide: D(0, .3, 's', .06)
  });
  const BASSLINE = Object.assign({}, COMMUN, {
    wave: I(0, 1, 0), acut: N(.45), ares: N(.6), envm: N(.5), adec: N(.38), pulse_width: N(.5), acc: N(.5), dist: N(.18), glide: D(0, .3, 's', .06)
  });
  const ACOUSTIQUE = Object.assign({}, COMMUN, {
    inst: I(0, 10, 0), bright: N(.5), weight: N(.5), noise: N(.4), artic: N(.5), det: N(.35), dyn: N(.5)
  });
  const SAMPLE = Object.assign({}, COMMUN, {
    bank: T(), smp: I(0, 1000000, 0), map: I(0, 1000000, 0), tranches: I(0, 1, 0), smode: I(0, 1, 0), slices: I(2, 64, 16), slice: I(0, 63, 0), mode: I(0, 3, 0), start: N(0), end: N(1), rev: I(0, 1, 0),
    sliceParams: L()   // [TRANCHE] réglages propres à chaque tranche (tableau clairsemé, voir module-echantillons.js)
  });
  const TTS = Object.assign({}, COMMUN, {
    phrase: I(0, 100, 1), text: T(), lang: I(0, 3, 0), buzz: N(.8), breath: N(.15), formant_q: N(.6), decay: N(.4),
    cons: N(.6), dist: N(.15), vshift: B(0), pros: N(.55)
  });

  return {
    drum: DRUM, voix: VOIX, animal: ANIMAL, nappe: NAPPE, fm: FM,
    acid: ACIDE, bassline: BASSLINE, acoustique: ACOUSTIQUE, sample: SAMPLE, tts: TTS,
    module: COMMUN
  };
})();

const TB_SOUND = (() => {
  'use strict';
  const HARMONIQUES = 4;
  const ANCRES = {
    drum: { 'p.tune': .16, 'p.p1': .12, 'p.p2': .12, 'p.pcurve': .12 },
    voix: { root: 2, 'p.tune': 2, 'p.vowel': .12, 'p.reso': .12 },
    animal: { root: 2, mode: 0, 'p.size': 3 },
    nappe: { root: 2, 'p.eng': 0, 'p.chord': 2 },
    fm: { root: 2, 'p.alg': 0, 'p.bright': .15 },
    acid: { root: 2, 'p.wave': 0, 'p.acut': .12, 'p.envm': .12 },
    bassline: { root: 2, 'p.wave': 0, 'p.acut': .12, 'p.envm': .12 },
    acoustique: { root: 2, 'p.inst': 0, 'p.bright': .12, 'p.weight': .12 },
    sample: { root: 2, 'p.tune': 2, 'p.start': .05, 'p.end': .05 },
    tts: { root: 2, 'p.vshift': .12, 'p.buzz': .1 },
    module: { root: 2, 'p.tune': 2 }
  };
  let memoire = new WeakMap();
  const stats = { tirages: 0, essais: 0, rejets: 0, ancrages: 0, echecs: 0, replis: 0, candidatsValides: 0, selectionsSeuil: 0, selectionsMaxMin: 0 };
  const raisonsRejets = {};

  function schema(famille) { return PARAM_SCHEMA[famille] || PARAM_SCHEMA.module; }
  function exact(famille) { return Object.prototype.hasOwnProperty.call(PARAM_SCHEMA, famille); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function lire(kv, chemin) {
    if (chemin === 'root') return kv.root;
    if (chemin.startsWith('p.')) return kv.p ? kv.p[chemin.slice(2)] : undefined;
    return kv[chemin];
  }
  function ecrire(kv, chemin, v) {
    if (chemin === 'root') { kv.root = v; return; }
    if (chemin.startsWith('p.')) { if (kv.p) kv.p[chemin.slice(2)] = v; return; }
    kv[chemin] = v;
  }
  function entierChamp(famille, chemin) {
    if (chemin === 'root') return true;
    if (!chemin.startsWith('p.')) return false;
    const d = schema(famille)[chemin.slice(2)];
    return !!(d && d.int);
  }
  function journaliser(zone, ...details) {
    if (typeof journal !== 'undefined' && journal.grave) journal.grave(zone, ...details);
    else if (typeof console !== 'undefined' && console.error) console.error('[TAMBOUR:' + zone + ']', ...details);
  }

  function validerParams(famille, kv, options) {
    options = options || {};
    const raisons = [], sch = schema(famille), p = kv && kv.p;
    if (!p || typeof p !== 'object') return { ok: false, raisons: ['paramètres absents'] };
    for (const nom in sch) {
      if (!(nom in p)) continue;
      const v = p[nom], d = sch[nom];
      if (d.type === 'texte') { if (typeof v !== 'string') raisons.push(nom + ' : texte attendu'); continue; }
      if (d.type === 'liste') {
        if (!Array.isArray(v)) { raisons.push(nom + ' : liste attendue'); continue; }
        if (d.ops) for (let i = 0; i < v.length; i++) {
          const o = v[i]; if (!o || typeof o !== 'object') { raisons.push(nom + '[' + i + '] invalide'); continue; }
          for (const k in d.ops) if (k in o) {
            const x = o[k], q = d.ops[k];
            if (typeof x !== 'number' || !Number.isFinite(x) || x < q.min || x > q.max) raisons.push(nom + '[' + i + '].' + k + ' hors plage');
            else if (q.int && !Number.isInteger(x)) raisons.push(nom + '[' + i + '].' + k + ' non entier');
          }
        }
        continue;
      }
      if (typeof v !== 'number' || !Number.isFinite(v)) { raisons.push(nom + ' non fini'); continue; }
      if (v < d.min || v > d.max) raisons.push(nom + ' hors plage');
      if (d.int && !Number.isInteger(v)) raisons.push(nom + ' non entier');
    }
    if (kv.root != null && (!Number.isFinite(kv.root) || kv.root < 0 || kv.root > 127)) raisons.push('root hors plage');
    if (famille === 'drum') {
      if (p.decay < .02) raisons.push('decay inaudible');
      if (p.level != null && p.level <= .0001) raisons.push('niveau inaudible');
    } else {
      if ((p.atk || 0) + (p.dec || 0) + (p.rel || 0) < .003) raisons.push('enveloppe trop courte');
      if (p.gain != null && p.gain <= .0001) raisons.push('gain inaudible');
      if (p.dec < .04 && p.rel != null && p.rel > Math.max(.04, p.dec * 4)) raisons.push('decay court avec release long');
      if (Array.isArray(p.ops) && !p.ops.some((o) => o && o.lvl > .0001)) raisons.push('opérateurs muets');
      if ((famille === 'voix' || famille === 'tts') && ((p.buzz || 0) + (p.breath || 0) <= .001)) raisons.push('source vocale muette');
      if (famille === 'sample' && p.start != null && p.end != null && p.end <= p.start) raisons.push('boucle sans longueur');
    }
    const sr = options.sr || 48000;
    let f0 = typeof options.frequence === 'function' ? options.frequence(kv) : options.frequence;
    if (f0 == null && famille !== 'drum' && kv.root != null) f0 = 440 * Math.pow(2, ((kv.root | 0) + (p.tune || 0) - 69) / 12);
    if (f0 != null) {
      if (!Number.isFinite(f0) || f0 <= 0) raisons.push('fréquence invalide');
      else if (f0 * (options.harmoniques || HARMONIQUES) >= .45 * sr) raisons.push('marge de Nyquist insuffisante');
      if (famille !== 'drum' && p.cut != null && p.cut < f0 * .5) raisons.push('filtre sous le fondamental');
    }
    return { ok: raisons.length === 0, raisons };
  }

  function ancrerParams(kv, famille) {
    const memo = memoire.get(kv), style = kv.style || '', table = ANCRES[famille] || ANCRES.module;
    if (!memo || memo.famille !== famille || memo.style !== style || !table) return 0;
    let n = 0;
    for (const chemin in table) {
      const avant = lire(kv, chemin), precedent = memo.valeurs[chemin];
      if (!Number.isFinite(precedent) || !Number.isFinite(avant)) continue;
      let v = Math.max(precedent - table[chemin], Math.min(precedent + table[chemin], avant));
      if (entierChamp(famille, chemin)) v = Math.round(v);
      if (v !== avant) { ecrire(kv, chemin, v); n++; }
    }
    return n;
  }
  function memoriser(kv, famille) {
    const table = ANCRES[famille] || ANCRES.module, valeurs = {};
    for (const chemin in table) {
      const v = lire(kv, chemin);
      if (Number.isFinite(v)) valeurs[chemin] = v;
    }
    memoire.set(kv, { famille, style: kv.style || '', valeurs });
  }
  function oublier(kv) { memoire.delete(kv); }
  function restaurer(kv, snap) {
    for (const k of Object.keys(kv)) delete kv[k];
    Object.assign(kv, snap);
  }

  function tenter(famille, kv, options, brut) {
    stats.tirages++;
    let raisons = [];
    const rep = (typeof TB_REPETITION !== 'undefined') ? TB_REPETITION : ((typeof globalThis !== 'undefined' && globalThis.TB_REPETITION) || null);
    const util = !!(rep && options && options.contexte != null);
    let meilleur = null;
    for (let essai = 0; essai < 8; essai++) {
      stats.essais++;
      try { brut(); }
      catch (e) {
        stats.rejets++;
        raisons = ['exception : ' + ((e && e.message) || e)];
        raisonsRejets[raisons[0]] = (raisonsRejets[raisons[0]] || 0) + 1;
        continue;
      }
      const v = validerParams(famille, kv, options);
      if (!v.ok) {
        stats.rejets++; raisons = v.raisons;
        for (const r of v.raisons) raisonsRejets[r] = (raisonsRejets[r] || 0) + 1;
        continue;
      }
      const avant = { p: clone(kv.p), root: kv.root };
      let ancrage = ancrerParams(kv, famille);
      if (ancrage && !validerParams(famille, kv, options).ok) {
        kv.p = avant.p; kv.root = avant.root;
        ancrage = 0;
      }
      if (!util) {
        if (ancrage) stats.ancrages++;
        memoriser(kv, famille);
        return { ok: true, essais: essai + 1, ancrage, raisons: [] };
      }
      const fp = rep.empreinte(famille, kv);
      const dist = rep.distance(famille, options.contexte, fp);
      stats.candidatsValides++;
      if (dist >= rep.seuil) {
        stats.selectionsSeuil++;
        if (ancrage) stats.ancrages++;
        memoriser(kv, famille);
        rep.retenir(famille, options.contexte, fp);
        return { ok: true, essais: essai + 1, ancrage, raisons: [] };
      }
      if (!meilleur || dist > meilleur.dist) meilleur = { snap: clone(kv), fp, ancrage, dist };
    }
    if (!meilleur) {
      stats.echecs++; stats.replis++;
      return { ok: false, essais: 8, ancrage: 0, raisons };
    }
    restaurer(kv, meilleur.snap);
    stats.selectionsMaxMin++;
    if (meilleur.ancrage) stats.ancrages++;
    memoriser(kv, famille);
    rep.retenir(famille, options.contexte, meilleur.fp);
    return { ok: true, essais: 8, ancrage: meilleur.ancrage, raisons: [] };
  }

  function champsInconnus(famille, kv) {
    const sch = schema(famille), p = (kv && kv.p) || {};
    return Object.keys(p).filter((k) => !(k in sch));
  }
  function champsOpsInconnus(kv) {
    const ops = kv && kv.p && kv.p.ops, ref = PARAM_SCHEMA.fm.ops.ops, vus = new Set();
    if (!Array.isArray(ops)) return [];
    for (const o of ops) for (const k of Object.keys(o || {})) if (!(k in ref)) vus.add(k);
    return [...vus];
  }
  function remiseAZero() {
    for (const k in stats) stats[k] = 0;
    for (const k in raisonsRejets) delete raisonsRejets[k];
    memoire = new WeakMap();
  }

  return {
    schema, exact, validerParams, tenter, ancrer: ancrerParams, oublier, memoriser, champsInconnus, champsOpsInconnus, journaliser,
    stats, raisonsRejets, remiseAZero, HARMONIQUES, ANCRES
  };
})();

if (typeof globalThis !== 'undefined') {
  globalThis.TB_RNG = TB_RNG; globalThis.PARAM_SCHEMA = PARAM_SCHEMA; globalThis.TB_SOUND = TB_SOUND;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { TB_RNG, PARAM_SCHEMA, TB_SOUND };
