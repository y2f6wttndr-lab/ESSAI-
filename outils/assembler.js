#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — assemble les sorties fabriquées depuis sources/.
 *
 * Usage :
 *   node outils/assembler.js             écrit les sorties
 *   node outils/assembler.js --ecrire    idem
 *   node outils/assembler.js --check     contrôle sans écrire (codes 0/1)
 *
 * Le manifeste `sources/assemblage.json` donne, pour chaque cible, son type de
 * fins de ligne et la suite ordonnée des fragments. Les fragments sont en UTF-8
 * et en LF ; l'assembleur ne fait qu'appliquer les fins de ligne de la cible.
 * Aucun en-tête, horodatage ou hash n'est ajouté à la volée : la comparaison
 * avec la sortie courante détecte immédiatement une modification directe.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const MANIFESTE = 'sources/assemblage.json';

function lireManifeste() {
  const fichier = path.join(ROOT, MANIFESTE);
  if (!fs.existsSync(fichier)) throw new Error(`${MANIFESTE} absent`);
  let manifeste;
  try {
    manifeste = JSON.parse(fs.readFileSync(fichier, 'utf8'));
  } catch (e) {
    throw new Error(`${MANIFESTE} illisible : ${e.message}`);
  }
  if (!manifeste || manifeste.version !== 1 || !manifeste.cibles || typeof manifeste.cibles !== 'object') {
    throw new Error(`${MANIFESTE} : version 1 et objet « cibles » attendus`);
  }
  return manifeste;
}

function cheminSur(p) {
  if (typeof p !== 'string' || !p || path.isAbsolute(p) || p.includes('\\')) return false;
  const complet = path.resolve(ROOT, p);
  return complet === ROOT || complet.startsWith(ROOT + path.sep);
}

function normaliser(texte, eol) {
  const lf = texte.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return eol === 'crlf' ? lf.replace(/\n/g, '\r\n') : lf;
}

/**
 * Reconstruit les sorties et analyse leur syntaxe. Ne modifie rien.
 * Retourne { ok, messages, sorties }.
 */
function controler() {
  const messages = [];
  const sorties = new Map();
  let manifeste;
  try {
    manifeste = lireManifeste();
  } catch (e) {
    return { ok: false, messages: [e.message], sorties };
  }

  for (const [cible, reglage] of Object.entries(manifeste.cibles)) {
    if (!cheminSur(cible)) { messages.push(`cible hors dépôt : ${cible}`); continue; }
    if (!reglage || !['lf', 'crlf'].includes(reglage.eol)) {
      messages.push(`${cible} : fin de ligne « lf » ou « crlf » attendue`);
      continue;
    }
    if (!Array.isArray(reglage.parties) || !reglage.parties.length) {
      messages.push(`${cible} : liste de fragments vide`);
      continue;
    }
    const morceaux = [];
    let erreurPartie = false;
    for (const partie of reglage.parties) {
      if (!cheminSur(partie)) {
        messages.push(`${cible} : fragment hors dépôt : ${partie}`);
        erreurPartie = true;
        continue;
      }
      const fichier = path.join(ROOT, partie);
      let texte;
      try {
        texte = fs.readFileSync(fichier, 'utf8');
      } catch (e) {
        messages.push(`${cible} : fragment introuvable : ${partie}`);
        erreurPartie = true;
        continue;
      }
      if (texte.includes('\r')) {
        messages.push(`${partie} : les sources doivent être en LF`);
        erreurPartie = true;
        continue;
      }
      if (texte.length && !texte.endsWith('\n')) {
        messages.push(`${partie} : le fragment doit finir par un saut de ligne`);
        erreurPartie = true;
        continue;
      }
      morceaux.push(texte);
    }
    if (erreurPartie) continue;
    const texte = normaliser(morceaux.join(''), reglage.eol);
    try {
      new vm.Script(texte, { filename: cible });
    } catch (e) {
      messages.push(`${cible} : syntaxe invalide après assemblage : ${e.message}`);
      continue;
    }
    sorties.set(cible, Buffer.from(texte, 'utf8'));
  }
  return { ok: messages.length === 0, messages, sorties };
}

function ecrire(sorties) {
  for (const [cible, contenu] of sorties) {
    const dest = path.join(ROOT, cible);
    const actuel = fs.existsSync(dest) ? fs.readFileSync(dest) : null;
    if (actuel && actuel.equals(contenu)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, contenu);
    console.log(`écrit ${cible}`);
  }
}

/** Contrôle sans écriture ; retourne la liste des écarts (vide si tout est conforme). */
function verifierAssemblage() {
  const resultat = controler();
  const ecarts = resultat.messages.slice();
  for (const [cible, contenu] of resultat.sorties) {
    const dest = path.join(ROOT, cible);
    let actuel;
    try {
      actuel = fs.readFileSync(dest);
    } catch (e) {
      ecarts.push(`${cible} : sortie absente`);
      continue;
    }
    if (!actuel.equals(contenu)) {
      ecarts.push(`${cible} : ne correspond plus à ses sources (lancer node outils/assembler.js)`);
    }
  }
  return ecarts;
}

module.exports = { lireManifeste, controler, verifierAssemblage };

if (require.main === module) {
  const args = process.argv.slice(2);
  const controle = args.includes('--check');
  const inconnu = args.find((a) => !['--check', '--ecrire'].includes(a));
  if (inconnu) {
    console.error(`Option inconnue : ${inconnu}`);
    process.exitCode = 2;
  } else {
    const resultat = controler();
    for (const m of resultat.messages) console.error(`✗ ${m}`);
    if (!resultat.ok) {
      process.exitCode = 1;
    } else if (controle) {
      const ecarts = verifierAssemblage();
      for (const e of ecarts) console.error(`✗ ${e}`);
      if (ecarts.length) process.exitCode = 1;
      else console.log(`✓ ${resultat.sorties.size} sorties générées conformes à sources/`);
    } else {
      ecrire(resultat.sorties);
      console.log(`✓ ${resultat.sorties.size} sorties générées depuis sources/`);
    }
  }
}
