/* ===================== briques/traitements/reverb.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : RÉVERBÉRATION À CONVOLUTION
 *
 * Reprend la réverbération de 04-audio.js : passe-haut 120 Hz, pré-retard 0–75 ms,
 * réponse impulsionnelle fabriquée en JS (taille 0,3 → 5,5 s, amortissement), puis
 * convolution. La brique peut être remplacée à chaud par une réverbération à réseau
 * (même entrée, même sortie) sans changer le plan.
 *
 * La fabrication de l'IR est un calcul lourd : elle n'a lieu que lorsque la taille ou
 * l'amortissement changent. En qualité basse/moyenne, la longueur est plafonnée
 * (1,6 s / 3 s) comme dans le moteur d'origine — sauf en rendu hors ligne.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, clamp } = TA.parametres;

  function longueurRev(size) { return 0.3 + size * size * 5.2; }

  function faireIR(ctx, sampleRate, size, damp, qualite) {
    const horsLigne = !!(G.OfflineAudioContext && ctx instanceof G.OfflineAudioContext);
    let L = longueurRev(size);
    if (!horsLigne) {
      if (qualite === 'basse') L = Math.min(1.6, L);
      else if (qualite === 'moyenne') L = Math.min(3, L);
    }
    const n = Math.ceil(L * sampleRate);
    const b = ctx.createBuffer(2, n, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const a = 0.08 + 0.9 * Math.pow(1 - damp, 0.7) * (1 - t * damp);
        lp += Math.max(0.02, a) * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - t, 2.2 + size * 0.6) * (i < sampleRate * 0.004 ? i / (sampleRate * 0.004) : 1);
      }
    }
    return b;
  }

  TA.definir({
    id: 'traitement.reverb',
    nom: 'Réverbération',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: {
      size: { defaut: 0.45, min: 0, max: 1 },
      damp: { defaut: 0.5, min: 0, max: 1 },
      pre: { defaut: 0.15, min: 0, max: 1 },
      ret: { defaut: 0.35, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ size: 0.45, damp: 0.5, pre: 0.15, ret: 0.35 }, options.params || {});
      const inG = ctx.createGain();
      const hp = ctx.createBiquadFilter();
      const pre = ctx.createDelay(0.5);
      const conv = ctx.createConvolver();
      const ret = ctx.createGain();

      hp.type = 'highpass'; hp.frequency.value = 120;
      inG.connect(hp); hp.connect(pre); pre.connect(conv); conv.connect(ret);

      let cle = '';
      const fabriquer = () => {
        const k = Math.round(p.size * 50) + ',' + Math.round(p.damp * 50);
        if (k === cle && conv.buffer) return;
        cle = k;
        conv.buffer = faireIR(ctx, ctx.sampleRate, p.size, p.damp, options.qualite);
      };
      const appliquer = (recalcul) => {
        const t = ctx.currentTime;
        if (recalcul) fabriquer();
        lisser(pre.delayTime, p.pre * 0.25, 0.012, t);
        lisser(ret.gain, p.ret * p.ret * 1.6, 0.012, t);
      };
      fabriquer();
      appliquer(false);

      return {
        entree: inG,
        sorties: { out: ret },
        regler(nom, valeur) {
          if (!(nom in p)) return;
          const v = clamp(+valeur);
          if (p[nom] === v) return;
          p[nom] = v;
          appliquer(nom === 'size' || nom === 'damp');
        },
        etat() { return { taille: longueurRev(p.size), damp: p.damp, pre: p.pre * 0.25, ret: p.ret * p.ret * 1.6 }; },
        liberer() {
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-11-traitements-reverb', e); }
          try { ret.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-11-traitements-reverb', e); }
          try { conv.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-11-traitements-reverb', e); }
        },
      };
    },
  });
})(globalThis);
