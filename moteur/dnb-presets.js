/* TAMBOUR·5 — GÉNÉRATEUR DE PRESETS DE BASSE DRUM & BASS (cahier des charges DnB, adapté au dépôt).
 *
 * Le cahier des charges demandait un générateur JSON externe. Ici, tout est ramené aux deux moteurs
 * de basse réellement disponibles dans TAMBOUR·5 :
 *   • MOTEUR FM      (piste synthe, kv.type = 'fm')    : photo complète { alg, ops[4], filtre, enveloppes, LFO }
 *     — rendue par FMALG/FM dans moteur/synthe-worklet.js (4 opérateurs, 8 algorithmes, feedback, ratios).
 *   • MOTEUR BASSLINE (module, kv.type = 'bassline')   : réglages du module (wave, acut, ares, envm, adec,
 *     pulse_width, acc, dist, glide + enveloppe/LFO communs) — rendus par dsp() dans moteur/modules/module-bassline.js.
 *
 * Correspondances couche → paramètre réel (le « layering » du cahier des charges vit dans ces deux moteurs) :
 *   LAYER 1 SUB        → FM : op 2 en rapport .5, onde sine (wave:0), fb:0, niveau bas · bassline : wave SINE + cutoff bas
 *   LAYER 2 MID/CHAR   → FM : op 1/3 avec ratios 1..9, ondes dures (wave 1–3), feedback (fb) = saturation · bassline : PWM + dist
 *   LAYER 3 ANIMATION  → FM : lfoDest:2 (CUT) + envDest:0 (cutoff) · bassline : envm/adec + lfoDest:2
 *   UNISON/DÉTUNE      → FM : vmode:3 + uniN/uniDet (reese ≈ ±5–20 cents) · det par opérateur (±5–20 cents)
 *   DISTORSION         → FM : fb + bright + res de filtre · bassline : dist (+ drive de mix)
 *
 * Sortie : comme FPRE/NPRE (règle du dépôt), chaque preset est une PHOTO COMPLÈTE + son style :
 *   { n:'nom créatif', engine:'fm'|'bassline', subGenre:'liquid|neurofunk|jump-up|hybrid', root:36,
 *     p:{…réglages valides pour le moteur…}, style:'clé FSTY ou module.styles',
 *     meta:{ bpmRange:'160–180', difficulty:'beginner|intermediate|advanced', seed } }
 * Les plages de tirage vivent dans CONFIG ci-dessous (fichier de config intégré, pas de valeurs en dur ailleurs).
 * Reproductibilité : TB_RNG.graine(seed) avant le lot ; un sous-ensemble stable est aussi figé dans PRESETS_MANUELS
 * (importable tel quel dans STY.FPRE / module-bassline.presets si on veut des presets fixes).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function () {
'use strict';
if (typeof self !== 'undefined' && typeof self.TB_RNG === 'undefined' && typeof TB_RNG !== 'undefined') self.TB_RNG = TB_RNG;

/* ---------------- CONFIG : ranges du tirage (le « fichier de config » du cahier des charges) ---------------- */
const CONFIG = {
  bpmRange: '160–180', bpmTypique: 174,
  // proportions des sous-genres (20 % neuro, 40 % liquid/reese, 20 % jump-up, 20 % sub hybride)
  genres: [['neurofunk', .2], ['liquid', .4], ['jump-up', .2], ['hybride', .2]],
  // note racine de la basse : F0–G#1 ≈ 40–80 Hz (cahier des charges § LAYER 1)
  roots: [29, 30, 31, 32, 33, 34],           // F1–A#1 ; F0/G0 = [24, 25] si on veut descendre plus bas
  rootHz: (m) => 440 * Math.pow(2, (m - 69) / 12),
  fm: {
    cut: [120, 2600],                        // cutoff LP du mid : jamais sous ~45 Hz après keytrk
    res: [0, .7],
    lfoRate: [.08, 3],                       // wobble DnB typique : 0,5–3 Hz ; lent pour le liquid
    lfoDepth: [.05, .6],                     // profondeur 1 = ±4 octaves de cutoff : on reste mesuré
    envAmt: [.1, .9],                        // toujours positif : l'enveloppe OUVRRE le filtre, ne le ferme pas
    detuneReese: [5, 20],                    // cents
    uniDet: [5, 15],                         // cents (unisson reese, 2–4 voix)
    ratiosDurs: [1, 2, 3, 5, 7, 9],          // modulateurs harmoniques du mid
    ratiosSub: [.5, 1]
  },
  bassline: {
    acut: [.15, .55],                        // échelle interne : hz(x)=30·2^(8,2x) → 73–208 Hz fermé, ~1 kHz ouvert
    ares: [.2, .8], envm: [.1, .9],
    adec: [.2, .7],                          // decay du filtre : hz→sec(0,18·14^x) ≈ 1 s à x=.5
    pulse: [.05, .95], dist: [0, .7], glide: [.02, .1], acc: [.3, .9],
    lfoRate: [.1, 3], lfoDepth: [.05, .5], sus: [.4, .9]
  },
  noms: {
    prefixes: ['Neuro', 'Vortex', 'Liquid', 'Reese', 'Jump', 'Sub', 'Tectonic', 'Voltage', 'Hypno', 'Metal', 'Deep', 'Amp', 'Shift', 'Chrome', 'Fusion'],
    suffixes: ['Vortex', 'Reese', 'Wobble', 'Glidesub', 'Roller', 'Bloom', 'Grind', 'Swing', 'Drop', 'Engine', 'Wave', 'Pulse', 'Crawler', 'Shifter', 'Rider']
  }
};

