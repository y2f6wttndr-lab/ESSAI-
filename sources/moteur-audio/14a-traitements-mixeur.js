/* ===================== briques/traitements/mixeur.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MIXEUR CONSOLE (tb-mix)
 *
 * Etage stereo a gain lie insere dans le master apres le mastering :
 *   tone 0..1 : tilt BASS/AIGU (0,5 = plat) ; hp 0/1 : bypass ou passe-haut 150 Hz.
 * Le DSP est dans tb-mix (sources/worklet/12-mixeur.js).
 * Le parametre peut etre change a chaud : le processeur lisse le tilt (~18 ms) ;
 * a l'enclenchement du filtre, micro-fondu 2 ms depuis le chemin sec. Le bypass
 * est instantane et gelee les etats internes du filtre.
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  TA.definir({
    id: 'traitement.mixeur',
    nom: 'Mixeur console',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-mix',
    params: {
      tone: { defaut: 0.5, min: 0, max: 1 },
      hp: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ tone: 0.5, hp: 0 }, (options && options.params) || {});
      const node = new AudioWorkletNode(ctx, 'tb-mix', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: { tone: +p.tone, hp: p.hp ? 1 : 0 } },
      });
      const poster = () => node.port.postMessage({ y: 'P', p: { tone: +p.tone, hp: p.hp ? 1 : 0 } });
      return {
        entree: node,
        sorties: { out: node },
        regler(nom, valeur) {
          if (nom === 'params') { Object.assign(p, valeur || {}); poster(); return; }
          if (nom === 'tone') p.tone = Math.max(0, Math.min(1, +valeur));
          else if (nom === 'hp') p.hp = +valeur > 0.5 ? 1 : 0;
          else return;
          poster();
        },
        etat() { return { tone: +p.tone, hp: p.hp ? 1 : 0 }; },
        envoyer(message) { if (message) node.port.postMessage(message); },
        liberer() {
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-14a-traitements-mixeur', e); }
        },
      };
    },
  });
})(globalThis);
