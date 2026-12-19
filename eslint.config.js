'use strict';
/*
 * ESLint ne vérifie que du JavaScript complet. Les fragments de sources/ ne
 * sont pas des scripts autonomes (certains coupent une IIFE) : le lint porte
 * donc sur les sorties assemblées et sur le code manuscrit.
 *
 * no-implicit-globals est volontairement absent : l'application est un ensemble
 * de scripts classiques qui expose ses globaux (TB, UI, MIDI…) par le chargement
 * <script>. La règle signalerait chaque point d'entrée légitime. Les oublis de
 * déclaration restent couverts par le mode strict et les tests de chargement.
 */
const regles = {
  'no-empty': ['error', { allowEmptyCatch: false }],
  // Le code existant compte 760 comparaisons souples, souvent volontaires
  // (0/''/null issus du stockage ou du DOM). Les remplacer en masse changerait
  // le comportement ; la règle n'est donc pas activée.
  eqeqeq: 'off',
  'no-unused-vars': ['warn', {
    args: 'none',
    caughtErrors: 'none',
    ignoreRestSiblings: true,
    varsIgnorePattern: '^_'
  }]
};

module.exports = [
  {
    ignores: [
      'node_modules/**', 'web/**', 'ios/**', 'build/**', 'out/**', '.tmp/**', '.dsh-tmp/**',
      'assets/**', 'fonts/**', 'plugins/**', 'docs/**', 'sources/**',
      'interface/img/**', 'interface/matieres/**', 'interface/skins/**',
      'interface/textures/**', 'LinkKit.xcframework/**',
      'MixfaderSDK_iOS.framework/**', 'tambour-batterie.html'
    ]
  },
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script' },
    rules: regles
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
    rules: regles
  },
  {
    files: ['interface/**/*.js', 'moteur/**/*.js', 'midi-ios.js'],
    ignores: ['interface/store.js'],
    rules: {
      'no-restricted-globals': ['error', {
        name: 'localStorage',
        message: 'Passer par STORE (interface/store.js).'
      }]
    }
  },
  {
    // L'application est un ensemble de scripts classiques : chaque fichier
    // expose ses constantes globales aux autres (MODES, AUTO, MIDI, UI…).
    // no-unused-vars ne voit pas ces usages d'un fichier à l'autre : seules
    // les variables locales sont donc contrôlées ici. Les oublis réels dans
    // une fonction (paramètre, variable temporaire, fonction interne) restent
    // signalés.
    files: ['interface/**/*.js', 'moteur/**/*.js', 'midi-ios.js'],
    rules: {
      'no-unused-vars': ['warn', {
        vars: 'local',
        args: 'none',
        caughtErrors: 'none',
        ignoreRestSiblings: true,
        varsIgnorePattern: '^_'
      }]
    }
  }
];
