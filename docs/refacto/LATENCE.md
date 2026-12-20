# Latence — état du lot 7 et suites iOS 17

## Chemin MIDI

- Le moniteur n'est journalisé que lorsqu'il est ouvert. `MIDI.setMonitor` est
  appelé par `ui-reglages.js` à l'ouverture de la page MIDI avancée et remis à
  faux à la sortie de l'écran ; `log()` vérifie aussi le drapeau.
- `followCache` évite de rappeler `TB.ext.follow` et `TB.sync.set` à chaque
  message : le suivi n'est annoncé qu'au changement de mode d'horloge.
- Les retours de voyants SMC passent par `syncLedsSoon`, un seul rAF par lot ;
  l'appel de démarrage/rebranchement reste immédiat.
- Aucun chemin de renvoi (thru) MIDI n'a été trouvé dans `interface/midi.js`, le
  pont `midi-ios.js` ou les entrées : rien n'a été désactivé.

## Chemin tactile

Le `pointerdown` du clavier appelle toujours `TB.hit`/`TB.noteOn` de façon
synchrone, sans rAF intermédiaire. Les traitements SMART restent avant le coup :
leur résultat décide si le coup immédiat doit être joué ou remplacé par un
motif ; les déplacer après le coup changerait le comportement. Ils ne sont
sollicités que dans les modes SMART concernés.

## Démarrage et rendu à froid

- `DEVST.froid` et `DEVST.froidMs` comptent les rendus synchrones de `getBuf` ;
  le rapport du développeur les expose.
- `precharger()` prépare dans le worker les deux variantes de bruit du premier
  pas actif de chaque piste batterie. La clé de tampon est factorisée en
  `cleBuf`, ce qui permet de prérendre les deux variantes sans consommer le
  tirage aléatoire du moteur.
- Il est appelé après `TB.init()`, puis 260 ms après une édition d'état au repos.
  Il est ignoré pendant la lecture. Aucun changement du cache à la première
  lecture n'est nécessaire : les résultats arrivent par le worker.
- Le préchargement du worklet avant le toucher (`audioWorklet.addModule` sur un
  contexte créé au boot) n'est pas appliqué. L'ordre actuel configure la
  session et le tampon avant l'ouverture du contexte, puis force le tampon
  après ; pré-créer le contexte contredit cet ordre (QA1631) et ne peut pas être
  validé sans iPad. À reprendre avec une mesure réelle.

## Synchro visuelle sous iOS 17

- `AudioContext.outputLatency` n'est exposé par Safari qu'à partir d'iOS 18.4.
  Sous iOS 17, `interface/ui-base.js` retombe donc sur `latenceSortieMs`, la
  valeur `AVAudioSession.outputLatency` renvoyée par `audioBuffer()` du module
  `tambour-natif`, puis sur 0 en dernier recours. Sans cette valeur, les flashs
  de pads et la battue avançaient sur le son.
- Une sortie Bluetooth (AirPods, enceinte) déclenche un avertissement au
  démarrage et dans RÉGLAGES › AUDIO. La valeur annoncée par iOS reste une
  estimation : le retard réel des AirPods est plus grand et varie avec le temps.
  Aucune compensation chiffrée de ce retard n'est appliquée tant qu'il n'a pas
  été mesuré sur iPad.
- `latencyHint` n'est pas un levier fiable sur iOS (ticket WebKit encore ouvert).
  Le forçage du tampon par `tambour-natif` reste le mécanisme de référence.

## Cache batterie

- Le cache est plafonné à **40 Mio** (`CACHE_MAX_OCTETS`) et à 160 tampons
  (`CACHE_MAX`). La limite en octets évince les tampons les plus anciens ; un
  tampon seul plus gros que le plafond n'est pas conservé.
- 40 Mio est une valeur de départ, pas une mesure : elle est à calibrer sur
  l'iPad le plus modeste. Le rapport développeur indique le nombre de tampons,
  les octets utilisés et le plafond (`TB.cache`, `appareil.cacheOctets`).
- La sauvegarde à la mise en arrière-plan reste inchangée.

## Tampon et mesures

Le défaut est `stable` partout, y compris sur l'app iPad (`LATD='stable'`), et
la taille demandée pour `normale` est de 9 ms
(`TAMPON_MS = {min:0, normale:9, stable:12, large:23}`). `large` reste
sélectionnable pour les iPad qui craquent. La valeur réellement accordée reste
affichée dans les réglages de latence via `UI.tamponInfo`.

Aucune campagne n'a encore été faite sur iPad avec ce défaut. Les correctifs de
latence déjà présents (pré-rendu worker, compteurs de rendus froids, cache
plafonné) ne remplacent pas cette mesure et ne justifient pas de changer le
défaut sans données.

## Options non appliquées faute de mesure

- **Timer du séquenceur dans un Worker** : la marge actuelle de 25 ms / 160 ms
  reste suffisante ; ne le déplacer que si `LOAD.lag` montre des retards réels
  sur iPad.
- **AudioWorklet muet sous iOS 17.6.1** : signalement non confirmé par Apple ;
  à reproduire sur l'iPad avant d'ajouter une surveillance.
- **FREDONNE et Bluetooth** : un ticket WebKit ouvert signale des saccades puis
  un silence avec Web Audio + Bluetooth + micro. Demander la permission micro
  avant de lancer la lecture et éviter Bluetooth + micro restent à valider sur
  iPad ; aucun changement de ce chemin n'est appliqué ici.

Protocole de campagne (à remplir dans `docs/mesures-latence.csv`) :

1. iPad et ordinateur de référence, même version de l'application, cache et
   appareils identiques. Faire au moins une campagne sous iOS 17 et une sous
   iOS 18.4 ou plus récent.
2. Relever le tampon demandé, le tampon obtenu, le réglage actif, la source de
   latence de sortie (`ctx.outputLatency` ou estimation native), le type de
   sortie (haut-parleur, casque filaire, AirPods) et le cache en octets.
3. Pour chaque scénario (premier tap, pad tenu, lecture, changement de kit),
   noter les latences min/médiane/p95, les notes en retard, les trous, le
   nombre de rendus froids et le temps de ces rendus. Si possible, filmer à
   cadence élevée l'écran et le son pour chiffrer le décalage visuel Bluetooth.
4. Comparer avant/après uniquement à conditions égales ; ne changer le défaut
   et le plafond du cache qu'après une campagne complète.

## Vérifications

- `node outils/verifier.js` : vert, 80 scripts.
- `node outils/tester.js` : 10 suites vertes.
- ESLint : 0 erreur.
- Chargement headless Edge : DOM rendu, aucune erreur JavaScript.
- Aucune mesure de latence réelle, aucun test sur port MIDI physique et aucun
  test sur iPad dans ce lot.