/* ---------------- RNG ---------------- */
function rngDe(seed) {
  if (seed != null && typeof TB_RNG !== 'undefined') { TB_RNG.graine(seed); return TB_RNG.random; }
  return (typeof R === 'function') ? R : Math.random;   // R = RNG global du moteur
}

/* ---------------- MOTEUR FM : fabricants par sous-genre ---------------- */
// Une photo FM = ce que lit le worklet : alg, bright, ks, cut/res/ftype, ADSR, envDest/envAmt, LFO, jeu, ops[4].
function fmNeuro(R, cfg) {
  const rr = (a, b) => a + R() * (b - a), pick = (a) => a[R() * a.length | 0];
  return {
    alg: pick([0, 1, 3]), bright: rr(1.05, 1.5), ks: rr(.2, .6),
    cut: rr(...cfg.cut), res: rr(.25, .6), ftype: pick([0, 5]),
    atk: rr(.001, .01), dec: rr(.15, .45), sus: rr(.35, .65), rel: rr(.04, .15),
    envDest: 0, envAmt: rr(.5, .9),
    lfoDest: 2, lfoRate: rr(.15, 1.2), lfoWave: pick([0, 1, 3]), lfoDepth: rr(.05, .18),
    vmode: pick([1, 2]), poly: 1, glide: rr(.02, .08),
    ops: [
      tbop({ ratio: 1, lvl: rr(.8, .95), a: .002, d: rr(.2, .5), s: rr(.4, .7), r: .12, wave: 0, fb: rr(.1, .4), vel: rr(.3, .6) }),
      tbop({ ratio: pick(cfg.ratiosDurs), lvl: rr(.5, .85), a: .001, d: rr(.08, .3), s: rr(.15, .45), r: .1, wave: pick([0, 1, 2, 3]), vel: rr(.5, .9) }),
      tbop({ ratio: pick(cfg.ratiosDurs), lvl: rr(.35, .7), a: .001, d: rr(.06, .25), s: rr(.1, .4), r: .1, wave: pick([0, 1, 2, 3]) }),
      tbop({ ratio: pick(cfg.ratiosDurs.concat([rr(.6, 9.1)])), lvl: rr(.25, .55), fb: rr(.3, .8), a: .001, d: rr(.05, .2), s: rr(.05, .3), r: .08, wave: pick([0, 2, 3]) })
    ]
  };
}
function fmReese(R, cfg) {
  const rr = (a, b) => a + R() * (b - a), pick = (a) => a[R() * a.length | 0], d = () => rr(...cfg.detuneReese);
  return {
    alg: pick([4, 6, 7]), bright: rr(.75, 1.1), ks: rr(.1, .4),
    cut: rr(600, Math.max(900, cfg.cut[1])), res: rr(.06, .28), ftype: 0,
    atk: rr(.002, .02), dec: rr(.2, .6), sus: rr(.5, .85), rel: rr(.05, .2),
    envDest: 0, envAmt: rr(.1, .45),
    lfoDest: 2, lfoRate: rr(.1, .8), lfoWave: pick([0, 1, 2]), lfoDepth: rr(.06, .22),
    vmode: pick([1, 2]), poly: 1, glide: rr(.01, .06), uniN: 2 + (R() * 3 | 0), uniDet: rr(...cfg.uniDet),
    ops: [
      tbop({ ratio: 1, det: -d(), lvl: rr(.75, .95), a: .002, d: rr(.3, .7), s: rr(.6, .85), r: .15, wave: 0, fb: 0, vel: rr(.2, .5) }),
      tbop({ ratio: 1, det: d(), lvl: rr(.6, .85), a: .002, d: rr(.3, .7), s: rr(.6, .85), r: .15, wave: 0, fb: 0, vel: rr(.2, .5) }),
      tbop({ ratio: pick([2, 3]), lvl: rr(.15, .4), a: .002, d: rr(.15, .4), s: rr(.2, .5), r: .12, wave: 0, fb: 0, vel: rr(.3, .7) }),
      tbop({ ratio: 1, lvl: rr(.1, .3), fb: rr(.1, .35), a: .002, d: rr(.2, .5), s: rr(.3, .6), r: .12, wave: 0, vel: .4 })
    ]
  };
}
function fmJump(R, cfg) {
  const rr = (a, b) => a + R() * (b - a), pick = (a) => a[R() * a.length | 0];
  return {
    alg: pick([0, 1, 2]), bright: rr(.9, 1.25), ks: rr(.1, .35),
    cut: rr(400, 1800), res: rr(.35, .7), ftype: 0,
    atk: rr(.001, .008), dec: rr(.12, .35), sus: rr(.4, .7), rel: rr(.04, .12),
    envDest: 0, envAmt: rr(.35, .7),
    lfoDest: 2, lfoRate: rr(.5, 3), lfoWave: pick([1, 2, 3]), lfoDepth: rr(.25, .6),
    vmode: pick([1, 2]), poly: 1, glide: rr(.03, .1),
    ops: [
      tbop({ ratio: 1, lvl: rr(.85, 1), a: .002, d: rr(.2, .45), s: rr(.5, .8), r: .1, wave: 0, fb: 0, vel: rr(.2, .5) }),
      tbop({ ratio: pick([1, 2]), lvl: rr(.4, .7), a: .001, d: rr(.1, .3), s: rr(.2, .5), r: .1, wave: pick([0, 3]), vel: rr(.4, .8) }),
      tbop({ ratio: pick(cfg.ratiosSub), lvl: rr(.2, .45), a: .001, d: rr(.15, .4), s: rr(.2, .5), r: .12, wave: 0, fb: 0 }),
      tbop({ ratio: pick([3, 5, 7]), lvl: rr(.15, .35), fb: rr(.2, .5), a: .001, d: rr(.05, .2), s: rr(.1, .3), r: .08, wave: 0 })
    ]
  };
}
function fmSubHyb(R, cfg) {
  const rr = (a, b) => a + R() * (b - a), pick = (a) => a[R() * a.length | 0];
  return {
    alg: pick([2, 3, 4]), bright: rr(.85, 1.15), ks: rr(.1, .3),
    cut: rr(180, 700), res: rr(.1, .35), ftype: 0,
    atk: rr(.002, .015), dec: rr(.25, .6), sus: rr(.55, .85), rel: rr(.06, .2),
    envDest: 0, envAmt: rr(.15, .4),
    lfoDest: 2, lfoRate: rr(.08, .5), lfoWave: pick([0, 1]), lfoDepth: rr(.08, .3),
    vmode: pick([1, 2]), poly: 1, glide: rr(.02, .07),
    ops: [
      tbop({ ratio: 1, lvl: rr(.8, .95), a: .002, d: rr(.3, .6), s: rr(.6, .9), r: .15, wave: 0, fb: 0, vel: rr(.2, .5) }),
      tbop({ ratio: .5, lvl: rr(.5, .8), a: .002, d: rr(.4, .8), s: rr(.7, .95), r: .2, wave: 0, fb: 0, vel: .2 }),   // SUB propre
      tbop({ ratio: pick([1, 2]), lvl: rr(.2, .45), a: .001, d: rr(.15, .4), s: rr(.2, .5), r: .12, wave: pick([0, 1, 2]), vel: rr(.4, .8) }),
      tbop({ ratio: pick([1, 2, 3]), lvl: rr(.1, .3), fb: rr(.1, .4), a: .001, d: rr(.1, .3), s: rr(.1, .35), r: .1, wave: 0 })
    ]
  };
}
const FAB_FM = { neurofunk: fmNeuro, liquid: fmReese, 'jump-up': fmJump, hybride: fmSubHyb };

