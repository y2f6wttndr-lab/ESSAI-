/* ===================== briques/sources/synthe.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : SYNTHÉ TEMPS RÉEL (tb-synth)
 *
 * Une source polyphonique : le processeur tb-synth contient les moteurs VOIX, FM,
 * ANIMAUX, NAPPES et les modules sonores déconstruits (303, Bassline, TTS). La brique
 * choisit le moteur par « kind » et transmet les notes ; elle ne calcule aucun son.
 *
 *   const s = moteur.noeud('s5');
 *   s.noteOn(60, 1, ctx.currentTime + 0.1);
 *   s.noteOff(60);
 *   s.param('cut', 4000);
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  function creer(ctx, options) {
    const kind = options.kind || options.module || 'fm';
    const defauts = TA.reglagesSynth ? TA.reglagesSynth.pour(kind) : {};
    const reglages = Object.assign(defauts, options.reglages || options.params.reglages || {});
    const node = new AudioWorkletNode(ctx, 'tb-synth', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: {
        kind,
        params: reglages,
        events: options.events || [],
        eco: options.qualite === 'basse',
        maxPoly: options.qualite === 'moyenne' ? 8 : options.maxPoly || 0,
      },
    });
    return {
      entree: null,
      sorties: { out: node },
      noteOn(note, velocite, t) { node.port.postMessage({ y: 'on', n: note, v: velocite == null ? 1 : velocite, t }); },
      noteOff(note, t) { node.port.postMessage({ y: 'off', n: note, t }); },
      param(nom, valeur) { node.port.postMessage({ y: 'p', k: nom, v: valeur }); },
      params(objets) { node.port.postMessage({ y: 'P', p: objets }); },
      ctl(type, valeur) { node.port.postMessage({ y: type, v: valeur }); },
      toutesNotesOff(hard) { node.port.postMessage({ y: 'all', hard: hard ? 1 : 0 }); },
      sommeil(v) { node.port.postMessage({ y: 'sleep', v: v ? 1 : 0 }); },
      envoyer(message) { if (message) node.port.postMessage(message); },
      regler(nom, valeur) {
        if (nom === 'reglages') { node.port.postMessage({ y: 'P', p: valeur }); return; }
        if (nom === 'all') { node.port.postMessage({ y: 'all', hard: 0 }); return; }
        node.port.postMessage({ y: 'p', k: nom, v: valeur });
      },
      etat() { return { kind, parametres: reglages }; },
      liberer() { try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-21-sources-synthe', e); } },
    };
  }

  TA.definir({
    id: 'source.synthe',
    nom: 'Synthé',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    processeur: 'tb-synth',
    params: { reglages: { defaut: {} } },
    creer,
  });
  TA.creerSynthe = creer;
})(globalThis);
