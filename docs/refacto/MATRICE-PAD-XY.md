# Matrice — mode PAD XY

La matrice 8×8 de l’écran PISTES a un **9e mode, PAD XY**, après SMART KEY. Il transforme la grille en grand pad tactile continu façon Kaoss, sur le même principe que le pad XY qui remplace les molettes (bouton `XY`).

## Comportement

- **Axes** : X et Y pilotent les deux mêmes réglages que le pad XY de l’écran (`ST.xyA`, `knobs[…].._id`, fonction `xyId`). Aucun nouveau réglage n’est inventé.
- **Geste** : toucher / glisser dans la matrice règle X (horizontal) et Y (vertical, 1 en haut). Le relâcher remet les valeurs d’avant, **sauf si HOLD est allumé** — comme le pad XY existant. La traînée et le halo sont partagés avec le pad XY.
- **Coins tactiles** (dessinés dans la matrice) :
  - en haut à gauche, l’étiquette **X** : toucher fait passer l’axe X au réglage suivant de la page ;
  - en bas à gauche, **Y** : idem pour l’axe Y ;
  - en haut à droite, **HOLD** : allume / coupe le maintien.
- Le bouton d’étiquette de la matrice (à droite du titre de mode) affiche `HOLD ON/OFF` en PAD XY et bascule HOLD au toucher.
- Le mode est mémorisé avec `ST.edGrid` (sauvegarde de l’interface comme les autres modes) ; aucune nouvelle clé de stockage.
- **Mode 4 PISTES** : la rangée de modes passe à 9 boutons (`PAD XY` en dernier). La 9e tuile est masquée sur les pages CLAVIER, RÉGLAGES, EFFETS et SHIFT, où la rangée sert à autre chose (la grille revient alors à 8 colonnes).
- `matmode:8` est disponible pour le MIDI / le learn comme les autres modes (`CTRL.ext('matmode')`).
- Sur une page sans deux réglages valides, le pad affiche `AUCUN AXE SUR CETTE PAGE` et ne pilote rien.

## Vérification

- `outils/tester-padxy.js` (suite « matrice PAD XY ») : 9e mode et sa couleur, état et gestes (`matXYDown`, `matXYMove`, `matXYUp`), coins X / Y / HOLD, retour des valeurs, 9e tuile du mode 4 PISTES et CSS associé.
- Contrôle Chrome headless : `matmode:8` → `ST.edGrid = 8`, titre `PAD XY` ; glissement x = 0,25 / y = 0,75 règle les deux cibles (puis 0,8 / 0,2), le relâcher sans HOLD restaure les valeurs d'origine, HOLD les conserve ; `?p4=oui` montre 9 boutons dont PAD XY actif.

## Côté Pi — module indépendant (remplace le transport)

Le pupitre tactile du Pi (`/home/azerty/pupitre_tambour.py`, Raspberry Pi `192.168.1.175`) a son propre module **PAD XY indépendant**, sur un tiers différent de la matrice. Il remplace le module TRANSPORT dans les dispositions par défaut :

- onglet `MIXEUR` : `[matrice, mixeur, padxy]` ; onglet `PUPITRE` : `[padxy, matrice, pistes]` ;
- TRANSPORT reste disponible dans le menu `MODULE` de n'importe quel tiers.

Le pad (carré 552 × 552, même gabarit que la grille) affiche sa traînée, son réticule et ses valeurs :

- **X = FILTRE** (`fx.flt`, 0,5 = neutre) et **Y = RÉSO** (`fx.res`) de la **piste choisie** (`T1`–`T8`) ; la résonance est bipolaire autour du centre : zéro au centre, elle monte dans la moitié haute ;
- toucher / glisser règle les deux ; **le relâcher ramène toujours le pad au centre 0,5 / 0,5 = neutre** (filtre neutre, réso à zéro) ; plus de HOLD (bouton supprimé), plus de retour aux valeurs d'avant ;
- le pied du pad indique `AUCUN iPAD EN LIGNE` s'il n'y a plus d'iPad détecté.

Les deux contrôles du MIXEUR sont maintenant réellement **assignés aux iPad** :

