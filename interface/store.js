/* TAMBOUR·5 — accès centralisé aux petits réglages du navigateur.
 * Les noms physiques des clés existantes sont conservés. Les grosses données
 * (projet, bibliothèques, échantillons) restent dans leurs magasins IndexedDB.
 * Une erreur de stockage n'est jamais masquée : elle est journalisée et rendue
 * à l'appelant sous forme de booléen ou de valeur par défaut.
 */
const STORE = (() => {
  'use strict';
  const registre = new Map();

  function signaler(e) {
    if (typeof journal !== 'undefined' && journal.avertir) journal.avertir('store', e);
  }
  function disponible() {
    try { return typeof localStorage !== 'undefined' && !!localStorage; } catch (e) { return false; }
  }
  function cleValide(cle) {
    return typeof cle === 'string' && cle.length > 0;
  }

  function lireTexte(cle, defaut = null) {
    if (!cleValide(cle)) return defaut;
    if (!disponible()) return defaut;
    try {
      const v = localStorage.getItem(cle);
      return v == null ? defaut : v;
    } catch (e) {
      signaler(e);
      return defaut;
    }
  }
  function ecrireTexte(cle, valeur) {
    if (!cleValide(cle) || !disponible()) return false;
    try {
      localStorage.setItem(cle, String(valeur));
      return true;
    } catch (e) {
      signaler(e);
      return false;
    }
  }
  function retirer(cle) {
    if (!cleValide(cle) || !disponible()) return false;
    try {
      localStorage.removeItem(cle);
      return true;
    } catch (e) {
      signaler(e);
      return false;
    }
  }
  function lireJson(cle, defaut = null) {
    const brut = lireTexte(cle, null);
    if (brut == null) return defaut;
    try { return JSON.parse(brut); }
    catch (e) {
      signaler(e);
      return defaut;
    }
  }
  function ecrireJson(cle, valeur) {
    let texte;
    try { texte = JSON.stringify(valeur); }
    catch (e) {
      signaler(e);
      return false;
    }
    if (texte === undefined) {
      signaler(new Error('valeur non sérialisable pour ' + cle));
      return false;
    }
    return ecrireTexte(cle, texte);
  }

  // Registre facultatif : les clés historiques gardent leur nom, les nouvelles
  // clés doivent porter le préfixe tambour5.
  function declarer(cle, type = 'json') {
    if (typeof cle !== 'string' || !cle.startsWith('tambour5.')) {
      signaler(new Error('clé de stockage sans préfixe tambour5. : ' + cle));
      return false;
    }
    if (type !== 'json' && type !== 'texte') {
      signaler(new Error('type de stockage inconnu pour ' + cle + ' : ' + type));
      return false;
    }
    registre.set(cle, type);
    return true;
  }

  // Registre des clés existantes. Les fichiers gardent leurs constantes locales
  // pour un diff minimal, mais toute nouvelle clé passe par declarer().
  const CLEFS = Object.freeze({
    'tambour5.audio.test': 'json',
    'tambour5.dev.couleurs': 'json',
    'tambour5.dev.fonts': 'json',
    'tambour5.dev.journal': 'json',
    'tambour5.dev.learnLock': 'json',
    'tambour5.dev.petitsGraphs': 'texte',
    'tambour5.dev.surveille': 'texte',
    'tambour5.dev.suspects': 'json',
    'tambour5.dj': 'texte',
    'tambour5.dj.v1': 'json',
    'tambour5.duo': 'json',
    'tambour5.eco': 'texte',
    'tambour5.faceplate.cadres': 'json',
    'tambour5.faceplate.mode': 'texte',
    'tambour5.faceplate.temps': 'texte',
    'tambour5.interface.v1': 'json',
    'tambour5.latence.v3': 'texte',
    'tambour5.link': 'json',
    'tambour5.mapping.v1': 'json',
    'tambour5.metal': 'texte',
    'tambour5.midi': 'texte',
    'tambour5.niveau': 'texte',
    'tambour5.niveau.mesure': 'json',
    'tambour5.p4mode.repare': 'texte',
    'tambour5.p4propose': 'texte',
    'tambour5.parole.voix': 'json',
    'tambour5.qualite': 'texte',
    'tambour5.regulateur': 'texte',
    'tambour5.role': 'texte',
    'tambour5.rotation.v1': 'texte',
    'tambour5.sansdeco': 'texte',
    'tambour5.signature': 'texte',
    'tambour5.clavier.v1': 'json',
    'tambour5.skin': 'texte',
    'tambour5.smart.alias': 'json',
    'tambour5.sons.v1': 'json',
    'tambour5.tampon.vu': 'texte',
    'tambour5.v1': 'json'
  });
  for (const [cle, type] of Object.entries(CLEFS)) registre.set(cle, type);

  return {
    CLEFS, lireTexte, ecrireTexte, lireJson, ecrireJson, retirer, declarer,
    cles: () => Array.from(registre.keys())
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = STORE;
