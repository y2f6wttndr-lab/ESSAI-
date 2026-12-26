/* ===================== plan/standard.js ===================== */
/* TAMBOUR — moteur audio isolé · PLAN DE ROUTAGE STANDARD
 *
 * Le plan est la partition du graphe : il ne contient aucun calcul, seulement des
 * nœuds (id + brique + réglages) et des liens (port de sortie → entrée). C'est la
 * transposition exacte de buildGraph() de sources/moteur/04-audio.js :
 *
 *   8 tranches ─┬─ sec batterie ─→ bus batterie ─→ comp batterie ─┐
 *               ├─ sec synthés  ──────────────────────────────────┤
 *               ├─ effets       ─→ bus FX batterie / bus FX ─→ tb-pfx ─┐
 *               └─ envoi        ─→ BBD / réverb ─→ retours ───────────┤
 *                                                                     ▼
 *              somme ─→ comp master ─→ mk ─→ drive ─→ mastering ─→ vol ─→ limiteur ─→ VU ─→ sortie
 *
 * Les valeurs par défaut reprennent le kit de démonstration de 02-defauts.js.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const PANS = [0, -0.22, 0.06, 0.28, 0, 0, 0, 0];
  const KINDS = ['drum', 'drum', 'drum', 'drum', 'voix', 'fm', 'animal', 'nappe'];
  // batterie : réglages du kit de démonstration (p.drive/p.send/p.level/p.cutoff)
  const BATTERIE = [
    { drive: 0.2, send: 0, level: 0.85, cutoff: 20000 },
    { drive: 0.1, send: 0.3, level: 0.7, cutoff: 10000 },
    { drive: 0.15, send: 0.15, level: 0.75, cutoff: 20000 },
    { drive: 0, send: 0.1, level: 0.6, cutoff: 900 },
  ];
  const SYNTHES = [
    { drive: 0, send: 0.3, level: 0.65 },
    { drive: 0.25, send: 0.05, level: 0.7 },
    { drive: 0, send: 0.35, level: 0.55 },
    { drive: 0, send: 0.4, level: 0.5 },
  ];

  function standard(role) {
    // [BUNDLE] le plan suit le rôle : une seule et même usine audio, mais les 8 tranches rejoignent
    // le bus batterie (RYTHME) ou le chemin synthé (SYNTHÉ). Sans rôle (historique) : T1–T4 / T5–T8.
    role = role || (TA.plan && TA.plan.role) || 'tout';
    const parRole = role === 'rythme' || role === 'synthe';
    const noeuds = [];
    const liens = [];

    // ---- sources (interchangeables) ----
    for (let i = 0; i < 4; i++) noeuds.push({ id: 's' + (i + 1), brique: 'source.batterie', params: { gain: 1, pan: 0 } });
    for (let i = 4; i < 8; i++) noeuds.push({ id: 's' + (i + 1), brique: 'source.synthe', opts: { kind: KINDS[i] } });

    // ---- tranches ----
    for (let i = 0; i < 8; i++) {
      const batterie = i < 4;
      const r = batterie ? BATTERIE[i] : SYNTHES[i - 4];
      noeuds.push({
        id: 't' + (i + 1),
        brique: 'traitement.tranche',
        opts: { kind: batterie ? 'drum' : 'synthe' },
        params: {
          drive: r.drive, send: r.send, level: r.level, pan: PANS[i],
          cutoff: r.cutoff == null ? 20000 : r.cutoff,
          filtre: i === 3 ? 2 : 0,
          pfx: 1, // comme le kit : tout passe par le bus des effets de jeu
        },
      });
      liens.push(['s' + (i + 1) + '.out', 't' + (i + 1) + '.entree']);
    }

    // ---- bus batterie et bus FX batterie ----
    noeuds.push({ id: 'bus.batterie', brique: 'bus.somme' });
    noeuds.push({ id: 'bus.batterie.fx', brique: 'bus.somme' });
    noeuds.push({
      id: 'comp.batterie', brique: 'traitement.compresseur',
      params: { threshold: -9, knee: 4, ratio: 3.1, attack: 0.006, release: 0.12, makeup: 1.32, autoMakeup: 0 },
    });
    noeuds.push({
      id: 'comp.batterie.fx', brique: 'traitement.compresseur',
      params: { threshold: -9, knee: 4, ratio: 3.1, attack: 0.006, release: 0.12, makeup: 1.32, autoMakeup: 0 },
    });
    noeuds.push({ id: 'bus.fx', brique: 'bus.somme' });
    noeuds.push({ id: 'fx.jeu', brique: 'traitement.effets-jeu', params: { mix: 0.8, att: 0.35, hum: 0.5, sw: 1 } });

    // ---- retours ----
    noeuds.push({ id: 'bus.envoi', brique: 'bus.somme' });
    noeuds.push({ id: 'bbd', brique: 'traitement.bbd', params: { time: 0.45, fb: 0.4, tone: 0.5, ret: 0.6, mrate: 0.3, mdepth: 0.2, sync: 1, bpm: 120 } });
    noeuds.push({ id: 'reverb', brique: 'traitement.reverb', params: { size: 0.45, damp: 0.5, pre: 0.15, ret: 0.35 } });
    noeuds.push({ id: 'retours', brique: 'bus.retours', params: { gain: 1, fx: 1 } });

    // ---- master ----
    noeuds.push({ id: 'somme', brique: 'bus.somme' });
    noeuds.push({
      id: 'comp.master', brique: 'traitement.compresseur',
      params: { threshold: -12, knee: 8, ratio: 4.85, attack: 0.015, release: 0.35, makeup: 1.64, autoMakeup: 0 },
    });
    noeuds.push({ id: 'master.mk', brique: 'bus.gain', params: { gain: 1 } });
    noeuds.push({ id: 'master.drive', brique: 'traitement.drive', params: { drive: 0.1 } });
    noeuds.push({ id: 'master.mst', brique: 'traitement.mastering', params: { on: 1, pre: 0, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5 } });
    noeuds.push({ id: 'mixeur', brique: 'traitement.mixeur', params: { tone: 0.5, flt: 0.5 } });
    noeuds.push({ id: 'master.vol', brique: 'bus.gain', params: { gain: 0.704 } });
    noeuds.push({ id: 'master.lim', brique: 'traitement.limiteur', params: { autoMakeup: 0 } });
    noeuds.push({ id: 'master.vu', brique: 'analyse.vu', params: { fft: 1024 } });
    noeuds.push({ id: 'sortie', brique: 'bus.sortie', params: { gain: 1 } });

    // ---- liens : tranches → bus ----
    for (let i = 0; i < 8; i++) {
      const versBatterie = parRole ? role === 'rythme' : i < 4;
      if (versBatterie) {
        liens.push(['t' + (i + 1) + '.out', 'bus.batterie.entree']);
        liens.push(['t' + (i + 1) + '.fx', 'bus.batterie.fx.entree']);
      } else {
        liens.push(['t' + (i + 1) + '.out', 'somme.entree']);
        liens.push(['t' + (i + 1) + '.fx', 'bus.fx.entree']);
      }
    }
    for (let i = 0; i < 8; i++) liens.push(['t' + (i + 1) + '.envoi', 'bus.envoi.entree']);

    // ---- bus batterie → compresseurs ----
    liens.push(['bus.batterie.out', 'comp.batterie.entree']);
    liens.push(['comp.batterie.out', 'somme.entree']);
    liens.push(['bus.batterie.fx.out', 'comp.batterie.fx.entree']);
    liens.push(['comp.batterie.fx.out', 'bus.fx.entree']);

    // ---- retours ----
    liens.push(['bus.envoi.out', 'bbd.entree']);
    liens.push(['bus.envoi.out', 'reverb.entree']);
    liens.push(['bbd.out', 'retours.entree']);
    liens.push(['reverb.out', 'retours.entree']);
    liens.push(['retours.out', 'somme.entree']);
    liens.push(['retours.fx', 'bus.fx.entree']);

    // ---- bus FX → tb-pfx → master ----
    liens.push(['bus.fx.out', 'fx.jeu.entree']);
    liens.push(['fx.jeu.out', 'master.mk.entree']);

    // ---- chaîne master ----
    liens.push(['somme.out', 'comp.master.entree']);
    liens.push(['comp.master.out', 'master.mk.entree']);
    liens.push(['master.mk.out', 'master.drive.entree']);
    liens.push(['master.drive.out', 'master.mst.entree']);
    liens.push(['master.mst.out', 'mixeur.entree']);
    liens.push(['mixeur.out', 'master.vol.entree']);
    liens.push(['master.vol.out', 'master.lim.entree']);
    liens.push(['master.lim.out', 'master.vu.entree']);
    liens.push(['master.vu.out', 'sortie.entree']);

    return { noeuds, liens };
  }

  TA.plan = TA.plan || {};
  TA.plan.role = TA.plan.role || 'tout';
  TA.plan.standard = standard;
  TA.plan.STANDARD = standard();
  TA.plan.KINDS = KINDS;
  TA.plan.PANS = PANS;
})(globalThis);
