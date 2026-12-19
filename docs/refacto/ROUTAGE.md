# Routage sonore — RT1 à RT7

Le routage est décrit par un plan déclaratif dans
`sources/moteur-audio/26-plan-standard.js` et son extension
`27-plan-dj.js` ; le moteur `05-noyau-graphe.js` instancie les nœuds et les
liens. Le moteur principal (`sources/moteur/04-contexte-audio.js`) monte ce
plan via `TA.Moteur` et `TA.plan.avecDJ`.

## RT1 — registre déclaratif

`TA.plan.standard()` produit **35 nœuds et 52 liens** ; `TA.plan.avecDJ()`
**43 nœuds et 63 liens**. Toutes les arêtes de bus, d'envois, de retours et de
master sont dans ce plan, qui sert aussi de source au dump d'audit.

## RT2 — remplacement transactionnel

`Moteur.remplacer()` branche le nouveau nœud avant de déconnecter l'ancien.
L'audit simule un échec de connexion : le remplacement est annulé, les
connexions du nouveau sont défaites et l'ancien nœud reste en place. Les
connexions du graphe ne changent pas.

## RT3 — anti-cycle

`normaliser()` construit la liste d'adjacence et refuse tout cycle avant de
créer un nœud ou d'appeler `connect()`. Les plans standard et DJ passent ;
un cycle synthétique est refusé avec « cycle de routage interdit ». Les boucles
de rétroaction BBD/réverbération restent internes à leurs briques et ne sont
pas des arêtes du plan.

## RT4 — nettoyage et compteurs

`Moteur.etat()` expose `crees`, `detruits`, `remplacements` et `vivants`.
Après montage, remplacements, échec annulé puis `liberer()`, l'audit vérifie :
35 nœuds vivants avant libération, 0 après, 52 liens avant, 0 après, et
**38 nœuds détruits / 38 créés** au total.

## RT5 — couverture des bus

| Source / moteur | Chemin | Vérification |
|---|---|---|
| Batterie, synthés, modules, échantillons joués en piste | `G.V[i].inp` → tranche → `bus.batterie` / `bus.fx` → master | l'audit vérifie que le moteur principal passe par `TA.plan` et `G.V[i].inp` |
| Fredonnement → MIDI | événements des mêmes moteurs de piste | même chemin tranche/bus/master |
| Platines DJ | `source.platine` → `dj.decks` et `dj.fx` → `dj.djb` → master | plan DJ : `dj.fx` puis `sortie` |
| Sources du plan isolé | `s1..s8` | toutes atteignent `fx.jeu` et `sortie` ; les tranches ont `fx` et `envoi` |

Le plan standard contient 4 `source.batterie` et 4 `source.synthe` ; le plan DJ
ajoute 2 `source.platine`. Dans l'application, les sources réellement jouées
sont ajoutées aux entrées de tranches par `mkNode()` ; les sources du plan
restent des emplacements silencieux. Les deux passent par les mêmes tranches,
bus et master.

Les platines DJ ont leur propre `dj.fx` et n'empruntent pas `fx.jeu` ; c'est la
topologie prévue par `plan.avecDJ`.

## RT6 — niveaux lissés

Les gains de tranche (`send`, `level`, `pan`, `dry`, `wet`), de bus
(`bus.gain`) et de retours (`bus.retours`) passent par `lisser()` (constante
12 ms) ; les niveaux de sends et retours ne sautent pas à chaque geste.

## RT7 — dump attendu / réel

`outils/audit-routage.js` construit le graphe réel dans un `TA.Moteur` avec des
briques factices comptant les connexions, compare les ensembles de nœuds et de
liens au plan attendu après chaque mutation, puis libère le graphe. Le rapport
JSON détaillé est dans `docs/mesures-routage.json`.

## Limites

- L'audit utilise des briques factices pour tester le moteur de graphe ; il ne
  remplace pas une mesure de nœuds vivants dans un vrai `AudioContext` Safari.
- La couverture des moteurs réels est vérifiée par le code de `buildGraph()` et
  `mkNode()`, pas par un rendu audio iOS.
- La réserve effets T5 (downmix COMB/COMPRESSOR) reste ouverte.
- Le plan déclaratif ne détecte que les cycles entre nœuds ; les boucles
  internes aux briques BBD/réverbération restent de leur responsabilité.
