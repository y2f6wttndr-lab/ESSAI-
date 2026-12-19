# PLAN DE REFACTORISATION TOTAL — TAMBOUR BATTERIE
**Document unique de référence pour l'agent codeur.**
Synthèse intégrale des analyses de session : refactorisation générale, latence d'entrée, génération aléatoire & cohérence, anti-répétition, effets (Vanilla / Strawberry), risques de clicks/cracks/glitches, et audit du routage sonore.

> Règle d'or : **une phase à la fois, un commit par lot, gates de non-régression après chaque lot.**
> Aucun changement de comportement audible n'est accepté sans mesure avant/après (§9).

---

## 0. CONTEXTE & CONTRAINTES STRUCTURELLES (à lire avant toute chose)

### 0.1 Architecture réelle
- Application iPad (Capacitor / WKWebView), ~27 000 lignes de JavaScript **en français** (identifiants, commentaires, UI).
- Chargement par `<script src>` classiques dans `index.html` — **pas de bundler, pas d'ES modules**. L'ordre des scripts est contractuel.
- Globales conventionnelles exposées par IIFE : `TB` (moteur), `UI` (interface), `MIDI`, `TBPfx` (effets), etc.
- Audio : AudioWorklet (`moteur/synthe-worklet.js`) + moteur mono `moteur/moteur.js` (~198 Ko) + couche `moteur/engine/tambour-audio.js`.

### 0.2 ⛔ Contrainte bloquante n°1 — l'assembleur manquant
`moteur/moteur.js` et `moteur/engine/tambour-audio.js` portent l'en-tête « fichier généré — NE PAS MODIFIER À LA MAIN », mais **`outils/assembler.js` n'existe pas dans le dépôt** et les sources (`sources/`) sont absentes.
→ **PRIORITÉ A0 absolue** : reconstituer les sources + un assembler **bit-exact** avant toute refactorisation du moteur. Tant que A0 n'est pas prouvé (diff vide), **ne toucher à aucun fichier généré**.

### 0.3 Gates de non-régression existants
```bash
npm run verifier   # node outils/verifier.js — ordre/présence des scripts
npm test           # tests unitaires existants
```
Ces deux commandes doivent passer **à la fin de chaque lot** de ce plan.

### 0.4 Interdits absolus (valables pour toutes les phases)
1. **Ne jamais retoucher la logique de planification audio** (`currentScriptProcessorTime` lookahead, scheduling Worklet) au-delà des ajustements mesurés de L1–L4.
2. **Ne pas traduire les identifiants/commentsaires français** en anglais.
3. **Pas de `Math.random()` dans le fil audio** (le DSP doit rester déterministe ; tout aléa passe par le RNG seedé de `moteur/aleatoire.js`).
4. **Pas d'allocation mémoire dans `process()`** du worklet (ni `new Array`, ni fermetures créées par échantillon).
5. Ne pas éditer les fichiers générés à la main (voir 0.2).
6. Toute modification du graphe audio doit rester réversible à chaud sans click (§8).

---

## 1. PHASE A — HYGIÈNE & FONDATIONS (risque nul sur l'audio)

| ID | Action | Détail | Critère fini |
|----|--------|--------|--------------|
| A0 | Re-créer `outils/assembler.js` + `sources/` | Extraire les blocs de `moteur.js`/`tambour-audio.js` en modules sources, assembler, **vérifier diff bit-à-bit vide** | `node outils/assembler.js && git diff --exit-code moteur/` |
| A1 | `.gitignore` | Ignorer `.tmp/`, `dist/`, artefacts de build | `git status` propre après build |
| A2 | Supprimer les artefacts morts | `.tmp/`, pages HTML de debug (`clavier-rgb-temp.html` → déplacer sous `outils/debug/` si conservé) | plus aucun fichier mort à la racine |
| A3 | Verrouiller `npm run verifier` en CI | Exécuter verifier + tests sur chaque push | pipeline vert |

---

## 2. PHASE B — DÉDETTE À RISQUE FAIBLE (sans changer le comportement)

### B1 — Module utilitaires commun `TBX`
Créer `interface/utils.js` chargé **avant** tous les autres scripts UI, exportant :
- `TBX.clamp(v, min, max)` — remplace les duplications actuelles (ui-pistes.js, ui-fredonne.js, params.js…).
- `TBX.dbEnGain(db)` — version unique (currently dupliquée avec des arrondis différents → **unifier**).
- `TBX.rampExpo(param, cible, t, tau)` — rampe exponentielle sans jamais atteindre 0 exactement (anti-click, §8-C3).
Refactoriser point par point chaque usage dupliqué, un fichier par commit.

