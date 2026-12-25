/* ===================== plan/dj.js ===================== */
/* TAMBOUR — moteur audio isolé · EXTENSION DJ DU PLAN
 *
 * Le module DJ n'est pas un autre moteur : c'est un aiguillage inséré entre le mk de
 * TAMBOUR et le drive master. Le plan standard est conservé ; on remplace seulement
 * le lien mk → drive par :
 *
 *   mk ─→ tam ─┬→ tdry ───────────────────────────────┐
 *              └→ tfx ─→ tb-pfx DJ ─→ djb ───────────────┤
 *   platines ─→ decks ───────────────────→ djb ──────────┤
 *   platines ─→ (fx) ─→ tb-pfx DJ ───────→ djb ──────────┘
 *                                                       ▼
 *                                                    drive → mastering…
 *
 * C'est exactement G.tam / G.tdry / G.tfx / G.djfx / G.djb de 04-audio.js.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  function avecDJ(role) {
    const p = TA.plan.standard(role);
    p.noeuds.push({ id: 'dj.tam', brique: 'bus.gain', params: { gain: 1 } });
    p.noeuds.push({ id: 'dj.tdry', brique: 'bus.gain', params: { gain: 1 } });
    p.noeuds.push({ id: 'dj.tfx', brique: 'bus.gain', params: { gain: 0 } });
    p.noeuds.push({ id: 'dj.fx', brique: 'traitement.effets-jeu', params: { mix: 0.8, att: 0.35, hum: 0.5, sw: 1 } });
    p.noeuds.push({ id: 'dj.djb', brique: 'bus.gain', params: { gain: 1 } });
    p.noeuds.push({ id: 'dj.decks', brique: 'bus.somme' });
    p.noeuds.push({ id: 'dj.d1', brique: 'source.platine', params: { gain: 1, vitesse: 1, fx: 0, boucle: 0 } });
    p.noeuds.push({ id: 'dj.d2', brique: 'source.platine', params: { gain: 1, vitesse: 1, fx: 0, boucle: 0 } });

    // on retire le lien direct mk → drive, remplacé par l'aiguillage
    p.liens = p.liens.filter(([de, vers]) => !(de === 'master.mk.out' && vers === 'master.drive.entree'));
    p.liens.push(['master.mk.out', 'dj.tam.entree']);
    p.liens.push(['dj.tam.out', 'dj.tdry.entree']);
    p.liens.push(['dj.tdry.out', 'master.drive.entree']);
    p.liens.push(['dj.tam.out', 'dj.tfx.entree']);
    p.liens.push(['dj.tfx.out', 'dj.fx.entree']);
    p.liens.push(['dj.fx.out', 'dj.djb.entree']);
    p.liens.push(['dj.d1.out', 'dj.decks.entree']);
    p.liens.push(['dj.d2.out', 'dj.decks.entree']);
    p.liens.push(['dj.d1.fx', 'dj.fx.entree']);
    p.liens.push(['dj.d2.fx', 'dj.fx.entree']);
    p.liens.push(['dj.decks.out', 'dj.djb.entree']);
    p.liens.push(['dj.djb.out', 'master.drive.entree']);
    return p;
  }

  TA.plan = TA.plan || {};
  TA.plan.avecDJ = avecDJ;
  TA.plan.DJ = avecDJ();
})(globalThis);
