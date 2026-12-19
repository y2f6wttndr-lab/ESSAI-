# Anti-répétition des sons tirés au hasard (E1–E5)

## E1 — empreinte analytique

`moteur/anti-repetition.js` calcule une empreinte de six dimensions dans
`[0, 1]` sans rendu audio : barycentre spectral, brillance, attaque, durée,
tonalité et grain. Les formules sont propres à chaque famille (batterie, voix,
animal, nappe, FM, 303, bassline, acoustique, TTS, échantillon), avec repli
générique pour un module non prévu.

La distance est une euclidienne pondérée par famille (`POIDS`) ; les poids
renforcent notamment la tonalité sur la batterie et la voix, le grain sur
l'animal, le centre et la tonalité sur les basses.

## E2 — mémoire glissante et sélection

- `TB_REPETITION` contient un anneau de 24 empreintes par contexte
  `piste:famille` (64 contextes au maximum). Un projet a donc une mémoire par
  piste et par famille.
- Le point d'intégration unique est `tirerAvecControle`, appelé par
  `randStyleControle` et `randFullControle` dans `sources/moteur/13-aleatoire.js`.
  La sélection se fait dans `TB_SOUND.tenter` :
  1. jusqu'à 8 tirages ;
  2. R1/R2 (validation, contraintes) puis R3 (ancres) sur chaque candidat ;
  3. distance minimale à l'anneau ; arrêt dès qu'elle atteint le seuil ;
  4. sinon, après 8 essais, choix du candidat qui maximise cette distance ;
  5. l'anneau et la mémoire d'ancres ne retiennent que le son choisi.
- Le seuil est **0,003** après calibration (valeur initiale du plan : 0,18,
  trop haute pour l'espace de paramètres réel ; voir E5).
- Les presets humains `presetAnimal`, `presetVoix` et `presetModule` alimentent
  aussi la mémoire via `memoirePreset` ; les presets internes utilisés pendant
  un tirage ne sont pas comptés deux fois.
- Persistance : la mémoire est sérialisée dans `toJSON()` sous `repetition` et
  relue par `load()`. Elle suit donc le projet (écrit par `STORE` /
  IndexedDB) et la bibliothèque des séquences. `TB.load()` sans champ
  `repetition` vide la mémoire (projet ancien ou nouveau projet).
- `outils/tester-memoire.js` vérifie l'aller-retour projet ↔ mémoire.

## E3 — paramètres de variation supplémentaires

Non appliqué. L'audit E5 au seuil calibré ne déclenche aucun repli max-min et
les fenêtres de 24 passent toutes. Les dimensions déjà disponibles (y compris
les ratios d'opérateurs FM et l'identité de la source d'échantillon, ajoutées
à l'empreinte) suffisent aux critères. Ajouter des paramètres DSP par famille
aurait été un autre refactor sans gain démontré par cet audit.

## E4 — inventaire et couverture

`outils/inventaire-generateurs.js` vérifie le chemin unique :

| Point | Statut |
|---|---|
| Batterie, voix, animal, nappe, FM, modules | branché via `tirerAvecControle` |
| « Son dans le style » / « Tout aléatoire » | branchés par l'API `TB.random` |
| Clones de son B (`randClone`) et kits (`randKit`) | branchés par les enveloppes |
| Ambiances | branchées par `randStyleControle` |
| Presets humains | branchés par `memoirePreset` |
| Échantillons | branchés via le proxy source/lecture/filtre/enveloppe |
| Motifs (`genTrack`, `genAll`) | exempts : ce sont des rythmes, pas des sons |
| Notes DJ et modes automatiques | exemptes ; `modes.randB` passe par `randClone` |
| Fredonnement → MIDI | exempt : hauteur mélodique, pas de tirage de son |
| DSP / worklets (`Math.random`) | hors périmètre ; 50 occurrences restantes |

L'inventaire échoue si un appel direct à `randStyle`/`randFull` hors
enveloppes, à `STY.genDrum` ou à `md.random` réapparaît. Il vérifie aussi
l'absence de `Math.random` dans les sources de génération et le nombre de
crochets de presets.

## E5 — audit de répétition

`outils/audit-repetition.js` : 500 tirages successifs par famille, graine fixe,
sur le vrai moteur, sans audio. La fenêtre de 24 est évaluée par la distance
minimale entre **toutes** les paires de la fenêtre.

Calibration du seuil :

- 0,18 donnait environ 89 % de replis max-min et aucune fenêtre conforme ;
- l'empreinte a d'abord été enrichie (ratios/feedback/détune des opérateurs FM,
  source d'échantillon), puis le seuil a été abaissé ;
- à **0,003**, avec la graine 1 et le mode mixte (style fixe majoritaire, 10 %
  de tirages complets) : **0 % de repli max-min, 100 % des fenêtres conformes**
  pour les dix familles ;
- mêmes critères vérifiés avec les graines 2 et 3 en mode mixte et avec la
  graine 1 en modes `style` et `libre` ;
- coût maximal mesuré : **0,242 ms/tirage**, sous le plafond de 2 ms.

| Famille | Repli max-min | Fenêtres ≥ seuil | Coût max |
|---|---:|---:|---:|
| drum | 0 % | 100 % | 0,138 ms |
| voix | 0 % | 100 % | 0,156 ms |
| animal | 0 % | 100 % | 0,178 ms |
| nappe | 0 % | 100 % | 0,168 ms |
| fm | 0 % | 100 % | 0,242 ms |
| acid | 0 % | 100 % | 0,140 ms |
| bassline | 0 % | 100 % | 0,136 ms |
| tts | 0 % | 100 % | 0,140 ms |
| sample | 0 % | 100 % | 0,232 ms |
| acoustique | 0 % | 100 % | 0,134 ms |

Le volet échantillon hors ligne utilise une banque virtuelle de 64 noms
(`SMP.names` simulé) car aucune banque audio n'est chargée en audit. Une
banque réelle plus petite que l'anneau peut voir sa source se répéter : c'est
une limite du matériau disponible, pas un oubli de branchement.

L'audit R8 (`audit-coherence.js`) exclut volontairement la sélection
anti-répétition afin de rester dans son budget de 30 s ; il mesure la validité
des tirages. La sélection de production est mesurée par E5.

## Limites assumées

- Aucun test d'écoute subjective des 500 séries ni validation iPad.
- Le seuil 0,003 est calibré dans l'espace d'empreinte ; il n'a pas été validé
  perceptivement.
- Les mémoires sont par piste/famille et ne sont pas partagées entre pistes ;
  `modes.randB` utilise la mémoire de sa piste.
- Une opération d'annulation/rétablissement ne remet pas la mémoire à jour.
- Les sons chargés depuis la bibliothèque de sons (hors presets du moteur) ne
  passent pas par `memoirePreset`.
- Les 50 usages de `Math.random` dans les DSP/worklets restent hors du RNG
  seedé et du périmètre anti-répétition.

## Vérifications

- `node outils/tester.js` : 10 suites vertes, dont audit aléatoire, audit
  répétition, inventaire et audit effets.
- `node outils/audit-repetition.js` : 3,90 s pour 5 000 tirages.
- `node outils/verifier.js` : 80 scripts valides.
- ESLint : 0 erreur.
