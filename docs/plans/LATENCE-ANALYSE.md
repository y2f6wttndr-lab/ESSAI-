# TAMBOUR·5 — Analyse de latence & plan d'amélioration (entrée des notes + latence générale)

> Document de travail pour le développeur. **Mise à jour du 2026-12-20 :** les actions déjà appliquées sont signalées et les valeurs de tampon ont été remises sur le code réel. Aucune mesure iPad n'a été ajoutée.
> Pour l'état courant des lots (MIDI, tactile, rendu à froid, tampon, mesures), voir `docs/refacto/LATENCE.md` et `docs/refacto/ETAT.md` ; ce plan garde les analyses d'origine.
> Chaque constat est référencé `fichier:ligne`. Chemin = index.html → moteur → sortie iOS.
> Portée : iPad (Capacitor/WKWebView) + navigateur desktop. Gate de non-régression : `npm run verifier` + `npm test`.

---

## 0. Budget de latence actuel (toucher → son entendu)

| Étage | Coût estimé | Référence code |
|---|---|---|
| A. Côté audio (tampon HW ×2 + base WebKit) | 0 à ~46 ms selon réglage LATENCE ; 12 ms demandés par défaut | `interface/ui-base.js:624` (`TAMPON_MS = {min:0, normale:9, stable:12, large:23}`), défaut `stable` partout (`moteur/moteur.js:189`) |
| B. Traitement du geste / message MIDI sur le thread principal | 0–16 ms (variable) | voir §2 |
| C. Mise en file dans le graphe audio | ~0 (déjà optimisé : `src.start(t)` avec `t = currentTime`) | `moteur/moteur.js:281-288` |
| D. Rendu CPU du worklet par coup | µs si buffer en cache ; **ms si rendu synchrone à froid** | `moteur/moteur.js:271` (`getBuf` → `DSP.render(P,SR)` sur le thread principal) |

Le gros du budget est l'étage A (structurel, bien géré : demande de tampon forcée via natif, repli qualité).
Les gains disponibles sont en **B** et **D**.

---

## 1. Ce qui est déjà bien (ne pas casser)

- **Pas de `setTimeout(0)` sur les événements immédiats** — corrigé volontairement : `[LATENCE]` dans `interface/ui-clavier.js:99-104` (`planifier(fn, ms)` exécute `fn()` tout de suite si `ms <= 0`). À préserver.
- **Horodatage audio explicite** : tous les déclenchements passent par `t = Math.max(t, ctx.currentTime)` puis `AudioBufferSourceNode.start(t)` (`moteur/moteur.js:281`, `:295`) — pas de dérive liée au thread JS.
- **Préférence de tampon posée session inactive + reconfiguration forcée** (ordre QA1631 d'Apple) : `interface/ui-base.js:595-625` et `plugins/tambour-natif/.../TambourNatifPlugin.swift:124-158`. Correct et rare — à garder tel quel.
- **Cache des buffers + pré-rendu asynchrone via Web Worker** pendant la lecture (`moteur/moteur.js:262-272`, `LAST`/`PEND`).
- **Worklet chargé depuis un Blob/texte inline** (`TB_WORKLET_TEXT`, `moteur/moteur.js:133`) — pas d'attente réseau au démarrage.
- **`touch-action: none` généralisé** (`interface/style.css:7`) — pas de délai de 300 ms ni de gestuelle navigateur sur les pads.

---

## 2. Latence d'entrée des notes — points mesurables

### L1. Travaux synchrones dans `onMsg()` avant `TB.hit()` ⚠️ premier à traiter
`interface/midi.js:100-155` : chaque message MIDI entrant exécute **avant** le déclenchement du son :

1. `const follow = (ST.clockIn|0) >= 2; TB.ext.follow(...); TB.sync.set('midi', follow);` (**lignes 103-107**) — appelés **sur chaque note**, alors qu'ils ne concernent que l'horloge. `follow` dépend d'une valeur quasi statique : la mettre en cache (invalidée seulement quand `ST.clockIn` change) et ne pas rappeler `TB.ext.follow`/`TB.sync.set` 30 fois/seconde sous les doigts.
2. `log(nomDe(d), ch, st, d1, d2)` (**ligne 135**) — construit une chaîne formatée et empile un objet **pour chaque message, même quand le moniteur est fermé** (`interface/midi.js:611-624`, tampon 80 avec `splice`). Coût : allocation + concaténation sur le chemin critique.
   - Fix : `if (M.monOn) log(...)` — garde booléenne pilotée par l'ouverture de la page MONITEUR ; ou différer le formatage (pousser `{pk,ch,st,d1,d2}` brut, formater à l'affichage).
