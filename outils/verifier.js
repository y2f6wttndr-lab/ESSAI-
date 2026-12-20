#!/usr/bin/env node
/**
 * TAMBOUR BATTERIE — vérifie que l'app est complète avant de fabriquer l'IPA.
 *
 * Contrôle, sans navigateur ni dépendance :
 *   - les scripts et feuilles de style cités par index.html ;
 *   - les images et polices citées par les CSS ;
 *   - la syntaxe de tous les scripts de interface/, moteur/ et midi-ios.js ;
 *   - les images citées par les scripts (noms littéraux) ;
 *   - capacitor.config.json, package.json et les dépendances locales (tambour-natif) ;
 *   - les fichiers indispensables au dossier web/ (celui que copie build-ipa.sh) ;
 *   - les prérequis de outils/fichier-unique.py.
 *
 * Usage : node outils/verifier.js
 * Sortie : code 0 si tout est là, 1 avec la liste des manques.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { verifierAssemblage } = require('./assembler');

const ROOT = path.resolve(__dirname, '..');
const erreurs = [];
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const lire = (p) => fs.readFileSync(p, 'utf8');

function estFichier(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function fichiers(dir, extensions) {
  const trouves = [];
  if (!fs.existsSync(dir)) return trouves;
  for (const entree of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entree.name);
    if (entree.isDirectory()) trouves.push(...fichiers(p, extensions));
    else if (extensions.includes(path.extname(entree.name).toLowerCase())) trouves.push(p);
  }
  return trouves;
}

function manque(ou, ref) {
  erreurs.push(`${ou} : ${ref} introuvable`);
}

/**
 * Rend le chemin relatif si un segment n'a pas exactement la casse du fichier
 * réel, sinon null. Windows et macOS sont insensibles à la casse, Linux non :
 * une référence « Img/Bezel.webp » passerait en local et casserait l'IPA.
 */
function casseDifferente(p) {
  const chemin = path.relative(ROOT, p);
  if (!chemin || chemin.startsWith('..')) return null;
  let courant = ROOT;
  for (const segment of chemin.split(path.sep)) {
    let liste;
    try { liste = fs.readdirSync(courant); } catch { return chemin; }
    if (!liste.includes(segment)) return chemin;
    courant = path.join(courant, segment);
  }
  return null;
}