/* ---------------- MOTEUR BASSLINE : fabricants par sous-genre ---------------- */
// Deux ondes seulement (SINE / PWM) : le sub = SINE cutoff bas, le grit = PWM + dist + ENV MOD.
function blNeuro(R, cfg) {
  const rr = (a, b) => a + R() * (b - a), pick = (a) => a[R() * a.length | 0];
  return {
    wave: 1, acut: rr(.2, .4), ares: rr(.55, .8), envm: rr(.6, .9), adec: rr(.3, .55),
    pulse_width: rr(.1, .5), acc: rr(.5, .9), dist: rr(.35, .7), glide: rr(.03, .09),
    atk: .002, dec: rr(.15, .4), sus: rr(.4, .7), rel: rr(.04, .12), vel: rr(.2, .5),
    envDest: 0, envAmt: rr(.3, .7), lfoDest: 2, lfoRate: rr(.2, 1.2), lfoWave: pick([0, 1, 3]), lfoDepth: rr(.05, .2),
    ftype: 0, cut: 18000, res: 0, vmode: 1, poly: 1, gain: 1, pan: 0
  };
}
function blReese(R, cfg) {
  const rr = (a, b) => a + R() * (b - a);
  return {
    wave: 1, acut: rr(.3, .5), ares: rr(.3, .6), envm: rr(.2, .5), adec: rr(.4, .7),
    pulse_width: rr(.3, .8), acc: rr(.3, .6), dist: rr(.1, .35), glide: rr(.02, .08),
    atk: rr(.004, .02), dec: rr(.25, .6), sus: rr(.55, .85), rel: rr(.05, .2), vel: rr(.15, .4),
    envDest: 0, envAmt: rr(.1, .35), lfoDest: 2, lfoRate: rr(.1, .6), lfoWave: 0, lfoDepth: rr(.06, .18),
    ftype: 0, cut: 18000, res: 0, vmode: pick2(R) /* MONO ou LEGATO */, poly: 1, gain: 1, pan: 0
  };
}
function blJump(R, cfg) {
  const rr = (a, b) => a + R() * (b - a), pick = (a) => a[R() * a.length | 0];
  return {
    wave: 1, acut: rr(.25, .45), ares: rr(.5, .75), envm: rr(.5, .85), adec: rr(.25, .5),
    pulse_width: rr(.05, .35), acc: rr(.6, .95), dist: rr(.25, .55), glide: rr(.05, .12),
    atk: .002, dec: rr(.12, .35), sus: rr(.4, .7), rel: rr(.04, .12), vel: rr(.25, .55),
    envDest: 0, envAmt: rr(.25, .55), lfoDest: 2, lfoRate: rr(.5, 3), lfoWave: pick([1, 2, 3]), lfoDepth: rr(.2, .5),
    ftype: 0, cut: 18000, res: 0, vmode: pick([1, 2]), poly: 1, gain: 1, pan: 0
  };
}
function blSub(R, cfg) {
  const rr = (a, b) => a + R() * (b - a);
  return {
    wave: 0, acut: rr(.15, .3), ares: rr(.2, .45), envm: rr(.1, .35), adec: rr(.5, .7),
    pulse_width: .5, acc: rr(.3, .6), dist: rr(.05, .25), glide: rr(.02, .07),
    atk: rr(.002, .01), dec: rr(.3, .7), sus: rr(.6, .9), rel: rr(.06, .2), vel: rr(.1, .35),
    envDest: 0, envAmt: rr(.1, .3), lfoDest: 2, lfoRate: rr(.08, .5), lfoWave: 0, lfoDepth: rr(.05, .2),
    ftype: 0, cut: 18000, res: 0, vmode: 1, poly: 1, gain: 1, pan: 0
  };
}
const pick2 = (R) => (R() < .5 ? 1 : 2);
const FAB_BL = { neurofunk: blNeuro, liquid: blReese, 'jump-up': blJump, hybride: blSub };

