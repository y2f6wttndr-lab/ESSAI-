# Crédits et licence

TAMBOUR BATTERIE est distribué sous licence **GPL-3.0** (https://www.gnu.org/licenses/gpl-3.0.html).
C'est une variante de **TAMBOUR·5** : même interface, mêmes écrans, mais huit pistes synthé
assignables recâblées sur le moteur audio isolé à briques.

## Ce que TAMBOUR·5 reprend

- **JIANT FM** — firmware libre pour le M-VAVE FM-1, par juanjiant-bit, GPL-3.0.
  https://github.com/juanjiant-bit/JIANT
  Les modules VOIX et ANIMAUX suivent l'architecture décrite dans le manuel de JIANT :
  pages et noms de boutons, modes, plages de réglage, comportement (vibrato, glissé en S,
  chœur, rythme d'appel, loi de Dolbear, niveleur toujours actif).
  Le code de TAMBOUR·5 est réécrit : il ne copie pas le code source de JIANT.
- **Felucca** — firmware multi-moteur pour le M-VAVE FM-1, par Hügelton Instruments (Leo Kuroshita), GPL-3.0.
  JIANT est un fork de Felucca. https://github.com/hugelton/Felucca
- **klattsch** — synthèse à formants, par Tony Gies, licence MIT (base du moteur VOICE de JIANT).
  https://github.com/tgies/klattsch
- Données de formants : D. H. Klatt (1980), *Software for a cascade/parallel formant synthesizer* ;
  J. Hillenbrand et al. (1995), *Acoustic characteristics of American English vowels*.

## Ce qui est propre à TAMBOUR·5

- Moteur de batterie (repris de TAMBOUR·4), nouveaux algorithmes et couches.
- Nappes, FM 4 opérateurs, effets, séquenceur, génération aléatoire par style.
- Valeurs des presets : les noms de presets ANIMAL et VOIX reprennent ceux de JIANT,
  mais leurs réglages ont été faits pour TAMBOUR·5.
- Les banques de mots de JIANT (306 mots espagnols, 272 anglais, 169 japonais) et son dictionnaire
  anglais ne sont **pas** inclus. TAMBOUR·5 lit le texte par règles d'orthographe.

## Ce qui est propre à TAMBOUR BATTERIE

- Le moteur audio isolé `moteur/engine/` (worklet et paquet `moteur-audio`), son plan de routage
  complet et son branchement sous l'interface TAMBOUR·5.
- L'assignation libre des huit pistes aux modules (FM, VOIX, 303, BASSLINE, NAPPES, ANIMAUX, TTS,
  échantillons).
- Le mode FACEPLATE PORTRAIT, l'écran DUO (platine A + matrice 8 × 8) et les contrôles SMC associés.
- Le module natif iPad `plugins/tambour-natif` (GPL-3.0) : Ableton Link, MIDI réseau CoreMIDI, platine USB /
  timecode, Mixfader, tampon audio, écran allumé, manettes.

## Modules tiers

- **Capacitor** (MIT) — enveloppe iOS.
- **@capacitor/filesystem** (MIT) — dossier TAMBOUR dans l'app Fichiers.
- **@eugabrielsilva/capacitor-midi-device** (MIT) — Web MIDI sur iPad (CoreMIDI).
- **Mixfader SDK** de Djit SAS, Apache 2.0 — le fichier `LICENSE.txt` reste dans `MixfaderSDK_iOS.framework`.
- **Ableton Link / LinkKit** — © Ableton AG. La licence de LinkKit doit être vérifiée avant toute diffusion
  de l'IPA ; le binaire est fourni tel quel dans `LinkKit.xcframework`.
