# Effets de jeu — phase F, lots successifs

Source des règles : `docs/plans/EFFETS-QUALITE-STRAWBERRY-VANILLA.md`.
Le processeur `TBPfx` est désormais une source unique :
`sources/commun/effets-jeu.js`, partagée par `engine/worklet.js`,
`synthe-worklet.js` et `tb-synth-module.js`. L'ancienne copie
`sources/tb-synth/10-effets-jeu.js` (seule différence : l'indentation) est
supprimée ; le manifeste compte 99 fragments uniques.

## Fait dans les lots livrés

- **S1 CRUSH** : filtre une-pôle avant l'échantillonneur-bloqueur, coupure
  `min(0,225·débit, 16 kHz)`, dither triangulaire déterministe (LCG local),
  courbe de quantification `2^(11−8·xs^1,4)`.
- **S2 PITCH** : fenêtre adaptative au pitch, bornée 30–120 ms.
- **S3 REVERB** : pré-delay 10–30 ms selon `xs` ; libellé UI affiché en RT.
- **S4 STUTTER** : enveloppe RMS glissante de 8 ms (anneau de 2 s) ; quand la
  tranche qui allait être répétée est à plus de 6 dB sous le dernier pic, elle
  est recalée pour se terminer sur ce pic. Vérifié par un scénario dédié dans
  l'audit (silence avant la tranche, sortie rejouée après recalage).
- **S5 FILTER** : plage 400 Hz–20 kHz en passe-bas, 30 Hz–18 kHz en passe-haut,
  Q plafonné à 3, sortie filtrée par `sc()` ; libellés UI alignés.
- **S8 COMPRESSOR** : ratio 3–12, genou doux de 6 dB, makeup découplé du seuil
  (`−th·0,25/20`) et poursuite RMS automatique bornée à ±2 dB (300 ms).
- **V1 COMB** : feedback piloté par le retard (0,55–0,85) et sortie normalisée
  par `1/(1+0,8·fb)`.
- **V2 RING** : modulation `0,65+0,35·sin` au lieu du sinus pur.
- **V3 CUTTER** : profondeur réelle `0,06+0,14·hum` et anti-rebond de section
  de 30 ms par verrouillage du changement de tranche.
- **V6 DUB** : feedback plafonné par `0,40+0,42·xs^1,6`, marge de capacité pour
  le wow/flutter, modulation lente 0,6 Hz + flutter déterministe.
- **V7 TEMPO DELAY** : feedback croisé à 0,35, HP 120 Hz / LP 8 kHz dans la
  boucle, ligne droite décalée de 0,8 %.
- **V8 GATE** : détection sur l'enveloppe **pré-effets** (copie dry du bloc) ;
  le libellé UI affiche le seuil `−54 → −6 dB`. Le double effet historique
  (`gateMul` sur la longueur des notes + seuil du bus) est documenté dans
  `interface/params.js` et `interface/ui-effets.js`.
- **V9 ROLL** : historique propre `sh2` ; STUTTER et ROLL ne se marchent plus
  dessus. SLICE garde l'historique partagé avec STUTTER (hors périmètre V9).
- **S6 REVERSE** : table de tranches `1 MES. → 1/16`, alignement sur la grille
  (`g16`) et libellé UI en type « st ».
- **S7 DIRTY** : cloche post-saturation à 3,5 kHz, Q 0,7, profondeur `−3·xs` dB.
- **V4 TALKBOX** : niveaux des cinq voyelles égalisés par table (`TKNORM`,
  facteurs mesurés par l'audit, à valider à l'écoute) et souffle passe-bande
  1–4 kHz sur LCG déterministe.
- **V5 VIBROFLANGE** : mode wobble réécrit en vrai vibrato : retard statique
  court de 3 ms, profondeur calculée pour ±0,3 à ±1,5 % de vitesse entre 2 et
  9 Hz ; le flanger reste inchangé.
- **T1/T2** : courbe de fondu en puissance 0,6 (puissance sautée en régime
  établi), lissage par effet (`PFXTAU`, 4 ms pour GATE/CUTTER/COMPRESSOR,
  60 ms pour REVERB/DUB).
- **T3** : table `T3TRIM` de trims en dB par effet, appliquée à la sortie wet
  de chaque effet ; cible lissée sur 100 ms et courbe égophon inverse
  `1+(gain−1)·mix`. Les exemples du plan (CRUSH +2, DIRTY +1,5, RING +1,
  GATE −0,5, COMP +2) sont repris ; les autres valeurs sont calées sur l'audit
  et restent **provisoires**.
- **T5 partiel** : RING en quadrature, offset de ligne TEMPO DELAY ; DUB avait
  déjà son offset.
- **T6** : `sc()` sur L/R en fin de chaîne, avant la garde NaN.
- **T4** : `interface/presets-fx.js` exporte cinq familles (KICK, CAISSE, CYMBALE,
  TOMTOM, BASSE) et une position par effet. Le bouton « ADAPTÉ » de l'écran
  EFFETS ouvre la liste des familles et charge ces positions sans modifier le
  placement des barres ni allumer d'effet. Les valeurs sont une table de travail
  à valider à l'écoute ; elles restent stockées dans les positions `PFX.x` du
  projet, sans nouvelle clé de stockage.

## Reste à faire

- T5 : critère de downmix mono non encore garanti pour tous les effets ;
  T3 devra notamment compenser les écarts de niveau.

## Audit hors ligne

`scripts/audit-pfx.js` instancie le vrai `TBPfx` dans un shim
`AudioWorkletProcessor` (`SR=48 kHz`, blocs de 128), sans navigateur.
`npm run audit:effets` ou la suite « audit effets » de `outils/tester.js`.
(Le script est en CommonJS `.js` pour suivre l'outillage existant ; le protocole
source le nommait `.mjs`.)

Mesures : crête, RMS, perte de mono, stabilité de queue (rapport des 0,25 s
finales de silence), coût CPU. Le CSV complet du dernier passage est
`docs/mesures-effets.csv` (90 rendus : 18 effets × `x=0;0,25;0,5;0,75;1`).
Résultat : **0 sortie non finie, 0 alerte**, environ 11 s sur Node.
Le contrôle S4 intégré sort `S4 OK` avec un RMS de 0,357 après T3 sur le scénario de
tranche silencieuse.

Comparaison x=0,5 (avant tout lot / après T3) :

| Effet | RMS avant | RMS après | Mono avant | Mono après | CPU avant | CPU après |
|---|---:|---:|---:|---:|---:|---:|
| CRUSH | 0,21081 | 0,23464 | +0,09 dB | +1,02 dB | 2,92 % | 4,69 % |
| PITCH | 0,21011 | 0,20989 | +0,06 dB | +0,05 dB | 9,11 % | 12,68 % |
| REVERB | 0,33580 | 0,26390 | +4,07 dB | +1,97 dB | 3,19 % | 5,11 % |
| DIRTY | 0,26477 | 0,31223 | +2,07 dB | +3,50 dB | 6,65 % | 8,43 % |
| COMPRESSOR | 0,13283 | 0,12886 | −3,93 dB | −4,19 dB | 6,57 % | 8,92 % |
| COMB | 0,12473 | 0,10728 | −4,47 dB | −5,78 dB | 4,16 % | 6,62 % |
| RING | 0,14802 | 0,16258 | −2,99 dB | −2,45 dB | 5,22 % | 7,23 % |
| TALKBOX | 0,53358 | 0,20920 | +8,15 dB | +0,02 dB | 4,97 % | 7,33 % |
| DUB | 0,23495 | 0,21987 | +0,39 dB | −0,35 dB | 6,75 % | 10,40 % |
| TEMPO DELAY | 0,25234 | 0,24684 | +1,44 dB | +1,28 dB | 6,98 % | 8,27 % |

Interprétation : T3 rapproche la plupart des effets du niveau du dry. COMB
(−5,78 dB) et COMPRESSOR (−4,19 dB) restent au-delà du seuil de 3 dB à x=0,5 ;
DIRTY est volontairement boosté selon l'exemple du plan. Le CPU Node de PITCH
atteint 12,68 % et celui de DUB 10,40 % ; ce ne sont pas des mesures iPad.

Limites de l'audit actuel : un seul signal déterministe (sinus 220 Hz + bruit
blanc) au lieu de la batterie d'impulsion/boucle/bruit rose/balayage, queue de
1 s au lieu de 10 s, pas de THD/alias, pas de latence de groupe, pas de
profiling Safari sur iPad, pas de test A/B subjectif.
REVERSE aux longueurs 1 MES. et 1/2 ne produit rien dans la durée par défaut
de 1,75 s ; un passage ciblé `--lead=2.5 --mesure=0.5 --queue=0.5` confirme sa
sortie. Ce cas doit être intégré à la batterie de signaux définitive.

Contrôles de non-régression du lot : 10 suites vertes, vérificateur 80 scripts,
ESLint 0 erreur, chargement headless sans erreur JavaScript.