/* ---------------- Noms créatifs ---------------- */
function nomDnB(R, genre, used) {
  const P = CONFIG.noms.prefixes, S = CONFIG.noms.suffixes;
  for (let t = 0; t < 24; t++) {
    const n = P[R() * P.length | 0] + ' ' + S[R() * S.length | 0];
    if (!used.has(n)) { used.add(n); return n; }
  }
  const n = 'DnB ' + (used.size + 1); used.add(n); return n;
}

/* ---------------- Fabricant d'un preset ---------------- */
const DIFFICULTE = { neurofunk: 'advanced', 'jump-up': 'intermediate', liquid: 'intermediate', hybride: 'beginner' };
function creerPreset(genre, engine, R, used) {
  const cfg = CONFIG[engine === 'fm' ? 'fm' : 'bassline'];
  const p = (engine === 'fm' ? FAB_FM : FAB_BL)[genre](R, cfg);
  const root = CONFIG.roots[R() * CONFIG.roots.length | 0];
  const styleFm = { neurofunk: 'dnbneuro', liquid: 'dnbreese', 'jump-up': 'dnbjump', hybride: 'dnbsubhyb' }[genre];
  const styleBl = { neurofunk: 'distorted', liquid: 'basic', 'jump-up': 'modulated', hybride: 'basic' }[genre];
  return {
    n: nomDnB(R, genre, used),
    engine, subGenre: genre, root, p,
    style: engine === 'fm' ? styleFm : styleBl,
    meta: { bpmRange: CONFIG.bpmRange, difficulty: DIFFICULTE[genre], seed: (typeof TB_RNG !== 'undefined' ? TB_RNG.etat : null) }
  };
}