### B2 — Registre de stockage `STORE`
Le `localStorage` est lu/écrit dans ~20 fichiers avec des clés ad-hoc. Créer `interface/store.js` :
- registre central `{ CLEFS: { PROJET:'tb.projet', FX:'tb.fx', ... } }` + getters/setters typés + quota management (try/catch explicite + journal, §B4).
- Migration transparente : lire l'ancienne clé si la nouvelle est absente.

### B3 — Remplacer les `== null` (~15 occurrences)
Par `=== null || === undefined` ou garde explicite — uniquement là où la sémantique est ambiguë. Un grep de contrôle doit retourner 0 occurrence hors cas justifiés par commentaire.

### B4 — Micro-logger `journal`
62 `try/catch` silencieux. Créer `outils/journal.js` (`journal.warn(domaine, msg, err)`) et remplacer les `catch {}` vides par des catches nommés qui journalisent (sans spam : dédup à 5 s par source). **Ne jamais laisser un échec audio muet.**

### B5 — Découpage des monolithes UI (après A0/B1 uniquement)
- `interface/ui-pistes.js` (1 536 l.) → `ui-pistes-{rendu,gestes,edition}.js`
- `interface/ui-fredonne.js` (1 011 l.) → idem
Découpage **mécanique** (mêmes fonctions, plusieurs fichiers, ordre de scripts mis à jour dans `index.html` + `outils/verifier.js`). Aucun refactor fonctionnel pendant ce lot.

