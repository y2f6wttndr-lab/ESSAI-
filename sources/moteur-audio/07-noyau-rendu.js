/* ===================== noyau/rendu.js ===================== */
/* TAMBOUR — moteur audio isolé · RENDU HORS LIGNE
 *
 * Le même plan de briques sert au direct et au rendu (OfflineAudioContext) : c'est le
 * meilleur test d'isolation. Aucun besoin d'interface, aucun état global.
 *
 *   const buf = await TA.rendu.rendre(TA.plan.STANDARD, 8, {
 *     avant: (moteur, ctx) => { moteur.noeud('s5').noteOn(60, 1, 0.1); }
 *   });
 *   const blob = TA.rendu.wav(buf);
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  async function rendre(plan, secondes, opts) {
    opts = opts || {};
    const sec = Math.max(0.01, +secondes || 1);
    const ctx = TA.contexte.creerContexteHorsLigne(sec, { sampleRate: opts.sampleRate || 48000 });
    await TA.worklet.chargerWorklet(ctx, { url: opts.workletUrl, source: opts.workletSource });
    const moteur = new TA.Moteur(ctx, { qualite: opts.qualite || 'haute', horsLigne: true });
    moteur.monter(plan || TA.plan.STANDARD);
    if (typeof opts.avant === 'function') await opts.avant(moteur, ctx);
    let buffer;
    try { buffer = await ctx.startRendering(); }
    finally { moteur.liberer(); }
    return buffer;
  }

  function wav(buffer) {
    const ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate;
    const taille = 44 + n * ch * 2;
    const ab = new ArrayBuffer(taille);
    const v = new DataView(ab);
    let o = 0;
    const texte = (s) => { for (let i = 0; i < s.length; i++) v.setUint8(o++, s.charCodeAt(i)); };
    const u32 = (x) => { v.setUint32(o, x, true); o += 4; };
    const u16 = (x) => { v.setUint16(o, x, true); o += 2; };
    texte('RIFF'); u32(36 + n * ch * 2); texte('WAVE'); texte('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16); texte('data'); u32(n * ch * 2);
    const D = [...Array(ch)].map((_, k) => buffer.getChannelData(k));
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < ch; k++) {
        const x = Math.max(-1, Math.min(1, D[k][i]));
        v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  function stats(buffer) {
    let crête = 0, s2 = 0, nan = 0, n = 0;
    for (let k = 0; k < buffer.numberOfChannels; k++) {
      const d = buffer.getChannelData(k);
      for (let i = 0; i < d.length; i++) {
        const x = d[i];
        if (x !== x) { nan++; continue; }
        const a = Math.abs(x);
        if (a > crête) crête = a;
        s2 += x * x; n++;
      }
    }
    return { peak: +crête.toFixed(3), rmsDb: +(10 * Math.log10(s2 / Math.max(1, n) + 1e-12)).toFixed(1), nan };
  }

  TA.rendu = Object.freeze({ rendre, wav, stats });
})(globalThis);

