# Anti-glitch C1–C8 — état du lot 12

Source : `docs/plans/3FIHIER.MD.txt`, section « GLITCH-CLICK-ANALYSE ».

## C1 — lissage des paramètres

- Les deux gains live qui restaient en affectation directe ont été convertis en
  `lisser()` : `bus.somme.regler('gain')` et `source.echantillons.regler('gain')`.
- Les bus, retours, tranches, compresseur, limiteur, BBD, réverbération, sources
  batterie/échantillons/platine utilisent déjà `lisser()` pour leurs changements
  à chaud ; le moteur principal utilise `sp()` (`setTargetAtTime`).
- L'audit recense **35 affectations `.value =` directes** dans les sources
  audio. Elles sont des créations de nœuds, des réglages statiques de filtres ou
  des paramètres par note (gain/lecture d'une nouvelle voix), pas des mises à
  jour d'un AudioParam actif partagé.

## C2 — bascules d'effets

- `TBPfx` monte et descend l'effet par une enveloppe de 8 ms ; la bascule
  dry/wet d'une tranche utilise `lisser()` 12 ms.
- Le recâblage de nœuds passe par `Moteur.remplacer()` avec branchement du
  nouveau avant déconnexion de l'ancien.
- Un effet réactivé pendant son fondu de sortie conserve son état interne : le
  clic de bascule STUTTER disparaît (profil 170 → 0).
- Le test de torture complet reste non concluant (voir plus bas) : le détecteur
  de courbure signale aussi le contenu intentionnellement discontinu des effets
  non linéaires (CRUSH, DIRTY, STUTTER, SLICE).

## C3 — rampes

- Aucune rampe exponentielle vers zéro dans les sources audio ; `TBX.rampExpo`
  existe et plancher à `1e-4`.

## C4 — stabilité des boucles

- Les effets à rétroaction testés avec un burst puis 10 s de silence
  (COMB, DUB, TEMPO DELAY, ROLL) ont un pic ≤ 0,52 et une queue qui décroît
  jusqu'à 0 ou 0,006. V1/V6 et le limiteur soft T6 sont en place.

## C5 — jointures STUTTER/ROLL/SLICE

- Ajout d'un fondu de **5 ms** au démarrage effectif de la sortie de STUTTER,
  ROLL et SLICE, portée des fondus de jointure à 5 ms, et réinitialisation du
  fondu lors d'un recalage S4.
- Profil par effet à x fixe 0,5 : ROLL 0 événement, STUTTER 0 (état conservé au
  re-engagement), SLICE 38. SLICE reste à traiter.

## C6 — interpolation

- `Dly.getCubic()` (Hermite) est utilisé par PITCH pour les deux têtes de
  lecture. REVERSE lit à pas entier, sans rééchantillonnage.

## C7 — underrun

- Compteur de gaps ajouté dans `TBPfx` (`currentTime` décalé de plus d'un bloc
  et demi), remonté par la brique d'effets dans `TA.surveillance` et exposé par
  `TB.eco.gaps`. L'audit simule un décalage de 50 ms et le compte.
- Le rollback automatique de buffer et la mesure sur iPad restent en réserve.

## C8 — headroom et limiteur

- Le limiteur `traitement.limiteur` (TBDyn, `clip: true`) reçoit une somme de
  32 voix très fortes : pic mesuré **1,0000**. Le T6 des effets et le limiteur
  master restent les filets de sortie.

## Audit `outils/audit-glitch.js`

- Contrôles statiques C1/C3/C6.
- Torture : 32 voix, **500 bascules**, automate x aléatoire ; détecteur de
  courbure (dérivée seconde) à seuil adaptatif par bloc.
- C4 : 4 effets à rétroaction, 10 s de queue.
- C8 : 32 voix fortes dans le limiteur.
- C7 : compteur de gaps instrumenté et testé par un décalage simulé.

Résultat du dernier passage : **16 192 événements de courbure** sur la torture
(seuil 10× médiane locale), 0 sur C4/C8, C1/C3/C6 statiques OK. Le test complet
retourne donc un échec et n'est pas branché dans la CI tant que C2/C5 ne sont
pas séparés du caractère propre des effets.

Profil à x fixe 0,5 par effet, qui isole la part « caractère » de la part
générique :

- 0 CRUSH : 60 194 ; 6 DIRTY : 32 404 ; 17 SLICE : 38 ; 3 STUTTER : 0 ;
  1 PITCH : 2 ; 8 COMB : 8 ; 10 CUTTER : 4.
- Tous les autres : 0.

La torture ne peut pas servir de test « 0 clic » sans exclure les sorties
volontairement crénelées (échantillonneur-bloqueur, saturation, découpes). Le
critère C2/C5 de zéro devra être redéfini ou testé par comparaison à une
référence continue.

## Limites

- C7 et le banc iPad restent ouverts.
- Le détecteur de courbure ne distingue pas un clic d'un contenu haute
  fréquence légitime.
- L'audit-glitch n'est pas dans `outils/tester.js` ; il est lancé à la demande
  et produit `docs/mesures-glitch.csv`.
