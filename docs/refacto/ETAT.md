# État du programme de refactorisation

Dernière mise à jour : programme livré — rapport final `RAPPORT-FINAL.md` ; réserves de validation listées.

Légende : `à faire`, `en cours`, `fait`, `vérifié`, `en réserve`, `à valider iPad`, `rejeté` (avec motif), `écarté` (audit).

La copie fournie était plus ancienne que la source pour 21 fichiers de
production ; elle a été resynchronisée avant A0 (`SYNCHRONISATION.md`).

## Portes transverses

| Porte | Statut | Preuve |
|---|---|---|
| Référence de départ et original intact | fait | `REFERENCE-DEPART.md`, `empreintes-original-depart.txt` ; 428 fichiers revérifiés, 0 écart |
| Vérificateur existant | vert avant refactor | 97 références, 73 scripts valides |
| Tests mémoire existants | verts avant refactor | `outils/tester-memoire.js` |
| Source → sorties générées reproductible | fait | 8 cibles, 99 fragments, contrôle en mode `--check` |
| Tests, lint et audits en CI | fait | **10 suites** vertes, lint 0 erreur, audits aléatoire, anti-répétition, effets, routage et inventaire câblés ; audit anti-glitch diagnostic hors CI |

## Phase A — hygiène et fondations

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| A0 | Sources et assembleur bit-exact pour les fichiers générés | fait | 4 sorties déclarées + `synthe-worklet.js` ; `outils/assembler.js --check` vert ; sorties identiques à l'original au découpage |
| A1 | `.gitignore` et artefacts de build | fait | logs et cache ESLint ajoutés ; sorties de build déjà ignorées |
| A2 | Retrait des artefacts morts de la copie | fait | lot 0 : `.tmp`, `clavier-rgb-temp.html`, monofichier retirés de la copie |
| A3 | Vérificateur, tests et lint en CI | fait | jobs : vérificateur, `tester.js`, ESLint ; le lint passe en erreurs bloquantes après B4 |

## Phase B — refactorisations locales (sans changement de comportement)

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| B1 | Helpers communs `TBX` | fait | helpers du fil principal migrés ; helpers sérialisés des worklets et aléas propres au générateur laissés locaux, motifs dans `SOCLE.md` |
| B2 | Registre de stockage `STORE` et migration | fait | 76 accès migrés, 0 accès direct restant ; registre de 34 clés ; garde ESLint `no-restricted-globals` |
| B3 | Idiome `== null` fixé par lint | rejeté | 760 comparaisons souples existantes, souvent volontaires ; `eqeqeq` désactivée pour ne pas changer le comportement en masse |
| B4 | Journal et suppression des catch vides | fait | 110 catch vides traités ; `no-empty` en erreur bloquante ; lint à 0 erreur |
| B5 | Découpage des monolithes UI | fait | ui-pistes, ui-fredonne et module-echantillons découpés en sources assemblées ; zéro manuscrit > 800 lignes ; smoke headless OK |
| B6 | Durcissement de `h()` et de l'HTML dynamique | fait | option `html`/`innerHTML` retirée de `h()`, aucun appelant ; seul `innerHTML` restant statique et documenté |

## Bugs mémoire

| ID | Bug | Statut | Preuve / note |
|---|---|---|---|
| #1 | `loadSound` / `voice.set` partiels | vérifié | tests : validation avant mutation, motif corrompu, undo atomique |
| #2 | Perte ou alias de motif au `swapPat` | vérifié | test : copies profondes de deux emplacements |
| #3 | `fromJSON('song')` avec slot hors bornes | vérifié | test : index borné et emplacement corrompu retiré |
| #4 | Sauvegarde projet limitée au localStorage | vérifié | tests : IndexedDB, migration localStorage, 64 séquences de 64 pas |
| #5 | Fallback `store()` trompeur | vérifié | test de quota : retour faux et toast ; échec IndexedDB replié et signalé |
| #6 | Import de bibliothèque lâche | vérifié | tests : items invalides comptés, piste rechargée |
| #7 | Course `lib=null` / `boot()` | vérifié | test : écritures avant la fin du boot conservées par le boot |
| #8 | Export de projet sans la bibliothèque | vérifié | test : projet v2 avec bibliothèque et sons ; v1 sans bibliothèque |
| #9 | `projectJSON()` pouvant lever | vérifié | export asynchrone testé en v2 ; handler `ui-reglages.js` avec catch et toast |
| #10 | Undo `swapPat` vidant les historiques | vérifié | test : annulation d'un changement de séquence et motif restauré |
| #11 | Validation lâche à l'import de projet | vérifié | test : clé racine inconnue signalée et ignorée, projet chargé |

## Architecture UI/MIDI

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| ARC-ESM | Migration ESM progressive | rejeté | décision : scripts classiques, pas de bundler, ordre contractuel |
| ARC-ETAT | État UI observable et abonnements | fait | `ETAT` chargé tôt ; 114 lectures `ETAT.kit` dans l'interface ; 4 abonnements ST migrés ; plus de lecture de kit ni d'abonnement directs ; test des lots rAF |
| ARC-MIDI | Façade d'entrée MIDI unique | fait | `MIDI.disponible`, `MIDI.source`, `MIDI.onNote` ; plus d'inspection de `requestMIDIAccess` dans l'interface hors module MIDI ; test par messages simulés |

