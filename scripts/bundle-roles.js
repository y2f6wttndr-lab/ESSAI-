#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR — métadonnées des deux compilations du bundle.
 * Utilisé par scripts/build-ipa.sh et .github/workflows/ipa.yml (option TAMBOUR_ROLE).
 */
const ROLES = {
  rythme: {
    role: 'rythme',
    appName: 'TAMBOUR RYTHME',
    file: 'TAMBOUR-RYTHME',
    bundleId: 'com.symphonikla.tambourrythme',
    icon: 'assets/bundle/icone-rythme.png'
  },
  synthe: {
    role: 'synthe',
    appName: 'TAMBOUR SYNTHÉ',
    file: 'TAMBOUR-SYNTHE',
    bundleId: 'com.symphonikla.tamboursynthe',
    icon: 'assets/bundle/icone-synthe.png'
  }
};

module.exports = { ROLES };

if (require.main === module) {
  const cle = process.argv[2] || 'rythme';
  const r = ROLES[cle];
  if (!r) {
    console.error('Rôle inconnu : ' + cle + ' (attendu : rythme ou synthe)');
    process.exit(2);
  }
  for (const [k, v] of Object.entries(r)) console.log(k + '=' + v);
}
