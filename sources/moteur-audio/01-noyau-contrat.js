/* ===================== noyau/contrat.js ===================== */
/* TAMBOUR — moteur audio isolé · CONTRAT DES BRIQUES
 *
 * Une brique est une unité sonore interchangeable : une source, un traitement, un bus
 * ou une analyse. Le moteur ne connaît que ce contrat ; il ne sait pas ce qu'il y a
 * dedans. Remplacer une réverbération à convolution par une réverbération à réseau,
 * ou un synthé par un module, ne demande donc aucune modification du graphe.
 *
 *   {
 *     id:        'traitement.reverb'          identifiant unique, stable
 *     nom:       'Réverbération'              nom affiché
 *     famille:   'source' | 'traitement' | 'bus' | 'analyse' | 'horloge'
 *     entree:    null | { canaux: 1 | 2 }     null pour une source
 *     sorties:   ['out', ...]                 ports de sortie nommés
 *     params:    { nom: { defaut, min?, max?, unite? } }
 *     processeur:'tb-reverb'                  optionnel : processeur worklet utilisé
 *     creer(ctx, options) -> instance
 *   }
 *
 * Une instance rend obligatoirement :
 *   { entree, sorties: { out: AudioNode, ... }, regler(nom, valeur, t), liberer() }
 * et peut rendre : envoyer(message), etat(), noteOn(...), coup(...).
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const FAMILLES = Object.freeze(['source', 'traitement', 'bus', 'analyse', 'horloge']);
  const registre = new Map();

  class ErreurBrique extends Error {
    constructor(message) { super(message); this.name = 'ErreurBrique'; }
  }

  function estObjet(x) { return x && typeof x === 'object' && !Array.isArray(x); }

  function verifier(b) {
    if (!estObjet(b)) throw new ErreurBrique('une brique doit être un objet');
    if (typeof b.id !== 'string' || !/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(b.id)) {
      throw new ErreurBrique('id invalide (attendu : famille.nom, minuscules) : ' + String(b.id));
    }
    if (typeof b.nom !== 'string' || !b.nom) throw new ErreurBrique(b.id + ' : nom manquant');
    if (!FAMILLES.includes(b.famille)) throw new ErreurBrique(b.id + ' : famille inconnue ' + String(b.famille));
    if (b.famille === 'source') {
      if (b.entree) throw new ErreurBrique(b.id + ' : une source ne doit pas avoir d\'entrée');
    } else if (!estObjet(b.entree) || ![1, 2].includes(b.entree.canaux)) {
      throw new ErreurBrique(b.id + ' : entrée invalide (null pour une source, sinon { canaux: 1|2 })');
    }
    if (b.sorties != null) {
      if (!Array.isArray(b.sorties) || !b.sorties.length || b.sorties.some((s) => typeof s !== 'string')) {
        throw new ErreurBrique(b.id + ' : sorties doit être une liste de noms');
      }
      if (new Set(b.sorties).size !== b.sorties.length) throw new ErreurBrique(b.id + ' : noms de sortie en double');
      if (!b.sorties.includes('out')) throw new ErreurBrique(b.id + ' : la sortie « out » est obligatoire');
    }
    if (b.params != null) {
      if (!estObjet(b.params)) throw new ErreurBrique(b.id + ' : params doit être un objet');
      for (const k in b.params) {
        const p = b.params[k];
        if (!estObjet(p)) throw new ErreurBrique(b.id + '.' + k + ' : description de paramètre invalide');
        if (!('defaut' in p)) throw new ErreurBrique(b.id + '.' + k + ' : defaut manquant');
        if (p.min != null && p.max != null && p.min > p.max) throw new ErreurBrique(b.id + '.' + k + ' : min > max');
      }
    }
    if (typeof b.creer !== 'function') throw new ErreurBrique(b.id + ' : creer() manquant');
    return b;
  }

  function definir(b) {
    verifier(b);
    const ancienne = registre.get(b.id);
    if (ancienne && ancienne !== b) throw new ErreurBrique('brique déjà définie : ' + b.id);
    // valeurs par défaut normalisées, sans muter la définition de l'auteur
    const propre = Object.assign({}, b, {
      sorties: Object.freeze((b.sorties || ['out']).slice()),
      params: Object.freeze(Object.assign({}, b.params || {})),
    });
    Object.freeze(propre);
    registre.set(b.id, propre);
    return propre;
  }

  function obtenir(id) {
    const b = registre.get(id);
    if (!b) throw new ErreurBrique('brique inconnue : ' + id + ' (disponibles : ' + [...registre.keys()].join(', ') + ')');
    return b;
  }

  function lister(famille) {
    const out = [];
    for (const b of registre.values()) if (!famille || b.famille === famille) out.push(b);
    return out;
  }

  function valeursParDefaut(b) {
    const o = {};
    for (const k in b.params) o[k] = b.params[k].defaut;
    return o;
  }

  TA.contrat = Object.freeze({
    FAMILLES,
    verifier,
    definir,
    obtenir,
    lister,
    valeursParDefaut,
    ids: () => [...registre.keys()],
    taille: () => registre.size,
    ErreurBrique,
  });
  // raccourcis d'écriture pour les fichiers de briques
  TA.definir = definir;
  TA.obtenir = obtenir;
})(globalThis);

