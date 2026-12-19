/* ===================== briques/sources/batterie.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : BATTERIE (lecteur de one-shots)
 *
 * Le moteur de batterie de TAMBOUR (www/moteur/batterie.js, TB_DRUM_DSP) rend des
 * échantillons hors ligne. Cette brique ne l'embarque pas : elle reçoit une fonction
 * de rendu (« fournisseur ») et se contente de déclencher, empiler, étouffer et
 * panoramiquer les sons. Le fournisseur peut être le moteur d'origine, un sampleur,
 * un serveur… c'est le point d'interchangeabilité.
 *
 *   source.batterie opts: { rendre(note, velocite, options) -> AudioBuffer | Float32Array | {buffer, rate} }
 *   source.coup(note, velocite, t, noteDeBase)
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp, lisser } = TA.parametres;

  function normaliserRendu(r, ctx) {
    if (!r) return null;
    if (G.AudioBuffer && r instanceof G.AudioBuffer) return { buffer: r, rate: 1 };
    if (r.buffer) return { buffer: r.buffer, rate: r.rate || 1 };
    if (r instanceof Float32Array || Array.isArray(r)) {
      const b = ctx.createBuffer(1, Math.max(1, r.length), ctx.sampleRate);
      if (b.copyToChannel) b.copyToChannel(r instanceof Float32Array ? r : Float32Array.from(r), 0);
      else {
        const d = b.getChannelData(0);
        for (let i = 0; i < r.length; i++) d[i] = r[i];
      }
      return { buffer: b, rate: 1 };
    }
    if (typeof r === 'object' && r.length) return { buffer: r, rate: 1 };
    return null;
  }

  TA.definir({
    id: 'source.batterie',
    nom: 'Batterie',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      pan: { defaut: 0, min: -1, max: 1 },
      poly: { defaut: 4, min: 1, max: 16 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, pan: 0, poly: 4 }, options.params || {});
      const sortie = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = p.pan;
      sortie.connect(pan);
      let fournisseur = typeof options.rendre === 'function' ? options.rendre : null;
      const actifs = [];

      function couper(entree, rl) {
        try { entree.gain.gain.setTargetAtTime(0, ctx.currentTime, rl || 0.004); } catch (e) { entree.gain.gain.value = 0; }
        try { entree.src.stop(ctx.currentTime + (rl || 0.004) * 8); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-22-sources-batterie', e); }
      }

      return {
        entree: null,
        sorties: { out: pan, gain: sortie },
        brancher(fn) { fournisseur = typeof fn === 'function' ? fn : null; },
        coup(note, velocite, t, noteDeBase) {
          if (!fournisseur) return false;
          const r = normaliserRendu(fournisseur(note, velocite == null ? 1 : velocite, { noteDeBase: noteDeBase || 0 }), ctx);
          if (!r) return false;
          const src = ctx.createBufferSource();
          src.buffer = r.buffer;
          if (r.rate !== 1) src.playbackRate.value = r.rate;
          const g = ctx.createGain();
          g.gain.value = clamp(velocite == null ? 1 : velocite, 0, 1.5) * p.gain;
          src.connect(g);
          g.connect(sortie);
          const quand = Math.max(t == null ? ctx.currentTime : t, ctx.currentTime);
          src.start(quand);
          const entree = { src, gain: g };
          actifs.push(entree);
          while (actifs.length > p.poly) couper(actifs.shift(), 0.004);
          src.onended = () => { const i = actifs.indexOf(entree); if (i >= 0) actifs.splice(i, 1); };
          return true;
        },
        jouer(note, velocite, t, noteDeBase) { return this.coup(note, velocite, t, noteDeBase); },
        toutesNotesOff() { while (actifs.length) couper(actifs.shift(), 0.006); },
        regler(nom, valeur) {
          if (!(nom in p)) return;
          p[nom] = nom === 'pan' ? clamp(+valeur, -1, 1) : +valeur;
          if (nom === 'gain') lisser(sortie.gain, p.gain, 0.012, ctx.currentTime);
          if (nom === 'pan') lisser(pan.pan, p.pan, 0.012, ctx.currentTime);
        },
        etat() { return { actifs: actifs.length, gain: p.gain, pan: p.pan, fournisseur: !!fournisseur }; },
        liberer() {
          this.toutesNotesOff();
          try { sortie.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-22-sources-batterie', e); }
          try { pan.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-22-sources-batterie', e); }
        },
      };
    },
  });
})(globalThis);

