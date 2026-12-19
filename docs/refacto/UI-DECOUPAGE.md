# Découpage UI et durcissement DOM

## Fichiers découpés

| Fichier d'origine | Lignes | Sources | Fragments |
|---|---:|---|---:|
| `interface/ui-pistes.js` | 1 536 | `sources/ui/ui-pistes/` | 4 |
| `interface/ui-fredonne.js` | 1 021 | `sources/ui/ui-fredonne/` | 2 |
| `moteur/modules/module-echantillons.js` | 807 | `sources/modules/module-echantillons/` | 2 |

Le troisième fichier n'était pas dans la liste initiale ; il a été trouvé par
le contrôle de seuil automatisé.

## Choix d'implémentation

Le plan prévoyait initialement plusieurs scripts et un état partagé en
namespace. Ces trois fichiers sont toutefois chacun une seule IIFE dont les
fonctions partagent une fermeture importante (écran, sons, micro, banques). Les
séparer en scripts runtime aurait demandé de déplacer cet état dans un objet
global et de réécrire de nombreux accès, sans couche de test DOM pour garantir
le rendu.

Le découpage est donc fait dans les sources, puis `outils/assembler.js`
reconstruit le fichier runtime. Le comportement de rendu est strictement
conservé : la concaténation des fragments a été comparée octet pour octet au
fichier d'origine avant l'ajout des en-têtes de génération. Les scripts chargés
par `index.html` restent les mêmes, dans le même ordre.

Le manifeste compte maintenant 8 cibles et 99 fragments. Le seuil de 800 lignes
s'applique aux sources manuscrites ; un test dans `outils/tester-socle.js`
refuse tout fichier manuscrit au-delà et exempte les cibles du manifeste.

## Durcissement de `h()`

- L'option `html` de `UI.h()` a été retirée : `h()` ne peut plus affecter
  `innerHTML` à partir d'une chaîne.
- Aucun appelant n'utilisait cette option.
- Le seul `innerHTML` direct restant est dans `interface/ui-faceplate.js` :
  c'est une chaîne statique, sans interpolation ni donnée utilisateur ; un
  commentaire le précise. Le reste de la fabrication DOM passe par des nœuds et
  `textContent`.

## Vérifications

- Assemblage : 8/8 cibles conformes.
- `node outils/verifier.js` : vert.
- `node outils/tester.js` : 10 suites vertes (assemblage, socle, midi, mémoire, aléatoire, audit aléatoire, audit répétition, inventaire, audit effets, audit routage).
- ESLint : 0 erreur.
- Chargement headless de `index.html` dans Edge : DOM non vide (179 056 octets),
  aucune erreur JavaScript `Uncaught`/`TypeError`/`ReferenceError`/`SyntaxError`.
- Revue tactile des écrans réels non effectuée ici ; à faire sur iPad/navigateur
  dans la campagne de validation finale.
