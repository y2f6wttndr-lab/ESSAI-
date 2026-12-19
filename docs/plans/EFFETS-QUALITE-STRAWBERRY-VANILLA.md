# EFFETS DE JEU — amélioration de la qualité des pages STRAWBERRY & VANILLA

> **Document de travail pour le codeur.** Aucune modification n'est appliquée au code :
> ce plan décrit précisément quoi changer, où, et comment vérifier.
> Dépôt : TAMBOUR BATTERIE (iPad / Capacitor / Web Audio). Date d'analyse : 2026-12-16.

---

## 0. Rappel du contexte (à lire avant toute retouche)

Le traitement des effets de jeu est réparti en trois couches :

| Couche | Fichier | Rôle | Repères |
|---|---|---|---|
| DSP (Worklet) | `moteur/synthe-worklet.js` | classe `TBPfx`, processeur `tb-pfx`, 16 effets en série (0–15) + ROLL (16) | lignes 412–574 |
| Briques moteur | `moteur/engine/tambour-audio.js` | exposition `activer/quantite/cfg/horloge/kill` du nœud `tb-pfx` | lignes 1882–1978 |
| UI | `interface/ui-effets.js` + `interface/params.js` | barres tactiles, libellés, table `PARAMS.PFX` | params.js lignes 137–152 |

**Pages :**
- **STRAWBERRY (barres 0–7)** : CRUSH · PITCH · REVERB · STUTTER · FILTER · REVERSE · DIRTY · COMPRESSOR
- **VANILLA (barres 8–15)** : COMB · RING · CUTTER · TALKBOX · VIBROFLANGE · DUB · TEMPO DELAY · GATE (+ ROLL choisissable par appui long)

**Contrainte absolue héritée de `REFACTORING-PLAN.md` :** `moteur/moteur.js` et
`moteur/engine/tambour-audio.js` sont des fichiers assemblés dont l'outillage
(`outils/assembler.js`) est absent du dépôt. **Ne pas éditer ces fichiers à la main** ;
toute retouche du DSP se fait dans une source `sources/` re-créée puis ré-assemblée
bit-exact, sinon les modifications seront écrasées à la prochaine génération.
Gate de non-régression : `npm run verifier` + `npm test`.

Ordre de traitement : effets 0 → 15 en série sur le bus FX, fondu sec/mouillé globale
par `mix` (cf. `A[i] = a*a*(3-2*a)*mix`, ligne ~478). Les réglages continus sont lissés
≈20 ms (`PFXCONT`), les queues sont gardées après relâché (`PFXTAIL` : REVERB, DUB, TEMPO DELAY).

---

## 1. Constats qualité (mesurés dans le code, avec références)

### 1.1 Communs aux deux pages

1. **Fondu sec/mouillé linéaire en amplitude** (`case` générique, `A[i]`) : un effet à
   mi-course reste audible à 50 % d'amplitude alors que la perception est ≈70 %.
   Résultat : les transitions MIX sonnent « fort trop tôt », surtout sur REVERB/DUB.
2. **Lissage commun à tous les paramètres continus** (`xa = 1-exp(-n/((0.02+hum*0.1)*SR))`,
   ~20–120 ms) : correct pour filtre/pitch, mais **trop lent pour GATE et CUTTER** dont
   l'effet rythmique doit être franc dès le poser du doigt.
3. **Pas de compensation de loudness à l'engagement** : CRUSH/DIRTY/RING montent
   nettement le niveau perçu, COMPRESSOR/GATE le font baisser → comparaison A/B faussée
   et risque de clipping en sortie de chaîne (le soft-limit `sc()` sature à 0,9).
