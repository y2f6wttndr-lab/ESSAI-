# PROMPT CODEUR — Correction des 11 bugs de la Mémoire (Sons / Motifs / Séquences / Projet)

## Contexte
Projet **TAMBOUR 5** (webapp de séquenceur, code en français). Audit mémoire réalisé sur :
- `interface/ui-memoire.js` (bibliothèque de sons + motifs `_motif`, import/export lib)
- `moteur/moteur.js` (`save/load`, `swapPat`, `loadSlot`, `toJSON/fromJSON`, `libExport/libImport`, `merge`)
- `interface/controle.js` (`projectJSON`, undo `swapPat`)

Chaque bug ci-dessous est confirmé par relecture du code. **Ne refactors pas l'architecture** : correctifs minimaux, idiomatiques, cohérents avec le style compact du projet. Après chaque correctif, vérifier qu'il n'y a pas de régression sur les flux : sauvegarde auto, chargement d'un son+motif, import/export JSON, annulation d'un swap de pattern.

---

## PRIORITÉ 1 (perte de données garantie)

### Bug #4 — Sauvegarde projet limitée au localStorage (~5 Mo), échec silencieux
- `moteur/moteur.js:1139` : `function save(){try{localStorage.setItem(KEY,toJSON());return true;}catch(e){return false;}}`
- Tous les appelants (`TB.save()` partout, y compris après un commit de motif ou un renommage de preset) **ignorent la valeur de retour**. Un projet gros (64 séquences + bibliothèque inline) dépasse le quota → `QuotaExceededError` attrapé → `false` jeté → **l'utilisateur croit ses motifs sauvegardés, ils sont perdus au rechargement**.
- **Fix attendu** :
  1. Migrer la persistance du projet vers **IndexedDB** (via une petite abstraction `storeGet/storeSet`, fallback localStorage conservé pour l'export JSON).
  2. Si migration IndexedDB jugée trop invasive : au minimum, afficher un **toast d'alerte persistant** (« ÉCHEC SAUVEGARDE — exportez le projet ») quand `save()` retourne `false`, émis via `CTRL.emit` ou callback, et dédupliqué (ne pas spammer à chaque tick).
  3. Ne jamais appeler `save()` dans une boucle temps réel (`tick`/`schedTo`) sans throttle existant — vérifier que le chemin de sauvegarde auto reste throttlé.

### Bug #1 — `loadSound` écrasable / état incohérent si `voice.set` échoue partiellement
- `interface/ui-memoire.js:38-39` :
  ```js
  const ok = TB.voice.set(i, o);
  if (ok && m) { ... T.s = JSON.parse(JSON.stringify(m.s)); ... }
  ```
  Problème : `voice.set` peut muter la voix **avant** de retourner `false` (validation type/params). Sur échec, la voix est à moitié changée mais le motif n'est pas chargé, et `preset` garde l'ancien nom → désynchronisation entre ce que la piste joue et le nom affiché. Inversement, si `m` existe mais que `o` valide remplace une voix jouée, `seq.resync(i)` est appelé **après** la mutation du kit mais potentiellement avant `commit()` — vérifier l'ordre exact avec le scheduler (`primeEntry`).
- **Fix attendu** :
  1. Dans `voice.set` (moteur.js) : valider **tout** l'objet `o` avant toute mutation (build d'un objet candidat, validation, puis affectation atomique). Retourner `false` sans effet de bord.
  2. Dans `loadSound` : ne toucher `T.s/T.len/T.div/T.mul/T.mode` que si `ok === true` (déjà le cas) ET envelopper la restauration du motif dans le même `TB.commit()` transactionnel que le set de voix ; en cas d'échec de `JSON.parse(JSON.stringify(m.s))` (donnée corrompue dans la lib), afficher toast « MOTIF CORROMPU : nm » et **ne pas** marquer `preset = name`.

### Bug #6 — Import bibliothèque : fusion créant des entrées mortes + validation lâche
- `moteur/moteur.js:1667` : `libImport(str)` vérifie seulement `j.format==='tambour5-lib' && Array.isArray(j.items)`.
- `interface/ui-memoire.js` (`merge`) : `for (const t in o) { if (!TYPES[t]) continue; lib[t] = Object.assign(lib[t] || {}, o[t]); }` — accepte n'importe quelle clé interne, ne valide pas la structure de chaque entrée (type de `kv`, présence de champs requis), et **ne notifie pas les pistes dont le `preset` référencé vient d'être remplacé** : la piste continue de jouer l'ancien son jusqu'au prochain rechargement manuel.
- **Fix attendu** :
  1. Valider `items` élément par élément dans `libImport` : chaque item doit avoir `{type ∈ LIB_KINDS, nom:string, kv:objet}` ; rejeter avec message comptant les items invalides ignorés.
  2. Dans `merge` : valider chaque `kv` via la même routine de validation que `voice.set` (réutiliser `TB.voice.validate` si elle existe, sinon extraire une fonction de validation pure depuis `voice.set`) ; invalide → sauter et compter.
  3. Après un merge réussi, pour chaque piste `i` dont `kit.v[i].preset` correspond à un nom fusionné, **recharger automatiquement** le son via `loadSound(i, preset)` (sans rappeler le motif) puis `CTRL.emit('all')`, et toast « n sons importés · m pistes mises à jour ».

---

## PRIORITÉ 2 (corruption d'état occasionnelle)

