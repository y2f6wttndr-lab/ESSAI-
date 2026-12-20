# Journal des lots — PROTOPORTRAIT-REFACTO

Chaque lot est arrêté si une porte est rouge. Les preuves détaillées et le suivi par identifiant sont dans `ETAT.md`.

## Lot 0 — référence de départ et nettoyage

- Empreintes de l'original et de la copie enregistrées.
- Vérificateur et tests mémoire existants exécutés : verts (voir `REFERENCE-DEPART.md`).
- Six documents copiés sous `docs/plans/`.
- `.tmp/`, `clavier-rgb-temp.html` et `tambour-batterie.html` retirés de la seule copie.
- Aucun code de production modifié.

Portes : référence disponible ; copie constructible ; original intact.

## Lot 1 — A0 : sources et assembleur

- La copie a été resynchronisée sur les 23 fichiers de production plus récents
  de l'original avant de découper (`SYNCHRONISATION.md`).
- Les quatre sorties déclarées générées et `moteur/synthe-worklet.js` sont
  désormais découpées en 92 fragments sous `sources/`. Le cinquième fichier est
  inclus parce que son bloc `tb-pfx` est le même que celui des worklets
  générés ; sans cela une correction des effets manquerait le chemin réellement
  chargé.
- Onze groupes de fragments identiques ont été consolidés en une seule source.
  Le fragment `sources/commun/effets-jeu.js` est partagé par
  `engine/worklet.js` et `synthe-worklet.js`. La copie `sources/tb-synth/10-effets-jeu.js`
  est gardée séparée en A0 : elle ne diffère que par l'indentation ; elle a été
  supprimée au lot 10 au profit de la source commune.
- Le découpage reproduit les cinq sorties octet pour octet, en-têtes compris.
  Les fins de ligne sont portées par le manifeste (LF pour `moteur.js`, CRLF
  pour les quatre autres cibles).
- `outils/assembler.js` écrit ou contrôle (`--ecrire`, `--check`) et analyse la
  syntaxe des sorties. `outils/verifier.js` et `scripts/build-ipa.sh` refusent
  une sortie qui ne correspond plus à ses sources.
- Commandes du lot : `node outils/assembler.js --check` vert (5 sorties),
  `node outils/verifier.js` vert, `node outils/tester-memoire.js` vert.

Portes : assembleur vert, vérificateur vert, tests mémoire verts, original
intact. Le script d'extraction initial a été retiré après la preuve.

## Lot 2 — A1–A3 : hygiène, outillage, CI

- `.gitignore` complété (`.eslintcache`, `*.log`) en conservant les règles
  existantes sur `node_modules`, `web`, `build`, `out`, le monofichier et les IPA.
- `npm test` passe par `outils/tester.js` : assemblages + suites mémoire, chaque
  suite dans son processus. Les audits s'ajouteront à cette liste.
- ESLint 9.39.5 ajouté en dépendance de développement, configuration plate
  `eslint.config.js`. Les fragments de `sources/` sont exclus du lint car ce ne
  sont pas des scripts autonomes ; les cibles assemblées sont, elles, vérifiées.
- `no-empty` est en avertissement (110 occurrences avant B4) et passera en
  erreur au lot B4. `no-unused-vars` est en avertissement (114 occurrences).
  `eqeqeq` est désactivée : 760 comparaisons souples existent, souvent
  volontaires ; les convertir en masse changerait le comportement. Le constat
  est écrit dans `OUTILLAGE.md`.
- `no-implicit-globals` ne convient pas à cette architecture de scripts
  classiques : chaque fichier expose volontairement ses globaux. La règle est
  remplacée par la décision documentée, le mode strict et les tests de
  chargement.
- Le workflow CI lance désormais le vérificateur, `node outils/tester.js` et
  ESLint. Le lint n'échoue pas encore sur les avertissements.
- Vérifications du lot : `node outils/tester.js` vert (2 suites),
  `node outils/verifier.js` vert, ESLint : 0 erreur, 224 avertissements sur
  78 fichiers.

Portes : outillage et CI câblés, tests verts, lint non bloquant. L'adaptation
de la règle d'égalité et l'absence de `no-implicit-globals` sont des écarts
assumés par rapport au plan initial, justifiés dans `OUTILLAGE.md`.

## Lot 3 — bugs mémoire #1 à #11

- Audit des onze bugs contre le code et les tests existants. Les correctifs de
  production étaient déjà présents : aucun refactor d'architecture n'a été
  introduit, conformément au document mémoire.
