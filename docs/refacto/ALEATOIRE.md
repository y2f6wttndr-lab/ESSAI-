# Cohérence de la génération aléatoire (R1–R8)

## Socle

- `moteur/schema-params.js` est chargé avant `moteur/aleatoire.js`, le moteur
  et l'interface. Il contient `TB_RNG`, `PARAM_SCHEMA` et `TB_SOUND`.
- `TB_RNG` est un générateur pseudo-aléatoire seedé (Mulberry32). La graine
  par défaut vient de l'horloge et de `crypto.getRandomValues` ; l'API
  `TB.random.seed(n)` et `TB.random.etat` permettent un audit reproductible.
  `moteur/aleatoire.js` et le moteur principal utilisent ce RNG.
- `TB.random.essai(piste, style, caractère, plein)` exécute les mêmes contrôles
  sans passer par l'historique d'annulation : c'est l'entrée de l'audit.
  `TB.random.style/ full` conservent l'historique.

## R1 — validation et repli

`TB_SOUND.validerParams` vérifie :

- finitude et plage de chaque champ de `PARAM_SCHEMA` (entiers inclus) ;
- les opérateurs FM (table `ops` : ratio, niveaux, temps, détection, etc.) ;
- une enveloppe non triviale (durée ≥ 3 ms, decay ≥ 20 ms pour la batterie) ;
- un gain/level audible et des opérateurs ou une source vocale non muets ;
- la marge de Nyquist : `f0 × 4 < 0,45 × fréquence` (4 harmoniques utiles
  retenues ; le DSP filtre déjà chaque partiel à 45 % de la fréquence) ;
- pour les moteurs à hauteur, `filtre ≥ 0,5 × fondamental`.

Le moteur tente jusqu'à 8 tirages. Un tirage invalide déclenche un nouveau
tirage ; après 8 échecs, le son nominal de la famille est appliqué et
journalisé. Une exception du générateur est traitée comme un rejet.

## R2 — contraintes inter-paramètres

Les règles sont contrôlées au tirage, par famille :

- batterie : decay minimal audible, niveau non nul ;
- synthés : durée d'enveloppe minimale, `decay < 40 ms` incompatible avec un
  `release` supérieur à `max(40 ms, 4 × decay)`, filtre sous le fondamental ;
- FM : au moins un opérateur avec un niveau audible ;
- voix et TTS : source `buzz`/`breath` non nulle ;
- échantillons : `start < end`.

La mise en œuvre est un **rejet avec re-tirage** plutôt qu'un échantillonnage
conditionné ; l'audit mesure le coût de rejet.

## R3 — ancres héritées

Les ancres sont mémorisées par objet de son (`WeakMap`) avec la famille et le
style :

- batterie : tune, p1, p2, pcurve ;
- voix : root, tune, voyelle, résonance ;
- animal : root, mode, taille ;
- nappe : root, moteur, accord ;
- FM : root, algorithme, brillance ;
- 303/bassline : root, onde, cutoff, env mod ;
- acoustique : root, instrument, timbre, poids ;
- échantillon : root, tune, début, fin ;
- TTS : root, vshift, buzz.

Les variations sont bornées par ancre. Un changement de style ou de famille
libère la référence ; c'est la couche « aware du style » de R7. Les plages de
styles existantes (`DRUM`, `VSTY`, `NSTY`, `FSTY`, styles des modules) restent
la source des valeurs créatives.

## R4 — repli explicite et journal

- style inconnu : journalisé, puis tirage au hasard dans la famille ;
- famille inconnue (hors types intégrés et modules enregistrés) : journalisée,
  remplacement par FM ;
- caractère inconnu : journalisé puis ignoré ;
- après 8 tirages invalides : retour au son nominal de la famille, journalisé
  par `journal.grave('aleatoire', …)`.

Aucun catch vide n'est introduit dans ce chemin.

## R5/R6 — schéma et module partagés

