/* ===================== briques/sources/echantillons.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : ÉCHANTILLONS
 *
 * Un lecteur d'échantillons simple, interchangeable avec la batterie ou le synthé :
 * même entrée (aucune), même sortie (stéréo). Les tampons sont fournis par l'appelant
 * (banque, enregistrement, import de fichier) ; la brique ne connaît que la note et la
 * vitesse de lecture.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp, lisser } = TA.parametres;

  TA.definir({
    id: 'source.echantillons',
    nom: 'Échantillons',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      racine: { defaut: 60, min: 0, max: 127 },
      boucle: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, racine: 60, boucle: 0 }, options.params || {});
      const sortie = ctx.createGain();
      sortie.gain.value = p.gain;
      const banque = new Map();
      if (options.buffers) for (const k in options.buffers) banque.set(+k, options.buffers[k]);
      const actifs = [];

      function tamponPour(note) {
        if (banque.has(note)) return { buffer: banque.get(note), note };
        let meilleur = null;
        for (const [k] of banque) if (meilleur == null || Math.abs(k - note) < Math.abs(meilleur - note)) meilleur = k;
        return meilleur == null ? null : { buffer: banque.get(meilleur), note: meilleur };
      }

      return {
        entree: null,
        sorties: { out: sortie },
        charger(note, buffer) { banque.set(+note, buffer); },
        retirer(note) { banque.delete(+note); },
        joue(note, velocite, t) {
          const c = tamponPour(note);
          if (!c) return false;
          const src = ctx.createBufferSource();
          src.buffer = c.buffer;
          src.playbackRate.value = Math.pow(2, (note - c.note) / 12);
          if (p.boucle) src.loop = true;
          const g = ctx.createGain();
          g.gain.value = clamp(velocite == null ? 1 : velocite, 0, 1.5) * p.gain;
          src.connect(g); g.connect(sortie);
          src.start(Math.max(t == null ? ctx.currentTime : t, ctx.currentTime));
          const e = { src, gain: g };
          actifs.push(e);
          src.onended = () => { const i = actifs.indexOf(e); if (i >= 0) actifs.splice(i, 1); };
          return true;
        },
        toutesNotesOff() { for (const e of actifs.splice(0)) { try { e.src.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-23-sources-echantillons', e); } } },
        regler(nom, valeur) {
          if (!(nom in p)) return;
          p[nom] = +valeur;
          if (nom === 'gain') lisser(sortie.gain, p.gain, 0.012, ctx.currentTime);
        },
        etat() { return { tampons: banque.size, actifs: actifs.length, gain: p.gain }; },
        liberer() {
          this.toutesNotesOff();
          try { sortie.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-23-sources-echantillons', e); }
        },
      };
    },
  });
})(globalThis);