3. `kOf(x)`, `cfg(xk)`, `dev(x)` (recherches Map), `isSmcDev` (test regex `/smc/i` sur nom, `interface/midi.js:58`), `NET.recv(data,x)` (typeof + fonction) — lignes 123-125. Acceptable mais cumulable sous aftertouch/bend rapide.
   - Fix mineur : cacher `isSmc` sur l'objet `x` du port (recalculé à `bind()` uniquement) ; court-circuiter `NET.recv` par un booléen `NET.actif`.

**Gain attendu** : suppression de micro-tâches inutiles sur le chemin note→son ; surtout visible en rafale (strumming, CC rapides) où ces allocations retardent les notes suivantes.

### L2. Rendez-vous rAF implicites sur les entrées virtuelles
`interface/entrees.js`:
- **Manettes** : poll `requestAnimationFrame` (`:70-96`) → jusqu'à 1 frame (~16,7 ms) entre l'appui physique et `MIDI.inject`. C'est la seule option web fiable (l'événement `gamepadconnected` ne porte pas les boutons), mais :
  - Appeler `lancer()` dès le chargement si des manettes sont déjà visibles, pas seulement sur l'événement de connexion.
  - Quand l'app est active et une manette connectée, envisager `postMessage`-ping ou `setInterval(…, 4)` comme complément (le rAF est plafonné/retardé si la page compose lourdement).
- **Mouvement** : `setInterval(lireMouvement, 33)` + aller-retour pont Capacitor **asynchrone** (`interface/entrees.js:108-131`) → 33 ms de sondage + latence du pont JS↔natif (souvent 5-20 ms par appel). Pour des CC de modulation c'est acceptable ; ne pas appliquer aux boutons. Vérifier que les **boutons des manettes Pro** passent bien par le chemin natif événementiel (`clavierNatif`, `:39-46`, callback push du module natif → bon) et non par ce sondage.

### L3. Clavier USB : écouteurs globaux non passifs
`interface/entrees.js:63-64` : `window.addEventListener('keydown'/'keyup', touche)` sans options. Le handler fait `preventDefault()` (légitime) mais traverse aussi les gardes (`target INPUT/TEXTAREA`, meta/ctrl/alt, doublon keypad 150 ms). Faible coût, mais :
- Enregistrer les écouteurs avec `{ capture: false }` explicite et sortir **au plus tôt** (`if (!O().clavier) return;` est déjà en tête de `touche` — OK). Mettre `O()` en variable mise en cache plutôt que reconstruire les gardes `== null` à chaque frappe (`:17-18`).

### L4. Voie tactile écran → son : propre, deux réserves
- `kbd.addEventListener('pointerdown', …)` avec `preventDefault()+stopPropagation()` (`interface/ui-clavier.js:554-564`) puis `start()` → `TB.hit(i, vel, n-60)` **synchrone** (`:222-230`) : rien à redemander, **ne pas introduire de rAF ici**.
- Réserve 1 : `start()` appelle ensuite `CTRL.record(...)` et met à jour `ST.flash[i] = performance.now()` (`:231-237`) — la lecture visuelle est faite après `TB.hit`, ordre correct. Vérifier que `smartJoue`/`SMART.autoPress` (appelés **avant** `TB.hit`, `:226-228`) restent O(µs) ; si SMART génère des motifs lourds, déplacer la génération après le coup de tambour immédiat.
- Réserve 2 : `interface/controle.js:321,326` (`jouerPiste`) — mêmes remarques, chemin court.

### L5. 🔴 Point dur : rendu DSP synchrone à froid (`getBuf`)
`moteur/moteur.js:265-272` :
```js
if(async&&WK&&!O){…pré-rendu worker…}
return{b:putBuf(key,v,P.nt||0,DSP.render(P,SR),SR),r:1};   // ← SYNCHRONE, thread principal
```
Conditions du chemin lent : piste non encore « playing » (`!!(playing&&!O)`, `:279`) **ou** Worker indisponible (`WK=null` sur Safari/desktop ancien, `:264`) **ou** variante bruitée absente du cache (`noisy?(R()*2|0):0`, `:268`).
Un premier coup sur un pad (ou après retouche de paramètres) peut donc coûter **plusieurs ms de calcul sur le thread UI**, ajoutés à la latence perçue — et pire : il retarde toutes les notes suivantes dans la même tâche.

