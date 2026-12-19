# PLAN DE FACEPLATE — TAMBOUR·5 · PORTRAIT PLEIN ÉCRAN

**Version** 1.0 · 2026-12-15 (Indian/Mauritius)
**Périmètre** : façade **portrait uniquement**, **plein écran**, **racine full bleed**.
Le paysage 1180×820 et ses 8 tranches sont **hors périmètre**.
**Destinataire** : codeur / graphiste qui produit les nouveaux assets. Tout ce qui suit est dans `interface/` ou référencé depuis ce dossier.
**Nature du document** : brief technique, **aucune modification de code n'est incluse ici**. Les décisions marquées « recommandé » sont des choix de plan à valider.

> **Lecture rapide** : §0 (décisions), §1 (nouvelle mise en page), §3 (mesures), §4 (assets), §5 (contrat d'état), §7 (pièges). Le plan graphique coté est `skins/faceplate/plan-faceplate.svg`.

---

## 0. Décisions à retenir

| # | Sujet | Décision | Pourquoi |
|---|---|---|---|
| D1 | Périmètre | Portrait seul, 4 tranches, 6 pages ; pas de paysage 8 tranches | Demande explicite |
| D2 | Canevas | **Grille d'exécution 820×1180** (alignement DOM) ; **planche héritée 848×1264** conservée comme référence et convertible | L'app est construite en 820×1180 (`ui-quatre.js:41`) ; la planche 848×1264 est étirée à l'affichage (`skins.css:42-48`) |
| D3 | Texte | **L'app dessine tous les textes et états interactifs** (noms de pages, noms de tranches, valeurs, lettres M/S/R/E, transport). La planche ne peint que la structure (capuchons vierges, puits, cadres, vis, marquages fixes) | Évite les doublons et permet les noms T1…T8 dynamiques |
| D4 | Barre du haut | **12 touches** : 6 pages/LEARN + 4 transport + A/B + SHIFT | C'est la grille réelle du portrait (`style.css:932-947`, `ui-base.js:227-333`) |
| D5 | Plein écran | **`html/body` et `#app` pleine fenêtre** ; plaque de fond en `cover` ; **scène 820×1180 en `contain`**, centrée ; plaque débordant de **48 px** autour de la scène | La scène ne doit jamais être rognée ; les barres noires disparaissent grâce au débord de la plaque |
| D6 | Écran | Lunette **748×748**, vitre **720×720**, contenu utile **696×696** | C'est le vrai `.edit` / `.ed-inner` du portrait (`style.css:950-953`) ; ni `.fp-screen` ni `calques.json` ne sont à jour |

**Fichiers de sortie attendus** :
- planche de fond full bleed (avec 48 px de débord) ;
- planche de structure alignée sur la grille 820×1180 ;
- couches SVG (masque, reflets, bord, vignette, façade/lumières) ;
- lumières, halos, cœurs aux **nouvelles** tailles ;
- `calques.json` v2 ;
- éventuellement les images 2D des touches de la barre du haut (`img/`).

---

## 1. Ce que change la nouvelle mise en page

### 1.1 Barre du haut : 10 touches → 12 touches

L'ancienne planche (`calques.json:113-303`) a **10 touches** : MIXEUR, ÉDITION, SÉQUENCEUR, PAS À PAS, EFFETS, RÉGLAGES, ▶, ∿●, ●, ↶.
Le portrait actuel en affiche **12**, dans cet ordre exact (ordre CSS puis ordre DOM) :

| # | Libellé | Rôle / action | Source | Id proposé |
|---|---|---|---|---|
| 1 | **MIXEUR** | page `mix` | `PAGES.LIST` | `pg-mix` |
| 2 | **ÉDITION** | page `edit` | `PAGES.LIST` | `pg-edit` |
| 3 | **EFFETS** | page `fx` | `PAGES.LIST` | `pg-fx` |
| 4 | **RÉGLAGES** | page `reg` | `PAGES.LIST` | `pg-reg` |
| 5 | **CLAVIER** | page `clav` | `PAGES.LIST` | `pg-clav` |
| 6 | **LEARN** | mode apprentissage MIDI | `learnK` | `pg-learn` |
| 7 | **▶** | lecture / arrêt | `play` | `tr-play` |
| 8 | **∿●** | enregistrement à la volée (tenir) | `vol` | `tr-wave` |
| 9 | **●** | enregistrement | `rec` | `tr-rec` |
| 10 | **↶** | annuler | `und` | `tr-undo` |
| 11 | **A/B** | banque A/B (T1–T4 / T5–T8) | `fn1` | `mode-ab` |
| 12 | **SHIFT** | mode SHIFT portrait | `fn2` | `mode-shift` |

Références : ordre des pages `pages.js:7` et `pages.js:33` ; construction `ui-base.js:225-333` ; ordre portrait `style.css:932-947` ; `A/B` et `SHIFT` `ui-base.js:287-294` ; `play`/`vol`/`rec`/`und` `ui-base.js:274-286`.

**Conséquences directes :**
- **SÉQUENCEUR** et **PAS À PAS** disparaissent de la planche.
- **MORPHING** est masqué en portrait (`style.css:937-938`) et remplacé par **LEARN** (`ui-base.js:233-238`). Si la nouvelle maquette veut MORPHING à la place, il faut changer la cible de la 6e touche.
- Les touches 11 et 12 (A/B, SHIFT) n'existaient pas sur l'ancienne planche.
- **La grille portrait est en 12 colonnes** (`style.css:932`). Avec 748 px utiles et 6 px d'écart : cellule **56,833 × 64**, pas **62,833**. Voir §3.1.

### 1.2 Écran

Le skin FACEPLATE remplace le contenu de `.p4e` par quatre vues à fenêtres : **16 PADS / MATRICE / CLAVIER / ÉDITION** (`ui-faceplate.js:56-75`, `ui-faceplate.js:452-476`). Ce ne sont pas les 6 pages de la barre du haut.

| Zone | Dimensions | Rôle |
|---|---|---|
| Lunette `.edit` | **748×748** à (36, 90) | cadre CRT, rayon 26 |
| Vitre `.ed-inner` | **720×720** à (50, 104) | vitre, padding 12, rayon 16 |
| Contenu `.p4e` | **696×696** à (62, 116) | zone où vivent les 4 vues |
| Barre de vues `.fp-modebar` | 28 px de haut | 4 boutons 16 PADS / MATRICE / CLAVIER / ÉDITION |
| Cartes ÉDITION | grille **20×20** unités ; 4 cartes par défaut 16×15 | déplaçables/redimensionnables (`ui-faceplate.js:15-20`) |
| PADS | 4×4, écart 6, padding 8 8 24 | 16 pads |
| MATRICE | 8×8, écart 4 ; PATTERN 16×8 ; SONG 8×8 | `faceplate.css:89-100` |
| CLAVIER | 16 pas, touches 18 px, clavier min 200 px | `faceplate.css:101-138` |

Sources : `style.css:950-953` ; `faceplate.css:4-8` (ancien `.fp-screen`, **non utilisé aujourd'hui**) ; `faceplate.css:63-145` ; `ui-faceplate.js:51-75`.

> **Piège** : il existe **trois** géométries d'écran dans le dépôt : `.fp-screen` (686×666 en %), `calques.json` (686×666 à 82,161) et le vrai `.edit` (748×748). La nouvelle planche doit utiliser **le vrai `.edit`**. Voir §7.

### 1.3 Quatre tranches

Le portrait affiche **4 tranches** : banque A (T1–T4) ou banque B (T5–T8), commutées par la touche **A/B**. Les noms sont dynamiques (`TB.NAMES`) et ne doivent **pas** être peints dans la planche. L'ancienne planche bake `T5 VOIX`, `T6 FM`, `T7 ANIMAUX`, `T8 NAPPES` (`calques.json:16-57`) : à supprimer.

Chaque tranche, dans la grille 820×1180 :

| Élément | Taille | Position (tranche k, k=0..3) |
|---|---|---|
| Colonne tranche | 187 × 320 | x = 36 + 187k, y = 846 |
| Afficheur LCD `.oled.small2` | **169×42** | x = 45 + 187k, y = 860 |
| Écart LCD → fader | 38 | — |
| Panneau fader `.sfader` | **122×172** | x = 45 + 187k, y = 940 |
| Fente / course du fader | 96 × 172 | x = 45 + 187k, y = 940 |
| Colonne touches M/S/R/E | 30 × 172 | x = 137 + 187k, y = 940 |
| Chaque touche | **30×38**, écart 4, bloc centré | y = 944, 986, 1028, 1070 |
| Étiquettes « FILTRE » et molette | **masquées en portrait** | `style.css:1117` |

Ordre **applicatif** des 4 touches (haut → bas) : **M, S, R, E** (`ui-pistes.js:1195` ; `PAGES.ROWS` `pages.js:34`). L'ancienne planche les peint dans l'ordre **E, M, S, R** (`calques.json:305-379`). **C'est un changement à intégrer.**
Couleurs d'état (app) : M `#FF9A3C`, S `#4DA6FF`, R `#FF4A3A`, E/SEL `#FFFFFF` (`style.css:156-159`). L'ancienne planche utilisait d'autres couleurs.

La fente du fader suit la règle de l'app : chapeau de 40 px, course de 106 px, marge 10 px en haut/bas (`ui-pistes.js:1216-1217`). En coordonnées de planche : haut = 950, bas = 1056 ; position du chapeau = `950 + (1 − v) × 106`.

### 1.4 Plein écran / full bleed

**Diagnostic du code actuel :**
- `#app` est un rectangle **820×1180** (portrait) avec `padding: 14px 36px`, `border-radius: 18px`, fond `panel.jpg` (paysage) et `overflow: hidden` : `style.css:11-12`, `ui-quatre.js:41`.
- `UI.fit()` calcule `scale = Math.min(W/U.W, H/U.H)` et **centre** le rectangle : sur un écran dont le ratio n'est pas 820/1180, il reste des barres : `ui-base.js:66-77`.
- Le skin FACEPLATE pose `base-hardware.png` en `background-size: 100% 100%` sur ce rectangle : il **étire** l'image et ne remplit que la boîte 820×1180 : `matieres/skins.css:42-48`.

**Cible (recommandée) :**
1. `html, body { width:100%; height:100%; overflow:hidden; background:#16110C; }`
2. `#app` devient **pleine fenêtre** : `position:fixed; inset:0; width:auto; height:auto; border-radius:0; padding:0;` (plus de `transform` de centrage sur la racine).
3. Une couche `.fp-bleed` (ou un pseudo-élément) porte la **plaque de fond** en `background-size: cover`, `background-position:center`, du bord au bord. C'est elle qui rend la page full bleed.
4. Une scène `.fp-stage` de **820×1180** contient la barre du haut + l'écran + les 4 tranches. Elle est mise à l'échelle en **`contain`** (`s = min(vw/820, vh/1180)`) et centrée : **aucune touche n'est rognée**.
5. La plaque doit **déborder de 48 px** autour de la scène (donc planche **916×1276**) pour couvrir les barres sur les iPad portrait courants. Voir le tableau §3.3.

> **Interdit** : remettre `background-size: 100% 100%` sur une plaque dont le ratio diffère de la scène ; conserver `border-radius:18px` sur la racine en mode FACEPLATE ; utiliser `Math.max` (cover) sur la **scène** sans déplacer les touches dans une zone sûre.

---

## 2. Carte du dossier `interface/` — où trouver quoi

```
interface/
├── PLAN-FACEPLATE-PORTRAIT.md        ← ce document
├── faceplate.css                     ← vues de l'écran FACEPLATE (modebar, pads, matrice, clavier, cartes)
├── style.css                         ← #app, barre du haut, .edit, tranches, grille portrait
├── matieres/skins.css                ← règles du skin FACEPLATE (fond, verre, tranches)
├── ui-faceplate.js                   ← coquille des 4 vues, états, calques de verre
├── ui-base.js                        ← barre du haut (12 touches), fit(), images de touches
├── ui-pistes.js                      ← 4 tranches, fader, LCD, touches M/S/R/E
├── ui-quatre.js                      ← portrait 820×1180, A/B, 4 pistes
├── pages.js                          ← les 6 pages et l'ordre
├── ui-skins.js                       ← skin « FACEPLATE PORTRAIT »
├── img/                              ← images 2D des touches (tab_8p_*, k_small*, tr_*)
└── skins/faceplate/
    ├── plan-faceplate.svg            ← plan coté (ce livrable)
    ├── calques.json                  ← manifeste de la pile (viewBox, écran, LCD, touches, faders, couches, états)
    ├── base-hardware.png             ← planche actuelle 848×1264 (à remplacer)
    ├── svg/
    │   ├── ecran.svg                 ← moniteur + 4 écrans de nom (spécification)
    │   ├── facade.svg                ← lumières des touches, faders, LED, zones tactiles
    │   ├── verre-masque.svg          ← 5 fenêtres (moniteur + 4 LCD)
    │   ├── verre-reflets.svg
    │   ├── verre-bord.svg
    │   └── verre-vignette.svg
    └── textures/
        ├── lumiere-onglet-{1,2,3}.png
        ├── lumiere-petit-{1,2,3}.png
        ├── coeur-onglet.png, coeur-petit.png
        ├── halo-onglet.png, halo-petit.png
        ├── trame-points.png, balayage.png, grille-rvb.png
        └── ombre-interne.png
```

### 2.1 Références par sujet

| Sujet | Fichier(s) | Lignes utiles |
|---|---|---|
| Canevas / manifeste | `skins/faceplate/calques.json` | 3-8 (viewBox), 9-15 (écran), 16-57 (LCD), 113-608 (touches), 609-642 (faders), 643-700 (knobs écran), 710-818 (pile), 820-828 (états) |
| Planche actuelle | `skins/faceplate/base-hardware.png` | 848×1264, RGBA |
| Masque des fenêtres | `skins/faceplate/svg/verre-masque.svg` | ligne 1 (5 rects) |
| Lumières / zones tactiles | `skins/faceplate/svg/facade.svg` | ligne 1 (95 ids) |
| Écran + LCD | `skins/faceplate/svg/ecran.svg` | ligne 1 |
| Skin / fond / verre | `matieres/skins.css` | 42-48 (fond), 60-67 (calques de verre), 69-78 (tranches) |
| Écran 4 vues | `faceplate.css` | 4-8 (ancien `.fp-screen`), 63-145 (vues) |
| Coquille des vues | `ui-faceplate.js` | 51-75, 381-476 |
| Barre du haut | `ui-base.js` + `style.css` | 225-333 + 922-947 |
| 4 tranches | `ui-pistes.js` + `style.css` | 1187-1229 + 1112-1117 |
| Portrait 820×1180 | `ui-quatre.js` | 41 |
| Plein écran | `ui-base.js` + `style.css` + `skins.css` | 66-77 + 11-12 + 42-48 |
| Vérification / CI | `../outils/verifier.js`, `../outils/fichier-unique.py` | — |

### 2.2 Ce qui est réellement branché aujourd'hui

`calques.json` décrit une pile de 12 couches, mais le skin actuel n'en utilise qu'une partie :

| Couche `calques.json` | État | Preuve |
|---|---|---|
| 1 `ecran.svg` | **spécification seule** | aucun appel dans le JS |
| 2 `base-hardware.png` | **branchée** (fond CSS) | `matieres/skins.css:42-48` |
| 3 lumières de touches | **spécification seule** | `facade.svg` non posé |
| 4 halos | **spécification seule** | idem |
| 5 ombre interne | **spécification seule** | idem |
| 6 trame de points | **spécification seule** | idem |
| 7 balayage | **spécification seule** | idem |
| 8 grille RVB | **spécification seule** | idem |
| 9 vignette | **CSS seule**, non posée | `.l-vignette` existe, non ajouté |
| 10 reflets | **branchée** | `ui-faceplate.js:460-462` |
| 11 bord | **branchée** | `ui-faceplate.js:460-462` |
| 12 `facade.svg` | **CSS seule**, non posée | `.l-facade` `skins.css:64` |

> Si vous réactivez la pile complète, prévoyez **un contrat d'état** (§5) et les 12 couches. Sinon, limitez-vous à la plaque + la structure, et laissez l'app dessiner le reste.

---

## 3. Mesures

### 3.1 Grille d'exécution 820×1180 (normative)

Coordonnées en px CSS, origine **en haut à gauche de la scène**. La scène est centrée dans la fenêtre ; le débord de plaque est de 48 px autour (§3.3).

**Boîtes principales**

| Zone | x | y | l | h | Source |
|---|---|---|---|---|---|
| Racine de contenu `#app` (padding 14/36) | 0 | 0 | 820 | 1180 | `style.css:11-12` |
| Zone utile (après padding) | 36 | 14 | 748 | 1152 | calcul |
| Barre du haut `header.top` | 36 | 14 | 748 | 64 | `style.css:924-945` |
| `main` | 36 | 90 | 748 | 1076 | calcul (14 + 64 + 12) |
| Lunette `.edit` | 36 | 90 | 748 | 748 | `style.css:950-953` |
| Vitre `.ed-inner` | 50 | 104 | 720 | 720 | `style.css:953` |
| Contenu `.p4e` (padding 12) | 62 | 116 | 696 | 696 | calcul |
| Bloc `.bottom` | 36 | 846 | 748 | 320 | calcul (90 + 748 + 8) |

**Barre du haut — 12 cellules** : largeur `(748 − 11×6) / 12 = 56,833`, pas `62,833`, hauteur 64, y = 14.
x des cellules : **36 · 98,833 · 161,667 · 224,5 · 287,333 · 350,167 · 413 · 475,833 · 538,667 · 601,5 · 664,333 · 727,167**.
Correspondance : 1 MIXEUR, 2 ÉDITION, 3 EFFETS, 4 RÉGLAGES, 5 CLAVIER, 6 LEARN, 7 ▶, 8 ∿●, 9 ●, 10 ↶, 11 A/B, 12 SHIFT.

**Tranches** (k = 0..3, banque A ou B) :

| Élément | x | y | l | h |
|---|---|---|---|---|
| Colonne | 36 + 187k | 846 | 187 | 320 |
| LCD | 45 + 187k | 860 | 169 | 42 |
| Panneau fader | 45 + 187k | 940 | 122 | 172 |
| Fente fader | 45 + 187k | 940 | 96 | 172 |
| Colonne touches | 137 + 187k | 940 | 30 | 172 |
| Touche M | 137 + 187k | 944 | 30 | 38 |
| Touche S | 137 + 187k | 986 | 30 | 38 |
| Touche R | 137 + 187k | 1028 | 30 | 38 |
| Touche E (SEL) | 137 + 187k | 1070 | 30 | 38 |

**Fader** : course 106 px, chapeau 40 px, zone 172 px. `cap.top = 10 + (1 − v) × 106` dans la zone ; en coordonnées de scène : **top = 950 + (1 − v) × 106** (950 … 1056).
**LCD** : l'app écrit le nom, la mini-onde et le niveau ; largeur 169, hauteur 42.

### 3.2 Planche héritée 848×1264 (référence)

Mesures de `calques.json` :

| Élément | 848×1264 | Conversion vers 820×1180 |
|---|---|---|
| Canevas | 848×1264 | sx = 820/848 = **0,96698** ; sy = 1180/1264 = **0,93354** |
| Écran | 82, 161, 686×666 | 79,3 ; 150,3 ; 663,3×621,7 |
| LCD T5..T8 | x = 48 + 192k, y = 922, 176×46 | x = 46,4 + 185,7k, y = 860,6, 170,2×42,9 |
| Faders | x = 107 + 192k, top 1006, bottom 1184 | x = 103,5 + 185,7k, top 939,1, bottom 1105,3 |
| Grandes touches (10) | x = 74 + 77,8k, y = 53, 68×62 | x = 71,6 + 75,2k, y = 49,5, 65,8×57,9 |
| Petites touches (4×4) | x = 196 + 192k, y = 1024 + 44m, 40×34 | x = 189,5 + 185,7k, y = 956,1 + 41,1m, 38,7×31,7 |
| Rayons | onglet 10, petit 8, écran 16, LCD 5 | à recalculer |

**Ne pas convertir mécaniquement** : la nouvelle grille a déplacé l'écran (748×748 à 36,90) et la barre du haut (64 px à y=14). Utilisez la conversion seulement pour les textures/éléments décoratifs qui doivent garder le style. Voir §7 pour les écarts.

### 3.3 Plein écran : débord et zone sûre

Avec une scène 820×1180 en `contain`, les barres apparaissent sur les iPad dont le ratio diffère. Calcul sur les iPad portrait courants :

| iPad | Écran | Échelle scène | Taille scène | Barres totales | Barre / côté (en unités de scène) |
|---|---|---|---|---|---|
| iPad mini 6 | 744×1133 | 0,9073 | 744×1070,6 | 0 × 62,4 | **haut/bas 34,4** |
| iPad 10.2 / 4:3 | 810×1080 | 0,9153 | 750,5×1080 | 59,5 × 0 | **gauche/droite 32,5** |
| iPad Air 4/5 | 820×1180 | 1,0000 | 820×1180 | 0 × 0 | 0 |
| iPad Pro 11 | 834×1194 | 1,0119 | 829,7×1194 | 4,3 × 0 | 2,1 |
| iPad Pro 12.9 | 1024×1366 | 1,1576 | 949,3×1366 | 74,7 × 0 | 32,3 |
| iPad 4:3 ancien | 768×1024 | 0,8678 | 711,6×1024 | 56,4 × 0 | 32,5 |

**Débord retenu : 48 px de chaque côté** (couvre tous les iPad portrait courants ; les iPhone ne sont pas la cible).
- Planche de fond : **916×1276** = scène 820×1180 + 48 px × 4.
- Export 2× : **1832×2552** ; 3× : **2748×3828** si le poids le permet.
- La plaque ne contient **aucun contrôle** ; la scène est seule à porter les touches.

**Formules d'affichage :**
```
s_plate = max(vw / 820, vh / 1180)   // plaque : cover, pas de barre
s_stage = min(vw / 820, vh / 1180)   // scène : contain, aucune touche rognée
```
La plaque peut être rognée (décor), la scène non.

### 3.4 Tailles des lumières et halos

Les textures de lumière sont plus grandes que la touche de 16 px (8 px de chaque côté) et les halos sont carrés :
- Ancienne grande touche : 68×62 → lumière **84×78** (3× = 252×234) ; halo 176 (2× = 352).
- Ancienne petite touche : 40×34 → lumière **56×50** (3× = 168×150) ; halo 104 (2× = 208).
- **Nouvelle grande touche (cellule portrait)** : 56,833×64 → lumière **72,833×80** → arrondir **73×80** (3× = 219×240) ; halo 176 (2× = 352) ou réduire à 160 pour la légèreté.
- **Nouvelle petite touche** : 30×38 → lumière **46×54** (3× = 138×162) ; halo 104 (2× = 208).
- Cœur = même canvas que la lumière (219×240 / 138×162).
- `haloSize` dans `calques.json` : 176 pour les touches du haut, 104 pour les petites ; conserver la convention (le code centre un carré `haloSize`).

> Si vous décidez de garder les **dimensions physiques** des anciennes touches (68×62 et 40×34), les anciennes textures restent valables. Mais elles ne correspondront plus aux cellules 56,83×64 ni aux touches 30×38 de l'app : il faudra alors adapter le DOM. Le plan recommande d'aligner la planche sur l'app.

### 3.5 Couleurs

Trois palettes coexistent ; **ne pas les mélanger** :

| Usage | Valeurs | Source |
|---|---|---|
| Matrice / pas / écran (kit) | `#E8156F` magenta, `#F08C00` orange, `#E0D020` jaune, `#12C043` vert, `#1890E0` bleu, `#8F6CF0` violet, `#F27BB0` rose, `#E8D6B4` crème | `calques.json:63-112`, `matieres/jetons.css:72-73` |
| Matrice 8×8 de la vue FACEPLATE (app) | `#FF4040`, `#FF8A1E`, `#FFD21C`, `#46E04A`, `#1FD6EA`, `#3D7DFF`, `#A55CFF`, `#FF4FB8` | `ui-faceplate.js:10` |
| Tranches | `#C9614F`, `#D98A3A`, `#D2AE45`, `#7FA86A`, `#9A82BE`, `#5F95BF`, `#5FA899`, `#C47A9E` | `ui-base.js:12` |
| Accent / encre écran | accent `#F08C00` (fallback `--tb-accent`), ambre `#FFB13D` (`--amb`), encre `#D4D4D0`, ligne `#3A3A36`, puits `#0E0E0D` | `svg/ecran.svg`, `style.css:4`, `jetons.css:61-68` |
| Touches M/S/R/E | M `#FF9A3C`, S `#4DA6FF`, R `#FF4A3A`, E/SEL `#FFFFFF` | `style.css:156-159` |

Pour les pixels de l'écran et des touches, **l'app est la source** (ROWC pour la matrice, COL pour les tranches, couleurs SMC pour M/S/R/E). La palette du kit sert aux assets SVG de la pile `calques.json` et aux états « matrice » de l'écran.

---

## 4. Assets à produire

Dimensions en 1× (scène) ; export 2× minimum. Formats recommandés : **WebP** pour les rasters opaques (poids), **PNG** pour les masques/lumières à alpha, **SVG** pour les couches vectorielles. `outils/fichier-unique.py` inline tout en base64 : surveiller le poids final.

| # | Fichier proposé | Rôle | Taille 1× | Export | Alpha / débord | Statut |
|---|---|---|---|---|---|---|
| 1 | `fond-portrait.webp` | plaque de fond full bleed, sans contrôle ni texte | **916×1276** | 1832×2552 (2×) | opaque, pas de bord transparent, déborde de 48 px | **obligatoire** |
| 2 | `base-hardware.png` (remplacé) | structure : 12 puits/capuchons vierges, lunette CRT, 4 fenêtres LCD, 4 plaques de fader, 16 puits M/S/R/E, vis, marquages fixes | **916×1276** | 1832×2552 (2×) | fenêtres découpées ou transparentes ; même grille que la plaque | **obligatoire** |
| 3 | `svg/facade.svg` | lumières des touches, faders, LED, zones tactiles ; 12 touches haut + 16 petites + 4 faders | viewBox `0 0 820 1180` | SVG | sans débord (la lumière ne déborde pas) | **obligatoire** si pile complète ; sinon optionnel |
| 4 | `svg/ecran.svg` | moniteur + 4 fonds d'écran de nom | `0 0 820 1180` | SVG | fenêtres 720×720 / 4× LCD | optionnel (pile) |
| 5 | `svg/verre-masque.svg` | masque des 5 fenêtres : vitre 720×720 + 4 LCD 169×42 | `0 0 820 1180` | SVG | 5 rects blancs | **obligatoire** si masque |
| 6 | `svg/verre-reflets.svg` | reflets de vitre | `0 0 820 1180` | SVG | uniquement sur la vitre | recommandé |
| 7 | `svg/verre-bord.svg` | liseré du bord de vitre | `0 0 820 1180` | SVG | uniquement sur la vitre | recommandé |
| 8 | `svg/verre-vignette.svg` | vignettage | `0 0 820 1180` | SVG | uniquement sur la vitre | recommandé |
| 9 | `textures/lumiere-onglet-{1,2,3}.png` | lumière des 12 touches du haut | **73×80** (touche +16) | 219×240 (3×) | alpha, pas de débord au-delà du +16 | recommandé |
| 10 | `textures/lumiere-petit-{1,2,3}.png` | lumière des 16 touches M/S/R/E | **46×54** | 138×162 (3×) | alpha | recommandé |
| 11 | `textures/coeur-onglet.png`, `coeur-petit.png` | cœur de LED blanc | 219×240, 138×162 (même canvas que la lumière) | — | alpha | recommandé |
| 12 | `textures/halo-onglet.png`, `halo-petit.png` | halo qui bave sur le plastique | 176, 104 (carré) | 352×352, 208×208 (2×) | alpha | recommandé |
| 13 | `textures/trame-points.png`, `balayage.png`, `grille-rvb.png`, `ombre-interne.png` | overlays CRT | 720×720 (limiter à la vitre) | 1440×1440 (2×) | selon blend | optionnel |
| 14 | `calques.json` | manifeste v2 | — | — | — | **obligatoire** |
| 15 | `img/tab_8p_off.png`, `tab_8p_on.png`, `k_small*.png`, `tr_*.png` (option) | images 2D des 12 touches du haut, si l'app continue de les dessiner | voir §4.1 | 2×/3× | alpha | recommandé |

### 4.1 Images 2D des touches du haut (point important)

L'app dessine les touches du haut avec `key(w, h, …)` : l'image est posée avec `left:-10px; top:-10px; width:w+20; height:h+20` (`ui-base.js:35-43`).
- Pour une cellule portrait **56,833×64**, l'image doit donc être **76,833×84** (2× : 154×168 ; 3× : 231×252).
- Or les pages/LEARN appellent encore `key(74, 40, …)` (image 94×60) et les touches A/B/SHIFT appellent `key(40, 40, …)` (image 60×60) : dans une cellule de 56,8×64, **elles débordent ou se déforment**. C'est un point d'intégration, pas seulement d'asset.
- **Deux options** : (A, recommandée) images « capuchon vierge » portrait **76,8×84** pour les 12 cellules, l'app imprimant le libellé et l'icône ; ou (B) la planche bake les 12 libellés/icônes et l'app masque ses boutons visuels tout en gardant les zones tactiles. L'option B exige de désactiver les images/labels de l'app dans la barre du haut.

### 4.2 `calques.json` v2 — squelette conseillé

```json
{
  "kit": "TAMBOUR iPad — facade portrait plein ecran",
  "viewBox": [0, 0, 820, 1180],
  "bleed": 48,
  "plate": "fond-portrait.webp",
  "structure": "base-hardware.png",
  "screen": { "outer": [36, 90, 748, 748], "glass": [50, 104, 720, 720], "content": [62, 116, 696, 696] },
  "lcds": [
    { "id": "strip-1", "x": 45, "y": 860, "width": 169, "height": 42 },
    { "id": "strip-2", "x": 232, "y": 860, "width": 169, "height": 42 },
    { "id": "strip-3", "x": 419, "y": 860, "width": 169, "height": 42 },
    { "id": "strip-4", "x": 606, "y": 860, "width": 169, "height": 42 }
  ],
  "keys": [
    { "id": "pg-mix", "x": 36, "y": 14, "width": 56.833, "height": 64, "group": "page" },
    { "id": "pg-edit", "x": 98.833, "y": 14, "width": 56.833, "height": 64, "group": "page" },
    { "id": "pg-fx", "x": 161.667, "y": 14, "width": 56.833, "height": 64, "group": "page" },
    { "id": "pg-reg", "x": 224.5, "y": 14, "width": 56.833, "height": 64, "group": "page" },
    { "id": "pg-clav", "x": 287.333, "y": 14, "width": 56.833, "height": 64, "group": "page" },
    { "id": "pg-learn", "x": 350.167, "y": 14, "width": 56.833, "height": 64, "group": "page" },
    { "id": "tr-play", "x": 413, "y": 14, "width": 56.833, "height": 64, "group": "transport" },
    { "id": "tr-wave", "x": 475.833, "y": 14, "width": 56.833, "height": 64, "group": "transport" },
    { "id": "tr-rec", "x": 538.667, "y": 14, "width": 56.833, "height": 64, "group": "transport" },
    { "id": "tr-undo", "x": 601.5, "y": 14, "width": 56.833, "height": 64, "group": "transport" },
    { "id": "mode-ab", "x": 664.333, "y": 14, "width": 56.833, "height": 64, "group": "mode" },
    { "id": "mode-shift", "x": 727.167, "y": 14, "width": 56.833, "height": 64, "group": "mode" }
  ],
  "faders": [
    { "id": "fader-strip-1", "x": 45, "y": 940, "top": 950, "bottom": 1056 },
    { "id": "fader-strip-2", "x": 232, "y": 940, "top": 950, "bottom": 1056 },
    { "id": "fader-strip-3", "x": 419, "y": 940, "top": 950, "bottom": 1056 },
    { "id": "fader-strip-4", "x": 606, "y": 940, "top": 950, "bottom": 1056 }
  ],
  "smallKeys": [
    { "id": "strip-1-m", "x": 137, "y": 944, "width": 30, "height": 38 },
    { "id": "strip-1-s", "x": 137, "y": 986, "width": 30, "height": 38 },
    { "id": "strip-1-r", "x": 137, "y": 1028, "width": 30, "height": 38 },
    { "id": "strip-1-e", "x": 137, "y": 1070, "width": 30, "height": 38 }
  ],
  "stack": [
    { "order": 1, "id": "plate", "file": "fond-portrait.webp", "blend": "normal", "role": "Fond full bleed" },
    { "order": 2, "id": "structure", "file": "base-hardware.png", "blend": "normal", "role": "Capuchons vierges, lunette, fenêtres" },
    { "order": 3, "id": "ecran", "file": "svg/ecran.svg", "kind": "svg-inline", "role": "Moniteur + LCD" },
    { "order": 4, "id": "lumiere-touches", "file": "textures/lumiere-*.png", "kind": "css-mask", "blend": "screen", "role": "Lumière des touches" },
    { "order": 5, "id": "halos", "file": "textures/halo-*.png", "kind": "css-mask", "blend": "screen", "role": "Halo" },
    { "order": 6, "id": "vignette", "file": "svg/verre-vignette.svg", "blend": "multiply", "role": "Bords" },
    { "order": 7, "id": "reflets", "file": "svg/verre-reflets.svg", "blend": "screen", "role": "Reflets" },
    { "order": 8, "id": "bord", "file": "svg/verre-bord.svg", "blend": "screen", "role": "Liseré" },
    { "order": 9, "id": "facade", "file": "svg/facade.svg", "kind": "svg-inline", "role": "États, faders, LED, zones tactiles" }
  ]
}
```

> Le squelette ne liste qu'une tranche de touches M/S/R/E : reproduire pour `strip-2/3/4` en ajoutant 187 à x (et 187 à x pour les LCD/faders).

---

## 5. Contrat d'état et d'intégration

### 5.1 Renommage des ids (ancien → nouveau)

| Ancien (`calques.json` / `facade.svg`) | Nouveau | Note |
|---|---|---|
| `tab-mixeur` | `pg-mix` | page MIXEUR |
| `tab-edition` | `pg-edit` | page ÉDITION |
| `tab-sequenceur` | **supprimé** | n'existe plus |
| `tab-pas-a-pas` | **supprimé** | n'existe plus |
| `tab-effets` | `pg-fx` | page EFFETS |
| `tab-reglages` | `pg-reg` | page RÉGLAGES |
| — | `pg-clav` | nouveau |
| — | `pg-learn` | nouveau |
| — | `mode-ab` | nouveau |
| — | `mode-shift` | nouveau |
| `btn-play` | `tr-play` | transport |
| `btn-wave` | `tr-wave` | transport |
| `btn-rec` | `tr-rec` | transport |
| `btn-undo` | `tr-undo` | transport |
| `t5-e` … `t8-r` | `strip-1-e` … `strip-4-e` | les 4 tranches sont génériques (A/B) |
| `fader-t5` … `fader-t8` | `fader-strip-1` … `fader-strip-4` | idem |
| `lcd-t5` … `lcd-t8` | `strip-1` … `strip-4` | idem |

Si vous conservez les noms `t5`…`t8` pour la banque B, prévoyez la bascule A→B dans le code. Le plus simple est le nommage générique `strip-1..4`.

### 5.2 Attributs et formules

- Touches : `data-state="on|off"`, `data-pressed` pour l'appui ; `data-group="page"` pour l'exclusivité des pages.
- Lumière : élément `(largeur+16) × (hauteur+16)` centré, `background: var(--tb-key-<id>)`, masque `lumiere-*` ; cœurs blancs par-dessus.
- Halo : carré `haloSize` centré, masque `halo-*`, `blend:screen`.
- Fader : `translate(x, top + (1 − v) × (bottom − top))` ; dans la nouvelle grille `top = 950`, `bottom = 1056`. L'app, elle, utilise `cap.top = 10 + (1 − v) × 106` dans la zone de 172 px (`ui-pistes.js:1216-1217`) : les deux formules coïncident.
- LCD : nom `T{n} {TB.NAMES[n]}` + mini-onde + niveau ; le tout dessiné par l'app.
- Groupes exclusifs : page, sélection de tranche, mode de matrice, mode de vue.
- Si la pile `calques.json` est réactivée, les états sont ceux de `calques.json:820-828` ; sinon, le code actuel pose déjà les états sur les vues `.fp-*` (`faceplate.css`, `ui-faceplate.js`).

### 5.3 Points de code à prévoir (hors livraison d'assets)

1. **Full bleed** : `ui-base.js:66-77` (`fit`) et `style.css:11-12` (`#app`) ; `matieres/skins.css:42-48` (fond). Voir §1.4.
2. **12 touches** : la barre du haut est déjà en 12 colonnes ; c'est la planche qui doit suivre. Les images `key()` doivent être adaptées aux cellules (§4.1).
3. **Écran** : le skin FACEPLATE remplace `.p4e` par `.fp-shell` ; la lunette 748×748 est le `.edit` existant. Ne pas revenir à `.fp-screen`.
4. **Ordre M/S/R/E** : les touches sont déjà `kM, kS, kR, kE` (`ui-pistes.js:1195`). La planche doit peindre cet ordre.
5. **Pile de calques** : `ui-faceplate.js:460-464` n'ajoute que `l-reflets` et `l-bord`. Pour la pile complète, ajouter les 12 couches et le binding d'états.
6. **Vérifier la casse** des fichiers : la CI est sous Linux (`outils/verifier.js:47-62`).
7. Après assets + CSS : `npm run verifier` (ou `node outils/verifier.js`), puis régénérer le fichier unique (`npm run unique` / `python3 outils/fichier-unique.py`).

---

## 6. Procédure de production et checklist

1. **Poser la grille** : artboard 820×1180, repères à (36,14), (36,90), (50,104), (62,116), (36,846).
2. **Dessiner la plaque** 916×1276 (48 px de débord) sans aucun contrôle ; fond opaque jusqu'aux bords.
3. **Dessiner la structure** sur la même planche 916×1276 : 12 capuchons **vierges** dans les cellules 56,833×64, lunette 748×748, vitre 720×720, 4 LCD 169×42, 4 faders 122×172, 16 touches 30×38 (ordre M/S/R/E), vis, marquages fixes. Fenêtres transparentes ou noires selon la pile.
4. **Dessiner les SVG** en `viewBox 0 0 820 1180` : masque 5 fenêtres, reflets/bord/vignette limités à la vitre, façade/lumières avec les ids du §5.1.
5. **Générer les lumières/halos** aux tailles du §3.4 ; 3× pour les lumières, 2× pour les halos.
6. **Mettre à jour `calques.json`** (viewBox 820×1180, bleed 48, plate/structure, 12 touches, 4 strips, faders top 950/bottom 1056, pile).
7. **Adapter les images 2D** de la barre du haut (option §4.1) et/ou masquer les libellés de l'app si la planche les bake.
8. **Intégrer** le full bleed (§1.4) et la pile de calques si elle est réactivée.
9. **Tester** :
   - 1024×1366, 810×1080, 744×1133, 820×1180 : **aucune barre noire** ; bords de plaque atteints ;
   - 12 touches visibles, aucune trace de SÉQUENCEUR/PAS À PAS ;
   - lunette et vitre aux bonnes places ; contenu 696×696 ;
   - 4 tranches, LCD 169×42, fader 122×172, touches 30×38 dans l'ordre M/S/R/E ;
   - banque A/B : les noms T1–T4 / T5–T8 changent sans texte résiduel dans la planche ;
   - aucun libellé en double (planche + app) ;
   - aucune image étirée (touches du haut) ;
   - `npm run verifier` vert ; fichier unique régénéré.

**Checklist d'acceptation (à cocher)**
- [ ] Grille 820×1180 et débord 48 respectés
- [ ] Racine `#app` plein viewport, `border-radius:0`, pas de `transform` de centrage sur la racine
- [ ] Plaque `cover` ; scène `contain` ; aucune touche rognée
- [ ] 12 touches du haut aux bonnes positions/ids
- [ ] Écran : 748×748 / 720×720 / 696×696
- [ ] 4 tranches : LCD 169×42, fader 122×172, touches 30×38, ordre M/S/R/E
- [ ] Aucun texte dynamique peint dans la planche
- [ ] `calques.json` v2 cohérent avec les fichiers livrés
- [ ] Assets : noms ASCII, casse exacte, 2× minimum, alpha propre
- [ ] `npm run verifier` + fichier unique

---

## 7. Pièges connus (à lire avant de dessiner)

1. **Dix contre douze.** L'ancienne planche a 10 touches ; le portrait en a 12 (A/B et SHIFT en plus, LEARN à la place de MORPHING). Ne pas réutiliser l'ancienne rangée.
2. **Trois écrans.** `.fp-screen` 686×666 (legacy), `calques.json` 686×666 à (82,161), `.edit` 748×748 (réel). Dessiner sur le réel : 748/720/696.
3. **Deux canevas.** 848×1264 est **étiré** en 820×1180 par `background-size:100% 100%` ; l'ancien écran, à l'échelle, ne coïncide pas avec le nouveau (150,3 / 621,7 contre 90 / 748). Ne pas convertir à l'aveugle.
4. **Ordre M/S/R/E.** L'ancienne planche peint E/M/S/R ; l'app empile M/S/R/E. Choisir l'ordre de l'app, ou changer `PAGES.ROWS` et `ui-pistes.js`.
5. **Textes en double.** L'ancienne planche bake les noms de pages et T5–T8 ; l'app les réécrit. La nouvelle planche doit rester vierge sur ces zones.
6. **Images de touches portrait.** `key()` réserve `w+20` × `h+20` : les images 74×40 ne tiennent pas dans une cellule 56,8×64. Fournir un jeu portrait 76,8×84 ou adapter l'appel.
7. **Pile incomplète.** `calques.json` décrit 12 couches, seules 3 sont branchées (fond + reflets + bord). Ne pas croire que `facade.svg` ou `ecran.svg` sont déjà utilisés.
8. **Poids.** Le fichier unique inline les images en base64 (+33 %) ; préférer WebP, limiter les overlays CRT à 720×720, éviter les PNG 1696×2528 inutiles.
9. **Cibles tactiles.** Les touches M/S/R/E de 30×38 sont sous le seuil habituel de 44 px : agrandir la zone tactile invisible (padding) sans changer le dessin.
10. **Paysage.** Toute retouche de `#app`, de `fit()` ou de `.edit` doit être conditionnée à `html.p4` / `html.sk-faceplate` pour ne pas casser le paysage 1180×820.

---

## Annexe A — Formules utiles

```
Grille haut :  l_cell = (748 - 11*6) / 12 = 56,8333
               x_k = 36 + k * 62,8333      (k = 0..11)

Tranches :     x_k = 36 + 187*k             (k = 0..3)
               LCD   = (45 + 187k, 860, 169, 42)
               fader = (45 + 187k, 940, 122, 172)
               touches = (137 + 187k, 944 + 42m, 30, 38)  (m = 0..3 : M,S,R,E)
               fader cap top = 950 + (1 - v) * 106

Conversion 848 → 820 :
               sx = 820 / 848 = 0,966981
               sy = 1180 / 1264 = 0,933544
               x' = x * sx ; y' = y * sy ; l' = l * sx ; h' = h * sy

Plein écran :
               s_plate = max(vw / 820, vh / 1180)   // cover
               s_stage = min(vw / 820, vh / 1180)   // contain
               plaque = 916 × 1276 (scène + 48 px de débord)
```

## Annexe B — Planche 848×1264, ce qu'il faut retirer

- Libellés de pages : MIXEUR, ÉDITION, **SÉQUENCEUR**, **PAS À PAS**, EFFETS, RÉGLAGES.
- Libellés de tranches : **T5 VOIX**, **T6 FM**, **T7 ANIMAUX**, **T8 NAPPES**.
- Lettres des petites touches peintes dans l'ordre E/M/S/R (remplacées par l'ordre M/S/R/E de l'app).
- Textes/valeurs des LCD et du moniteur (déjà dessinés par l'app).
- Cadre extérieur arrondi et marges de la planche (le plein écran veut des bords pleins).

## Annexe C — Références rapides

- Manifeste : `skins/faceplate/calques.json`
- Planche actuelle : `skins/faceplate/base-hardware.png` (848×1264)
- Masque : `skins/faceplate/svg/verre-masque.svg`
- Lumières : `skins/faceplate/svg/facade.svg`
- Écran : `skins/faceplate/svg/ecran.svg`
- Skin : `matieres/skins.css:42-78`
- Vues : `faceplate.css`, `ui-faceplate.js`
- Barre du haut : `ui-base.js:225-333`, `style.css:922-947`
- Tranches : `ui-pistes.js:1187-1229`, `style.css:1112-1117`
- Portrait : `ui-quatre.js:41`
- Plein écran : `ui-base.js:66-77`, `style.css:11-12`, `matieres/skins.css:42-48`
- Pages : `pages.js:7` et `pages.js:33`

---

*Fin du plan. Le plan graphique coté se trouve dans `skins/faceplate/plan-faceplate.svg`.*
