/* ===================== briques/sources/reglages.js ===================== */
/* TAMBOUR — moteur audio isolé · RÉGLAGES PAR DÉFAUT DES MOTEURS DE SYNTHÈSE
 *
 * Reprend common() et DEFS de sources/moteur/02-defauts.js (VOIX, FM, ANIMAUX,
 * NAPPES). Un moteur de synthèse reçoit TOUS ces réglages, pas seulement ceux de sa
 * page : le processeur tb-synth lit cut, res, env, lfo, matrice… pour chaque voix.
 *
 * Les modules (acid, bassline, tts) ont leurs propres défauts dans leur manifeste
 * déconstruit ; s'ils sont absents, les réglages communs suffisent.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  function commun() {
    return {
      gain: 1, tune: 0, pan: 0, img: 1, vel: 0.8, atk: 0.005, dec: 0.3, sus: 1, rel: 0.3,
      envDest: 0, envAmt: 0, a2: 0.01, d2: 0.4, s2: 0, r2: 0.3,
      lfoRate: 5, lfoWave: 0, lfoMode: 0, lfoFade: 0, lfoDest: 0, lfoDepth: 0, lfoPhase: 0,
      ftype: 0, cut: 18000, res: 0, keytrk: 0,
      vmode: 0, poly: 8, glide: 0, prio: 0, uniN: 4, uniDet: 12,
      mods: [{ src: 0, dst: '', amt: 0 }, { src: 0, dst: '', amt: 0 }],
    };
  }

  const op = (o) => Object.assign({ ratio: 1, lvl: 0.5, d: 0.4, s: 0.3, a: 0.002, r: 0.2, fb: 0, vel: 0, wave: 0, fix: 0, fhz: 0 }, o);

  const DEFS = {
    voix: () => Object.assign(commun(), {
      vowel: 0.45, vowel2: 0.1, talk: 0, shift: 0, buzz: 0.5, breath: 0.1, reso: 0.5, rand: 0.2,
      lang: 0, lyric: 0, text: '', cons: 0.5, pos: 0, artic: 0.7, loop: 0, theme: 0, atk: 0.02, rel: 0.25,
    }),
    animal: () => Object.assign(commun(), {
      mode: 0, press: 0.7, chaos: 0.1, size: 0, sweep: 0, rate: 4, group: 0, temp: 22, touch: 0, couple: 0, cap: 0.25,
      hyst: 0.35, fm: 20, cgroup: 0, click: 1, q: 0.7, detune: 0.1, buzz: 0.5, drift: 0.3, dopplr: 0.3,
      mouth: 0.5, rough: 0.1, air: 0.2, atk: 0.005, rel: 0.12,
    }),
    nappe: () => Object.assign(commun(), {
      eng: 0, chord: 3, inv: 0, spread: 0, uni: 5, det: 16, width: 0.85, sub: 0, mid: 0.2, tex: 0.4,
      evo: 0.3, evoAmt: 0.4, fbreath: 0.25, chorus: 0.3, atk: 0.08, dec: 0.6, sus: 0.9, rel: 0.5,
      cut: 5000, res: 0.15, envAmt: 0.25, poly: 4,
    }),
    fm: () => Object.assign(commun(), {
      alg: 0, bright: 1, ks: 0.3, atk: 0.001, dec: 1, sus: 1, rel: 0.3,
      ops: [
        op({ ratio: 1, lvl: 0.9, d: 0.8, s: 0.5 }),
        op({ ratio: 2, lvl: 0.5, d: 0.3, s: 0.2, vel: 0.6 }),
        op({ ratio: 3, lvl: 0.3, d: 0.4, s: 0.2 }),
        op({ ratio: 1, lvl: 0.25, fb: 0.3, d: 0.3, s: 0.1 }),
      ],
    }),
  };

  const ROOTS = { voix: 57, fm: 48, animal: 72, nappe: 60 };
  const NOMS = { voix: 'VOIX', fm: 'FM', animal: 'ANIMAUX', nappe: 'NAPPES' };

  function pour(kind) {
    if (DEFS[kind]) return DEFS[kind]();
    const catalogue = G.TB_AUDIO_MODULES || {};
    const m = catalogue[kind];
    if (m && m.defauts) return Object.assign(commun(), m.defauts);
    return commun();
  }

  TA.reglagesSynth = Object.freeze({ commun, DEFS, ROOTS, NOMS, pour, op });
})(globalThis);

