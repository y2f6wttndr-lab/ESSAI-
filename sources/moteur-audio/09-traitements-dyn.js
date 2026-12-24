/* ===================== briques/traitements/dyn.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUES : COMPRESSEUR et LIMITEUR (tb-dyn)
 *
 * Les deux briques partagent le processeur tb-dyn (sans anticipation, latence nulle)
 * mais sont deux briques distinctes : on peut remplacer le compresseur de bus par un
 * compresseur natif du navigateur sans toucher au limiteur de sortie.
 *
 * tb-dyn expose les mêmes AudioParams que DynamicsCompressorNode :
 *   threshold (dB), knee (dB), ratio, attack (s), release (s)
 * et autoMakeup (0/1), qui conserve le rattrapage interne des kits DSP v1. Les kits v2
 * le laissent à 0 et n’utilisent que l’étage makeup explicite du graphe.
 * Le limiteur ajoute clip:true : écrêtage doux au-dessus de -1 dB.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  const NOMS = ['threshold', 'knee', 'ratio', 'attack', 'release', 'autoMakeup'];

  function creer(ctx, options, defauts, clip) {
    const params = Object.assign({ autoMakeup: 1 }, defauts, options.params || {});
    const node = new AudioWorkletNode(ctx, 'tb-dyn', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
      processorOptions: { clip: !!clip, autoMakeup: params.autoMakeup },
    });
    for (const k of NOMS) node[k] = node.parameters.get(k);
    const attente = ctx.createGain(); // gain de rattrapage (make-up)
    node.connect(attente);

    for (const k of NOMS) if (params[k] != null) node[k].value = params[k];
    attente.gain.value = params.makeup == null ? 1 : params.makeup;

    return {
      entree: node,
      sorties: { out: attente },
      regler(nom, valeur, t) {
        if (nom === 'makeup') { lisser(attente.gain, +valeur, 0.02, t == null ? ctx.currentTime : t); return; }
        if (nom === 'reglages' || (nom && typeof nom === 'object')) {
          for (const k in nom) this.regler(k, nom[k], valeur);
          return;
        }
        if (!NOMS.includes(nom)) return;
        if (node[nom]) lisser(node[nom], +valeur, 0.02, t == null ? ctx.currentTime : t);
      },
      etat() {
        const o = { makeup: attente.gain.value };
        for (const k of NOMS) o[k] = node[k] ? node[k].value : null;
        return o;
      },
      liberer() {
        try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-09-traitements-dyn', e); }
        try { attente.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-09-traitements-dyn', e); }
      },
    };
  }

  TA.definir({
    id: 'traitement.compresseur',
    nom: 'Compresseur',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-dyn',
    params: {
      threshold: { defaut: -24, min: -100, max: 0, unite: 'dB' },
      knee: { defaut: 30, min: 0, max: 40, unite: 'dB' },
      ratio: { defaut: 12, min: 1, max: 20 },
      attack: { defaut: 0.003, min: 0, max: 1, unite: 's' },
      release: { defaut: 0.25, min: 0, max: 1, unite: 's' },
      makeup: { defaut: 1, min: 0, max: 8 },
      autoMakeup: { defaut: 1, min: 0, max: 1 },
    },
    creer(ctx, options) {
      return creer(ctx, options, { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25, makeup: 1 }, false);
    },
  });

  TA.definir({
    id: 'traitement.limiteur',
    nom: 'Limiteur',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-dyn',
    params: {
      threshold: { defaut: -1.5, min: -100, max: 0, unite: 'dB' },
      knee: { defaut: 0, min: 0, max: 40, unite: 'dB' },
      ratio: { defaut: 20, min: 1, max: 20 },
      attack: { defaut: 0.002, min: 0, max: 1, unite: 's' },
      release: { defaut: 0.12, min: 0, max: 1, unite: 's' },
      makeup: { defaut: 1, min: 0, max: 8 },
      autoMakeup: { defaut: 1, min: 0, max: 1 },
    },
    creer(ctx, options) {
      return creer(ctx, options, { threshold: -1.5, knee: 0, ratio: 20, attack: 0.002, release: 0.12, makeup: 1 }, true);
    },
  });
})(globalThis);
