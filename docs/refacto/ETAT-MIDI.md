# État UI observable et façade MIDI

## ETAT

`interface/etat.js` est chargé après `TBX`, avant le moteur et l'interface. Il
enveloppe `TB.S` et `ST` sans les recopier.

| Membre | Rôle |
|---|---|
| `ETAT.kit` | lecture de l'état courant du kit |
| `ETAT.transport` | lecture de `bpm`, `quant`, `slot`, `playing` |
| `ETAT.abonner(fn)` | abonnement aux événements d'état, renvoie la désinscription |
| `ETAT.abonnes` | nombre d'abonnés actifs (diagnostic/test) |

Les événements provenant de `ST.listeners` sont collectés, dédupliqués par
`(quoi, id)` et délivrés à l'image d'animation suivante. Hors navigateur, un
`setTimeout` prend le relais. Un seul pont est ajouté à `ST.listeners` lors du
premier abonnement ; les abonnements/désabonnements suivants ne l'augmentent
pas. Si le dernier abonné part, aucun nouveau lot n'est programmé.

### Migration

- `TB.S.kit` et l'alias local `S.kit` ont été remplacés par `ETAT.kit` dans
  l'interface et les fragments UI : 114 lectures `ETAT.kit` dans l'interface
  après assemblage.
- Les quatre abonnements directs `ST.listeners.push` ont été remplacés par
  `ETAT.abonner`.
- Le test statique de `outils/tester-socle.js` échoue si une lecture directe de
  kit ou un abonnement direct réapparaît dans l'interface ou les sources UI.

Portée : les autres pans de l'état (`pat`, `midi`, `lay`, etc.) restent lus
directement. `ETAT` apporte ici une façade observable pour le kit et le
transport ; il ne remplace pas encore tout `TB.S` par un modèle de vue.

## Façade MIDI

Le namespace `MIDI` expose désormais :

- `MIDI.disponible` : Web MIDI présent, y compris via le polyfill natif ;
- `MIDI.source` : `web`, `natif` (pont Capacitor) ou `aucun` ;
- `MIDI.onNote(fn)` : reçoit `{ on, piste, note, vel, midi, canal }` pour les
  notes effectivement routées, et renvoie la fonction de désinscription.

`interface/midi.js` notifie les abonnés après routage. Les notes tenues
produisent un `on` et un `off` ; les one-shots batterie n'ont qu'un `on`.
`ui-base.js` n'inspecte plus `navigator.requestMIDIAccess` : il consulte
`MIDI.disponible`. Le pont natif `midi-ios.js` reste la couche qui fournit
l'API Web MIDI sur iPad ; le module MIDI et ses abonnés voient donc la même
entrée dans les deux cas.

## Vérifications

- `node outils/tester.js` : 10 suites, dont `tester-midi.js` avec des messages
  simulés et le test de désabonnement.
- `node outils/verifier.js` : vert (80 scripts).
- ESLint : 0 erreur.
- Chargement headless Edge : DOM rendu, aucune erreur JavaScript.
- Aucun test sur port MIDI physique ni sur iPad dans ce lot.
