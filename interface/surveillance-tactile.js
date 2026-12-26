/* TAMBOUR·5 — SURVEILLANCE TACTILE (RÉGLAGES › DÉVELOPPEUR)
 *
 * Relève les appuis, mouvements, relâchements et annulations du doigt, ainsi
 * que les déclenchements du moteur (piste concernée). Toutes les 10 s, un
 * bilan de type « tactile » est ajouté au journal développeur avec, dans le
 * même relevé, les trous signalés par la sonde audio.
 *
 * Mesures :
 *   - âge d'un événement : temps entre son horodatage iOS et son traitement JS ;
 *   - délai appui → déclenchement : temps entre l'appui capté et l'émission du
 *     hit par le moteur (sur le fil principal, pas la latence acoustique) ;
 *   - écart maximal entre deux images pendant qu'un doigt reste posé ;
 *   - « proches appui » : hit reçu dans les 180 ms après un appui. C'est une
 *     estimation (le moteur ne transmet pas l'identifiant du doigt).
 *
 * Le module ne bloque ni ne transforme aucun geste : il écoute en capture et
 * ne fait que des incréments. La surveillance est active par défaut ; le
 * choix du panneau Développeur est gardé dans STORE.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const TACTILE = (() => {
  'use strict';
  const CLE = 'tambour5.dev.tactile';
  const FENETRE_MS = 10000;
  const PROXIMITE_APPUI_MS = 180;
  const IMAGE_LENTE_MS = 50;
  const NB_PISTES = 8;

  const pointeurs = new Map();
  const appuisRecents = [];
  let actif = false;
  let branche = false;
  let moteurBranche = false;
  let sondeBranchee = false;
  let minuteur = null;
  let boucleImage = null;
  let imagePrecedente = 0;
  let debutFenetre = 0;
  let total = neuf();
  let fenetre = neuf();
  let dernierBilan = null;

  function neuf() {
    return {
      dureeMs: 0, appuis: 0, mouvements: 0, leves: 0, annules: 0, pointeursPerdus: 0,
      simultanesMax: 0, declenchements: 0, prochesAppui: 0, horsAppui: 0,
      parPiste: Array(NB_PISTES).fill(0), prochesAppuiParPiste: Array(NB_PISTES).fill(0),
      delaiAppuiMax: 0, delaiAppuiSomme: 0, delaiAppuiN: 0,
      ageMax: 0, images: 0, imageMax: 0, imagesLentes: 0,
      audioSecondes: 0, trous: 0, ecartMax: 0, paquetsLongs: 0, types: {},
      parSeconde: Array.from({ length: 10 }, () => ({
        appuis: 0, mouvements: 0, declenchements: 0, trous: 0, ecartMax: 0
      }))
    };
  }

  function horloge() {
    return typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
      ? performance.now() : Date.now();
  }

  function arrondi(x, decimales = 2) {
    const n = +x;
    return Number.isFinite(n) ? +n.toFixed(decimales) : 0;
  }

  function nombre(x, decimales = 1) {
    return arrondi(x, decimales).toFixed(decimales).replace('.', ',');
  }

  function frequence() {
    try { if (typeof TB !== 'undefined' && TB.ctx && TB.ctx.sampleRate) return +TB.ctx.sampleRate; }
    catch (e) { /* contexte absent */ }
    return 44100;
  }

  function ageEvenement(e, maintenant) {
    let ts = e && typeof e.timeStamp === 'number' ? e.timeStamp : NaN;
    if (!Number.isFinite(ts) || ts <= 0) return null;
    // Anciens WebKit : timeStamp en millisecondes epoch au lieu de performance.now().
    if (ts > 1e12) {
      const origine = (typeof performance !== 'undefined' && performance && typeof performance.timeOrigin === 'number')
        ? performance.timeOrigin : Date.now() - maintenant;
      ts -= origine;
    }
    const age = maintenant - ts;
    if (age < 0) return 0;   // horloges arrondies à la milliseconde près
    return age < 60000 ? age : null;
  }

  function identifiant(e) {
    return e && e.pointerId != null ? e.pointerId : 'p';
  }

  function plus(champ, n = 1) {
    fenetre[champ] += n;
    total[champ] += n;
  }

  function maxer(champ, valeur) {
    if (valeur > fenetre[champ]) fenetre[champ] = valeur;
    if (valeur > total[champ]) total[champ] = valeur;
  }

  function indiceSeconde(maintenant) {
    const i = Math.floor((maintenant - debutFenetre) / 1000);
    return Math.max(0, Math.min(9, i));
  }

  function plusParSeconde(champ, maintenant, n = 1) {
    fenetre.parSeconde[indiceSeconde(maintenant)][champ] += n;
  }

  function noterAge(age) {
    if (age == null) return;
    maxer('ageMax', age);
  }

  function oublier(id, annule, perdu) {
    if (!pointeurs.has(id)) return false;
    pointeurs.delete(id);
    if (annule) {
      plus('annules');
      if (perdu) plus('pointeursPerdus');
    } else plus('leves');
    if (!pointeurs.size) arreterImages();
    return true;
  }

  function purgerAppuisRecents(maintenant) {
    while (appuisRecents.length && maintenant - appuisRecents[0].t > PROXIMITE_APPUI_MS) appuisRecents.shift();
  }

  function surAppui(e) {
    if (!actif) return;
    const maintenant = horloge();
    assurerFenetre(maintenant);
    const id = identifiant(e);
    if (pointeurs.has(id)) oublier(id, true, true);
    const type = String((e && e.pointerType) || 'inconnu');
    pointeurs.set(id, { t0: maintenant, moves: 0, type });
    plus('appuis');
    plusParSeconde('appuis', maintenant);
    fenetre.types[type] = (fenetre.types[type] || 0) + 1;
    total.types[type] = (total.types[type] || 0) + 1;
    if (pointeurs.size > fenetre.simultanesMax) fenetre.simultanesMax = pointeurs.size;
    if (pointeurs.size > total.simultanesMax) total.simultanesMax = pointeurs.size;
    purgerAppuisRecents(maintenant);
    appuisRecents.push({ t: maintenant, id });
    noterAge(ageEvenement(e, maintenant));
    if (boucleImage === null) {
      imagePrecedente = 0;
      demanderImage();
    }
  }

  function surMouvement(e) {
    if (!actif) return;
    const id = identifiant(e);
    const geste = pointeurs.get(id);
    if (!geste) return;   // survol de souris : pas un geste tactile en cours
    const maintenant = horloge();
    assurerFenetre(maintenant);
    geste.moves++;
    plus('mouvements');
    plusParSeconde('mouvements', maintenant);
    noterAge(ageEvenement(e, maintenant));
  }

  function surFin(e, annule) {
    if (!actif) return;
    const id = identifiant(e);
    if (!pointeurs.has(id)) return;
    const maintenant = horloge();
    assurerFenetre(maintenant);
    noterAge(ageEvenement(e, maintenant));
    oublier(id, !!annule, false);
  }

  function annulerTout() {
    if (!actif || !pointeurs.size) return;
    const maintenant = horloge();
    assurerFenetre(maintenant);
    for (const id of Array.from(pointeurs.keys())) oublier(id, true, false);
  }

  function surBlur() { annulerTout(); }
  function surVisibilite() {
    if (typeof document !== 'undefined' && document && document.hidden) annulerTout();
  }

  // Un rAF de plus, uniquement tant qu'un doigt est posé. On mesure l'écart
  // entre images (fil principal), pas la fréquence de rafraîchissement de l'écran.
  function demanderImage() {
    if (!actif || boucleImage !== null || typeof requestAnimationFrame !== 'function') return;
    boucleImage = requestAnimationFrame(imageTick);
  }

  function arreterImages() {
    if (boucleImage !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(boucleImage);
    boucleImage = null;
    imagePrecedente = 0;
  }

  function imageTick() {
    boucleImage = null;
    if (!actif) return;
    if (!pointeurs.size) { imagePrecedente = 0; return; }
    if (typeof document !== 'undefined' && document && document.hidden) { imagePrecedente = 0; return; }
    const maintenant = horloge();
    if (imagePrecedente > 0) {
      const ecart = maintenant - imagePrecedente;
      if (ecart > 0 && ecart < 60000) {
        plus('images');
        maxer('imageMax', ecart);
        if (ecart > IMAGE_LENTE_MS) plus('imagesLentes');
      }
    }
    imagePrecedente = maintenant;
    demanderImage();
  }

  function surMoteur(e) {
    if (!actif || !e || e.type !== 'hit') return;
    const maintenant = horloge();
    assurerFenetre(maintenant);
    const v = e.v | 0;
    const piste = v >= 0 && v < NB_PISTES ? v : -1;
    plus('declenchements');
    plusParSeconde('declenchements', maintenant);
    if (piste >= 0) {
      fenetre.parPiste[piste]++;
      total.parPiste[piste]++;
    }
    purgerAppuisRecents(maintenant);
    let appui = null;
    for (let i = appuisRecents.length - 1; i >= 0; i--) {
      if (maintenant - appuisRecents[i].t <= PROXIMITE_APPUI_MS) { appui = appuisRecents[i]; break; }
    }
    if (appui) {
      plus('prochesAppui');
      if (piste >= 0) {
        fenetre.prochesAppuiParPiste[piste]++;
        total.prochesAppuiParPiste[piste]++;
      }
      const delai = Math.max(0, maintenant - appui.t);
      plus('delaiAppuiN');
      fenetre.delaiAppuiSomme += delai;
      total.delaiAppuiSomme += delai;
      maxer('delaiAppuiMax', delai);
    } else plus('horsAppui');
  }

  function surSonde(m) {
    if (!actif || !m) return;
    const maintenant = horloge();
    assurerFenetre(maintenant);
    const i = Math.min(9, fenetre.audioSecondes);
    fenetre.audioSecondes++;
    total.audioSecondes++;
    const trous = Math.max(0, +m.gp || 0);
    const longs = Math.max(0, +m.l100 || 0);
    const ecart = Math.max(0, +m.gm || 0) * (128000 / frequence());
    fenetre.trous += trous;
    total.trous += trous;
    fenetre.paquetsLongs += longs;
    total.paquetsLongs += longs;
    maxer('ecartMax', ecart);
    fenetre.parSeconde[i].trous += trous;
    if (ecart > fenetre.parSeconde[i].ecartMax) fenetre.parSeconde[i].ecartMax = ecart;
  }

  function instantane(w, dureeMs) {
    const d = {
      dureeMs: Math.round(dureeMs == null ? (w.dureeMs || 0) : dureeMs),
      appuis: w.appuis, mouvements: w.mouvements, leves: w.leves, annules: w.annules,
      pointeursPerdus: w.pointeursPerdus, simultanesMax: w.simultanesMax,
      declenchements: w.declenchements, prochesAppui: w.prochesAppui, horsAppui: w.horsAppui,
      parPiste: w.parPiste.slice(), prochesAppuiParPiste: w.prochesAppuiParPiste.slice(),
      delaiAppuiMaxMs: arrondi(w.delaiAppuiMax),
      delaiAppuiMoyenMs: w.delaiAppuiN ? arrondi(w.delaiAppuiSomme / w.delaiAppuiN) : 0,
      ageEvenementMaxMs: arrondi(w.ageMax), images: w.images,
      imageMaxMs: arrondi(w.imageMax), imagesLentes: w.imagesLentes,
      types: Object.assign({}, w.types),
      sonde: {
        secondes: w.audioSecondes, trous: w.trous, ecartMaxMs: arrondi(w.ecartMax),
        paquetsLongs: w.paquetsLongs
      },
      parSeconde: w.parSeconde.map((s) => ({
        appuis: s.appuis, mouvements: s.mouvements, declenchements: s.declenchements,
        trous: s.trous, ecartMaxMs: arrondi(s.ecartMax)
      }))
    };
    return JSON.parse(JSON.stringify(d));
  }

  function listePistes(d, champ) {
    const a = [];
    d[champ].forEach((n, i) => { if (n) a.push('T' + (i + 1) + ' ' + n); });
    return a.join(' · ');
  }

  function messageBilan(d) {
    let s = 'tactile ' + Math.round(d.dureeMs / 1000) + ' s · ' + d.appuis + ' appui(s)';
    if (d.mouvements) s += ' · ' + d.mouvements + ' mvt(s)';
    s += ' · ' + d.declenchements + ' décl.';
    const pistes = listePistes(d, 'parPiste');
    if (pistes) s += ' (' + pistes + ')';
    if (d.declenchements) s += ' · proches appui ' + d.prochesAppui + '/' + d.declenchements;
    if (d.annules) s += ' · ' + d.annules + ' annulé(s)';
    if (d.ageEvenementMaxMs > 0) s += ' · âge événement max ' + nombre(d.ageEvenementMaxMs) + ' ms';
    if (d.prochesAppui) s += ' · appui→décl. moy/max ' + nombre(d.delaiAppuiMoyenMs) + '/' + nombre(d.delaiAppuiMaxMs) + ' ms';
    if (d.images) s += ' · image max ' + nombre(d.imageMaxMs) + ' ms' + (d.imagesLentes ? ' (' + d.imagesLentes + ' lente(s))' : '');
    if (d.sonde.secondes) {
      s += ' · sonde ' + d.sonde.secondes + ' s · ' + d.sonde.trous + ' trou(s) · écart max ' + nombre(d.sonde.ecartMaxMs) + ' ms';
      if (d.sonde.paquetsLongs) s += ' · ' + d.sonde.paquetsLongs + ' paquet(s) long(s)';
    } else s += ' · sonde arrêtée';
    return s.slice(0, 300);
  }

  function tourner(maintenant) {
    if (!debutFenetre) { debutFenetre = maintenant; return null; }
    fenetre.dureeMs = Math.max(0, maintenant - debutFenetre);
    const w = fenetre;
    const d = instantane(w);
    const aQuelqueChose = w.appuis || w.mouvements || w.leves || w.annules || w.declenchements;
    const journaliser = aQuelqueChose || w.audioSecondes > 0;
    if (journaliser) {
      dernierBilan = d;
      try {
        if (typeof DEV !== 'undefined' && DEV && typeof DEV.note === 'function') DEV.note('tactile', messageBilan(d), d);
      } catch (e) { /* le journal ne doit jamais gêner le geste */ }
    }
    fenetre = neuf();
    debutFenetre = maintenant;
    return d;
  }

  function assurerFenetre(maintenant) {
    if (!debutFenetre) { debutFenetre = maintenant; return; }
    if (maintenant - debutFenetre >= FENETRE_MS) tourner(maintenant);
  }

  function battement() {
    if (!actif) return;
    const maintenant = horloge();
    if (maintenant - debutFenetre >= FENETRE_MS) tourner(maintenant);
  }

  function brancherMoteur() {
    if (moteurBranche) return;
    try {
      if (typeof TB !== 'undefined' && TB && typeof TB.on === 'function') {
        TB.on(surMoteur);
        moteurBranche = true;
      }
    } catch (e) { /* moteur pas prêt : nouvel essai au prochain démarrage */ }
  }

  function brancherSonde() {
    if (sondeBranchee) return;
    try {
      if (typeof DEV !== 'undefined' && DEV && DEV.sonde && typeof DEV.sonde.on === 'function') {
        DEV.sonde.on(surSonde);
        sondeBranchee = true;
      }
    } catch (e) { /* sonde absente */ }
  }

  function ajouterEcouteurs() {
    if (branche || typeof window === 'undefined' || !window || typeof window.addEventListener !== 'function') return;
    window.addEventListener('pointerdown', surAppui, true);
    window.addEventListener('pointermove', surMouvement, true);
    window.addEventListener('pointerup', surFin, true);
    window.addEventListener('pointercancel', surPointerCancel, true);
    window.addEventListener('blur', surBlur, true);
    if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', surVisibilite, true);
    }
    branche = true;
  }

  function retirerEcouteurs() {
    if (!branche || typeof window === 'undefined' || !window || typeof window.removeEventListener !== 'function') return;
    window.removeEventListener('pointerdown', surAppui, true);
    window.removeEventListener('pointermove', surMouvement, true);
    window.removeEventListener('pointerup', surFin, true);
    window.removeEventListener('pointercancel', surPointerCancel, true);
    window.removeEventListener('blur', surBlur, true);
    if (typeof document !== 'undefined' && document && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', surVisibilite, true);
    }
    branche = false;
  }

  function surPointerCancel(e) { surFin(e, true); }

  function start() {
    if (actif) return true;
    actif = true;
    total = neuf();
    fenetre = neuf();
    pointeurs.clear();
    appuisRecents.length = 0;
    debutFenetre = horloge();
    brancherMoteur();
    brancherSonde();
    ajouterEcouteurs();
    if (minuteur === null && typeof setInterval === 'function') minuteur = setInterval(battement, 1000);
    return true;
  }

  function stop() {
    if (!actif) return false;
    tourner(horloge());
    actif = false;
    retirerEcouteurs();
    arreterImages();
    if (minuteur !== null && typeof clearInterval === 'function') clearInterval(minuteur);
    minuteur = null;
    pointeurs.clear();
    appuisRecents.length = 0;
    fenetre = neuf();
    return true;
  }

  function flush() {
    if (!actif) return null;
    return tourner(horloge());
  }

  function resumeCourt() {
    if (!actif) return 'ARRÊTÉ';
    const w = fenetre;
    let s = 'ACTIF · ' + w.appuis + ' appui(s) · ' + w.declenchements + ' décl.';
    const pistes = listePistes(w, 'parPiste');
    if (pistes) s += ' (' + pistes + ')';
    if (w.ageMax > 0) s += ' · âge max ' + nombre(w.ageMax) + ' ms';
    if (w.imagesLentes) s += ' · ' + w.imagesLentes + ' image(s) lente(s)';
    s += ' · ' + w.trous + ' trou(s) audio';
    if (!w.audioSecondes) s += ' · sonde arrêtée';
    return s;
  }

  function etat() {
    const maintenant = horloge();
    return {
      actif,
      fenetre: instantane(fenetre, actif ? maintenant - debutFenetre : 0),
      total: instantane(total, 0),
      dernierBilan: dernierBilan ? JSON.parse(JSON.stringify(dernierBilan)) : null
    };
  }

  function garder(on) {
    try {
      if (typeof STORE !== 'undefined' && STORE && typeof STORE.ecrireTexte === 'function') {
        STORE.ecrireTexte(CLE, on ? 'oui' : 'non');
      }
    } catch (e) { /* stockage indisponible */ }
  }

  function panel(K) {
    if (typeof UI === 'undefined' || !UI || typeof UI.h !== 'function' || typeof UI.seg !== 'function') return [];
    const { h, seg } = UI;
    const direct = h('span', { class: 'rtxt' }, resumeCourt());
    const choix = seg(['SURVEILLÉ', 'ARRÊTÉ'], actif ? 0 : 1, (x) => {
      const on = x === 0;
      if (on) start(); else stop();
      garder(on);
      try { if (typeof DEV !== 'undefined' && DEV && typeof DEV.note === 'function') DEV.note('app', 'surveillance tactile ' + (on ? 'activée' : 'arrêtée')); }
      catch (e) { /* rien */ }
    });
    K.live(() => {
      const t = resumeCourt();
      if (direct.textContent !== t) direct.textContent = t;
    });
    return [K.line('TACTILE', choix, direct,
      h('span', { class: 'rnote' }, 'RELÈVE CHAQUE 10 S DANS LE JOURNAL (TYPE TACTILE) : APPUIS, MOUVEMENTS, DÉCLENCHEMENTS PAR PISTE ET TROUS AUDIO DE LA SONDE DANS LA MÊME FENÊTRE. « ÂGE » = RETARD ENTRE L’HORODATAGE iOS ET LE TRAITEMENT JS ; « IMAGE MAX » = PLUS LONG ÉCART ENTRE DEUX IMAGES PENDANT UN DOIGT POSÉ. « PROCHE APPUI » = HIT DANS LES 180 MS APRÈS UN APPUI (ESTIMATION).'))];
  }

  return { start, stop, flush, etat, panel, resumeCourt, get actif() { return actif; } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TACTILE;

// Surveillance active au chargement, sauf si elle a été arrêtée depuis le panneau.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let auto = true;
  try {
    if (typeof STORE !== 'undefined' && STORE && typeof STORE.lireTexte === 'function' && STORE.lireTexte('tambour5.dev.tactile') === 'non') auto = false;
  } catch (e) { /* réglage illisible : surveillance active */ }
  if (auto) TACTILE.start();
}