Corrections proposées (sans toucher au DSP lui-même) :
1. **Pré-rendu au repos** : quand `ST`/kit est modifié (changement de preset, édition paramètre), pré-calculer les 1-2 variantes de chaque vélocité usuelle via `WK` (file d'attente `PEND` existe déjà). Un simple `requestIdleCallback`/`setTimeout(…,200)` après `CTRL.save()` suffit.
2. **Retard infinitésimal toléré** : sur le chemin froid, accepter `t = ctx.currentTime + 0.002` et rendre dans un micro-délai pour laisser passer le prochain événement — à évaluer ; l'option 1 est préférable.
3. **Garder le fallback synchrone** (Worker refusé) mais limiter sa taille : borne haute de durée de decay pour le rendu à froid, identique au pré-rendu.
4. Mesurer : incrémenter un compteur `DEVST.froid++` autour de `DSP.render` synchrone et l'exposer dans DEV (pattern existant `devLate`, `moteur/moteur.js:175`) pour chiffrer avant/après.

### L6. Sortie LED/faders SMC sur le chemin note
`interface/midi.js:151` : `syncLeds()` est appelé **immédiatement** dans `onMsg` (choix assumé : « retour immédiat des voyants »). Il itère tous les devices SMC et compare des Maps (`:561-570`). Sur un seul appui c'est négligeable ; sous bourrasque de notes, regrouper : marquer `d.ledDirty = true` et flusher dans le rAF d'affichage existant (`interface/ui-base.js:446`), en gardant l'appel immédiat **seulement** si aucun autre message n'est arrivé dans les 2 ms. Ne pas supprimer le retour instantané — le prioriser après `perform(ev)`.

---

## 3. Latence générale (hors chemin note)

### G1. Défaut de tampon : `stable` (12 ms) partout
`moteur/moteur.js:189` : `LATD='stable'`, et `interface/ui-base.js:624` :
`TAMPON_MS = {min:0, normale:9, stable:12, large:23}`. Le défaut `large` sur
l'app iPad décrit dans les versions antérieures de ce document **n'existe plus**.
`large` reste sélectionnable pour les iPad connus fragiles, et le repli
automatique (`TAMPON_MIN_MS`, `tambour5.tampon.vu`) reste en place.

Aucune campagne n'a encore mesuré ce défaut sur iPad : il ne faut pas le
changer (ni le passer à `normale`, dont la demande est maintenant de 9 ms) sans
données. La valeur réellement accordée est déjà affichée par `UI.tamponInfo`
dans RÉGLAGES › AUDIO ; le rapport développeur indique aussi l'occupation du
cache batterie en octets.

### G2. `navigator.audioSession.type = 'playback'` vs `playAndRecord`
`interface/ui-base.js:522-524` : en mode DJ/session micro, la catégorie `.playAndRecord` route l'I/O différemment (et iOS ajoute parfois du traitement). Le code bascule déjà en `.measurement` pour le vinyle (`TambourNatifPlugin.swift:1007-1011`, tampon 5 ms — excellent). À vérifier pour le **micro du fredonne** : `micActif` bloque le re-tamponnement (`swift:144-148`) — cohérent, mais demander explicitement `mode: .measurement` + petit buffer quand le micro sert au trigger et pas à la voix traitée.

### G3. Échantillonnage 24 kHz (qualité ECO/BASSE)
`sampleRate:24000` (`moteur.js:226` extrait) divise le coût CPU par 2 mais **n'augmente pas la latence en ms** si le tampon est exprimé en secondes (il l'est : `audioBuffer({ms})`). Rien à changer — juste le savoir lors des mesures : comparer en ms, pas en frames.

### G4. Frame-rate de l'UI ≠ latence audio, sauf…
- Mode éco : rAF bridé à ~30 Hz (`interface/ui-base.js:8`) — n'affecte pas `TB.hit` (synchrone) mais retarde L2 (poll manettes) et L6 (flush LEDs proposé). Acceptable ; en éco, privilégier `setInterval(4)` pour les manettes si connecté.
- `emit({...})` dans `drumHit`/`noteOn` (`moteur.js:295`, `:276`) : vérifier que les abonnés de `emit` (DEV, réseaux) ne font pas de travail lourd synchrone — sinon déférer via microtask.