- chaque fader `VOLUME` envoie `fx:mst.vol` (VOL. SORTIE de l'iPad) à sa tranche ; le mélangeur volume × gain de croisement est recalculé et renvoyé à chaque geste ;
- le `CROSSFADER` A ↔ B agit sur le **gain de croisement** des groupes : centre = les deux groupes à fond (neutre), à gauche A pleine et B coupée, à droite l'inverse (`gain = clamp(2·x)` pour B, `clamp(2·(1−x))` pour A) ;
- le changement de groupe A/B d'une tranche recalcule son envoi ; les volumes/crossfader sont aussi ré-envoyés à la (re)connexion des iPad (`envoyer_init_ipads`).

Déployé et vérifié le 26/12 sur le Pi : sauvegardes `pupitre_tambour.py.avant-pad-xy-miroir` et `pupitre_tambour.py.avant-centre-mixeur`, service `tambour-pupitre.service` actif, capture framebuffer contrôlée (les trois tiers sont matrice, mixeur, PAD XY, réticule au centre, étiquettes `NEUTRE`). Test hors service `/tmp/test_padxy_module.py` : disposition par défaut, appui/glissement, retour automatique au centre, cibles `fx:mst.vol` pour le volume et le crossfader A/B (dont changement de groupe), chemin réel des événements tactiles (`appliquer_slots` → `appui` / `glisser` / relâcher).

## Côté Pi — sélecteur iPad A–D et miroir SONG

Au-dessus de la matrice (dans son en-tête) : les quatre boutons **A B C D** (instances iPad ; allumées quand l'iPad est en ligne) et le bouton **SONG**, première fonction de la matrice en miroir.

- un appui sur **A–D** change l'instance TAMBOUR choisie ; un appui sur **SONG** bascule la matrice entre la grille de pas (MOTIF) et la carte des 64 séquences de l'iPad choisi ;
- la lettre suit le **nom** de l'iPad, pas son rang du moment : l'affectation est mémorisée dans `.tambour_pupitre.json` (`pupitres`, `ipadsel`), de sorte qu'une annonce RTP qui disparaît/réapparaît (Drumcomputer 2) ne change pas l'iPad visé. Au déploiement : A = iPad, B = iPad (2), C = Drumcomputer 2, D = libre ;
- une case **pleine** est allumée, la **séquence courante** est encadrée en blanc, la **séquence en attente** (changement à la mesure) en ambre ; le pied affiche `SONG · iPAD A : <nom> · n/64 · APPUI = CHARGER` ;
- toucher une case pleine envoie `seqslot:<k>` en NRPN à l'instance choisie uniquement (les cases vides ne sont pas cliquables) ;
- en SONG, le miroir est relu toutes les 1,5 s et à chaque changement de séquence ; il reste « MIROIR EN ATTENTE… » tant que l'iPad n'a pas renvoyé sa carte.

Protocole de retour (web, `interface/ui-reseau.js`) : le Pi envoie `miroir:songs` (nouvelle cible `CTRL.ext('miroir')`), inconnue des anciennes versions web qui l'ignorent sans bruit ; `dumpSongs()` répond `songmap:0..5` — six morceaux de 12 bits, valeur `(morceau + 1) / 16384` pour transmettre zéro malgré le plancher de `send()` — plus `songcur` et `songpend` (`(slot + 1) / 64`, `false` = aucun). Le Pi rouvre une entrée mido `rtpmidid:<iPAD>` par iPad et décode les NRPN canal 15 par source ; seules les réponses de l'iPad choisi sont retenues. Une seule demande est faite tant qu'aucune carte n'est reçue (pas de rafale sur un iPad non mis à jour) ; une fois la carte connue, elle est relue toutes les 1,5 s. **L'iPad doit charger la version web mise à jour** (le build `tambour-batterie.html` l'inclut) pour connaître `miroir:songs` ; sinon le pied reste sur `MIROIR EN ATTENTE…`. Le code du pupitre est `pupitre_tambour.py` sur le Pi, sauvegarde `.avant-song-miroir-livre` ; suite `outils/tester-miroir-song.js`.
