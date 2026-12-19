# PROTOPORTRAIT — TAMBOUR BATTERIE (portrait, rotation automatique)

Copie de travail « portrait » de TAMBOUR BATTERIE, prête pour fabriquer une **IPA non signée**.
L'app suit l'iPad : debout elle montre le mode **4 PISTES** (820 × 1180), tournée la façade **paysage** complète
(1180 × 820). Le sens n'est plus verrouillé.

## Contenu

- l'application modulaire : `index.html`, `interface/`, `moteur/`, `fonts/`, `midi-ios.js`, `audiotester.html` ;
- Capacitor : `package.json`, `capacitor.config.json` ;
- le **module natif** `plugins/tambour-natif` (Capacitor 8, SPM) : Ableton Link (LinkKit), MIDI réseau
  (CoreMIDI), platine USB / timecode, Mixfader, réglage du tampon audio, écran allumé, manettes (GameController) ;
  - `LinkKit.xcframework` (10,9 Mo) et `MixfaderSDK_iOS.framework` (2,4 Mo) sont à la racine du dépôt : `scripts/build-ipa.sh`
    les prépare (carte de module pour LinkKit, `.xcframework` arm64 pour Mixfader) avant `npm install` ;
  - les plugins officiels `@capacitor/filesystem` (dossier TAMBOUR dans l'app Fichiers) et
    `@eugabrielsilva/capacitor-midi-device` (Web MIDI sur iPad, pont de `midi-ios.js`) ;
- la fabrication de l'IPA : `scripts/build-ipa.sh`, `outils/verifier.js`, `.github/workflows/ipa.yml` ;
- les réglages « rotation » :
  - le mode **4 PISTES** suit l'iPad (`interface/controle.js`, `p4mode: 'auto'`) : portrait debout, paysage tourné ;
  - `interface/ui-rotation.js` regroupe la rafale d'événements d'iOS, applique le changement et garde la page à l'écran
    (CLAVIER, RÉGLAGES et EFFETS se montrent dans l'écran 4 PISTES en portrait, dans leur écran paysage une fois tourné) ;
  - `scripts/build-ipa.sh` déclare le portrait **et les deux paysages** dans `Info.plist` (iPhone et iPad),
    en gardant le plein écran ;
  - une installation d'avant (réglage `p4mode: 'oui'`) repasse en AUTO **une seule fois** (`tambour5.rotation.v1`) ;
  - `RÉGLAGES › APPARENCE › MODE 4 PISTES` : AUTO (défaut), TOUJOURS (portrait même à plat), JAMAIS (toujours paysage).

## Compiler l'IPA

### Par GitHub Actions (recommandé, sans Mac)

1. pousser ce dossier dans un dépôt GitHub (branche `main`) ;
2. onglet **Actions** → **IPA — TAMBOUR BATTERIE** → **Run workflow** ;
3. télécharger l'artefact `TAMBOUR-BATTERIE-<version>-<build>` (IPA non signée, conservée 30 jours).

### Sur un Mac

```bash
npm install
bash scripts/build-ipa.sh
# sortie : out/TAMBOUR-BATTERIE.ipa, out/SHA256SUMS, out/version.txt
```

Prérequis : macOS, Xcode 26+, Node 22+.

L'IPA n'est pas signée : la resigner avec **Sideloadly**, **AltStore** ou **TrollStore** avant installation.

## Vérifier avant de compiler

```bash
node outils/verifier.js
```

Attendu : `✓ app complète — 86 références HTML, 64 assets CSS, 67 scripts JS valides, 25 images utilisées.`

Le vérificateur contrôle aussi que `index.html` charge bien `interface/ui-rotation.js`, que
`scripts/build-ipa.sh` déclare le portrait **et** les deux paysages, et que le module natif est complet
(`plugins/tambour-natif`, `LinkKit.xcframework`, `MixfaderSDK_iOS.framework`) : sans ces fichiers, `npx cap sync`
ou `xcodebuild` échouerait.

## Module natif (IPA)

- `LinkKit.xcframework` (Ableton Link) et `MixfaderSDK_iOS.framework` (Djit, Apache 2.0) sont des binaires :
  ils doivent être présents à la racine du dépôt, à côté de `package.json`.
- `scripts/build-ipa.sh` copie LinkKit dans le paquet avec sa carte de module (`module LinkKit { … }`) et fabrique
  `MixfaderSDK_iOS.xcframework` (arm64) à partir du `.framework`, **avant** `npm install` : le paquet npm du module
  contient ainsi les deux binaires.
- Les clés `Info.plist` nécessaires (Bluetooth, réseau local/Bonjour, micro, fichiers, son en arrière-plan, Link)
  sont posées par le script avec `plutil`.

## Version HTML unique

`tambour-batterie.html` (6,5 Mo) est la même application en **un seul fichier** (CSS, scripts et images inclus), qui
suit elle aussi l'iPad (portrait debout, paysage tourné). Elle s'ouvre directement dans Safari ou dans l'app Fichiers,
sans serveur ; elle sert aussi de secours si l'IPA n'est pas prête. L'IPA compile `index.html` (version modulaire).
