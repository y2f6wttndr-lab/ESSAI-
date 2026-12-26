# MIXEUR CONSOLE — EQ BASS / AIGU et filtre bipolaire

Écran **EFFETS › MOTEUR › MIXEUR CONSOLE** (le tilt master et le filtre de l’étage console).

## Ce qui a été corrigé

- **EQ BASS / AIGU** : le potard de `interface/ui-effets.js` traçait toujours son arc depuis zéro, jamais depuis le centre. À `tone = 0,5` (NEUTRE), l’arc était donc rempli à moitié. Il part maintenant de 0,5 : à gauche **BASS**, à droite **AIGU**.
  - `interface/ui-reseau.js` marque `mx:tone` avec `bip: true`.
  - `interface/ui-effets.js` trace `arcPath(bip ? 0.5 : 0, x)` si `m.bip` ou si la plage est `min < 0 < max`.
  - **Tilt passif, sans boost de niveau** (`sources/worklet/12-mixeur.js`) : la loi `g = 12·tanh(0,5·x)/tanh(0,5)` reste la même, mais on ne fait plus que **baisser la bande opposée**. Vers **AIGU** (`g > 0`), seul le plateau grave est appliqué à `−g` (le grave baisse, l’aigu reste à 0 dB) ; vers **BASS** (`g < 0`), seul le plateau aigu est appliqué à `g` (l’aigu baisse, le grave reste à 0 dB). Aucune bande n’est amplifiée : le niveau global ne monte jamais au-dessus du neutre. Les libellés `BASS +x dB` / `AIGU +x dB` restent l’écart de basculement affiché.
- **FILTRE** : il est désormais **bipolaire, comme le FILTER STRAWBERRY** :
  - **0,5 = NEUTRE** (zone morte ±0,04 autour du centre) ;
  - **à gauche** (0..0,5) : **passe-bas** 20 kHz → 400 Hz, le grave reste ;
  - **à droite** (0,5..1) : **passe-haut** 30 Hz → 18 kHz, l’aigu reste ;
  - même loi que le FILTER STRAWBERRY : `30·600^x` en passe-haut, `20000·(400/20000)^x` en passe-bas, Q 0,6 puis 0,9 → 3,0, 24 dB/oct en deux SVF, sortie filtrée par `sc()`, mélange progressif `min(1, m·25)`.
  - UI : le filtre est marqué `bip: true` ; son arc part du centre dans les deux sens (`PB …` / `PH …` / `NEUTRE`).

## État et migration

- Le kit stocke `S.kit.mixeur = { tone, flt }` : `tone` 0..1 (0,5 = plat), `flt` 0..1 (0,5 = neutre). `mxDef` vaut `{ tone: .5, flt: .5 }`.
- `fixMixeur` migre les essais précédents :
  - `hpf` (essai passe-haut linéaire 0..1) → côté aigu : `0,52 + 0,48·hpf` ;
  - `hp = 1` (ancien HP 150 Hz) → position `0,52 + 0,48·ln(5)/ln(600) ≈ 0,641`, soit la même coupure à 150 Hz ;
  - `hp = 0` ou absence → 0,5 (neutre).
- `sources/moteur/04-contexte-audio.js` envoie `{ tone, flt }` au nœud mixeur ; `sources/moteur-audio/14a-traitements-mixeur.js` accepte le paramètre `flt` (0..1) et le transmet au processeur, `sources/moteur-audio/26-plan-standard.js` initialise `{ tone: .5, flt: .5 }`.

## Vérification

- `outils/tester-mixeur.js` (suite « mixeur console (EQ · filtre) ») charge le vrai `tb-mix` et le vrai `TBPfx` dans un contexte VM :
  - centre strictement neutre pour l’EQ ; tilt passif : aucun boost (> 0,05 dB) sur 60 Hz, 440 Hz, 5 kHz, 10 kHz et sur un mix riche, pour toutes les positions de 0 à 1 ; à fond, BASS ne baisse que l’aigu (−11,9 dB à 8 kHz, grave à 0 dB) et AIGU ne baisse que le grave (−11,9 dB à 60 Hz, aigu à 0 dB) ; profondeur symétrique et progressive autour du centre ;
  - filtre : neutre exact au centre, zone morte ±0,04, passe-bas à gauche (0,25 → 400 Hz..), passe-haut à droite (0,75 → 3,6 kHz..), **réponse comparée au FILTER STRAWBERRY à 0,1 dB près** aux positions 0 / 0,25 / 0,5 / 0,75 / 1 et à 60 Hz, 735 Hz et 5 kHz ;
  - marqueurs UI `bip` et marqueur `flt` contrôlés.
- Contrôle Chrome headless de l’écran réel : arcs vides au centre, arc à gauche en BASS, arc à droite en AIGU, filtre PB à gauche / NEUTRE au centre / PH à droite.
- Démonstration interactive autonome : `apercu-mixeur-console.html` à la racine.
