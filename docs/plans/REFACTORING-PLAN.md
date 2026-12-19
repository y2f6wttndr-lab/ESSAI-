# Plan de refactorisation — TAMBOUR BATTERIE

> **Document de travail pour le développeur.**
> Ce fichier décrit les modifications à appliquer. **Aucun code source n'a été modifié** :
> tout ce qui suit est un plan actionnable, vérifié contre l'état actuel du dépôt (branche `47TH`).

---

## 0. Contexte & contraintes propres au projet

| Constat | Référence vérifiée | Impact sur le refactoring |
|---|---|---|
| Le projet est **entièrement en français** (identifiants, commentaires, noms de fichiers) | `interface/`, `moteur/` | Ne pas « angliciser » : conserver la langue et le style des commentaires `[TAG]` |
| `moteur/moteur.js` et `moteur/engine/tambour-audio.js` sont des **fichiers fabriqués** (« FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN », assemblés par un `outils/assembler.js` qui n'existe pas dans ce dépôt) | En-têtes L1–L5 des deux fichiers | ⚠️ **Ne jamais éditer ces deux fichiers directement.** La refactorisation du moteur passe d'abord par la re-création d'un dossier `sources/moteur/` + assembler (voir §2.1) |
| Chargement par `<script src>` classiques (pas d'ES modules), IIFE globales `TB`, `UI`, `MIDI` | `index.html` L54–L90+ | Toute migration ESM doit être progressive (§4) ; l'ordre des scripts dans `index.html` est contractuel |
| Un validateur existe : `node outils/verifier.js` (scripts cités, syntaxe via `vm`, casse des chemins, assets CSS/images) | `outils/verifier.js` | **Gate de non-régression principal** : il doit passer après chaque étape |
| Cible : iPad / Capacitor 8 (IPA via GitHub Actions), performances audio critiques (le commentaire de `ui-base.js` L4–L8 décrit des craquements dus aux re-rendus) | `package.json`, `.github/` | Pas de bundler lourd imposé au runtime ; les gains visés sont la maintenabilité, pas une réécriture du pipeline audio |
| Tests disponibles : `node outils/tester-memoire.js` | `package.json` (`npm test`) | À lancer à chaque étape, avec `npm run verifier` |

**Règle d'or :** chaque étape ci-dessous = 1 commit autonome, qui passe `npm run verifier && npm test`, sans changement de comportement audible/visible.

---

## 1. Cartographie de la dette technique (état mesuré)

Mesures effectuées sur le dépôt (hors `.git`, `.tmp`) :

- **~27 000 lignes de JS** réparties ainsi :
  - Monolithes moteurs : `moteur/engine/tambour-audio.js` (3 006 l.), `moteur/moteur.js` (1 952 l.), `interface/ui-pistes.js` (1 536 l.), `moteur/engine/worklet.js` (1 481 l.), `moteur/tb-synth-module.js` (1 237 l.)
  - Gros fichiers UI : `interface/ui-fredonne.js` (1 011 l.), `interface/ui-reglages.js` (693 l.), `interface/ui-clavier.js` (689 l.), `interface/midi.js` (641 l.), `interface/ui-dj.js` (638 l.)
- **Fuites de variables globales** dans les boucles `for...in` : `moteur/moteur.js` ligne ~44 :
  ```js
  for(const id in MODS)DEFS[id]=()=>…   // `id` implicite → variable globale (sauf si 'use strict' la protège : elle est ici DANS la IIFE TB, mais le pattern se répète hors IIFE ailleurs)
  ```
- **Comparaisons laxistes `== null`** : ~15 occurrences relevées rien que dans `interface/` (`audio-test.js:26`, `automation.js:102,133,146,234,272,283`, `controle.js:70,142,327,374,378`, `entrees.js:18,41,92`…). Volontaires (`x == null` couvre `undefined`), mais à normaliser (§3.2).
- **`try { … } catch (e) {}` silencieux** : 62 blocs `try` dans `tambour-audio.js`, et de nombreux `catch {}` vides (`ui-base.js:6`, `ui-faceplate.js:59,113,489`, `ui-memoire.js:195`…). Ils masquent de vraies erreurs (§3.4).
- **Accès direct au DOM éparpillé** + `localStorage` utilisé dans **20 fichiers différents** avec des clés ad-hoc (`tambour5.faceplate.temps`, etc.) sans préfixe centralisé (§3.3, §3.5).
- **Duplication de helpers** : `clamp` redéfini au moins 2× (`moteur/moteur.js` L28, `tambour-audio.js` L722), `clone` par `JSON.parse(JSON.stringify())` inline, helpers de mixage (`dbEnGain`, `melange`, `rampe`) locaux à plusieurs IIFE (§3.1).
- **`innerHTML`** : seulement 2 usages (`ui-base.js` option `html` de `h()`) — faible risque XSS, à garder sous contrôle (§3.6).
- **Artefacts morts** : dossiers `.tmp/` (captures, `remote-ui-fredonne.js`, `ipa31`…), HTML de debug à la racine (`audiotester.html`, `clavier-rgb-temp.html`), `assets/` à trier (§2.3).

---

## 2. Phase A — Assainir le périmètre (sans toucher la logique)

### 2.1 Rétablir la chaîne « sources → fichiers fabriqués » ⚠️ priorité absolue
Le header de `moteur/moteur.js` renvoie vers `sources/moteur/` et `node outils/assembler.js`, **absents du dépôt**. Tant que ça n'est pas résolu, toute refactorisation du moteur est impossible proprement.

**À faire :**
1. Découper `moteur/moteur.js` en morceaux thématiques (les séparateurs de commentaires l'indiquent déjà : *Constantes*, *Réglages par défaut*, *kit*, *séquenceur*, *API*…) dans `sources/moteur/NN-nom.js`.
2. Écrire `outils/assembler.js` : concatène les morceaux dans l'ordre, entoure de `const TB=(()=>{'use strict'; … })();`, régénère l'en-tête « FICHIER FABRIQUÉ » et un hash de contenu ; `verifier.js` devra comparer `moteur/moteur.js` au produit de l'assemblage (le CI mentionne ce refus — l'implémenter réellement).
3. Même opération pour `moteur/engine/tambour-audio.js` (référence : `node moteur-audio/outils/assembler.js`, à créer sous `sources/moteur-audio/`).
4. **Critère d'acceptation :** `diff <(node outils/assembler.js && cat moteur/moteur.js) moteur/moteur.js.orig` vide (à l'exception de l'en-tête/hash).

### 2.2 Git & hygiène
- Ajouter à `.gitignore` : `.tmp/`, `*.log`, `web/` (dossier de build copié par `build-ipa.sh`).
- Vérifier dans `scripts/build-ipa.sh` et le workflow `.github/` qu'aucune étape ne dépend de fichiers actuellement non versionnés avant de les ignorer/déplacer.

### 2.3 Nettoyer les artefacts
- Déplacer `audiotester.html` et `clavier-rgb-temp.html` vers `outils/tests-manuels/` (ou les supprimer après avis produit) — mettre à jour `outils/verifier.js` s'il scanne la racine.
- Vider `.tmp/` du dépôt (garder uniquement ce qui est régénérable : `outils/gen_assets.py` semble produire `soundbank-demo`).

---

## 3. Phase B — Refactorisations intra-fichiers (faible risque)

### 3.1 Extraire un module utilitaires commun
Créer `interface/outils-communs.js` (chargé **avant** `ui-base.js` dans `index.html`) ou `moteur/utils.js` :

```js
// helpers aujourd'hui dupliqués (moteur.js L28, tambour-audio.js L722-726, etc.)
const TBX = (() => ({
  clamp: (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  clone: o => structuredClone(o),                 // remplace JSON.parse(JSON.stringify()) — vérifier Safari iOS ≥ 15.4 (Capacitor WKWebView OK)
  rr: (a, b) => a + Math.random() * (b - a),
  pick: a => a[Math.random() * a.length | 0],
  dbEnGain: db => 10 ** (db / 20),
  gainEnDb: g => g > 1e-9 ? 20 * Math.log10(g) : -180,
  melange: (a, b, u) => a + (b - a) * u,
  rampe: x => x * x * (3 - 2 * x),
}))();
```
Puis remplacer les définitions locales **sans changer les call-sites** (alias `const clamp = TBX.clamp` en tête de chaque IIFE pour un diff minimal).

### 3.2 Normaliser les comparaisons
- Remplacer `== null` / `!= null` par `(v === null || v === undefined)` **uniquement** si on veut lever l'avertissement linter ; sinon activer la règle ESLint `eqeqeq: ["error", "always", {"null": "ignore"}]` pour figer le choix. Recommandation : **conserver `== null`** (idiome volontaire, 15 sites) et l'officialiser par la règle ESLint ci-dessus.
- Corriger les boucles `for (k in obj)` sans `const`/`let` (ex. `moteur.js` : `for(const id in MODS)` est correct, mais auditer `delete k.mb;delete k.mx;` et les `for...in` sur objets potentiellement hérités → ajouter `Object.hasOwn()` ou itérer `Object.keys`).

### 3.3 Centraliser le stockage local
20 fichiers appellent `localStorage` avec des clés libres. Créer `interface/store.js` :

```js
const STORE = (() => {
  const P = 'tambour5.';                       // préfixe unique
  const clefs = new Set();                     // registre pour attraper les typos
  return {
    defaut(nom, valeur) { clefs.add(P + nom); },
    get(nom, fb) { try { const v = localStorage.getItem(P + nom); return v == null ? fb : JSON.parse(v); } catch (e) { journal.avert('store', e); return fb; } },
    set(nom, v)  { try { localStorage.setItem(P + nom, JSON.stringify(v)); } catch (e) { journal.avert('store', e); } },
  };
})();
```
Migration : garder les clés existantes telles quelles (elles portent déjà le préfixe `tambour5.` dans `ui-faceplate.js`) — mapper les anciens noms, prévoir un shim de lecture pour les valeurs non JSON (`'1'`/`'0'`).

### 3.4 Politique d'erreurs : remplacer les `catch {}` silencieux
Créer un micro-logger `interface/journal.js` :

```js
const journal = (() => {
  const DEBUG = location.search.includes('debug');
  return {
    avertir(zone, e) { if (DEBUG) console.warn(`[TAMBOUR:${zone}]`, e); },
    grave(zone, e) { console.error(`[TAMBOUR:${zone}]`, e); },
  };
})();
```
- Les `catch (e) {}` liés à des environnements optionnels (Capacitor absent, `focus({preventScroll})` non supporté) → `journal.avertir`.
- Les `catch` qui enveloppent des appels audio (`ui-faceplate.js:489` autour de `TB.level(i)`) → **remonter** ou logger en `grave` : ils peuvent cacher un contexte AudioState cassé.
- Interdire dorénavant `catch {}` vide via ESLint `no-empty`.

### 3.5 Découper les plus gros fichiers UI (morceaux cohérents, pas de réécriture)
Cibles : `ui-pistes.js` (1 536 l.), `ui-fredonne.js` (1 011 l.), `ui-reglages.js` (693 l.), `ui-clavier.js` (689 l.).
Méthode mécanique sûre avec les scripts globaux :
1. Repérer les sections délimitées par les commentaires `[SECTION]` déjà présents (ex. `[ARPÈGE]`, `[PRESETS]`, `[ENVOIS]` dans moteur.js — même convention dans l'UI).
2. Extraire chaque section dans `interface/pistes/<nom>.js` exposant `UI.pistes.<nom> = …`, ajouter le `<script src>` correspondant **dans le même ordre** dans `index.html`.
3. Mettre à jour `outils/verifier.js` (il lit `index.html` : il validera donc automatiquement l'ordre et l'existence).
4. Ne pas dépasser ~500 lignes/fichier ; un PR par fichier découpé.

### 3.6 Durcir `h()` (fabrication d'éléments)
`ui-base.js` accepte un attribut `html` passant par `innerHTML`. Options, par ordre de préférence :
- Renommer en `unsafeHtml` et n'autoriser que des constantes internes (audit des call-sites : vérifier qu'aucune donnée utilisateur — nom de preset, texte TTS/parole — n'y transite).
- Ou remplacer par un parseur de gabarit sûr (`template` + textContent pour les parties dynamiques).

---

## 4. Phase C — Architecture (moyen risque, à budgéter)

### 4.1 Migration ESM progressive
Contrainte : `outils/verifier.js` utilise `vm.Script` (syntaxe script) → l'adapter (`vm.SourceTextModule` derrière `--experimental-vm-modules`, ou simple `new Function`/`node --check` par extension `.mjs`).

Ordre proposé (feuilles → racines) :
1. `interface/outils-communs.js`, `journal.js`, `store.js` → `export` nommés, chargés via `<script type="module">` avec import map minimale dans `index.html` (compatible WKWebView iOS 16+, vérifier `capacitor.config.json`).
2. Les modules `moteur/modules/*` sont déjà auto-enregistrés (`TB_MODULES`) : bon candidat n°1 pour `import` explicite au lieu de la dépendance à l'ordre des `<script>`.
3. Garder `moteur.js`/`tambour-audio.js` en scripts classiques tant que l'assembler (§2.1) les produit.

### 4.2 Séparer l'état du rendu (UI)
`ui-base.js` maintient `U = { scale, W, H, screens, q, dirty, kitRev, beat }` avec re-render piloté par `dirty` + rAF plafonné à 30 fps en mode éco (L8). À formaliser :
- Extraire un mini-store d'état observable (`interface/etat.js`) : `etat.kit`, `etat.transport`, abonnements.
- Les composants (`composants/kit.js`, `bandeau-piste.js` existent déjà) s'abonnent au lieu de lire `TB.S` à même le peau.
- Ne **pas** introduire de framework : l'objectif est de supprimer les lectures directes de `S.kit.*` dans les handlers de geste (112 occurrences de listeners/rAF/setTimeout recensées dans `interface/*.js`), source des craquements déjà documentés.

### 4.3 MIDI : un seul point d'entrée
Trois sources coexistent : `midi-ios.js` (Capacitor plugin), `interface/midi.js` (641 l., routage GM/canal/OMNI documenté dans `EMP16-POUR-TAMBOUR.md`), `moteur/fredonne-midi.js`. Définir une façade `interface/midi-entree.js` :
```js
MIDI.onNote(({piste, note, vel}) => …)   // abstraction web-midi vs natif
```
et faire consommer cette façade par `controle.js`/`ui-mapping.js`/`ui-learnlock.js` au lieu de brancher `typeof navigator.requestMIDIAccess` / `window.Capacitor` un peu partout.

---

## 5. Outillage à ajouter (prérequis des phases B/C)

1. **ESLint** plat (`eslint.config.js`) — règles minimales non bloquantes :
   ```jsonc
   {
     "languageOptions": { "ecmaVersion": 2022, "sourceType": "script", "globals": { "TB": "readonly", "UI": "readonly", "S": "writable", "window": "readonly", "document": "readonly", "localStorage": "readonly" } },
     "rules": { "no-unused-vars": "warn", "no-empty": ["error", { "allowEmptyCatch": false }], "eqeqeq": ["error", "always", { "null": "ignore" }], "no-implicit-globals": "error" }
   }
   ```
   Lancer d'abord en `--fix` partiel, committer le formatting **séparément** des refactorisations.
2. **Prettier** avec `printWidth` large (le style compact actuel, ex. `const clamp=(x,a=0,b=1)=>…`, est intentionnel) → config `{"bracketSameLine": true}` et *ne pas* reformer `moteur/moteur.js` ni `tambour-audio.js` (générés). Ajouter `.prettierignore`.
3. **Smoke test audio headless** : étendre `outils/tester-memoire.js` avec un chargement `index.html` sous Playwright/`node:webkit` (si possible dans le runner GH Actions existant) vérifiant `TB.init()` + 16 pas joués sans exception.
4. CI : ajouter `npm run verifier` + `npm test` + `npx eslint .` au workflow `.github/` existant (vérifier d'abord qu'il ne compile pas l'app sans node_modules).

---

## 6. Ordre d'exécution recommandé

| # | Tâche | Risque | Validation |
|---|---|---|---|
| 1 | §2.1 re-créer `sources/` + assembler | Moyen (bit-exact exigé) | `diff` byte-à-byte hors en-tête |
| 2 | §2.2–2.3 gitignore + artefacts | Faible | `npm run verifier` |
| 3 | §5.1–5.2 ESLint/Prettier (+ ignores) | Faible | CI vert |
| 4 | §3.1 utils communs | Faible | `npm test` + écoute smoke |
| 5 | §3.4 journal + catch vides | Faible | revue de chaque site |
| 6 | §3.3 store localStorage | Moyen (migration clés) | test reload avec anciennes données |
| 7 | §3.5 découpage UI | Moyen | `npm run verifier` (ordre scripts) |
| 8 | §3.6 innerHTML | Faible | audit call-sites |
| 9 | §4.x architecture | Élevé | feature flags / découpage par page |

**Interdits absolus pendant toute la durée du chantier :**
- ✂️ Éditer à la main `moteur/moteur.js` et `moteur/engine/tambour-audio.js` (fabriqués).
- 🔁 Changer l'ordre des `<script>` de `index.html` sans raison documentée (dépendances globales implicites).
- 🧨 Toucher à la planification audio (`AudioParam`, worklet scheduling) « pour nettoyer » : le timing est la fonction première de l'app.
- 🌐 Traduire les identifiants en anglais : le projet assume le français partout.

## 7. Définition of Done globale

- [ ] `npm run verifier` et `npm test` passent à chaque commit.
- [ ] Aucun fichier JS > 800 lignes hors fichiers générés.
- [ ] Zéro `catch {}` nu, zéro variable globale implicite (`no-implicit-globals` clean).
- [ ] Toutes les clés `localStorage` passent par `STORE` avec préfixe unique.
- [ ] L'assemblage `sources/ → moteur.js / tambour-audio.js` est reproductible et vérifié en CI.
- [ ] Comportement audio/MIDI identique validé sur iPad réel (build IPA de test via `npm run ipa`).
