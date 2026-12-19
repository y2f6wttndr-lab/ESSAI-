/* ===================== briques/traitements/effets-jeu.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : EFFETS DE JEU (tb-pfx)
 *
 * Les 16 effets de jeu en série (STRAWBERRY 0–7, VANILLA 8–15) restent dans le
 * processeur tb-pfx : c'est du calcul échantillon par échantillon, impossible à
 * exprimer proprement en nœuds Web Audio natifs. La brique ne fait que l'exposer :
 *
 *   activer(k, on)       allume / éteint l'effet k
 *   quantite(k, x)       règle la position du doigt (0..1)
 *   cfg({mix,att,hum})   réglages communs « jeu humain »
 *   horloge({bpm,t0,run,shuf})  cale STUTTER, CUTTER, DUB, TEMPO DELAY sur la grille
 *   kill()               coupe tout
 *
 * Comme c'est une brique, on peut la retirer du plan (le bus FX devient un simple
 * passe-plat) ou la remplacer par un autre processeur d'effets.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp } = TA.parametres;

  TA.definir({
    id: 'traitement.effets-jeu',
    nom: 'Effets de jeu',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-pfx',
    params: {
      mix: { defaut: 0.8, min: 0, max: 1 },
      att: { defaut: 0.35, min: 0, max: 1 },
      hum: { defaut: 0.5, min: 0, max: 1 },
      sw: { defaut: 1, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ mix: 0.8, att: 0.35, hum: 0.5, sw: 1 }, options.params || {});
      const on = Array.from({ length: 16 }, (_, k) => (options.on && options.on[k] ? 1 : 0));
      const x = Array.from({ length: 16 }, (_, k) => (options.x && options.x[k] != null ? options.x[k] : 0.5));
      const node = new AudioWorkletNode(ctx, 'tb-pfx', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: {
          on, x, bpm: options.bpm || 120, run: options.run || 0,
          cf: Object.assign({}, p, { shuf: options.shuf || 0 }),
        },
      });
      const surveillance = TA.surveillance = TA.surveillance || { gaps: 0, blocs: 0 };
      node.port.onmessage = (e) => {
        const m = e.data;
        if (m && m.y === 'gap') {
          surveillance.gaps = Math.max(surveillance.gaps, m.gaps || 0);
          surveillance.blocs = Math.max(surveillance.blocs, m.blocks || 0);
        }
      };

      const posterCfg = () => node.port.postMessage({ y: 'cfg', cf: Object.assign({}, p) });

      return {
        entree: node,
        sorties: { out: node },
        activer(k, allume) {
          k = k | 0;
          if (k < 0 || k > 15) return;
          node.port.postMessage({ y: 'fx', k, on: allume ? 1 : 0 });
          on[k] = allume ? 1 : 0;
        },
        quantite(k, valeur) {
          k = k | 0;
          if (k < 0 || k > 15) return;
          x[k] = clamp(+valeur);
          node.port.postMessage({ y: 'fx', k, x: x[k] });
        },
        cfg(valeurs) {
          Object.assign(p, valeurs || {});
          posterCfg();
        },
        horloge(h) {
          h = h || {};
          node.port.postMessage({
            y: 'clk',
            bpm: h.bpm == null ? 120 : h.bpm,
            t0: h.t0 == null ? 0 : h.t0,
            run: h.run == null ? 0 : h.run,
            shuf: h.shuf == null ? 0 : h.shuf,
          });
        },
        kill() { node.port.postMessage({ y: 'kill' }); on.fill(0); },
        regler(nom, valeur) {
          if (nom === 'cfg') { this.cfg(valeur); return; }
          if (nom in p) { p[nom] = clamp(+valeur); posterCfg(); }
        },
        envoyer(message) { if (message) node.port.postMessage(message); },
        etat() { return { on: on.slice(), x: x.slice(), ...p }; },
        liberer() {
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-13-traitements-effets-jeu', e); }
        },
      };
    },
  });
})(globalThis);