### Bug #2 — Perte du motif live (`pat.tr`) au `swapPat` quand `bankNew==1`
- `moteur/moteur.js:415` : `const src=S.bank[k]||(S.bankNew==1?blankFrom(S.pat):S.pat)` — attention : selon le mode, la source du nouveau slot peut être un **blank** alors que l'UI promet « le motif en cours suit le slot ». Vérifier aussi `bankEntry()` qui capture `S.pat` : s'il clone superficiellement, les `T.s` partagés entre slots pointent parfois sur le même tableau (aliasing) → éditer un motif d'un slot modifie l'autre.
- **Fix attendu** : audit complet de `bankEntry`/`clone`/`blankFrom` pour garantir un **deep clone de `t[i].s`** à chaque capture de slot ; ajouter un test : modifier le pas 0 du slot A, vérifier que le slot B (créé avant la modif) est inchangé.

### Bug #3 — `fromJSON('song')` laisse un état intermédiaire possible
- `moteur/moteur.js` (`fromJSON`) : si le JSON song contient des pistes avec `pattern` référençant un slot inexistant de `S.bank`, l'index est utilisé tel quel → `S.slot` hors bornes, `swapPat(undefined)` plante au premier lancement.
- **Fix attendu** : sanitiser les indices (`clamp(0, bank.length-1)`) et régénérer `bank` vide avec `bankNew` par défaut ; logger en console les corrections appliquées.

### Bug #5 — Fallback `store()` trompeur dans ui-memoire
- `interface/ui-memoire.js` : `store()` écrit la lib dans localStorage sous une clé séparée ; si `setItem` lève (quota), l'exception est avalée quelque part et l'UI affiche quand même « SAUVEGARDÉ ».
- **Fix attendu** : `store()` retourne un booléen ; les appelants (`saveSound`, `delSound`, `merge`) affichent « SAUVEGARDÉ » seulement si vrai, sinon toast rouge « LIB NON PERSISTÉE (quota) ».

### Bug #7 — Race `lib=null` / `boot()` asynchrone
- `interface/ui-memoire.js:30` : `setTimeout(() => { boot(); }, 0);` pendant que les handlers de grille lisent `load()[type]` ; si l'utilisateur clique « Bibliothèque » avant la fin de `boot()`, `lib` est encore `null` → `load()` recrée un objet vide et **écrase la lib persistée au prochain `store()`** (le contenu fantôme vide est réécrit).
- **Fix attendu** : rendre `load()` idempotent : ne jamais réinitialiser `lib` si elle est déjà initialisée ; charger la lib de façon synchrone depuis localStorage au premier `load()` (le `boot()` async ne doit servir qu'à l'affichage), ou garder un flag `libLoaded` et bloquer `store()` tant que faux.

### Bug #10 — Undo `swapPat` vide `H.u`/`H.r` contrairement aux promesses UI
- `interface/controle.js` (chemin undo autour de `moteur/moteur.js:422 loadSlot`) : l'annulation d'un échange de slot remet `S.pat` mais **vide les historiques undo/redo des pads** (`H.u`, `H.r`), alors que l'UI annonce « ANNULER ». L'utilisateur perd tout l'historique de frappe en annulant un seul swap.
- **Fix attendu** : snapshotter/restaurer `H.u`/`H.r` avec le swap (les inclure dans l'entrée d'historique de `loadSlot`/`swapPat`) au lieu de les vider ; si trop coûteux, changer au moins le libellé UI en « REVENIR (⚠ historique effacé) ».

---

## PRIORITÉ 3 (robustesse / UX)

### Bug #8 — Export song sans la bibliothèque de sons
- `interface/controle.js:460 projectJSON()` inclut `moteur: JSON.parse(TB.toJSON())` mais pas la lib `_motif`/sons quand l'export est lancé depuis la page SONS ; le toast dit « SON + MOTIF EXPORTÉS ».
- **Fix attendu** : ajouter le champ `lib: <export de la lib ui-memoire>` dans `projectJSON` (et l'ingérer dans `fromJSON`/import projet, versionné : `format:'tambour5-projet', version:2`, rétro-compatible avec v1 sans `lib`).

### Bug #9 — `projectJSON()` peut throw
- `JSON.parse(TB.toJSON())` : si `toJSON()` produit un JSON invalide (NaN dans un paramètre après division flottante — `JSON.stringify` remplace NaN par null, donc vérifier surtout les `BigInt`/fonctions résiduelles), l'appel plante l'UI d'export sans message.
- **Fix attendu** : wrapper try/catch dans le handler d'export → toast « EXPORT IMPOSSIBLE : <message> » + log console, sans crash.

### Bug #11 — Validation lâche à l'import de projet (non-lib)
- Comme #6 mais côté `fromJSON` du projet : clés inconnues acceptées silencieusement.
- **Fix attendu** : whitelist de clés au niveau racine du JSON projet ; inconnues → ignorées avec warning console.

---

## Tests de non-régression à fournir avec la PR
1. Créer un projet, remplir 64 slots de motifs longs, `save()` → recharger la page → tout est présent (valide #4).
2. Corrompre volontairement un `_motif.s` dans localStorage → `loadSound` → toast « MOTIF CORROMPU », voix inchangée, preset inchangé (valide #1).
3. Importer une lib JSON avec 2 items valides + 1 invalide → toast comptant l'item rejeté, aucune entrée morte, pistes concernées rechargées (valide #6).
4. Slot A créé, modifier un pas, créer slot B, modifier slot B → slot A inchangé (valide #2).
5. Annuler un swap → motif revenu ET historique pads conservé (valide #10).
6. Export projet v2 → import dans instance vierge → sons + motifs présents (valide #8).

## Contraintes
- Pas de nouvelle dépendance (pas d'IDB library externe pour #4 : écrire ~40 lignes d'accès IndexedDB brut).
- Garder la compatibilité de lecture des formats v1 (localStorage actuel).
- Messages toast en français, style existant.
- Commits séparés par bug (#4, #1, #6 d'abord), référence au numéro dans le message.
