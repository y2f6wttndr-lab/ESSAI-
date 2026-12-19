/* ===================== noyau/worklet.js ===================== */
/* TAMBOUR — moteur audio isolé · CHARGEMENT DU WORKLET
 *
 * Le worklet n'est plus un texte construit à la volée avec Function.toString() :
 * il est assemblé une fois par moteur-audio/outils/assembler.js dans
 * moteur-audio/dist/worklet.js (processeurs + DSP des modules), puis chargé par URL.
 *
 * Trois essais, dans l'ordre, pour les mêmes raisons que le moteur d'origine :
 *   1. l'URL du fichier (fonctionne en http/https et sur une page servie) ;
 *   2. le texte récupéré puis transformé en Blob (politiques qui refusent l'URL) ;
 *   3. le même texte en data: (file://, blob: interdit).
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const prets = new WeakMap();
  let texteEnCache = null;

  const URL_DEFAUT = 'moteur-audio/dist/worklet.js';

  async function lireTexte(url) {
    if (texteEnCache) return texteEnCache;
    if (typeof fetch !== 'function') throw new Error('fetch indisponible pour relire le worklet');
    const r = await fetch(url, { cache: 'force-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' en lisant ' + url);
    texteEnCache = await r.text();
    return texteEnCache;
  }

  function urlBlob(src) {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return null;
    return URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
  }

  async function chargerWorklet(ctx, opts) {
    opts = opts || {};
    if (prets.get(ctx)) return true;
    if (!ctx.audioWorklet) throw new Error('AudioWorklet indisponible (navigateur trop ancien ou page non sécurisée)');
    const url = opts.url || URL_DEFAUT;
    const erreurs = [];
    const source = opts.source || null;

    // 1. source fournie explicitement (fichier unique, page sans URL de worklet) :
    //    Blob puis data:. On ne tente pas l'URL d'abord, qui peut rester en attente
    //    quand la page est ouverte en file://.
    if (source) {
      const b = urlBlob(source);
      if (b) {
        try { await ctx.audioWorklet.addModule(b); prets.set(ctx, 1); URL.revokeObjectURL && URL.revokeObjectURL(b); return true; }
        catch (e) { erreurs.push(e); URL.revokeObjectURL && URL.revokeObjectURL(b); }
      }
      try {
        await ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(source));
        prets.set(ctx, 1);
        return true;
      } catch (e) { erreurs.push(e); }
    }

    // 2. URL directe
    try { await ctx.audioWorklet.addModule(url); prets.set(ctx, 1); return true; }
    catch (e) { erreurs.push(e); }

    // 3. texte récupéré par fetch → Blob → data:
    let texte = source;
    if (!texte) {
      try { texte = await lireTexte(url); }
      catch (e) { erreurs.push(e); }
    }
    if (texte) {
      const b = urlBlob(texte);
      if (b) {
        try { await ctx.audioWorklet.addModule(b); prets.set(ctx, 1); URL.revokeObjectURL && URL.revokeObjectURL(b); return true; }
        catch (e) { erreurs.push(e); URL.revokeObjectURL && URL.revokeObjectURL(b); }
      }
      try {
        await ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(texte));
        prets.set(ctx, 1);
        return true;
      } catch (e) { erreurs.push(e); }
    }

    throw new Error('Chargement du worklet impossible : ' + erreurs.map((e) => e && e.message ? e.message : String(e)).join(' / '));
  }

  async function assurerContexte(ctx, opts) {
    if (ctx.state !== 'running' && ctx.resume) {
      try { await ctx.resume(); } catch (e) { /* certains navigateurs refusent sans geste */ }
    }
    return ctx;
  }

  TA.worklet = Object.freeze({
    URL_DEFAUT,
    chargerWorklet,
    assurerContexte,
    dejaCharge: (ctx) => !!prets.get(ctx),
    oublier: (ctx) => { prets.delete(ctx); texteEnCache = null; },
  });
})(globalThis);

