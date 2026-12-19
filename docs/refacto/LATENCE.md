# Latence — état du lot 7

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

## Tampon et mesures

Le défaut reste `large` sur l'app iPad et `stable` ailleurs (`LATD`). La valeur
réellement accordée reste affichée dans les réglages de latence via
`UI.tamponInfo`. Aucune bascule large→stable n'est faite sans mesure.

Protocole de campagne (à remplir dans `docs/mesures-latence.csv`) :

1. iPad et ordinateur de référence, même version de l'application, cache et
   appareils identiques.
2. Relever le tampon demandé, le tampon obtenu et le réglage actif.
3. Pour chaque scénario (premier tap, pad tenu, lecture, changement de kit),
   noter les latences min/médiane/p95, les notes en retard, les trous et le
   nombre de rendus froids.
4. Comparer avant/après uniquement à conditions égales ; ne changer le défaut
   qu'après une campagne complète.

## Vérifications

- `node outils/verifier.js` : vert, 80 scripts.
- `node outils/tester.js` : 10 suites vertes.
- ESLint : 0 erreur.
- Chargement headless Edge : DOM rendu, aucune erreur JavaScript.
- Aucune mesure de latence réelle, aucun test sur port MIDI physique et aucun
  test sur iPad dans ce lot.