### B6 — Durcissement DOM
Audit des `innerHTML` + helper `h()` : échapper systématiquement les contenus dynamiques (noms de projets/instruments saisis par l'utilisateur).

---

## 3. PHASE C — LATENCE ENTRÉE → SON (source : LATENCE-ANALYSE.md)

### 3.1 Budget mesuré (4 étages)
```
Tactile/MIDI ──► JS onMsg() ──► Planification ──► Buffer Worklet ──► DAC
   iOS ~8-16ms     variable       look-ahead         render quantum    analogique
```
Le tampon audio iOS est déjà optimisé (`audioLatencyMode` = faible). Gains restants ci-dessous.

### 3.2 Actions (par ordre de rapport gain/risque)

| ID | Action | Détail attendu | Gain visé | Risque |
|----|--------|----------------|-----------|--------|
| L1 | Pré-rendu DSP à froid | Au boot (et au premier arm de pad), pré-instantier les voix kick/snare/cymbale avec enveloppe à 0 pour forcer JIT + caches Worklet ; évite le retard du 1er coup | −10 à −40 ms sur la 1re frappe | Faible |
| L2 | Dépoussiérer `onMsg()` | Sortir du chemin critique tout travail non urgent avant la frappe (mise à jour UI, analytics, sauvegarde) → déférer via `requestIdleCallback`/`setTimeout(0)` | −2 à −8 ms | Faible |
| L3 | Latence iOS « stable » | Vérifier/ajuster `AudioContext({ latencyHint })` : sur iPad préférer `'interactive'` explicite ; tester `'playback'` vs `'balanced'` avec protocole §9 | −5 à −10 ms perçus | Moyen (buffer underruns si trop fin) |
| L4 | Préchargement du Worklet | `audioContext.audioWorklet.addModule()` dès le chargement de page ( parallèle du boot UI ), pas au premier play | supprime le stall du 1er play | Faible |
| L5 | MIDI : désactiver througing/echo | Dans `interface/midi.js` / `midi-ios.js`, éviter les allers-retours SysEx inutiles en entrée de note | −1 à −3 ms | Faible |
| L6 | Frappe tactile → événement direct | S'assurer que les pads écoutent `pointerdown` (pas `click`/`touchend`) avec `touch-action: none` | −30 à −80 ms tactiles | Faible |

⚠️ Ne **jamais** réduire le look-ahead de planification sous la marge mesurée (§9.3) : les gains se prennent côté JS/tactile, pas côté scheduling.

---

## 4. PHASE D — GÉNÉRATION ALÉATOIRE : COHÉRENCE (source : GENERATION-SONS-ALEATOIRES-PLAN.md)

### 4.1 Cartographie concernée
- `moteur/aleatoire.js` : RNG seedé + tirage paramétrique par famille (kick, caisse, cymbales, toms, percus, basses…).
- `moteur/synthe-worklet.js` : synthèse (DSP) consommant ces paramètres.
- Orchestration : `moteur/batterie.js`, presets.

### 4.2 Corrections (R1–R8)

| ID | Problème constaté | Correctif |
|----|-------------------|-----------|
| R1 | **Aucune porte de qualité** : sons possibles silencieux ou aliasés (fréquence > Nyquist utile) | Fonction `validerParams(famille, p)` : marge Nyquist (`f0 * harmoniques < 0.45×sr`), enveloppe audible (durée ≥ 3 ms, pic ≥ −60 dBFS), rejet → re-tirage |
| R2 | Combinaisons contradictoires (ex. decay très court + release long, filtre coupé sous le fondamental) | Table de contraintes inter-paramètres par famille ; tirage **conditionné** (échantillonnage borné par les contraintes) |
| R3 | Dérive timbrale non bornée entre tirages successifs | Paramètres « ancres » hérités avec variation bornée (± bande définie par famille) plutôt que redraw complet |
| R4 | Fallbacks silencieux quand une famille est inconnue | Journal + retour explicite à un preset nominal de la famille la plus proche |
| R5 | Incohérences sémantiques dans les données existantes (unités/plages divergentes entre familles) | Schéma unique de plage par paramètre (`PARAM_SCHEMA` partagé moteur↔UI) |
| R6 | Constantes dupliquées moteur/UI | Module partagé `moteur/schema-params.js` importé par les deux côtés |
| R7 | Styles musicaux ignorés | Génération **aware du style** : plages et gâchettes de variation dépendent du style actif |
| R8 | Pas d'audit | Script offline `outils/audit-coherence.js` : 10 000 tirages/famille, histogrammes, signalement des zones mortes/invalidables |

---

## 5. PHASE E — ANTI-RÉTÉTITION (source : ANTI-REPETITION-GENERATION-ALEATOIRE.md)

### 5.1 Concept : empreinte + mémoire glissante
Chaque son généré produit une **empreinte normalisée** :
```
EMPREINTE = { centreSpectral, brillance, attaque, duree, tonalite, grain }  // 6 dims, réduites [0..1]
```
- Distance = distance euclidienne pondérée dans cet espace.
- Anneau mémoire circulaire par contexte (projet/piste/famille) : `MEMOIRE = 24 empreintes`.
- Tirage : proposer N=8 candidats validés (R1), rejeter ceux dont `distance(candidate, MEMOIRE) < SEUIL_MIN` ; sinon garder le candidat maximisant la distance minimale (max-min).

### 5.2 Paramètres ajoutés au processus de création
Pour casser la répétition perceptuelle, enrichir le tirage de dimensions aujourd'hui fixes ou négligées :
`micro-detaccordHarmonique`, `bruitDeFrottement`, `courbureAttaque`, `asymetrieDecay`, `positionSpectraleDuCorps`, `variabilitéVelocity→timbre`.

### 5.3 Couverture — vérification par module/moteur (exigence utilisateur)
Matrice obligatoire — le système d'empreinte doit être branché sur **chaque** chemin de génération :

| Module / moteur | Point d'entrée | Branchement empreinte | Test requis |
|---|---|---|---|
| Synthé Worklet (`synthe-worklet.js`) | `aleatoire.js → generer()` | oui (post-validation R1) | 200 tirages, distance min > seuil |
| Moteur batterie (`moteur.js`/`batterie.js`) | mêmes générateurs famille | oui | idem |
| Fredonnement → MIDI (`fredonne-midi.js`) | paramètres dérivés de hauteur | empreinte optionnée (hauteur contrainte par la mélodie : ne varier que timbre/attaque) | audit subjectif |
| Modules (`moteur/modules/`, `tb-synth-module.js`) | générateurs propres éventuels | **inventorier via grep** `gener|random|RNG` puis brancher | idem |
| DJ / modes (`dj-sync.js`, `moteur/modes/`) | variations automatiques | mémoire partagée par projet | idem |
| Presets manuels | non concernés | tracer la frontière (un preset posé par l'humain ne pollue pas MEMOIRE… ou la pollue volontairement — décision documentée) | — |

Un script `outils/inventaire-generateurs.js` (grep AST léger) liste tous les points de tirage ; la revue de PR exige 100 % de couverture marquée « branché » ou « exempt motivé ».

---

## 6. PHASE F — EFFETS : QUALITÉ VANILLA & STRAWBERRY (source : EFFETS-QUALITE-STRAWBERRY-VANILLA.md)

Extraits du plan détaillé (les formules complètes sont dans le doc susnommé, sections §1–§5) :

### 6.1 Strawberry (S1–S8)
- **S1 CRUSH** : ajouter quantification avec **shaping/oversample ×2** pour éviter l'aliasing.
- **S2 PITCH** : fenêtre dépendante du contenu (pas fixe) + crossfade.
- **S3 REVERB** : pré-delay réglable (20–80 ms) par défaut musical.
- **S4 STUTTER** : détecter tranche silencieuse → bypass automatique (effet muet aujourd'hui).
- **S5 FILTER** : plafond 2 kHz relevé selon Nyquist (avec R1).
- **S6 REVERSE** : alignement sur la grille de boucle.
- **S7 DIRTY** : EQ post-saturation pour récupérer l'audibilité.
- **S8 COMPRESSOR** : makeup gain indépendant du seuil (ratio calculé, pas lié brutalement).

### 6.2 Vanilla (V1–V9)
- **V1 COMB** : feedback fixe 0,82 → plafonné avec stabilité garantie (pic ×5,6 observé → limiter gain boucle).
- **V2 RING** : supprimer les trous de silence totaux (crossfade porteuse).
- **V3 CUTTER** : invisible sans source HUMAIN → auto-bypass ou notification UI.
- **V4 TALKBOX** : niveaux égalisés par voyelle.
- **V5 VIBROFLANGE** : corriger le « wobble » → vrai vibrato (LFO sur délai court, profondeur centrée).
- **V6 DUB** : auto-résonance à fb 0,92 → limite + anti-larsen.
- **V7 TEMPO DELAY** : ajouter feedback court musical (aujourd'hui sec).
- **V8 GATE** : déclenchement pre-effets + correction du libellé UI mensonger (« NOTE % » vs seuil −54→−6 dB).
- **V9 ROLL/STUTTER** : buffer partagé `this.sh` → buffers séparés (interférence actuelle).

### 6.3 Transverses (T1–T6)
- **T3 Compensation de loudness** en courbe égophon inverse (un effet ne doit pas « gagner » juste parce qu'il est plus fort).
- **T4 Presets par famille** : nouveau fichier `interface/presets-fx.js` (tables kick/snare/cymbales…) + bouton « ADAPTÉ » dans l'UI.
- **T5 Spatialisation sûre** : ≥10 ms L/R, quadrature RING, **test de downmix mono obligatoire** (annulation interdite).
- T1 courbe de fondu perceptuelle, T2 lissage différencié par effet, T6 anti-clipping final (limiteur soft).

Validation : script d'audit offline Node (shim worklet, mesures RMS/THD/stabilité/downmix mono), budget CPU < 12 %, A/B subjectifs.

---

## 7. PHASE G — ROUTAGE SONORE (source : ROUTING-SONORE-AUDIT.md)

Risques majeurs identifiés : fuites de connexions Web Audio (nœuds jamais déconnectés), état du graphe incohérent après re-câblage à chaud, absence de validation anti-cycle.

Plan A1–A7 (détails dans le doc) :
- **RT1** `TABLE_ROUTAGE` : registre central déclaratif de toutes les arêtes (source → destination → type).
- **RT2** Recâblage **transactionnel idempotent** : construire le nouveau graphe, basculer, puis déconnecter l'ancien (jamais l'inverse).
- **RT3** Validation anti-cycle avant `connect()` (DFS sur TABLE_ROUTAGE).
- **RT4** Nettoyage systématique : `disconnect()` exhaustif au retrait de nœud + traqueur de compte de nœuds vivants (test de fuite §9.4).
- **RT5** Bus cohérents : vérifier que chaque moteur (synthé, échantillons, fredonne, DJ) traverse bien les mêmes étages FX/send/master — matrice de couverture par moteur.
- **RT6** Sends/retours : levels lissés (anti-click, §8-C2).
- **RT7** Audit offline : dump JSON du graphe attendu vs réel à chaque mutation.

---

## 8. PHASE H — RISQUES CLICK / CRACK / GLITCH (source : analyse de sortie)

Points forts existants : ramps exponentiels, continuité d'état des filtres, look-ahead de scheduling. Vecteurs résiduels et correctifs :

| ID | Vecteur | Correctif |
|----|---------|-----------|
| C1 | Changement brutal de paramètre (filtre/gain) depuis l'UI ou l'automation | Passer **tout** paramètre audio par `setTargetAtTime`/rampe ≥ 1 ms ; audit grep des `.value =` directs sur AudioParam |
| C2 | Bascule d'effet (bypass) qui reconnecte à chaud | Crossfade dry/wet 5–10 ms (gain nodes), jamais de dé/re-conconnexion franche en pleine trame |
| C3 | Rampe vers 0 exact (log/exp illégal) | Plancher à 1e-4 puis coupure (helper `TBX.rampExpo` de B1) |
| C4 | Effets à feedback (COMB/DUB/ROLL) qui divergent | Limiteur interne par boucle + plafond de gain (lié à V1/V6) |
| C5 | STUTTER/ROLL découpant des échantillons non mutés aux bords | Micro-fondu 2–5 ms aux jointures (lié à V9/S4) |
| C6 | Ré-échantillonnage (PITCH/REVERSE) sans interpolation | Interpolation linéaire/cubique + fenêtre |
| C7 | Underruns si buffer réduit (phase L3) | Mesurer `xruns` via `getOutputTimestamp`/compteur de gaps ; rollback si > 0,1 % |
| C8 | Notes simultanées → sommation clip | Sommeur avec headroom (−6 dBFS crête typique) + limiteur master soft (T6) |

Test global : batch offline « torture » (bascules FX aléatoires, automation rapide, 32 voix simultanées) analysé par détecteur de discontinuité (diff > seuil sur signal censé être continu) — intégré à `outils/audit-glitch.js`.

---

## 9. PROTOCOLE DE MESURE & VALIDATION GLOBAL

### 9.1 Latence avant/après
- Banc : iPad en mode développeur, horodatage `event.timeStamp` → `performance.now()` au déclenchement → timestamp AudioContext de la note programmée.
- Médiane sur 200 frappes, par action L1–L6, avec et sans charge CPU simulée.
- Enregistrer les valeurs dans `docs/mesures-latence.csv` (nouveau dossier).

### 9.2 Cohérence / anti-répétition
- `outils/audit-coherence.js` (R8) + test max-min §5.3 : exécutés en CI (1 000 tirages, temps borné).

### 9.3 Marge de scheduling
- Avant tout changement L3 : mesurer le pire délai callback→render sur l'appareil cible ; le look-ahead doit rester ≥ 2× ce pire cas. Sinon, ne pas appliquer.

### 9.4 Fuite graphe audio
- Script : 50 cycles « ouvrir projet → muter routing → fermer » ; assertion : nombre de nœuds vivants constant ±1 (RT4).

### 9.5 Glitch
- `outils/audit-glitch.js` doit retourner 0 discontinuité détectée sur le batch torture.

### 9.6 Non-régression fonctionnelle
- `npm run verifier` + `npm test` verts à chaque commit ; smoke test audio headless (rendre 5 s de scène connue, comparer RMS spectral ±1 dB tant qu'aucun changement voulu n'est décrit).

---

## 10. ORDRE D'EXÉCUTION SYNTHÉTIQUE

```
Semaine 0 :  A0 (assembleur bit-exact) ← BLOQUANT pour tout le reste du moteur
             A1-A3, B1-B4 (hygiène, zéro risque audible)
Semaine 1 :  B5-B6 (découpage UI) ; L4, L6, L5 (latence faible risque)
Semaine 2 :  L1-L3 (latence, avec protocole 9.1/9.3) ; R1-R6 (cohérence aléatoire)
Semaine 3 :  R7-R8 + Phase E complète (anti-répétition, matrice 5.3)
Semaine 4 :  Phase F (S1-S8, V1-V9, T1-T6) — 4 lots par risque croissant
Semaine 5 :  Phase G (RT1-RT7) puis Phase H (C1-C8) — H dépend de G pour C2/C4
Semaine 6 :  Validation globale §9, nettoyage docs, tag de release
```

Dépendances clés :
- **A0 ⟶ tout ce qui touche moteur/** (phases C partiel, D, E, F, G, H côté worklet passent par les sources).
- **B1 ⟶ C1/C3** (helper de rampe utilisé partout).
- **R1 ⟶ S5/E** (validation Nyquist partagée).
- **RT1 ⟶ C2** (crossfade de bascule s'appuie sur le registre de routage).

---

## 11. DÉFINITION OF DONE
1. Tous les IDs A→H traités ou explicitement rejetés avec motivation écrite dans le PR.
2. Gates §9.6 verts ; mesures §9.1–§9.5 consignées dans `docs/`.
3. Matrice §5.3 : 100 % des générateurs inventoriés « branchés » ou « exempt motivé ».
4. Aucun nouveau `catch {}` silencieux, aucun `.value =` direct non justifié, aucun fichier généré modifié hors assembleur.
5. Les documents sources (`REFACTORING-PLAN.md`, `LATENCE-ANALYSE.md`, `GENERATION-SONS-ALEATOIRES-PLAN.md`, `ANTI-REPETITION-GENERATION-ALEATOIRE.md`, `EFFETS-QUALITE-STRAWBERRY-VANILLA.md`, `ROUTING-SONORE-AUDIT.md`) mis à jour avec statut ✅/❌ par action.

— Fin du plan —