## Latence

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| LAT-MIDI | Moniteur, follow/sync, LED et thru hors du chemin critique | fait | journalisation seulement moniteur ouvert ; follow/sync sur changement ; voyants SMC groupés ; aucun thru trouvé |
| LAT-TACTILE | Chemin pointerdown direct et traitements non urgents différés | fait | voir `LATENCE.md` : chemin direct conservé, SMART reste avant le coup car il décide du déclenchement |
| LAT-FROID | Pré-rendu DSP au repos et compteur de rendus froids | fait | préchargement worker des deux variantes, au boot puis 260 ms après édition au repos ; `DEVST.froid` et `froidMs` exposés |
| LAT-BOOT | `addModule` pendant le boot | à valider iPad | non appliqué : pré-créer le contexte avant le toucher contredit l'ordre de session/tampon QA1631 ; reprise après mesure iPad |
| LAT-TAMPON | Tampon iOS, mesure et défaut éventuel | fait pour le défaut ; mesure iPad à faire | `LATD='stable'` partout, `normale` = 9 ms ; `large` reste choisi à la main ; aucune nouvelle bascule sans mesure |
| LAT-SORTIE | Synchro visuelle iOS 17 sans `ctx.outputLatency` | fait | repli sur `AVAudioSession.outputLatency` via `audioBuffer()` ; avertissement Bluetooth ; campagne sur iPad restante |
| LAT-CACHE | Cache batterie plafonné en octets | fait | 40 Mio (`CACHE_MAX_OCTETS`) + garde-fou 160 tampons ; valeur à calibrer sur l'iPad le plus modeste |
| LAT-MESURE | Protocole note→son et campagnes | à faire | protocole dans `LATENCE.md`, classeur `docs/mesures-latence.csv` ; campagnes iPad à réaliser |

## Génération aléatoire

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| R-SEED | RNG seedé et reproductible | fait | `TB_RNG` (graine exposée par `TB.random.seed`) ; plus aucun `Math.random` dans les sources de génération et le moteur principal |
| R1 | Validation des paramètres et repli | fait | `TB_SOUND.validerParams` ; plages, FM, enveloppe, gain, Nyquist, filtre ; 8 essais puis nominal journalisé |
| R2 | Contraintes inter-paramètres | fait | rejets mesurés : filtre/fondamental, decay court/release long, boucle, sources muettes ; audit sous 2,3 % |
| R3 | Ancrages et variation bornée | fait | mémoire par objet son, famille et style ; bandes par famille ; changement de style libre |
| R4 | Fallback explicite et journal | fait | style inconnu, famille inconnue et 8 échecs journalisés ; aucun catch vide |
| R5 | Schéma `PARAM_SCHEMA` unique | fait | table de sécurité unique chargée par la page ; les plages créatives des styles et les bornes d'édition UI restent séparées |
| R6 | Module partagé moteur/UI | fait | `moteur/schema-params.js` chargé avant `aleatoire.js`, le moteur et l'interface |
| R7 | Génération dépendante du style | fait | plages de styles historiques conservées ; ancres réinitialisées au changement de style ; audit par blocs de styles |
| R8 | Audit hors-ligne | fait | `outils/audit-coherence.js` : 10 000 tirages/famille, graine 1, 0 repli, 0 champ hors schéma, ~7,8 s ; rejets max 2,28 % |

## Anti-répétition

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| E1 | Empreinte analytique six dimensions | fait | `TB_REPETITION.empreinte` : six dimensions [0;1], formules par famille, distance pondérée |
| E2 | Mémoire 24 entrées et persistance | fait | anneaux de 24 par piste:famille, 64 contextes max ; sérialisés dans le projet et relus ; presets humains branchés |
| E3 | Paramètres de variation supplémentaires | écarté | audit E5 : 0 % de repli max-min, 100 % des fenêtres au seuil calibré ; aucune dimension DSP supplémentaire nécessaire |
| E4 | Inventaire et matrice de couverture | fait | `outils/inventaire-generateurs.js` ; 0 tirage sonore hors enveloppes ; couverture dans `REPETITION.md` |
| E5 | Audits de répétition | fait | `outils/audit-repetition.js` : 500/famille, seuil calibré 0,003, 0 % de repli, 100 % des fenêtres, coût max 0,242 ms/tirage |

## Effets — Strawberry

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| S1 | CRUSH : anti-repliement et quantification | fait | filtre avant échantillonneur, dither LCG déterministe, courbe de bits ; audit OK |
| S2 | PITCH : fenêtre adaptative | fait | fenêtre 30–120 ms selon le pitch |
| S3 | REVERB : pré-delay et libellé | fait | pré-delay 10–30 ms ; libellé UI en RT |
| S4 | STUTTER : armement sur contenu utile | fait | enveloppe RMS 8 ms et recalage sur le dernier pic ; scénario S4 OK dans l'audit |
| S5 | FILTER : plage et résonance | fait | plage élargie, Q plafonné, `sc()` sur la sortie |
| S6 | REVERSE : alignement sur la grille | fait | table 1 MES. → 1/16, alignement grille, libellé « st » |
| S7 | DIRTY : EQ post-saturation | fait | cloche 3,5 kHz Q 0,7, profondeur −3·xs dB |
| S8 | COMPRESSOR : makeup découplé | fait | ratio 3–12, genou 6 dB, makeup découplé, poursuite RMS ±2 dB / 300 ms |

