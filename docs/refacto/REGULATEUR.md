# Régulateur de charge et plafond de voix

Lot ajouté après l'analyse de charge du moteur. Statut : **code vérifié hors appareil** (tests Node, assembleur, vérificateur, lint) ; **à valider iPad** (aucune mesure sur appareil n'existe dans `docs/mesures-latence.csv`).

## Ce qui change

| Élément | Fichiers sources | Effet |
|---|---|---|
| Unison soumis au plafond de voix | `sources/worklet/07-voix-polyphonie.js`, `sources/tb-synth/05-voix-polyphonie.js` | Le mode unison (`vmode 3`) lançait jusqu'à 8 voix sans passer par `alloc()` : il dépassait le plafond de l'éco (4) et de la qualité moyenne (8 = sans effet). Il est borné par `maxPoly`. **Changement audible en éco** : l'unison y est limité à 4 voix, comme annoncé par le mode. |
| Message `mp` | `sources/worklet/08-processeur-synthe.js` | Règle `maxPoly` d'un synthé en cours de jeu. `v: 0` rétablit le plafond d'origine de la qualité. |
| Régulateur de charge | `sources/moteur/04a-regulateur.js` (+ 3 raccords dans `04-contexte-audio.js`, `33-api-publique.js`) | Voir ci-dessous. |
| Horizon de planification adaptatif | `04a-regulateur.js`, `sources/moteur/11-transport.js` | 160 ms au calme, jusqu'à 260 ms quand le fil principal prend du retard (`LOAD.lag`). |
| Affichage | `interface/ui-reglages.js` | RÉGLAGES › AUDIO indique « RÉGULATEUR : VOIX LIMITÉES (PALIER n) » quand il agit. |

## Régulateur

- Relevé toutes les 500 ms de `LOAD.v` (charge du rendu audio donnée par `renderCapacity`).
- Au-dessus de 75 % pendant 2 s : palier suivant. Paliers : plafond d'origine, 6, 4, puis 3 voix par synthé.
- Sous 45 % pendant 10 s : palier précédent. Entre les deux : aucun mouvement (hystérésis).
- Ne relève jamais le plafond de la qualité (éco 4, moyenne 8), il ne fait que le resserrer.
- **Inactif sans `renderCapacity`** : le retard du fil principal ne mesure pas la charge audio de façon fiable.
- Les batteries (échantillons pré-rendus) et le module d'échantillons (réglage `poly` propre) ne sont pas concernés.
- Interrupteur : clé `tambour5.regulateur` (`non` = éteint) ; API `TB.eco.setGov(bool)`, état `TB.eco.gov` / `TB.eco.govOn`.

## Réglages à calibrer sur iPad

Les seuils (`GOV_HAUT`, `GOV_BAS`, `GOV_MONTE`, `GOV_DESCEND`, paliers `GOVP`) sont des valeurs de départ, pas des mesures. À régler avec la campagne de `docs/mesures-latence.csv` : noter le palier atteint et les trous audio avec et sans régulateur.

## Volontairement non inclus

- Déconnexion des branches vides (bus batterie sec ou mouillé, réverbération, BBD) quand elles ne reçoivent rien : gain réel dépendant du kit, et une queue de réverbération coupée trop tôt s'entend. À faire avec écoute comparative.
- Plafond de durée du rendu à froid de la batterie : modifie le son des décroissances longues.

## Polyphonie max par piste (RÉGLAGES › DÉVELOPPEUR)

Pour TAMBOUR SYNTHÉ, chaque piste synthé (303, Bassline, FM, nappes, acoustique) a son plafond de voix : **AUTO** (valeur 0) ou **1 à 8**.

- Le plafond réellement appliqué est le plus serré du réglage de la piste, de la qualité (éco 4, moyenne 8) et du régulateur (paliers 6, 4, 3). Le réglage de piste ne relève jamais la qualité ni le régulateur.
- Le choix est gardé sur l'appareil (`tambour5.dev.polyMax`, tableau JSON de 8 valeurs, 0 = AUTO) ; il est hors projet et relu au chargement suivant. Un bouton **TOUT À AUTO** remet les huit pistes à zéro.
- Il s'applique tout de suite au synthé en jeu par le message `mp`, et à la création d'un nœud (`mkNode`). En rendu WAV hors ligne, seul le plafond de la piste s'applique (la qualité et le régulateur restent hors ligne).
- API : `TB.maxPoly.get(i)` (0 = AUTO ou 1..8), `TB.maxPoly.set(i, v)`, `TB.maxPoly.cap(i)` (plafond effectif courant). Le rapport ajoute `reglages.polyMax`.
- Batterie et échantillons ne sont pas concernés : ils ont leur propre réglage `poly`.

## Vérification

`node outils/tester-voix.js` (suite « voix et régulateur » de `outils/tester.js`) charge le vrai worklet et le vrai morceau `04a-regulateur.js` dans des contextes VM. Avant correctif, le test d'unison échouait (8 voix en éco au lieu de 4). La suite couvre aussi le plafond par piste : envoi immédiat, validation, priorité du régulateur et de la qualité, relecture au rechargement et présence dans le panneau DÉVELOPPEUR.
