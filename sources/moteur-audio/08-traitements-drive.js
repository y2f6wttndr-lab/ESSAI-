/* ===================== briques/traitements/drive.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : DRIVE (saturation)
 *
 * Reprend mkDrive() de sources/moteur/04-audio.js : chaîne sèche parallèle à une
 * branche saturée (WaveShaper suréchantillonné). La branche saturée n'est connectée
 * que lorsque le drive sert : neuf tranches au repos ne calculent rien.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, courbe } = TA.parametres;

  TA.definir({
    id: 'traitement.drive',
    nom: 'Drive',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: {
      drive: { defaut: 0, min: 0, max: 1, unite: '0..1' },
    },
    creer(ctx, options) {
      const horsLigne = !!(options.horsLigne || (G.OfflineAudioContext && ctx instanceof G.OfflineAudioContext));
      const eco = options.qualite === 'basse' || !!(options.params && options.params.eco);
      const i = ctx.createGain();
      const dry = ctx.createGain();
      const pre = ctx.createGain();
      const sh = ctx.createWaveShaper();
      const wet = ctx.createGain();
      const o = ctx.createGain();

      sh.curve = courbe(3);
      sh.oversample = eco ? 'none' : '2x';
      wet.gain.value = 0;
      i.connect(dry); dry.connect(o);
      pre.connect(sh); sh.connect(wet); wet.connect(o);

      let branche = false;
      let minuterie = 0;
      const set = (d) => {
        if (d > 0.0005) {
          if (minuterie) { clearTimeout(minuterie); minuterie = 0; }
          if (!branche) { branche = true; i.connect(pre); }
        }
        lisser(dry.gain, 1 - d, 0.012, ctx.currentTime);
        lisser(pre.gain, (1 + d * 12) / 3, 0.012, ctx.currentTime);
        lisser(wet.gain, d * 0.8, 0.012, ctx.currentTime);
        if (d <= 0.0005 && branche && !minuterie) {
          if (horsLigne) { branche = false; try { i.disconnect(pre); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); } }
          else {
            minuterie = setTimeout(() => {
              minuterie = 0;
              if (branche && wet.gain._tv <= 0.0005 * 0.8) { branche = false; try { i.disconnect(pre); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); } }
            }, 300);
          }
        }
      };
      const d0 = options.params.drive;
      if (d0 > 0) { branche = true; i.connect(pre); }
      lisser(dry.gain, 1 - d0, 0.012, ctx.currentTime);
      lisser(pre.gain, (1 + d0 * 12) / 3, 0.012, ctx.currentTime);
      lisser(wet.gain, d0 * 0.8, 0.012, ctx.currentTime);

      return {
        entree: i,
        sorties: { out: o },
        regler(nom, valeur) {
          if (nom === 'drive') set(+valeur);
          else if (nom === 'eco') { sh.oversample = valeur ? 'none' : '2x'; }
        },
        etat() { return { drive: wet.gain._tv || 0, branche }; },
        liberer() {
          if (minuterie) clearTimeout(minuterie);
          try { i.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); }
          try { o.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); }
        },
      };
    },
  });
})(globalThis);

