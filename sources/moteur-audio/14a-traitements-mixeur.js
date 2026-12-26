/* ===================== briques/traitements/mixeur.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MIXEUR CONSOLE (tb-mix)
 *
 * Etage stereo a gain lie insere dans le master apres le mastering :
 *   tone 0..1 : tilt BASS/AIGU (0,5 = plat) ; flt 0..1 : 0,5 = neutre, gauche = passe-bas, droite = passe-haut
 *   (même loi que le FILTER STRAWBERRY).
 * Le DSP est dans tb-mix (sources/worklet/12-mixeur.js).
 * Le parametre peut etre change a chaud : le processeur lisse le tilt et la position du filtre (~18 ms).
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
      flt: { defaut: 0.5, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ tone: 0.5, flt: 0.5 }, (options && options.params) || {});
      const borne = (x) => Math.max(0, Math.min(1, +x || 0));
      const node = new AudioWorkletNode(ctx, 'tb-mix', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: { tone: borne(p.tone), flt: borne(p.flt) } },
      });
      const poster = () => node.port.postMessage({ y: 'P', p: { tone: borne(p.tone), flt: borne(p.flt) } });
      return {
        entree: node,
        sorties: { out: node },
        regler(nom, valeur) {
          if (nom === 'params') { Object.assign(p, valeur || {}); poster(); return; }
          if (nom === 'tone') p.tone = borne(valeur);
          else if (nom === 'flt') p.flt = borne(valeur);
          else return;
          poster();
        },
        etat() { return { tone: borne(p.tone), flt: borne(p.flt) }; },
        envoyer(message) { if (message) node.port.postMessage(message); },
        liberer() {
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-14a-traitements-mixeur', e); }
        },
      };
    },
  });
})(globalThis);