/* ---------------- API ---------------- */
const TB_DNB = {
  CONFIG,
  // batch de n presets uniques (≥ 5 conseillé, ≥ 20 possible — les fabricants tirent en continu)
  generer(n = 5, opts = {}) {
    const R = rngDe(opts.seed);
    const engines = opts.engines || ['fm', 'bassline'];
    const used = new Set(); const out = [];
    for (let i = 0; i < n; i++) {
      let g = opts.genre;
      if (!g) { const x = R(); let c = 0; for (const [gg, pr] of CONFIG.genres) { c += pr; if (x <= c) { g = gg; break; } } g = g || CONFIG.genres[0][0]; }
      const e = engines[R() * engines.length | 0] || engines[0];
      out.push(creerPreset(g, e, R, used));
    }
    return out;
  },
  // Enregistre le preset dans les tables du moteur pour qu'il entre dans la liste PRESETS,
  // réponde à PRESET ◀ ▶ et se rappelle comme n'importe quel autre preset :
  //   FM       → STY.FPRE + STY.FPRE_STYLE (moteur/aleatoire.js)
  //   BASSLINE → presets + presetStyles du module (moteur/modules/module-bassline.js)
  enregistrer(preset) {
    if (!preset || !preset.n || !preset.p) return false;
    const p = JSON.parse(JSON.stringify(preset.p));
    if (preset.engine === 'fm') {
      const S = typeof TB_STYLES !== 'undefined' ? TB_STYLES : (typeof STY !== 'undefined' ? STY : null);
      if (!S || !S.FPRE) return false;
      S.FPRE[preset.n] = { style: preset.style, root: preset.root, p };
      if (S.FPRE_STYLE) S.FPRE_STYLE[preset.n] = preset.style;
      return true;
    }
    if (preset.engine === 'bassline') {
      const md = typeof TB_MODULES !== 'undefined' ? TB_MODULES.bassline : (typeof TB !== 'undefined' && TB.modules ? TB.modules.bassline : null);
      if (!md) return false;
      md.presets = md.presets || {}; md.presetStyles = md.presetStyles || {};
      md.presets[preset.n] = p; md.presetStyles[preset.n] = preset.style;
      return true;
    }
    return false;
  },
  // intégration TAMBOUR·5 : applique un preset sur la piste i.
  // Passe par l'API publique du moteur (TB.*) : la piste est recréée par setType (si besoin),
  // puis le preset est appliqué par TB.preset.module (pushParams, style, mémoire, événement kit).
  appliquer(i, preset) {
    if (typeof TB === 'undefined' || !TB.S || !TB.S.kit || !TB.S.kit.v[i] || !preset) return false;
    if (!this.enregistrer(preset)) return false;
    if (TB.S.kit.v[i].type !== preset.engine) {
      if (typeof TB.setType !== 'function' || !TB.setType(i, preset.engine)) return false;
    }
    if (TB.S.kit.v[i].type !== preset.engine) return false;   // type refusé par typesOf(i)
    if (!TB.preset.module(i, preset.n)) return false;
    // FM : la note racine voyage dans STY.FPRE ; BASSLINE : on la pose après le preset
    if (preset.engine !== 'fm' && preset.root != null) TB.setParam(i, 'root', preset.root);
    if (typeof TB.commit === 'function') TB.commit();
    if (typeof TB.save === 'function') TB.save();
    if (typeof CTRL !== 'undefined' && CTRL.saveSoon) CTRL.saveSoon();
    if (typeof UI !== 'undefined' && typeof UI.kitRev === 'number') UI.kitRev++;
    if (typeof CTRL !== 'undefined' && CTRL.audition) { try { CTRL.audition(i); } catch (e) { /* rien */ } }
    return true;
  },
  // export JSON conforme au format de sortie demandé (objet sérialisable)
  exporter(preset) {
    return JSON.parse(JSON.stringify({
      presetName: preset.n, subGenre: preset.subGenre, engine: preset.engine,
      rootMidi: preset.root, rootHz: +CONFIG.rootHz(preset.root).toFixed(2), params: preset.p,
      modulation: preset.p.lfoDest ? { source: 'lfo', target: 'filterCutoff', rateHz: preset.p.lfoRate, depth: preset.p.lfoDepth } : null,
      bpmRange: preset.meta.bpmRange, difficulty: preset.meta.difficulty, seed: preset.meta.seed
    }));
  }
};
if (typeof self !== 'undefined') self.TB_DNB = TB_DNB;
if (typeof module !== 'undefined' && module.exports) module.exports = { TB_DNB, CONFIG };

