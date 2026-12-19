/* ===================== briques/traitements/mastering.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MASTERING INTELLIGENT (tb-mst)
 *
 * Le processeur tb-mst reçoit un jeu de réglages calculé à partir d'un préréglage et
 * de quatre macros (MPRE / mstrParams de 05-mastering.js). La brique garde ce calcul
 * de l'autre côté de la frontière audio : l'interface n'envoie que « préréglage + 4
 * macros », jamais des coefficients.
 *
 *   regler('m0', 0.7)            une macro
 *   regler('params', {...})      le jeu complet (déjà calculé)
 *   ecouter(fn)                  mesures envoyées par le processeur (10 fois/s)
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp } = TA.parametres;

  const MPRE = [
    { n: 'ÉQUILIBRÉ', m: ['INTENSITÉ', 'CHALEUR', 'AIR', 'SONIE'], f: (a, b, c, d) => ({ tB: [1, -1, 0, -5], auto: 0.25 + 0.55 * a, rng: 3 + 4 * a, st: [0, (b - 0.5) * 3, 0, (c - 0.5) * 6], thr: -10 - 12 * a, ra: 1.5 + 1.5 * a, at: 0.02, rl: 0.2, kn: 6, cmix: 0.55 + 0.3 * a, schp: 90, drv: 0.05 + 0.45 * b, smix: 0.6, wid: 1 + 0.3 * (c - 0.5), mono: 120, monoA: 0.8, lu: -16 + 9 * d, ceil: -1, lrl: 0.08 }) },
    { n: 'PUNCH', m: ['PUNCH', 'GRAVE', 'CLAQUE', 'SONIE'], f: (a, b, c, d) => ({ tB: [2, -1.5, 0.5, -6], auto: 0.45, rng: 5, st: [(b - 0.5) * 8, 0, (c - 0.5) * 6, (c - 0.5) * 2], thr: -14 - 8 * a, ra: 2 + 2.5 * a, at: 0.03 + 0.02 * a, rl: 0.12, kn: 4, cmix: 0.5 + 0.35 * a, schp: 110, drv: 0.15 + 0.2 * a, smix: 0.5, wid: 1.05, mono: 130, monoA: 0.9, lu: -16 + 9 * d, ceil: -1, lrl: 0.06 }) },
    { n: 'CLUB', m: ['SUB', 'PRESSION', 'LARGEUR', 'BRILLANCE'], f: (a, b, c, d) => ({ tB: [3, -2, 0, -4], auto: 0.5, rng: 5, st: [(a - 0.5) * 8, -1, 0, (d - 0.5) * 6], thr: -14 - 10 * b, ra: 2.5 + 2.5 * b, at: 0.01, rl: 0.08, kn: 4, cmix: 0.7 + 0.25 * b, schp: 120, drv: 0.1 + 0.3 * d, smix: 0.5, wid: 1 + 0.6 * c, mono: 90 + 110 * a, monoA: 1, lu: -12 + 5 * b, ceil: -0.8, lrl: 0.05 }) },
    { n: 'LO-FI CHAUD', m: ['CHALEUR', 'USURE', 'POMPE', 'SONIE'], f: (a, b, c, d) => ({ tB: [1, 1.5, 0, -10], auto: 0.4, rng: 6, st: [0, 1.5 * b, 0, -10 * b], thr: -16 - 8 * c, ra: 2.5 + 5 * c, at: 0.005, rl: 0.2 + 0.4 * c, kn: 6, cmix: 0.45 + 0.45 * c, schp: 60, drv: 0.3 + 0.6 * a, smix: 0.6 + 0.3 * a, wid: 1 - 0.5 * b, mono: 150, monoA: 0.6 + 0.4 * b, lu: -18 + 9 * d, ceil: -1.2, lrl: 0.12 }) },
    { n: 'AMBIENT', m: ['ESPACE', 'DOUCEUR', 'PROFONDEUR', 'DYNAMIQUE'], f: (a, b, c, d) => ({ tB: [0, -1, -0.5, -4], auto: 0.35, rng: 4, st: [(c - 0.5) * 6, (c - 0.5) * 3, -3 * b, -4 * b], thr: -24 + 8 * d, ra: 1.2 + 1.8 * (1 - d), at: 0.04, rl: 0.35, kn: 10, cmix: 0.3 + 0.5 * (1 - d), schp: 80, drv: 0.05, smix: 0.3, wid: 1 + 0.8 * a, mono: 80, monoA: 0.5, lu: -16 - 4 * d, ceil: -1, lrl: 0.15 }) },
    { n: 'RADIO', m: ['FORCE', 'CLARTÉ', 'GRAVE', 'LIMITE'], f: (a, b, c, d) => ({ tB: [1, -2, 1, -4], auto: 0.55, rng: 5, st: [(c - 0.5) * 6, -2 * b, (b - 0.5) * 6, (b - 0.5) * 3], thr: -16 - 8 * a, ra: 3 + 3 * a, at: 0.008, rl: 0.1, kn: 4, cmix: 0.8 + 0.15 * a, schp: 100, drv: 0.2 + 0.3 * a, smix: 0.6, wid: 1.1, mono: 140, monoA: 0.9, lu: -11 + 4 * d, ceil: -1, lrl: 0.05 }) },
  ];

  function mstrParams(gabarit) {
    const M = Object.assign({ on: 1, pre: 0, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5 }, gabarit || {});
    const P = MPRE[M.pre | 0] || MPRE[0];
    const o = P.f(clamp(M.m0), clamp(M.m1), clamp(M.m2), clamp(M.m3));
    o.on = M.on ? 1 : 0;
    o.ag = 1;
    return o;
  }

  TA.definir({
    id: 'traitement.mastering',
    nom: 'Mastering',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-mst',
    params: {
      on: { defaut: 1, min: 0, max: 1 },
      pre: { defaut: 0, min: 0, max: 5 },
      m0: { defaut: 0.5, min: 0, max: 1 },
      m1: { defaut: 0.5, min: 0, max: 1 },
      m2: { defaut: 0.5, min: 0, max: 1 },
      m3: { defaut: 0.5, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const mstr = Object.assign({ on: 1, pre: 0, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5 }, options.params || {});
      let dernier = null;
      const node = new AudioWorkletNode(ctx, 'tb-mst', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: mstrParams(mstr) },
      });
      node.port.onmessage = (e) => { if (e && e.data) dernier = e.data; };
      const poster = () => node.port.postMessage({ y: 'P', p: mstrParams(mstr) });

      return {
        entree: node,
        sorties: { out: node },
        parametresDsp: () => mstrParams(mstr),
        regler(nom, valeur) {
          if (nom === 'params') { node.port.postMessage({ y: 'P', p: valeur }); return; }
          if (nom === 'reset') { node.port.postMessage({ y: 'reset' }); return; }
          if (!(nom in mstr)) return;
          mstr[nom] = nom === 'pre' ? clamp(+valeur, 0, 5) : clamp(+valeur);
          poster();
        },
        ecouter(fn) { node.port.onmessage = (e) => { if (e && e.data) { dernier = e.data; fn(e.data); } }; },
        etat() { return dernier || mstrParams(mstr); },
        envoyer(message) { if (message) node.port.postMessage(message); },
        liberer() {
          node.port.onmessage = null;
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-14-traitements-mastering', e); }
        },
      };
    },
  });

  TA.MPRE = MPRE;
  TA.mstrParams = mstrParams;
})(globalThis);

