# Sources — chaîne d'assemblage

Les sorties suivantes ne s'éditent pas à la main. Elles sont concaténées depuis
ce dossier par `outils/assembler.js` :

| Sortie assemblée | Sources | Fins de ligne |
|---|---|---|
| `moteur/moteur.js` | `sources/moteur/` | LF |
| `moteur/engine/tambour-audio.js` | `sources/moteur-audio/` | CRLF |
| `moteur/engine/worklet.js` | `sources/worklet/` | CRLF |
| `moteur/tb-synth-module.js` | `sources/tb-synth/` | CRLF |
| `moteur/synthe-worklet.js` | `sources/synthe-worklet/` | CRLF |
| `moteur/modules/module-echantillons.js` | `sources/modules/module-echantillons/` | CRLF |
| `interface/ui-pistes.js` | `sources/ui/ui-pistes/` | LF |
| `interface/ui-fredonne.js` | `sources/ui/ui-fredonne/` | LF |

`moteur/synthe-worklet.js` est piloté par l'assembleur bien que son en-tête ne
le déclare pas : il partage des processeurs avec les worklets générés, et sans
cette inclusion une correction des effets n'atteindrait pas le chemin réellement
chargé.

Les deux interfaces volumineuses partagent une seule fermeture : les séparer en
plusieurs scripts obligerait à déplacer leur état dans un objet global, sans
couche de test DOM pour garantir le rendu. Elles sont donc découpées en
fragments sources puis réassemblées. Le runtime reste un seul script par vue ;
le seuil de 800 lignes s'applique aux sources manuscrites, pas aux sorties
assemblées. Le module d'échantillons, closure unique de 807 lignes, suit la même
chaîne.

## Commandes

```sh
node outils/assembler.js            # écrit les sorties
node outils/assembler.js --check    # contrôle sans écrire, code 1 si écart
```

`outils/verifier.js` et `scripts/build-ipa.sh` appellent le contrôle en mode
`--check`. Modifier directement une sortie assemblée fait donc échouer la
vérification au lieu de produire une application incohérente.

## Règles

- Les fragments sont en UTF-8, sans BOM et en LF. Chaque fragment finit par un
  saut de ligne.
- La cible est la concaténation exacte des fragments, avec ses fins de ligne
  (voir `assemblage.json`). L'assembleur n'ajoute ni en-tête, ni date, ni hash.
- Un fragment identique partagé par plusieurs cibles n'existe qu'une fois.
  `sources/commun/effets-jeu.js` contient le processeur `tb-pfx` unique, partagé
  par les worklets `engine/worklet.js`, `synthe-worklet.js` et
  `moteur/tb-synth-module.js` ; les fragments DSP communs sont dans
  `sources/worklet/`. Le manifeste indique, pour chaque cible, la suite
  ordonnée des fragments. L'ancienne copie indentée
  `sources/tb-synth/10-effets-jeu.js` a été supprimée au lot 10.
- Le découpage initial a été obtenu sur les sorties d'origine, aux frontières
  des sections existantes, puis contrôlé octet pour octet avant toute
  modification.
- Le 2026-12-16, avant ce découpage, la copie de travail a été resynchronisée
  sur la version courante du dossier source : voir
  `docs/refacto/SYNCHRONISATION.md`.

## Emplacements des traitements principaux

- Moteur principal : `sources/moteur/` (34 fragments).
- Moteur audio isolé : `sources/moteur-audio/` (29 fragments).
- Worklet et effets : `sources/worklet/` et `sources/commun/`.
- Synthé de secours : `sources/tb-synth/` et `sources/synthe-worklet/`.
- Écran 8 pistes : `sources/ui/ui-pistes/` (6 fragments ; `01a-cube-visualiseur.js` = cube 3D et `01b-cube-morph.js` = cube 3D des formes d'onde).
- Fredonne → MIDI : `sources/ui/ui-fredonne/` (2 fragments).
- Module échantillons : `sources/modules/module-echantillons/` (2 fragments).