4. **Enchaînement 16 effets sans contrôle d'accumulation** : chaque étape peut ajouter
   du gain (COMB ×0,7 en + du direct, DUB `z*.8` + feedback jusqu'à 0,92, REVERB FDN) ;
   plusieurs effets simultanément tenus peuvent pousser `sc()` en saturation permanente.

### 1.2 Page STRAWBERRY

| Effet | Constat | Réf. |
|---|---|---|
| 0 CRUSH | **Décimation naïve par sample-and-hold** (`c.ph += st`, hold jusqu'au prochain échantillon) : aucun filtre anti-repliement → aliasing métallique très marqué dès x≈0,5, pire sur matière riche (cymbales, réverb). | worklet ~l.485–490 |
| 1 PITCH | Grains sin² corrects, mais fenêtre fixe `W=.06*SR` (60 ms) : à ±12 demi-tons le décalage de tête dépasse la fenêtre → modulation en peigne (« chorusing ») dans le grave. | ~l.491–496 |
| 2 REVERB | RT = `0.7·12^xs` jusqu'à 8,4 s ; amortissement `.62−.3·xs` ok, mais **pas de pré-delay** : la queue démarre collée à l'attaque → boue sur batterie, et le mix mouillé masque l'effet aux faibles positions. | ~l.498–502, classe FDN l.426–437 |
| 3 STUTTER | Bon recalage sur grille, mais `idx` utilise **`x` brut, pas `xs`** (cohérent avec CUTTER/DUB/TD, mais incohérent avec l'affichage LCD qui lit la même chose — ok) ; vrai souci : la tranche répétée peut contenir un **silence** si on joue l'effet entre deux frappes → effet « muet ». | ~l.503–510 |
| 4 FILTER | Passe-bas plafonné à 2 kHz (`20000·(90/20000)^m`) → ferme trop tôt, manque de nuance entre neutre et 2 k ; résonance Q jusqu'à 3,5 auto-oscillante possible en haut de course sans limitation interne. | ~l.511–515 |
| 5 REVERSE | Fenêtre power-of-two `2^(x·4)` non alignée grille → à certaines BPM la coupe tombe en plein motif (incohérence rythmique vs STUTTER/CUTTER calés eux sur la grille). | ~l.516–522 |
| 6 DIRTY | Bon ADAA + LP suiveur ; mais gain ×40 max sans post-EQ → les médiums explosent, l'effet « graisse » au lieu d'« agresser ». | ~l.523–527 (note : case 6) |
| 7 COMPRESSOR | Ratio fixe .95, release 120 ms, **makeup `mk=10^(−th·0.45/20)` lié au seuil** : à fond (seuil −40 dB) le makeup +11 dB claque dès qu'un son passe sous le seuil ; pompage non contrôlé. | ~l.521 (case 7) |

### 1.3 Page VANILLA

| Effet | Constat | Réf. |
|---|---|---|
| 8 COMB | `y = X[i] + B.get(D−1)·0.82` **rétroaction fixe 0.82**, retard 1→20 ms : à retard court (x bas) la fréquence de résonance fondamentale > 500 Hz avec FB 0.82 → sonnerie métallique agressive, pic de gain jusqu'à ×5.6 non compensé. | ~l.524–525 |
| 9 RING | Sinus pur ±1 → **annulation totale à zéro traversé** (trous de son périodiques) ; pas de composante résiduelle ni de largeur spectrale → « vacuums » désagréables sur tempo rapide. | ~l.526–527 |
| 10 CUTTER | Section indexée par `x` brut ; profondeur `fl = hum·0.18` uniquement → **sans HUMAIN, le cut n'est jamais total** (o=1) : l'effet « respire » seulement si l'utilisateur monte HUMAIN, contre-intuitif. | ~l.528–530 |
| 11 TALKBOX | 3 SVF bande-passante Q≈7+3j, gains fixes `PX_TKG=[1,.65,.4]`, drive ×1.6 puis ×5 : formants propres mais **perte de niveau sensible selon la voyelle** (i/u beaucoup plus faibles que a) et pas de bruit de souffle → peu crédible vs talkbox réel. | ~l.531–534, VOW l.424 |
| 12 VIBROFLANGE | Flanger : retard 3 ms ±2,5 mscos, FB jusqu'à .75 → comb deep ok ; mais **wobble (bas) module un retard de 6–11 ms figé** → ça sonne flanger lent, pas vibrato (un vibrato vrai module la *vitesse de lecture*, comme PITCH). | ~l.535–540 |
| 13 DUB | Feedback `.45+x·.47` → **0,92 à fond : autorésonance quasi infinie** (la queue `quiet()` met ~12 s à mourir) ; HP 140 Hz / LP 2,6 kHz appliqués *après* lecture mais le signal réinjecté passe par tanh×1.1 → distorsion qui s'auto-entretient, « bande folle » non contrôlée. | ~l.541–547 |
| 14 TEMPO DELAY | Ping-pong propre, mais **pas de filtre ni de feedback** : delay sec mono-tap ×0,75, peu musical en dub context ; longueurs `PX_TD` ok. | ~l.548–552 |
| 15 GATE | Seuil −54→−6 dB hystérésis ok, mais **dérive HUMAIN explicitement exclue (bien)**, en revanche l'enveloppe détectée est post-effets précédents : si REVERB/CRUSH sont actifs avant, le gate se déclenche sur leur souffle → imprévisible. Pas de mode « attack/release visibles ». | ~l.553–561 |
| 16 ROLL | Similaire STUTTER, décroissance `.86` fixe ; partage l'historique `this.sh` avec STUTTER : **si STUTTER et ROLL sont actifs simultanément (cas possible via appui long), ils se marchent dessus** (même buffer, écritures croisées). | ~l.562–571 |

### 1.4 Incohérences UI ↔ moteur

- `PARAMS.PFX` (params.js l.137–152) affiche des valeurs **théoriques** qui divergent du DSP :
  - COMB : UI « 1→20 ms », DSP `0.001+xs*0.019` s → cohérent ✓ ; mais CRUSH UI `hz(16000·(500/16000)^x)`
    vs DSP `st=16000·(500/16000)^x/SR` → l'UI affiche la fréquence d'échantillonnage cible ✓.
  - **GATE : UI affiche « NOTE xx % »** (description `[GATE]` de ui-effets.js parle de longueur de note
    et `gateMul` côté séquenceur) **alors que le Worklet fait un gate de seuil −54→−6 dB**. Deux mécaniques
    différentes portent le même nom → l'étiquette ne dit pas ce que la barre fait réellement.
  - REVERB UI « TAILLE 0–100 » sans unité perceptible ; DSP RT 0,7→8,4 s. Afficher les secondes.
- Les sections rythmiques (STUTTER/CUTTER/DUB/TD/ROLL) lisent `x` non lissé côté DSP mais l'UI fige
  l'étiquette sur le même `x` : cohérent, mais **aucun retour visuel quand BPM change** (la section
  affichée dépend du bpm ; l'étiquette « 1/16 » reste vraie, ok — à garder tel quel).

---

## 2. Plan d'amélioration — STRAWBERRY (priorités)

### S1. CRUSH : anti-aliasing + bits gérés (impact : élevé, risque : moyen)
- Remplacer le sample-and-hold nu par un **hold + filtre IIR passe-bas 1 pole dont la
  coupure suit `min(st·SR/2·0.45, 16 kHz)` appliqué sur l'entrée *avant* le hold**
  (une multiplication par bloc, coût négligeable) : l'aliasing devient un « crunch » musical.
- Bits : utiliser un quantificateur avec **dither triangulaire** (`Math.round(v*q + r1 + r2)/q`,
  générateur LCG interne au worklet — pas `Math.random()`, interdit dans le fil audio car
  non déterministe et coûteux ; le projet a déjà `hz(k)` réutilisable).
- Étage bit et étage rate séparables : garder x unique mais courbe `q = 2^(11−8·xs^1.4)`
  pour que les premiers crans de bits arrivent plus tôt (meilleure résolution gestuelle).

### S2. PITCH : fenêtre adaptative (impact : moyen, risque : faible)
- `W = clamp(|semitones|⁻¹… )` → remplacer `W=.06*SR` par `W=(0.03+0.09/Math.max(0.25,|st2|))*SR`
  borné [30 ms, 120 ms] : plus le pitch est petit, plus le grain est long (moins de ripple) ;
  gros pitch = grains courts (moins de smear).

### S3. REVERB : pré-delay + mix perceptuel (impact : élevé, risque : faible)
- Ajouter un **pré-delay stéréo 10–30 ms** (`this.pre` existe déjà, allonger sa lecture :
  `pd = Math.round((0.010 + 0.02*xs)*SR)`) → l'attaque de batterie traverse sèche, la
  queue se détache. C'est LE correcteur de qualité perçue n°1 pour une boîte à rythmes.
- Recadrer la carte UI : afficher `RT = (0.7·12^xs).toFixed(1)+' s'` au lieu de « TAILLE xx ».

### S4. STUTTER : armement intelligent de la tranche (impact : moyen, risque : moyen)
- Avant de figer la tranche, chercher vers l'arrière dans `this.sh` le dernier
  **pic d'énergie** (comparateur simple sur l'enveloppe déjà calculée ailleurs, ou
  mini-détecteur RMS 8 ms) et caler `S.s0` sur `pic − Ls` si le silence relatif est
  > 6 dB sous le dernier pic. Évite le stutter muet. À prototyper hors fil audio
  d'abord (version « RMS glissant » acceptée si le coût < 2 % CPU mesuré).

### S5. FILTER : plage étendue + sécurité Q (impact : moyen, risque : faible)
- Passe-bas : `20000·(400/20000)^m` (fermeture jusqu'à 400 Hz utile, garde du naturel) ;
  passe-haut descendre à `30·(600)^m` max 18 kHz.
- Limiter la résonance effective : `q = min(3.0, 0.9+m*2.6)` **et** appliquer `sc()` sur la
  sortie du 2ᵉ étage pour empêcher l'auto-oscillation numérique.

### S6. REVERSE : tranches alignées grille (impact : moyen, risque : faible)
- Remplacer `len=Math.pow(2,x*4)` par une table calée sur la grille comme les autres :
  `PX_REV=[16,8,4,2,1]` (en doubles croches → 1 mesure…1/16) indexée par `floor(x*5)`,
  cohérent avec STUTTER/CUTTER. Mettre à jour `PARAMS.PFX[5]` en type `'st'` avec
  `L:['1 MES.','1/2','1/4','1/8','1/16']` (suppression du formatteur `f`).

### S7. DIRTY : EQ post-saturation (impact : moyen, risque : faible)
- Après `D.t[ch]`, insérer un **passe-bande large (peaking −3 dB @ 3,5 kHz, Q 0.7)**
  dont la profondeur suit `xs` : retire la « sciatique » du drive fort. Un SVF suffit
  (classe déjà disponible dans le fichier).

### S8. COMPRESSOR : makeup découplé + genou (impact : élevé, risque : faible)
- Makeup indépendant du seuil : `mk = pow(10, (−th·0.25)/20)` (moitié moins) puis
  **compensation automatique par poursuite RMS cible** (±2 dB max, temps 300 ms) pour
  que le niveau perçu reste constant seuil/rapport.
- Ratio variable : `r = 3 + xs*9` au lieu de .95 fixe (soft knee 6 dB).

---

## 3. Plan d'amélioration — VANILLA (priorités)

### V1. COMB : feedback piloté + norme de gain (impact : élevé, risque : faible)
- Feedback lié au retard pour éviter les sons stridents courts :
  `fb = 0.55 + 0.30·clamp((D−2ms)/18ms)` (retard long = plus de feedback, naturel).
- **Normaliser la sortie** : diviser par `(1+fb·0.8)` environ, ou soustraire une copie
  atténuée du direct proportionnellement au pic théorique du peigne. Supprime le risque
  de ×5 et rend la barre comparable d'une position à l'autre.

### V2. RING : annulation incomplète (impact : élevé, risque : faible)
- Moduler avec `m = 0.65 + 0.35·sin(...)` au lieu de `sin` pur : conserve le caractère
  ring-mod tout en supprimant les trous de silence totaux. Option avancée : mélanger
  `sin` et signe (`square` doux) selon x pour élargir le spectre.

### V3. CUTTER : profondeur réelle + index stable (impact : moyen, risque : faible)
- Profondeur par défaut `fl = 0.06 + hum*0.14` : sans HUMAIN le cut devient franchement
  rythmique (aujourd'hui quasi invisible à hum=0) ; HUMAIN ajoute la respiration existante.
- Lisser la sélection de section elle-même (anti-rebond 30 ms) pour éviter le papillotement
  de libellé quand le doigt tremble sur une frontière de section.

### V4. TALKBOX : égalisation des voyelles + souffle (impact : élevé, risque : moyen)
- Gains par voyelle normalisés : pré-calculer pour chaque paire de formants interpolée
  le gain sommé `Σ k_j·G_j` et diviser la sortie par cette somme (table 5 entrées figée
  dans le code, pas de calcul runtime) → niveaux constants a→u.
- Ajouter un **filtre passe-bande large 1–4 kHz sur un bruit rose LCG** mélangé à ~8 %
  (quantité `xs`-dépendante) pour le souffle caractéristique de la talkbox.

### V5. VIBROFLANGE : vrai vibrato en bas (impact : élevé, risque : moyen)
- Mode wobble : réutiliser le principe de PITCH (deux têtes de lecture sur `this.ps` ou
  un `Dly` dédié avec interpolation linéaire) avec profondeur ±0,3–1,5 % de vitesse,
  2–9 Hz. Le retard statique 6–11 ms actuel doit disparaître du mode wobble.

### V6. DUB : plafond de feedback + usure de bande (impact : élevé, risque : moyen)
- `fb = 0.40 + 0.42·xs^1.6` → max 0,82 (plus d'auto-résonance éternelle) ; la queue meurt
  en ≤ 4 s (test `quiet()` inchangé).
- Appliquer HP/LP **sur la trajectoire de feedback** (déjà le cas) et ajouter wow/flutter :
  `dt *= 1 + 0.004·sin(2π·0.6·t) + 0.002·hz(floor(t·20))` — cost 2 ops/échantillon.

### V7. TEMPO DELAY : ping-pong nourri (impact : moyen, risque : faible)
- Feedback croisé léger `yr*0.35` dans le canal opposé + HP 120 Hz / LP 8 kHz sur la boucle
  → écho qui s'use comme un Space Echo, au lieu d'un tap sec ×0,75.

### V8. GATE : clarification sémantique + détection robuste (impact : élevé, risque : moyen)
- **Décider du sens produit** (décision à valider avec le designer) : soit
  (a) la barre reste un *seuil* (implémentation actuelle) → corriger l'UI : libellé
  `−54 → −6 dB` et supprimer la mention « longueur des notes » des commentaires/tooltips
  de ui-effets.js l.13–15 ; soit (b) double effet : seuil sur le bus FX **et** `gateMul`
  documenté séparément. Aujourd'hui les deux coexistent sans que l'écran le dise.
- Détecter sur une enveloppe **pré-effets** : exposer un second point d'entrée (copie du
  signal dry dans un buffer de 1 frame avant la boucle des cases) et calculer `Gt.env`
  dessus → le gate ne se déclenche plus sur le souffle ajouté par REVERB/CRUSH en amont.

### V9. ROLL vs STUTTER : buffers séparés (impact : fiabilité, risque : faible)
- Allouer un second historique `this.sh2` pour ROLL (case 16) ou interdire le cumul
  STUTTER+ROLL dans `TB.pfx.place` (échange forcé). Le partage actuel de `this.sh`
  produit des artéfacts aléatoires quand les deux sont tenus.

---

## 4. Améliorations transverses (les deux pages)

### T1. Courbe de fondu perceptuelle
`A[i] = smoothstep(a)·mix` → remplacer par puissance 0.6 :
`A[i] = Math.pow(smooth, 0.6)*mix` (approximable par `s*sqrt(s)` pour rester cheap).
Effet : dosage sec/mouillé conforme à l'oreille ; corrige aussi la compensation
inter-effets (points 1.1-1/3).

### T2. Lissage différencié par effet
Table `PFXTAU[17]` (ms) : 20 ms par défaut, **4 ms pour GATE/CUTTER/COMPRESSOR**,
60 ms pour REVERB/DUB. Utiliser `xa_k = 1-exp(-n/(tau_k*SR))` dans la boucle de lissage.

### T3. Compensation de loudness à l'engagement (règle demandée)
À l'`engage(k)`/`release(k)`, ajuster un trim par effet vers une **cible LUFS simplifiée**
(enveloppe RMS glissante déjà disponible via `sdb`) :
- boost modéré (CRUSH +2 dB, DIRTY +1.5 dB, RING +1 dB, GATE −0,5 dB, COMP +2 dB…) appliqué
  **en courbe égophon inverse** : plus le mix global est faible, plus le trim est réduit
  (les différences de sensibilité auditive s'estompent à bas niveau) ;
- implémentation : table `TRIM[17]` + `trimGain[k]` fondu en 100 ms pendant le crossfade
  d'engagement. Objectif : A/B d'un effet = comparaison timbrale, pas volumétrique.

### T4. Presets par famille d'instruments (règle demandée)
Créer `interface/presets-fx.js` (nouveau fichier, pas de conflit assembleur) exportant
`FXPRESETS = { kick:[...], caisse:[...], cymbale:[...], tomtom:[...], basse:[...] }` :
pour chaque page (STRAWBERRY/VANILLA), un bouton « ADAPTÉ » dans `fx-head` qui charge
des positions `x` types par famille (ex. KICK : CRUSH x=0.35 + COMP x=0.6 ; CYMBALE :
éviter COMB fb haut, préférer TD + GATE x=0.3). Les valeurs proviennent d'une écoute
de référence validée, pas de mathématiques automatiques. Stockage dans `TB.S.kit.pfxs`
existant — ne pas inventer de nouvelle clé localStorage sans passer par le futur
registre `STORE` du plan de refactorisation.

### T5. Spatialisation sûre (règle demandée)
- DUB/TEMPO DELAY : écarter les copies L/R d'**au moins 10 ms** (delay stéréo différé)
  ou utiliser des longueurs de ligne différentes (comme FDN) pour éviter la
  mono-comb ; aujourd'hui `tgt*(ch?1.013:1)` côté DUB ≈ bon, TD est strictement
  symétrique en largeur de ligne → ajouter un offset de 0,6–1 % sur la ligne droite.
- RING : moduler L et R en quadrature (`rg` et `rg+π/2`) au lieu du même sinus →
  élargissement sans annulation centrale.
- Règle générale : tout effet nouveau ou modifié passe le **test de downmix mono**
  (somme L+R sans perte > 3 dB par rapport au dry).

### T6. Anti-clipping final
Après la boucle d'effets, avant NaN-guard : appliquer `sc()` sur L/R (défini l.372)
— actuellement seul le COMPRESSEUR interne à tb-ins limite ; la chaîne FX complète
peut sortir au-delà de 1.0 et compter sur le mastering en aval. Coût : 2 tanh/échantillon.

---

## 5. Protocole de validation (obligatoire avant/après chaque lot)

1. **Audit offline** : script Node `scripts/audit-pfx.mjs` (à créer) instanciant `TBPfx`
   avec un shim AudioWorkletProcessor (SR=48k, renderQuant=128) ; signaux tests :
   impulsion 40 dB SPL-equivalent, boucle drum 2 mesures, bruit rose, sine sweep 20 Hz–20 kHz.
   Mesures par effet × {x=0;0.25;0.5;0.75;1} :
   - niveau RMS & crête (attendu : Δloudness ≤ ±1,5 dB hors intention),
   - THD/bruit spectral (alias CRUSH : SNR cible ≥ −28 dB d'harmonicité assumée),
   - latence de groupe max (≤ 1 block), stabilité (pas d'auto-oscillation : énergie
     croissante interdite avec entrée nulle et queue engagée, test 10 s),
   - downmix mono (règle T5).
2. **CPU** : profiler Safari Web Inspector sur iPad ; budget `tb-pfx` < 12 % d'un core
   (mesurer avant refonte pour baseline).
3. **Test subjectif** : grille A/B à l'aveugle 5 panneaux × 3 styles (hip-hop, electro, rock) ;
   critères : intelligibilité rythmique, absence de fatigue HF, cohérence niveau.
4. **Non-régression** : `npm run verifier` (ordre des scripts index.html), `npm test`,
   sauvegarde/rechargement d'un projet avec effets lachés (persistance `TB.pfx.slot`).

## 6. Ordre d'exécution proposé

| Lot | Contenu | Risque | Gain perçu |
|---|---|---|---|
| 1 | T1 + T2 + T3 + S3 (pré-delay) + V1 + V2 + V3 | faible | élevé |
| 2 | S1 (CRUSH) + S5 + S8 + V6 + V7 + T6 | moyen | élevé |
| 3 | S4 + S6 + S7 + V4 + V5 + V8 + V9 | moyen/élevé | moyen |
| 4 | T4 presets + T5 spatialisation + audit script complet | faible | moyen |

Chaque lot = commit séparé, tag `fx-lot-N`, benchmark consigné dans VERSIONING.md.

## 7. Interdits (hérités des plans existants)

- Ne pas modifier `moteur/moteur.js` / `moteur/engine/tambour-audio.js` sans la chaîne
  sources→assembler re-créée (voir REFACTORING-PLAN.md Phase A).
- Pas de `Math.random()` dans le fil audio (utiliser `hz(k)` ou un LCG dédié).
- Pas de réallocation dans `process()` (règle « incident dans le fil audio ne doit rien
  construire », cf. commentaire `[stabilité]` l.427) : tout buffer nouveau se crée dans
  le constructeur, dimensionné au pire cas.
- Ne pas traduire les identifiants français ; conserver le style compact volontaire.
- Toute valeur affichée à l'UI doit correspondre exactement au paramètre DSP (cf. §1.4).
