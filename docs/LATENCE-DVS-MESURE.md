# Latence DVS — mesure (Lot 0 du brief)

État : outillage de mesure ajouté. **Aucune mesure iPad n'a encore été enregistrée** ; `docs/mesures-latence.csv`
garde son en-tête et sera rempli après essais réels. Aucun réglage du son n'est modifié par ce lot.

## Ce qui est horodaté

| Étape | Horloge | Où |
|---|---|---|
| Capture native | `hostTime` (mach_absolute_time, ms) déjà joint aux messages `tc` | `TambourNatifPlugin.swift`, TCDecoder |
| Réception JS | `performance.now()` à l'entrée de `djExt` | `sources/moteur/26-module-dj.js` (`dvLatTick`) |
| Réception worklet | `currentTime` à l'arrivée du message `ext` | `sources/worklet/14-platine.js` (`latRecoit`) |
| Bloc rendu | `currentTime` au début du `process` qui consomme le message | `sources/worklet/14-platine.js` (`latBloc`) |

Chaque message reçu ajoute : son âge à la réception worklet (`rx`), son âge au début du premier bloc qui l'utilise
(`blk`) et l'attente entre les deux (`att`). L'âge JS est tenu côté fil principal (anneau de 2048 échantillons).

**Important :** les horloges mach, `performance.now()` et `currentTime` n'ont pas la même origine. Chaque âge est
ramené au meilleur trajet observé (minimum depuis le reset côté JS ; offset `xoff` du worklet, qui n'est pas remis à
zéro pour ne pas perturber la lecture). Les chiffres sont donc
un **excédent de latence** (gigue, retards de file), pas une latence absolue en ms. La latence absolue
capture → sortie se mesure au câble, en enregistrant le timecode et la sortie de l'iPad sur deux canaux de la même carte
(voir le brief, Lot 0). Ces deux mesures sont complémentaires.

## Utilisation sur l'iPad

1. Une platine en source VINYLE ou TAMBOUR VINYLE est active, l'entrée timecode est ouverte, le son est lancé.
2. RÉGLAGES › DÉVELOPPEUR › **LATENCE DVS · LOT 0** › `MESURER · 2 × 10 s`.
3. La mesure se fait 10 s **au repos** (ne touchez à rien), puis 10 s **en gestes** (touchez, glissez, changez d'écran).
4. Le panneau affiche, pour chaque phase : JS (réception), worklet (réception, bloc rendu, réception → bloc) avec
   n, min, médiane, p95, p99, max, et l'intervalle d'arrivée maximal côté JS.

Le lancement de **TOUS LES TESTS** ajoute automatiquement cette mesure (10 s + 10 s) quand une platine vinyle est
active, et l'inscrit dans le rapport JSON enregistré dans Fichiers › TAMBOUR › TESTS.

## API (tests automatiques)

```js
TB.dj.latence.reset();          // remet à zéro les anneaux JS et worklet
const s = await TB.dj.latence.stats();
// s.js     = { n, min, med, p95, p99, max, maxIntervalle }
// s.worklet = { n, recus, rx, blk, att }  ou null si aucun tb-deck ne répond (600 ms)
```

## Reste à faire (Lot 0)

- Mesure bout en bout au câble, avec arrêt franc et saut de pitch (pas encore faite).
- Comparer les tampons 5 / 10 / 20 ms et compter les craquements (la sonde de RÉGLAGES › DÉVELOPPEUR signale déjà les trous).
- Renseigner `docs/mesures-latence.csv` avec les résultats réels, puis seulement décider du Lot 4.
