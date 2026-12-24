/* TAMBOUR BATTERIE — [DVS · BRANCHEMENT SIMPLE] une platine / carte son USB branchée propose le mode VINYLE.
 *
 *   « CONTRÔLEUR DVS RECONNU — VOULEZ-VOUS L’ACTIVER ? »  OUI / NON
 *
 * OUI : la platine passe en source VINYLE (entrée USB timecode ouverte) et l’écran DJ est montré.
 * NON : rien n’est changé ; on ne repose pas la question tant que la platine reste branchée.
 * Un débranchement puis un rebranchement reposent la question.
 *
 * iPad : la présence vient du module natif (usbState + événement usb). Côté natif, la présence USB est aussi
 * lue dans currentRoute.outputs : en catégorie playback, AVAudioSession.availableInputs est vide.
 * Chrome : aucun module natif ; on lit navigator.mediaDevices (devicechange + sondage). Avant l’autorisation
 * micro, Chrome cache les noms : une entrée audio EN PLUS par rapport au chargement vaut platine branchée.
 */
const DVSB = (() => {
  'use strict';

  const RE_USB = /usb|codec|turntable|platine|dvs|audio interface|interface audio|scarlett|focusrite|behringer|reloop|numark|pioneer|denon|vestax|traktor|serato|native instruments|komplete|arturia|m-audio|midiplus|akai|hercules|stanton|gemini|omnitronic|zoom|roland|motu|presonus|steinberg|ur22|ur44/i;
  const RE_PAS_DVS = /headset|casque|headphone|manette|gamepad|webcam|caméra|camera|intégr|built-in|realtek|conexant|smart sound|haut-parleur|speaker/i;

  let natif = null;      // plugin TambourNatif quand l’app tourne sur iPad, sinon null (Chrome)
  let usb = null;        // dernière présence connue : null = pas encore lue
  let boite = null;      // bulle de proposition ouverte
  let report = 0;        // minuteur d’affichage différé (écran de démarrage, autre menu)
  let refNb = null;      // Chrome sans noms : nombre d’entrées au chargement
  let surplus = false;   // Chrome sans noms : une entrée est apparue depuis
  let minuteur = 0;      // sondage périodique de présence (filet) ; arrêtable pour diagnostic

  const actif = () => { try { return !!(TB && TB.dj && TB.dj.on); } catch (e) { return false; } };

  // [CHROME] un nom qui désigne une entrée audio USB (carte son / platine), pas un micro interne ni un casque.
  function candidat(d) {
    const nom = String((d && d.label) || '').trim();
    if (!nom || nom === 'Entrée audio') return false;
    if (RE_PAS_DVS.test(nom)) return false;
    return RE_USB.test(nom);
  }

  function fermer() {
    if (boite && boite.isConnected && typeof UI !== 'undefined' && UI.closePop) UI.closePop();
    boite = null;
  }

  // [DVS · iPADOS 26] Depuis iPadOS 26, le système gère aussi l’entrée audio par app (Centre de contrôle → TAMBOUR →
  // Entrée audio) et setPreferredInput peut être ignoré. Le natif présente alors le sélecteur officiel
  // (AVInputPickerInteraction) ; on attend que la route RÉELLE passe à l’USB, puis on relance l’ouverture.
  async function choisirEntreeSysteme() {
    if (!natif || typeof natif.choisirEntree !== 'function') return { ok: false, err: 'SÉLECTEUR SYSTÈME INDISPONIBLE' };
    try { await natif.choisirEntree(); } catch (e) { montrerErreur((e && e.message) || String(e)); return { ok: false }; }
    let vuUsb = false;
    for (let i = 0; i < 60 && !vuUsb; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const r = await natif.audioRoute();
        vuUsb = !!(r && (r.entreeUsbActive || (r.inputs || []).some((x) => /usb/i.test(String((x && x.type) || '')))));
      } catch (e) { vuUsb = false; }
    }
    return activer();     // l’entrée USB est devenue la route réelle : tcOpen la trouve toute prête
  }

  function montrerErreur(err) {
    if (typeof UI === 'undefined' || !UI.app) return;
    try {
      UI.pop(null, (b) => {
        const systeme = !!(natif && typeof natif.choisirEntree === 'function');
        const rangee = [];
        if (systeme) rangee.push(UI.pbtn('CHOISIR L’ENTRÉE USB', () => { UI.closePop(); choisirEntreeSysteme(); }));
        rangee.push(UI.pbtn('RÉESSAYER', () => { UI.closePop(); activer(); }));
        rangee.push(UI.pbtn('OK', () => UI.closePop()));
        b.append(
          UI.h('div', { class: 'pop-t' }, 'MODE VINYLE NON ACTIVÉ'),
          UI.h('div', { class: 'pop-v' }, String(err || 'ENTRÉE USB INDISPONIBLE').toUpperCase()),
          systeme
            ? UI.h('div', { class: 'pop-s' }, 'SUR iPADOS 26, LE SYSTÈME CHOISIT L’ENTRÉE : TOUCHEZ « CHOISIR L’ENTRÉE USB », PUIS LA PLATINE USB. SINON : CENTRE DE CONTRÔLE → TAMBOUR → ENTRÉE AUDIO → USB AUDIO CODEC.')
            : UI.h('div', { class: 'pop-s' }, 'VÉRIFIEZ QUE LA PLATINE EST BRANCHÉE EN USB, PUIS TOUCHEZ RÉESSAYER.'),
          UI.h('div', { class: 'pop-row' }, ...rangee)
        );
      }, { cls: 'wide', sansSilence: true });
    } catch (e) { /* l’erreur ne doit jamais bloquer */ }
  }

  function proposer() {
    if (!usb || !actif()) return;
    if (boite && boite.isConnected) return;
    // ne pas voler un menu ouvert ni passer devant l’écran de démarrage : on réessaie
    if (typeof UI === 'undefined' || !UI.app || document.getElementById('ecran-noir') || document.querySelector('.pop')) {
      clearTimeout(report); report = setTimeout(proposer, 500); return;
    }
    const h = UI.h;
    const oui = UI.pbtn('OUI', () => {
      boite = null; UI.closePop();
      activer();
    });
    const non = UI.pbtn('NON', () => {
      boite = null; UI.closePop();       // refus : rien ne change, pas de nouvelle question tant que la platine reste là
    });
    boite = UI.pop(null, (b) => {
      b.append(
        h('div', { class: 'pop-t' }, 'CONTRÔLEUR DVS RECONNU'),
        h('div', { class: 'pop-v' }, 'VOULEZ-VOUS L’ACTIVER ?'),
        h('div', { class: 'pop-s' }, 'OUI : LA PLATINE PASSE EN MODE VINYLE ET L’ENTRÉE USB TIME CODE S’OUVRE. NON : RIEN NE CHANGE.'),
        h('div', { class: 'pop-row' }, oui, non)
      );
    }, { cls: 'wide', sansSilence: true, onClose: () => { boite = null; } });
  }

  function presence(on) {
    on = !!on;
    if (usb === on) return;
    usb = on;
    if (!on) { clearTimeout(report); fermer(); return; }
    proposer();
  }

  // [DVS · MICRO] Sur iPad, l’accès « microphone » (Réglages → Confidentialité et sécurité → Microphone → TAMBOUR) est
  // exigé pour TOUTE entrée audio, USB de la platine comprise : sans lui, pas de timecode. Le voyant orange est normal
  // et ne signifie pas que le micro intégré est utilisé (cf. l’aide Serato sur macOS, même principe côté iOS).
  async function permissionMicroOk() {
    if (!natif || typeof natif.permissionMicro !== 'function') return true;
    let etat = 'granted';
    try { etat = ((await natif.permissionMicro()) || {}).etat || 'granted'; } catch (e) { return true; }
    if (etat === 'undetermined' && typeof natif.demanderPermissionMicro === 'function') {
      try { etat = ((await natif.demanderPermissionMicro()) || {}).etat || 'denied'; } catch (e) { etat = 'denied'; }
    }
    if (etat !== 'granted') {
      montrerErreur('AUTORISEZ LE MICROPHONE POUR TAMBOUR : RÉGLAGES → CONFIDENTIALITÉ ET SÉCURITÉ → MICROPHONE → TAMBOUR. L’ACCÈS « MICROPHONE » COUVRE AUSSI L’ENTRÉE USB DE LA PLATINE (VOYANT ORANGE NORMAL).');
      return false;
    }
    return true;
  }

  // [DVS] OUI : la platine A (ou la première libre) passe en source VINYLE (1), puis l’entrée USB s’ouvre.
  async function activer() {
    if (!usb || !actif()) return { ok: false, err: 'AUCUNE PLATINE USB' };
    if (!(await permissionMicroOk())) return { ok: false, err: 'MICROPHONE NON AUTORISÉ' };
    let k = 0;
    try {
      const src = [0, 1].map((i) => +TB.dj.deck(i).src || 0);
      // déjà en mode vinyle : on ne change pas la source choisie (VINYLE ou TAMBOUR VINYLE)
      if (src[0] === 1 || src[0] === 4) k = 0;
      else if (src[1] === 1 || src[1] === 4) k = 1;
      else if (src[0] === 0) k = 0;
      else if (src[1] === 0) k = 1;
      else if (src[0] === 2) k = 0;
      else if (src[1] === 2) k = 1;
      try { if (UI.show) UI.show('dj'); } catch (e) { /* écran DJ déjà là ou absent */ }
      try { if (TB.dj.setUsbOut) TB.dj.setUsbOut(true); } catch (e) { /* rien */ }
      if (!(src[k] === 1 || src[k] === 4)) TB.dj.src(k, 1);
    } catch (e) { return Promise.resolve({ ok: false, err: (e && e.message) || String(e) }); }
    // [DVS · ENTRÉE USB] en cas d’échec, relâcher usbOut : sinon la page restait en « play-and-record » et le micro
    // de l’iPad restait actif (voyant orange) alors que le mode vinyle n’était pas activé.
    const echec = (r) => {
      try { if (TB.dj.setUsbOut) TB.dj.setUsbOut(false); } catch (e) { /* rien */ }
      montrerErreur(r && r.err);
      return r || { ok: false };
    };
    return Promise.resolve().then(() => TB.dj.autoInput()).then((r) => {
      if (r && r.ok) return r;
      return echec(r);
    }, (e) => echec({ ok: false, err: (e && e.message) || String(e) }));
  }

  async function lireWeb() {
    try {
      const md = navigator.mediaDevices;
      if (!md || !md.enumerateDevices) return false;
      const L = (await md.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      const nommes = L.filter((d) => d.label && d.label !== 'Entrée audio');
      if (nommes.length) { refNb = null; surplus = false; return nommes.some(candidat); }
      if (refNb == null) { refNb = L.length; return false; }
      if (L.length > refNb) surplus = true;
      if (L.length <= refNb) surplus = false;
      refNb = Math.min(refNb, L.length);
      return surplus;
    } catch (e) { return false; }
  }

  // [DVS · DÉMARRAGE] Chrome masque les noms tant que le micro n'est pas autorisé. Si une entrée audio est DÉJÀ
  // là au chargement (platine branchée avant d'ouvrir TAMBOUR), on demande l'autorisation une fois pour lire les
  // noms et reconnaître la platine dès le démarrage, sans devoir débrancher et rebrancher.
  async function demanderNoms() {
    try {
      const md = navigator.mediaDevices;
      if (!md || !md.getUserMedia || !md.enumerateDevices) return;
      const L = (await md.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      if (!L.length) return;                                // aucune entrée : inutile de demander
      if (L.some((d) => d.label && d.label !== 'Entrée audio')) return;  // noms déjà lisibles
      let etat = 'prompt';
      try { if (navigator.permissions && navigator.permissions.query) etat = (await navigator.permissions.query({ name: 'microphone' })).state; } catch (e) { /* rien */ }
      if (etat === 'denied') return;                        // refusé : on ne redemande pas (le comptage reste actif)
      const st = await md.getUserMedia({ audio: true });
      st.getTracks().forEach((t) => t.stop());             // on ne garde pas le micro : on voulait seulement les noms
      const R = await md.enumerateDevices();
      presence(R.filter((d) => d.kind === 'audioinput').some(candidat));
    } catch (e) { /* refusé : le comptage des entrées (devicechange) reste actif */ }
  }

  function brancher(plugin) {
    natif = plugin || null;
    let lire;
    if (natif && typeof natif.usbState === 'function' && natif.addListener) {
      try { natif.addListener('usb', (e) => presence(!!(e && e.on))); } catch (e) { /* rien */ }
      lire = () => { try { Promise.resolve(natif.usbState()).then((r) => presence(!!(r && r.on)), () => {}); } catch (e) { /* rien */ } };
    } else if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      const md = navigator.mediaDevices;
      try { if (md.addEventListener) md.addEventListener('devicechange', () => { lire(); }); } catch (e) { /* rien */ }
      lire = () => { lireWeb().then(presence, () => {}); };
      demanderNoms();
    } else return;
    lire();   // [DVS · BRANCHEMENT] pas de sondage périodique : il faisait réénumérer les appareils toutes les 1,2 s et
    // la liste audio de Chrome pouvait clignoter (prompt en boucle). La présence est relue au chargement et sur « devicechange ».
  }

  return { brancher, presence, activer, candidat, choisirEntreeSysteme,
    arreterSondage() { clearInterval(minuteur); minuteur = 0; },
    get etat() { return usb; } };
})();
if (typeof window !== 'undefined') window.DVSB = window.DVSB || DVSB;
if (typeof module !== 'undefined' && module.exports) module.exports = DVSB;
