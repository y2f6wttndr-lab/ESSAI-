/* ===================== index.js ===================== */
/* TAMBOUR — MOTEUR AUDIO ISOLÉ · POINT D'ENTRÉE
 *
 *   const TA = require('./moteur-audio');           // Node
 *   <script src="moteur-audio/dist/tambour-audio.js"></script>   // navigateur
 *
 *   const { ctx, moteur } = await TA.creer({ qualite: 'haute' });
 *   moteur.noeud('s5').noteOn(60, 1, ctx.currentTime + 0.1);
 *
 * Le paquet ne dépend ni de l'interface, ni de l'état S du moteur d'origine, ni d'un
 * bundler. Les fichiers de briques s'enregistrent dans le registre au chargement.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  // En Node, on charge les sources dans l'ordre des dépendances. Dans le navigateur,
  // dist/tambour-audio.js est déjà assemblé : ces require n'existent pas.
  if (typeof module !== 'undefined' && module.exports && !TA.contrat) {
    const chemins = [
      './noyau/contrat.js',
      './noyau/parametres.js',
      './noyau/contexte.js',
      './noyau/worklet.js',
      './noyau/graphe.js',
      './noyau/analyse.js',
      './noyau/rendu.js',
      './briques/traitements/drive.js',
      './briques/traitements/dyn.js',
      './briques/traitements/bbd.js',
      './briques/traitements/reverb.js',
      './briques/traitements/tranche.js',
      './briques/traitements/effets-jeu.js',
      './briques/traitements/mastering.js',
      './briques/bus/somme.js',
      './briques/bus/gain.js',
      './briques/bus/retours.js',
      './briques/bus/sortie.js',
      './briques/analyse/vu.js',
      './briques/sources/reglages.js',
      './briques/sources/synthe.js',
      './briques/sources/batterie.js',
      './briques/sources/echantillons.js',
      './briques/sources/platine.js',
      './briques/sources/module.js',
      './plan/standard.js',
      './plan/dj.js',
    ];
    for (const c of chemins) require(c);
    // manifestes déconstruits (catalogue de modules)
    try {
      const fs = require('fs');
      const path = require('path');
      const base = path.join(__dirname, 'briques', 'sources', 'modules');
      const catalogue = JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8'));
      const modules = {};
      for (const m of catalogue.modules) {
        modules[m.id] = JSON.parse(fs.readFileSync(path.join(base, m.id, 'manifeste.json'), 'utf8'));
      }
      G.TB_AUDIO_MODULES = modules;
    } catch (e) { /* le paquet peut fonctionner sans catalogue (DSP embarqué dans le worklet) */ }
  }

  TA.version = '1.0.0-phase1';
  TA.FXDEF = Object.freeze({ lo: 0, mid: 0, mf: 0.5, hi: 0, flt: 0, res: 0.25, lfr: 0.5, lfd: 0, bits: 0, sr: 0, drv: 0, cmp: 0, crel: 0.35, out: 0.5, dmqf: 1000, dmqg: 0 });

  // Fabrique un contexte + un moteur monté. C'est le seul point qui connaît à la fois
  // le contexte, le worklet et le plan : les briques n'en savent rien.
  TA.creer = async function (opts) {
    opts = opts || {};
    const ctx = TA.contexte.creerContexte(opts);
    await TA.worklet.chargerWorklet(ctx, opts);
    const moteur = new TA.Moteur(ctx, {
      qualite: opts.qualite || 'haute',
      latence: opts.latence,
      horsLigne: false,
    });
    moteur.monter(opts.plan || TA.plan.standard());
    if (opts.demarrer !== false) await TA.worklet.assurerContexte(ctx, opts);
    return { ctx, moteur };
  };

  TA.liste = (famille) => TA.contrat.lister(famille).map((b) => ({
    id: b.id, nom: b.nom, famille: b.famille, entree: b.entree, sorties: b.sorties,
    params: Object.keys(b.params), processeur: b.processeur || null,
  }));

  TA.verifierContrat = (brique) => TA.contrat.verifier(brique);

  if (typeof module !== 'undefined' && module.exports) module.exports = TA;
})(globalThis);
