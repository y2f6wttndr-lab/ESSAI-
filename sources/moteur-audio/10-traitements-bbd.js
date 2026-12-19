/* ===================== briques/traitements/bbd.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : BBD STÉRÉO
 *
 * Reprend le retard à seau de bits de 04-audio.js : deux lignes indépendantes
 * (panoramique -0,55 / +0,55), passe-haut 90 Hz, retard, passe-bas, saturation,
 * réinjection, LFO lent en opposition de phase. Le temps suit le tempo quand SYNC
 * est allumé (1/8 → 2 temps), sinon il est libre (10 ms → 2,4 s).
 *
 * C'est une brique d'effet « send » : son entrée reçoit les envois des tranches, sa
 * sortie rejoint le bus des retours. Elle ne touche jamais au signal sec.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, clamp, courbe } = TA.parametres;
  const BBDDIV = [1 / 8, 1 / 4, 3 / 8, 1 / 2, 3 / 4, 1, 1.5, 2];

  TA.definir({
    id: 'traitement.bbd',
    nom: 'BBD stéréo',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: {
      time: { defaut: 0.45, min: 0, max: 1 },
      fb: { defaut: 0.4, min: 0, max: 1 },
      tone: { defaut: 0.5, min: 0, max: 1 },
      ret: { defaut: 0.6, min: 0, max: 1 },
      mrate: { defaut: 0.3, min: 0, max: 1 },
      mdepth: { defaut: 0.2, min: 0, max: 1 },
      sync: { defaut: 1, min: 0, max: 1 },
      bpm: { defaut: 120, min: 20, max: 420 },
    },
    creer(ctx, options) {
      const p = Object.assign({ time: 0.45, fb: 0.4, tone: 0.5, ret: 0.6, mrate: 0.3, mdepth: 0.2, sync: 1, bpm: 120 }, options.params || {});
      const inG = ctx.createGain();
      const hp = ctx.createBiquadFilter();
      const dl = ctx.createDelay(3);
      const lp = ctx.createBiquadFilter();
      const sat = ctx.createWaveShaper();
      const fb = ctx.createGain();
      const ret = ctx.createGain();
      const pL = ctx.createStereoPanner();
      const out = ctx.createGain();

      const dl2 = ctx.createDelay(3);
      const lp2 = ctx.createBiquadFilter();
      const sat2 = ctx.createWaveShaper();
      const fb2 = ctx.createGain();
      const ret2 = ctx.createGain();
      const pR = ctx.createStereoPanner();

      const lfo = ctx.createOscillator();
      const mg = ctx.createGain();
      const mg2 = ctx.createGain();

      hp.type = 'highpass'; hp.frequency.value = 90;
      lp.type = 'lowpass'; lp2.type = 'lowpass';
      sat.curve = courbe(0.6); sat2.curve = courbe(0.6);
      pL.pan.value = -0.55; pR.pan.value = 0.55;

      inG.connect(hp);
      hp.connect(dl); dl.connect(lp); lp.connect(sat); sat.connect(fb); fb.connect(dl); sat.connect(ret); ret.connect(pL); pL.connect(out);
      hp.connect(dl2); dl2.connect(lp2); lp2.connect(sat2); sat2.connect(fb2); fb2.connect(dl2); sat2.connect(ret2); ret2.connect(pR); pR.connect(out);
      lfo.connect(mg); mg.connect(dl.delayTime);
      lfo.connect(mg2); mg2.connect(dl2.delayTime);
      lfo.start();

      const tempsRetard = () => clamp(p.sync ? BBDDIV[Math.min(7, Math.floor(p.time * 8))] * 60 / p.bpm : 0.02 * Math.pow(100, p.time), 0.01, 2.4);
      const appliquer = () => {
        const t = ctx.currentTime;
        const d = tempsRetard();
        lisser(dl.delayTime, d, 0.012, t);
        lisser(dl2.delayTime, Math.min(2.9, d * 1.012 + 0.013), 0.012, t);
        lisser(fb.gain, p.fb * 0.9, 0.012, t);
        lisser(fb2.gain, p.fb * 0.9, 0.012, t);
        lisser(lp.frequency, 600 * Math.pow(15, p.tone), 0.012, t);
        lisser(lp2.frequency, 600 * Math.pow(15, p.tone) * 0.92, 0.012, t);
        lisser(ret.gain, p.ret * 1.1, 0.012, t);
        lisser(ret2.gain, p.ret * 1.1, 0.012, t);
        lisser(lfo.frequency, 0.05 * Math.pow(160, p.mrate), 0.012, t);
        lisser(mg.gain, p.mdepth * 0.006, 0.012, t);
        lisser(mg2.gain, -p.mdepth * 0.006, 0.012, t);
        lisser(out.gain, 1, 0.012, t);
      };
      appliquer();

      return {
        entree: inG,
        sorties: { out },
        regler(nom, valeur, t) {
          if (nom === 'bpm') { p.bpm = clamp(+valeur, 20, 420); appliquer(); return; }
          if (nom in p) { p[nom] = +valeur; appliquer(); }
        },
        etat() {
          return { temps: tempsRetard(), fb: p.fb, tone: p.tone, ret: p.ret, mdepth: p.mdepth };
        },
        liberer() {
          try { lfo.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-10-traitements-bbd', e); }
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-10-traitements-bbd', e); }
          try { out.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-10-traitements-bbd', e); }
        },
      };
    },
  });
})(globalThis);

