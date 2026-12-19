# Resynchronisation de la copie de travail

Date : 2026-12-16, avant le découpage A0.

## Constat

La copie `PROTOPORTRAIT-REFACTO` fournie avait été faite à partir d'un état
antérieur du projet. Le dossier source contenait des modifications plus
récentes, datées jusqu'au 2026-12-16 17:30, dont :

- les tableaux d'effets `PFXCONT`/`PFXTAIL` à 18 entrées et le cas 17 (SLICE) ;
- les évolutions des réglages d'effets et de leurs libellés ;
- les évolutions de l'interface (clavier, effets, mémoire, pistes, etc.) ;
- la prise en charge de `avecDJ` dans le graphe audio ;
- des pages de démonstration `fredonne-integre.html`, `menus-integre.html` et
  une version plus récente de `clavier-integre.html`.

Travailler sur la copie sans la mettre à jour aurait fait perdre ces
modifications et produit un refactor sur une base obsolète.

## Synchronisation effectuée

Les 23 fichiers de production concernés ont été recopiés depuis l'original
vers la copie, uniquement dans `PROTOPORTRAIT-REFACTO` :

`.gitignore`, `clavier-integre.html`, `fredonne-integre.html`,
`menus-integre.html`, `interface/{controle,params,ui-base,ui-clavier,ui-dj,ui-effets,ui-faceplate,ui-fredonne,ui-memoire,ui-parole,ui-pistes,ui-sampler}.js`,
`interface/{lisibilite,style}.css`, `moteur/modules/module-tts.js`,
`moteur/engine/worklet.js`, `moteur/moteur.js`, `moteur/synthe-worklet.js`,
`moteur/tb-synth-module.js`.

`moteur/engine/tambour-audio.js` était déjà identique et n'a pas été recopié.
Les documents racine du dossier source sont déjà présents dans `docs/plans/`
et n'ont pas été dupliqués. `clavier-rgb-temp.html`, `tambour-batterie.html` et
`.tmp/` restent exclus de la copie.

Le travail A0 déjà commencé a été refait sur cette base : sources, manifeste
et unités de contrôle. Les trois outils déjà adaptés (`outils/verifier.js`,
`package.json`, `scripts/build-ipa.sh`) ont conservé leurs ajouts A0 ; ils
n'avaient pas d'autre écart avec l'original.

## Portes après synchronisation

- `node outils/assembler.js --check` : 5 sorties conformes.
- `node outils/verifier.js` : code 0.
- `node outils/tester-memoire.js` : code 0.
- Sorties générées comparées à l'original : identiques octet pour octet au
  moment du découpage.