/* ---------------- PRESETS MANUELS (sous-ensemble figé, reproductible sans RNG) ----------------
 * Prêts à coller dans STY.FPRE (moteur/aleatoire.js) ou dans presets de module-bassline.js. */
const PRESETS_FM = {
  'NEUROSUB VORTEX': { style: 'dnbneuro', root: 33, p: { alg: 1, bright: 1.25, ks: .4, cut: 780, res: .45, ftype: 0,
    atk: .002, dec: .3, sus: .5, rel: .1, envDest: 0, envAmt: .75, lfoDest: 2, lfoRate: .6, lfoWave: 1, lfoDepth: .12,
    vmode: 1, poly: 1, glide: .05,
    ops: [tbop({ ratio: 1, lvl: .9, a: .002, d: .35, s: .55, r: .12, fb: .25 }),
          tbop({ ratio: 2, lvl: .7, a: .001, d: .2, s: .3, r: .1, wave: 1, vel: .7 }),
          tbop({ ratio: 5, lvl: .5, a: .001, d: .15, s: .2, r: .1, wave: 2 }),
          tbop({ ratio: 7, lvl: .4, fb: .55, a: .001, d: .12, s: .15, r: .08, wave: 3 })] } },
  'LIQUID REESE BLOOM': { style: 'dnbreese', root: 31, p: { alg: 4, bright: .9, ks: .2, cut: 1400, res: .15, ftype: 0,
    atk: .01, dec: .45, sus: .7, rel: .12, envDest: 0, envAmt: .25, lfoDest: 2, lfoRate: .35, lfoWave: 0, lfoDepth: .14,
    vmode: 2, poly: 1, glide: .04, uniN: 3, uniDet: 11,
    ops: [tbop({ ratio: 1, det: -12, lvl: .85, a: .002, d: .5, s: .75, r: .15 }),
          tbop({ ratio: 1, det: 12, lvl: .75, a: .002, d: .5, s: .75, r: .15 }),
          tbop({ ratio: 2, lvl: .28, a: .002, d: .3, s: .35, r: .12 }),
          tbop({ ratio: 1, lvl: .2, fb: .22, a: .002, d: .35, s: .45, r: .12 })] } },
  'JUMP WOBBLE ENGINE': { style: 'dnbjump', root: 30, p: { alg: 0, bright: 1.1, ks: .2, cut: 1100, res: .55, ftype: 0,
    atk: .002, dec: .22, sus: .55, rel: .08, envDest: 0, envAmt: .5, lfoDest: 2, lfoRate: 2, lfoWave: 1, lfoDepth: .42,
    vmode: 1, poly: 1, glide: .07,
    ops: [tbop({ ratio: 1, lvl: .95, a: .002, d: .3, s: .65, r: .1 }),
          tbop({ ratio: 1, lvl: .55, a: .001, d: .2, s: .35, r: .1, wave: 3, vel: .6 }),
          tbop({ ratio: .5, lvl: .3, a: .001, d: .28, s: .35, r: .12 }),
          tbop({ ratio: 3, lvl: .25, fb: .35, a: .001, d: .12, s: .2, r: .08 })] } },
  'DEEP SUB HYBRIDE': { style: 'dnbsubhyb', root: 29, p: { alg: 4, bright: 1, ks: .15, cut: 420, res: .22, ftype: 0,
    atk: .006, dec: .4, sus: .75, rel: .14, envDest: 0, envAmt: .28, lfoDest: 2, lfoRate: .25, lfoWave: 0, lfoDepth: .18,
    vmode: 1, poly: 1, glide: .05,
    ops: [tbop({ ratio: 1, lvl: .9, a: .002, d: .45, s: .75, r: .15 }),
          tbop({ ratio: .5, lvl: .65, a: .002, d: .6, s: .85, r: .2 }),
          tbop({ ratio: 2, lvl: .32, a: .001, d: .25, s: .35, r: .12, wave: 1, vel: .6 }),
          tbop({ ratio: 3, lvl: .18, fb: .28, a: .001, d: .2, s: .22, r: .1 })] } }
};
const PRESETS_BASSLINE = {
  'BLN NEURO GRIND': { style: 'distorted', root: 33, p: { wave: 1, acut: .3, ares: .7, envm: .75, adec: .42, pulse_width: .25, acc: .8, dist: .5, glide: .06,
    atk: .002, dec: .28, sus: .55, rel: .08, envDest: 0, envAmt: .5, lfoDest: 2, lfoRate: .8, lfoWave: 1, lfoDepth: .12 } },
  'BLN LIQUID SWING': { style: 'basic', root: 31, p: { wave: 1, acut: .4, ares: .45, envm: .35, adec: .55, pulse_width: .55, acc: .45, dist: .2, glide: .05,
    atk: .01, dec: .45, sus: .7, rel: .12, envDest: 0, envAmt: .2, lfoDest: 2, lfoRate: .3, lfoWave: 0, lfoDepth: .12 } },
  'BLN JUMP ROLLER': { style: 'modulated', root: 30, p: { wave: 1, acut: .35, ares: .65, envm: .7, adec: .35, pulse_width: .15, acc: .85, dist: .4, glide: .09,
    atk: .002, dec: .22, sus: .55, rel: .08, envDest: 0, envAmt: .4, lfoDest: 2, lfoRate: 2, lfoWave: 1, lfoDepth: .35 } },
  'BLN SUB ROUND': { style: 'basic', root: 29, p: { wave: 0, acut: .22, ares: .3, envm: .2, adec: .6, pulse_width: .5, acc: .45, dist: .12, glide: .04,
    atk: .006, dec: .5, sus: .8, rel: .12, envDest: 0, envAmt: .2, lfoDest: 2, lfoRate: .2, lfoWave: 0, lfoDepth: .1 } }
};
TB_DNB.PRESETS = { fm: PRESETS_FM, bassline: PRESETS_BASSLINE };

// opérateur FM complet (mêmes clés que STY.op de aleatoire.js, valeurs explicites pour l'autonomie du module)
function tbop(o) { return Object.assign({ ratio: 1, fix: 0, fhz: 440, det: 0, lvl: .8, a: .002, d: .5, s: .5, r: .3, fb: 0, vel: .3, wave: 0 }, o); }
})();
