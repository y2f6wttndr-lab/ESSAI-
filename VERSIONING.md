# TAMBOUR BATTERIE — Versioning et journal de correction

Dernière mise à jour : **2026-12-23** (Indian/Mauritius)

- Dépôt : <https://github.com/y2f6wttndr-lab/PROTOPORTRAIT>
- CI GitHub Actions : <https://github.com/y2f6wttndr-lab/PROTOPORTRAIT/actions>
- Workflow : **IPA — TAMBOUR BATTERIE** (`.github/workflows/ipa.yml`)
- Artefact : `TAMBOUR-BATTERIE-<version>-<run_number>` (conservé 30 jours)
- L’IPA n’est **pas signée** : la resigner avec Sideloadly, AltStore ou TrollStore avant installation.

Ce fichier sert de **référence de régression** : il décrit l’état d’avant le build 32,
les correctifs 33 (keypad), 34 (DJ) et micro (§12), comment les tester et comment
revenir en arrière sans chercher dans l’historique.

---

## 1. Repères de version

| Build | Date locale | Source | État | Micro lavalier |
|---|---|---|---|---|
| **31** | 2026-12-11 20:20 (run) / 20:42 (artefact) | run [31](https://github.com/y2f6wttndr-lab/PROTOPORTRAIT/actions/runs/48823858960), commit `471de970fb8216cf4639d8b61e8a84a696bbcc94` | **référence avant build 32** · succès | la sélection s’affiche, puis l’audio/route revient au micro de l’iPad |
| **32** | 2026-12-11 21:20 | run [33](https://github.com/y2f6wttndr-lab/PROTOPORTRAIT/actions/runs/48835089048), commit `5e2ca61a9b49305a17bb11f1dee42479545b9f9c` (« 16TH ») | **build 32 = run 33**, succès · artefact `TAMBOUR-BATTERIE-1.0-33` | **OK** (test utilisateur) ; entrée un peu forte → atténuation ajoutée depuis |
| **33** (pad) | 2026-12-11 21:45 (code) | arbre de travail, non poussé | keypad natif `GCKeyboard` + profil clavier F13–F24 | à pousser / compiler (run 34) |
| **34** (DJ + micro) | 2026-12-13 16:45 (code) | arbre de travail, non poussé | module DJ (§11) + **repli sur le micro de l’iPad quand le lavalier est débranché** (§12) | vérifié ici ; **à pousser / compiler** |

### Numérotation à ne pas confondre

- Le **build 32** du projet correspond au **run GitHub Actions 33** : le run 32
  (push « 16TH ») a été annulé par le run 33 (déclenchement manuel du même
  commit, politique `cancel-in-progress`).
- L’artefact téléchargeable s’appelle donc **`TAMBOUR-BATTERIE-1.0-33`**, pas
  `…-32`.
- Le **build 31** est le run 31, artefact **`TAMBOUR-BATTERIE-1.0-31`**.

### État CI au moment de la rédaction

| Run | Date UTC | Commit | Statut | Artefact |
|---|---|---|---|---|
| 31 | 2026-12-11 16:20 | `471de970` | **succès** | `TAMBOUR-BATTERIE-1.0-31` |
| 32 | 2026-12-11 17:20 | `5e2ca61a` | annulé (remplacé par le 33) | — |
| 33 | 2026-12-11 17:20 | `5e2ca61a` | **succès** (21:22 locale) | `TAMBOUR-BATTERIE-1.0-33` |

> Le run 33 est le build 32 : il contient `micStart` / `micStop` natifs.
> Si le comportement du micro n’est pas encore bon, utiliser le §5 avant de
> pousser un nouveau build.

---

## 2. Situation avant le build 32 (état de référence)

### 2.1 Symptôme observé

- Le dongle **« Microphone Lavalier Sans Fil »** est reconnu par iPadOS et utilisé
  **par défaut dans Dictaphone / Voice Memos**.
- Dans TAMBOUR, on peut le choisir dans **SAMPLER → FREDONNE → MICRO**.
- La sélection semble marcher, puis l’entrée revient systématiquement sur
  **« micro de l’iPad »**.
- Le build 31 contenait déjà le verrou natif (`entreeChoisie` / `entreeEtat`) et la
  persistance du choix (`ST.fre`), mais **la capture restait faite par WebKit**
  (`getUserMedia`) : le verrou changeait la route, pas le flux réellement capturé.

### 2.2 Ce que faisait le build 31

| Élément | État dans le build 31 |
|---|---|
| Choix de l’entrée dans l’UI | oui, avec `entreeSuivante`, liste rafraîchie, `ST.fre` sauvegardé |
| Verrou natif de route | oui : `entreeChoisie`, `entreeEtat`, réaffirmation sur route/catégorie |
| Capture audio FREDONNE | **WebKit `getUserMedia` + worklet `tb-rec`** |
| Pourquoi ça revient au micro iPad | bug WebKit **211192** : WebKit énumère/labellise le bon micro mais capture souvent le micro interne |
| Filet DJ | `sessFix` / `djSess` neutralisés pendant une prise FREDONNE |
| Keypad K16-N3 | erreur **« HID indisponible »** attendue sur iPad (WebHID absent) — sujet séparé |

### 2.3 Fichiers de référence du build 31

- `interface/ui-fredonne.js` — choix de l’entrée, verrou natif, `sessFix`, etc.
- `plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift`
  — `entreeChoisie`, `entreeEtat`, `applyRoute`, mais **pas** `micStart` / `micStop`.
- `interface/controle.js` — `ST.fre` dans `saveUI` / `loadUI`.
- `interface/ui-base.js` — `sessFix` ignore la prise FREDONNE.
- `moteur/moteur.js` — `djSess` ignore la prise FREDONNE.
- `tambour-batterie.html` — version mono-fichier régénérée (non utilisée par l’IPA).

### 2.4 Ce qui n’est pas un bug du build 31

- **HID indisponible / keypad** : `navigator.hid` n’existe pas dans Safari/WKWebView.
  Le K16-N3 envoie des usages HID bruts, pas du MIDI. Le miroir est prévu pour
  Chrome / Edge / Brave sur PC (`interface/pad-k16.js`). Sur iPad, il faudrait un
  pont natif ou un remappage MIDI : ce n’est **pas** le micro lavalier.
- Le dongle est bien vu par iOS (Voice Memos le prouve) ; le problème est dans la
  capture WebKit de TAMBOUR, pas dans le pilote du dongle.

### 2.5 Keypad K16-N3 sur iPad — trois voies possibles

L’erreur **HID indisponible** est normale sur iPad : `navigator.hid` n’existe pas
dans Safari/WKWebView. Le K16-N3 envoie des usages HID bruts (vendor `0x36AE`,
product `0x2475`), pas du MIDI. Trois solutions, de la plus simple à la plus
lourde :

1. **Remapper le K16-N3 en MIDI** (si le firmware / l’outil SDTech le permet) :
   il devient un contrôleur MIDI class-compliant, lisible par CoreMIDI et Web
   MIDI sur iPad. C’est la voie la plus propre et la plus utile pour TAMBOUR.
2. **Passer par un PC/Mac** : le keypad reste branché au PC (Chrome/Edge/Brave,
   `pad-k16.js`), et le PC envoie les gestes en **MIDI réseau** vers l’iPad.
   L’app a déjà le MIDI réseau et Ableton Link ; c’est la solution immédiate
   sans modifier l’iPad.
3. **Pont HID natif iOS** : écrire un plugin Capacitor qui lit le HID et le
   traduit en MIDI/notes. C’est faisable mais lourd (API HID iOS restrictive,
   entitlement/entretien), à réserver si les voies 1 et 2 sont impossibles.

**Voie retenue pour le build 33** : le profil clavier (option 1), lu par
`GCKeyboard` dans le module natif — voir §3.6. Ce n’est pas du MIDI : le pad
devient un clavier HID standard, et TAMBOUR fabrique les notes.

Cette erreur **n’est pas** une régression du build 32 et **ne concerne pas** le
micro lavalier.

---

## 3. Build 32 — ce qui change

### 3.1 Objectif

Ne plus dépendre de `getUserMedia` pour la **prise FREDONNE** : enregistrer la
prise **en natif** sur le port verrouillé, puis la renvoyer à la page pour
l’analyse habituelle (notes, batterie, calibrage, export).

### 3.2 Flux de la prise native

1. La page choisit l’entrée (AUTO ou dongle) et appelle `entreeChoisie`
   **avant** le décompte pour verrouiller `AVAudioSession.preferredInput`.
2. Le décompte (4 temps) est joué par Web Audio ; **aucune capture WebKit** n’est
   ouverte pour la prise.
3. À `t0`, `micStart` démarre un `AVAudioRecorder` **24 kHz mono 16 bits** sur le
   port verrouillé.
4. `micNiveau` alimente le vumètre (niveau + crête) pendant la prise.
5. À la fin (ou sur ARRÊTER), `micStop` renvoie le WAV en **base64** ; la page le
   décode avec `AudioContext.decodeAudioData`, puis appelle `fin(L, sr)` :
   normalisation, analyse, calibrage, `memo()` / undo, etc.
6. `entreeChoisie({ on:false })` et `session(false)` rendent la session en lecture.

### 3.3 Fichiers modifiés pour le build 32

| Fichier | Modification | Risque |
|---|---|---|
| `plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift` | `micStart`, `micStop`, `micNiveau`, `nouvelEnregistreur`, `estExterne`, garde `micStart`, `import AudioToolbox` | compilation Swift, réglages `AVAudioRecorder`, permission micro |
| `interface/ui-fredonne.js` | `natifRec`, `enregistrerNatif`, `finaliserNatif`, `arreterTestNatif`, `tester` natif, branche `enregistrer`, `arreter`, `enDirect`, `vuActif`, `M.preparation`, `FREDONNE.actif` | timing du décompte, base64, fallback WebKit |
| `tambour-batterie.html` | régénéré (mono-fichier) | ignoré par l’IPA ; **sans module natif** |
| `VERSIONING.md` | ce document | aucun |

**Non modifiés par le build 32** : `capacitor.config.json`, `Info.plist` généré par
`scripts/build-ipa.sh`, `controle.js` (déjà dans le build 31), `ui-base.js`,
`moteur.js`, MIDI, DJ, keypad.

### 3.4 API native ajoutée

| Méthode / événement | Rôle |
|---|---|
| `micStart({ nom, auto, sec, sr })` | verrouille la route, vérifie `micRouteOk`, démarre `AVAudioRecorder`, renvoie `{ ok, sr, sec }` |
| `micStop({ garder })` | arrête, lit le WAV en base64 (ou supprime si `garder:false`), renvoie `{ ok, data }` |
| `micNiveau` (événement) | `{ niveau, crete }` toutes les 100 ms pendant la prise/test |
| `entreeChoisie` / `entreeEtat` | **déjà dans le build 31** : choix et lecture de la route réelle |

### 3.5 Repli automatique

- Si `Capacitor.Plugins.TambourNatif.micStart` est absent (ancienne IPA ou HTML
  dans Safari), `natifRec()` est faux : la page reprend le chemin WebKit existant.
- `TESTER` utilise le natif si disponible ; sinon `ouvrirMicro` WebKit.
- Le code WebKit reste donc intact pour PC et pour les anciennes IPA.

### 3.6 Build 33 (projet) — keypad natif et niveau micro

Le keypad K16-N3 ne peut pas être lu par WebHID sur iPad. La solution retenue est
de le faire passer en **clavier HID standard** et de le lire avec `GCKeyboard` :

1. **Profil clavier dans le pad** : les 16 touches sont remappées en
   `F13–F24` + `PrintScreen / ScrollLock / Pause / Insert` (page HID 0x07) par
   [`outils/k16n3/remap_f13.ps1`](outils/k16n3/remap_f13.ps1). Le profil est
   persistant dans le pad. `-Restore` remet le profil consumer `0x0C10–0x0C1F`
   utilisé par WebHID sur PC.
2. **Lecture native** : `TambourNatifPlugin` observe `GCKeyboard.coalesced` et
   envoie l’événement `clavierNatif` (`{ code, pressed }`) à la page. Cela évite
   le bug WebKit 149054 (les `keydown` d’un clavier externe ne sont pas toujours
   transmis à WKWebView).
3. **Page** : `interface/entrees.js` déclare l’appareil `KEYPAD K16-N3 (NATIF)` et
   mappe les codes HID sur les notes **52–67** (F13–F24 puis les 4 touches).
   Sur PC, le même profil est lu en `keydown` (`CLAVIER USB`), donc le pad reste
   utilisable dans Chrome/Edge/Brave.
4. **Niveau micro** : `finaliserNatif` atténue automatiquement les prises dont la
   crête dépasse 0,9 (gain ramené à 0,8) — le dongle lavalier entrait un peu fort.

> Le build 33 n’est pas encore compilé. Il faut d’abord exécuter le remap sur le
> PC, puis pousser les sources et laisser Actions faire le run 34.

---

## 4. Validation

### 4.1 Automatique (faite ici, Windows)

```bash
node --check interface/ui-fredonne.js
node outils/verifier.js
python outils/fichier-unique.py
```

Attendu :

- `node --check` : aucune erreur ;
- vérificateur : `✓ app complète — 87 références HTML, 65 assets CSS, 68 scripts JS valides, 25 images utilisées.` ;
- `tambour-batterie.html` régénéré (~6,9 Mo).

**Non fait ici** : compilation Swift (Windows, pas de Xcode). Le build Actions doit
être vert avant de conclure.

### 4.2 Sur iPad — checklist d’acceptation

| # | Test | Attendu |
|---|---|---|
| 1 | Installer l’IPA du run **33** (build 32, artefact `TAMBOUR-BATTERIE-1.0-33`) | version/build visibles dans l’IPA |
| 2 | FREDONNE → MICRO → choisir « Microphone Lavalier Sans Fil » | l’entrée affichée reste le dongle |
| 3 | **TESTER** : parler dans le lavalier, puis dans l’iPad | le vumètre réagit au lavalier, pas (ou très peu) à l’iPad |
| 4 | **ENREGISTRER** 2 mesures en parlant dans le lavalier, iPad couvert | la prise contient la voix du lavalier |
| 5 | Rejouer la prise (ÉCOUTER) | on entend le lavalier |
| 6 | Refaire 3 prises, changer d’écran, revenir | l’entrée ne revient pas au micro iPad |
| 7 | Passer en arrière-plan puis revenir pendant une prise | la prise va au bout / se termine proprement |
| 8 | DJ / vinyle, lecture TAMBOUR normale | pas de régression de session |
| 9 | Keypad K16-N3 | build 32 : erreur HID attendue ; build 33 : voir §4.3 |

### 4.3 Keypad K16-N3 — checklist build 33

1. Sur le PC, pad branché et SDTech Options fermé :
   `powershell -File .\outils\k16n3\remap_f13.ps1` (sauvegarder avant avec
   `k16n3_lab\make_backup.ps1`).
2. Dans Chrome/Edge/Brave, ouvrir TAMBOUR : les 16 touches doivent produire les
   notes **52–67** sur l’appareil `CLAVIER USB` (vérifier dans RÉGLAGES › MIDI).
3. Installer l’IPA du run **34** (build 33) puis brancher le pad sur l’iPad
   (adaptateur Lightning/USB-C selon le modèle).
4. Dans TAMBOUR, les 16 touches doivent produire les mêmes notes sur l’appareil
   **`KEYPAD K16-N3 (NATIF)`** (événement `clavierNatif`).
5. Si seules 12 touches répondent : les 4 dernières (PrintScreen/ScrollLock/
   Pause/Insert) ne sont pas remontées par `GCKeyboard` ; le signaler pour
   choisir un autre jeu de 4 usages.
6. `-Restore` remet le profil consumer WebHID pour le PC :
   `powershell -File .\outils\k16n3\remap_f13.ps1 -Restore`.

### 4.4 Critère d’acceptation principal

> avec le dongle choisi, **le signal enregistré et le vumètre** viennent du dongle,
> même si Voice Memos est fermé et même après un aller-retour dans l’app.

---

## 5. En cas de bug — arbre de décision

### 5.1 Le build Actions échoue

1. Lire l’erreur `xcodebuild` (onglet **Compiler l’IPA**).
2. Les points sensibles du build 32 sont dans
   `TambourNatifPlugin.swift` : `AVAudioRecorder`, `kAudioFormatLinearPCM`,
   `AVAudioSession.Port.bluetoothLE`, `estExterne`, `micStart`/`micStop`.
3. **Rollback minimal** : remettre le fichier Swift du build 31 (voir §5.5).
   La page détecte `micStart` absent (`natifRec()` faux) et repasse en WebKit :
   l’IPA compile à nouveau, mais le bug du micro lavalier revient.
4. Si l’erreur est côté JS (`verifier` ou `node --check`), corriger
   `interface/ui-fredonne.js` ; le reste de l’app n’est pas touché.

### 5.2 `micStart` renvoie « MICRO EXTERNE NON TROUVÉ PAR iOS · DISPO : … »

Le message liste les entrées vues par `AVAudioSession.availableInputs`.

> Depuis le correctif §12, ce message ne doit plus apparaître quand le lavalier est
> simplement débranché : la prise bascule sur le micro de l’iPad. S’il apparaît
> encore, l’IPA installée n’a pas le correctif (§12.6) ou aucun micro n’est
> disponible.

- Si le dongle **n’est pas** dans la liste : iOS ne le présente pas comme entrée
  dans cette catégorie/mode. Vérifier `category` / `.allowBluetooth` /
  `availableInputs` ; essayer un mode `.voiceChat` ou `.videoChat` (à faire dans
  une itération dédiée, pas en aveugle).
- Si le dongle **est** dans la liste sous un autre nom/type : ajouter le nom ou le
  type dans `portMicro` / `estExterne` (USB, HFP, headset, lineIn, LE).
- Si la liste est vide : problème de permission micro ou de session ; vérifier
  que l’app a bien la permission (Réglages iPad → TAMBOUR) et relancer.

### 5.3 La prise se fait mais l’audio est encore celui de l’iPad

Le build 32 ne passe plus par WebKit pour la prise : si ce symptôme persiste,
c’est `AVAudioRecorder` qui n’a pas pris la bonne route.

1. Vérifier que `micStart` a été appelé (message d’erreur ou non).
2. Ajouter temporairement dans `micStart` un log de
   `currentRoute.inputs` **après** `record()` ; si l’entrée est `BuiltInMic` alors
   que le lavalier est branché, la route n’a pas suivi : re-tenter
   `setPreferredInput` ou vérifier la catégorie. Depuis §12, `BuiltInMic` est normal
   si le lavalier a été débranché (repli `micRepli`).
3. Vérifier que le dongle n’est pas un périphérique **A2DP seul** (pas de micro) :
   il doit apparaître en HFP/headset/USB.
4. En dernier recours : build 31 + dictaphone pour confirmer que le dongle est
   toujours fonctionnel.

### 5.4 Le vumètre TESTER ne bouge pas

- Le test natif passe par `micStart` + `micNiveau` ; `lierNiveau()` est appelé au
  premier test/prise.
- Vérifier que `M.testNatif` est vrai et que `vuActif` l’inclut.
- Si `micStart` a été refusé, le message du §5.2 s’affiche.

### 5.5 Rollback

#### A. Réinstaller le build 31 (le plus simple)

- Actions → [run 31](https://github.com/y2f6wttndr-lab/PROTOPORTRAIT/actions/runs/48823858960) → télécharger `TAMBOUR-BATTERIE-1.0-31` ;
- ou utiliser `C:\Users\azerty\Downloads\TAMBOUR-BATTERIE-1.0-31.zip` ;
- resigner et installer.

#### B. Revenir aux sources du build 31

```bash
git fetch origin
git checkout 471de970fb8216cf4639d8b61e8a84a696bbcc94 -- \
  interface/ui-fredonne.js \
  plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift
# puis reconstruire
bash scripts/build-ipa.sh
```

#### C. Revert du commit build 32

Le build 32 est le commit `5e2ca61a9b49305a17bb11f1dee42479545b9f9c`.

```bash
git revert 5e2ca61a9b49305a17bb11f1dee42479545b9f9c
git push origin main          # relance Actions (run suivant)
```

#### D. Revenir uniquement au chemin WebKit (sans toucher au natif)

Si seul l’enregistrement natif est en cause, remettre **uniquement**
`interface/ui-fredonne.js` du build 31 : `natifRec()` devient faux, la prise
repasse par WebKit. Le verrou natif du build 31 reste en place.

> **Ne pas tester le correctif natif dans `tambour-batterie.html` ouvert dans
> Safari** : ce fichier n’a pas Capacitor, donc pas de `micStart`/`micStop`.
> Le comportement observé y sera toujours celui de WebKit.

### 5.6 Session bloquée en « enregistrement » après une prise

- `finaliserNatif` appelle `entreeChoisie({ on:false })` puis `session(false)`.
- Si une exception saute avant ces appels, relancer l’app ou utiliser
  RÉGLAGES → SESSION / le filet `sessFix` (il repasse en lecture si aucune entrée
  ne sert).
- Vérifier que `micActif` est bien remis à `false` côté Swift.

### 5.7 Le keypad ne répond toujours pas (build 33)

1. **Vérifier le profil du pad** : sur PC, les touches doivent produire F13–F24
   (et les 4 autres). Si ce n’est pas le cas, le remap n’a pas été appliqué :
   relancer `outils/k16n3/remap_f13.ps1`, vérifier que SDTech Options est fermé
   et que le pad est bien le `36AE:2475`.
2. **PC** : ouvrir TAMBOUR dans Chrome/Edge/Brave, `RÉGLAGES › MIDI` doit voir
   `CLAVIER USB` ; les touches doivent allumer les notes 52–67. Si le PC ne les
   voit pas, le problème est le profil du pad, pas l’iPad.
3. **iPad** : l’appareil `KEYPAD K16-N3 (NATIF)` doit apparaître ; les événements
   `clavierNatif` sont envoyés par `GCKeyboard`. Si l’appareil n’apparaît pas,
   vérifier que le pad est bien un clavier HID (F13) et rebrancher.
4. **12 touches sur 16** : PrintScreen/ScrollLock/Pause/Insert ne sont pas
   toujours remontés par iPadOS. Choisir un autre jeu de 4 usages (numpad,
   F1–F4, etc.) et mettre à jour `CODES_NATIFS` + `TOUCHES` + le script.
5. **Retour au profil PC** : `remap_f13.ps1 -Restore` (consumer 0x0C10–0x0C1F).

---

## 6. Journal des versions

| Build | Date | Auteur | Contenu | Résultat |
|---|---|---|---|---|
| 31 | 2026-12-11 20:20 | — | verrou natif de route + persistance `ST.fre` | run 31 **succès** ; micro lavalier revient à l’iPad ; HID keypad attendu |
| 32 | 2026-12-11 21:20 | — | **enregistrement natif** `AVAudioRecorder` + test natif | run 33 **succès** (artefact `…-33`) ; **micro OK** (un peu fort), keypad toujours absent |
| 33 (pad) | 2026-12-11 21:45 | — | keypad `GCKeyboard` + remap F13–F24, atténuation micro | **à pousser / compiler** (run 34) |
| 34 (DJ) | 2026-12-12 00:00 | — | **module DJ** : maître/esclave (SYNC du cross = choix du maître), départ/arrêt commandés, lecture calée, CUE = retour au point (appui long = poser), `⟲` retour au début, hot cue qui joue, forme d'onde du live TAMBOUR sans routage (§11) | vérifié ici (`verifier.js`, `fichier-unique.py`, rendu Edge) ; **à compiler** |
| 34 · micro | 2026-12-13 16:45 | — | **repli micro** : lavalier débranché → micro de l’iPad, choix remis à AUTO, route réelle annoncée à la page, prise/test relancés (§12) | vérifié ici (`node --check`, `verifier.js`, `fichier-unique.py`) ; **à compiler** |

À chaque nouveau build, ajouter une ligne et mettre à jour le tableau du §1.

---

## 7. Modèle de rapport de bug

Copier-coller dans une issue ou un message :

```text
Build TAMBOUR : 32 (run Actions n° …)
iPad : modèle / iPadOS …
Dongle : Microphone Lavalier Sans Fil (ou autre)
Écran : SAMPLER → FREDONNE → MICRO
Action : TESTER / ENREGISTRER / ÉCOUTER
Message exact :
  ex. « MICRO EXTERNE NON TROUVÉ PAR iOS · DISPO : … »
  ex. « LECTURE DE LA PRISE IMPOSSIBLE »
Symptôme : le vumètre / la prise vient de l’iPad, silence, coupure, crash…
Reproductible : oui/non, à chaque prise ?
Fichier joint : capture d’écran ou courte vidéo
Log Xcode / Actions : copier la ligne d’erreur
```

---

## 8. Limites connues

- **WebKit 211192** : `getUserMedia` peut annoncer le bon micro et capturer le
  micro interne. C’est pour cela que la prise FREDONNE est désormais native.
- **Base64** : une prise de 30 s à 24 kHz mono 16 bits pèse ~1,44 Mo, soit ~1,9 Mo
  en base64. Si la mémoire pose problème, réduire `sec` ou le taux dans
  `micStart` / `enregistrerNatif`.
- **Permission micro** : au premier lancement, iOS demande l’autorisation ;
  accepter, puis relancer le test si `micStart` a été refusé avant l’accord.
- **Bluetooth HFP** : quand l’entrée HFP est choisie, iOS bascule aussi la sortie
  sur l’accessoire. C’est normal (même comportement que Voice Memos).
- **Keypad K16-N3** : WebHID est absent sur iPad ; le keypad reste PC
  (Chrome/Edge/Brave) ou nécessite un pont MIDI/natif. Ce n’est pas une
  régression du build 32.
- **Calibrage batterie** : le test de 2 s de `calibrer()` passe encore par
  `ouvrirMicro` (WebKit) ; les prises d’apprentissage, elles, passent par le natif.
  À uniformiser dans un prochain build si le test au lavalier est nécessaire.

---

## 9. Déclencher le prochain build

Le build 32 est **poussé** (commit `5e2ca61a…`) et le run 33 a réussi.
Le **build 33 (keypad)** est en préparation dans l’arbre de travail :

- `interface/entrees.js` — 4 touches de plus et écoute `clavierNatif` ;
- `plugins/tambour-natif/.../TambourNatifPlugin.swift` — pont `GCKeyboard` ;
- `interface/ui-fredonne.js` — atténuation des prises trop fortes ;
- `outils/k16n3/remap_f13.ps1` + `k16_hid.ps1` — profil clavier du pad ;
- `VERSIONING.md` — ce document.

Avant de pousser :

```bash
git status
```

Puis :

```bash
git add VERSIONING.md interface/entrees.js interface/ui-fredonne.js \
  plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift \
  outils/k16n3/remap_f13.ps1 outils/k16n3/k16_hid.ps1
git commit -m "build 33 — keypad natif GCKeyboard + atténuation micro FREDONNE"
git push origin main
```

- Le workflow **IPA — TAMBOUR BATTERIE** se relance sur `main` ; le numéro de run
  suivant sera **34** (le 33 est déjà consommé) et produira
  `TAMBOUR-BATTERIE-1.0-34`.
- Avant de tester sur iPad, exécuter le remap sur le PC :
  `powershell -File .\outils\k16n3\remap_f13.ps1` (pad branché, SDTech Options
  fermé). `-Restore` remet le profil WebHID PC.
- Si le keypad ne répond toujours pas sur iPad, vérifier que `GCKeyboard` voit le
  pad (le profil F13 doit être actif) avant de modifier le code.

### 9.1 Hygiène du dépôt

Le commit `5e2ca61a` a ajouté par erreur `.tmp/ipa31/` (extraction de l’IPA 31 :
`App.bin`, `controle.js`, etc.). Ces fichiers ne doivent pas être versionnés :

```bash
git rm -r --cached .tmp/ipa31
printf '\n# extractions et essais locaux\n.tmp/\n' >> .gitignore
git add .gitignore
git commit -m "chore: ignorer .tmp (extractions d’IPA et essais)"
```

Le dossier local peut rester sur le disque ; il ne sera plus poussé.

---

## 10. Références

- Dépôt : <https://github.com/y2f6wttndr-lab/PROTOPORTRAIT>
- Actions : <https://github.com/y2f6wttndr-lab/PROTOPORTRAIT/actions>
- Bug WebKit 211192 : <https://bugs.webkit.org/show_bug.cgi?id=211192>
- Bug WebKit 284617 (micro préféré) : <https://bugs.webkit.org/show_bug.cgi?id=284617>

---

## 11. Build 34 — module DJ : maître/esclave, CUE, forme d'onde TAMBOUR

### 11.1 Ce qui n'était pas clair (état du build 33)

| Élément | Comportement d'avant | Pourquoi c'était ambigu |
|---|---|---|
| `▶` | bascule lecture/pause | rien n'indiquait **quand** le morceau allait partir ni s'il était calé |
| `CUE` | posait le point **ou** y revenait selon l'état | le point n'était **dessiné nulle part** sur les formes d'onde |
| `SYNC` (platine) | suivait TAMBOUR, et **annulait** `TAMBOUR SUIT` au passage | la relation maître/esclave changeait toute seule, sans le dire |
| `TAMBOUR SUIT` (centre) | NON / A / B | l'intitulé décrit l'inverse de la relation réelle (qui commande qui) |
| pas de bouton `SYNC` au centre | — | on ne pouvait pas choisir le maître depuis le crossfader |
| source `TAMBOUR` | annonçait « le crossfader règle son niveau » | faux depuis le nouveau moteur : le plan `dj.tam/tdry/tfx` n'est **pas monté** |

### 11.2 Modèle retenu : un maître, des esclaves

```
        MAÎTRE (un seul)                     ESCLAVES
  ┌───────────────────────────┐      ┌──────────────────────────────┐
  │ TAMBOUR (défaut)          │      │ platine A et/ou B en SYNC    │
  │ platine A                 │ ───► │ tempo   : ratio du maître    │
  │ platine B                 │      │ phase   : PLL (fil audio)    │
  └───────────────────────────┘      │ départ  : calé, jamais libre │
                                     │ arrêt   : suit le maître     │
                                     └──────────────────────────────┘
```

- **Le choix du maître** est la touche `SYNC` du crossfader : appui = maître suivant
  (TAMBOUR → A → B), appui long = menu clair. Sous la touche : `T`, `A` ou `B`.
- **Le `SYNC` d'une platine** ne fait plus qu'une chose : la rendre **esclave** du
  maître. Mettre `SYNC` sur la platine maître la dégrade en esclave : le maître
  repasse à TAMBOUR (une seule autorité, jamais de platine qui se suit elle-même).
- Une platine en source **TAMBOUR** n'est jamais un maître de platine : elle ne
  peut pas être esclave, et c'est le transport de TAMBOUR qui commande.
- Le tempo des esclaves vient de `djMasterTempo()` (et non plus de `S.bpm`) : quand
  le maître est une platine, l'esclave prend **son** tempo réellement entendu.
- Quand le maître est une platine, l'**horloge de phase** envoyée au fil audio
  (`tb-deck`) est celle de SA grille (`postClkDj`), plus celle du séquenceur : un
  esclave de A reste calé même quand TAMBOUR est à l'arrêt.

### 11.3 Lecture automatique en SYNC

```
  ▶ sur un esclave, maître ARRÊTÉ   → ARMÉ (aucun son) ; rien ne part
  ★ le maître lance (▶ TAMBOUR / ▶ A)
  → l'esclave armé part à son tour, POSÉ EN PHASE (djAlign) : rien à rattraper
  ▶ (ou ⏸) ensuite sur l'esclave    → libre, mais chaque départ reste CALÉ
  ★ le maître s'arrête              → les esclaves s'arrêtent, position gardée
```

- `djAlign(k, vers)` choisit la position du morceau dont le **temps tombe en phase**
  avec le maître, au plus près de la position voulue (au pire ½ temps d'écart).
- Le même calage sert au **départ**, aux **hot cues**, au **CUE** et au **retour au
  début** : plus de « je lance puis je pousse le disque pour recaler ».
- `▶` sur une platine **armée** annule l'attente.

### 11.4 CUE, HOT CUE, RETOUR AU DÉBUT

| Touche | Geste | Effet |
|---|---|---|
| `CUE` | appui | **ramène** au point sélectionné et met en pause (au vinyle : pose le point à l'aiguille) |
| `CUE` | appui long | **pose** le point ici (aimanté sur la grille) — la touche s'allume |
| `HOT CUE` 1–8 | appui | saute au point et **démarre le son** (pad vide : pose le point puis joue) |
| `⟲` | appui | **retour au début** du morceau ; la lecture continue si elle tournait (posé sur le premier temps **en phase** quand la platine est en SYNC) |
| `GRILLE ›` | — | inchangé : début de mesure, temps fort, quantification, ½ / ×2 |

Le point de cue est enfin **visible** : fanion vert `C` sur la forme d'onde
défilante et trait vert vertical sur la vue d'ensemble. Actions MIDI/SMC
correspondantes : `djsetpoint:k` (poser), `djhome:k` (début), `djmaster:-1|0|1`,
`djsync:k`, `djcue:k`, `djplay:k` (toutes apprenables, règle 8).

### 11.5 Platine TAMBOUR : le graphe, et rien d'autre

Le son de TAMBOUR ne passe **pas** par les platines : il sort par son propre
chemin (mixage master). La platine en source `TAMBOUR` :

- affiche la **forme d'onde du live** (graves rouges / médiums verts / aigus bleus)
  défilée sous la tête de lecture, avec la **grille du séquenceur** (temps, mesures) ;
- lit cette forme d'onde sur `G.an` (**master.vu**, l'analyseur déjà posé sur la
  sortie master) : on ne fait que **regarder** le signal, aucun nœud n'est ajouté
  au chemin du son, aucun gain n'est touché ;
- n'ajoute **aucun** son : ses deux gains (`vg`, `xg`) sont fermés pour cette source,
  son volume et le crossfader ne peuvent donc pas l'atténuer ;
- garde ses pads sur les 16 `PATTERNS`.

Le code mort de l'ancien aiguillage (`LIVE.tam`, `LIVE.tdry`, `LIVE.tfx`, jamais
présents dans `buildGraph`) a été retiré de `djXf` : il laissait croire que le
crossfader réglait le niveau du live.

### 11.6 Fichiers modifiés (build 34)

| Fichier | Changement |
|---|---|
| `moteur/moteur.js` | `[MAÎTRE / ESCLAVE]` : `djIsMaster`, `djSlave`, `djMasterRun`, `djMasterTempo`, `djMasterPhase`, `djAlign` ; `djStartSync`, `djPlay` (armement + départ calé), `djCue`/`djCueSet`/`djHome`, `djFollow`, `djSync`, `djSrc`, `djPad` (hot cue qui joue), `djBend` (recale sur la phase du maître), `postClkDj` (horloge du maître-platine), `djTick` (transitions départ/arrêt + horloge + `djLiveTick`), `djXf` (nettoyage), `djLive`/`djLiveTick` (anneau 32 s du live), API `master`/`masterAt`/`masterRun`/`masterTempo`/`armed`/`align`/`home`/`cueSet`/`live` |
| `moteur/engine/worklet.js` **et** `moteur/synthe-worklet.js` | `tb-deck` : `o.jump` = départ à pleine vitesse (le départ calé ne subit plus la montée en régime de 120 ms) |
| `interface/ui-dj.js` | touche `⟲`, `CUE` (appui long = poser), `SYNC` du crossfader = **choix du maître** (+ menu), bandeau `MAÎTRE : … · EN LECTURE / À L'ARRÊT`, états `MAÎTRE / SUIT / ARMÉ`, forme d'onde du live + sa grille, marqueur `C`, BPM du live |
| `interface/controle.js` | actions `djmaster`, `djhome`, `djsetpoint` + libellés MIDI |
| `interface/ui-duo.js` | infobulle du `SYNC` (suit le maître) |

### 11.7 Vérification faite ici (Windows)

```bash
node outils/verifier.js          # ✓ app complète — 68 scripts JS valides
python3 outils/fichier-unique.py # tambour-batterie.html 6,91 Mo
```

Rendu contrôlé dans Edge (`--headless`, captures `1180 × 820`) sur un harnais qui
charge un WAV de test sur la platine B, met A en `TAMBOUR` et active `SYNC`, puis joue
**17 assertions** sur l'état du moteur — **17 / 17 OK** :

```
OK  maître = TAMBOUR après source TAMBOUR [-1]
OK  SYNC refusé sur la platine TAMBOUR [0]
OK  maître = platine refusé sur une platine TAMBOUR [-1]
OK  B est esclave
OK  B ARMÉ (maître arrêté) [arm=1 play=0]
OK  ▶ sur une platine armée annule l'attente [arm=0]
OK  B parti tout seul au départ du maître [play=1 arm=0]
OK  djAlign pose la phase du maître [écart=0,0000 t]
OK  B arrêté avec le maître [play=0]
OK  B ne repart PAS tout seul [play=0]
OK  ▶ B le relance, calé [écart=0,000 t]
OK  point posé près de la lecture [cue=0.50 pos=0.42]
OK  CUE ramène au point [pos=0.42 cue=0.50]   (0,42 = premier temps en phase)
OK  CUE met en pause [play=0]
OK  touche CUE allumée (point posé)
OK  RETOUR AU DÉBUT : tête au début [pos=0.43]
OK  RETOUR AU DÉBUT : la lecture continue [play=1]
```

> Deux défauts trouvés par ces essais et corrigés : `djAlign` perdait la phase au bord
> du morceau (temps recalé hors de [0, durée] → ramené au début, donc **faux** de 0,3
> temps) ; et le démarrage doux de 120 ms de la platine faisait arriver le premier temps
> en retard — le départ calé passe maintenant par `jump` (pleine vitesse dès le premier
> échantillon).

### 11.8 À valider sur iPad

1. Platine A = `TAMBOUR`, platine B = un FLAC/MP3, `SYNC` sur B.
2. `▶` TAMBOUR : B part **seule** au bon endroit, sans pousser le disque.
3. `⏸` TAMBOUR : B s'arrête. `▶` TAMBOUR : B **ne repart pas** (voulu) — `▶` B la
   relance calée.
4. `▶` B alors que TAMBOUR est à l'arrêt : B affiche `ARMÉ`, aucune sortie.
5. `CUE` en lecture : retour au point vert + pause. Appui long : point posé ici.
6. `HOT CUE` 1 : saute et **joue**.
7. `⟲` en lecture : le morceau repart du début, toujours calé.
8. Le niveau du live TAMBOUR ne bouge **pas** quand on bouge le crossfader ou le
   volume de la platine A (le graphe seul change).

### 11.9 Retour en arrière

Le build 34 ne touche ni le graphe audio, ni le moteur de rendu, ni le module
natif : un retour au build 33 se fait en reprenant les trois fichiers
(`moteur/moteur.js`, `interface/ui-dj.js`, `interface/controle.js`) puis
`python3 outils/fichier-unique.py`. Le comportement du build 33 reste décrit au §2.

---

## 12. Correctif micro — le lavalier débranché rend la main au micro de l’iPad

### 12.1 Symptôme (builds 32 à 34)

- Lavalier choisi dans **SAMPLER → FREDONNE → MICRO**, puis débranché : `TESTER` et
  `ENREGISTRER` échouent ou restent muets, avec un message du type
  « MICRO EXTERNE NON TROUVÉ PAR iOS · DISPO : … » ; le vumètre reste à zéro.
- Le micro de l’iPad **ne revient pas** tout seul : l’écran continue d’afficher le
  dongle choisi, et la prise suivante retente le port disparu.

### 12.2 Cause

1. `micStart` (Swift) n’acceptait que deux cas : `micRouteOk()` vrai, ou une entrée
   externe déjà active. Avec **seulement le micro interne**, `micRouteOk()` était
   faux (la branche AUTO exigeait un port externe) : la prise était refusée.
2. Le verrou natif (`micNom` / `micType`) n’était jamais lâché quand l’appareil
   disparaissait ; la page gardait un `deviceId` mort et l’affichait.
3. Aucun événement ne prévenait la page du changement de route : l’étiquette de
   l’onglet MICRO n’était relue que lorsqu’un flux WebKit était ouvert (`M.st`),
   ce qui n’est pas le cas de la prise native.

### 12.3 Ce que fait le correctif

#### Côté natif — `TambourNatifPlugin.swift`

| Ajout | Rôle |
|---|---|
| `micRouteOk` / `appliquerMicro` | AUTO **sans appareil externe** = micro de l’iPad valable ; `setPreferredInput(nil)` relâche une préférence morte |
| `verifierEntree` | l’entrée choisie n’est plus présentée par iOS → verrou lâché, `micRepli = true` |
| `micStart` | n’exige plus un micro externe : enregistre sur l’entrée courante (iPad compris) et renvoie `entree`, `externe`, `repli`, `voulu` |
| `audioRouteChanged` | sur `.oldDeviceUnavailable`, lâche le verrou et pousse l’événement `micRoute` à la page |
| `micFige` | pendant une prise, l’entrée ne change plus toute seule (un dongle rebranché attend la prise suivante) |
| `micStop` | renvoie aussi la route réelle (`entree`, `externe`, `repli`) |
| minuterie de niveau | si `AVAudioRecorder` s’arrête tout seul (micro retiré), émet `micFini { perdu: true }` |

#### Côté page — `interface/ui-fredonne.js`

| Ajout | Rôle |
|---|---|
| `ST.fre.entreeNom` | mémorise le **libellé** avec le `deviceId` ; le choix est retrouvé après un rebranchement |
| `choixNatif` / `choix` | choix mémorisé absent → retour à **AUTO** (le micro de l’iPad), avec un message |
| `basculerAuto` | remet le choix sur AUTO et le sauvegarde ; évite les messages en double |
| `etatMicroNatif` | affiche l’entrée **réelle** (externe ou iPad) et le repli ; reçoit `micRoute` et interroge `entreeEtat` |
| `micFini { perdu }` | finalise la prise en cours, ou relance le test sur le micro de l’iPad |
| flux WebKit `ended` | rouvre le micro de l’iPad sans attendre |
| aide de l’onglet MICRO | explique le repli et le retour du lavalier à la prise suivante |

### 12.4 Comportement attendu

| Situation | Attendu |
|---|---|
| Lavalier branché, TESTER | vumètre du lavalier, étiquette `… · EXTERNE` |
| Lavalier débranché pendant TESTER | le vumètre continue sur le micro de l’iPad, étiquette `… · IPAD · LAVALIER DÉBRANCHÉ`, choix remis à AUTO |
| Lavalier débranché avant TESTER / ENREGISTRER | la prise démarre sur le micro de l’iPad (plus de refus) |
| Lavalier rebranché | il reprend à la prise suivante (AUTO le choisit de nouveau) |
| Débranché pendant une prise | la prise est finalisée avec ce qui a été capté, ou se poursuit sur l’iPad si iOS bascule l’enregistreur |
| App sans module natif (Safari, fichier unique) | même repli, par le flux WebKit (`ended`) et AUTO |

### 12.5 Fichiers modifiés

- `plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift`
- `interface/ui-fredonne.js`
- `VERSIONING.md` (ce document)
- `MODE-EMPLOI-DEV.md` / `.html` (§12.3.5, §25.2.8)
- `tambour-batterie.html` — régénéré

### 12.6 Vérification faite ici (Windows)

```bash
node --check interface/ui-fredonne.js
node outils/verifier.js
python3 outils/fichier-unique.py
```

Résultats : syntaxe JS OK, vérificateur **✓ app complète**, fichier unique régénéré.
La compilation Swift n’est pas possible sous Windows : le prochain run Actions doit
être vert avant de conclure.

### 12.7 À valider sur iPad

1. Lavalier choisi, `TESTER` : le vumètre suit le lavalier.
2. Débrancher le lavalier **pendant** le test : l’étiquette passe au micro de l’iPad
   et le vumètre doit continuer à réagir (parler vers l’iPad).
3. Débrancher puis `ENREGISTRER` : la prise se fait (voix de l’iPad), plus de message
   « MICRO EXTERNE NON TROUVÉ ».
4. Rebrancher : `TESTER` reprend le lavalier ; l’étiquette affiche `… · EXTERNE`.
5. Débrancher pendant une prise : la prise se termine proprement (message éventuel
   « MICRO DÉBRANCHÉ · PRISE ARRÊTÉE »), rien ne reste bloqué.
6. Quitter FREDONNE et revenir : l’entrée affichée est celle qui sert réellement.

### 12.8 Limites

- Un débranchement **en cours de prise** peut couper la fin de la prise : iOS arrête
  parfois lui-même l’`AVAudioRecorder`. Le correctif finalise sans bloquer ; il ne
  peut pas récupérer l’audio non enregistré.
- Le choix AUTO privilégie toujours un micro externe présent : pour enregistrer
  volontairement au micro de l’iPad avec le lavalier branché, choisir l’entrée iPad
  dans ENTRÉE.
- Le test de calibrage batterie passe encore par WebKit (§25.2.6) ; le repli y est
  assuré par le flux `ended`, pas par le natif.

### 12.9 Rollback

Le correctif ne touche que deux fichiers de code :

```bash
git checkout <commit-du-build-34> -- \
  interface/ui-fredonne.js \
  plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift
python3 outils/fichier-unique.py
```

Sans le correctif, le comportement redevient celui des builds 32–34 : le micro de
l’iPad n’est plus accepté par `micStart` et le message « MICRO EXTERNE NON TROUVÉ
PAR iOS » revient après le débranchement du lavalier.

---

## 13. Demande du 14/12/2026 — neuf points (code de l’arbre de travail)

Cette passe répond à la liste envoyée par l’utilisateur. Elle a été **vérifiée en
navigateur** (Brave sans fenêtre, CDP) sur l’app réelle et le fichier unique
reconstruit, pas seulement relue.

| Point | Demande | Ce qui a changé |
|---|---|---|
| 1 | FREDONNE : mode LEGATO et mode STACCATO | `interface/ui-fredonne.js` : nouveau réglage **JEU** (NORMAL / LEGATO / STACCATO) dans l’onglet NOTES. Il ne modifie pas la prise : il change la durée **relue** de chaque note (`dureeDe`). LEGATO = la note tient jusqu’au début de la suivante (4 s au plus), STACCATO = un tiers de la durée mesurée (45 ms mini). Appliqué à la pré-écoute, au dessin du piano-roll, à **→ MOTIF** (`gt`) et au `.mid`. Action MIDI `fre:jeu:<mode>` |
| 2 | Les bulles d’info au clic | `interface/ui-base.js` : tout le code d’affichage des bulles est **supprimé** (plus de `.tipb`, plus de minuterie, plus de position) ; `hideTip()` reste en appel inerte. `interface/ui-reglages.js` : le réglage « BULLES D’AIDE » disparaît de RÉGLAGES › AIDE. Vérifié : 0 élément `.tipb` après 30 touchers de boutons |
| 3 | Le menu du clavier doit défiler | `interface/style.css` : le panneau TONALITÉ de l’écran CLAVIER défile (`.kb-mid .tn-scr .tonal`, `overflow-y:auto`, `touch-action:pan-y`) au lieu de couper les dernières rangées (TRANSPOSER et l’aide) par l’`overflow:hidden` du cadre |
| 4 | EFFETS : DELAY BBD, RÉVERB MASTER, BUS RETOUR remplacés par GROOVE/SWING, SON SIGNATURE, DÉMASQUAGE | `interface/params.js` : `PARAMS.FXPAGES` remis dans l’ordre **MASTERING · DELAY BBD · RÉVERB · MASTER · BUS BATTERIE · RETOURS**, puis les trois réglages généraux (GROOVE · SWING, SON SIGNATURE, DÉMASQUAGE), puis les deux pages d’envois. `interface/ui-effets.js` : les onglets de la page MOTEUR sont construits **depuis `PARAMS.FXPAGES`** (9 onglets, plus aucun codé en dur). `interface/controle.js` : `fx:#shuf` / `#grv` / `#galgo` / `#bpm` renvoient au réglage global — les potards de GROOVE · SWING étaient vides. `interface/style.css` : la colonne d’onglets partage sa hauteur (elle débordait à 9) |
| 5 | Le GATE n’est pas efficace, il doit couper la longueur des notes | `moteur/moteur.js` : nouveau `gateMul()` — le GATE (VANILLA, 16e barre) raccourcit **chaque note de chaque piste** (barre en bas = longueur écrite, en haut = 8 %). Appliqué au séquenceur (`gd`), aux couches (`layHits`), à l’arpège et **aux coups de batterie** (le coup est fondu et arrêté à la source : `drumHit` n’avait aucun note-off, d’où l’inefficacité). Le seuil du même geste, dans les trois worklets (`moteur/engine/worklet.js`, `moteur/synthe-worklet.js`, `moteur/tb-synth-module.js`), passe de −60…−6 dB à **−54…−6 dB** avec maintien 12 ms et relâche 18 ms (au lieu de 25/60 ms). Mesuré hors ligne : note tenue après relâche **−22 dB → −49 dB**, coup de batterie 150–300 ms **−20 → −40 dB** à fond |
| 6 | DJ : appui long sur la tranche d’effet → menu de choix | `interface/ui-dj.js` : le menu est extrait dans `menuEffet()`. Appui long sur le **nom** (comme avant) et, pour une **case vide**, sur la **barre** (une case vide n’a pas d’effet à tenir). La barre d’une case remplie garde son geste (intensité au doigt, HOLD). Vérifié : menu « CASE 1 · STRAWBERRY » avec les 17 effets + VIDE |
| 7 | Ajouter ROLL aux effets DJ | Déjà dans le moteur (`PFXN`, case 16 du worklet, `PARAMS.PFX`). Vérifié : ROLL est dans le menu de choix des 16 cases et se place (case 1 → ROLL, allumage OK) |
| 8 | Au démarrage, effets globaux à zéro sur les huit pistes | `moteur/moteur.js` : `defKit().pfxs` = `[0,0,0,0,0,0,0,0,1]` et `fixKit` met 0 pour une piste sans valeur ; `interface/ui-base.js` : au démarrage, les envois des 8 pistes sont remis en **DIRECT** (la ligne RETOURS reste aux effets). Vérifié : `TB.pfx.sends` = `[0,0,0,0,0,0,0,0,1]` après démarrage. Conséquence directe du point 5 : les effets de jeu ne colorent plus le mix au lancement, et le GATE agit quand même (il coupe à la source) |
| 9 | COUCHES : appui long pour enregistrer une automation | Le mécanisme existait (`ST.auLay`, `AUTO.holder`, `gridLong`/`gridTap`) ; il a été **vérifié de bout en bout** en navigateur : appui long = armement (case clignotante), un réglage bougé pendant la lecture écrit **18 valeurs dans la couche** (la base reste vide), appui court sur la case armée = « AUTOMATION ENREGISTRÉE · T1 · COUCHE 2 », appui court ensuite = « AUTOMATION COUCHE 2 COUPÉE » (bascule `want`), les courbes de la couche sont bien lues à la lecture (`AUTO.lanes`). Rien à corriger : la version testée par l’utilisateur est antérieure à ce mécanisme |

### 13.1 Fichiers touchés

```text
interface/params.js        ordre des pages globales + libellé du GATE
interface/ui-effets.js     onglets MOTEUR construits depuis PARAMS.FXPAGES
interface/controle.js      fx:#… → réglage global ; purge des bulles
interface/ui-base.js       démarrage : envois à zéro ; plus aucun code de bulle
interface/ui-reglages.js   plus de réglage « BULLES D’AIDE »
interface/ui-clavier.js    (rien : le défilement est en CSS)
interface/ui-fredonne.js   JEU NORMAL / LEGATO / STACCATO + durée effective
interface/ui-dj.js         menu d’effet par appui long, cases vides comprises
interface/style.css        défilement du panneau TONALITÉ, colonne d’onglets EFFETS
moteur/moteur.js           gateMul(), coups de batterie coupés, envois à zéro
moteur/engine/worklet.js   GATE : seuil et fermeture
moteur/synthe-worklet.js   idem
moteur/tb-synth-module.js  idem
VERSIONING.md              ce paragraphe
```

Les trois copies du worklet doivent rester identiques : `moteur/engine/worklet.js`
est le fichier fabriqué chargé en premier, les deux autres sont les replis
(`TB_WORKLET_TEXT` du fichier unique et `tb-synth-module.js`). L’assembleur
(`moteur-audio/outils/assembler.js`) n’est pas dans cette copie du dépôt : la
retouche a été faite à la main, à l’identique, dans les trois.

### 13.2 Vérifications faites ici (Windows, 14/12/2026)

```bash
node outils/verifier.js            # ✓ app complète — 90 références HTML, 70 scripts JS valides
python3 outils/fichier-unique.py   # tambour-batterie.html 7,27 Mo
```

Navigateur sans fenêtre (Brave, CDP) sur `index.html` **et** sur
`tambour-batterie.html` :

| Contrôle | Résultat |
|---|---|
| envois au démarrage | `[0,0,0,0,0,0,0,0,1]` |
| onglets de la page MOTEUR | MASTERING · DELAY BBD · RÉVERB · MASTER · BUS BATTERIE · RETOURS · GROOVE · SWING · SON SIGNATURE · DÉMASQUAGE · ENVOIS AUX EFFETS DE JEU · ENVOIS · JEU DES EFFETS (9/9 visibles, colonne non débordante) |
| potards GROOVE · SWING | SWING 12 % · GROOVE 35 % · GROOVE ALGO GROOVE 1 · TEMPO 120 BPM (avant : vides) |
| FREDONNE JEU | `gt` du motif : NORMAL `2,5 · 0,75 · 2` ; STACCATO `0,75 · 0,25 · 0,75` ; LEGATO `4 · 4 · 3` |
| GATE hors ligne | note tenue relâchée : −22 dB sans GATE, −49 dB GATE à fond ; coup de batterie 150–300 ms : −20 → −40 dB |
| panneau TONALITÉ | contenu 234 px pour 214 px visibles : il défile (TRANSPOSER atteignable) |
| bulles | 0 élément `.tipb` après 30 boutons touchés |
| DJ | menu de choix sur appui long (nom et case vide), 17 effets dont ROLL, ROLL plaçable et allumable |
| COUCHES | armement, écriture dans la couche (18 valeurs), arrêt + garde, bascule coupe/remet |

### 13.3 À valider sur le matériel

1. **SMC-Mixer** : les LED au-dessus des faders ne clignotent que si la position du
   fader est connue — bouger **une fois chaque fader** après le branchement
   (RÉGLAGES › MIDI › VOYANT DE PISTE = À CHAQUE NOTE, réglage avancé). Le boîtier
   ne sait faire clignoter ces voyants, pas les allumer fixes (§18.4.4).
2. **GATE tenu** : sur un motif de batterie, la barre haute doit hacher les coups ;
   sur une nappe, la note doit s’arrêter net à la fin de la longueur demandée.
3. **LEGATO** sur une prise FREDONNE réelle : les notes doivent s’enchaîner sans
   silence entre elles, et le motif écrit doit sonner lié au séquenceur.
4. **Envois** : au lancement, la ligne ENVOI AUX EFFETS est vide (DIRECT) ; monter
   T1 doit faire entrer la piste dans les effets de jeu.

---

## 14. Demande du 14/12/2026 — points 10 et 11

### 14.1 Point 10 — les LED du SMC au-dessus des faders clignotent à la note

Le mécanisme était **déjà en place** : `interface/midi.js` (`faderWant` /
`faderSync`, mode `notes`) renvoie à chaque note de la piste une valeur opposée au
fader puis sa position exacte, ce qui fait clignoter le voyant de la tranche ;
`ST.flash[i]` est posé sur chaque `on` / `hit` du moteur (`interface/ui-base.js`),
donc aussi bien pour le séquenceur que pour le doigt ou les couches.
Réglage : RÉGLAGES › MIDI (avancé) › **VOYANT DE PISTE** = À CHAQUE NOTE (défaut),
+ **DURÉE DE L’ÉCLAT** (150 ms par défaut).

Limite du boîtier, pas du logiciel : le SMC ne sait **que faire clignoter** ce
voyant, en comparant la valeur reçue à la position réelle du fader. Sans position
connue (fader jamais bougé depuis le branchement), il n’y a rien à comparer : le
voyant ne peut pas clignoter. Le clignotement de la touche **R** de la page
ÉDITION, lui, reste un repère d’écran (§16.3), il ne remplace pas les LED.

Ajout de cette passe : `midi.js` affiche **une fois** le message
« SMC · BOUGEZ CHAQUE FADER UNE FOIS : SON VOYANT POURRA ALORS CLIGNOTER À CHAQUE
NOTE » au moment où une note aurait dû faire clignoter un voyant dont la position
n’est pas connue. Aucun autre changement : le reste fonctionnait.

### 14.2 Point 11 — page CLAVIER : séquenceur 32 pas

Nouveau mode de la page ■3 CLAVIER (`interface/pages.js`, `D.clav`) :

| Geste | Effet |
|---|---|
| `SHIFT` + `S` (depuis le clavier) | Les 32 boutons deviennent les **pas 1–32** de la piste choisie : ■ = 1–8, R = 9–16, S = 17–24, M = 25–32 |
| appui sur un pas | Allume / éteint le pas ; au-delà de la longueur de la piste, la piste s’allonge (par 8 pas, comme la matrice de l’écran) |
| `SHIFT` + `S` (dans le séquenceur) | **Pas 33–64** (page 2) ; encore : retour aux pas 1–32 |
| `SHIFT` + `M` | Rend le **clavier 32 notes** (mode par défaut de la page) |

Voyants : pas allumé = voyant allumé, **pas en cours de lecture = clignotement**.
Le titre des rangées et la ligne d’aide suivent le mode (`PAS 1–8`, `PAS 9–16`…),
et la molette d’écran affiche `SÉQ. 32 PAS · T6 · 1–32 / 16 · SHIFT+S PAS 33–64 ·
SHIFT+M CLAVIER`. Le mode est gardé d’un lancement à l’autre (`ST.clavSeq`,
`ST.clavSeqPage`, enregistrés avec l’interface). `⏩` garde son rôle (armer la piste).

Vérifié en navigateur, sur `index.html` **et** sur le fichier unique : entrée par
`SHIFT+S`, quatre pas allumés (1, 9, 17, 25) → 4 voyants, pas 9 éteint → 3 voyants,
`SHIFT+S` → page 33–64 et pas 33 allumé (longueur 32 → 40), `SHIFT+M` → clavier
(`M: OCTAVE 4 (AIGU)`, `■: OCTAVE 1 (GRAVE)`).

### 14.3 Fichiers touchés par les points 10 et 11

```text
interface/midi.js     une fois : message « bougez chaque fader » (point 10)
interface/pages.js    D.clav : mode séquenceur 32 pas, SHIFT+S / SHIFT+M, voyants
interface/controle.js ST.clavSeq / ST.clavSeqPage (défauts + sauvegarde)
MODE-EMPLOI-DEV.md    §16.4 (page 3 CLAVIER) · rappel des voyants de fader
```

---

## 15. Demande du 14/12/2026 — l’envoi BBD/réverb doit suivre le fader

Constat sur la page MIXEUR : **T5 à 0 %** (fader en bas, touche MUTE éteinte) et le
delay BBD restait audible. La tranche prenait son envoi **avant** le fader
(`ins → send`), donc une piste à 0 % continuait d’alimenter le BBD et la réverb.
Les pastilles **ENVOI AUX EFFETS** n’ont rien à voir : elles aiguillent le bus des
effets de jeu, pas l’ENVOI FX vers le delay/réverb.

| Fichier | Changement |
|---|---|
| `moteur/engine/tambour-audio.js` | le départ `send` est pris après `lvl` (`lvl → send`) : **post-fader**, toujours pré-pan. Le VU reste post-pan. |
| `interface/ui-base.js` | commentaire de démarrage corrigé : les pastilles à zéro coupent le bus des effets de jeu, pas l’ENVOI FX vers le BBD/réverb. |
| `DESCRIPTIF-TECHNIQUE-ASCII.md` | schéma de la tranche et notes « pré-fader » mis à jour. |
| `tambour-batterie.html` | reconstruit (`outils/fichier-unique.py`) ; `outils/verifier.js` ✓. |

Mesure hors ligne (`TB.render`, T5 seul, envoi 0,6, BBD ret 1, réverb ret 0,9) :

| Version | Fader 0 % | Fader 70 % |
|---|---|---|
| avant (pré-fader) | RMS 0,0511 · crête 0,347 | RMS 0,0754 · crête 0,423 |
| après (post-fader) | RMS 0,00008 · crête 0,0017 | RMS 0,0678 · crête 0,429 |

Le fader à 0 % coupe désormais l’envoi. À fader égal, l’envoi est un peu plus
faible qu’avant (il suit la loi du fader) : remonter l’ENVOI FX ou le retour du
delay/réverb compense.

Limite : la touche **M** (sourdie) reste un mute de séquenceur ; elle n’empêche pas
une note tenue ou jouée en direct d’alimenter l’envoi. Une vraie sourdine de voie
(gain de mute avant l’envoi + notes tenues/directes) reste à faire si demandé.

---

## 16. Demande du 14/12/2026 — appui long sur le nom d'une barre d'effets ; ROLL dans la liste

Dans l'écran **EFFETS** de TAMBOUR, les 16 barres STRAWBERRY / VANILLA sont
désormais **16 cases d'effet**. Un **appui long sur le nom de l'effet, en bas de la
barre**, ouvre la liste des **17 effets du moteur**, **ROLL compris**. ROLL n'est plus
réservé aux listes FX DJ du mode DÉVELOPPEUR : il s'installe dans n'importe quelle barre.

| Fichier | Changement |
|---|---|
| `moteur/moteur.js` | `PFX.slot` (case → effet, 16 entrées), `pfxSlotFix()` (table valable : 0–16, sans doublon, toutes les cases remplies), `pfxEffect()`, `pfxName()`, `pfxPlace()` ; `pfxSet()` envoie l'**indice de l'effet choisi** au processeur (et non plus l'indice de la case) ; `gateMul()` retrouve la case qui porte GATE (effet 15) ; `toJSON()` sauvegarde `pfxl`, `load()` le relit (un ancien projet sans `pfxl` repart sur l'ordre par défaut 0–15) ; API `TB.pfx.place/effect/name/slot` |
| `interface/ui-effets.js` | appui long sur `.fxb-name` → menu de 17 effets (titre `BARRE n · STRAWBERRY/VANILLA`) ; la barre affiche le nom, le type et les graduations de l'effet choisi ; échange si l'effet est déjà ailleurs, sinon remplacement ; les barres concernées s'arrêtent ; info « effets en cours » et infobulles suivent l'affectation |
| `interface/modes.js` | `PFXC.forget(k)` : oublie le doigt / le maintien d'une case dont l'effet vient de changer |
| `interface/controle.js`, `automation.js`, `pages.js`, `ui-dj.js`, `ui-reglages.js`, `ui-learnlock.js`, `ui-perso.js` | libellés des commandes, du SMC, des actions MIDI et de l'automation : ils montrent le nom de l'effet **actuellement dans la case** ; les étiquettes FX et les listes de choix DJ / développeur gardent bien les 17 effets |
| `interface/style.css` | `.fxb-name` : curseur, `touch-action` et `user-select` ; retour visuel pendant l'appui long |
| `MODE-EMPLOI-DEV.md`, `MODE-EMPLOI-DEV.html` (§8), `DESCRIPTIF-TECHNIQUE-ASCII.md` | l'écran EFFETS, l'appui long, ROLL et GATE mobile |
| `tambour-batterie.html` | reconstruit (`outils/fichier-unique.py`) ; `outils/verifier.js` ✓ |

### 16.1 Comportement retenu

- Si l'effet choisi est **déjà sur une autre barre**, les deux barres **s'échangent**
  (comme les cases FX DJ).
- S'il n'est sur aucune barre (ROLL au départ), il **remplace** celui de la barre ; le
  remplacé redevient libre. 16 barres pour 17 effets : un effet reste donc toujours hors
  des barres (par défaut, ROLL).
- Les deux barres concernées **s'arrêtent** (`on = 0`) ; la position de hauteur de
  chaque barre est gardée. On ne change pas d'effet en laissant un son tourner par
  surprise.
- La table **n'entre pas dans l'historique annuler / rétablir** (elle est gardée avec
  le projet comme la table DJ) ; l'ordre par défaut est `[0,1,…,15]`.
- Le processeur audio (`tb-pfx`) connaissait déjà les 17 effets (case 16 = ROLL) : les
  trois copies du worklet ne changent pas.

### 16.2 Vérifications faites ici (Windows, 14/12/2026, Edge headless + CDP)

Sur `index.html` **et** sur `tambour-batterie.html` reconstruit :

| Contrôle | Résultat |
|---|---|
| appui long (520 ms) sur le nom de la 1re barre (CRUSH) | menu `BARRE 1 · STRAWBERRY`, **17 entrées**, ROLL présent |
| choix ROLL | case 0 = effet 16, barre renommée ROLL, menu fermé |
| FILTER sur la 2e barre (FILTER était en case 4) | cases 1 et 4 échangées : `[16,4,2,3,1,…]`, barres FILTER et PITCH mises à jour, 16 effets distincts |
| sauvegarde | `localStorage["tambour5.v1"].pfxl = [16,4,2,3,1,5,…]` ; `TB.load(TB.toJSON())` relit la table |
| projet sans `pfxl` | retour à `[0,1,…,15]` |
| moteur audio (48 kHz) | barre 0 = ROLL tenue → message processeur `{k:16, on:1, x:0.42}` ; relâchée → `{k:16, on:0}` ; cases 1 et 4 → `k:4` et `k:1` ; GATE en case 2 → `k:15` |
| erreurs JS | aucune |

Hors navigateur : `node outils/verifier.js` ✓ (70 scripts JS valides) ; le test DSP
`tb-pfx` existant confirme que ROLL (case 16) sort un signal fini. À valider à l'oreille
sur l'iPad : ROLL dans une barre du bus de jeu, puis échange de deux barres.

### 16.3 Limites

- Le bus des effets de jeu et les cases FX DJ **partagent le même processeur** (même
  nœud `fx.jeu`) : un effet à la fois porte un seul état marche/arrêt. Changer un effet
  de barre coupe les états de jeu des deux cases concernées ; l'état d'un effet DJ
  n'est pas inventé ici (limite déjà présente avant ce changement).
- L'appui long n'est pas exposé au MIDI : les cibles MIDI restent les **cases**
  (`pfx:k`, `pfxx:k`), dont le libellé suit maintenant l'effet de la case.
- La table n'est pas annulable par « ANNULER » (elle n'est pas dans l'instantané
  historique) ; elle est relue avec le projet et les 16 séquences ne la modifient pas.

## 17. DÉMASQUAGE — FREQ. et GAIN par piste (2026-12-18)

Le démasquage reçoit **deux réglages propres à chacune des 8 pistes**, rangés dans
la tranche comme les autres réglages d'insert (`kv.fx.dmqf`, `kv.fx.dmqg`) :

| Réglage | Clé | Plage | Défaut |
|---|---|---|---|
| **FREQ. DÉMASQUAGE** | `fx.dmqf` | 20 Hz – 20 kHz (échelle log) | 1 000 Hz |
| **GAIN DÉMASQUAGE** | `fx.dmqg` | −18 … +18 dB (négatif = atténuation, positif = boost) | 0 dB |

### 17.1 Comportement

- Une **cloche manuelle** (peaking, Q 1,4) est ajoutée par piste dans la chaîne du
  démasquage, après les 6 bandes automatiques. Sa fréquence et son gain sont lus à
  chaque analyse (fréquence lissée en 50 ms, gain en 120 ms).
- Si le **GAIN n'est pas nul**, la correction automatique de la seule bande la plus
  proche de la FREQ. (à moins d'une octave) est neutralisée : la cloche manuelle
  **prend la main** sur le preset de démasquage dans cette bande, y compris au-delà
  du plafond automatique de 6 dB. Les cinq autres bandes gardent le démasquage
  automatique.
- **GAIN à 0** : le démasquage automatique n'est pas modifié. **DÉMASQUAGE QTÉ à 0**
  avec le démasquage allumé : seules les cloches manuelles restent. **DÉMASQUAGE
  ARRÊT** retire toute la chaîne (les réglages par piste sont conservés).
- Le rendu/export WAV fige la cloche manuelle comme les corrections automatiques.
- Les réglages sont visibles et réglables à trois endroits : **RÉGLAGES › AUDIO**
  (les 8 pistes, FRÉQ + GAIN), **PISTES › FX PISTE** (3e page DÉMASQUAGE de la piste
  affichée) et **EFFETS ▸ MOTEUR › DÉMASQUAGE** (FRÉQ. et GAIN de la piste choisie,
  dont le nom est rappelé sous les potards). Ils suivent le projet, l'annuler /
  rétablir et l'automation comme les autres réglages de piste.

### 17.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/moteur/30-demarquage.js` | cloche manuelle par piste, lecture de `kv.fx.dmqf` / `dmqg`, neutralisation de la bande automatique la plus proche, lissage |
| `sources/moteur/02-reglages-par-defaut.js`, `sources/moteur-audio/12-traitements-tranche.js`, `sources/moteur-audio/28-index.js` | `FXDEF` : défauts `dmqf: 1000`, `dmqg: 0` |
| `sources/moteur/33-api-publique.js` | `TB.dmq.manuels` (gains manuels appliqués) et `TB.dmq.piste` (FREQ/GAIN configurés par piste) |
| `interface/params.js` | `INS['fx.dmqf']`, `INS['fx.dmqg']` ; 3e page `trackFxPages` ; page `DÉMASQUAGE` avec `#p:sel:fx.dmqf` et `#p:sel:fx.dmqg` |
| `interface/controle.js` | `fx:#…` résout désormais l'identifiant complet après le dièse (les cibles `p:sel:…` fonctionnent) |
| `interface/ui-reglages.js` | 8 lignes de réglages par piste dans RÉGLAGES › AUDIO + texte explicatif |
| `interface/ui-effets.js` | la mesure sous les potards de la page DÉMASQUAGE indique la piste choisie |
| `sources/ui/ui-pistes/01-edition.js` | titre de la 3e page FX piste, courbe de la cloche manuelle (FREQ/GAIN) sur la page DÉMASQUAGE |
| `moteur/moteur.js`, `moteur/engine/tambour-audio.js`, `interface/ui-pistes.js` | réassemblés par `node outils/assembler.js` |
| `tambour-batterie.html` | reconstruit par `outils/fichier-unique.py` |

### 17.3 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées, app complète (81 scripts valides) |
| démarrage réel du moteur (48 kHz) | contexte `running`, démasquage allumé : `inseres = 8` |
| réglage T1 FREQ 500 Hz / GAIN −9 dB, T2 1 kHz / +12 dB | `TB.getParam` et `TB.dmq.piste` les relisent ; `TB.dmq.manuels = [−9, 12, 0…]` |
| lecture d'un motif (collisions réelles) | bande 500 Hz de T2 toujours corrigée automatiquement ; la bande 1 kHz (GAIN +12) est bien neutralisée et remplacée par la cloche manuelle |
| page EFFETS ▸ MOTEUR ▸ DÉMASQUAGE | 4 potards : DÉMASQUAGE, QTÉ, FRÉQ. et GAIN de la piste choisie (T6 par défaut) |
| RÉGLAGES › AUDIO | 1 ligne globale DÉMASQUAGE + 8 lignes T1…T8 avec FRÉQ et GAIN |
| erreurs JS | aucune |

À valider à l'oreille sur l'iPad : régler FREQ/GAIN d'une piste pendant la lecture,
vérifier que le boost peut dépasser le plafond automatique et que QTÉ à 0 ne laisse
que les cloches manuelles.

### 17.4 Représentation dans la fente des faders

La fente lumineuse de chaque fader (écran PISTES, paysage et mode 4 PISTES) montre
les deux réglages de démasquage de sa piste :

- **couleur** = FREQ. DÉMASQUAGE, sur une échelle d'octaves : 20 Hz rouge → 60 Hz
  orange → 250 Hz jaune → 1 kHz vert → 4 kHz bleu → 20 kHz magenta ;
- **intensité lumineuse** = GAIN DÉMASQUAGE : −18 dB presque éteint, 0 dB moyen,
  +18 dB vif (l'atténuation assombrit la fente, le boost l'éclaire).

Les variables CSS `--led` et `--ledk` de `.fzone` portent désormais ces deux valeurs.
La lumière de la fente ne suit donc plus le niveau de la piste : elle reflète en
permanence le réglage de démasquage (mise à jour dès que FREQ. ou GAIN change).
Depuis le §27, un VU-mètre est superposé à cette lueur dans la même fente : c'est lui,
et lui seul, qui suit le niveau de la piste, dans la couleur de la piste.

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/03-sons-tranches.js` | `dmqHue`, `dmqColor`, `dmqGainK` ; `--led` = couleur de FREQ, `--ledk` = intensité de GAIN, journalisé par piste |
| `interface/matieres/faders-boutons.css`, `interface/matieres/photo.css` | opacités de `.fled` et `.fspill` recalibrées sur l'intensité de GAIN (variation plus lisible) |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblé / reconstruit |

Vérifié en Chrome headless : pour T1 63 Hz / −18 dB, T2 250 Hz / 0 dB, T3 1 kHz / +6 dB
et T4 4 kHz / +18 dB, les styles calculés donnent respectivement
`hsl(21…)/0,10`, `hsl(48…)/0,50`, `hsl(145…)/0,67` et `hsl(205…)/1,00` sur `--led`/`--ledk`,
avec les opacités de `.fled` correspondantes ; aucune erreur JS, capture d'écran
contrôlée.

## 18. Écran vide à gauche dans le grand écran d'édition (2026-12-18)

La zone libre de la colonne gauche du grand écran d'édition (écran PISTES, paysage)
est désormais occupée par un **écran vide** : un panneau de la même matière que les
autres écrans (fond `--fond-dalle`, filet `rgba(var(--amb-rgb), .38)`), sans contenu,
qui s'étend du titre de la piste jusqu'au bas de la dalle, à gauche du graphe et de
la matrice 8×8. Le graphe et la matrice gardent leur position ; le bouton `XY`
continue de remplacer les molettes.

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | nouvel élément `.ed-vide` dans `.ed-left` ; `el._p4` le remet en place au retour du mode 4 PISTES |
| `interface/style.css` | règle `html:not(.p4) .scr.pistes .ed-left .ed-vide` : `flex: 1`, bordure, fond de dalle, sans interaction |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblé / reconstruit |

Vérifié en Chrome headless (1180 × 820) : la dalle d'édition mesure 1088 × 410 px ;
la colonne gauche 420 × 384 px ; `.ed-vide` occupe 420 × 358 px sous le titre
(`.ed-head` 420 × 20 px), sans chevaucher le graphe (x 494, largeur 252) ni la
matrice (x 756, 364 × 364). Élément sans texte ni enfant, aucune erreur JS, capture
d'écran contrôlée.

## 19. Écran 3D · Cube Visualization (2026-12-18)

L'écran de la colonne gauche créé au §18 n'est plus vide : il affiche un **visualiseur
3D** inspiré du Torso S-4 — un cube filaire blanc fixe (aucune rotation, aucune mise
à l'échelle) sans cadre ni fond propre (voir §23), avec un plan flottant translucide à
l'intérieur (le graph de la piste y est désormais plaqué, voir le §20). Rendu en
canvas 2D (pas de WebGL), sans dépendance.

### 19.1 Mapping avec les réglages réels de TAMBOUR

TAMBOUR n'a pas les paramètres TIME / SPREAD / SIZE / REVERB / DAMP du Torso S-4 :
le visualiseur utilise donc les réglages les plus proches, sans inventer de
paramètres d'interface.

| Visualiseur / paramètre | Réglage TAMBOUR | Effet |
|---|---|---|
| **FADER (profondeur)** | fader de la piste choisie : `PAGES.faderId(PAGES.cur(), ST.sel)` (`lvl:` = NIVEAU sur la plupart des pages, `morph:` sur MORPHING) | position Z de la fenêtre : fader 0 % près de la face arrière, 100 % près de la face avant ; glisser dans le cube règle ce fader ; le **TIME** du Torso n'est plus mappé |
| **SPREAD** | piste choisie : `spread` (NAPPE) sinon `img` (IMAGE) sinon `pan` | largeur de la fenêtre flottante (1,25 à 2,15 fois sa hauteur) ; **son angle reste fixe** face à la caméra |
| **SIZE** | niveau de la piste choisie (`lvl:` = `level` / `mix.level`) | échelle du plan ; au niveau maximum, la fenêtre remplit la face du cube ; le graph est étiré à la taille de la fenêtre (§24) |
| **REVERB** | `rev.ret` (retour de réverb) | opacité du plan (0,90 → 0,28) + halo de copies agrandies et flou `shadowBlur` |
| **DAMP** | `rev.damp` (amortissement de réverb) | couleur du plan : `#00FFFF` → `#000033` (et second ton `#0066CC` → `#00001A`) |
| **TILT / SLOPE** | absent de TAMBOUR | plan horizontal (non implémenté) |
| **densité / grain** | niveau instantané de la piste (`TB.level(sel)`) | intensité du halo et de l'ombre portée du plan |

Règles suivies : le cube reste statique ; le plan répond à plusieurs réglages à la
fois ; tous les mouvements sont lissés (~130 ms) ; les arêtes du cube pulsent
légèrement pendant la lecture ; le halo du plan suit le niveau instantané. Le
visualiseur disparaît avec la colonne gauche en mode 4 PISTES, pendant le choix des
sons et sur la page CLAVIER. Il est redessiné une image sur deux en mode léger et sa
résolution est plafonnée à 1,5 × la taille CSS.

### 19.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | canvas `.cube-cv` dans `.ed-vide` ; `CUBE`, `cubeParam`, `drawCube` (caméra fixe, cube 12 arêtes, plan, dégradés, halo, lissage) |
| `sources/ui/ui-pistes/02-matrice.js` | appel `drawCube` dans la boucle de l'écran PISTES, hors mode 4 PISTES et une image sur deux en mode léger |
| `interface/style.css` | `.ed-vide` : fond `#0A1628`, filet bleu, canvas plein cadre |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblé / reconstruit |

### 19.3 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| canvas `.cube-cv` dans la zone gauche | 418 × 356 px à l'écran (1180 × 820), fond `rgb(10, 22, 40)` |
| rendu | pixels clairs et cyan présents (cube + plan) ; capture contrôlée à l'œil |
| `rev.ret = 0,9` et `rev.damp = 0,9` | plan estompé et viré au bleu nuit, conforme au mapping |
| `TB.play()` puis phase de mesure 0,50 | plan déplacé au centre, taille intermédiaire, dans le cube |
| erreurs JS | aucune |
| `node outils/verifier.js` | app complète, 81 scripts valides |

À valider sur l'iPad : fluidité du rendu à 60 images/s (ou demi-cadence en mode léger)
et lisibilité du plan sur l'écran de la colonne gauche.

## 20. Graph plaqué sur le plan du cube (2026-12-18)

Le graph de la piste (onde + enveloppe) n'est plus affiché dans un rectangle séparé
en paysage : il est **plaqué sur le plan flottant à l'intérieur du cube**. Le panneau
du cube devient le seul affichage du graph ; l'ancien rectangle de graph laisse la
place libre à droite du cube (le mode 4 PISTES et la page CLAVIER gardent leur propre
affichage).

### 20.1 Comportement

- Les canevas `scope` et `env` continuent d'être dessinés par `drawScope()` et
  `drawEnv()` ; leur rectangle d'affichage `edImg` est simplement masqué en paysage
  par `html:not(.p4) .scr.pistes .ed-left .ed-img { display: none; }`. En mode 4 PISTES,
  `edImg` est déplacé dans la boîte portrait et reste visible normalement.
- Le plan devient un **rectangle au format du graph** (≈ 1,8:1). Le graph y est projeté
  par transformation affine des trois coins (haut-gauche, haut-droite, bas-gauche),
  puis découpé au contour du plan. Le fond du plan est assombri et teinté du dégradé
  cyan → bleu (DAMP) pour que les traits du graph restent lisibles.
- La fenêtre flottante garde un **angle fixe face à la caméra** : elle ne pivote plus.
  `SPREAD` règle sa largeur (de 1,25 à 2,15 fois sa hauteur) au lieu de changer son
  orientation ; sa profondeur n'est plus pilotée par `TIME` mais par le fader de la
  piste choisie (voir §21).
- Le réglage RÉGLAGES › FORME D'ONDE = CACHÉE masque aussi le graph sur le plan.
- Le halo de réverb, la couleur DAMP, le niveau instantané et la pulsation des arêtes
  du cube sont inchangés (voir §19).

### 20.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | plan rectangulaire 1,8:1, texture `scope` + `env` par transformation affine et découpe, fond teinté, `ST.onde` |
| `interface/style.css` | masquage du rectangle de graph en paysage (`ed-img { display: none }`) |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblé / reconstruit |

### 20.3 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| rectangle de graph en paysage | `getComputedStyle(.ed-img).display === 'none'` ; les canevas `scope`/`env` restent dessinés (76 975 pixels non vides) |
| graph sur le plan | captures à SPREAD = 0 (fenêtre étroite) et SPREAD = 1 (fenêtre large), angle fixe : le tracé de l'enveloppe et les repères verticaux sont visibles dans le cube |
| centre de lecture | phase 0,50 : plan au centre, graph projeté lisible |
| erreurs JS | aucune ; `node outils/verifier.js` : app complète |

Captures de contrôle : `.dsh-tmp/graph-plane-default.png` et
`.dsh-tmp/graph-plane-center.png`.

## 21. Fader de la piste par la profondeur du cube (2026-12-18)

La profondeur de la fenêtre flottante n'est plus liée à la position dans la mesure ni
à l'amplitude du graph : elle suit le **fader de la piste choisie** (celui qui est
dessous, sur les tranches : `NIVEAU` sur la plupart des pages, `SON A → SON B` sur
MORPHING). La fenêtre avance (+Z) quand le fader monte et recule (−Z) quand il baisse.

### 21.1 Comportement

- **Valeur** : `PAGES.faderId(PAGES.cur(), ST.sel)` (0…1), lue par `CTRL.get01()`.
  Profondeur Z = `(valeur − 0,5) × 1,9` : fader à 0 % près de la face arrière, 50 % au
  centre, 100 % près de la face avant. Le fader garde sa propre sauvegarde et son automatisation
  habituelles (aucun nouveau réglage d'interface n'est créé).
- **Geste** : glisser dans le cube (pointerdown / pointermove / pointerup sur le
  canvas). Le déplacement du doigt est projeté sur la direction écran de la
  profondeur +Z du cube : glisser vers l'avant monte le fader, vers l'arrière le
  baisse. La modification passe par `CTRL.set01(id, x, 'ui')`, comme un glissement
  du fader à l'écran ; le chapeau du fader et le son suivent immédiatement, et
  `CTRL.gestureEnd()` est appelé au relâché.
- **Graph** : le graph n'est plus agrandi ni réduit en dB ; il reste plaqué sur la
  fenêtre comme au §20. L'ancien réglage `ST.dbCube` a été retiré.
- **Angle / largeur / taille** : l'angle de la fenêtre reste fixe face à la caméra ;
  `SPREAD` règle sa largeur ; `SIZE` continue de suivre le niveau (`lvl:`) de la
  piste. Le beat ne sert plus qu'à la pulsation des arêtes.
- **Lecture** : `FADER  70 %` (texte du fader en cours, via `CTRL.text(id)`) en haut
  à gauche ; rappel discret `GLISSER · FADER` en bas. La zone est un `role="slider"`
  avec `aria-valuemin="0"`, `aria-valuemax="100"` et `aria-valuenow` mis à jour.

### 21.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | profondeur = fader (`cubeFader`, `CUBE.fv`), glissement → `CTRL.set01` du fader, lecture `FADER`, retrait de l'échelle dB du graph, `aria-valuenow` 0–100 |
| `interface/controle.js` | retrait du réglage `dbCube` qui avait été ajouté puis abandonné (aucune trace dans les préférences) |
| `interface/style.css` | `.ed-vide` et `.cube-cv` : `pointer-events: auto`, `cursor: move`, `touch-action: none`, `user-select: none` |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblé / reconstruit |

### 21.3 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| départ (page MIXEUR, T6) | `lvl:5 = 0,55` (55 %), chapeau à `top: 72,6 px`, `aria-valuenow = 55`, aucun `ST.dbCube` |
| glissement vers l'avant (+Z, 80 px droite + 40 px bas) | `lvl:5 = 0,969` (97 %), chapeau à `top: 27,4 px`, `aria-valuenow = 97`, fenêtre avancée |
| glissement inverse (−140 px, −70 px) | `lvl:5 = 0,236` (24 %), chapeau à `top: 106,5 px`, `aria-valuenow = 24`, fenêtre reculée |
| graph | plus d'agrandissement en dB : même échelle au départ et après glissement |
| erreurs JS | aucune ; `node outils/verifier.js` : app complète (81 scripts valides) |

Captures de contrôle : `.dsh-tmp/fader-cube-0.png`,
`.dsh-tmp/fader-cube-up.png` et `.dsh-tmp/fader-cube-down.png`.
Les captures `db-*.png` correspondent à l'essai abandonné du gain du graph.

## 22. Fenêtre plein cadre au gain maximum (2026-12-18)

Quand le gain (le fader de niveau) est au maximum, la fenêtre flottante **remplit la
face du cube**. La profondeur du fader va aussi jusqu'aux faces avant/arrière.

### 22.1 Comportement

- **Taille** : demi-hauteur = `0,96 × (0,18 + 0,82 × niveau)` ; demi-largeur =
  `min(0,96, demi-hauteur × format SPREAD)`. Les deux dimensions sont plafonnées
  **séparément** à ±0,96 (la face du cube). À 100 % de niveau, hauteur et largeur
  atteignent toutes deux 0,96 : la fenêtre remplit la face entière (elle devient
  carrée à ce moment-là, quel que soit SPREAD). En dessous, la largeur peut
  saturer avant la hauteur.
- **Profondeur** : `z = (fader − 0,5) × 1,9` : 0 % près de la face arrière (−0,95),
  50 % au centre, 100 % près de la face avant (+0,95).
- **Graph** : il est étiré à la taille exacte de la fenêtre flottante (voir §24), donc
  à 100 % il remplit aussi la fenêtre carrée.
- Les autres réglages sont inchangés : angle de fenêtre fixe, largeur par SPREAD,
  taille par le niveau, profondeur par le fader, opacité/couleur par la réverb,
  profondeur réglable en glissant dans le cube.

### 22.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | échelle demi-hauteur/demi-largeur plafonnée séparément, profondeur ×1,9 ; le graph est ensuite étiré à la fenêtre (§24) |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

### 22.3 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| fader T6 réglé à 100 % | `lvl:5 = 1`, `aria-valuenow = 100`, chapeau du fader à `top: 24 px` |
| fenêtre | carrée, atteint les bords de la face du cube (capture `fader-max.png`) |
| graph | étiré à la taille de la fenêtre carrée (voir §24) |
| erreurs JS | aucune ; `node outils/verifier.js` : app complète (81 scripts valides) |

Capture de contrôle : `.dsh-tmp/fader-max.png`.

## 23. Sans cadre ni fond derrière le cube (2026-12-18)

Le panneau du cube n'a plus de cadre ni de fond propre : le cube et la fenêtre du
graph flottent directement sur la dalle de l'écran d'édition.

- `interface/style.css` : `.ed-vide` passe à `border: 0` et `background: transparent` ;
  le canvas `.cube-cv` est transparent.
- `sources/ui/ui-pistes/01-edition.js` : `drawCube()` ne remplit plus le fond
  radial `#0e2238 / #0A1628 / #050c17` ; il fait `clearRect(0, 0, cw, ch)` à chaque
  image. Le canvas passe de 418 × 356 à 420 × 358 px (les 2 px de bordure en moins).
- Le cube filaire, le plan/graph, le halo, la lecture `FADER` et le rappel de geste
  restent inchangés.

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | `clearRect` à la place du fond radial |
| `interface/style.css` | `.ed-vide` sans bordure ni fond ; `.cube-cv` transparent |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

Vérifié en Chrome headless : capture `graph-plane-default.png` (cube sur fond de
dalle, sans panneau bleu) ; aucune erreur JS ; `node outils/verifier.js` : app
complète (81 scripts valides).

## 24. Graph ajusté à la taille de la fenêtre flottante (2026-12-18)

Le graph ne garde plus ses proportions avec des bandes sombres : il est **étiré à la
taille exacte de la fenêtre flottante**. Les canevas `scope` + `env` sont de nouveau
projetés sur les trois coins de la fenêtre (haut-gauche, haut-droite, bas-gauche),
sans letterboxing. Quand la fenêtre devient carrée à 100 % de gain, le graph occupe
donc tout le carré.

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | suppression de l'ajustement aux proportions ; transformation affine directe du graph sur la fenêtre |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

Vérifié en Chrome headless : fader T6 à 100 % (`lvl:5 = 1`, `aria-valuenow = 100`),
fenêtre carrée plein cadre et graph qui la remplit entièrement, sans bande sombre
(capture `fader-max.png`) ; aucune erreur JS ; `node outils/verifier.js` : app
complète (81 scripts valides).

## 25. Double-tap sur le graph : sortie du cube en zoom avant (2026-12-18)

Un **double-tap / double-clic sur le graph** lance une animation : la face avant
quitte la vue 3D, pivote et zoome vers l'avant jusqu'à remplir tout le panneau du
cube (vue 2D à plat). Un second double-tap ramène le cube 3D.

### 25.1 Comportement

- **Animation** : `CUBE.flat` bascule 0 ↔ 1 ; `CUBE.f` suit un **ressort
  sous-amorti** (`f'' = 220·(cible − f) − 18·f'`, pas de 33 ms au plus) : la face
  dépasse légèrement sa cible puis rebondit. Les quatre coins de la fenêtre sont
  interpolés de leur position 3D projetée (`q3`) vers le rectangle du panneau
  (`q2`, 1 px de marge) avec `ef = f` (qui peut donc sortir de 0…1 : c'est le
  rebond). Le graph est projeté sur ce quadrilatère à chaque image.
- **Cube animé** : le fondu des arêtes suit `1 − cf²`. Le double-tap déclenche en
  plus un **rebond magnétique** amorti (`kick = e^(−5t)·cos(14t)`) : le cube est dilaté
  de `1 + 0,12·kick` et pivote de `0,11·kick` rad. En permanence, le cube a une
  petite respiration (±1,5 % d'échelle, ±0,025 rad de lacet) ; la fenêtre flottante,
  elle, garde son angle.
- **Geste** : un tap = pointerup sans déplacement (< 8 px) et de moins de 400 ms ;
  deux taps à moins de 450 ms et à moins de 48 px l'un de l'autre, **à l'intérieur du
  polygone courant de la fenêtre** (`CUBE.q`, test par produits vectoriels),
  déclenchent le double-tap. Un glissement de plus de 8 px reste le réglage du fader
  (le déplacement est projeté sur la profondeur +Z, comme au §21).
- **Textes** : en 3D le rappel devient `GLISSER · FADER · 2× TAP 3D` ; en 2D il
  devient `2× TAP · RETOUR 3D`. La lecture `FADER xx %` reste en haut à gauche.
- Le mode 2D n'est pas enregistré : un rechargement de l'application revient au
  cube 3D.

### 25.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | `CUBE.flat`, `CUBE.f`, `CUBE.fvel`, `CUBE.kickT`, `CUBE.q` ; ressort sous-amorti, interpolation des coins, fondu du cube, rebond magnétique + respiration du cube, double-tap (hit-test sur le graph), seuil de glissement à 8 px, textes 3D/2D |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

### 25.3 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| pixel du coin (4, 4) du canvas avant | alpha `0` (transparent) |
| double-tap synthétique au centre du graph, après animation | alpha `179`, fenêtre 2D qui remplit le panneau (capture `graph-2d.png` ; milieu `graph-2d-mid.png`) |
| second double-tap, retour 3D | alpha `0`, cube et fenêtre 3D retrouvés (capture `graph-3d-return.png`) |
| rebond du double-tap | captures à ~55 ms, ~125 ms, ~265 ms et ~965 ms après le double-tap (`bounce-55.png` … `bounce-965.png`) : le cube est encore visible et incliné pendant que la face zoome puis rebondit |
| glissement toujours fonctionnel | seuil 8 px ; le glissement du fader reste géré par le même canal (test du §21) |
| erreurs JS | aucune ; `node outils/verifier.js` : app complète (81 scripts valides) |

Captures de contrôle : `.dsh-tmp/graph-2d-mid.png`, `.dsh-tmp/graph-2d.png`,
`.dsh-tmp/graph-3d-return.png`, `.dsh-tmp/bounce-55.png`, `.dsh-tmp/bounce-125.png`,
`.dsh-tmp/bounce-265.png`, `.dsh-tmp/bounce-965.png`.

## 26. PRESETS DE DÉMASQUAGE PAR TYPE DE MUSIQUE (2026-12-18)

Le démasquage reçoit **12 presets de mixage orientés par type de musique** :
POP, ROCK, HIP-HOP, ÉLECTRO, TECHNO, DNB, MÉTAL, JAZZ, CLASSIQUE, REGGAE,
LO-FI et NEUTRE. Chaque preset règle en un seul geste :

- l'état du démasquage (marche) et sa **QTÉ globale** ;
- la **priorité des 8 pistes**, calculée selon leur famille ;
- la **cloche manuelle** de chaque piste (fréquence + gain), avec des creusements
  sur les rôles de fond typiques du genre (nappes, claviers, cymbales, percussions…).

La famille d'une piste est lue dans son moteur, sans supposer un ordre fixe des
pistes : BATTERIE → grosse caisse, caisse claire, cymbale, clap, tom ou percussions
(selon la famille de l'algorithme) ; BASSLINE et TB-303 → basse ; VOIX, TTS et
ANIMAUX → voix ; NAPPES → nappe ; FM et ACOUSTIQUE → clavier ; le reste → autre.
Les valeurs sont un point de départ : un réglage manuel reste possible après le
preset. **NEUTRE** remet le démasquage en marche à 60 % avec les priorités de base
et sans cloche manuelle.

L'application passe par `TB.dmq.set({ on, q, prio, pistes })` : les 8 cloches et
les réglages globaux sont posés dans le **même pas d'historique**, donc annulables
ensemble par ANNULER ; le preset est ensuite sauvegardé. Les presets sont visibles
dans **EFFETS ▸ MOTEUR ▸ DÉMASQUAGE** (une puce par genre) et dans
**RÉGLAGES ▸ AUDIO** (rangée PRESET DE MIXAGE).

### 26.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/presets-demasquage.js` | nouveau : données des 12 presets, détection de famille, `construire(id)`, `appliquer(id)` |
| `sources/moteur/30-demarquage.js` | `dmqSet` accepte `pistes` (8 × `{ f, g }`) pour poser les cloches manuelles avec le démasquage global |
| `interface/ui-effets.js` | rangée de puces de presets sur la page DÉMASQUAGE, mise en évidence du dernier preset choisi |
| `interface/ui-reglages.js` | rangée PRESET DE MIXAGE dans RÉGLAGES ▸ AUDIO + texte d'aide |
| `index.html` | chargement de `interface/presets-demasquage.js` avant `interface/ui-effets.js` |
| `moteur/moteur.js`, `tambour-batterie.html` | réassemblé / reconstruit |

### 26.2 Vérifications faites ici (Windows, 2026-12-18)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées ; app complète (82 scripts valides) |
| contrôle Node des profils | 12 profils, 8 priorités entières 1–5, fréquences 20 Hz–20 kHz, gains −18…+18 dB |
| Chrome headless + CDP | 12 puces présentes dans EFFETS ▸ MOTEUR ▸ DÉMASQUAGE, rangée maîtresse cachée, rangée démasquage visible |
| application de TECHNO sur le kit par défaut | `on=1`, `q=0,70`, priorités `[2,3,5,5,2,3,3,2]`, cloche NAPPE à 1 kHz / −2 dB |
| ANNULER après un preset | démasquage et cloches reviennent ensemble à l'état précédent |
| RÉGLAGES ▸ AUDIO | rangée PRESET DE MIXAGE avec les 12 boutons |
| erreurs JS | aucune |

## 27. VUE MÈTRE — VU-mètre intégré dans la fente des faders (2026-12-18)

Dans l'écran PISTES (page MIXEUR et les autres pages à tranches, paysage et mode
4 PISTES), chaque fente de fader porte désormais un **VU-mètre** : une barre
lumineuse segmentée monte du bas de la fente jusqu'au niveau de la piste. Sa
couleur est celle de la piste (T1…T8 : rouge, orange, jaune, vert, cyan, bleu,
violet, rose), portée par `--vu-c` sur `.fzone` (valeur `ROWC[i]`) ; elle ne
dépend pas du démasquage. La lueur de démasquage du §17.4 (couleur = FREQ.,
intensité = GAIN) reste le fond de la fente ; le VU est dessiné par-dessus, sous
le chapeau du fader.

- **Échelle** : −48 dB (fente éteinte) à 0 dB (fente pleine). Attaque rapide
  (55 % de l'écart par image) et retombée lente (10 % par image, seuil 0,002)
  pour rester lisible.
- **Géométrie** : la barre reprend exactement la fente de la planche — matière
  FADERS ET BOUTONS : x 38, bas 26, largeur 8, hauteur 134 px ; matière PHOTO :
  x 56, bas 13, largeur 10, hauteur 160 px — via `--vu` (0–1) et `--vu-h`.
- **Affichage seul** : aucun réglage, aucun MIDI ; la barre est mise à jour à
  chaque image dans la boucle de la tranche (comme le petit graphe de forme d'onde).
- **Mode MORPHING** (son A → son B) : la **fente reste entièrement éclairée** sur
  toute sa hauteur ; c'est le **chapeau du fader** qui repère la position A → B
  (le fader règle `morph:<piste>`). La teinte de toute la fente (et de son halo)
  glisse avec le chapeau : **toute blanche en A** (chapeau en bas), **toute
  orange (#FF8A1E) en B** (chapeau en haut), mélange continu entre les deux
  (`rgb(255, 255−117x, 255−225x)`). La barre ne suit plus le niveau sonore sur
  cette page ; la couleur de la piste ne s'y applique plus.

### 27.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/03-sons-tranches.js` | élément `.fvu` dans `.fzone`, `--vu-c` = `ROWC[i]` ; calcul du niveau (TB.level), attaque/retombée, `--vu` ; en MORPHING `morphColor(x)` (blanc → orange) posé dans `--vu-c` et `--led`, `--vu` = 1 (fente pleine) |
| `interface/matieres/photo.css` | règle `.fvu` (position, segments, couleur de la piste, hauteur `calc(var(--vu) × var(--vu-h))`) ; règle `.scr.pistes.pg-morph .fvu` : teinte unique `var(--vu-c)` (blanc en A → orange en B) |
| `interface/matieres/faders-boutons.css` | géométrie `.fvu` sur la fente de la planche (x 38, bas 26, largeur 8, `--vu-h: 134px`) ; le halo `.fspill` suit `--led` (= teinte morph en MORPHING) |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblé / reconstruit |

### 27.2 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées ; app complète (82 scripts valides) |
| 8 tranches | 8 éléments `.fvu` présents, un par fente ; hauteur 0 et `--vu` 0.000 au repos |
| lecture d'un motif (`TB.play()`) | niveaux −89 à −24 dB ; barres de 0 à 82,8 px ; `--vu-c` = `#FF4040`, `#FF8A1E`, `#FFD21C`, `#46E04A`, `#1FD6EA`, `#3D7DFF`, `#A55CFF`, `#FF4FB8` (couleurs des pistes) |
| rendu | fond segmenté (dégradé répétitif 4 px / 1 px) visible, barre dans la fente, sous le chapeau |
| erreurs JS | aucune |
| capture d'écran | contrôlée (barres colorées visibles dans les fentes des 8 tranches) |
| MORPHING (`PAGES.go('morph')`, `TB.play()`), positions `morph:0…7` = 0 · 0,25 · 0,5 · 0,75 · 1 · 0 · 0,1 · 0,9 | les 8 fentes sont pleines (`--vu` = `1.000`, hauteur 134 px) ; `--vu-c` et `--led` = `rgb(255,255,255)`, `rgb(255,226,199)`, `rgb(255,197,143)`, `rgb(255,167,86)`, `rgb(255,138,30)`, `rgb(255,255,255)`, `rgb(255,243,233)`, `rgb(255,150,53)` ; inchangé 900 ms plus tard malgré des niveaux qui varient ; aucune erreur JS ; capture contrôlée |
| retour sur MIXEUR en lecture | `--vu-c` revient aux couleurs de piste (`#FF4040`, `#FF8A1E`…) ; `--vu` suit de nouveau le niveau et change d'un relevé à l'autre |

## 28. TRANCHES 10 ms · matrice dans le grand graphe (2026-12-18)

Quand la piste sélectionnée est **ÉCHANTILLONS** avec le mode **TRANCHES 10 ms**
(`p.tranches = 1`) et qu'un sample avec audio est chargé, le **grand graphe de
l'écran 8 PISTES** (celui plaqué sur le plan du cube et la vue 2D) affiche à la
place des huit formes d'onde la **matrice des tranches de 10 ms de cette piste** :
grille 8 × 8, soit jusqu'à **64 tranches** par piste. Une case remplie = une
tranche disponible (numérotée), la tranche courante (`p.slice`) est encadrée en
blanc, les cases au-delà du nombre de tranches restent éteintes. La couleur est
celle de la piste ; le nom du sample et `#tranche / total` sont rappelés.

- **Affichage seul, sans assignation** : la matrice ne répond à aucun geste de
  tranche (pas de sélection, pas de déclenchement, pas de cible MIDI) et ne
  modifie ni la piste, ni sa banque, ni ses pads. Le glissement du fader dans le
  cube et le double-tap 2D ⇄ 3D restent ceux du graphe.
- Hors mode TRANCHES (ou si aucun sample n'est chargé), le graphe habituel
  revient immédiatement.
- Le calque d'enveloppe (`.env`) n'est pas superposé à la matrice.

### 28.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js` | `sliceGraphState()` (banque, zone, buffer → nombre de tranches, plafonné à 64), `drawSliceMatrix()`, branche en tête de `drawMorph()` |
| `sources/ui/ui-pistes/01a-cube-visualiseur.js` | pas de dessin de l'enveloppe sur le plan quand la matrice des tranches est affichée |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruit |

### 28.2 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées ; app complète (82 scripts valides) |
| sample de 0,4 s (22 050 Hz) sur T5 en ÉCHANTILLONS + TRANCHES 10 ms, `slice = 12` | matrice affichée dans le grand graphe du cube : 40 tranches sur 64, tranche 13 encadrée ; capture `.dsh-tmp/slice-graph.png` |
| retour en mode PADS (`tranches = 0`) | le graphe habituel revient ; capture `.dsh-tmp/slice-graph-off.png` |
| erreurs JS | aucune |

## 29. DEUXIÈME MATRICE À GAUCHE · DOUBLE-TAP SUR LE CUBE EN ÉCHANTILLONS (2026-12-18)

Quand la piste choisie est **ÉCHANTILLONS** et qu'on **double-tape sur le cube**
(bascule 2D à plat), le graphe (cube filaire, plan et ondes) s'efface : la colonne
de gauche devient une **deuxième matrice 8 × 8**, celle des **tranches de 10 ms** du
sample de la piste (jusqu'à 64 tranches), à gauche de la matrice des pas. La matrice
reprend **le dessin exact de la matrice des pas** : même repère de référence 432,
mêmes cellules carrées, même écart (6), mêmes bordures (2, et 4 pour la case
courante), mêmes teintes d'écran (`CTRL.rgba('.16')`, `.09`, `.38`, `.12`), même
halo. Les tranches disponibles sont des cases teintées et encadrées (comme la
longueur de la matrice des pas), la tranche courante (`p.slice`) est pleine en blanc
(comme la tête de lecture), les cases au-delà du nombre de tranches restent éteintes.
Aucun texte interne (ni titre, ni pied, ni numéro). La colonne de gauche occupe
désormais les deux rangées de la grille comme la matrice des pas : les deux matrices
ont exactement la même taille (364 × 364 px dans la vérification ci-dessous).

- **Déclenchement** : le double-tap sur le cube, en piste ÉCHANTILLONS, et seulement
  à ce moment (en 3D, le cube et la liste PARAMÈTRES restent affichés). Le fondu
  suit l'animation du zoom (`CUBE.f`) ; un second double-tap revient au cube 3D et
  au graphe.
- **Toujours la même matrice** : elle s'affiche que la piste soit en PADS ou en
  TRANCHES 10 ms ; le comportement du §28 en 3D (matrice des tranches dans le grand
  graphe quand `p.tranches = 1`) est inchangé.
- **Lecture seule** : aucun geste de tranche, aucune sélection, aucun MIDI ; seuls
  le glissement du fader dans le cube et le double-tap 2D ⇄ 3D restent actifs. La
  liste PARAMÈTRES (dans l'espace libre entre la colonne gauche et la matrice) et
  les huit tranches du bas sont inchangées.
- **Hors ÉCHANTILLONS** : les autres types de piste gardent la vue 2D du graphe.

### 29.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js` | `flatSliceState()` (piste ÉCHANTILLONS + vue à plat → tranches du sample), `drawFlatSliceMatrix()` (même dessin que la matrice des pas : cellules, écart, bordures, teintes, halo ; fondu `CUBE.f`) |
| `sources/ui/ui-pistes/01a-cube-visualiseur.js` | appel de `drawFlatSliceMatrix()` dans `drawCube()` quand la deuxième matrice est active (le graphe est alors recouvert) |
| `interface/style.css` | `.ed-left` passe en `grid-row: 1 / span 2` en paysage : la colonne gauche a la même hauteur que la matrice des pas |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruit |

### 29.2 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées ; app complète (82 scripts valides) |
| `node outils/tester.js` | 10 suites de tests réussies |
| sample de 0,4 s (22 050 Hz) sur T5, `slice = 12`, en PADS : double-tap sur le cube | le graphe laisse place à la matrice 8 × 8 : 40 tranches disponibles (cases teintées/encadrées), tranche 13 pleine en blanc, aucune déformation ; capture `.dsh-tmp/flatmat-flat-pads.png` |
| même sample en TRANCHES 10 ms : double-tap sur le cube | même deuxième matrice ; capture `.dsh-tmp/flatmat-flat-tranches.png` |
| mesure des deux matrices (CDP) | canevas du cube 420 × 364 ; grille gauche 364 × 364 ; matrice des pas 364 × 364 ; même haut (y = 60) |
| second double-tap | retour au cube 3D et au graphe (`alpha` du coin du canevas de 255 à 0) |
| piste non ÉCHANTILLONS (T1 FM) : double-tap | la vue 2D du graphe reste affichée ; capture `.dsh-tmp/flatmat-flat-nonsample.png` |
| erreurs JS | aucune |

## 30. TRANCHES 10 ms · MATRICE JOUABLE ET ASSIGNÉE (2026-12-18)

La matrice 8 × 8 des tranches de 10 ms du sample choisi n'est plus un simple
affichage : **chaque case k (1 à 64) est assignée à la tranche k du sample de la
piste** (note `racine + k - 1` du clavier de la piste, 64 tranches au plus par
piste). Toucher une case la choisit (`p.slice = k - 1`) et la joue tout de suite ;
glisser d'une case à l'autre enchaîne les tranches et relâche la précédente. Une
case sans tranche (au-delà du nombre de tranches du sample) ne déclenche rien.

- **Deux matrices** : la matrice du grand graphe de l'écran 8 PISTES (piste
  ÉCHANTILLONS en mode TRANCHES 10 ms) et la deuxième matrice de la colonne de
  gauche (double-tap sur le cube, piste ÉCHANTILLONS en PADS ou en TRANCHES).
  Le test de la case suit exactement le dessin : grille du canevas `scope` pour
  le grand graphe (inversion du quad `CUBE.q`), grille de
  `drawFlatSliceMatrix()` pour la deuxième matrice.
- **Le reste du cube garde ses gestes** : le glissement du fader et le double-tap
  2D ⇄ 3D restent actifs en dehors des cases de tranches.
- **PADS → TRANCHES** : toucher une case en mode PADS fait d'abord passer la piste
  en TRANCHES 10 ms (`p.tranches = 1`), puis joue la tranche ; un message
  « Tn · TRANCHES 10 ms » le signale.
- **Par piste** : l'assignation suit la piste choisie (`ST.sel`) et son sample
  (`p.bank`, `p.smp`) ; la tranche courante reste `p.slice`, sauvegardée avec le
  projet.

### 30.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01a-cube-visualiseur.js` | geste de tranche sur le canevas du cube (`cubeSlice` : appui, glissement, relâchement) avant le geste du fader ; toucher une case au lieu de régler le fader |
| `sources/ui/ui-pistes/01b-cube-morph.js` | `flatSliceCellAt()`, `scopeSliceCellAt()`, `cubeInvQuad()`, `cubeSliceCellAt()`, `sliceMatrixHit()` ; pied du grand graphe « TOUCHER = JOUER » |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

### 30.2 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées ; app complète (82 scripts valides) |
| `node outils/tester.js` | 10 suites de tests réussies |
| sample de 0,4 s (22 050 Hz) sur T5 en ÉCHANTILLONS + TRANCHES 10 ms | matrice du grand graphe affichée ; toucher la case centrale k = 18 → `p.slice = 18` |
| double-tap sur le cube puis toucher la case 12 de la deuxième matrice | `p.slice = 12` ; capture `.dsh-tmp/assign-flat-12.png` |
| glisser 20 → 21 → 34 sur la deuxième matrice | `p.slice = 34` (la tranche suit le doigt) |
| piste en PADS (`tranches = 0`), toucher la case 7 de la deuxième matrice | la piste passe en TRANCHES 10 ms et `p.slice = 7` |
| erreurs JS | aucune |

## 31. CINÉMATIQUE DE DÉMARRAGE — NOIR → ACCUEIL TAMBOUR + SON SIGNATURE → MIXEUR (2026-12-18)

Au lancement, l'application ne montre plus l'écran « TOUCHER POUR DÉMARRER » : un **voile noir**
couvre tout tant que l'application n'est pas construite, puis l'**écran d'accueil TAMBOUR** (le
CRT `TAMBOUR`) s'affiche pendant le chargement du moteur et le **son signature**. Une fois tout
prêt (moteur chargé, son signature joué), l'écran d'accueil s'efface et le **MIXEUR** apparaît.

- **Rien avant TAMBOUR** : `#ecran-noir` et `#crt-boot` sont placés **hors de `#app`**, au niveau
  du `<body>`, pour passer au-dessus de tout — y compris du bouton `PAD` de `pad-k16.js`
  (`z-index: 99999`, ajouté au `<body>` sur PC). L'écran d'accueil capte les touches pendant
  toute la cinématique (aucun réglage caché ne peut être touché par erreur).
- **États de l'écran d'accueil** : `CHARGEMENT…`, `MESURE DE L’iPAD…`, `RÉGLAGE DU TAMPON…`,
  `DÉMARRAGE DU MOTEUR…`, puis `SON SIGNATURE`. En cas d'échec audio, `ERREUR AUDIO` et l'aide
  `file://` / adresse non sécurisée s'affichent sous le mot TAMBOUR (`#crt-boot-err`).
- **Son sans geste** : le moteur ne bloque plus dans `TB.init()` sur `ctx.resume()` (qui reste en
  attente sans geste dans un navigateur). Si le contexte est encore suspendu à la fin du
  chargement, l'écran d'accueil affiche `TOUCHER POUR LE SON` et le premier toucher relance le
  contexte ; le son signature part alors, puis le MIXEUR.
- **Son signature** : l'accord + la voix « TAMBOUR » se jouent sur l'écran d'accueil. La
  transition vers le MIXEUR attend la fin du son (au plus 1,6 s). `SON SIGNATURE` coupé dans
  RÉGLAGES : le MIXEUR arrive immédiatement après le chargement.
- **Page d'arrivée** : le rôle par défaut (`BOÎTE À RYTHMES`, départ `mix`) arrive sur le MIXEUR
  (`PAGES.cur()` = `mix`, `ST.tab` = `pistes`). Un rôle dont le départ est un autre écran
  (SAMPLER, DJ, PERSO…) garde son écran de départ.

### 31.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/cinematique.js` | **nouveau** : `CINE.etat`, `CINE.erreur`, `CINE.montrer`, `CINE.reveler`, `CINE.attendreSon`, `CINE.signature` (extraits de `ui-base.js` pour rester sous 800 lignes) |
| `interface/ui-base.js` | `start()` lancé seul au démarrage (80 ms après l'écran d'accueil), plus d'écran `#start` ni de choix de rôle au lancement ; le son signature et la révélation du MIXEUR passent par `CINE` |
| `index.html` | `#start` supprimé ; `#ecran-noir`, `#crt-boot` (avec `#crt-boot-err`) déplacés hors de `#app` ; chargement de `interface/cinematique.js` |
| `interface/crt-boot.css` | voile noir, écran d'accueil cliquable et au-dessus de tout, sortie en fondu, style du message d'erreur |
| `interface/style.css`, `interface/lisibilite.css`, `interface/matieres/plastique.css` | styles de l'ancien `#start` et du choix de rôle au démarrage retirés |
| `sources/moteur/04-contexte-audio.js`, `moteur/moteur.js` | `init()` ne fait plus `await ctx.resume()` : le graphe se construit même sans geste, le contexte reprend au premier toucher |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 31.2 Vérifications faites ici (Windows, 2026-12-18, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `node outils/verifier.js` | 8 sorties générées ; app complète (83 scripts valides) |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,07 Mo) |
| `node outils/tester.js` | 10 suites de tests réussies |
| `--autoplay-policy=document-user-activation-required` (1180 × 820) | ~150 ms de noir pur → écran TAMBOUR (`TOUCHER POUR LE SON`, contexte suspendu) → toucher → `SON SIGNATURE` (contexte `running`) → MIXEUR (`PAGES.cur()` = `mix`, `ST.tab` = `pistes`), aucune erreur JS |
| `--autoplay-policy=no-user-gesture-required` | ~180 ms de noir pur → écran TAMBOUR (`SON SIGNATURE`, contexte `running`) → MIXEUR sans toucher, aucune erreur JS |
| captures | `.dsh-tmp/cine-auto-1-noir.png` (noir pur), `.dsh-tmp/cine-auto-2-accueil.png` (TAMBOUR seul, plus de bouton PAD), `.dsh-tmp/cine-auto-3-mixeur.png` (MIXEUR), idem `cine-gesture-*` |

## 32. FOND DES ÉCRANS — sélecteur de couleur dans RÉGLAGES › APPARENCE (2026-12-18)

Un sélecteur **FOND DES ÉCRANS** (couleur + bouton **DÉFAUT**) est ajouté dans **RÉGLAGES › APPARENCE**, juste
après **COULEUR DE L’ÉCRAN**. La couleur choisie s’applique immédiatement à **tous les écrans de l’interface**
— grand écran d’ÉDITION / PISTES, RÉGLAGES, CLAVIER, EFFETS, SAMPLER, BPM et lignes d’aide, formes d’onde —
et aux **8 petits écrans des tranches** (T1…T8). Le texte, les voyants et le style d’écran (CRT 80 / CLASSIQUE,
8 BITS) gardent leur comportement ; seul le fond change.

- **Gardé par appareil** : `ST.fondEcran` est enregistré avec les réglages d’interface (`CTRL.saveUI`) et
  réappliqué au démarrage (`UI.boot`) et après chaque changement de skin.
- **DÉFAUT** retire la couleur : chaque écran retrouve son fond d’origine (dégradé de dalle, verre, etc.).
- **Mise en œuvre** : `CTRL.applyFondEcran()` pose `--fond-ecran` et la classe `fond-ecran` sur `<html>`;
  `interface/style.css` applique cette couleur aux surfaces d’écran (`.lcd`, `.ed-inner`, `.oled`, `.rscreen`,
  `.kb-scr`, `.mon`, `.kb-oct`, `.ps-ecran`, `.kit-dalle`), y compris les règles CRT 80 / 8 BITS du grand écran.

### 32.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/ui-reglages.js` | sélecteur `FOND DES ÉCRANS` + bouton `DÉFAUT` dans APPARENCE |
| `interface/controle.js` | `CTRL.applyFondEcran()` ; clé `fondEcran` dans la sauvegarde d’interface |
| `interface/ui-base.js` | application du fond au démarrage |
| `interface/ui-skins.js` | conservation du fond après un changement de skin |
| `interface/style.css` | règles `html.fond-ecran …` pour tous les écrans, dont les 8 petits écrans des tranches |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 32.2 Vérifications faites ici (Windows, 2026-12-18)

| Contrôle | Résultat |
|---|---|
| `node --check` sur les 4 scripts modifiés | OK |
| `node outils/verifier.js` | app complète (83 scripts valides) |
| `node outils/tester.js` | 10 suites de tests réussies |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,07 Mo) |
| test navigateur headless | non fait dans cette session (Chrome refusé par le bac à sable) |

## 33. GRAND GRAPHE — RETRAIT DES GRAPHES DE DÉMASQUAGE (2026-12-18)

Le **grand graphe de l'écran 8 PISTES** ne dessine plus les huit formes d'onde
du démasquage 3D ni leurs collisions (teinte orange, épaississement, pointillés
entre pistes, légende « DÉMASQUAGE / MASTERING 3D »). Le graphe habituel revient :

- en **GLOBAL** : le vu-mètre de niveau (`drawLevel()`) ;
- sur une **piste** : le portrait du son choisi (forme d'onde et enveloppe), avec
  la forme d'onde en direct pendant la lecture ;
- la **matrice des tranches de 10 ms** (piste ÉCHANTILLONS en mode TRANCHES)
  reste affichée dans le grand graphe, à l'identique ;
- le cube 3D, le plan et la bascule 2D ⇄ 3D (double-tap) ne changent pas.

### 33.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01-edition.js` | `drawScope()` : le tracé des huit formes d'onde n'est plus appelé ; seul l'état « matrice des tranches » passe par `drawMorph()` |
| `sources/ui/ui-pistes/01b-cube-morph.js` | suppression des constantes/tracé `MORPH_*` (formes d'onde 2D/3D, collisions DMQ, légende) ; `drawMorph()` ne garde que la matrice des tranches |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

### 33.2 Vérifications faites ici (Windows, 2026-12-18)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` | 8 sorties générées depuis `sources/` |
| `node outils/verifier.js` | app complète — 108 références HTML, 130 assets CSS, 83 scripts JS valides |
| recherche `MORPH_`, `morphProj`, « DÉMASQUAGE / MASTERING 3D » dans `interface/ui-pistes.js` | plus aucune occurrence |

## 34. MATRICE DES TRANCHES — LES 64 CASES JOUENT AU TOUCHER / AU CLIC (2026-12-19)

Dans l'écran 8 PISTES (hors 4 PISTES), la matrice 8 × 8 des tranches de 10 ms du sample
choisi est dessinée dans le grand graphe du cube. Le repérage des cases utilisait une
inversion bilinéaire du quad projeté alors que l'image du graphe est plaquée sur le plan
par une transformation **affine** (coins q0, q1, q3). Les cases du bas et de droite
(surtout quand la face du cube est agrandie) ne tombaient donc pas sur la case touchée :
la matrice semblait non tactile.

- `cubeAffineUV()` inverse exactement la transformation utilisée pour dessiner le graphe ;
  chaque case touchée ou cliquée (y compris dans le cube 3D) joue sa tranche (racine + k),
  et glisser d'une case à l'autre enchaîne les tranches.
- Un appui bref laisse au moins 80 ms à la tranche pour s'entendre (même geste que dans la
  matrice de l'écran SAMPLER).
- La matrice de l'écran SAMPLER (vue 1, à la place de la forme d'onde) joue aussi la
  tranche pour l'ancien module SAMPLER SLICE (`type === 'slice'`), comme pour
  ÉCHANTILLONS en TRANCHES 10 ms.
- Le mode 4 PISTES n'est pas modifié.

### 34.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js` | `cubeAffineUV()` ; `cubeSliceCellAt()` s'en sert pour la matrice du grand graphe (64 cases jouables au doigt et à la souris) |
| `sources/ui/ui-pistes/01a-cube-visualiseur.js` | relâchement de la note de tranche 80 ms après le relâchement du doigt (appui bref / clic audible) |
| `interface/ui-sampler.js` | la case de la matrice des tranches joue aussi pour `type === 'slice'` |
| `interface/ui-pistes.js`, `tambour-batterie.html` | réassemblés / reconstruits |

### 34.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| contrôle géométrique (Node) : 27 réglages taille × profondeur × niveau, 64 cases | 0 case mal repérée avec `cubeAffineUV` |
| `node outils/assembler.js` | 8 sorties générées depuis `sources/` |
| `node outils/verifier.js` | app complète — 107 références HTML, 130 assets CSS, 83 scripts JS valides |
| `node outils/tester.js` | 10 suites de tests réussies |

## 35. MOLETTES DU SMC — TOUJOURS SUR LES PARAMÈTRES DES PETITS ÉCRANS (2026-12-19)

Les 8 molettes (V-pots, CC 16–23) du SMC-Mixer suivent désormais **toujours la page affichée à
l'écran**, donc exactement le réglage et la valeur que montrent les 8 petits écrans des tranches
(`PAGES.vpotInfo(PAGES.cur(), n)`). Les petits écrans utilisent maintenant cette même table
unique pour toutes les pages (y compris ÉDITION et CLAVIER, où ils passaient par l'état des
anciennes molettes ambre). Deux cas détournaient auparavant les molettes du SMC : le « mode
clavier » du SMC (SHIFT + CLAVIER) et un SMC réglé en « second » avec sa propre page ; ses
molettes tournaient alors un autre réglage que celui affiché. Les boutons, faders et voyants du
SMC gardent leur page habituelle. Le V-pot poussé (note 32–39) remet lui aussi par défaut le
réglage montré par le petit écran de même rang.

### 35.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/midi.js` | routage des CC 16–23 sur `PAGES.cur()` ; push 32–39 sur `PAGES.cur()` ; commentaire de règle |
| `sources/ui/ui-pistes/03-sons-tranches.js`, `interface/ui-pistes.js` | les petits écrans lisent `PAGES.vpotInfo(pg, i)` pour toutes les pages (source unique) |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 35.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check interface/midi.js` | OK |
| `node outils/assembler.js --check` | 8 sorties générées conformes à `sources/` |
| `node outils/verifier.js` | app complète — 107 références HTML, 130 assets CSS, 83 scripts JS valides |
| `node outils/tester.js` | 10 suites de tests réussies |

## 36. MOLETTES DU SMC — ASSIGNATION AUX MODES MOTIF, SEQ ET CHAÎNE (2026-12-19)

Quand la matrice 8×8 est en **MOTIF**, **SEQ** ou **CHAÎNE** (`CTRL.seqPotActive()`), les 8 molettes
du SMC sont désormais affectées aux réglages de ce mode **sur toutes les pages**, et les 8 petits
écrans affichent ces mêmes réglages. C'était la partie manquante du §35 : le routage par page
ramenait les molettes sur FILTRE (MIXEUR), etc., au lieu de LONGUEUR, RÉSOLUTION, SENS, DÉCALAGE
(MOTIF), PROBABILITÉ, RATCHET, TRANSPOSE, HAUTEUR, DURÉE, ACCENT, POSITION, COPY (SEQ), NUMÉRO SONG,
TEMPO, RÉSOLUTION SONG, JUMP (CHAÎNE).

- La règle est centralisée dans `interface/pages.js` : `vpot()`, `vpotInfo()`, `push()`, `ring()`,
  `vlabel()` et le titre `info()` consultent tous le même prédicat unique `CTRL.seqPotActive()`.
- Priorité : mode MOTIF / SEQ / CHAÎNE (hors FX de l'écran d'édition) **avant** la cible de la page.
  En MOTIF et CHAÎNE, seules les molettes 1–4 ont un réglage ; les autres n'ont rien (leur petit
  écran reste muet), comme pour les molettes de l'écran.
- Les molettes du SMC appellent toujours `PAGES.vpot(PAGES.cur(), n, s)` depuis le §35 : elles
  lisent donc automatiquement cette affectation, sans code spécifique au SMC.

### 36.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/pages.js` | `seqPot()` partagé ; `vpot`, `vpotInfo`, `push`, `ring`, `vlabel`, `info` basculent sur `slot:n` quand un mode séquenceur prend les molettes |
| `interface/midi.js` | commentaire de routage mis à jour (aucune logique changée ici) |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 36.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check interface/pages.js`, `node --check interface/midi.js` | OK |
| `node outils/assembler.js` | 8 sorties générées depuis `sources/` |
| `node outils/verifier.js` | app complète — 107 références HTML, 130 assets CSS, 83 scripts JS valides |
| `node outils/tester.js` | 10 suites de tests réussies |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,05 Mo) |

## 37. MOLETTES SMC — CORRECTION DES PAS EN MOTIF / SEQ / CHAÎNE (2026-12-19)

Deux défauts restaient après le §36 :

- Les cibles discrètes du séquenceur (RÉSOLUTION, SENS, PROBABILITÉ, RATCHET, DURÉE, ACCENT…)
  ne bougeaient pas d'un cran : le chemin relatif passait par la conversion absolue 0..1
  (`set01` / `from01`) puis par `setV`, qui annulait le pas quand l'écart entre deux états dépasse
  le delta d'un cran (0,5/64 en absolu). Un cran d'encodeur appelle maintenant directement
  `E.d(±1)` via `CTRL.step()`. Les molettes 1–8 de SEQ et 1–4 de MOTIF / CHAÎNE fonctionnent donc.
- En SEQ, POSITION et COPY partageaient le même pas sélectionné : COPY déplaçait la copie et les
  deux petits écrans suivaient la même position. COPY copie maintenant le pas sélectionné sur la
  première case libre dans la direction du geste, **sans** déplacer la sélection ; son petit écran
  affiche la destination (`COPIE → n`). POSITION reste sur le pas sélectionné. Si aucune case libre
  n'existe dans cette direction, rien n'est écrasé.
- Le petit écran de DÉCALAGE restait figé au centre (valeur « ◀ ▶ », x constant 0,5). Le nombre de
  pas de rotation est désormais suivi par piste (affichage seulement) : le petit écran montre
  « n PAS » et son curseur avance ; il revient à 0 après un tour complet du motif.

### 37.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/controle.js` | `CTRL.step(id, dir)` : pas direct pour les cibles `sq` (`E.d(±1)`), utilisé par les encodeurs relatifs |
| `interface/midi.js` | branche relative : `CTRL.step` pour une cible `sq` au lieu de `set01` |
| `interface/modes.js` | DÉCALAGE : suivi `ROT`, valeur « n PAS », curseur mobile ; COPY : ne déplace plus la sélection, affiche la dernière destination, pas d'écrasement si aucune case libre |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 37.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check interface/modes.js`, `interface/controle.js`, `interface/midi.js` | OK |
| `node outils/assembler.js` | 8 sorties générées depuis `sources/` |
| `node outils/verifier.js` | app complète — 107 références HTML, 130 assets CSS, 83 scripts JS valides |
| `node outils/tester.js` | 10 suites de tests réussies |
| simulation Node du séquenceur | MOTIF : LONGUEUR 16→17, SENS et DÉCALAGE (« 1 PAS », x 0→0,0625) ; SEQ : les molettes 1–6 modifient bien pr/rat/tr/nt/gt/acc, POSITION 5→6, COPY laisse la sélection à 6 et affiche « COPIE → n » |

## 38. ÉCRAN SONS · ÉCHANTILLONS — ARBORESCENCE DU DOSSIER TAMBOUR/SAMPLES ET TOUCHE PRÉCOUTER (2026-12-19)

En mode ÉCHANTILLONS, la colonne de droite de l'écran SONS affiche désormais l'arborescence du dossier
`Documents/TAMBOUR/SAMPLES` (app iPad, module `@capacitor/filesystem`, comme `ui-dossier.js`), juste sous
les PRESETS. Le dossier est créé s'il manque (`mkdir` récursif, erreurs ignorées).

- Les sous-dossiers s'ouvrent et se ferment (éléments `details`), seuls les fichiers audio reconnus
  (WAV, AIFF, MP3, OGG, OPUS, FLAC, M4A, AAC, CAF, WEBM) sont listés ; tri dossiers puis sons, par nom
  numérique ; limite de 2 000 entrées et 8 niveaux.
- Toucher un son le charge sur la piste (banque d'un son, import mis en cache par chemin) puis le joue ;
  la touche **▶ PRÉCOUTER** rejoue la piste ; **RAFRAÎCHIR** relit le dossier.
- Hors iPad (pas de module Fichiers), la section propose **CHOISIR LE DOSSIER SAMPLES…** (sélecteur de
  dossier du navigateur) et affiche la même arborescence.
- La section n'existe que lorsque le moteur de la piste est ÉCHANTILLONS.

### 38.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/ui-sons.js` | `samplesUI()` : arborescence TAMBOUR/SAMPLES (FS natif ou dossier choisi), chargement d'un son sur la piste, PRÉCOUTER, RAFRAÎCHIR ; export `SONS.samplesUI` |
| `sources/ui/ui-pistes/03-sons-tranches.js`, `interface/ui-pistes.js` | appel `SONS.samplesUI(colR, i, reopen)` en mode ÉCHANTILLONS, sous les PRESETS |
| `interface/style.css` | styles `.sm-*` (arborescence, dossiers, sons, PRÉCOUTER) dans `.ed-sons` |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 38.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check interface/ui-sons.js`, `node --check interface/ui-pistes.js` | OK |
| `node outils/assembler.js --check` | 8 sorties générées conformes à `sources/` |
| `node outils/verifier.js` | app complète — 107 références HTML, 130 assets CSS, 83 scripts JS valides |
| `node outils/tester.js` | 10 suites de tests réussies |
| Chrome headless + faux `TAMBOUR_FS_ESSAI` | arborescence DRUMS/LOOPS affichée, DRUMS dépliable, `KICK.WAV` chargé sur la piste (banque KICK, 1 zone), PRÉCOUTER appelle `CTRL.audition` ; hors ÉCHANTILLONS la section disparaît |
| Chrome headless sans module Fichiers | message + bouton CHOISIR LE DOSSIER SAMPLES… |

## 39. LOOP → CLAVIER — DÉCOUPE AUTOMATIQUE OU 1/2 À 1/64 SUR LES PADS DU SAMPLER (2026-12-19)

Dans l'écran SONS, pour une banque ÉCHANTILLONS qui ne contient qu'un seul son (un loop), le bouton
**CLAVIER (ZONES DE LA BANQUE)** ne se contente plus de jouer les zones existantes : il découpe le loop
et écrit les tranches sur les pads du sampler, puis relie la piste à la banque de pads qui les reçoit.

- Un nouveau réglage **DÉCOUPE DU LOOP · CLAVIER** apparaît sous JEU, avec `AUTO` et
  `1/2`, `1/4`, `1/8`, `1/16`, `1/32`, `1/64`.
- `AUTO` analyse les attaques du son (même détecteur que DÉCOUPER › PAR ATTAQUES) et place au plus
  64 points de coupe. Les fractions coupent en 2, 4, 8, 16, 32 ou 64 morceaux égaux.
- Les tranches sont assignées aux pads de la banque du sampler en cours (A par défaut), puis aux
  banques suivantes en bouclant A → B → C → D, jusqu'à 64 pads. Le son source est partagé, pas copié.
- Une banque multi-zones (kit, instrument) ou déjà découpée garde l'ancien comportement : CLAVIER joue
  simplement ses zones. Le loop d'origine reste intact dans sa banque, ce qui permet de recommencer
  la découpe avec un autre réglage.
- Le choix AUTO / fraction est mémorisé avec l'interface (`ST.sonsDecoupe`).

### 39.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/ui-sons.js` | réglage `DÉCOUPE DU LOOP · CLAVIER` ; `clavierLoop()` découpe le loop puis relie la piste ; `estLoop()` |
| `interface/controle.js` | `ST.sonsDecoupe` dans l'état, la sauvegarde et la relecture de l'interface |
| `sources/modules/module-echantillons/01-lecture-pads-interfaces.js`, `moteur/modules/module-echantillons.js` | `sliceTo()` commun à `padSlice` et au nouveau `padSliceTo(src, zone, mode, n, dst, départ, suite)` |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 39.2 Vérifications faites ici (Windows, 2026-12-19, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node --check interface/ui-sons.js`, `interface/controle.js`, `moteur/modules/module-echantillons.js` | OK |
| `node outils/assembler.js --check` | 8 sorties générées conformes à `sources/` |
| `node outils/verifier.js` | app complète — 107 références HTML, 130 assets CSS, 83 scripts JS valides |
| `node outils/tester.js` | 10 suites de tests réussies |
| Loop synthétique 2 s, choix `1/16`, clic CLAVIER | 16 tranches sur PADS A, piste reliée à PADS A (`map=1`, `smp=0`) |
| Loop synthétique 2 s à 8 attaques, choix `AUTO`, cible PADS B | 8 tranches aux temps détectés (0, 0,25, 0,5 … 1,75 s) |
| Loop synthétique 2 s, choix `1/64`, cible PADS A | 16 + 16 + 16 + 16 = 64 tranches sur A–D |
| Écran SAMPLER après découpe | les 16 cases de la banque A s'affichent pleines (`kit-pad plein`) |

### 39.3 Bouton LOAD — charger le sample sélectionné avec ses paramètres de découpe

Le réglage de découpe est maintenant disponible pour toute banque qui contient au moins un son. Le
bouton **LOAD** est placé sur la ligne **JEU**, à côté de `UN ÉCHANTILLON (TRANSPOSÉ)` et
`CLAVIER (ZONES DE LA BANQUE)`, pour rester visible sans faire défiler le panneau SONS.

- **LOAD** découpe le sample sélectionné (la zone choisie dans ÉCHANTILLON pour une banque multi-zones,
  ou l'unique son d'un loop) avec le paramètre AUTO / 1/2 … 1/64 en cours, l'écrit sur les pads du
  sampler et relie la piste à la banque de destination.
- Pour une banque multi-zones, LOAD découpe la zone sélectionnée ; CLAVIER garde l'ancien comportement
  et joue les zones de la banque.
- Pour un loop à un seul son, LOAD et CLAVIER font la même découpe.

Vérifié en Chrome headless : LOAD sur un loop en 1/8 donne 8 tranches sur PADS A ; LOAD sur une banque
de 2 zones avec le sample ALPHA sélectionné et AUTO donne 8 tranches sur PADS B. La piste est reliée à
la banque de destination dans les deux cas.

## 40. MATRICE 8 × 8 — LES SONS ASSIGNÉS REMPLISSENT LEURS CASES EN BLANC (2026-12-19)

Quand la piste choisie est ÉCHANTILLONS en **JEU = CLAVIER** et **MODE DÉCOUPE = PADS**, la matrice
8 × 8 affichée à plat (double-tap sur le cube) représente les 64 pads du sampler A1 → D16, et non plus
les tranches de 10 ms du sample.

- Chaque pad qui contient un son (ou un pad MIDI) remplit sa case en **blanc** : 16 tranches chargées
  sur PADS A remplissent les 16 premières cases (deux rangées de 8). Le pad sélectionné garde son
  halo et son contour clair.
- Toucher ou glisser sur une case pleine choisit ce pad, relie la piste à sa banque (A à D) et joue
  la note du pad ; les cases vides ne réagissent pas.
- En **TRANCHES 10 ms**, la matrice garde son affichage et son geste d'origine (tranches de 10 ms).
- En JEU = UN ÉCHANTILLON (TRANSPOSÉ), la matrice garde aussi la vue des tranches de 10 ms.

### 40.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js`, `interface/ui-pistes.js` | `flatPadState()`, cases remplies en blanc, `padMatrixHit()`, choix de la matrice pads / tranches |
| `sources/ui/ui-pistes/01a-cube-visualiseur.js`, `interface/ui-pistes.js` | dessin de la matrice pads à plat et branchement du toucher / glisser |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 40.2 Vérification faite ici (Windows, 2026-12-19, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js`, `node --check interface/ui-pistes.js` | OK |
| Loop 2 s, LOAD 1/16 sur PADS A, écran PISTES, double-tap sur le cube | 16 cases blanches sur les deux premières rangées ; capture `matrix-after-load.png` |
| État du sampler après le LOAD | PADS A = 16 sons, `ST.ech.bank=0`, `ST.ech.sel=0`, piste T8 |

## 41. LOAD — LES 64 PADS REPARTENT NEUTRES AVANT LA DÉCOUPE (2026-12-19)

Quand un sample est chargé par **LOAD** (ou par CLAVIER sur un loop à un seul son), les 64 pads du
sampler (PADS A à D) sont d'abord remis à l'état neutre : aucun ancien son, aucun réglage personnalisé
(gain, accord, filtre, enveloppe, groupe, etc.). Les tranches sont ensuite écrites avec les réglages
par défaut, et seules les cases qui reçoivent une tranche sont remplies en blanc.

- Avec une découpe 1/8 : 8 cases blanches sur PADS A, les 56 autres cases restent neutres.
- Avec une découpe 1/64 : les 64 cases reçoivent une tranche, toutes avec les réglages par défaut.
- La banque d'origine d'un loop externe reste intacte ; seules les 4 banques de pads du sampler sont
  remises neutres.
- L'outil DÉCOUPER… sur un pad n'est pas modifié : il garde son comportement sur les pads suivants.

### 41.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/modules/module-echantillons/01-lecture-pads-interfaces.js`, `moteur/modules/module-echantillons.js` | `sliceTo(..., resetAll)` et `padSliceTo(..., resetAll)` : remise à `padZone()` + `samples = []` des 4 banques avant la découpe |
| `interface/ui-sons.js` | LOAD / CLAVIER loop appellent `SMP.padSliceTo(..., true)` |
| `tambour-batterie.html` | reconstruit (fichier unique) |

### 41.2 Vérification faite ici (Windows, 2026-12-19, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| Ancien son + gain 3,3 / accord 700 / filtre 0,2 sur PADS B, puis LOAD 1/8 sur PADS A | PADS A : 8 tranches aux réglages par défaut, 8 cases vides neutres ; PADS B, C, D entièrement neutres (0 son, gain 1, accord 0, filtre 1) |
| `node outils/assembler.js`, `node --check` scripts touchés | OK |

## 41. PANNEAU PARAMÈTRES — PETIT CADRE DU GRAPHE SAMPLE/TRANCHE AU-DESSUS DU TEXTE (2026-12-19)

Dans la zone PARAMÈTRES du cube (et à plat en grand graphe), quand la piste choisie est ÉCHANTILLONS,
un petit cadre est maintenant dessiné en tête du panneau, au-dessus du titre et des lignes T1…T8 :
il montre la **tranche sélectionnée en zoom** (sa forme d'onde remplit la largeur du cadre) avec, en bas
du cadre, un bandeau du sample entier où cette tranche est repérée et où figurent les séparateurs des
tranches. La tranche affichée est encadrée dans la couleur de la piste et les zones hors DÉBUT/FIN sont
assombries. Sans tranches, le cadre montre le sample entier.

- Le cadre suit la tranche touchée dans la matrice des tranches (`cubeCard`) et se met à jour dès que le
  sample, les tranches (bornes, mode de découpe) ou la zone de lecture changent (clé de cache dédiée).
- En **MODE DÉCOUPE = PADS** (JEU = CLAVIER), la case touchée est un pad : le cadre montre le son de ce
  pad (`ST.ech.sel`, la case sélectionnée) — sa zone `s0…e0` dans le tampon partagé par les pads de la
  découpe — donc il change à chaque case touchée.
- Les autres moteurs et les pistes sans échantillon chargé gardent le panneau texte inchangé.

### 41.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01a-cube-visualiseur.js`, `interface/ui-pistes.js` | `cubeSampleGraph()`, `cubeDrawSampleGraph()`, cadre et décalage du texte dans `cubeListPanel()` |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 41.2 Vérification faite ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` | 8 sorties générées conformes à `sources/` |
| `node --check interface/ui-pistes.js` | OK |
| `node outils/verifier.js` | ✓ app complète |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,09 Mo) |
| `node outils/tester.js` | 10 suites de tests réussies |
| Rendu navigateur | non vérifié ici (Chrome headless bloqué par le bac à sable de la session) |

## 51. CHAQUE TRANCHE A SES PROPRES PARAMÈTRES · LECTURE TENU · FILTRE À LA PLACE DU MODE DÉCOUPE (2026-12-20)

En **MODE DÉCOUPE = TRANCHES**, la page **ÉCHANTILLON** règle désormais la tranche choisie (`p.slice`) et
non plus les réglages globaux de la piste. Chacune des 64 tranches a ses propres valeurs, stockées dans
`p.sliceParams` (tableau clairsemé, une entrée par tranche touchée) :

- **ÉCHANTILLON**, **JEU**, **FILTRE**, **LECTURE**, **DÉBUT**, **FIN**, **À L’ENVERS**, **ACCORD**.
- Le **MODE DÉCOUPE** cède sa place au **FILTRE** sur la page ÉCHANTILLON ; il reste réglable dans la page
  **DÉCOUPE** pour passer de PADS à TRANCHES.
- La **LECTURE** par défaut de chaque tranche est **TENU** ; les autres réglages héritent de ceux de la piste
  à la première modification, puis deviennent indépendants.
- La lecture applique les réglages de la tranche : échantillon, filtre, début / fin, envers, accord et
  LECTURE (ONE-SHOT, TENU ou BOUCLE). Les tranches TENU et BOUCLE suivent le relâchement de la touche.

### 51.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/modules/module-echantillons/01-lecture-pads-interfaces.js`, `moteur/modules/module-echantillons.js` | `sliceParam`, `setSliceParam`, `sliceDefaults` ; `playSlice()` lit les réglages de la tranche ; page ÉCHANTILLON : `cut` remplace `tranches` |
| `interface/params.js` | page dynamique `ÉCHANTILLON · TRANCHE #n` en mode TRANCHES ; cibles `slice:…` |
| `interface/ui-sampler.js` | cibles `slice:…` (métadonnées, lecture, écriture) pour les huit molettes |
| `moteur/schema-params.js` | `sliceParams` déclaré dans le schéma SAMPLE |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 51.2 Vérification faite ici (Windows, 2026-12-20)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | 8 sorties conformes à `sources/` |
| `node --check moteur/modules/module-echantillons.js interface/params.js interface/ui-sampler.js` | OK |
| Test ciblé des réglages par tranche | OK : LECTURE = TENU par défaut, indépendance des tranches, filtre, page dynamique |
| `node outils/verifier.js` | ✓ app complète |
| `node outils/tester.js` | 10 suites de tests réussies |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit |
| Rendu navigateur | non vérifié ici (Chrome headless bloqué par le bac à sable de la session) |

## 52. MATRICE SAMPLE · 64 SLICES EN PAGES DE 8 OU 16 PADS CARRÉS (2026-12-20)

La barre **PADS** au-dessus de la matrice sample à plat propose désormais deux modes, **8** et **16**
(au lieu de 16, 32 et 64) :

- **Mode 8** : 8 pads carrés (blocs de 2 × 2 cases) sur **8 pages** ; la page 1 montre les slices 1–8,
  la page 2 les slices 9–16, … la page 8 les slices 57–64.
- **Mode 16** : 16 pads carrés sur **4 pages** ; la page 1 montre les slices 1–16, la page 2 les
  slices 17–32, la page 3 les slices 33–48, la page 4 les slices 49–64.
- Les pads restent lus **dans l'ordre** (gauche → droite, puis rangée suivante) et chaque pad garde
  un carré de 2 × 2 cases dans les deux modes ; en mode 8, le bas de la grille reste vide.
- Le **clavier** (clavier du kit, clavier plein écran, clavier d'ordinateur) suit la page affichée :
  sur des tranches, `DO2` joue la première slice de la page ; sur une banque de pads, une page de 8
  décale dans la banque (A1–A8, A9–A16, B1–B8…). Les repères de notes du clavier suivent la page.

### 52.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js`, `interface/ui-pistes.js` | `MATPADS = [8, 16]` ; pad toujours carré 2 × 2, 4 pads par rangée, garde `g < np` sur le bas de la grille ; boutons et commentaires |
| `interface/composants/clavier.js`, `interface/ui-clavier.js` | décalage de page pour les tranches **et** les banques de pads ; plage de notes affichée par le clavier du kit et le clavier plein écran |
| `interface/controle.js` | état par défaut `matPads: 16` |
| `interface/style.css` | commentaire du sélecteur (8/16) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 52.2 Vérification faite ici (Windows, 2026-12-20)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | 8 sorties conformes à `sources/` |
| `node --check` sur `ui-pistes.js`, `ui-clavier.js`, `composants/clavier.js`, `controle.js` | OK |
| `node outils/verifier.js` | ✓ app complète |
| `node outils/tester.js` | 10 suites de tests réussies |
| Chrome headless : barre PADS | boutons **8** et **16** ; mode 8 = pages `1/8` à `8/8`, mode 16 = `1/4` à `4/4` |
| Chrome headless : ordre des pads | mode 8 page 2 pad 1 → slice 9 (`sel 8`) ; page 3 pad 1 → slice 17, banque B ; mode 16 page 1 pad 16 → slice 16 |
| Chrome headless : bas de grille en mode 8 | un pad sous les 8 premiers ne change pas la sélection |
| Chrome headless : clavier du kit | mode 8 page 2 → plage `LA♭2–LA♭4` (note 36 + 8) ; page 3 → `DO2–DO4` (banque B) ; mode 16 page 2 → `DO2–DO4` (décalage nul dans la banque) |

## 53. PARAMÈTRES SAMPLE · ATTAQUE / RELÂCHE PAR TRANCHE ET FILTRE BYPASS (2026-12-20)

La page **ÉCHANTILLON** de la piste ÉCHANTILLONS (mode TRANCHES comme mode normal) ne montre plus
**ÉCHANTILLON** ni **JEU** dans les huit réglages. Elle affiche désormais, dans l'ordre :
**ATTAQUE, RELÂCHE, FILTRE, LECTURE, DÉBUT, FIN, À L'ENVERS, ACCORD**.

- **ATTAQUE** et **RELÂCHE** sont réglables **par tranche** en mode TRANCHES (`p.sliceParams` :
  clés `atk` et `rel`) ; une tranche neuve hérite des valeurs de la piste. La lecture de la tranche
  applique son attaque sur la montée du gain et sa relâche au relâchement de la touche (TENU / BOUCLE).
- **FILTRE** affiche **BYPASS** à partir de 19 kHz : le filtre est alors contourné (même seuil que le
  moteur, `cut >= 19 kHz`) ; en dessous, la fréquence de coupure est affichée (Hz / kHz). Le réglage
  reste `cut`, sans changer les projets existants.
- Le choix de l'échantillon et le choix **JEU** restent disponibles dans les réglages de la piste,
  le panneau SONS et les écrans du sampler ; ils ne prennent plus de place sur cette page.
- La page **ÉCHANTILLON** du module (hors TRANCHES, hors page TRANCHE de pad) suit le même ordre :
  `atk, rel, cut, mode, start, end, rev, tune` (VÉLOCITÉ reste en neuvième position, hors des huit molettes).

### 53.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/params.js` | page `ÉCHANTILLON · TRANCHE #n` : `slice:atk`, `slice:rel` remplacent `slice:smp`, `slice:map` |
| `interface/ui-sampler.js` | cibles `slice:atk` / `slice:rel`, formateur de durée, `BYPASS` sur `slice:cut` ; métadonnées `smp` / `map` retirées de la page tranche |
| `sources/modules/module-echantillons/01-lecture-pads-interfaces.js`, `moteur/modules/module-echantillons.js` | `atk` / `rel` dans `SLICE_R`, `sliceDefaults` et `playSlice()` ; page ÉCHANTILLON du module réordonnée ; `cut` affiche `BYPASS` |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 53.2 Vérification faite ici (Windows, 2026-12-20)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | 8 sorties conformes à `sources/` |
| `node --check` sur le module, `ui-sampler.js`, `params.js` | OK |
| Chrome headless : page TRANCHES | clés `slice:atk`, `slice:rel`, `slice:cut`, `slice:mode`, `slice:start`, `slice:end`, `slice:rev`, `slice:tune` ; libellés ATTAQUE, RELÂCHE, FILTRE, LECTURE, DÉBUT, FIN, À L'ENVERS, ACCORD |
| Chrome headless : réglages par tranche | défauts `atk 0,001 s` / `rel 0,08 s` ; `atk` / `rel` modifiés sur une tranche sans changer la piste ni les autres tranches |
| Chrome headless : BYPASS | `cut` à 20 000 Hz → `BYPASS` ; à 500 Hz → `500 Hz` (page tranche et page ÉCHANTILLON normale) |
| `node outils/verifier.js`, `node outils/tester.js` | ✓ app complète ; 10 suites de tests réussies |

## 54. RETOUR AU CUBE 3D · DOUBLE-TAP DANS LA MARGE, PAS SUR LA MATRICE SAMPLE (2026-12-20)

Quand la matrice sample est affichée à plat, le double-tap qui ramène au cube 3D ne se déclenche plus
sur la matrice :

- **Dans la marge autour du carré 8 × 8** (la zone rouge sur le schéma, à gauche ou en haut/bas selon
  le format) : le double-tap ramène au cube 3D, comme avant.
- **Sur la matrice** — pads pleins comme cases vides, y compris le bas vide du mode 8 — : aucun retour
  au cube. Les pads restent joués/sélectionnés par un appui simple ou glissé.
- Un appui dans la matrice annule aussi un début de double-tap en cours, pour qu'un tap sur un pad
  suivi d'un tap dans la marge ne soit pas interprété comme un double-tap de retour.
- L'entrée dans la matrice à plat depuis le cube 3D garde son geste : double-tap sur la face du cube.

### 54.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01a-cube-visualiseur.js`, `interface/ui-pistes.js` | `inFlatMatrix()` (même géométrie carrée que `drawFlatSliceMatrix` / `flatSliceCellAt`) ; en mode à plat, le double-tap de retour est refusé dans ce carré et accepté dans la marge ; un appui dans la matrice remet `cubeTap` à zéro |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 54.2 Vérification faite ici (Windows, 2026-12-20, Chrome headless)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | 8 sorties conformes à `sources/` |
| `node outils/verifier.js`, `node outils/tester.js` | ✓ app complète ; 10 suites de tests réussies |
| Entrée à plat par double-tap sur le cube | la barre **PADS** apparaît (matrice à plat active) |
| Double-tap sur un pad de la matrice | reste à plat ; le pad est sélectionné |
| Double-tap sur une case vide (mode 8, bas de grille) | reste à plat ; la sélection ne change pas |
| Double-tap dans la marge (x = 14 / 420, panneau 420 × 364) | retour au cube 3D ; la barre PADS disparaît |

## 55. PAGE TRANCHE · PAD : ATTAQUE / RELÂCHE ADSR ET FILTRE BYPASS · RETOUR DU MODE 64 PADS (2026-12-20)

La page **TRANCHE · <pad>** (piste ÉCHANTILLONS en JEU CLAVIER + MODE PADS) ne montre plus **GAIN** ni
**RACINE** ; ses huit réglages sont désormais :
**LECTURE, DÉBUT, FIN, À L'ENVERS, ACCORD, ATTAQUE, RELÂCHE, FILTRE**.

- **ATTAQUE** et **RELÂCHE** reprennent les plages de l'enveloppe ADSR des pistes : 0,001 s à 4 s pour
  l'attaque, 0,01 s à 6 s pour la relâche, avec le même affichage ms / s. La lecture des pads les
  applique déjà (montée du gain à l'attaque, relâchement à la note off) ; elles sont maintenant
  réglables depuis la page TRANCHE et depuis les cibles `pad:atk` / `pad:rel`.
- **FILTRE** affiche **BYPASS** à pleine ouverture (valeur normalisée ≥ 0,99, seuil déjà utilisé par le
  moteur pour contourner le filtre du pad) ; en dessous, la fréquence est affichée en Hz.

La barre **PADS** de la matrice sample propose de nouveau les trois modes **8 / 16 / 64** :

- **8** : 8 pads carrés 2 × 2 sur 8 pages (inchangé) ;
- **16** : 16 pads carrés 2 × 2 sur 4 pages (inchangé) ;
- **64** : 64 pads carrés d'une case sur **1 page** (grille 8 × 8 complète, 8 pads par rangée).
  Le mode 64 est de nouveau le mode par défaut ; le sélecteur de pages disparaît puisqu'il n'y a
  qu'une page. Le clavier accepte aussi le mode 64 pour le calcul de l'offset de page.

### 55.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/params.js` | page `TRANCHE · <pad>` : `pad:atk`, `pad:rel` remplacent `pad:gain`, `pad:root` ; `pad:cut` reste en 8e position |
| `interface/ui-sampler.js` | `P.atk` / `P.rel` aux plages ADSR et au format ms / s ; `P.cut` affiche `BYPASS` à 100 % |
| `sources/ui/ui-pistes/01b-cube-morph.js`, `interface/ui-pistes.js` | `MATPADS = [8, 16, 64]`, défaut 64 ; `matTiling(n)` carré 1 × 1 en mode 64, 2 × 2 en modes 8/16 |
| `interface/composants/clavier.js`, `interface/ui-clavier.js` | mode 64 accepté dans la liste des pads par page |
| `interface/controle.js`, `interface/style.css` | défaut `matPads: 64` ; commentaires du sélecteur |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 55.2 Vérification faite ici (Windows, 2026-12-20, Chrome headless)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | 8 sorties conformes à `sources/` |
| `node outils/verifier.js`, `node outils/tester.js` | ✓ app complète ; 10 suites de tests réussies |
| Page TRANCHE · pad | clés `pad:md`, `pad:a`, `pad:b`, `pad:rev`, `pad:tune`, `pad:atk`, `pad:rel`, `pad:cut` ; libellés LECTURE, DÉBUT, FIN, À L'ENVERS, ACCORD, ATTAQUE, RELÂCHE, FILTRE (plus de GAIN ni de RACINE) |
| Filtre de la page TRANCHE | valeur 100 % → `BYPASS` ; valeur 50 % → `894 Hz` |
| Plages ATTAQUE / RELÂCHE | `0,001–4 s` et `0,01–6 s` ; affichage `4,00 s` / `6,00 s` |
| Boutons PADS | **8**, **16**, **64** |
| Mode 64 | page `1/1`, sélecteur de pages masqué, pad 64 touché → `sel 63`, banque D |
| Retour au mode 8 | page `8/8` pour le pad 64 courant |

## 56. SLICE JOUÉ AU CLAVIER · SURBRILLANCE DANS LA MATRICE, PARAMÈTRES ET GRAPH (2026-12-20)

Quand un slice/pad est joué au clavier (clavier du kit, clavier plein écran, clavier d'ordinateur, MIDI
ou séquenceur), le slice qui sonne devient le slice choisi de l'interface :

- **Banque de pads** (slices chargées sur les pads) : le moteur prévient l'interface via `SMP.padVue`
  (piste, banque, n° de pad) ; `ui-sampler.js` met à jour `ST.ech.bank` / `ST.ech.sel`. La matrice
  sample met alors le pad en **surbrillance blanche**, la page **TRANCHE · <pad>** affiche les
  paramètres du pad joué et le **graph** du cube montre la zone du pad. Seule la piste affichée ou la
  piste du sampler déplace la sélection.
- **Mode TRANCHES** : `playSlice()` met déjà `p.slice` à jour ; la signature de `relabel()` inclut
  désormais `p.slice`, `ST.ech.bank` et `ST.ech.sel`, donc le titre de page (`ÉCHANTILLON · TRANCHE #n`),
  les petits écrans, les paramètres et le graph suivent immédiatement la tranche jouée.
- Le rendu hors ligne (export WAV) n'appelle pas `padVue` : aucune sélection d'interface n'est modifiée.

### 56.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/modules/module-echantillons/01-lecture-pads-interfaces.js`, `moteur/modules/module-echantillons.js` | dans `play()`, appel `SMP.padVue(i, B, k)` pour un pad de banque joué en JEU = CLAVIER (hors rendu hors ligne) |
| `interface/ui-sampler.js` | `SMP.padVue` : sélection du pad déclenché dans `ST.ech` (banque + n°), limite à la piste affichée / piste sampler |
| `sources/ui/ui-pistes/02-matrice.js`, `interface/ui-pistes.js` | signature de `relabel()` : ajout de `p.slice`, `ST.ech.bank`, `ST.ech.sel` pour rafraîchir le titre et les libellés |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 56.2 Vérification faite ici (Windows, 2026-12-20, Chrome headless, audio actif)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | 8 sorties conformes à `sources/` |
| `node outils/verifier.js`, `node outils/tester.js` | ✓ app complète ; 10 suites de tests réussies |
| Pad 5 joué au clavier (note 40) | `ST.ech.sel` 0 → 4 ; titre `TRANCHE · S1` → `TRANCHE · S5` ; ATTAQUE affichée `750 ms` |
| Matrice à plat, pad 4 joué (note 39, mode 16) | titre `TRANCHE · S4` ; pixel central du pad 4 : `[255, 255, 255, 255]` (surbrillance blanche) |
| Tranche 3 jouée (note 38, mode TRANCHES) | `p.slice` 0 → 2 ; titre `ÉCHANTILLON · TRANCHE #1` → `ÉCHANTILLON · TRANCHE #3` ; ATTAQUE de la tranche `500 ms` |

## 46. TROIS COULEURS RÉGLABLES POUR LES 8 PETITS ÉCRANS, LE GRAND ÉCRAN ET LE CUBE (2026-12-19)

Le panneau **ÉCRAN 3D · COULEURS** est ajouté dans **RÉGLAGES › APPARENCE**, juste après **FOND DES ÉCRANS**.
Trois blocs de curseurs RVB règlent les trois teintes des **8 petits écrans des tranches**, du
**grand écran** (onde + enveloppe) et du **cube 3D** (visualiseur de l’écran PISTES) :

- **BLEU · TEXTES ET CADRE** : libellés, valeurs et cadre des 8 petits écrans ; titre, étiquette
  ENVELOPPE et cadre du grand écran ; textes de la liste PARAMÈTRES, valeurs, rappel de geste, graphe
  d’échantillon, plan et liseré du cube.
- **VERT · COURBE ET JAUGE** : courbe du grand écran et du cube (enveloppe, réponse de filtre, poignées),
  jauge des 8 petits écrans. Tant qu’il n’est pas réglé ici, il suit la **COULEUR DE L’ÉCRAN** (`CTRL.amb()`).
- **AMBRE · FORME D’ONDE** : mini-ondes des 8 petits écrans, portrait du son et onde en direct du grand
  écran et du cube.

Chaque couleur a ses trois curseurs **R / V / B (0–255)**, son code hexadécimal et un bouton **DÉFAUT** ;
**TOUT REMETTRE** rend les trois teintes d’origine. Les choix sont gardés par appareil dans `ST.cubeCols`
(clé `cubeCols` de `CTRL.saveUI` / `CTRL.loadUI`) et relus au démarrage. Un changement redessine
immédiatement les 8 petits écrans, le grand écran et le cube (variables CSS `--cube-bleu`, `--cube-vert`,
`--cube-ambre` posées sur `<html>` + canevas) sans recharger la page.

Les règles du grand écran sont verrouillées (`!important`) pour tenir **quel que soit le skin** : titre,
étiquette ENVELOPPE, cadre du grand écran et des deux canevas (dont le cadre de la courbe, auparavant figé
en ambre par la charte matières). Les 12 skins fournis ont été parcourus sans exception.

**VU-mètres des faders** : la barre `.fvu` et la lumière de la fente `.fled` prennent désormais la **couleur
de la matrice** (`CTRL.amb()`, c’est-à-dire la COULEUR DE L’ÉCRAN) au lieu de la couleur de la piste
(`ROWC[i]`), de la fréquence du démasquage ou du morphing. Tous les faders ont donc la même teinte, celle
du cadre de la matrice ; le gain du démasquage règle encore l’intensité de la fente.

### 46.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/ui-cube-colors.js` | nouveau module `CUBECOL` : valeurs par défaut, lecture/écriture de `ST.cubeCols`, panneau de curseurs RVB, variables CSS `--cube-*` |
| `interface/ui-reglages.js` | panneau **ÉCRAN 3D · COULEURS** dans APPARENCE |
| `interface/controle.js` | état `ST.cubeCols`, clé `cubeCols` dans la sauvegarde / lecture, `CUBECOL.apply()` quand la couleur de l’écran change |
| `index.html` | chargement de `interface/ui-cube-colors.js` avant `interface/ui-pistes.js` |
| `interface/colors.css` | cadres, libellés, valeurs, jauges des 8 petits écrans et du grand écran en `--cube-*`, avec `!important` pour primer sur les skins ; cadre des canevas `scope` et `env` |
| `sources/ui/ui-pistes/00-socle-molettes.js` | accesseurs `cubeC`, `cubeRGB`, `cubeHex` |
| `sources/ui/ui-pistes/01-edition.js` | onde ambre et courbe verte réglables ; redessin au changement de couleur |
| `sources/ui/ui-pistes/01a-cube-visualiseur.js` | textes, graphe d’échantillon et plan bleus réglables ; couleur dans la clé du cache du panneau |
| `sources/ui/ui-pistes/03-sons-tranches.js` | mini-onde des 8 petits écrans en ambre, numéro `T1…T8` en bleu, jauge en vert ; VU-mètre et fente des faders dans la couleur de la matrice (`CTRL.amb()`), plus de couleur de piste / fréquence / morphing |
| `interface/matieres/photo.css`, `interface/matieres/faders-boutons.css` | commentaires des VU-mètres mis à jour (couleur de la matrice) |
| `interface/ui-pistes.js` | reconstruit depuis `sources/` (`node outils/assembler.js`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 46.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js --check` | 8 sorties générées conformes à `sources/` |
| `node --check` sur les scripts modifiés | OK |
| `node outils/verifier.js` | app complète (84 scripts JS valides) |
| `node outils/tester.js` | 10 suites de tests réussies |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,11 Mo) |
| Chrome headless sur `index.html` | panneau présent : 3 couleurs, 9 curseurs, changement effectif, remise au défaut, persistance après rechargement |
| Chrome headless, couleurs personnalisées | 8 petits écrans : libellés, valeur et cadre en bleu, jauge en vert, halo de la mini-onde en ambre ; grand écran : titre, étiquette ENVELOPPE et cadre en bleu, courbe en vert, onde en ambre ; cube : panneau/plan bleus, courbe verte, onde ambre |
| `CTRL.applyEcran('P3')` après remise au défaut | la variable verte suit la couleur de l’écran (`#33FF66`) |
| grand écran sur les 12 skins | `canvas.env` et `canvas.scope` en bleu réglé, `ed-info` et ENVELOPPE en bleu réglé, courbe en vert et onde en ambre réglés ; aucun skin ne les remplace |
| VU-mètre des faders | `--vu-c` et `--led` = `CTRL.amb()` (couleur de la matrice) ; plus de `ROWC[i]`, de teinte par fréquence ni de teinte de morphing |

## 47. MATRICE SAMPLE = MATRICE SÉQUENCEUR — TRAITS, COULEUR, COULEUR DES CASES (2026-12-19)

La matrice de pads du **SAMPLER** (`KIT.matrice`, vues 1/3/5 et matrice des tranches) reprend le dessin exact
de la **matrice du séquenceur** (canvas `.pat` de l’écran PISTES) :

- **Épaisseur des traits** : écart de `6/432` de la largeur de la matrice (même que le canvas 432 × 432 du
  séquenceur), trait de `2/432` et trait de `4/432` pour la case choisie (`--u` posée par `fit()`).
- **Coins et cases** : cases carrées (plus de coins arrondis ni de bordure pointillée), fond des cases vides
  dans la **couleur de la matrice** (`CTRL.amb()`, `CTRL.rgba` du séquenceur) en damier `.16` / `.09`, contour
  dans la même couleur à `.38` ; contour de la case choisie en **#7FD8FF**, point de pad joué en `#FFF2D6`.
- **Couleur des cases pleines** : palette des rangées du séquenceur **ROWC** (rouge, orange, jaune, vert, cyan,
  bleu, violet, rose), une couleur par rangée, dans tous les états (y compris les modes de jeu), avec le même
  halo de couleur et plus de motif pointillé ni de dégradé radial.
- **Textes des pads** (matrices 2 × 2 à 6 × 6) : `#140C05` sur case pleine, couleur de la rangée sur case vide.

### 47.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/composants/matrice.js` | palette ROWC partagée avec le séquenceur, `--u = taille/432`, `--mat-accent(-rgb)` depuis `CTRL.amb()`, damier des cases vides |
| `interface/composants/kit.css` | `.kit-mat` / `.kit-pad` : écart et traits proportionnels, coins carrés, couleurs de la matrice et des rangées, choix `#7FD8FF` |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 47.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check interface/composants/matrice.js` | OK |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,11 Mo) |
| Chrome headless, SAMPLER › vue 5 MATRICE | 64 pads, matrice de 347 px : `--u` = 0,8032 px, écart 4,82 px ; vide = damier rgba(51,255,102,.09/.16) + contour rgba(51,255,102,.38) ; plein = rgb(255,64,64) (rangée 1) ; choisi = contour rgb(127,216,255) |

## 48. MATRICE SAMPLE — FOND DES CASES RETIRÉ (2026-12-19)

Le fond ajouté aux cases vides de la matrice du SAMPLER est retiré : les cases vides sont désormais
**transparentes** (elles laissent voir le fond de l’écran) et ne gardent que leur contour dans la couleur de
la matrice. Les cases pleines gardent leur couleur de rangée ROWC ; le contour de la case choisie
(`#7FD8FF`) et le point de pad joué (`#FFF2D6`) restent inchangés.

### 48.1 Fichier touché

| Fichier | Changement |
|---|---|
| `interface/composants/kit.css` | `.kit-pad` : `background: transparent` (suppression du damier `:nth-child(4n+1)` et du fond `.09`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 48.2 Vérification faite ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| Chrome headless, SAMPLER › vue 5 MATRICE | case vide : `background: rgba(0, 0, 0, 0)` ; case pleine : `rgb(255, 64, 64)` (rangée 1) ; case choisie : contour `rgb(127, 216, 255)` |

## 49. APPARENCE — ENREGISTRER LE SKIN (COPIE COMPLÈTE AVEC TOUS LES PARAMÈTRES) (2026-12-19)

Une ligne **ENREGISTRER** (champ de nom + bouton **ENREGISTRER LE SKIN**) est ajoutée dans
**RÉGLAGES › APPARENCE**, juste après **COPIER CE SKIN**. Elle crée un skin perso contenant une copie
complète de l’apparence en cours :

- **Skin** : `base`, les 5 couleurs du skin (FOND, TOUCHES, TOUCHE ALLUMÉE, TEXTE, ACCENT), l’image de fond
  et, pour un skin généré, le `packId` de ses images.
- **Apparence** : COULEUR DE LA FAÇADE, MODE 4 PISTES + PAGE A/B, PISTES AFFICHÉES, COULEUR DE L’ÉCRAN,
  FOND DES ÉCRANS, STYLE DE L’ÉCRAN, MATRICE 8×8, FORME D’ONDE, COMMANDES, MODE LÉGER, ÉCRAN ALLUMÉ,
  les trois couleurs de l’ÉCRAN 3D, le métal des faders, l’accent effectif (`--amb`) et l’état des cinq
  couleurs RVB (`COLORS`).

Le skin est rangé dans le document `skins` comme les autres skins perso ; le bouton l’applique et le
sélectionne. En choisissant ce skin plus tard, `SKIN.apply()` restaure tous ces réglages (styles, classes,
modules et état ST) puis réapplique les variables du skin et l’accent capturés. Les anciens skins perso
(sans champ `app`) gardent leur comportement ; les skins fournis ne changent pas. La base **PHOTO** est
aussi proposée dans le choix de base d’un skin perso (un skin enregistré depuis PHOTORÉALISTE GA-1 reste
donc sur cette base).

Correction associée au démarrage : un skin perso dont l’id est retenu était remplacé par « photo » au
premier `apply()` avant le chargement du document `skins` ; la clé n’est plus écrasée avant cette lecture.

### 49.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/ui-skins.js` | `snapApp()`, `applyApp()`, `saveComplete()`, `packId` des skins générés, `base` vide acceptée, démarrage qui garde l’id d’un skin perso |
| `interface/ui-reglages.js` | ligne **ENREGISTRER** + bouton **ENREGISTRER LE SKIN**, option **PHOTO** dans BASE |
| `interface/ui-colors.js` | `COLORS.import()` pour restaurer les cinq couleurs RVB d’un skin enregistré |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 49.2 Vérifications faites ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check` sur `ui-skins.js`, `ui-colors.js`, `ui-reglages.js` | OK |
| `node outils/verifier.js`, `node outils/tester.js` | app complète et 10 suites de tests réussies |
| Chrome headless, clic sur **ENREGISTRER LE SKIN** | bouton présent, nouveau skin perso créé et sélectionné ; `app` contient façade, écran, fond, style, disposition, couleurs 3D, métal, accent et couleurs RVB |
| Chrome headless, tout modifier puis appliquer NUIT puis le skin enregistré | tous les paramètres restaurés : écran P3, style classique, fond #112233, façade #AABBCC, couleurs 3D, métal or, grille grande, onde cachée, commandes en bas, mode léger, veille non, mode 4 pistes non, page B, piste T8 masquée, accent #112233, couleurs RVB |
| Chrome headless, rechargement dans un nouvel onglet | le skin perso reste sélectionné, relu depuis le document `skins`, et tous ses paramètres sont réappliqués |

## 50. FONDS NOIRS DES MATRICES SAMPLE ET DU GRAPH DU SLICE RETIRÉS (2026-12-19)

Les fonds pleins noirs des vues « sample » du cube sont retirés :

- **Matrice à plat du cube** (`drawFlatSliceMatrix`, double-tap sur le cube — matrice des samples/ pads ou
  matrice des tranches) : plus de `fillRect` `#0C0C0B` sur tout le canevas ; seules les cases, leurs
  contours, leur halo et le texte restent dessinés.
- **Graph du slice dans le grand graphe 3D** (`drawSliceMatrix`, piste ÉCHANTILLONS en mode TRANCHES) :
  plus de fond `#0C0C0B` sur le canevas `scope` ; le plan du cube reste visible derrière la matrice des
  tranches.
- **Petit graphe du sample / de la tranche** dans le panneau PARAMÈTRES (`cubeDrawSampleGraph`) : plus de
  fond `rgba(8,14,12,.66)` derrière le cadre bleu ; le cadre, la grille et l'onde sont conservés.

La matrice de pads du SAMPLER garde ses cases vides transparentes (section 48).

### 50.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js` | suppression des `fillRect` de fond dans `drawFlatSliceMatrix` et `drawSliceMatrix` ; `globalAlpha = A` conservé pour le fondu du zoom |
| `sources/ui/ui-pistes/01a-cube-visualiseur.js` | suppression du fond sombre de `cubeDrawSampleGraph` |
| `interface/ui-pistes.js` | reconstruit depuis `sources/` (`node outils/assembler.js`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 50.2 Vérification faite ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` puis `--check` | interface/ui-pistes.js reconstruit ; 8 sorties conformes |
| `node --check interface/ui-pistes.js` | OK |
| recherche `#0C0C0B` / `fillRect(0, 0, W, H)` dans les fonctions concernées | plus de fond plein dans `drawFlatSliceMatrix`, `drawSliceMatrix` ni `cubeDrawSampleGraph` |
| `node outils/verifier.js`, `node outils/tester.js` | app complète et 10 suites de tests réussies |

## 45. PANNEAU PARAMÈTRES · LE TEXTE SUIT L'ARÊTE INCLINÉE DU CUBE (2026-12-19)

Dans le cube 3D, la liste PARAMÈTRES restait droite verticalement alors qu'elle longe l'arête avant-droite
du cube, qui est inclinée par la perspective. Les bords gauche et droit du quadrilatère où la liste est
plaquée prennent désormais la pente de cette arête (`V0[7]` en haut, `V0[5]` en bas) : les colonnes de
texte et leurs jambages sont parallèles à l'arête, pendant que le haut et le bas prolongent toujours la face.

### 45.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01a-cube-visualiseur.js`, `interface/ui-pistes.js` | `qC0` : bords gauche/droit inclinés selon l'arête avant-droite du cube |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 45.2 Vérification faite ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js --check` | 8 sorties conformes |
| `node outils/verifier.js` | ✓ app complète |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,1 Mo) |
| Rendu navigateur | non vérifié ici |

## 44. PANNEAU SONS · LE CHOIX D'UN MOTEUR NE COUPE PLUS L'ESSAI SONORE (2026-12-19)

Dans le panneau SONS (appui long sur la pastille de la piste), choisir un moteur, un preset ou une
banque assignait bien le son, mais le son d'essai était coupé aussitôt : le redessin du panneau
lancé par `reopen()` (30 ms après) appelait `TB.allOff()`, qui envoie « toutes notes off » à toutes
les pistes. Sur une piste qui passait de BATTERIE à un synthé, on n'entendait donc rien (ou
l'ancienne note), ce qui donnait l'impression que l'assignation n'avait pas pris — en particulier
sur la piste 2.

- `renderSons(i, cut)` ne coupe les notes que lorsque `cut` est vrai.
- `sounds()` (ouverture du panneau) et l'abonnement qui suit le changement de piste passent
  `cut = true` ; `reopen()` (redessin après un choix) ne coupe plus rien : l'essai sonore de
  `CTRL.audition(i)` joue en entier.
- Le choix du moteur, d'un preset ou d'une banque garde le comportement d'avant (assignation,
  sauvegarde, redessin) ; seul l'essai sonore n'est plus interrompu.

### 44.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/03-sons-tranches.js`, `interface/ui-pistes.js` | `renderSons(i, cut)` ; `TB.allOff()` seulement à l'ouverture ou au changement de piste |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 44.2 Vérification faite ici (Windows, 2026-12-19, Chrome headless + CDP)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js --check` | 8 sorties conformes à `sources/` |
| `node outils/verifier.js` | ✓ app complète |
| `node outils/tester.js` | 10 suites de tests réussies |
| T2 BATTERIE → FM par le panneau SONS (clic réel), niveau de la piste pendant l'essai | avant : −120 dB (muet) ; après : −18,4 dB |
| Lecture du motif avec T2 en FM puis en VOIX | niveau piste ≈ −19,7 dB / −17,5 dB (le son de la piste suit le moteur) |

## 43. SMC / MIDI — LE CLAVIER SUIT LA PISTE CHOISIE (2026-12-19)

Le clavier branché sur le SMC restait sur la piste 2 après un changement de piste. En routage OMNI,
les notes lisaient `TB.S.midi.target`, que la sélection d'une rangée de la matrice COUCHES/SEQ ne
resynchronisait pas (elle écrivait directement `ST.sel`). La surbrillance suivait, mais les notes MIDI
restaient sur l'ancienne piste.

- `route()` (`interface/midi.js`) utilise désormais la piste choisie `ST.sel` en OMNI ; le routage par
  canal et la piste fixée par appareil (« NOTES VERS ») restent inchangés.
- La sélection d'une rangée de la matrice passe par `CTRL.pickTrack(r)` : met à jour `ST.sel` et le
  routage MIDI (cible + sustain/pitch bend) sans remettre la page de molettes à zéro.

### 43.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/midi.js` | `route()` : en OMNI, `ST.sel` fait foi |
| `interface/controle.js` | `syncMidiTrack()` partagé ; `pickTrack()` exporté |
| `sources/ui/ui-pistes/02-matrice.js`, `interface/ui-pistes.js` | les 6 sélections directes `ST.sel = r` de la matrice passent par `CTRL.pickTrack(r)` |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 43.2 Vérification faite ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node --check interface/midi.js`, `interface/controle.js`, `interface/ui-pistes.js` | OK |
| `node outils/assembler.js --check` | 8 sorties conformes |
| `node outils/tester.js` | 10 suites réussies |
| `node outils/tester-midi.js` | OK |

## 42. CLAVIER SUR LES TRANCHES · CHAQUE TRANCHE PARAMÉTRABLE (2026-12-19)

Quand une piste ÉCHANTILLONS joue des tranches au clavier, chaque touche joue la tranche correspondante
au lieu du sample entier transposé :

- En **JEU = CLAVIER** sur un loop (banque à une seule zone, hors pads), la touche `note − racine`
  déclenche la tranche de ce numéro (`playSlice`), et la gamme / transposition ne déplacent plus ces
  notes fixes (`fixe()`).
- Le clavier (écran CLAVIER et clavier du kit) commence désormais à la **note 36 (pad A1)** pour une
  banque de pads en PADS, ou à la **racine de la piste** pour les tranches ; l'octave choisie reste
  réservée aux autres pistes.

Chaque tranche/pad est réglable depuis les **8 molettes du SMC** : quand un pad est sélectionné dans la
matrice (JEU = CLAVIER, MODE DÉCOUPE = PADS, piste reliée à sa banque de pads), une page
**TRANCHE · <pad>** est ajoutée en tête des pages du son avec huit réglages du pad choisi :
LECTURE, DÉBUT, FIN, À L’ENVERS, ACCORD, GAIN, FILTRE, RACINE (cibles `pad:md`, `pad:a`, `pad:b`,
`pad:rev`, `pad:tune`, `pad:gain`, `pad:cut`, `pad:root`). Les huit petits écrans, les libellés et
l'écran PARAMÈTRES du cube affichent alors les valeurs de ce pad, et les molettes les modifient en direct.

### 42.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/modules/module-echantillons/01-lecture-pads-interfaces.js`, `moteur/modules/module-echantillons.js` | `play()` : tranche par touche pour un loop en CLAVIER ; `fixe()` étendu |
| `interface/ui-clavier.js`, `interface/composants/clavier.js` | base du clavier : 36 pour les pads, racine pour les tranches ; pas de gamme sur ces pistes fixes |
| `interface/ui-sampler.js` | réglages par pad `a`, `b`, `md`, `rev` et cibles `pad:…` (libellés courts) |
| `interface/params.js` | page `TRANCHE · <pad>` en tête des pages du son quand un pad est choisi |
| `interface/controle.js`, `interface/ui-reglages.js`, `interface/ui-learnlock.js`, `interface/ui-perso.js`, `interface/automation.js` | clés de page qualifiées `pad:…` |
| `sources/ui/ui-pistes/01-edition.js`, `interface/ui-pistes.js` | molettes de l'écran d'édition : cible `pad:…` |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 42.2 Vérification faite ici (Windows, 2026-12-19)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js` | 8 sorties générées conformes à `sources/` |
| `node --check` sur les scripts modifiés | OK |
| `node outils/verifier.js` | ✓ app complète |
| `python outils/fichier-unique.py` | `tambour-batterie.html` reconstruit (8,1 Mo) |
| `node outils/tester.js` | 10 suites de tests réussies |
| Rendu navigateur | non vérifié ici (Chrome headless bloqué par le bac à sable de la session) |

## 51. PADS — APPUI LONG SUR UN PAD, NORMALISER ET CROP SAMPLE (2026-12-20)

Sur la **page PADS** (SAMPLER, vue BANQUE ou MATRICE, mode PADS), l'appui long sur un pad ouvre
le menu de ses outils. Le menu (`menuPad`) contient désormais **NORMALISER** et **CROP SAMPLE**,
à côté d'IMPORTER, ENREGISTRER…, DÉCOUPER…, RÉGLAGES et EFFACER.

L'appui long des pads du SAMPLER est rendu plus tolérant au doigt (iPad) : il se déclenche à
380 ms au lieu de 520 ms, accepte un déplacement de 24 px au lieu de 10 px, et se rabat sur
`contextmenu` ou sur un `pointercancel` reçu après une tenue complète si le navigateur tactile
coupe le pointeur. Le reste de l'interface garde son délai et sa tolérance habituels.

L'ancien écran PADS n'est pas modifié.

**CROP SAMPLE** garde uniquement la partie sélectionnée sur le pad : `SMP.padCrop` ramène les
bornes du pad au début et à la fin choisis sur la forme d'onde, puis remet les deux poignées à
0 et 1. Le son d'origine n'est pas découpé dans la banque. **NORMALISER** appelle
`SMP.padNormalize` (gain réglé pour un pic à −0,4 dB, plafonné à ×4).

### 51.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/ui-sampler.js` | `menuPad` : ajout de **NORMALISER** et **CROP SAMPLE** ; matrices du PADS : `longMs: 380`, `longMove: 24` |
| `interface/composants/matrice.js` | transmet `longMs` et `longMove` à `UI.press` |
| `interface/ui-base.js` | `UI.press` : délai et tolérance d'appui long réglables, repli `pointercancel` et `contextmenu` |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 51.2 Vérification faite ici (Windows, 2026-12-20)

| Contrôle | Résultat |
|---|---|
| `node --check interface/ui-sampler.js`, `node --check interface/ui-base.js`, `node --check interface/composants/matrice.js` | OK |
| `node outils/verifier.js` | ✓ app complète |
| `node outils/tester.js` | 10 suites de tests réussies |
| Chrome headless, page PADS, appui long sur un pad | menu ouvert après 380 ms, **NORMALISER** et **CROP SAMPLE** présents |
| Chrome headless, appui long avec déplacement du doigt (15 px) | menu ouvert (tolérance 24 px) |
| Chrome headless, `pointercancel` après une tenue complète | menu ouvert |
| Chrome headless, clic **CROP SAMPLE** | sélection 25–75 % → bornes du pad à 50 % de la durée, poignées remises à 0 et 1 |
| Chrome headless, clic **NORMALISER** | gain porté à 4 sur un son de pic 0,1 |

## 52. FORME D'ONDE — ZOOM TACTILE (2026-12-20)

La forme d'onde du tiers haut (SAMPLER, vues BANQUE et ACCORDAGE, composant `KIT.onde`) accepte
un zoom tactile :

- **deux doigts** : pincement pour zoomer / dézoomer autour du milieu des doigts ; leurs
  déplacements communs font aussi glisser la vue. Le zoom va jusqu'à ×64.
- **un doigt loin des poignées** dans une vue zoomée : déplacement de la vue (panoramique).
- **un doigt sur une poignée** (à moins de 26 px) : déplacement de DÉBUT ou FIN, comme avant.
- **hors zoom**, toucher ou glisser loin des poignées place toujours la poignée la plus proche,
  comme avant ; le premier doigt d'un pincement ne déplace plus une poignée avant que le second
  doigt n'arrive.

L'échelle en millisecondes suit la portion visible. La vue revient au plein cadre quand le pad
choisi ou ses bornes (recadrage, crop) changent. Le zoom lui-même est local à l'écran, il ne
modifie ni le son ni les réglages du pad.

### 52.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/composants/tiers-onde.js` | vue zoomée `zv`, pincement à deux doigts, panoramique, échelle et marqueurs calculés sur la portion visible |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 52.2 Vérification faite ici (Windows, 2026-12-20)

| Contrôle | Résultat |
|---|---|
| `node --check interface/composants/tiers-onde.js` | OK |
| Chrome headless, pincement 25–75 % → 25–90 % | échelle 0–1000 ms → 57,7–827 ms ; DÉBUT/FIN inchangés (0,3 / 0,7) |
| Chrome headless, panoramique d'un doigt | échelle 218–988 ms, poignées inchangées |
| Chrome headless, glissement de la poignée DÉBUT | `a` passe de 0,3 à 0,34 |
| Chrome headless, toucher hors zoom loin des poignées | la poignée la plus proche se place au doigt (0,3 → 0,1) |

## 57. MATRICE SAMPLE — CASES VIDES TEINTÉES COMME LA MATRICE DU MOTIF (2026-12-21)

La **matrice sample** à plat de l'écran PISTES/MIXEUR (pads comme tranches) ne ressemble plus à un
motif de 64 cases vides :

- **Cases de la page** : chaque case prend le **damier de la matrice des pas** (`CTRL.rgba('.16')` /
  `CTRL.rgba('.09')`) et un contour `CTRL.rgba('.38')`, même quand le pad ou la tranche est vide ;
- **Pads / tranches chargés** : ils gardent leur couleur de pad par-dessus le damier (le pad choisi
  reste blanc avec son halo) ;
- **Cases hors page** (bas de la grille en modes 8 et 16) : inchangées, transparentes, contour `.12`.

Appliqué par défaut, dans les modes **8**, **16** et **64** pads par page, sans réglage à activer.

### 57.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/ui/ui-pistes/01b-cube-morph.js` | `drawFlatSliceMatrix` : damier `.16`/`.09` et contour `.38` pour les cases de la page (`inP`), cases hors page en `.12` |
| `interface/ui-pistes.js` | reconstruit depuis `sources/` (`node outils/assembler.js`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`) |

### 57.2 Vérification faite ici (Windows, 2026-12-21, Chrome headless)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js --check` | 8 sorties conformes à `sources/` |
| `node outils/verifier.js`, `node outils/tester.js` | app complète, 13 suites de tests réussies |
| Matrice sample, mode 64, 9 pads chargés | case vide de la page = `rgba(44,177,255,23)` (damier accent), contour visible ; pad plein = couleur du pad ; pad choisi = blanc |
| Matrice sample, mode 8, page 2 | cases de la page teintées, bas de grille hors page toujours transparent |

## 58. TAMBOUR VINYLE — LE VINYLE TIMECODE JOUE LE SON DE TAMBOUR EN DIRECT (2026-12-22)

Avant : en mode DJ, la source **TAMBOUR** n'affichait que la forme d'onde du live (le son restait sur le mixage
master, sans passer par la platine) et la source **VINYLE** ne jouait qu'un morceau chargé. Aucune des deux ne
permettait de faire avancer, ralentir, reculer ou arrêter le son de TAMBOUR avec le vinyle timecode.

### 58.1 Comportement ajouté

- **Nouvelle source `TAMBOUR VINYLE`** (5e choix de chaque platine, après TAMBOUR EN DIRECT). Elle se choisit
  sans morceau chargé ; l'entrée USB/timecode s'ouvre comme pour VINYLE (`djNeed`, `djExt`, `djAuto`).
- **Capture temps réel** : le mix TAMBOUR de `master.mk` (avant le gain du crossfader `dj.tam`) est branché sur
  l'**entrée 1 du `tb-deck`**. Le processeur l'écrit dans un anneau stéréo de 2 × 2^19 échantillons
  (≈ 10,9 s à 48 kHz, alloué seulement quand la source est choisie) puis le relit échantillon par échantillon.
  Le séquenceur, les synthés et les effets de TAMBOUR continuent donc de tourner en direct.
- **Le timecode pilote la lecture** : la vitesse et le sens décodés (`tc`, y compris `djExt` sur iPad) donnent
  la vitesse de la tête de lecture. À 100 % le son suit le direct avec **0,12 s de marge** (`tlag = SR × 0,12`,
  réserve pour pousser le disque vers l'avant) ; 50 % lit à mi-vitesse ; −100 % lit à l'envers dans l'anneau ;
  plateau arrêté = **silence** (fondu de vitesse). Le mode TAMBOUR VINYLE utilise la vitesse brute du sillon,
  sans le « démarrage/arrêt instantané » des morceaux : un ralenti à 50 % reste audible.
- **Raccrochage au direct** : après un scratch, un freinage ou une poussée, dès que la vitesse revient à
  ~100 % pendant 100 ms, un fondu de 12 ms ramène la tête sur le direct. Une poussée vers l'avant qui atteint
  le présent (`tclip`) se verrouille sur le direct jusqu'au relâchement (< 1,01). Après un arrêt de plus de
  120 ms, le mouvement suivant repart directement sur le direct.
- **Routage** : en source TAMBOUR VINYLE, le direct `dj.tam` est coupé (pas de double son) et la sortie de la
  platine passe par `vg` (volume), `xg` (crossfader) et le master, comme une source audio. Le FX de platine
  (`D.fx`) est refusé pour cette source, comme pour TAMBOUR EN DIRECT : son retour dans `fx.jeu` recréerait une
  boucle dans `master.mk` qui alimente l'anneau de capture. Les deux sources TAMBOUR restent exclusives : choisir
  TAMBOUR VINYLE sur une platine remet l'autre platine à MORCEAU et lui envoie `tam:0`. `▶ / CUE / ⟲` pilotent
  toujours le transport TAMBOUR ; les pads restent les 16 PATTERNS.
- **Interface** : libellé « TAMBOUR VINYLE », nom « TAMBOUR · VINYLE EN DIRECT », état de la platine avec la vitesse
  du vinyle et l'état du séquenceur, mention sur la forme d'onde du live, BPM de TAMBOUR + « TAMBOUR · VINYLE ».
  `TB.dj.info(k)` renvoie un objet pour la source 4 même sans morceau chargé ; `ui-duo` affiche « TAMBOUR VINYLE ».

### 58.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/worklet/14-platine.js`, `sources/tb-synth/12-platine.js` | `TBDeck` : champs `tam/tL/tR/tw/trp/tlag/tlock/tfade/tclip`, méthodes `tInit()` et `tRead()`, capture entrée 1, lecture anneau à la vitesse `tc`, silence à l'arrêt, verrouillage/fondu au direct ; statut `tam`, `tclip`, `toff` |
| `sources/moteur/26-module-dj.js` | sources 3/4 (TAMBOUR, TAMBOUR VINYLE), `djTamIn()` (branchement de `master.mk.out` sur l'entrée 1), `djNode` à 2 entrées, `djXf` (direct coupé en source 4, sortie platine dans le crossfader), `djPlay/Cue/Home/Follow` pour `src >= 3`, `djTick`/`djInfo`/`djExt`/`djNeed`, `djSrc` (exclusivité + `tam:0` à l'autre platine), `djFx` refusé pour `src >= 3` |
| `interface/ui-dj.js` | `SRCS` à 5 entrées, textes des platines en source 4, `play`/`live3` pour `src >= 3`, forme d'onde live et son libellé, `kk` de l'entrée qui reconnaît la source 4, libellé de la bulle ENTRÉE |
| `interface/ui-duo.js` | mention TAMBOUR VINYLE à côté du BPM |
| `moteur/engine/worklet.js`, `moteur/synthe-worklet.js`, `moteur/tb-synth-module.js`, `moteur/moteur.js` | reconstruits par `node outils/assembler.js` |
| `tambour-batterie.html` | reconstruit par `python outils/fichier-unique.py` |

### 58.3 Vérification faite ici (Windows, 2026-12-22, Chrome 159 headless)

| Contrôle | Résultat |
|---|---|
| `node outils/assembler.js --check` | 8 sorties conformes à `sources/` |
| `node outils/verifier.js` | app complète — 111 références HTML, 220 assets CSS, 86 scripts JS valides |
| `node outils/tester.js` | 13 suites de tests réussies (dont routage : plans standard et DJ acycliques) |
| Source 4, plateau arrêté, TAMBOUR en lecture | sortie du `tb-deck` nulle, entrée master `-120 dB` |
| Source 4, timecode simulé à 100 % (`ext`) | `sp=1`, RMS 0,54, `toff` ≈ 1 éch. (verrouillé sur le direct) |
| Timecode à 110 % puis maintenu | `sp=1,1` → `toff` positif croissant puis `tclip=1`, `toff=0` (verrou direct) ; au retour à 100 % `tclip=0` |
| Timecode à 50 % | `sp=0,5`, son présent (RMS 0,38), `toff` recule (lit dans l'anneau) ; retour à 100 % → `toff` ≈ 0 |
| Timecode à −100 % | `sp=-1`, son présent (RMS 0,35), `toff` très négatif (marche arrière) |
| Timecode à 0 % | RMS = 0, master `-120 dB` ; relance à 100 % → son présent, `toff` ≈ 0 |
| Crossfader à fond sur l'autre platine (source 4) | `xg=0`, master `-120 dB` ; au centre `xg`=sortie platine, son présent |
| Retour en TAMBOUR EN DIRECT (source 3) | `d.src=3`, master ≈ `-16 dB` sans vinyle : le direct d'origine reste intact |

La platine USB physique n'était pas disponible : le timecode a été simulé par des messages `ext` (même chemin
`tc → vitesse` que le module natif iPad). À confirmer sur l'iPad avec le vinyle réel.

## 59. VINYLE · SORTIE IPAD — LE TIMECODE USB NE COUPE PLUS LE SON DE L'IPAD (2026-12-22)

Constat sur iPad avec une platine branchée en USB pour le timecode : le son de TAMBOUR ne sortait pas de
l'iPad (casque / haut-parleur intégré). L'ancien routage partait de l'idée que « platine lue = écoute au casque
de la platine » : `applyRoute` ne réaffirmait que l'entrée USB et appelait `overrideOutputAudioPort(.none)`.
Or WebKit (navigator.audioSession / reprise du contexte) peut reposer `playAndRecord` **sans**
`defaultToSpeaker` : iOS route alors vers le récepteur, et si le périphérique USB expose une sortie, iOS la choisit.

### 59.1 Ce qui change

- **`applyRoute` traite le timecode avant le test de catégorie** : même si WebKit a reposé `playback` ou un
  `playAndRecord` sans options, on réapplique la configuration complète du vinyle.
- **`configurerVinyle(_:)`** (natif) réaffirme à chaque réévaluation de route :
  `playAndRecord` + mode `measurement` + options `[defaultToSpeaker, allowBluetoothA2DP, mixWithOthers]`,
  activation, puis `setPreferredInput` sur le port USB du timecode et 2 canaux d'entrée. La sortie reste sur la
  route par défaut d'iOS (casque branché sur l'iPad s'il y en a un, sinon haut-parleur intégré).
- **`tcOpen`** vérifie aussi `categoryOptions.contains(.defaultToSpeaker)` avant de sauter la pose de catégorie
  (avant, seuls catégorie et mode étaient testés).
- **Si iOS garde quand même le périphérique USB en sortie** : `AVAudioSession` n'a pas de `setPreferredOutput`.
  On tente la seule commande publique, `overrideOutputAudioPort(.speaker)`, seulement quand `deckOut()` reconnaît
  la sortie du périphérique USB de la platine (nom identique à l'entrée ; un casque USB distinct n'est pas touché).
  Puis 250 ms plus tard on VÉRIFIE `currentRoute` : entrée USB toujours sélectionnée **et** `deckOut()` devenu faux
  → `sortieIpadForcee = true` (l'override est conservé). Sinon (iOS a pris le micro intégré, ou la sortie de la
  platine reste) → `sortieIpadRefusee = true`, retour immédiat à `override none` + entrée USB. Les drapeaux sont
  remis à zéro à `tcStop` et à chaque `tcOpen`.
- **Diagnostic** : `audioRoute()` renvoie en plus `mode`, `options`, `sortieIpadForcee`, `sortieIpadRefusee`.
  La ligne iOS de la bulle ENTRÉE affiche « SORTIE IPAD FORCÉE (ENTRÉE USB TIMECODE CONSERVÉE) » ou, en cas
  de refus d'iOS, « iOS REFUSE LA SORTIE IPAD AVEC CETTE ENTRÉE USB : BRANCHEZ LE CASQUE SUR LA SORTIE DE LA
  PLATINE ». L'ancien message « iOS ENVOIE LE SON VERS LA PLATINE : ÉCOUTE AU CASQUE BRANCHÉ SUR ELLE » est retiré.

### 59.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift` | `configurerVinyle`, réordonnancement de `applyRoute` pour `tcWanted`, essai de sortie iPad vérifié, drapeaux, `audioRoute` enrichi, condition `tcOpen` sur `defaultToSpeaker` |
| `interface/ui-dj.js` | texte diagnostic de la route iOS dans la bulle ENTRÉE (force / refus / chemin attendu entrée USB → sortie iPad) |
| `tambour-batterie.html` | reconstruit localement (`python outils/fichier-unique.py`, fichier ignoré par Git) |

### 59.3 Vérification faite ici (Windows)

- `node --check interface/ui-dj.js` OK ; `node outils/assembler.js --check` : 8 sorties conformes ;
  `node outils/verifier.js` : app complète, 86 scripts JS valides ; `node outils/tester.js` : 13 suites réussies.
- Le Swift n'a pas pu être compilé ici (pas de Xcode sous Windows) : seuls les délimiteurs ont été contrôlés.
  **À compiler et à tester sur l'iPad avec la vraie platine USB.**
- Mode opératoire du test iPad : brancher la platine en USB, choisir TAMBOUR VINYLE, appuyer sur ▶ pour lancer
  TAMBOUR. Dans la bulle ENTRÉE, la ligne doit indiquer une SORTIE casque / haut-parleur intégré (ou
  « SORTIE IPAD FORCÉE »). Si elle affiche « iOS REFUSE… », communiquer la ligne `iOS · ENTRÉE … · SORTIE …`.

## 60. TAMBOUR VINYLE · SCRATCH · FREEZE — ENREGISTRER LES MOTIFS SUR LES PADS BAS (2026-12-22)

Dans le mode DJ, source TAMBOUR VINYLE, mode de pads SCRATCH, les 16 pads deviennent un graveur de motifs :

- **Pads 1–8 (haut, indices 0–7)** : cocher les pistes T1–T8 à graver. Toutes peuvent être cochées ; on peut
  encore ajouter ou retirer une piste tant que FREEZE est seulement armé (pas après le déclenchement).
- **SHIFT + SCRATCH** arme/désarme FREEZE. Le libellé du bouton SCRATCH devient **FREEZE**, clignotant
  (animation `recblink`). Un appui simple sur FREEZE armé déclenche la capture ; SHIFT+SCRATCH la désarme.
- **Départ de la capture** : au prochain **début du song**, c.-à-d. le prochain début de cycle du pattern ancré
  sur `master.c0` (`cycle = 16 × ceil(longueur max des pistes / 16)`, même calcul que `launchAt`). On n’enregistre
  donc jamais au milieu d’une mesure/du cycle.
- **Contenu enregistré** : pour chaque piste cochée, **son motif** (T.len borné au nombre de pas du motif) est
  capturé au format **WAV brut** (stéréo, fréquence du contexte) par un enregistreur `tb-rec` branché sur
  `G.V[i].inp`, c’est-à-dire **avant le routage de la piste**. Un `AudioBuffer` et un vrai Blob `audio/wav`
  (en-tête RIFF) sont gardés pour chaque clip.
- **Affectation** : à la fin de la capture, chaque clip est placé sur le **pad bas correspondant** :
  T1 → pad 9 (indice 8), …, T8 → pad 16 (indice 15). Les autres pistes restent vides (affichées « — »).
  FREEZE se désarme et le bouton redevient SCRATCH.
- **Réécoute par le routage** : toucher un pad bas qui porte un clip le sélectionne (il clignote) et le clip est
  réinjecté dans **`G.V[j].inp`**, donc il traverse toute la tranche (drive, filtre, effets, pan, niveau…)
  avant d’arriver au mix master et à l’anneau du vinyle. On peut enregistrer les huit pistes puis ne sélectionner
  que les pads batterie à scratcher. La sélection peut être multiple (tous les clips choisis sont relus ensemble,
  redémarrés alignés au même instant) ; retoucher un pad le désélectionne.
- **Piste du séquenceur muette, moteur vivant** : pendant qu’un clip de la piste j est sélectionné,
  `SEQ_FREEZE_MUTE` (masque binaire lu par `stepTrack` et par l’arpège) empêche le séquenceur de déclencher les
  événements de la piste j ; les voix déjà en cours de cette piste sont coupées à la sélection. Mais `r.tick`,
  `master.next`, les pas des autres pistes et l’horloge continuent d’avancer. Désélectionner rend la piste live
  immédiatement disponible au pas courant. Quitter SCRATCH ou TAMBOUR VINYLE arrête les clips et rend la main aux
  pistes live.
- **API** : `TB.dj.freeze.arm(k)`, `.start(k)`, `.pad(k,i)`, `.state(k)`, `.stop(k, bool)`, `.clear(k)` ; diagnostic
  `.mute` (masque courant) et `.ticks` (compteurs des pistes). Le détail est aussi dans `TB.dj.freeze.state(k)`
  (`sel, arm, rec, clips, pick, players, pending, mask, t0`).

### 60.1 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/moteur/26-module-dj.js` | état `fz` par platine, `djFz*` (arm, start, pad, mute, stop, clear, capture `tb-rec`, lecteurs bouclés), hooks dans `djPadT`, `djPadMode`, `djSrc`, `djTick` |
| `sources/moteur/09-sequenceur.js`, `sources/moteur/21-arpegiateur.js` | masque `SEQ_FREEZE_MUTE` : piste ignorée dans `stepTrack` et dans les notes d’arpège, sans arrêter les compteurs |
| `sources/moteur/33-api-publique.js` | section `TB.dj.freeze` |
| `interface/ui-dj.js` | 16 pads SCRATCH en TAMBOUR VINYLE (haut T1–T8 à cocher, bas = clips WAV, clignotement, « — » vide), bouton SCRATCH → FREEZE clignotant via SHIFT, textes d’état |
| `moteur/moteur.js` | reconstruit (`node outils/assembler.js`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`, ignoré par Git) |

### 60.2 Vérification faite ici (Windows, Chrome visible sur l’écran 2, un seul onglet, sans headless)

Harnais de test servi par `scripts/servir.js` et exécuté dans la fenêtre Chrome visible (33 assertions) :
**33 / 33 OK**.

| Contrôle | Résultat |
|---|---|
| Pads haut = pistes, sélection T1/T5 (17), ajout/retrait de T8 pendant l’armement | OK |
| SHIFT+SCRATCH armé : bouton SCRATCH devient FREEZE clignotant, 16 pads dont haut T1–T8 et bas vides « — » | OK |
| FREEZE : `rec=1`, 2 captures en attente ; fin après ~3 s ; `arm` revient à 0 ; bouton redevient SCRATCH | OK |
| Date de capture | multiple exact de 16 pas par rapport au début du song (`q = 1,000`) |
| Clips T1/T5 | WAV stéréo 48 000 Hz, 96 000 éch. (2,000 s = 16 pas), 384 044 octets avec en-tête `audio/wav` |
| Affectation | clips sur les pads bas T1/T5 seulement, autres vides |
| Sélection pad bas T1 | `pick=1`, lecteur bouclé présent sur la piste 1, signal vu sur la tranche (0,27) : le clip passe bien par le routage |
| Masque des pistes | `SEQ_FREEZE_MUTE=1` pour T1, puis 17 pour T1+T5 ; les ticks T1 et T5 avancent pendant ce temps (57→61) |
| Désélection T1 | `pick=16`, T5 reste masquée, le moteur continue ; pad sélectionné clignote (états false/true observés) |
| `node --check` / `outils/assembler.js --check` / `outils/verifier.js` / `outils/tester.js` | OK, 13 suites réussies |

Limite connue : la capture prend le motif courant de la piste (`T.len`) ; les chaînes de motifs (MOTIF › CHAÎNE) ne
sont pas déroulées dans ce lot. Le timecode réel n’a pas été rejoué ici : le test valide le graveur, les clips,
le routage et le masquage du séquenceur ; le scratch vinyle lui-même reste celui de TAMBOUR VINYLE (déjà vérifié §58).

## 61. VINYLE SUR IPAD — LE TIMECODE ARRIVE MAIS LE SON NE SORT PLUS (2026-12-22)

Symptôme signalé après le correctif de routage §59 : en source **VINYLE** sur un morceau chargé, le timecode USB
est reçu et la position avance, mais **aucun son ne sort de l’iPad** ; repasser par VINYLE ne rétablit rien.
Le décodeur et le morceau sont donc hors de cause : c’est le moteur de sortie Web Audio qui reste muet.

### 61.1 Cause trouvée et corrections

- **Contexte Web Audio non relancé sur la voie native.** Dans `djOpen`, l’écouteur `statechange` qui rappelle
  `ctx.resume()` était installé **après** le `return` de la voie native `DJ.nat.start()` : sur iPad, cette voie
  n’avait donc jamais ce guetteur. `tcOpen` pose `playAndRecord/measurement` puis l’essai de routage change la
  route : iOS suspend/interrompt le moteur WebKit ; le timecode natif continue d’arriver, le morceau « joue »
  (D.sp, position), mais le Web Audio reste `suspended/interrupted` et ne produit plus de son.
  → guetteur installé **avant** le choix de la voie native ; après un succès de `nat.start()` on appelle
  `ctx.resume()` immédiatement s’il n’est pas `running`, puis une seconde fois à +400 ms (fin des notifications
  de route). Le même guetteur rattrape aussi une suspension ultérieure (changement de route, d’appareil).
- **Boucle d’essai de sortie iPad.** `tcOpen()` remettait `sortieIpadRefusee = false` à chaque réouverture du
  moteur. Or `configurerVinyle` tente `overrideOutputAudioPort(.speaker)` quand `deckOut()` voit la platine en
  sortie ; si iOS reprend alors le micro intégré, le moteur redémarre, `tcOpen` efface le refus, l’essai repart :
  la route ne se stabilisait jamais. → le refus reste acquis jusqu’à `tcStop` (seul endroit qui remet les trois
  drapeaux à zéro). `setPreferredInputNumberOfChannels` n’est plus rappelé dans `configurerVinyle` (il reste posé
  une fois dans `tcOpen`) pour ne pas provoquer de reconfiguration à chaque réévaluation.

### 61.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/moteur/26-module-dj.js` | `_tbRes` (écouteur statechange → `ctx.resume`) installé avant la voie native ; `ctx.resume()` après `DJ.nat.start()` réussi + rappel à 400 ms |
| `plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift` | `tcOpen` ne réarme plus `sortieIpadRefusee` ; suppression du `setPreferredInputNumberOfChannels` répété dans `configurerVinyle` |
| `moteur/moteur.js` | reconstruit (`node outils/assembler.js`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`, ignoré par Git) |

### 61.3 Vérification faite ici (Windows, Chrome visible sur l’écran 2, un seul onglet, sans headless)

| Contrôle | Résultat |
|---|---|
| Harnais « voie native » : faux `nat.start()` qui fait `ctx.suspend()` comme iOS | **6 / 6 OK** : le guetteur est installé avant l’appel, le contexte redevient `running` au retour de `nat.start`, puis après une suspension ultérieure |
| Harnais « MORCEAU → VINYLE » avec un WAV 440 Hz chargé et timecode `ext` simulé | **4 / 4 OK** : MORCEAU RMS 0,176 ; VINYLE RMS 0,178, `sp=1, tc=1, src=1, tam=false` ; après passage par TAMBOUR VINYLE + SCRATCH + FREEZE armé puis retour VINYLE : son présent, `mute=0` |
| `node outils/assembler.js --check`, `node --check moteur/moteur.js`, `node outils/verifier.js` | OK |
| `node outils/tester.js` | 13 suites réussies |

Le Swift n’est toujours pas compilable ici (pas de Xcode sous Windows) : à reconstruire en IPA et à confirmer sur
l’iPad avec le timecode USB réel.

## 62. FREEZE AUSSI EN TAMBOUR (EN DIRECT) — LES PADS SORTENT SUR LE ROUTAGE DE LA PLATINE A (2026-12-22)

Demande : FREEZE ne doit pas être limité à TAMBOUR VINYLE. En source **TAMBOUR** (3, EN DIRECT), les 16 pads SCRATCH
gravent et sélectionnent les clips de la même façon ; les clips choisis doivent sortir par le **routage de la platine A**
(volume, crossfader, FX, master) et non par le bus TAMBOUR direct de la platine qui porte le live. En source
**TAMBOUR VINYLE** (4), le comportement reste celui du §60 : les pads jouent sur la piste TAMBOUR VINYLE (le vinyle).

### 62.1 Fonctionnement ajouté

- **FREEZE accessible pour les sources 3 et 4.** Les gardes `src === 4` de `djFzMute`, `djFzPad`, `djFzArm`, `djFzStart`,
  `djFzRestart` et `djPad` (mode 7) acceptent maintenant `src === 3 || src === 4`. L’interface affiche les 16 pads
  FREEZE et le bouton SCRATCH → **FREEZE clignotant** aussi en TAMBOUR EN DIRECT ; SHIFT+SCRATCH arme, FREEZE grave.
- **Bus FREEZE → platine A (source 3 seulement).** `djFzMute` calcule un masque `b` des clips sélectionnés sur une
  platine en source 3, puis `djFzBusApply(b)` :
  - réveille la platine A (`djNode(0)` s’il faut) et crée un gain `DJFZ_BUS` qui entre dans **`D0.vg`** (donc volume,
    crossfader `xg`, dry/FX et master de la platine A) ;
  - pour chaque piste j sélectionnée : débranche ses sorties de tranche `out` (sèche) et `fx` (mouillée) des bus
    principaux (liens mémorisés depuis `G.moteur.liens`) et les branche dans `DJFZ_BUS` ; `DJFZ_CUT[j]` retient les
    liens d’origine ;
  - en source 3, le `xg` de la platine A est ouvert quand son `fz.pick` est non nul (sa sortie tb-deck est muette en
    source 3) pour laisser passer le bus ; sinon il reste à 0 comme avant ;
  - dès qu’un clip est désélectionné, ou que l’on quitte TAMBOUR / SCRATCH / passe en TAMBOUR VINYLE, les sorties
    sont débranchées du bus, les liens `out`/`fx` d’origine sont rétablis (`DJFZ_CUT[j] = null`) et `DJFZ_BUSMASK`
    revient à 0. Aucun branchement n’est défait en source 4 (l’anneau du vinyle reçoit le mix master par §60).
- **Mute du séquenceur inchangé** : tant qu’un clip de la piste j est sélectionné (source 3 ou 4), sa piste live est
  ignorée par `stepTrack`/l’arpège, les voix en cours sont coupées, mais `r.tick`, `master.next` et l’horloge
  continuent. En TAMBOUR direct, les autres pistes live restent donc sur le chemin TAMBOUR de leur platine, tandis
  que le clip de la piste j passe par la platine A.
- **API de diagnostic** : `TB.dj.freeze.mute` (masque séquenceur), `.bus` (masque du bus A), `.cuts` (tableau des
  huit pistes actuellement déviées), en plus de `.ticks`.

### 62.2 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/moteur/26-module-dj.js` | gardes 3/4 pour FREEZE ; `djFzMute` calcule le masque A ; `djFzBusApply`, `DJFZ_BUS`, `DJFZ_CUT` ; condition `xg` source 3 sur la platine A ; rétablissement des liens |
| `sources/moteur/33-api-publique.js` | diagnostics `freeze.bus` et `freeze.cuts` |
| `interface/ui-dj.js` | FREEZE et pads à 16 entrées aussi en TAMBOUR (source 3), état « TAMBOUR → PADS JOUÉS SUR LE ROUTAGE DE LA PLATINE A » |
| `moteur/moteur.js` | reconstruit (`node outils/assembler.js`) |
| `tambour-batterie.html` | reconstruit (`python outils/fichier-unique.py`, ignoré par Git) |

### 62.3 Vérification faite ici (Windows, Chrome visible, un seul onglet, sans headless) — 23 / 23 OK

- B = TAMBOUR EN DIRECT + SCRATCH : SHIFT+SCRATCH armé, bouton FREEZE clignotant, 16 pads
  (haut T1–T8, bas vides) ; capture T1/T5 (3 s) → clips WAV sur pads bas ; aucun bus avant sélection.
- Pad bas T1 sélectionné sur B : `pick=1`, `bus=1`, `cuts[0]=true`, `mute=1`, platine A réveillée ;
  **signal mesuré sur `D0.xg` : pic 0,2695** (le clip T1 sort bien par le routage de A) ; pad clignotant ;
  compteurs T1/T5 continuent d’avancer.
- Désélection T1 : `bus=0`, `mute=0`, `cuts[0]=false`, `D0.xg` revient à 0 (pic 0,00000), liens rétablis.
- Variante TAMBOUR sur la platine A elle-même : pad T1 sélectionné → `bus=1`, pic `D0.xg` 0,2695 ;
  désélection → `bus=0`, graphe rétabli.
- `assembler.js --check`, `verifier.js`, `tester.js` (13 suites) : OK.

Limite : seules les sorties de tranche `out`/`fx` sont déviées vers le bus A ; le départ d’envoi (`envoi` → BBD/réverb
globale) reste branché sur le bus principal. En TAMBOUR VINYLE le chemin complet `master.mk → anneau → tb-deck` reste
inchangé.

## 63. TAMBOUR VINYLE · SCRATCH TEMPS RÉEL — DISQUE VIRTUEL D’UNE MESURE, RELANCE, DÉRIVE, SLIP (2026-12-23)

> **Note (essai matériel du même jour) :** cette première version lisait la tête à `r = pw + ancre`, en intégrant le pas
> brut de phase du décodeur. L’essai réel sur le PC a montré que ce pas est très bruité et que la tête sautait pendant
> le scratch. Le **§64** remplace cette lecture par l’intégration de la vitesse lissée `tc`. Les chiffres du §63 sont
> ceux de la version initiale, avant ce correctif.

### 63.1 Cause trouvée

L’ancien TAMBOUR VINYLE relisait l’anneau du direct avec `ref = TW + j − tlag` (avance 120 ms par défaut). La main
posée sur le disque arrêtait la tête mais pas cette cible : dès qu’un maintien dépassait 0,12 s, la tête sautait au
présent, et une poussée vers l’avant ne pouvait jamais dépasser 120 ms. La lecture était aussi pilotée par
l’intégrale de la vitesse lissée (`tc`), pas par la position cumulée du sillon : les huit baby scratches de l’étude
initiale dérivaient d’environ 75 ms, et le son restait en retard de 120 ms même à vitesse normale.

### 63.2 Disque virtuel et lecture

- **`sources/worklet/13a-disque-magique.js`** : nouveau `TBDisqueMagique`, deux boucles `Float32Array` de
  **96 000 échantillons** (une mesure de 4 temps à 120 BPM = 2 s à 48 kHz). `cur` est le curseur de capture,
  `r` la tête de lecture (échantillons, non modulo), `ancre` le décalage de raccord, `avance = r − tw`.
- **Capture** : à chaque tranche, le mix TAMBOUR (entrée 1 du `tb-deck`) est recopié à `TW % 96000` **avant** d’être
  relu. On n’écrit que si le mix est audible (crête > 1e-4, relâchement sous 2,5e-5) et qu’aucune main n’est
  détectée : le silence du séquenceur ne remplace jamais la mesure ; le disque garde la dernière mesure intacte.
  La capture s’arrête aussi pendant un scratch (`main = 1`) pour ne pas écraser le point tenu.
- **Lecture à la position exacte du timecode** : `r = pw + ancre`, où `pw` est la position cumulée du décodeur
  (native `position` + `hostTime`, ou intégrale du pas brut du décodeur interne). À vitesse 1, `r` et l’écriture
  sont au même échantillon : le disque **colle au direct sans les 120 ms de tlag**. Reculer, tenir, pousser à ×2,
  revenir : la position est celle du sillon, donc un aller-retour revient exactement au même échantillon. `xpos`
  n’est plus une cible à rattraper par `tcorr` ; un saut de position ou une nouvelle époque réancre le disque.
- **Arrêt / relance** : le lissage de vitesse du mode TAMBOUR passe à 2 ms (au lieu de 12 ms) et la vitesse est
  amorcée à la première position valide. Le gain de sortie suit `min(1, |tc| × 40)` : fondu au silence quand la
  vitesse tombe à 0, sans toucher à `pw` : la relance repart exactement où le sillon s’est arrêté.
- **Main / raccrochage** : `main` passe à 1 quand `tc` s’écarte de 1 de plus de 16 % (ou de plus de 4,5 % avec
  plus de 8 % d’écart à la vitesse lente `vlent`), seulement après avoir vu le disque tourner normalement (`pret`).
  Il reste verrouillé (hystérésis) et ne retombe qu’après **10 ms consécutives** à moins de 6 % de la vitesse
  normale : un baby scratch qui traverse la vitesse 1 ne provoque pas de retour au temps prématuré.
  `verrou` vaut 0 pendant la main, 1 après le relâchement (ou après le fondu de retour au temps).
- **SLIP (retour au temps)** : option `slip` du `set`, ou message `{y:'slip', on:1}`. À la libération d’une main,
  `ancre` est recalculée pour replacer la tête sur le direct (`TW + j`, temps du séquenceur) ; un fondu croisé de
  **12 ms** (cosinus lissé) passe de l’ancienne tête à la nouvelle. Sans SLIP, l’ancre reste : le décalage
  physique du sillon est conservé (par exemple −600 ms après 600 ms de maintien).
- **API / interface** : `DJ.slip` (défaut 0), `TB.dj.slip` et `TB.dj.setSlip(bool)` ; le réglage est envoyé aux deux
  `tb-deck` (message `slip` et `slip` dans le `set` initial). Interrupteur **SLIP · RETOUR AU TEMPS** dans la bulle
  ENTRÉE · VINYLE TIMECODE, préférence `slip` conservée. `tlag` reste exposé et réglable pour **VINYLE (morceau)** ;
  TAMBOUR VINYLE n’a plus de cible « direct » à tlag (le texte de l’interface le précise).
- **Diagnostic** : `D.disque` expose `L, dL, dR, cur, r, rVieux, ancre, avance, main, vlent, pret, verrou, gw,
  fondu, fondu0, actif, ecrit`. `status.toff` devient l’écart de la tête au direct (`avance` à un échantillon près),
  affiché « ÉCART ».

### 63.3 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/worklet/13a-disque-magique.js` | **nouveau** `TBDisqueMagique` (état du disque virtuel d’une mesure) |
| `sources/worklet/14-platine.js` | `disque/slip/dRecal`, capture filtrée par présence de signal et par `main`, lecture `pw + ancre`, lissage 2 ms, fondu croisé SLIP, `tcReset`/saut de position réancrent, plus d’allocation de l’ancien anneau de 2^19 échantillons |
| `sources/assemblage.json` | ajout de `13a-disque-magique.js` avant `14-platine.js` (engine/worklet et synthe-worklet) |
| `sources/moteur/26-module-dj.js` | `DJ.slip`, `djSlip`, message `slip`, `slip` dans le `set` initial des deux platines |
| `sources/moteur/33-api-publique.js` | `TB.dj.slip` et `TB.dj.setSlip` |
| `interface/ui-dj.js` | interrupteur SLIP dans les réglages d’entrée, préférence, textes TAMBOUR VINYLE / disque virtuel |
| `outils/tester-disque.js` | **nouvelle suite** : A à I, timecode natif simulé à 93,75 Hz, source périodique sur une mesure |
| `outils/tester-dvs.js` | harnais horodaté recalé sur le contexte courant ; suivi de position cumulée, SLIP, `setSlip` ; tlag vérifié pour compatibilité |
| `outils/tester.js` | ajout de la suite « disque virtuel (scratch temps réel) » (15 suites) |
| `moteur/engine/worklet.js`, `moteur/synthe-worklet.js`, `moteur/moteur.js` | reconstruits par `node outils/assembler.js` |
| `tambour-batterie.html` | reconstruit par `python outils/fichier-unique.py` (ignoré par Git) |

### 63.4 Vérification faite ici (Windows, sans iPad ni platine)

- `node outils/tester-disque.js --mesurer` : **23 vérifications, 0 échec**.
- `node outils/tester.js` : **15 suites de tests réussies** ; `node outils/assembler.js --check` : 8 sorties
  conformes ; `node outils/verifier.js` : app complète, 86 scripts JS valides.

| Mesure (timecode simulé) | Résultat |
|---|---|
| A · vitesse normale, écart maximal avec le direct | **3,0e-8** (bruit d’arrondi Float32 ; plus de retard 120 ms) |
| B · disque tenu 1 s : silence (RMS) | **1,2e-8** |
| B · relance après 1 s : erreur de position | **0,000000 ms** ; le son relu est le sillon attendu (1,5e-8) |
| C · poussée ×2 : erreur de position / ressemblance RMS au sillon ×2 | **0,000000 ms** / **4,8e-9** ; +106,667 ms conservés |
| D · baby scratch ×8 (vitesse 1,5 puis −1,5, tenues) : dérive du même point | **0,000000 ms** ; son figé pendant les tenues : RMS max **8,7e-8** |
| E · réaction à l’arrêt (vitesse 0 → sortie sous −54 dBFS) | **17,40 ms** |
| F · SLIP : écart avec le séquenceur 0,901 s après la libération | **0,000000 ms**, `verrou = 1`, le son réentendu est le direct (1,5e-8) |
| F2 · SLIP pendant 8 baby scratches (±1,5×) | **0** relâchement prématuré de la main au passage par la vitesse 1 ; retour au temps à **0,000000 ms**, `verrou = 1` |
| G · sans SLIP : décalage conservé (maintien de 600 ms) | **−600,000000 ms** ; le direct retardé de 600 ms est retrouvé (2,9e-8) |
| H · séquenceur arrêté : le disque garde le son | RMS **0,207** ; mesure intacte (3,0e-8), `actif = 0`, tête toujours pilotée |
| I · copie stéréo du mix dans le disque | **0** échantillon manquant, **0** faux |

Ce que ces essais valident : le principe et les chiffres du scratch sur **timecode simulé** (messages `ext` horodatés
comme le décodeur natif). Le timecode réel, le travail sur la latence d’entrée/sortie de l’iPad et un éventuel
portage du disque en Swift n’ont pas été testés ici : la suite logique reste la mesure sur iPad avec la platine USB.
Le disque est dimensionné pour une mesure de 4 temps à 120 BPM (2 s) ; un tempo de séquenceur différent demanderait
d’ajuster sa longueur.

## 64. TAMBOUR VINYLE · SCRATCH RÉEL SUR PC — LE PAS BRUT DE PHASE FAISAIT SAUTER LA TÊTE (2026-12-23)

### 64.1 Ce que l’essai matériel a montré

Le branchement PC a d’abord été validé : la platine est un codec USB **`USB Audio CODEC` 08bb:2900 (PCM2900)**, vu par
Windows en « Microphone (USB Audio CODEC) ». Pour le timecode, il faut le format **2 canaux, 16 bits, 48 000 Hz**
(le format par défaut était 1 canal : le décodeur restait alors en mono, sans le sens). Dans Chrome, il faut choisir
l’entrée USB **brute** `Microphone (USB Audio CODEC) (08bb:2900)`, pas les alias « Default »/« Communications » qui
peuvent rester muets après un rebranchement. Avec le câble et ce format, l’app HTML réelle accroche le décodeur
**`q = 2`** ; la calibration a mesuré `f0 = 1021,23 Hz` (porteuse réelle ~1 020 Hz, `tc ≈ 1,00` après calibration).

Mais, platine branchée et timecode reçu, le scratch n’était pas continu : **le son sautait par morceaux**, comme des
trames sautées. Le son choisi n’était pas un autre problème : c’était le même défaut — la tête ne restait pas sur la
trame qu’elle venait de lire.

### 64.2 Cause : le bruit du pas de phase intégré dans la position

Le décodeur interne (voie `vin`, utilisée par Chrome sur PC) calcule, pour **chaque échantillon**, une différence de
phase `d` puis `v = d / w`. Cette valeur est déjà bruitée par la quantification/l’imperfection de la porteuse : sur
l’enregistrement réel du PCM2900, avec `f0 = 1000 Hz`, on mesure `v` : moyenne 1,0246, **écart-type 0,346**, minimum
**−0,885**, maximum **+3,998**, et 67 200 variations `|Δv| > 0,05` sur 2 s. Le `v` d’un échantillon n’est donc pas une
vitesse fiable.

La version §63 lisait la tête à `r = pw + ancre`, avec `pw` = intégrale de ce pas brut. Sur un signal simulé parfait
(pas constant), c’était exact ; sur le vrai PCM2900, la tête héritait du bruit : le déplacement intégré brut sautait
d’environ **12,5 échantillons par bloc** (écart-type), soit des avancées/retours erratiques pendant le scratch. C’est
la source des « sauts de trames ». Le décodeur fournit déjà la même vitesse filtrée sur 3 ms dans `tc` (le lissage
utilisé pour l’affichage et l’ancien moteur) : c’est cette estimation qu’il faut intégrer pour déplacer la tête.

### 64.3 Correction

- **`sources/worklet/14-platine.js`** : la tête `D.r` est désormais un état **incrémenté par `this.tc`** à chaque
  échantillon (`D.r += this.tc`), au lieu d’être recalculée par `this.pw + D.ancre`. `pw` reste mis à jour pour le
  diagnostic (`ancre = r − pw`), mais ne pilote plus la lecture. Le raccord initial pose `r = TW + j` ; le fondu de
  SLIP pose `r = TW + j` ; la voie de fondu `rVieux` avance aussi avec `tc` (et non plus avec le pas brut). Le reste
  (capture d’une mesure, gel pendant main, hystérésis 10 ms, SLIP 12 ms, relâchement) est inchangé.
- Conséquence : la tête suit une **vitesse lissée** (2 ms côté `ext`, 3 ms côté décodeur interne). Il subsiste un
  transitoire de ~2 ms au changement de vitesse (relance, poussée, demi-tour), puis la trajectoire est retrouvée ;
  le temps de réaction à l’arrêt mesuré est 15,63 ms.
- `outils/tester-dvs.js` : le cas C vérifie maintenant que la tête suit `tc` (1,06×) et non le pas de position brut
  (1,10×) ; c’est ce dernier qui est bruité sur le matériel réel.
- `outils/tester-disque.js` : B/C/D/F utilisent une horloge par tranche pour isoler le filtre ; tolérances de
  transitoire portées à ~2 ms (C, D) au lieu d’une exactitude artificielle à 0,05 ms. Le test A reste exact (3e-8).

### 64.4 Vérifications après correction

- **Enregistrement réel PCM2900 rejoué dans le worklet corrigé** (2 s, 48 kHz, stéréo) : après calage `f0 = 1021,23 Hz`,
  le déplacement de la tête par bloc de 128 éch. a un écart-type de **0,41 échantillon** (moyenne 128,42) contre
  **12,5 échantillons** pour l’intégration du pas brut sur le même enregistrement — le bruit de lecture est divisé
  d’environ 30×.
- **App HTML réelle dans Chrome**, entrée USB brute, source VINYLE puis TAMBOUR VINYLE : `q = 2`, `ch = 2`,
  `tcLock = true`, `tamOn = true`, séquenceur en marche ; après calibration `f0 = 1021,23`, `tc ≈ 1,00`.
- `node outils/tester-disque.js --mesurer` : **23 vérifications, 0 échec** :

| Mesure (timecode simulé, tête filtrée) | Résultat |
|---|---|
| A · vitesse normale, écart maximal avec le direct | **3,0e-8** |
| B · tenue 1 s, silence (RMS) / relance, erreur de position | **3,3e-10** / **0,000046 ms** ; son du sillon attendu : 1,4e-5 |
| C · poussée ×2 : erreur de position (transitoire) / ressemblance RMS | **1,989601 ms** / **4,1e-5** ; +106,667 ms conservés |
| D · 8 baby scratches : dérive résiduelle au même point / son figé (RMS max) | **1,989601 ms** / **2,7e-8** |
| E · réaction à l’arrêt (seuil −54 dBFS) | **15,63 ms** |
| F · SLIP : écart 0,901 s après / verrou / écart résiduel au direct | **−0,000814 ms** / 1 / 6,3e-4 |
| F2 · SLIP pendant 8 baby scratches : relâchements prématurés / écart final | **0** / **−0,000813 ms** |
| G · sans SLIP : décalage conservé | **−600,000000 ms** |
| H · séquenceur arrêté : le disque garde le son | RMS **0,207**, mesure intacte (3,0e-8) |
| I · copie stéréo | **0** échantillon manquant, **0** faux |

**À retester à la main** : le phénomène de sauts était reproductible sur la platine réelle avant ce correctif ; la
fluidité du scratch réel après ce changement reste à confirmer par un essai manuel avec l’app HTML rechargée
(`tambour-batterie.html` reconstruit). Le portage natif iPad et sa latence ne sont pas traités par ce §64.

## 65. DVS · GRAPHE DE CALIBRATION DE LA PORTEUSE — POURQUOI LE VINYLE RATTRAPE LA SÉQUENCE (2026-12-23)

### 65.1 Ce que l’essai réel a montré

Le scratch est devenu fluide, mais avec **SLIP = NON** le vinyle rattrapait la séquence au bout de quelques secondes :
le décalage créé par le scratch se résorbait peu à peu, sans saut brutal. La lecture des préférences enregistrées
dans Brave au moment de l’essai donne le dernier état : **`f0 = 1000`**, `slip = 0`, `tlagMs = 60`, `dvsMs = 20` —
**la calibration n’avait jamais été appliquée** (le bouton CALIBRER n’avait pas été validé).

Or la porteuse du disque est mesurée à **≈ 1021,23 Hz**. Avec `f0 = 1000 Hz`, le décodeur renvoie donc `tc = 1,02123×`.
La tête du disque virtuel avance à `tc` : elle gagne **21,23 ms par seconde** sur le direct TAMBOUR. Tout décalage Δ
est donc rattrapé en `Δ / 1,02123` secondes : 100 ms en 4,7 s, 200 ms en 9,4 s — exactement le symptôme observé.
Ce n’est pas un bug du suivi `D.r += tc` ni un retour au temps caché : c’est la conséquence arithmétique de l’absence
de calage (la fréquence réelle du disque n’est pas 1 000 Hz). Avec SLIP = OUI, le retour au temps est au contraire
voulu et quasi immédiat (fondu 12 ms).

### 65.2 Graphe de calibration DVS (et non courbe RIAA)

Le brief de calibration des vinyles numérisés (RIAA, sweep 20 Hz–20 kHz, distorsion) ne s’applique pas au timecode
DVS : ici on mesure une **porteuse de timecode** et une **vitesse**, pas la réponse en fréquence d’un préampli. On
applique en revanche sa règle d’or — mesurer avant de corriger, montrer cible / mesurée / corrigée — avec un graphe
dédié au DVS.

- **`interface/dvs-calibration.js`** (nouveau, chargé avant `ui-dj.js`) : `DVSCAL.stats`, `DVSCAL.verdict`,
  `DVSCAL.draw` (Canvas 2D, sans allocation dans les boucles audio). Aucun traitement temps réel : le DSP reste dans
  `tb-deck`.
- **Bulle ENTRÉE · VINYLE TIMECODE** : le canvas `.dvs-graph` (1024 × 460, affiché 512 px) est mis à jour toutes les
  120 ms avec `d.hz`, `d.tc`, `d.q`, `TB.dj.inputCh`, `TB.dj.f0`. Il trace :
  - **CIBLE 1,000×** (vert, pointillés) ;
  - **MESURÉE** = `|d.hz| / 1000` (ou /2000 si f0 est proche de 2 kHz) (orange pointillé) : la porteuse réelle ;
  - **CORRIGÉE** = `|d.tc|` (cyan plein) : la vitesse effective après `f0`, celle qui déplace la tête.
- **Verdict chiffré** (fenêtre glissante des 80 derniers points valides, ≈ 9,6 s) : moyenne `tc`, écart-type, nombre
  de points, porteuse moyenne Hz, ligne `f0 / NOMINALE / CALAGE APPLIQUÉ`. Dérive = `(moyenne tc − 1) × 1000` en
  **ms/s** :
  - `|dérive| ≤ 1,0 ms/s` → **CALÉ** ;
  - `≤ 3 ms/s` → **FAIBLE DÉRIVE · AFFINER LA CALIBRATION** ;
  - au-delà → **NON CALÉ · DÉRIVE +x ms/s → LE VINYLE RATTRAPE LA SÉQUENCE**.
- Seuls les points `q = 2` (stéréo), `0,5 < tc < 1,5` sont retenus ; le graphe affiche « EN ATTENTE DU TIMECODE
  STÉRÉO (q = 2) » sans verrou, et « SIGNAL MONO : IL FAUT 2 CANAUX POUR DÉCODER LE SENS » si `q = 1`.
  Quand `f0` change (CALIBRER, 1 kHz, 2 kHz, INVERSER), l’historique de la courbe corrigée est vidé pour ne pas
  mélanger des `tc` calculés avec deux `f0` différents ; la courbe mesurée reste, elle, à la fréquence réelle.
- **CALIBRER** (existant, 1,6 s) mesure la porteuse moyenne, fixe `f0 = moyenne |hz|`, puis `prefs.f0` est enregistré.
  Sur la porteuse réelle : **f0 = 1021,23 Hz** → la courbe corrigée cyan revient sur la cible 1,000×, le verdict passe
  à CALÉ et le décalage d’un scratch sans SLIP n’est plus rattrapé par la dérive de calibration.

### 65.3 Fichiers touchés

| Fichier | Changement |
|---|---|
| `interface/dvs-calibration.js` | **nouveau** : statistiques, verdict, rendu Canvas du graphe DVS (cible/mesurée/corrigée) |
| `interface/ui-dj.js` | canvas + note dans la bulle ENTRÉE, échantillonnage 120 ms, remise à zéro sur changement de f0 |
| `index.html` | inclusion de `interface/dvs-calibration.js` avant `ui-dj.js` |
| `outils/tester-calibration-dvs.js` | **nouvelle suite** (22 vérifications) : statistiques, verdicts, fenêtre glissante, q=1/0, rendu Canvas factice |
| `outils/tester.js` | ajout de la suite « calibration DVS (graphe) » → **16 suites** |
| `tambour-batterie.html` | reconstruit ; `verifier.js` : **112 références HTML, 87 scripts JS valides** |
| `docs/dvs-calibration-avant.png`, `docs/dvs-calibration-apres.png` | captures du graphe dans l’app (valeurs représentatives : porteuse 1021,23 Hz, f0 1000 → 1021,23) |

### 65.4 Vérification

- `node outils/tester-calibration-dvs.js` : **22 vérifications, 0 échec** — avant calage `tc = 1,02123` → dérive
  **+21,23 ms/s**, verdict `NON CALÉ … LE VINYLE RATTRAPE LA SÉQUENCE` ; après `f0 = 1021,23` → `tc = 1,000`,
  verdict `CALÉ` ; fenêtre glissante (20 vieux points exclus), mono/silence/hors-plage rejetés, graphe vide et mono.
- Dans l’app HTML réelle (Chrome headless), la bulle ENTRÉE ouvre le canvas et trace les trois courbes ; captures avant
  (orange = cyan à 1,02123, verdict non calé) et après (orange 1,02123, cyan 1,000 sur la cible, `f0 1021,23 Hz`,
  `CALAGE APPLIQUÉ`, verdict `CALÉ`). **Les captures utilisent des valeurs représentatives injectées dans l’état de
  la platine** (aucune platine n’était en mouvement pendant ce test headless), pas une capture micro.
- `node outils/tester.js` : **16 suites de tests réussies** (`tester-disque` 23 vérifications, calibration DVS 22,
  `tester-dvs` OK) ; `assembler.js --check` : 8 sorties conformes ; `verifier.js` : 112 références HTML,
  87 scripts JS valides ; ESLint OK.

**Action côté utilisateur** : recharger l’app, ouvrir **ENTRÉE**, faire tourner le vinyle timecode à vitesse normale,
lire la courbe puis appuyer sur **CALIBRER (VINYLE À 33 TOURS, PITCH À 0, 2 S)**. Le bas du graphe doit passer de
`f0 1000,00 Hz · CALAGE NON APPLIQUÉ` à `f0 ≈ 1021,2 Hz · CALAGE APPLIQUÉ` et la dérive de `+21,2 ms/s` à `≤ 1,0 ms/s`.
Si la dérive reste > 1,0 ms/s après calage, la courbe le montrera et il faudra vérifier la stabilité de la vitesse
(pitch, courroie, porteuse) avant de corriger le suivi.

## 66. RESTAURATION VINYLE — CHAÎNE QUALITÉ POUR LA SOURCE VINYLE CHARGÉE (2026-12-23)

### 66.1 Périmètre

Sujet distinct du DVS : cette chaîne améliore le **son du morceau VINYLE** (platine A/B en source `VINYLE`, `src = 1`, `tam = 0`).
Elle ne touche ni à MORCEAU interne, ni à THRU, ni au mix TAMBOUR VINYLE (disque virtuel), ni au mastering général.
Le traitement est entièrement dans `tb-deck` (AudioWorklet) : aucun DSP temps réel sur le thread principal, aucun
`Float32Array` alloué dans `process()`, pas de dither en temps réel.

### 66.2 Chaîne appliquée (nouveau `sources/worklet/13b-restauration-vinyle.js`)

| Étage | Mise en œuvre | Mesure sur signaux de test |
|---|---|---|
| Infrason / DC | passe-haut Butterworth 12 Hz, 2e ordre, par canal | 10 Hz **−4,88 dB**, 20 Hz **−0,53 dB**, 1 kHz 0 dB ; DC résiduel 5,3e−13 |
| RIAA inverse optionnelle | norme IEC 3180 / 318 / 75 µs, inversion des coefficients de lecture SoX/torchaudio, 44,1 / 48 / 88,2 / 96 kHz, marge −6 dB, normalisation 1 kHz | 20 Hz **−19,25 dB**, 50 Hz −17,08, 100 Hz −13,34, 500 Hz −2,75, 2 kHz +2,49, 10 kHz +13,58, 20 kHz **+19,34 dB** (écart max 0,05 dB au gabarit) |
| Déclick | médiane de 3 échantillons avec confirmation par les deux voisins ; deux bords de bloc sur 128 non modifiés ; dose 0..1 | erreur RMS sur sinus+clics **1,1e−2 → 3,7e−3** à dose 0,8 ; pointe de clic 0,80 → 0,20 ; attaque musicale de 3 ms : **0 clic détecté, écart 0** |
| Dynamique | stéréo liée : enveloppes rapide/lente ; expandeur doux sous −26 dBFS + accent de transitoire (gain max 1 + 0,45×dose) | contraste calme/fort **32,0 → 37,4 dB** à dose 0,45 ; passage fort +0,08 dB seulement ; souffle −60 dBFS 5,8e−4 → 1,3e−4 |
| Sécurité | écrêtage doux asymptotique au-dessus de 0,97, plafond 0,995 ; sorties bornées et finies | entrée 1,4 → sortie 0,995 (Float32), jamais de hard clip |

Le traitement est appliqué après la lecture du bloc et avant le statut, seulement si `src === 1 && !tam`. Les seuils
de dynamique sont exprimés au niveau du morceau : le signal est normalisé par `this.vol` le temps du traitement puis
remis à son volume de platine, pour que la dose ne change pas avec le fader de volume. `reset()` est appelé au
chargement du morceau et au changement de source. `TBVinyleFx` ne tourne pas dans les autres modes.

### 66.3 Presets et interface

- `DJ.vinylPreset` (global, 0..3) ; **1 DOUX par défaut** : `{0 NON, 1 DOUX : déclic 0,35 / dyn 0,30, 2 STANDARD : 0,55 / 0,45, 3 FORT : 0,80 / 0,65}` ; le filtre infrason est actif dès que le preset > 0.
- `DJ.vinylRiaa` : **0 par défaut**. À n'activer que pour une **prise phono brute, avant préampli RIAA** ; sur un vinyle
  déjà égalisé (sortie ligne/USB normale), la RIAA inverse couperait le grave et rendrait le son plus maigre.
- **Bulle ENTRÉE · VINYLE TIMECODE** : deux nouvelles rangées `RESTAURATION VINYLE` (NON / DOUX / STANDARD / FORT) et
  `RIAA INVERSE · PHONO BRUT` (NON / OUI), préférences persistées `prefs.rest` et `prefs.riaa`, avec un texte explicatif.
- API publique : `TB.dj.vinylPreset`, `TB.dj.vinylRiaa`, `TB.dj.setVinylRestore(preset, riaa)`.
- Message worklet `{y:'vinyl', o:{preset, riaa}}` envoyé à la création de chaque `tb-deck` et à chaque changement.

### 66.4 Fichiers touchés

| Fichier | Changement |
|---|---|
| `sources/worklet/13b-restauration-vinyle.js` | **nouveau** : `TBVinyleFx` (infrason, RIAA inverse, déclick, dynamique, sécurité) |
| `sources/assemblage.json` | ajout du fichier avant `14-platine.js` dans les deux worklets |
| `sources/worklet/14-platine.js` | instanciation `this.vf`, reset au chargement/changement de source, message `vinyl`, post-traitement du bloc en source 1 seulement |
| `sources/moteur/26-module-dj.js` | état `vinylPreset`/`vinylRiaa`, `djVinylSend`, `djVinylRestore`, envoi à la création du node |
| `sources/moteur/33-api-publique.js` | getters et `setVinylRestore` |
| `interface/ui-dj.js` | réglages dans la bulle ENTRÉE, persistance, explication phono brut |
| `outils/tester-restauration-vinyle.js` | **nouvelle suite** 24 vérifications (réponse, clics, dynamique, sécurité, câblage tb-deck) |
| `outils/tester.js` | ajout de la suite « restauration vinyle (DSP) » → **17 suites** |
| `moteur/engine/worklet.js`, `moteur/synthe-worklet.js` | régénérés par `node outils/assembler.js` |
| `tambour-batterie.html` | reconstruit (8,97 Mo) |

### 66.5 Vérification

- `node outils/tester-restauration-vinyle.js` : **24 vérifications, 0 échec** (courbe RIAA mesurée sur la sortie du processeur,
  pas seulement sur les coefficients ; test d'intégration qui joue un morceau VINYLE chargé avec timecode externe à
  vitesse 1 et vérifie que le preset 2 modifie bien la sortie tandis que le preset 0 reste inactif).
- `node outils/tester.js` : **17 suites réussies** (dont DVS 23, disque virtuel 23, calibration DVS 22, restauration 24).
- `node outils/verifier.js` : 112 références HTML, 220 assets CSS, 87 scripts JS valides ; ESLint OK ; `fichier-unique.py` OK.
- Chrome headless sur l'app reconstruite : la bulle ENTRÉE s'ouvre avec `RESTAURATION VINYLE` → DOUX sélectionné par
  défaut et `RIAA INVERSE · PHONO BRUT` → NON, aucune erreur JS. La présence seule des réglages et l'action du message
  `vinyl` ont été vérifiées ; **aucune écoute sur un vrai disque vinyle n'a été faite dans ce lot**.

**Limites honnêtes** : ce n'est pas la méthode complète de calibration RIAA (pas de sweep 20 Hz–20 kHz ni de FFT/THD,
pas de courbes de phase, de wow & flutter, de diaphonie ou de réponse mesurée sur un disque réel). Les chiffres ci-dessus
sont des mesures sur signaux synthétiques contrôlés. Le déclicheur laisse passer les impulsions situées sur les bords
de bloc (≈1,6 % des échantillons) et peut laisser un résidu sur les craquements larges/multiples ; baisser la dose ou
mettre NON si une attaque est perçue comme adoucie. La RIAA inverse doit rester NON pour une source déjà égalisée.

## 67. TAMBOUR VINYLE · SCRATCH LONG SANS SLIP — LE DISQUE EST FIGÉ APRÈS LA MAIN (2026-12-23)

### 67.1 Symptôme reproduit et cause réelle

Essai réel signalé : avec SLIP NON, un scratch long est fluide mais, **à la reprise, le son saute des trames au bout
d’environ ½ seconde à 1,3 s**. Le `tlag` n’est pas la mémoire du scratch dans le code actuel : le disque virtuel
`TBDisqueMagique` fait **deux secondes** (`L = 96 000` à 48 kHz, une mesure). `tlag` n’est plus qu’un champ de
déclairage/diagnostic (`trp`), il ne dimensionne ni la boucle ni la lecture ; l’augmenter ne change pas `L`. Le
`tampon vinyle 5/10/20 ms` règle l’entrée native, pas cette boucle.

Le vrai mécanisme, reproduit dans un contexte VM avec une source non périodique sur 8 s (`pousse ×1,5` pendant 1,5 s) :

- pendant la main (`main = 1`), on arrête d’écrire le disque (`ecrit = 0`), pour ne pas écraser le sillon que la tête lit ;
- à la reprise, l’écriture reprenait à `TW % L` : elle recouvrait la première partie du cercle avec du direct neuf,
  mais laissait l’autre partie avec l’ancien instantané ;
- la tête, qui est alors décalée, finissait par traverser la **frontière échantillons anciens / échantillons recopiés**
  (ou la couture de l’anneau). Mesure du saut local `|x[n] − 2x[n−1] + x[n−2]|` : **0,165 avant correctif**, à 1,25 s
  après la libération dans ce scénario — le délai dépend du décalage du scratch, d’où le « ½ seconde » observé.

### 67.2 Correctif : disque figé (`gele`) après un scratch sans SLIP

- `TBDisqueMagique.gele` (nouveau, remis à 0 à la création / au recalage) ;
- au passage `main 0 → 1`, `D.gele = 1` ; `D.ecrit = D.actif && !D.main && !D.gele` : la capture reste arrêtée
  APRÈS la main. La boucle de 2 s reste donc un seul instantané continu ; la tête peut la parcourir indéfiniment au
  décalage courant sans rencontrer de raccord écrit avant/après le scratch ;
- **SLIP OUI** remet la tête au direct (`TW + j`, fondu 12 ms) et rend la capture (`gele = 0`) ; si la tête revient
  naturellement à ±2 échantillons du direct, la capture reprend aussi (`gele = 0`) ;
- lorsque `gele` devient 0 par le message `{y:'slip', on:1}` (bascule SLIP OUI sur une platine qui était figée), le
  deck revient immédiatement au direct avec le même fondu de 12 ms (sans attendre un nouveau scratch) ;
- `tcReset()` (entrée reprise) et `dRecal` (repositionnement natif) remettent `gele = 0` : un nouveau verrouillage
  au direct repart proprement ;
- le statut `st` porte `gele` ; `DJ.d[k].gele` est mémorisé, et la ligne d’état de la bulle ENTRÉE affiche `· FIGÉ`
  sur TAMBOUR VINYLE. Le texte de cette bulle précise que `tlag` est un diagnostic de l’ancien anneau.

### 67.3 Conséquence assumée

Sans SLIP, le sillon virtuel reste un **loop figé sur la mesure capturée avant le scratch**. C’est ce qui garantit
l’absence de saut. Conséquence : si l’on modifie TAMBOUR (pattern, potards, mute) APRÈS un scratch sans SLIP, la
modification ne s’entendra pas dans le vinyle avant de revenir au direct — remettre **SLIP OUI** (retour et reprise
du direct), ou recharger la source. Si un suivi du direct vivant avec décalage était souhaité sans jamais revenir au
direct, il faudrait une autre architecture (historique plus long / générations de tampons), pas un simple `tlag`
plus grand. Le disque reste deux tableaux `Float32Array` de 96 000 échantillons (aucune allocation ajoutée).

### 67.4 Vérification

- Nouveau scénario **J** dans `outils/tester-disque.js` : source non périodique (`env = 0,55 + 0,4 sin(8 s)` sur des
  partiels 110 / 231 / 530 Hz), poussée ×1,5 pendant 1,5 s, puis reprise SLIP NON.
  - état après reprise : `gele = 1`, `ecrit = false` ;
  - saut local max après reprise : **0,0051** avec le correctif (contre 0,165 reproduit avant) ;
  - décalage conservé : **746,7 ms → 746,7 ms** ;
  - bascule `{y:'slip', on:1}` : `gele = 0`, fondu 576 échantillons, retour au direct ;
  - scénario SLIP OUI existant : `gele = 0` après le retour, verrou = 1.
- `node outils/tester-disque.js` : **28 vérifications, 0 échec** (A–I inchangés + J). `node outils/tester-dvs.js` :
  OK. Les essais existants utilisent une source périodique sur une mesure : ils vérifient toujours positions, SLIP,
  silence tenu et copie, mais ne pouvaient pas voir cette frontière avant le nouveau scénario J.
- `node outils/assembler.js` : 8 sorties régénérées ; `tambour-batterie.html` reconstruit ; `node outils/verifier.js`
  OK (112 références HTML, 87 scripts JS valides) ; ESLint OK ; `node outils/tester.js` : **17 suites réussies**.

**À retester sur la platine réelle** : faire un scratch long (poussée ou maintien > 1 s), relâcher avec SLIP NON,
attendre au moins 3 s : l’état doit afficher `· FIGÉ` et le son doit rester continu. Mettre SLIP OUI pour vérifier
le retour au direct. Les chiffres du scénario J sont une simulation Node, pas une capture micro.
