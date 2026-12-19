# Outillage de contrôle

## Lancement

```sh
node outils/assembler.js --check   # sorties générées conformes aux sources
node outils/verifier.js            # app complète + syntaxe + assemblage
node outils/tester.js              # suites de tests
node outils/audit-coherence.js     # audit aléatoire 10 000 tirages/famille
node outils/audit-repetition.js    # audit anti-répétition 500 tirages/famille
node outils/inventaire-generateurs.js # couverture des points de tirage
node scripts/audit-pfx.js            # audit hors ligne des 18 effets de jeu
node outils/audit-routage.js          # audit RT1–RT7 du graphe de routage
node outils/audit-glitch.js           # diagnostic C1–C8 (hors CI tant que C2/C5 restent ouverts)
npx eslint@9.39.5 .                # lint (npm install préalable possible)
```

`npm test` appelle `outils/tester.js`. Chaque suite tourne dans son propre
processus ; la liste est dans `outils/tester.js`.

## ESLint

Configuration : `eslint.config.js`.

- `no-empty` : **erreur bloquante**. Les 110 catch vides ont été traités au
  lot B4 ; un nouveau bloc vide fait échouer le lint et la CI.
- `no-unused-vars` : avertissement, avec les arguments et les erreurs capturées
  exonérés pour ne pas transformer du code compact existant en mur d'alertes.
- `eqeqeq` : **désactivée**. Le relevé initial donne 760 comparaisons souples
  (`==`/`!=`). Beaucoup sont volontaires et portent sur des valeurs issues du
  DOM, du stockage ou de valeurs numériques sérialisées ; une conversion
  mécanique changerait le comportement. L'idiome `== null` reste donc admis,
  comme le recommandait le plan de refactoring initial.
- `no-implicit-globals` : **absente**. L'application charge des scripts
  classiques qui exposent volontairement `TB`, `UI`, `MIDI`, etc. La règle
  signalerait chaque point d'entrée légitime. Le mode strict et les tests de
  chargement restent les garde-fous ; une déclaration oubliée dans une fonction
  échoue à l'exécution.
- `no-restricted-globals` interdit `localStorage` dans `interface/`, `moteur/`
  et `midi-ios.js`, sauf dans `interface/store.js`.

Les fragments de `sources/` sont exclus : certains coupent une IIFE ou une
fonction et ne sont pas analysables isolément. Les sorties assemblées, elles,
  sont analysées par ESLint et par le vérificateur. Le tableau ci-dessous donne
  le relevé courant, après le nettoyage B4.

| Règle | Occurrences |
|---|---|
| `no-empty` | 0 |
| `no-unused-vars` | 120 |
| `eqeqeq` | 760 (règle non activée) |

## CI

Le job `verifier` exécute :

1. `node outils/verifier.js` (qui inclut le contrôle d'assemblage) ;
2. `node outils/tester.js` ;
3. `npx --yes eslint@9.39.5 .`.

Le lint est bloquant sur `no-empty`. Les audits hors-ligne `R8` (cohérence),
`E5` (répétition), l'inventaire des générateurs, l'audit des effets et l'audit
de routage sont exécutés par `outils/tester.js` ; les audits des lots suivants
seront ajoutés au même lanceur ou au workflow.
