/* ===================== briques/sources/platine.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : PLATINE (lecteur DJ simplifié)
 *
 * Version isolée et minimale d'une platine : lecture d'un tampon stéréo à vitesse
 * variable, boucle, deux sorties (sec / effets) en opposition, comme le croisement
 * dry/fx de la platine tb-deck. Le timecode vinyle, la PLL de phase et le DVS restent
 * dans le processeur tb-deck d'origine (voir docs/MODULES.md) : cette brique montre
 * comment le plan DJ accueille une platine sans rien changer au reste.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp, lisser } = TA.parametres;

  TA.definir({
    id: 'source.platine',
    nom: 'Platine',
    famille: 'source',
    entree: null,
    sorties: ['out', 'fx'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      vitesse: { defaut: 1, min: 0.25, max: 4 },
      fx: { defaut: 0, min: 0, max: 1 },
      boucle: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, vitesse: 1, fx: 0, boucle: 0 }, options.params || {});
      const inG = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      inG.connect(dry); inG.connect(wet);
      let buffer = options.buffer || null;
      let src = null;
      let debut = 0;

      function brancher() {
        if (src) return;
        if (!buffer) return;
        src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = p.vitesse;
        src.loop = !!p.boucle;
        src.connect(inG);
      }
      function appliquer() {
        const t = ctx.currentTime;
        lisser(inG.gain, p.gain, 0.012, t);
        lisser(dry.gain, 1 - p.fx, 0.012, t);
        lisser(wet.gain, p.fx, 0.012, t);
        if (src) lisser(src.playbackRate, p.vitesse, 0.02, t);
      }
      appliquer();

      return {
        entree: null,
        sorties: { out: dry, fx: wet },
        charger(b) { buffer = b; if (src) { try { src.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); } src = null; } },
        jouer(t) {
          brancher();
          if (!src) return false;
          try { src.start(Math.max(t == null ? ctx.currentTime : t, ctx.currentTime)); } catch (e) { return false; }
          debut = t == null ? ctx.currentTime : t;
          return true;
        },
        arreter() { if (src) { try { src.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); } src = null; } },
        position() { return src ? Math.max(0, ctx.currentTime - debut) * p.vitesse : 0; },
        regler(nom, valeur) {
          if (nom === 'vitesse') { p.vitesse = clamp(+valeur, 0.25, 4); appliquer(); return; }
          if (!(nom in p)) return;
          p[nom] = nom === 'boucle' ? (valeur ? 1 : 0) : nom === 'fx' ? clamp(+valeur) : +valeur;
          if (src && nom === 'boucle') src.loop = !!p.boucle;
          appliquer();
        },
        etat() { return { charge: !!buffer, joue: !!src, vitesse: p.vitesse, fx: p.fx }; },
        liberer() {
          this.arreter();
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); }
          try { dry.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); }
          try { wet.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); }
        },
      };
    },
  });
})(globalThis);