### G5. Latence de démarrage du son
Le premier tap doit : mesure iPad (`MODULES.attendre`) → `tampon()` → `TB.init()` → addModule worklet (`ui-base.js:487-517`). Tout est parallélisable sauf la session :
- Démarrer `audioWorklet.addModule` **pendant** l'écran de boot (le texte du worklet est inline, pas d'attente I/O) dès que le contexte existe, avant le tap utilisateur : créer le contexte en `suspended` est permis ; `addModule` fonctionne suspendu. Gain : supprime ~50-200 ms du premier tap.

---

## 4. Plan d'action ordonné (risque croissant)

| # | Action | Fichiers | Risque | Gain |
|---|---|---|---|---|
| 1 | Gate du moniteur MIDI (`log` conditionnel) | `interface/midi.js:135,611` | faible | moyen (rafales) |
| 2 | Cache `follow`/`TB.sync.set` hors chemin critique | `interface/midi.js:103-107` | faible | moyen |
| 3 | Compteur `DEVST.froid` + mesure du rendu à froid | `moteur/moteur.js:271` (via sources/ + assembler) | faible | diagnostique |
| 4 | Pré-rendu worker au repos après édition/preset | `moteur/moteur.js` (getBuf/WK) | moyen | **fort** (1er coup) |
| 5 | `addModule` worklet pendant le boot (contexte suspended) | `interface/ui-base.js` start() | moyen | fort (1re note) |
| 6 | Défaut `stable` + affichage tampon mesuré | `moteur` (LATD), `ui-reglages.js:252-260` | fait pour le défaut ; mesure iPad restante | à confirmer par campagne |
| 7 | Batch `syncLeds` sale-flag + rAF | `interface/midi.js:151,561` | moyen | faible |
| 8 | Poll manettes hors rAF quand connecté | `interface/entrees.js:70-97` | faible | moyen (manettes) |

⚠️ Rappel structurel (voir `REFACTORING-PLAN.md` §Phase A) : `moteur/moteur.js` et `moteur/engine/tambour-audio.js` sont **assemblés** ; l'assembler (`outils/assembler.js`) manque au dépôt. Toute modification du moteur passe d'abord par la re-création de `sources/` + un assembleur **bit-exact** vérifié contre les fichiers actuels (`sha256`), sinon ne pas modifier le moteur.

## 5. Protocole de mesure (avant/après chaque patch)

1. **Note→son (tap écran)** : `performance.now()` dans le handler `pointerdown` (`ui-clavier.js:554`) vs horodatage `emit({type:'hit'})` (`moteur.js:295`) → écart = étage B. Instrumenter via `DEV.note` (existant).
2. **Note→son (MIDI)** : `e.timeStamp` disponible dans `onMsg` (`midi.js:71`, déjà passé pour l'horloge) vs `emit hit` → écart = L1+L5.
3. **Son→oreille (absolu)** : câble jack sortie casque → entrée micro d'un autre appareil, enregistrement, mesurer le décalage impulsion/réponse (méthode `audiotester.html` ; le module `tambour-natif` porte maintenant `audioBuffer` pour la taille de tampon et la fréquence). Consigner baseLatency/outputLatency (`ui-dev.js:81`), ainsi que la latence de sortie native quand `ctx.outputLatency` est absent (iOS 17).
4. **Rafale** : séquence de 16 notes @ 32e jouées en MIDI, consigner max(`t_arrivée − t_précédente_traitée`) — révèle L1/L5 avant qu'ils ne sautent aux oreilles.
5. Non-régression : `npm run verifier`, `npm test`, puis essai guidé : premier tap après rechargement (cache froid), jeu avec SMC branché (LEDs), manette connectée, bascule min/normale/stable/large.

## 6. Interdits

- Ne pas réintroduire `setTimeout(0)`/rAF dans le chemin `pointerdown → TB.hit` (régression connue, cf. commentaire `[LATENCE]` `ui-clavier.js:99`).
- Ne pas retirer l'appel forcé `tampon(true,…)` ni le repli `TAMPON_MIN_MS` : c'est le filet anti-craquements iOS.
- Ne pas toucher à la planification des pistes (scheduler des patterns) pour la latence d'entrée : elle a sa propre anticipation (`base16`, `stepAt`) — l'entrée live se déclenche à `currentTime`, c'est séparé et correct.
- Ne pas traduire les identifiants français, style compact inclus : conserver la convention `[LATENCE]`/`[TAMPON]` en tête de commentaire pour la traçabilité.