`PARAM_SCHEMA` est la table de sécurité des tirages. Il est chargé par la page
et donc lisible par le moteur comme par l'interface. Les plages créatives des
styles restent dans leurs tables historiques ; les bornes d'édition propres aux
contrôles de l'interface ne sont pas toutes remplacées dans ce lot.

## R7 — style

Le style pilote toujours les plages de tirage. L'audit mélange des blocs de
style successifs et des tirages complets, et les ancres se réinitialisent au
changement de style. Les bandes d'ancrage sont définies par famille, pas encore
par style.

## R8 — audit hors ligne

`outils/audit-coherence.js` tire 10 000 sons par famille avec une graine fixe
(les tirages de style et les tirages complets sont mélangés), sur le moteur
réel sans audio, et mesure :

- les rejets R1/R2 et les motifs de rejet ;
- les replis après 8 échecs ;
- les paramètres hors `PARAM_SCHEMA` (y compris les champs des opérateurs FM) ;
- les zones mortes ;
- des histogrammes des ancres.

Résultat du run de référence (`--graine=1`, 10 000/famille) :

| Famille | Rejets | Replis nominaux | Hors schéma |
|---|---:|---:|---:|
| drum | 27/10 027 (0,27 %) | 0 | aucun |
| voix | 1/10 001 (0,01 %) | 0 | aucun |
| animal | 233/10 233 (2,28 %) | 0 | aucun |
| nappe | 4/10 004 (0,04 %) | 0 | aucun |
| fm | 16/10 016 (0,16 %) | 0 | aucun |
| acid | 0/10 000 | 0 | aucun |
| bassline | 0/10 000 | 0 | aucun |
| tts | 0/10 000 | 0 | aucun |
| sample | 66/10 066 (0,66 %) | 0 | aucun |
| acoustique | 14/10 014 (0,14 %) | 0 | aucun |

Budget : environ 7,8 s pour 100 000 tirages, sous le plafond de 30 s. Le seuil
de 20 % de rejets est respecté par toutes les familles. L'audit est dans
`outils/tester.js` (suite « audit aléatoire »). La sélection anti-répétition est
mesurée séparément par `outils/audit-repetition.js` (E5) ; l'audit R8 appelle
`TB.random.essai(..., sansMemoire)` pour rester dans son budget.

L'audit a révélé et fait corriger un défaut TTS : la langue était tirée par la
même jitter bornée 0..1 que les autres champs, et `vshift` signé était ramené
dans 0..1. Le style de langue reste désormais entier et `vshift` garde son signe.

## Limites assumées

- Le filtre Nyquist de R1 utilise quatre harmoniques utiles ; le nombre réel
  dépend de chaque algorithme DSP, qui borne déjà ses partiels.
- La « peak envelope ≥ −60 dBFS » n'est pas mesurée avant rendu : le contrôle
  porte sur le gain/level et les opérateurs, le DSP normalise ensuite son pic.
- R2 emploie un rejet, pas un échantillonnage conditionné.
- Les ancres R3 ne sont pas persistées entre deux chargements ; seule la
  mémoire anti-répétition l'est.
- Les 50 usages de `Math.random` dans les DSP/worklets restent hors du RNG
  seedé ; la génération de sons, elle, n'en utilise plus.
- La génération de motifs (`genTrack`) n'est pas contrôlée par
  `PARAM_SCHEMA` ; ce lot porte sur les sons.
- Les zones mortes signalées (ex. `level`, `velb`, `pan` en batterie ;
  `keytrk`, `lfoPhase`, `prio` sur plusieurs synthés) sont des champs que le
  générateur ne tire pas encore, pas des valeurs inatteignables par le moteur.
- Pas d'écoute subjective des 50 tirages par famille et pas de mesure iPad
  dans ce lot.

## Vérifications

- `node outils/tester.js` : 10 suites vertes, dont le test unitaire aléatoire,
  l'audit 10 000 tirages, l'audit anti-répétition, l'inventaire et l'audit effets.
- `node outils/verifier.js` : 80 scripts valides.
- ESLint : 0 erreur.
