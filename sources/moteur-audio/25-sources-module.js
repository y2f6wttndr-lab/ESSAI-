/* ===================== briques/sources/module.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MODULE SONORE
 *
 * Un module déconstruit (briques/sources/modules/<id>/) se branche comme n'importe
 * quelle source : c'est un synthé dont le moteur est le DSP du module. Le manifeste
 * fournit les réglages par défaut, les presets et les noms de paramètres ; la brique
 * ne fait que les transmettre au processeur tb-synth.
 *
 *   { brique: 'source.module', opts: { module: 'acid' } }
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  TA.definir({
    id: 'source.module',
    nom: 'Module sonore',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    processeur: 'tb-synth',
    params: { reglages: { defaut: {} } },
    creer(ctx, options) {
      const id = options.module;
      if (!id) throw new Error('source.module : option « module » manquante');
      const catalogue = G.TB_AUDIO_MODULES || {};
      const manifeste = catalogue[id] || null;
      const reglages = Object.assign({}, (manifeste && manifeste.defauts) || {}, options.params.reglages || {});
      const synth = TA.creerSynthe(ctx, {
        kind: id,
        reglages,
        events: options.events || [],
        qualite: options.qualite,
        maxPoly: options.maxPoly,
      });
      return {
        entree: null,
        sorties: synth.sorties,
        manifeste,
        noteOn: synth.noteOn,
        noteOff: synth.noteOff,
        param: synth.param,
        params: synth.params,
        ctl: synth.ctl,
        toutesNotesOff: synth.toutesNotesOff,
        sommeil: synth.sommeil,
        envoyer: synth.envoyer,
        regler(nom, valeur) {
          if (nom === 'reglages') { synth.params(valeur); return; }
          synth.param(nom, valeur);
        },
        etat() { return { module: id, manifeste: manifeste ? manifeste.nom : id }; },
        liberer: synth.liberer,
      };
    },
  });
})(globalThis);

