/* TAMBOUR·5 — APPARENCE : métal des faders (platine + chapeau + touches M / S / R / ■ de la tranche).
 * Les images sont générées par outils/gen_assets.py dans assets/<métal>/.
 * Le choix est gardé sur cet appareil (localStorage) et appliqué par l'attribut data-metal sur <html>.
 * Licence : GPL-3.0 (voir CREDITS.md). */
const METAL = (() => {
  'use strict';
  const KEY = 'tambour5.metal';
  const LIST = [
    ['argent', 'ARGENT'],
    ['or', 'OR'],
    ['laiton', 'LAITON'],
    ['cuivre', 'CUIVRE'],
    ['anodise', 'ANODISÉ'],
    ['titane', 'TITANE'],
    ['bronze', 'BRONZE'],
    ['emeraude', 'ÉMERAUDE'],
    ['rubis', 'RUBIS'],
    ['saphir', 'SAPHIR'],
    ['rose', 'OR ROSE'],
    ['arcenciel', 'ARC-EN-CIEL ANODISÉ'],
    ['blanc', 'BLANC'],
    ['noir', 'NOIR']
  ];
  const ids = LIST.map((x) => x[0]);
  const norm = (v) => (ids.indexOf(v) >= 0 ? v : 'argent');
  function apply(v) { v = norm(v); document.documentElement.setAttribute('data-metal', v); }
  function set(v) { v = norm(v); try { STORE.ecrireTexte(KEY, v); } catch (e) { /* rien */ } apply(v); }
  let cur = 'argent';
  try { cur = norm(STORE.lireTexte(KEY) || 'argent'); } catch (e) { /* rien */ }
  apply(cur);
  return { list: LIST.map(([id, n]) => ({ id, n })), cur: () => norm(document.documentElement.getAttribute('data-metal')), set, apply };
})();