/** Vérifie une référence relative ; ignore data:, http(s):, #, etc. */
function verifierRef(ref, base, ou) {
  if (!ref) return null;
  const brut = ref.trim();
  if (!brut || /^(data:|https?:|mailto:|tel:|javascript:|blob:|#|\/\/)/i.test(brut)) return null;
  let sans;
  try {
    sans = decodeURIComponent(brut.split('?')[0].split('#')[0]);
  } catch {
    sans = brut.split('?')[0].split('#')[0];
  }
  if (!sans) return null;
  const p = path.resolve(base, sans);
  if (!estFichier(p)) { manque(ou, rel(p)); return null; }
  const casse = casseDifferente(p);
  if (casse) erreurs.push(`${ou} : ${casse} n'a pas la même casse que le fichier (Linux est sensible à la casse)`);
  return p;
}

/* ------------------------------------------------------------------ HTML */

const index = path.join(ROOT, 'index.html');
if (!estFichier(index)) {
  console.error('✗ index.html absent : le dossier n\'est pas le bon.');
  process.exit(1);
}

// tout ce que build-ipa.sh copie dans web/ ; une référence hors de cette liste
// serait présente en local mais absente de l'IPA.
const COPIES = ['index.html', 'audiotester.html', 'midi-ios.js', 'interface/', 'moteur/', 'fonts/', 'mod/'];

let refsHtml = 0;
for (const page of ['index.html', 'audiotester.html']) {
  const fichier = path.join(ROOT, page);
  if (!estFichier(fichier)) { erreurs.push(`page absente : ${page}`); continue; }
  const html = lire(fichier);
  for (const m of html.matchAll(/<(script|link)\b[^>]*?\b(?:src|href)\s*=\s*"([^"]+)"/gi)) {
    const p = verifierRef(m[2], ROOT, `<${m[1]}> dans ${page}`);
    if (!p) continue;
    refsHtml++;
    const r = rel(p);
    if (!COPIES.some((c) => r === c || r.startsWith(c))) {
      erreurs.push(`${page} charge ${r}, qui n'est pas copié dans web/ par scripts/build-ipa.sh`);
    }
  }
}

/* ------------------------------------------------------------------- CSS */

let refsCss = 0;
const css = [
  ...fichiers(path.join(ROOT, 'interface'), ['.css']),
  ...fichiers(path.join(ROOT, 'fonts'), ['.css'])
];
for (const fichier of css) {
  const texte = lire(fichier);
  for (const m of texte.matchAll(/url\(\s*(['"]?)([^'")]+?)\1\s*\)/gi)) {
    if (verifierRef(m[2], path.dirname(fichier), `url() dans ${rel(fichier)}`)) refsCss++;
  }
}

/* -------------------------------------------------------------------- JS */

const scripts = [
  ...fichiers(path.join(ROOT, 'interface'), ['.js']),
  ...fichiers(path.join(ROOT, 'moteur'), ['.js']),
  path.join(ROOT, 'midi-ios.js')
].filter(estFichier);

for (const fichier of scripts) {
  try {
    new vm.Script(lire(fichier), { filename: rel(fichier) });
  } catch (e) {
    erreurs.push(`syntaxe JS dans ${rel(fichier)} : ${e.message}`);
  }
}

/* ------------------------------------------------- sorties fabriquées */

// Les moteurs et worklets fabriqués doivent correspondre à leurs sources.
// La vérification compare les octets : modifier une sortie sans sa source échoue ici.
for (const e of verifierAssemblage()) erreurs.push(e);

/* ---------------------------------------------------------------- images */

// tous les noms de fichiers de interface/ (images, matières, textures, skins)
const nomsInterface = new Set();
for (const entree of fichiers(path.join(ROOT, 'interface'), ['.png', '.webp', '.jpg', '.jpeg', '.svg'])) {
  nomsInterface.add(path.basename(entree));
}
const imagesUtilisees = new Set();
for (const fichier of scripts) {
  const texte = lire(fichier);
  for (const m of texte.matchAll(/['"]([A-Za-z0-9_.-]+\.(?:png|webp|jpe?g))['"]/gi)) {
    const nom = m[1];
    if (!nomsInterface.has(nom)) {
      erreurs.push(`image citée dans ${rel(fichier)} mais absente de interface/ : ${nom}`);
    } else {
      imagesUtilisees.add(nom);
    }
  }
}

/* ------------------------------------------------------- configuration */

const configPath = path.join(ROOT, 'capacitor.config.json');
if (!estFichier(configPath)) {
  erreurs.push('capacitor.config.json absent');
} else {
  try {
    const cfg = JSON.parse(lire(configPath));
    if (!cfg.appId || !/^[A-Za-z][\w-]*(\.[A-Za-z][\w-]*)+$/.test(cfg.appId)) {
      erreurs.push(`capacitor.config.json : appId invalide (${JSON.stringify(cfg.appId)})`);
    }
    if (!cfg.appName) erreurs.push('capacitor.config.json : appName vide');
    if (cfg.webDir !== 'web') {
      erreurs.push(`capacitor.config.json : webDir devrait valoir "web" (${JSON.stringify(cfg.webDir)})`);
    }
  } catch (e) {
    erreurs.push(`capacitor.config.json illisible : ${e.message}`);
  }
}

const pkgPath = path.join(ROOT, 'package.json');
if (!estFichier(pkgPath)) {
  erreurs.push('package.json absent');
} else {
  try {
    const pkg = JSON.parse(lire(pkgPath));
    for (const [nom, version] of Object.entries({
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {})
    })) {
      if (typeof version === 'string' && version.startsWith('file:')) {
        const cible = path.resolve(ROOT, version.slice('file:'.length));
        if (!fs.existsSync(cible)) {
          erreurs.push(`dépendance locale ${nom} introuvable : ${version}`);
        }
      }
    }
    if (!pkg.scripts || !pkg.scripts.ipa) erreurs.push('package.json : script "ipa" absent');
    if (!pkg.scripts || !pkg.scripts.verifier) erreurs.push('package.json : script "verifier" absent');
  } catch (e) {
    erreurs.push(`package.json illisible : ${e.message}`);
  }
}

/* ------------------------------------------------------ fichiers requis */

const requis = [
  'index.html',
  'audiotester.html',
  'midi-ios.js',
  'capacitor.config.json',
  'package.json',
  'fonts/polices.css',
  'interface/style.css',
  'moteur/moteur.js',
  'moteur/schema-params.js',
  'moteur/anti-repetition.js',
  'moteur/engine/worklet.js',
  'moteur/engine/tambour-audio.js',
  'plugins/tambour-natif/package.json',
  'plugins/tambour-natif/Package.swift',
  'plugins/tambour-natif/ios/Sources/TambourNatifPlugin/TambourNatifPlugin.swift',
  'plugins/tambour-natif/ios/Sources/MixfaderPont/TBMixfader.m',
  'plugins/tambour-natif/ios/Sources/MixfaderPont/include/TBMixfader.h',
  'LinkKit.xcframework/Info.plist',
  'MixfaderSDK_iOS.framework/Info.plist',
  'scripts/build-ipa.sh',
  'scripts/servir.js',
  'outils/fichier-unique.py'
];
for (const f of requis) {
  if (!estFichier(path.join(ROOT, f))) erreurs.push(`fichier requis absent : ${f}`);
}

/* ------------------------------------------------------ module tambour-natif */

// [SPM] Capacitor fabrique le nom du paquet Swift à partir du nom npm : « tambour-natif » donne « TambourNatif ».
// Il l'écrit dans ios/App/CapApp-SPM/Package.swift ; le Package.swift du module doit donc déclarer
// CE nom ET CE produit, sinon xcodebuild ne trouve pas le produit et la compilation échoue.
const pluginDir = path.join(ROOT, 'plugins', 'tambour-natif');
const pluginPkg = path.join(pluginDir, 'package.json');
const pluginSpm = path.join(pluginDir, 'Package.swift');
if (estFichier(pluginPkg) && estFichier(pluginSpm)) {
  try {
    const nom = JSON.parse(lire(pluginPkg)).name || '';
    const pascal = nom.replace(/\//g, '_').replace(/-/g, '_').replace(/@/g, '').replace(/_\w/g, (m) => m[1].toUpperCase());
    const attendu = pascal.charAt(0).toUpperCase() + pascal.slice(1);
    const texte = lire(pluginSpm);
    if (!texte.includes(`name: "${attendu}"`)) {
      erreurs.push(`plugins/tambour-natif/Package.swift : nom de paquet « ${attendu} » attendu (dérivé de « ${nom} »)`);
    }
    if (!texte.includes(`.library(name: "${attendu}"`)) {
      erreurs.push(`plugins/tambour-natif/Package.swift : produit « ${attendu} » attendu (référencé par CapApp-SPM)`);
    }
    // les deux binaires du module doivent être à la racine : xcodebuild les copie dans le paquet avant compilation
    for (const f of ['LinkKit.xcframework/Info.plist', 'MixfaderSDK_iOS.framework/Info.plist']) {
      if (!estFichier(path.join(ROOT, f))) erreurs.push(`module natif incomplet : ${f} absent`);
    }
  } catch (e) {
    erreurs.push(`plugins/tambour-natif/package.json illisible : ${e.message}`);
  }
}

/* ------------------------------------------------------------ rotation */

// [ROTATION] l'iPad doit pouvoir être tourné : l'interface charge ui-rotation.js et l'IPA déclare
// le portrait ET les deux paysages (sinon iOS la garde dans un seul sens).
if (!lire(index).includes('interface/ui-rotation.js')) {
  erreurs.push('index.html ne charge pas interface/ui-rotation.js (rotation automatique)');
}
const buildIpa = path.join(ROOT, 'scripts', 'build-ipa.sh');
if (estFichier(buildIpa)) {
  const texte = lire(buildIpa);
  for (const o of ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']) {
    if (!texte.includes(o)) erreurs.push(`scripts/build-ipa.sh : ${o} absent (l'IPA ne pourrait pas tourner)`);
  }
  if (!texte.includes('UISupportedInterfaceOrientations~ipad')) {
    erreurs.push("scripts/build-ipa.sh : orientations de l'iPad absentes (UISupportedInterfaceOrientations~ipad)");
  }
}

/* ------------------------------------------------ prérequis fichier unique */

const indexTexte = lire(index);
if (!indexTexte.includes('<script src="moteur/batterie.js"></script>')) {
  erreurs.push('outils/fichier-unique.py cherche <script src="moteur/batterie.js"></script> dans index.html : ligne absente ou modifiée');
}
const workletPath = path.join(ROOT, 'moteur', 'engine', 'worklet.js');
if (estFichier(workletPath) && lire(workletPath).toLowerCase().includes('</script')) {
  erreurs.push('moteur/engine/worklet.js contient </script : outils/fichier-unique.py ne peut pas l\'embarquer');
}

/* ---------------------------------------------------------------- bilan */

if (erreurs.length) {
  console.error(`\n✗ ${erreurs.length} problème(s) :`);
  for (const e of erreurs) console.error(`  - ${e}`);
  console.error('\nCorrigez ces manques avant de compiler : l\'IPA serait incomplète.');
  process.exit(1);
}

console.log(
  `✓ app complète — ${refsHtml} références HTML, ${refsCss} assets CSS, ` +
  `${scripts.length} scripts JS valides, ${imagesUtilisees.size} images utilisées.`
);
