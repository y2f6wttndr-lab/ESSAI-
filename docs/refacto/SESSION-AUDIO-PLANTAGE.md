# Plantage iPad — coupure de la session audio WebKit

## Symptôme

L'application se ferme ou le son se coupe sur plusieurs iPad, avec les versions
complète, RYTHME et SYNTHÉ.

## Ce que montre le journal du 26 décembre 2026

- À chaque lancement, la page demande **12 ms** de tampon ; iOS rend
  **2,9 ms** (128 échantillons) à 44,1 kHz ou 48 kHz.
- Peu après, le journal note `tampon demandé 12 ms · FORCÉ · obtenu 2,9 ms`,
  puis `tampon refusé par iOS : prochain démarrage en qualité BASSE (24 kHz)`.
- Le réglage exporté indique pourtant `qualite: "haute"` : le repli automatique
  n'est pas une solution stable et modifie le choix de l'utilisateur.
- Les événements `blur` / `focus` de la fin sont ceux de la feuille de partage
  iOS ouverte par « ENVOYER LE JOURNAL SEUL » ; ils ne sont pas le plantage.

## Cause identifiée

Deux morceaux de code communs à toutes les versions se combinaient :

1. `interface/ui-base.js` : si le tampon obtenu après `TB.init()` est inférieur
   à 95 % de la demande, la page rappelle `tampon(true, true)` puis bascule en
   qualité basse.
2. `TambourNatifPlugin.swift` → `applyBuffer(force: true)` : pour faire
   appliquer la préférence, le module natif appelait
   `AVAudioSession.sharedInstance().setActive(false)` puis `setActive(true)`
   **pendant que le contexte Web Audio de WebKit tournait**.

Cette désactivation coupe l'unité d'E/S que WebKit utilise. WebKit peut alors
lever une assertion ou perdre son audio, et l'app peut être fermée par iOS,
notamment au retour d'arrière-plan. Sur l'iPadOS du rapport, le forçage
n'obtenait de toute façon toujours pas les 12 ms demandées : il n'apportait
aucun gain et ne faisait que déstabiliser la session. Le module natif et la
page étant partagés par la version complète, RYTHME et SYNTHÉ, le défaut se
retrouve dans les trois.

## Correctif

- **Module natif** : `applyBuffer()` ne touche plus jamais à l'état actif de la
  session. Il ne fait qu'une demande de préférence
  `setPreferredIOBufferDuration(...)` (meilleur effort). Le paramètre `force`
  réapplique simplement la préférence, sans `setActive(false)` ni
  `setActive(true)`.
- **Interface** : suppression de la seconde demande « forcée » 1,5 s après le
  démarrage, du cache `tambour5.tampon.vu`, du toast « TAMPON REFUSÉ » et de la
  baisse automatique de qualité. La qualité reste un choix explicite ; la
  valeur réellement accordée reste affichée dans RÉGLAGES › AUDIO et le journal.
- **Banc d'essai audio** : « APPLIQUER » demande la préférence et indique qu'un
  redémarrage est nécessaire, au lieu de promettre une application immédiate.
- **Garde-fou** : `outils/tester-session-audio.js` vérifie qu'aucun
  `setActive(false)` n'est réintroduit et qu'aucun repli qualité automatique
  ne revient. La suite `node outils/tester.js` passe (27 suites).

## Si le plantage persistait

Le journal développeur est un journal JavaScript : il ne peut pas contenir un
rapport de crash natif. Il faudrait alors fournir le rapport iPadOS
(Réglages › Confidentialité et sécurité › Analyse et améliorations › Données
d'analyse, ligne `TAMBOUR…`) ou la console Xcode, notamment en cas de
`RBSServiceErrorDomain Code=1` / assertion WebKit.
