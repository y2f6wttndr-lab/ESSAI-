# Référence de départ — PROTOPORTRAIT-REFACTO

Date du relevé : 2026-12-16 17:50 (Indian/Mauritius).

## Périmètre

- Source d'origine, non modifiée : `C:\Users\azerty\Downloads\NEW MOTOR\PROTOPORTRAIT\PROTOPORTRAIT`.
- Copie de travail : `C:\Users\azerty\Downloads\NEW MOTOR\PROTOPORTRAIT\PROTOPORTRAIT-REFACTO`.
- Les six documents de référence sont copiés dans `docs/plans/`. `PROMPT-BUGS-MEMOIRE (1).md` y est enregistré sans le suffixe ` (1)`, les autres sans modification.
- La copie n'a pas de dépôt `.git`. L'historique est tenu par ce journal et les empreintes SHA-256.
- La copie fournie par l'utilisateur était plus ancienne que le dossier source pour 21 fichiers de production. Elle a été resynchronisée sur la version courante avant le découpage A0 ; le détail et les raisons sont dans `SYNCHRONISATION.md`.

## Contrôles exécutés avant refactorisation

Avec Node 22 (runtime DSH) dans le dossier de la copie :

- `node outils/verifier.js` : code 0, « app complète — 97 références HTML, 130 assets CSS, 73 scripts JS valides, 25 images utilisées ».
- `node outils/tester-memoire.js` : code 0, « tests mémoire : toutes les vérifications ont réussi ».

Ces deux résultats constituent la ligne de base. Les audits et les tests qui n'existent pas encore ne peuvent pas être lancés à ce stade.

## Nettoyage de la copie

Retirés uniquement de la copie après le relevé de référence :

- `.tmp/` ;
- `clavier-rgb-temp.html` (page de debug) ;
- `tambour-batterie.html` (monofichier généré, 7 789 763 octets).

Conservé car nécessaire au vérificateur et au build : `audiotester.html`. Le monofichier pourra être régénéré en fin de programme si son format reste livrable.

## Empreintes

- `empreintes-original-depart.txt` : 428 fichiers de l'original (hors `.git`, `.tmp`, `node_modules`, `web`).
- `empreintes-cible-copie-initiale-obsolete.txt` : relevé de la copie initiale, avant resynchronisation ; conservé pour l'audit.
- `empreintes-cible-apres-synchronisation.txt` : état de travail après resynchronisation et A0, hors `docs/` et `sources/`.
- Empreintes SHA-256 utilisées : `Get-FileHash -Algorithm SHA256`.

## Constats de départ

- `sources/`, `outils/assembler.js` et les assembleurs cités par les en-têtes sont absents.
- Les fichiers qui se déclarent générés sont au nombre de quatre :
  - `moteur/moteur.js` ;
  - `moteur/engine/tambour-audio.js` ;
  - `moteur/engine/worklet.js` ;
  - `moteur/tb-synth-module.js`.
- Le générateur et le DSP contiennent des appels à `Math.random()` ; la mise sous RNG seedé est un changement de comportement à traiter avec un audit dédié.
- Une partie des correctifs et tests mémoire est déjà présente ; le lot 3 vérifie les onze bugs avant toute correction supplémentaire.
- Le workflow CI actuel exécute le vérificateur, pas encore les tests ni un lint.
- `ROUTING-SONORE-AUDIT.md` n'est pas fourni ; l'audit du routage sera reconstruit au lot 11.
