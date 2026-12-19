/* ===================== briques/bus/retours.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : RETOURS (sec / effets)
 *
 * Le bus des retours BBD + réverbération a deux destinations :
 *   out → somme (retour sec)
 *   fx  → bus des effets de jeu (retour mouillé)
 * Les deux gains sont en opposition : le réglage FX des retours bascule l'un vers
 * l'autre. C'est exactement G.retD / G.retF de 04-audio.js.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  TA.definir({
    id: 'bus.retours',
    nom: 'Retours',
    famille: 'bus',
    entree: { canaux: 2 },
    sorties: ['out', 'fx'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      fx: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, fx: 0 }, options.params || {});
      const inG = ctx.createGain();
      const direct = ctx.createGain();
      const versFx = ctx.createGain();
      inG.connect(direct);
      inG.connect(versFx);
      const appliquer = () => {
        const t = ctx.currentTime;
        lisser(inG.gain, p.gain, 0.012, t);
        lisser(direct.gain, 1 - p.fx, 0.012, t);
        lisser(versFx.gain, p.fx, 0.012, t);
      };
      appliquer();
      return {
        entree: inG,
        sorties: { out: direct, fx: versFx },
        regler(nom, valeur) {
          if (nom in p) { p[nom] = +valeur; appliquer(); }
        },
        liberer() {
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-17-bus-retours', e); }
          try { direct.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-17-bus-retours', e); }
          try { versFx.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-17-bus-retours', e); }
        },
      };
    },
  });
})(globalThis);