## Effets — Vanilla

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| V1 | COMB : stabilité et normalisation | fait | feedback 0,55–0,85 et normalisation ; baisse de niveau résiduelle à compenser par T3 |
| V2 | RING : suppression des trous | fait | modulation 0,65+0,35·sin |
| V3 | CUTTER : profondeur réelle | fait | profondeur 0,06+0,14·hum et anti-rebond de section 30 ms |
| V4 | TALKBOX : égalisation et souffle | fait | table TKNORM (à valider à l'écoute) et souffle passe-bande 1–4 kHz |
| V5 | VIBROFLANGE : vrai vibrato | fait | wobble à retard court, ±0,3–1,5 % de vitesse, 2–9 Hz |
| V6 | DUB : plafond de feedback | fait | plafond 0,82 et wow/flutter déterministe |
| V7 | TEMPO DELAY : feedback musical | fait | croisement 0,35, HP/LP de boucle, ligne droite décalée |
| V8 | GATE : sémantique et détection pré-effets | fait | enveloppe pré-effets ; libellé seuil ; double effet `gateMul` documenté |
| V9 | ROLL : buffers séparés | fait | historique ROLL `sh2` séparé ; SLICE garde l'historique partagé |

## Effets — transverses

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| T1 | Fondu perceptuel | fait | puissance 0,6, saut de puissance en régime établi |
| T2 | Lissages différenciés | fait | table `PFXTAU` 4/20/60 ms |
| T3 | Compensation de loudness | fait | table `T3TRIM` provisoire, trims wet par effet, fondu 100 ms et courbe égophon inverse ; exemples du plan repris |
| T4 | Presets par famille | fait | `interface/presets-fx.js`, bouton « ADAPTÉ », cinq familles ; table provisoire à valider à l'écoute |
| T5 | Spatialisation sûre et mono | en réserve | RING quadrature, offset TEMPO DELAY ; COMB (−5,78 dB) et COMPRESSOR (−4,19 dB) restent hors seuil à x=0,5 |
| T6 | Anti-clipping final | fait | `sc()` sur L/R après la chaîne, avant la garde NaN |

## Routage

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| RT1 | Table déclarative des arêtes | fait | `TA.plan.standard` / `avecDJ` : 35/52 nœuds-liens standard, 43/63 DJ |
| RT2 | Recâblage transactionnel idempotent | fait | branchement du nouveau avant l'ancien, rollback sur échec simulé |
| RT3 | Validation anti-cycle | fait | `verifierAcyclique` avant `connect` ; cycle synthétique refusé |
| RT4 | Nettoyage et suivi des nœuds | fait | compteurs `crees/detruits/vivants`, 38/38 après libération |
| RT5 | Matrice des bus | fait | toutes les sources atteignent `fx.jeu`/`dj.fx` et `sortie` ; tranches `fx`/`envoi` |
| RT6 | Levels de sends lissés | fait | `lisser()` 12 ms sur tranche, bus et retours |
| RT7 | Dump attendu/réel | fait | `outils/audit-routage.js` et `docs/mesures-routage.json` |

## Anti-glitch

| ID | Action | Statut | Preuve / note |
|---|---|---|---|
| C1 | Lissage des paramètres audio | fait | gains live bus/source en `lisser()` ; 35 affectations directes recensées (créations/notes) |
| C2 | Crossfade de bypass | en réserve | enveloppe TBPfx et dry/wet 12 ms ; ré-engagement pendant le fondu d'état conservé, clic STUTTER supprimé ; torture complète non concluante |
| C3 | Plancher de rampe | fait | aucune rampe exponentielle vers zéro ; `TBX.rampExpo` |
| C4 | Stabilité des boucles de feedback | fait | COMB/DUB/TEMPO DELAY/ROLL : pic ≤ 0,52, queue décroissante sur 10 s |
| C5 | Micro-fondus aux jointures | en réserve | fondus de 5 ms, état conservé au re-engagement ; ROLL 0, STUTTER 0 et SLICE 38 événements au profil |
| C6 | Interpolation et fenêtres | fait | `Dly.getCubic` utilisé par PITCH ; REVERSE à pas entier |
| C7 | Surveillance des underruns | à valider iPad | compteur de gaps dans TBPfx, `TA.surveillance`, `TB.eco.gaps` ; rollback et mesure iPad en réserve |
| C8 | Headroom et limiteur master | fait | limiteur clip 32 voix fortes : pic 1,0000 |

## Clôture

| Action | Statut |
|---|---|
| Rapport final, preuves et essais iPad | à faire |
| Original vérifié par empreinte en fin de programme | à faire |
