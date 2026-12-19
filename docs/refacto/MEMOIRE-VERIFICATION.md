# Vérification des bugs mémoire

Date : 2026-12-16. Périmètre : le document `PROMPT-BUGS-MEMOIRE`.

Les correctifs de production étaient déjà présents dans le moteur et dans
`interface/ui-memoire.js`. Le lot 3 n'a donc pas refactoré l'architecture ; il a
complété les tests et consigné les preuves.

| Bug | Preuve | Détail |
|---|---|---|
| #1 | Tests mémoire | `voice.set` valide avant mutation ; un motif corrompu laisse voix et preset intacts ; le chargement valide participe à une seule annulation. |
| #2 | Test mémoire | Deux emplacements consécutifs restent des copies profondes : modifier le premier n'altère pas le second. |
| #3 | Test mémoire | Un song avec index 99 et un emplacement mal formé est chargé avec index borné et emplacement invalide retiré. |
| #4 | Tests mémoire | Aller-retour IndexedDB, reprise d'une ancienne sauvegarde localStorage, et nouveau test de 64 séquences de 64 pas relues après sauvegarde. |
| #5 | Test de quota | Avant le basculement IndexedDB, un `localStorage.setItem` qui lève produit un retour faux et le toast « LIB NON PERSISTÉE (QUOTA) ». En mode IndexedDB, un échec d'écriture replie sur localStorage et signale l'éventuel quota. |
| #6 | Tests mémoire | Import avec items invalides : seuls les valides entrent, les autres sont comptés ; les pistes dont le son est remplacé sont rechargées. |
| #7 | Test de course | Deux écritures effectuées avant la fin du boot asynchrone restent dans la bibliothèque après le boot. |
| #8 | Tests mémoire | Projet v2 contenant la bibliothèque et les sons ; import d'un projet v1 sans bibliothèque resté valide. |
| #9 | Inspection et test v2 | `CTRL.projectJSON` est asynchrone et testé pour le format v2 ; le bouton d'export de `ui-reglages.js` entoure l'appel d'un `try/catch` avec toast « EXPORT IMPOSSIBLE ». |
| #10 | Test mémoire | Annuler un changement de séquence restitue le motif et l'historique, sans vider les pads. |
| #11 | Test mémoire | Une clé racine inconnue est ignorée avec avertissement ; le moteur, la bibliothèque et les sons du projet restent chargés. |

## Portée des tests

Le fichier de test utilise IndexedDB et localStorage simulés dans un contexte
Node, comme le harnais existant. Il ne remplace pas un essai navigateur/iPad
pour le quota réel de WKWebView ; il vérifie la propagation des erreurs et les
transitions d'état qui étaient à l'origine des pertes de données.

Les tests ajoutés concernent les manques constatés lors de l'audit :

- quota localStorage (#5) ;
- écriture antérieure au boot (#7) ;
- capacité complète des 64 séquences (#4).