- Tests ajoutés dans `outils/tester-memoire.js` :
  - quota localStorage avant le basculement IndexedDB : `saveSound` rend faux
    et un toast « LIB NON PERSISTÉE » est émis (#5) ;
  - écriture avant la fin du boot asynchrone : les sons déjà placés dans la
    bibliothèque ne sont plus écrasés (#7) ;
  - capacité complète : 64 séquences de 64 pas, sauvegarde et relecture (#4).
- Les six scénarios de non-régression demandés par le document sont couverts
  (64 séquences, motif corrompu, bibliothèque mixte, clones, undo, projet v2).
- Matrice détaillée et références de code : `MEMOIRE-VERIFICATION.md`.
- Vérifications : `node outils/tester-memoire.js` vert,
  `node outils/tester.js` vert.

Portes : les onze bugs sont couverts par un test ou une preuve de code ; les
flux de sauvegarde, chargement, import/export et annulation restent verts.

## Lot 4a — socle B1–B4 (en cours)

- Nouveaux fichiers chargés avant tout le reste dans `index.html` :
  `interface/journal.js`, `interface/store.js`, `interface/outils-communs.js`.
- `TBX` fournit `clamp`, `clone` (sémantique JSON existante), `rr`, `pick`,
  `dbEnGain`, `gainEnDb`, `melange`, `rampe` et `rampExpo` (plancher 1e-4).
  Il est aussi exposé sur `globalThis.TBX` pour les usages CommonJS.
- Le module de dossier de `ui-dossier.js` utilisait déjà le nom global `STORE`.
  Il est renommé `DOSSIER` (définition et usages dans `ui-reglages.js`) pour
  laisser `STORE` au registre central. Aucun autre appelant n'a été trouvé.
- `STORE` gère texte, JSON, suppression et déclaration de clés ; il conserve
  les noms physiques, rend un booléen/valeur par défaut et journalise les
  erreurs. La migration des appels `localStorage` existants n'est pas encore
  faite.
- `journal` fournit `avertir` (visible en `?debug`) et `grave` (toujours), avec
  déduplication par zone pendant 5 s.
- Helpers déplacés vers `TBX` : `clamp` dans `midi.js`, `modes.js`, `pages.js`,
  `ui-base.js`, `dj-sync.js`, `module-echantillons.js`, le moteur principal et
  le moteur audio isolé ; `clone` dans le moteur principal ; `dbEnGain`,
  `gainEnDb`, `melange` et `rampe` dans le moteur audio isolé.
- Exceptions techniques documentées dans `SOCLE.md` : les worklets et
  `TB_DRUM_DSP` restent autonomes car leur code est sérialisé ou exécuté dans
  le fil audio ; les tirages `R/rr/pick` du générateur restent locaux jusqu'au
  lot du RNG seedé.
- Nouveau test `outils/tester-socle.js` branché dans `outils/tester.js` :
  TBX, journal, STORE, ordre de chargement. Trois suites passent.
- Vérifications : `node outils/verifier.js` vert (76 scripts valides),
  `node outils/tester.js` vert (3 suites), ESLint : 0 erreur.

Portes : socle disponible et testé ; B1, B2 et B4 restent ouverts pour les
migrations de call-sites et le nettoyage des catch.

## Lot 4b — B4 : catch vides et lint bloquant

- Les 110 catch vides relevés par ESLint ont été remplacés :
  - moteur principal et moteur audio isolé : `journal.grave` ;
  - sauvegarde du moteur : `journal.avertir` ;
  - appels de jeu et niveau de la faceplate (`TB.noteOn`, `TB.noteOff`,
    `TB.level`) : `journal.grave` ;
  - autres catch optionnels de l'interface, MIDI natif : `journal.avertir` ;
  - worklets (dont le code est sérialisé/exécuté dans l'AudioWorklet) :
    `console.error` avec garde, car `journal` n'y existe pas.
- Chaque nouvel appel est protégé par la présence de `journal`, pour que les
  tests et les contextes hors page ne régresse pas. `journal` est désormais
  publié sur `globalThis`.
- 109 emplacements sources/manuscrits ont été modifiés ; le catch du fragment
  FM partagé couvre à lui seul les warnings de deux cibles générées.
- `no-empty` est passée en erreur dans `eslint.config.js`. Le lint ne produit
  plus aucune erreur ni avertissement `no-empty` ; il reste 114 avertissements
  `no-unused-vars`, déjà constatés.
- Vérifications : assemblage des 5 cibles, `node outils/verifier.js` vert,
  `node outils/tester.js` vert (3 suites), ESLint 0 erreur.

Portes : B4 vert et bloquant. B1 reste ouvert pour les aléas du générateur et
B2 pour la migration des accès `localStorage`.

## Lot 4c — B2 : migration complète vers STORE

- Les 76 accès directs à `localStorage` (interface, modules et fragments du
  moteur) passent désormais par `STORE` : lecture/écriture texte, JSON,
  suppression, avec conservation des noms et des formats bruts existants.
- Cas sensibles traités explicitement :
  - suspension/arrêt du moteur : le repli localStorage utilise le booléen rendu
    par `STORE.ecrireTexte` ;
  - bibliothèque de sons (`ui-memoire`) : lecture JSON, écriture JSON et retour
    booléen avec toast de quota ;
  - voix personnelles (`ui-parole`) : `garderVoix` rend directement le résultat
    d'écriture ;
- `STORE.CLEFS` déclare les 34 clés existantes sous préfixe `tambour5.`.
  L'ancienne clé d'alias SMART, `tb-smart-alias`, est reprise dans
  `tambour5.smart.alias` puis supprimée après écriture réussie.
- ESLint interdit maintenant tout accès direct à `localStorage` dans
  l'interface, le moteur et `midi-ios.js` (hors `interface/store.js`). Un test
  de `tester-socle.js` vérifie aussi cette absence sur les sources.
- Le harnais mémoire charge `journal` et `STORE` avant le moteur, comme la page.
- Vérifications : `node outils/verifier.js` vert, `node outils/tester.js` vert
  (3 suites, dont la reprise SMART), ESLint 0 erreur.

Portes : les quatre actions B1–B4 sont traitées ; le lot 4 est clos.

## Lot 5 — B5/B6 : découpage UI et durcissement DOM

- Trois gros fichiers à fermeture unique ont dépassé le seuil :
  - `interface/ui-pistes.js` (1 536 lignes) → 4 fragments `sources/ui/ui-pistes/` ;
  - `interface/ui-fredonne.js` (1 021 lignes) → 2 fragments `sources/ui/ui-fredonne/` ;
  - `moteur/modules/module-echantillons.js` (807 lignes, découvert par le
    contrôle automatique) → 2 fragments `sources/modules/module-echantillons/`.
- Les trois cibles ont été ajoutées au manifeste : l'assemblage passe de 5 à
  8 cibles et de 92 à 100 fragments. Chaque découpage a été vérifié identique
  octet pour octet avant l'ajout de l'en-tête « FICHIER FABRIQUÉ ».
- Choix explicite : ces closures ne sont pas converties en plusieurs scripts
  avec un état global. Le découpage se fait dans les sources, le runtime reste
  un script assemblé par vue. Le seuil de 800 lignes s'applique aux sources
  manuscrites ; un test le vérifie et exempte les 8 cibles assemblées.
- `h()` n'accepte plus d'option `html`/`innerHTML` : le seul usage direct
  restant est un balisage statique sans interpolation dans `ui-faceplate.js`,
  désormais commenté. Aucun appelant de l'option supprimée n'existait.
- Vérifications : assemblage 8/8 conforme, vérificateur vert, tests verts
  (3 suites, dont seuil de taille et absence de `localStorage` direct), ESLint
  0 erreur. Chargement headless Edge de `index.html` : DOM rendu, aucune erreur
  JavaScript dans le journal du navigateur.

Portes : B5/B6 traités ; revue visuelle/tactile sur écrans réels laissée à la
campagne de validation finale, comme prévu pour les lots dépendant de l'iPad.

## Lot 6 — architecture état UI et façade MIDI

- Nouvelle source `interface/etat.js`, chargée avant le moteur, qui enveloppe
  l'état existant sans le dupliquer :
  - `ETAT.kit` et `ETAT.transport` sont des lectures de l'état courant ;
  - `ETAT.abonner(fn)` renvoie une fonction de désinscription ;
  - les événements ST sont regroupés et dédupliqués sur un seul
    `requestAnimationFrame` (repli `setTimeout` hors navigateur) ;
  - un seul pont est enregistré dans `ST.listeners`, quel que soit le nombre
    d'abonnés.
- Les lectures directes de `TB.S.kit` (et l'alias local `S.kit`) ont été
  remplacées par `ETAT.kit` dans l'interface et les sources UI : le contrôle
  `tester-socle.js` refuse toute lecture directe restante.
- Les quatre abonnements directs `ST.listeners.push` de l'interface et des UI
  ont été remplacés par `ETAT.abonner`. Il n'y a plus de push direct hors
  d'`etat.js`, là où le pont est installé.
- Façade MIDI :
  - `MIDI.disponible` et `MIDI.source` (`web`, `natif`, `aucun`) remplacent les
    inspections directes de `navigator.requestMIDIAccess` dans `ui-base.js` ;
  - `MIDI.onNote(fn)` reçoit les notes effectivement jouées `{ on, piste, note,
    vel, midi, canal }` et renvoie une fonction de désinscription ;
  - les notes tenues produisent un note-on et un note-off ; les one-shots
    batterie n'ont pas de note-off ;
  - le pont natif `midi-ios.js` reste la couche qui polyfille Web MIDI : la
    façade n'a donc qu'un seul chemin d'entrée.
- Tests ajoutés : `tester-socle.js` (ETAT, lots, désabonnement, absence de
  lecture/abonnement directs) et `outils/tester-midi.js` (disponibilité,
  source native, notes simulées, désabonnement, absence d'accès direct).
- Vérifications : `node outils/verifier.js` vert (77 scripts), `node
  outils/tester.js` vert (4 suites), ESLint 0 erreur, chargement headless Edge
  sans erreur JavaScript.

Portes : ARC-ETAT et ARC-MIDI traités, ARC-ESM toujours écarté. Les lectures
d'autres pans de l'état (patterns, réglages MIDI) restent directes : ce lot
porte sur `kit`, `transport` et les notifications d'état.

## Lot 7 — latence, hors validation iPad

- Chemin MIDI :
  - le moniteur n'est formaté et empilé que lorsque la page MIDI avancée est
    ouverte (`MIDI.setMonitor`, piloté par `ui-reglages.js`) ;
  - le suivi d'horloge et l'écriture de synchro ne repartent plus à chaque
    message : cache `followCache`, mise à jour au changement seulement ;
  - les voyants SMC sont regroupés sur une image d'animation
    (`syncLedsSoon`) au lieu d'être synchronisés à chaque message ;
  - aucun chemin de thru MIDI n'a été trouvé : rien à désactiver.
- Chemin tactile : le `pointerdown` direct a été vérifié ; aucun rAF n'a été
  introduit. `SMART.autoPress`/`smartJoue` restent avant le coup car leur
  résultat décide si le coup immédiat doit être joué ; les déplacer changerait
  le comportement.
- Démarrage et rendu à froid :
  - `DEVST.froid` et `DEVST.froidMs` comptent les rendus synchrones de
    `getBuf`, et le rapport développeur les affiche ;
  - `precharger()` prépare dans le worker les deux variantes de bruit des
    premiers pas du kit courant ;
  - il est déclenché après `TB.init()` puis, au repos seulement, 260 ms après
    une édition d'état ; il est ignoré pendant la lecture.
- Mesures/iPad :
  - le préchargement `audioWorklet.addModule` avant le toucher n'est pas
    appliqué : pré-créer le contexte contredit l'ordre de configuration du
    tampon (QA1631) et ne peut pas être validé sans iPad ;
  - à l'époque de ce lot, le défaut était `large` sur l'app iPad et `stable`
    ailleurs ; il est depuis passé à `stable` partout (`LATD='stable'`), avec
    `normale` à 9 ms ;
  - la valeur réellement accordée reste visible dans les réglages de latence ;
  - le protocole est dans `docs/refacto/LATENCE.md` et le classeur
    `docs/mesures-latence.csv` est prêt pour les campagnes réelles.
- Tests : suivi d'horloge, moniteur fermé, façade MIDI, exposition de
  `precharger()` et de `DEVST.froid` ; assemblage, 4 suites, ESLint et headless
  Edge verts.

Portes : LAT-MIDI, LAT-TACTILE et LAT-FROID traités. LAT-BOOT, LAT-TAMPON et
LAT-MESURE restent à valider sur iPad avant de changer le démarrage ou le
tampon par défaut.

## Lot 8 — cohérence aléatoire R1–R8

- Nouveau module partagé `moteur/schema-params.js`, chargé avant
  `moteur/aleatoire.js`, le moteur et l'interface :
  - `TB_RNG` seedé (graine exposée par `TB.random.seed`, état par
    `TB.random.etat`) ;
  - `PARAM_SCHEMA` par famille (batterie, voix, animal, nappe, FM et modules) ;
  - `TB_SOUND` : validation, contraintes, ancres, statistiques et motifs de
    rejet.
- Le RNG seedé remplace `Math.random` dans `moteur/aleatoire.js` et dans les
  sources du moteur principal. Les usages restants sont dans les DSP et
  worklets, hors du chemin de génération (50 au relevé complet de l'inventaire).
- Tous les tirages de sons (API, clones, kits, ambiances) passent par
  `randStyleControle` / `randFullControle` :
  - jusqu'à 8 re-tirages si R1/R2 échoue, puis repli nominal journalisé ;
  - ancres héritées par famille et par style, réinitialisées au changement de
    style ;
  - style, caractère et famille inconnus traités explicitement et journalisés.
- L'audit `outils/audit-coherence.js` tire 10 000 sons par famille (graine 1) :
  rejets maximaux 2,28 %, aucun repli, aucun champ hors schéma, environ 7,8 s.
  Il est intégré au lanceur de tests (suite « audit aléatoire »).
- L'audit a révélé un défaut de cohérence TTS : `lang` passait par la jitter
  bornée 0..1 et `vshift` signé était ramené dans 0..1. Les deux sont corrigés
  et couverts par `outils/tester-aleatoire.js`.
- Portée exacte : le schéma centralise les bornes de sécurité des tirages ; les
  plages créatives des styles et les bornes d'édition de l'interface restent
  séparées. R2 est mis en œuvre par rejet, pas par échantillonnage conditionné.
  La génération de motifs et les DSP ne sont pas couverts par ce schéma.

Portes : R1–R8 traités, avec les limites ci-dessus ; 6 suites vertes, 78
scripts valides, ESLint 0 erreur, audit 10 000 tirages dans le budget de 30 s.

## Lot 9 — anti-répétition E1–E5

- Nouveau module `moteur/anti-repetition.js` : empreinte analytique six
  dimensions par famille, distance euclidienne pondérée, anneaux de 24
  empreintes par contexte `piste:famille` (64 contextes maximum).
- La sélection est branchée dans `TB_SOUND.tenter` via le point unique
  `tirerAvecControle` :
  - jusqu'à 8 candidats ; R1/R2 puis ancres R3 sur chacun ; distance à l'anneau ;
  - arrêt dès le seuil, sinon choix du candidat maximisant la distance après
    8 essais ; seul le son choisi entre dans la mémoire ;
  - seuil calibré à 0,003 (l'audit montre qu'un seuil plus haut produit des
    replis) ; les empreintes FM et échantillon ont été enrichies
    (ratios/feedback/détune, identité de la source).
- Persistance : la mémoire est écrite dans `toJSON()` sous `repetition` et relue
  par `load()` ; elle suit le projet et les séquences de bibliothèque. Les
  presets humains `presetAnimal`, `presetVoix` et `presetModule` alimentent la
  mémoire via `memoirePreset`.
- Audit `outils/audit-repetition.js` : 500 tirages/famille, 10 familles, seuil
  0,003, graine 1 en mode mixte : 0 % de repli max-min, 100 % des fenêtres de
  24 conformes, coût maximal 0,242 ms/tirage. Les modes `style` et `libre` et
  les graines 2/3 passent aussi les critères. L'audit R8 est conservé sans
  sélection pour rester sous 30 s.
- Inventaire `outils/inventaire-generateurs.js` : aucun tirage sonore direct hors
  enveloppes, 0 `Math.random` dans les sources de génération, 4 crochets de
  presets humains. Les motifs, notes DJ/modes, fredonnement et DSP sont
  explicitement exemptés.
- E3 (paramètres de variation supplémentaires) est écarté : l'audit ne montre
  aucun repli au seuil calibré et les dimensions existantes suffisent ; aucun
  paramètre DSP n'a été ajouté.

Portes : E1, E2, E4 et E5 traités ; E3 écarté par audit. 8 suites vertes,
79 scripts valides, ESLint 0 erreur.

## Lot 10 — effets de jeu, premier lot

- Unification de `TBPfx` : l'ancienne copie indentée
  `sources/tb-synth/10-effets-jeu.js` est supprimée ; les trois worklets
  partagent `sources/commun/effets-jeu.js` (99 fragments uniques).
- Corrections livrées : S1 CRUSH (anti-repliement, dither déterministe), S2
  PITCH (fenêtre adaptative), S3 REVERB (pré-delay 10–30 ms), S5 FILTER (plage,
  Q, sécurité), S8 COMPRESSOR (ratio, genou, makeup découplé), V1 COMB, V2 RING,
  V3 CUTTER (profondeur), V6 DUB, V7 TEMPO DELAY, V8 GATE (enveloppe pré-effets,
  libellé seuil), V9 ROLL (historique séparé), T1/T2/T5 partiel/T6.
- Nouvel audit `scripts/audit-pfx.js` : 18 effets × 5 positions, 90 rendus,
  shim `AudioWorkletProcessor`, mesures crête/RMS/mono/stabilité/CPU. Le CSV
  complet est `docs/mesures-effets.csv` : 0 non-fini, 0 alerte, ~11 s sur Node.
  Il est intégré comme suite « audit effets » de `outils/tester.js`.
- Restent : S4, S6, S7, V4, V5, T3, T4, la poursuite RMS de S8, l'anti-rebond
  de V3 et la garantie downmix de T5. Les baisses de niveau COMB/COMPRESSOR
  sont mesurées et renvoyées à T3.

### Deuxième lot d'effets

- S6 REVERSE : table 1 MES. → 1/16, alignement grille (`g16`), libellé UI en
  type `st`. Un passage d'audit `--lead=2.5` confirme la sortie aux grandes
  tranches, que la durée par défaut ne couvrait pas.
- S7 DIRTY : cloche post-saturation 3,5 kHz, Q 0,7, profondeur −3·xs dB.
- S8 : poursuite RMS automatique bornée à ±2 dB / 300 ms ; ratio, genou et
  makeup découplé déjà en place.
- V3 CUTTER : verrouillage de section 30 ms en plus de la profondeur réelle.
- V4 TALKBOX : normalisation des cinq voyelles par table `TKNORM` (facteurs
  mesurés par l'audit, à valider à l'écoute) et souffle passe-bande 1–4 kHz sur
  LCG déterministe. Le niveau x=0,5 passe de 0,534 à 0,209 (dry 0,209).
- V5 VIBROFLANGE : wobble réécrit en vrai vibrato à retard court, profondeur
  ±0,3–1,5 % entre 2 et 9 Hz ; flanger inchangé.
- V6 : wow/flutter du DUB calculé par bloc interpolé ; CPU Node x=0,5 ramené
  de 12,0 à 7,8 %.
- Les baisses de niveau COMB/COMPRESSOR et la garantie mono restent portées par
  T3/T5. S4, T3 et T4 restent à faire.

### Troisième lot — S4

- S4 STUTTER : enveloppe RMS 8 ms sur anneau de 2 s tenue pendant
  l'enregistrement, détection au moment où la tranche allait se répéter, et
  recalage `S.s0 = dernier pic − longueur` si la tranche est à plus de 6 dB
  sous ce pic.
- Le scénario dédié de l'audit (signal actif avant 0,2 s, STUTTER engagé à
  0,25 s, mesure après 0,4 s) rend un RMS de 0,349 sans sortie non finie.
- Restent T3, T4 et la garantie mono T5.

### Quatrième lot — T4 presets par famille

- Nouveau fichier `interface/presets-fx.js` (script classique, global
  `FXPRESETS`) avec cinq familles (KICK, CAISSE, CYMBALE, TOMTOM, BASSE) et une
  position par effet.
- Bouton « ADAPTÉ » dans l'en-tête de l'écran EFFETS : un menu choisit la
  famille, puis applique les positions `x` aux effets présents dans les barres.
  Le placement des effets et l'état allumé/éteint des barres ne changent pas.
  Aucune nouvelle clé de stockage : les positions restent dans `PFX.x`.
- Les valeurs sont une première table de travail, à valider à l'écoute ; le
  branchement a été vérifié par un mock Node (5 familles, 16 positions
  appliquées sur les barres par défaut) et le bouton est présent dans le DOM
  headless.
- Restent T3 et T5. Vérificateur : 80 scripts, 104 références HTML.

### Cinquième lot — T3 compensation de loudness

- Table `T3TRIM` de 18 trims en dB et table linéaire `T3LIN`, appliquées à la
  sortie wet de chaque effet ; cible lissée sur 100 ms et courbe égophon
  inverse `1+(gain−1)·mix`. Les exemples du plan (CRUSH +2, DIRTY +1,5,
  RING +1, GATE −0,5, COMP +2) sont repris ; les autres valeurs sont
  provisoires et calées sur l'audit.
- Effet mesuré à x=0,5 : COMPRESSOR −6,16 → −4,19 dB, COMB −8,74 → −5,78 dB,
  RING −3,44 → −2,45 dB, CUTTER −2,99 → −1,04 dB. DIRTY passe à +3,50 dB
  selon l'exemple du plan. COMB et COMPRESSOR restent au-delà du seuil T5 de
  3 dB.
- Le CPU Node de PITCH atteint 12,68 % ; ce n'est pas une mesure iPad.
- Restent T5 et la batterie d'audit complète. Vérificateur : 80 scripts,
  104 références HTML.

Portes : 9 suites vertes, 80 scripts valides, 8 cibles et 99 fragments.

## Lot 11 — routage RT1–RT7

- RT1 : le plan déclaratif `TA.plan.standard` / `avecDJ` est la table centrale
  des arêtes (35 nœuds/52 liens standard, 43/63 avec DJ).
- RT2 : `Moteur.remplacer` branche le nouveau avant de couper l'ancien ; un
  échec de connexion est simulé et annulé sans modifier le graphe existant.
- RT3 : `normaliser()` refuse tout cycle avant création de nœud ou `connect` ;
  les boucles BBD/réverbération restent internes aux briques.
- RT4 : compteurs `crees/detruits/vivants` ; 38 nœuds créés et détruits après
  montage, remplacements, rollback et libération.
- RT5 : couverture vérifiée pour les sources standard, DJ et les bus ; le
  moteur principal monte bien le plan et `mkNode` alimente les entrées de
  tranches. Les platines DJ passent par `dj.fx`, pas par `fx.jeu`.
- RT6 : `lisser()` 12 ms sur tranches, gain de bus et retours.
- RT7 : nouvel audit `outils/audit-routage.js`, intégré comme dixième suite ;
  rapport JSON `docs/mesures-routage.json`.

Portes : 10 suites vertes, 80 scripts valides, 8 cibles et 99 fragments.

## Lot 13 — rapport final et validation

- Rapport rédigé : `docs/refacto/RAPPORT-FINAL.md`.
- Original revérifié : 428 fichiers, 0 écart SHA-256.
- Portes finales : 10 suites vertes, 80 scripts, 104 références HTML, ESLint
  0 erreur / 120 avertissements, headless sans erreur JavaScript.
- Réserves : T5 COMB/COMPRESSOR, détecteur C2/C5 (contenu volontairement
  discontinu inclus), rollback et mesure C7 sur iPad, écoute A/B et banc iPad.

## Lot 12 — anti-glitch C1–C8 (partiel)

- C1 : `bus.somme.regler('gain')` et `source.echantillons.regler('gain')`
  passent par `lisser()` ; l'audit recense 35 affectations directes restantes,
  toutes en création/note ou réglage statique.
- C3 : aucune rampe exponentielle vers zéro, `TBX.rampExpo` présent.
- C4 : burst + 10 s de silence sur COMB, DUB, TEMPO DELAY et ROLL : pic ≤ 0,52,
  queue décroissante.
- C6 : lecture cubique Hermite dans `Dly`, utilisée par PITCH.
- C8 : limiteur `tb-dyn` clip, 32 voix fortes, pic 1,0000.
- C5 : fondus de démarrage et de jointure portés à 5 ms sur STUTTER, ROLL et
  SLICE ; S4 remet le fondu à zéro lors d'un recalage.
- `outils/audit-glitch.js` créé, avec torture 32 voix / 500 bascules. Le test
  complet signale 16 192 événements de courbure : le détecteur ne sépare pas
  encore les clics du caractère volontairement discontinu de CRUSH/DIRTY/STUTTER/
  SLICE. C2/C5 restent en cours, C7 (underrun) en réserve iPad. L'outil n'est
  pas branché dans la CI tant que ce critère n'est pas stabilisé.
- C7 : compteur de gaps dans TBPfx, remonté par la brique d'effets vers
  `TA.surveillance` et exposé par `TB.eco.gaps` ; un décalage simulé de 50 ms est
  détecté par l'audit.

Portes : 10 suites vertes, 80 scripts valides, 8 cibles et 99 fragments.
