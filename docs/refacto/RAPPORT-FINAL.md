# TAMBOUR — rapport final de refactorisation

Date : 2026-12-16. Copie de travail : `PROTOPORTRAIT-REFACTO`.
Original : `PROTOPORTRAIT` — **428 fichiers vérifiés par SHA-256, 0 écart**
(`empreintes-original-depart.txt`).

## Résultat

Le programme de refactorisation est exécuté par lots : sources et assembleur,
hygiène, mémoire, socle TBX/STORE/journal, découpage UI, latence, aléatoire,
anti-répétition, effets, routage, anti-glitch, puis ce rapport. Les réserves
restantes sont de validation (iPad, écoute, détecteur de clics) et sont listées
en fin de document.

## Références de contrôle

- 8 cibles générées depuis 99 fragments uniques, contrôle `assembler --check`.
- Vérificateur : **80 scripts**, 104 références HTML, 130 assets CSS, 25 images.
- Lanceur : **10 suites** vertes.
- ESLint : **0 erreur**, 120 avertissements `no-unused-vars`.
- Headless Edge : aucune erreur JavaScript ; écran EFFETS avec bouton `ADAPTÉ`.
- Source unique `TBPfx` : `sources/commun/effets-jeu.js`.

## Lots livrés

| Domaine | Résultat |
|---|---|
| Mémoire | bugs #1–#11 corrigés ; STORE/IndexedDB, journal, sauvegardes v1/v2 |
| Socle | TBX, journal, STORE, helpers de rampe et de sécurité |
| UI | découpage, ordre des scripts, tailles et cycle de vie des vues |
| Latence | actions hors iPad livrées ; boot, tampon et mesures iPad en réserve |
| Aléatoire | RNG seedé, schéma R1–R4, audits R5–R8 |
| Anti-répétition | empreinte 6D, anneaux de 24, seuil 0,003, persistance projet |
| Effets | S1–S8, V1–V9, T1–T4, T6 ; T5 en validation |
| Routage | RT1–RT7, remplacement transactionnel, anti-cycle, couverture et dump |
| Anti-glitch | C1, C3, C4, C6, C8 livrés ; C2/C5 corrigés et en validation ; C7 instrumenté |

## Audits

- **R8 aléatoire** : 100 000 tirages, 0 repli, 0 champ hors schéma, rejets
  maximaux 2,28 % (animal), ~7,3 s.
- **E5 anti-répétition** : 500 tirages/famille, seuil 0,003, 0 % de repli
  max-min, 100 % des fenêtres, coût maximal 0,242 ms/tirage.
- **Effets** : 90 rendus, 0 non-fini, S4 OK. Profil : STUTTER 0 sur tranche
  silencieuse ; C4 feedback et C8 limiteur (pic 1,0000) OK.
- **Routage** : standard 35 nœuds/52 liens, DJ 43/63 ; remplacement, rollback
  et libération 38/38 nœuds détruits.
- **Anti-glitch diagnostic** : torture 32 voix/500 bascules, 16 192 événements
  de courbure ; détecteur non discriminant entre clic et caractère d'effet.

## Réserves explicites

1. **T5 effets** : à x=0,5, COMB reste à −5,78 dB et COMPRESSOR à −4,19 dB
   par rapport au dry ; RING/TEMPO DELAY/DUB ont leurs décalages et la
   quadrature, mais le critère de perte ≤ 3 dB n'est pas garanti pour tous les
   réglages. T3/T4 sont des tables de travail à valider à l'écoute.
2. **C2/C5 anti-glitch** : clics de re-engagement corrigés (STUTTER 0, SLICE
   38 événements au profil) et fondus de 5 ms en place ; le critère « 0
   discontinuité » du plan n'est pas atteint par le détecteur de courbure sur
   une chaîne complète, car CRUSH/DIRTY/SLICE produisent un contenu
   volontairement discontinu. L'audit-glitch reste diagnostique, hors CI.
3. **C7** : compteur de gaps instrumenté et testé par décalage simulé ;
   rollback automatique et mesure iPad non faits.
4. **Écoute** : pas de test A/B subjectif ni de validation iPad ; E3
   (dimensions génératrices supplémentaires) a été écarté par audit ; une
   banque virtuelle de 64 échantillons a servi à E5.
5. **Hors périmètre** : 50 usages de `Math.random` dans les DSP/worklets ;
   génération de motifs non soumise à `PARAM_SCHEMA`.

## Portes finales

`node outils/verifier.js`, `node outils/tester.js`, ESLint, headless et
l'ensemble des audits hors-ligne ont été exécutés sur l'état final. Les
correctifs et les réserves sont documentés dans `ETAT.md`, `JOURNAL.md`,
`EFFETS.md`, `ROUTAGE.md` et `GLITCH.md`.
