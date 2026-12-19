# Socle technique partagé

## Ordre de chargement

`index.html` charge désormais, avant tout autre script :

1. `interface/journal.js` → `journal`
2. `interface/store.js` → `STORE`
3. `interface/outils-communs.js` → `TBX`
4. `interface/etat.js` → `ETAT`

Puis les scripts existants conservent leur ordre. `TBX` est aussi publié sur
`globalThis` pour les usages CommonJS du moteur.

Après ce socle, `moteur/schema-params.js` est chargé avant `moteur/aleatoire.js`,
le moteur et l'interface. Il porte le RNG seedé, `PARAM_SCHEMA` et les contrôles
de cohérence des tirages de sons (voir `ALEATOIRE.md`). `moteur/anti-repetition.js`
le suit immédiatement : empreinte, distance et mémoire glissante des sons tirés
(voir `REPETITION.md`).

## `TBX`

Fonctions pures disponibles : `clamp`, `clone`, `rr`, `pick`, `dbEnGain`,
`gainEnDb`, `melange`, `rampe`, `rampExpo`.

- `clone` conserve la sémantique JSON historique du moteur.
- `rampExpo` vise au minimum 1e-4 et utilise une constante d'au moins 1 ms.
- `rr` et `pick` restent provisoires : le générateur les remplacera par son RNG
  seedé au lot correspondant.

### Helpers laissés locaux

- `moteur/engine/worklet.js`, `moteur/tb-synth-module.js`,
  `moteur/synthe-worklet.js` et `moteur/batterie.js` (`TB_DRUM_DSP`) : leur code
  est sérialisé, envoyé à un Worker ou exécuté dans l'AudioWorklet, où
  `TBX` n'existe pas.
- Les tirages `R`, `rr` et `pick` de `sources/moteur/01-constantes.js` restent
  attachés au générateur historique. Ils seront traités avec le RNG seedé, sans
  déplacer leur comportement dans un helper global.

## `journal`

- `journal.avertir(zone, ...details)` : uniquement en mode `?debug`.
- `journal.grave(zone, ...details)` : toujours émis.
- Une même zone est dédupliquée pendant 5 s par niveau.
- Le journal ne lève jamais : une panne de `console` est absorbée par un
  retour explicite.
- `journal` est aussi publié sur `globalThis` pour les catch des scripts du
  moteur, y compris lorsqu'ils sont chargés hors de la page.

## Catch vides

- Moteur principal, moteur audio isolé et appels audio de la faceplate :
  `journal.grave`.
- Sauvegarde du moteur et environnements optionnels de l'interface :
  `journal.avertir`.
- Worklets : `console.error` gardé, `journal` n'étant pas disponible dans
  l'AudioWorklet.
- Tous les appels sont protégés par la présence du journal afin de ne pas
  introduire d'erreur dans les tests ou les contextes hors page.

## `STORE`

API disponible :

- `lireTexte(cle, defaut)`, `ecrireTexte(cle, valeur)`, `retirer(cle)` ;
- `lireJson(cle, defaut)`, `ecrireJson(cle, valeur)` ;
- `declarer(cle, type)` pour le registre des nouvelles clés ;
- `CLEFS` expose le registre des 34 clés existantes, toutes sous `tambour5.`.

Les noms physiques existants sont conservés. `ecrire*` rend un booléen ; une
erreur ou un quota est journalisé et jamais transformé en succès silencieux.
Le module de dossier de `ui-dossier.js` a été renommé `DOSSIER` pour libérer le
nom global `STORE` qu'il monopolisait.

Les 76 accès directs existants ont été migrés. `no-restricted-globals` interdit
les nouveaux accès hors de `STORE`, et `tester-socle.js` vérifie l'absence
d'appels directs dans l'interface, le moteur et les sources.

L'ancienne clé `tb-smart-alias` est lue une seule fois si la nouvelle clé
`tambour5.smart.alias` manque, puis recopiée et retirée après écriture réussie.

Les gros documents IndexedDB (projet, bibliothèques, échantillons) gardent leurs
interfaces et leurs files d'écriture actuelles.
