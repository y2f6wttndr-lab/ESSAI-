/* ===================== briques/traitements/tranche.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : TRANCHE DE PISTE
 *
 * C'est le cœur du routage : une tranche reçoit un instrument (source), applique le
 * filtre de piste (batterie), le drive, l'insert tb-ins (EQ 3 bandes, filtre+LFO,
 * grain, drive, compresseur), puis répartit :
 *
 *   entrée → [filtre] → drive → tb-ins → niveau ─┬→ envoi  (BBD, post-fader, pré-pan)
 *                                                └→ pan ─┬→ out  (sec → bus)
 *                                                        ├→ fx   (mouillé → effets de jeu)
 *                                                        └→ vu   (analyseur, après le pan)
 *
 * « out » et « fx » sont dosés en opposition (jamais 1 tous les deux) : c'est le
 * réglage PFX de la tranche. Le plan décide où vont « out » et « fx » (bus batterie,
 * somme, bus FX) : la tranche ne connaît pas sa destination.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, clamp, courbeFader } = TA.parametres;
  const FXDEF = { lo: 0, mid: 0, mf: 0.5, hi: 0, flt: 0, res: 0.25, lfr: 0.5, lfd: 0, bits: 0, sr: 0, drv: 0, cmp: 0, crel: 0.35, out: 0.5, dmqf: 1000, dmqg: 0 };

  TA.definir({
    id: 'traitement.tranche',
    nom: 'Tranche de piste',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out', 'fx', 'envoi', 'vu'],
    processeur: 'tb-ins',
    params: {
      drive: { defaut: 0, min: 0, max: 1 },
      send: { defaut: 0, min: 0, max: 1 },
      level: { defaut: 0.7, min: 0, max: 1 },
      fcurve: { defaut: 0, min: 0, max: 1 },
      pan: { defaut: 0, min: -1, max: 1 },
      cutoff: { defaut: 20000, min: 20, max: 22050, unite: 'Hz' },
      filtre: { defaut: 0, min: 0, max: 2 },
      pfx: { defaut: 0, min: 0, max: 1 },
      bpm: { defaut: 120, min: 20, max: 420 },
      fx: { defaut: Object.assign({}, FXDEF) },
    },
    creer(ctx, options) {
      const p = Object.assign({
        drive: 0, send: 0, level: 0.7, fcurve: 0, pan: 0, cutoff: 20000, filtre: 0, pfx: 0, bpm: 120,
        fx: Object.assign({}, FXDEF),
      }, options.params || {});
      const type = options.kind || options.type || 'synthe';
      const estBatterie = type === 'drum';

      const inp = ctx.createGain();
      const flt = estBatterie ? ctx.createBiquadFilter() : null;
      if (flt) { flt.Q.value = 0.707; flt.type = ['lowpass', 'bandpass', 'highpass'][p.filtre | 0] || 'lowpass'; }
      const driveBrique = TA.contrat.obtenir('traitement.drive');
      const drive = driveBrique.creer(ctx, { params: { drive: p.drive }, qualite: options.qualite, horsLigne: options.horsLigne });

      const ins = new AudioWorkletNode(ctx, 'tb-ins', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: Object.assign({}, FXDEF, p.fx), bpm: p.bpm, t0: 0 },
      });
      const send = ctx.createGain();
      const lvl = ctx.createGain();
      const pan = ctx.createStereoPanner();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const vu = ctx.createAnalyser();
      vu.fftSize = 2048;

      if (flt) { inp.connect(flt); flt.connect(drive.entree); } else inp.connect(drive.entree);
      drive.sorties.out.connect(ins);
      // [ENVOI] le départ BBD/réverb est POST-FADER : baisser le fader (ou le mettre à zéro) coupe aussi
      // l'envoi. Avant, il était pré-fader : une piste à 0 % continuait d'alimenter le delay et la réverb.
      ins.connect(lvl);
      lvl.connect(send);
      lvl.connect(pan);
      pan.connect(dry); pan.connect(wet); pan.connect(vu);

      const appliquer = () => {
        const t = ctx.currentTime;
        if (flt) lisser(flt.frequency, Math.min(p.cutoff, ctx.sampleRate * 0.45), 0.012, t);
        lisser(send.gain, p.send * p.send, 0.012, t);
        // [COURBE FADER] le niveau est la position du fader ; la courbe choisie dans RÉGLAGES › DÉVELOPPEUR
        // transforme cette position en gain (DOUCE par défaut, SCRATCH aux extrémités). Le gain vaut exactement
        // le pourcentage de la courbe : 10 % → 0,05 · 25 % → 0,15 · 50 % → 0,25 · 75 % → 0,50 · 100 % → 1.
        lisser(lvl.gain, courbeFader(p.level, p.fcurve), 0.012, t);
        lisser(pan.pan, p.pan, 0.012, t);
        lisser(dry.gain, 1 - p.pfx, 0.012, t);
        lisser(wet.gain, p.pfx, 0.012, t);
      };
      appliquer();
      drive.regler('drive', p.drive);

      return {
        entree: inp,
        pan,   // [DÉMASQUAGE] point d'insertion des cloches : entre pan et dry/wet (dmqPose, moteur.js)
        sorties: { out: dry, fx: wet, envoi: send, vu },
        regler(nom, valeur, t) {
          // un objet { drive, send, level, pan, cutoff, filtre… } règle chaque clé (applyParams l'envoie ainsi)
          if (nom && typeof nom === 'object') { for (const k in nom) this.regler(k, nom[k], t); return; }
          if (nom === 'fx') {
            const nf = Object.assign({}, p.fx, valeur || {});
            let change = false;
            for (const k in nf) if (nf[k] !== p.fx[k]) { change = true; break; }
            p.fx = nf;
            if (change) ins.port.postMessage({ y: 'P', p: p.fx });
            return;
          }
          if (nom === 'bpm') {
            const b = clamp(+valeur, 20, 420);
            if (p.bpm === b) return;
            p.bpm = b;
            ins.port.postMessage({ y: 'clk', bpm: p.bpm });
            return;
          }
          if (nom === 'filtre') {
            p.filtre = clamp(+valeur, 0, 2);
            if (flt) flt.type = ['lowpass', 'bandpass', 'highpass'][p.filtre | 0] || 'lowpass';
            return;
          }
          if (nom === 'drive') { p.drive = clamp(+valeur); drive.regler('drive', p.drive); return; }
          if (!(nom in p)) return;
          p[nom] = +valeur;
          appliquer();
        },
        envoyer(message) { if (message) ins.port.postMessage(message); },
        etat() {
          return {
            type, drive: p.drive, send: p.send, level: p.level, pfx: p.pfx,
            cutoff: flt ? flt.frequency.value : null, pan: p.pan,
          };
        },
        liberer() {
          try { inp.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { dry.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { wet.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { send.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { vu.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { ins.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { drive.liberer(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
        },
      };
    },
  });
})(globalThis);
