/* TAMBOUR·5 — interface : TEXTE-PAROLE (vue 8 du SAMPLER). Module à part, accueilli par le sampler.
 * Une piste T5 à T8 dit le texte tapé (moteur module-tts.js, Text to speech). On écrit au clavier AZERTY de l'écran (il sert
 * seulement à écrire : il ne joue aucune note et n'enregistre rien ; le clavier de l'iPad marche aussi), on choisit une voix
 * (toutes celles du moteur TTS, groupées FRANÇAIS / EN US / ESPAGNOL / JAPONAIS, ou une voix à soi),
 * une langue FR, EN US, ES ou JA, puis :
 *   ▶ ÉCOUTER        la piste dit la phrase (voix du moteur, réglable, jouable et enregistrable)
 *   ● ENREGISTRER SUR LE PAD   la phrase rendue devient l'échantillon du sampler : le pad qui la reçoit est DEMANDÉ à chaque
 *                                enregistrement (banque A à D, 16 pads), puis elle se joue au clavier ou aux pads
 *   ▶ NATURELLE      la phrase est dite par une voix du SYSTÈME (la même famille que la voix de la page d'accueil) : écoute
 *                    confortable, hors piste. Sur iPad (module natif TambourNatif) ou sur PC avec son serveur local
 *                    (scripts/servir.js), cette voix peut aussi être rendue et figée sur un pad ; sinon elle reste en écoute seule.
 *   GARDER LA VOIX   réglages (dont la langue) et texte deviennent une voix à soi, rappelée par son nom (gardée dans le navigateur)
 * Si la piste n'est pas en Text to speech, le premier geste l'y passe (↶ pour annuler).
 * Les commandes ont un nom CTRL « parole:… » (MIDI learn, SMC). Licence : GPL-3.0 (voir CREDITS.md).
 */
const PAROLE = (() => {
  'use strict';
  const KEY = 'tambour5.parole.voix';
  const VOIX_BASE = ['PAROLE', 'ROBOT', 'FANTÔME', 'ALERTE'];   // secours si le moteur n'est pas encore là
  const REGL = [['decay', 'DÉBIT'], ['breath', 'SOUFFLE'], ['formant_q', 'RÉSONANCE'], ['buzz', 'VOIX'], ['cons', 'CONSONNES'], ['dist', 'DISTORSION']];
  const CLES = ['buzz', 'breath', 'formant_q', 'decay', 'cons', 'dist', 'lang', 'vshift', 'pros'];
  const RANGS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN', 'ÉÈÀÇ\'?!'];
  const NV = ['FR', 'EN US', 'ES', 'JA'];
  const PREFIXES = ['', 'US ', 'ES ', 'JA '];
  const PERSONNAGES = ['NATURELLE', 'HOMME', 'FEMME', 'NARRATEUR', 'ENFANT'];
  const SYS_LANG = ['fr', 'en', 'es', 'ja'];
  const UT_LANG = ['fr-FR', 'en-US', 'es-ES', 'ja-JP'];
  const DEF_PHRASE = ['bonjour', 'hello', 'hola', 'konnichiwa'];
  // même personnage dans une autre langue (le sélecteur de langue suit la voix choisie)
  function jumeau(nom, l) {
    const EX = { DOUCE: ['FEMME', 'US FEMME', 'ES FEMME', 'JA FEMME'], GRAVE: ['HOMME', 'US HOMME', 'ES HOMME', 'JA HOMME'] };
    if (EX[nom]) return EX[nom][l] || EX[nom][0];
    for (const base of PERSONNAGES) for (let k = 0; k < 4; k++) if (nom === PREFIXES[k] + base) return PREFIXES[l] + base;
    return '';
  }

  const B = () => {
    if (!ST.parole || typeof ST.parole !== 'object') ST.parole = {};
    const b = ST.parole; b.piste = Math.max(4, Math.min(7, b.piste == null ? 6 : b.piste | 0));
    b.natVoix = typeof b.natVoix === 'string' ? b.natVoix : '';
    return b;
  };
  const kv = () => ETAT.kit.v[B().piste];
  const estTts = () => kv().type === 'tts';
  const texte = () => String((estTts() && kv().p.text) || '');
  // lire la langue comme un entier (0 FR, 1 EN US, 2 ES, 3 JA) : un « 0 » stocké en texte ne doit pas passer pour l'anglais
  const lang = () => {
    if (!estTts()) return 0;
    const l = Number(kv().p.lang);
    return l === 1 || l === 2 || l === 3 ? l : 0;
  };
  const langNom = () => NV[lang()] || 'FR';
  const presets = () => {
    try { const l = TB.preset.list('tts'); return l && l.length ? l : VOIX_BASE; } catch (e) { return VOIX_BASE; }
  };
  const presetLang = () => ((typeof TB_MODULES !== 'undefined' && TB_MODULES.tts && TB_MODULES.tts.presetLang) || {});

  // ---------- pads TTS : une phrase FIGÉE par pad, avec son texte, sa langue et sa voix ----------
  // Le son du pad reste un échantillon ordinaire (jouable aux pads, au clavier, au séquenceur) ;
  // z.tts garde de quoi réafficher/rééditer la phrase. Le choix est donc définitif pad par pad.
  const PAD_BK = 'ABCD';
  const PAD_COL = ['#E8343B', '#F28C28', '#F5D03B', '#46C35A', '#33C8D8', '#3F7CF0', '#9B5CF0', '#E85CB4'];
  // ---------- voix naturelles du système : écoute (speechSynthesis) et rendu pour figer sur un pad ----------
  // Navigateur : speechSynthesis ne donne pas son audio. Sur iPad, le module natif TambourNatif rend la voix
  // (AVSpeechSynthesizer) ; sur PC, le serveur local (scripts/servir.js → outils/tts-windows.ps1) rend un WAV.
  // Sans l'un des deux, les voix naturelles restent en écoute seule.
  const NAT = { sig: '', dispo: false, moteur: '', voix: [], promesse: null };
  const NATIF = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif) || null;
  const LOCALES = ['fr-FR', 'en-US', 'es-ES', 'ja-JP'];
  function natDetecter(force) {
    if (NAT.promesse && !force) return NAT.promesse;
    NAT.promesse = (async () => {
      const P = NATIF();
      if (P && typeof P.ttsVoix === 'function') {
        try {
          const r = await P.ttsVoix();
          NAT.moteur = 'natif'; NAT.voix = (r && r.voix) || []; NAT.dispo = NAT.voix.length > 0;
          NAT.sig = 'natif:' + NAT.voix.length; return NAT;
        } catch (e) { /* essaie le relais local */ }
      }
      if (typeof fetch === 'function') {
        try {
          const r = await fetch('/__tts/voix', { cache: 'no-store' });
          if (r.ok) {
            const j = await r.json();
            if (j && j.ok && j.voix && j.voix.length) {
              NAT.moteur = 'local'; NAT.voix = j.voix; NAT.dispo = true;
              NAT.sig = 'local:' + NAT.voix.map((v) => v.nom).join(','); return NAT;
            }
          }
        } catch (e) { /* pas de serveur local TTS */ }
      }
      NAT.moteur = ''; NAT.voix = []; NAT.dispo = false; NAT.sig = 'aucun'; return NAT;
    })();
    return NAT.promesse;
  }
  function b64Float32(s) {
    const bin = atob(String(s || '')), u = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    const n = u.byteLength >>> 2, f = new Float32Array(n), dv = new DataView(u.buffer);
    for (let k = 0; k < n; k++) f[k] = dv.getFloat32(k * 4, true);
    return f;
  }
  // rend la phrase avec une voix naturelle du système : PCM (iPad natif) ou WAV (serveur local PC)
  async function rendreNaturelle(txt, voixNom, lg) {
    const T = String(txt || '').trim().slice(0, 200), locale = LOCALES[lg] || 'fr-FR';
    const P = NATIF();
    if (P && typeof P.ttsRendre === 'function') {
      const r = await P.ttsRendre({ texte: T, voix: voixNom || '', langue: locale, debit: 0.5 });
      if (!r || !r.data) throw new Error('VOIX NATURELLE : RENDU VIDE');
      return { ch: [b64Float32(r.data)], sr: r.sr || 22050, voix: r.voix || voixNom || 'NATURELLE' };
    }
    if (typeof fetch !== 'function') throw new Error('VOIX NATURELLE INDISPONIBLE ICI');
    const r = await fetch('/__tts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texte: T, voix: voixNom || '', langue: locale, debit: 1 }) });
    const ct = String(r.headers.get('content-type') || '');
    if (!r.ok || ct.indexOf('audio') < 0) {
      let msg = 'VOIX NATURELLE INDISPONIBLE ICI';
      try { const j = await r.json(); if (j && j.erreur) msg = String(j.erreur).toUpperCase(); } catch (e) { /* rien */ }
      throw new Error(msg);
    }
    const ab = await r.arrayBuffer();
    await TB.init(); const c = TB.ctx; if (!c) throw new Error('MOTEUR AUDIO ABSENT');
    const buf = await c.decodeAudioData(ab), ch = [];
    for (let k = 0; k < buf.numberOfChannels; k++) ch.push(buf.getChannelData(k));
    let nom = voixNom || 'NATURELLE';
    try { const x = r.headers.get('X-TTS-Voix'); if (x) nom = decodeURIComponent(x); } catch (e) { /* rien */ }
    return { ch, sr: buf.sampleRate, voix: nom };
  }
  function cloneP(x) { try { return JSON.parse(JSON.stringify(x)); } catch (e) { return {}; } }
  function dernierPad() {
    const b = B();
    return { banque: b.padBanque != null ? Math.max(0, Math.min(3, b.padBanque | 0)) : 0,
      k: b.padK != null ? Math.max(0, Math.min(15, b.padK | 0)) : 0 };
  }
  // la vue SONS de l'ÉDITION travaille sur la piste qu'elle montre (T5 à T8)
  function reglerPiste(i) {
    const b = B(); i = Math.max(4, Math.min(7, +i | 0));
    if (b.piste !== i) { b.piste = i; b.voix = ''; b.natActif = false; }
    return i;
  }
  // photo TTS d'une piste : texte, langue, voix choisie et tous les réglages du moteur
  function metaDePiste(i) {
    const kvv = ETAT.kit.v[i] || {}, p = kvv.p || {}, l = Number(p.lang);
    return { t: String(p.text || '').slice(0, 120), l: l === 1 || l === 2 || l === 3 ? l : 0,
      v: (B().piste === i ? B().voix : '') || kvv.preset || '', p: cloneP(p) };
  }
  // rappelle sur la piste TTS courante la phrase et la voix enregistrées dans un pad
  function chargerPad(Bk, k) {
    const z = Bk && Bk.zones && Bk.zones[k], m = z && z.tts;
    if (!m || !m.p) return false;
    if (!assurer()) return false;
    const i = B().piste, kvv = ETAT.kit.v[i];
    for (const key of Object.keys(m.p)) { try { TB.setParam(i, key, m.p[key]); } catch (e) { /* réglage ignoré */ } }
    if (m.t != null) TB.setParam(i, 'text', m.t);
    if (m.l != null) TB.setParam(i, 'lang', m.l);
    // pad figé avec une voix du moteur, ou avec une voix naturelle du système
    const pv = m.nat ? (m.pv || '') : (m.v || '');
    kvv.preset = (pv && presets().includes(pv)) ? pv : '';
    B().voix = pv;
    B().natActif = !!m.nat;
    B().natVoix = m.nat ? (m.v || '') : '';
    TB.commit(); TB.save(); CTRL.saveSoon(); UI.kitRev++;
    return true;
  }
  // écouter le son FIGÉ d'un pad (l'échantillon lui-même, sans repasser par le moteur TTS)
  async function jouerPad(Bk, k) {
    const z = Bk && Bk.zones && Bk.zones[k], S = z && (z.smp | 0) >= 0 && Bk.samples && Bk.samples[z.smp];
    if (!S || !S.buf || typeof TB === 'undefined') return false;
    try {
      // iPad : reprendre le contexte audio dans le geste, avant le await
      try { if (TB.ctx && TB.ctx.state !== 'running') TB.ctx.resume(); } catch (e) { /* rien */ }
      await TB.init(); const c = TB.ctx; if (!c) return false; if (c.state !== 'running') await c.resume().catch(() => {});
      const src = c.createBufferSource(); src.buffer = S.buf;
      src.connect(c.destination); src.start();
      return true;
    } catch (e) { return false; }
  }

  // ---------- voix à soi (navigateur ; jamais d'erreur si le stockage manque) ----------
  function mesVoix() { try { const o = JSON.parse(STORE.lireTexte(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function garderVoix(o) { return STORE.ecrireJson(KEY, o); }

  // ---------- la piste ----------
  // applique une voix (preset du moteur ou voix à soi), sans changer de piste : la voix sélectionnée est celle qui parle
  function appliquerVoix(nom) {
    const i = B().piste, t = texte();
    if (presets().includes(nom)) TB.preset.module(i, nom);
    else {
      const v = mesVoix()[nom]; if (!v) return false;
      for (const k of CLES) if (v[k] != null) TB.setParam(i, k, v[k]);
      if (v.text != null) TB.setParam(i, 'text', v.text);
    }
    const t2 = texte() || t; if (t2) { TB.setParam(i, 'text', t2); TB.setParam(i, 'phrase', 0); }
    return true;
  }
  function assurer() {
    const i = B().piste; if (estTts()) return true;
    if (!TB.types(i).some((t) => t.id === 'tts')) { UI.toast('T' + (i + 1) + ' NE SAIT PAS PARLER'); return false; }
    TB.setType(i, 'tts');
    // la piste qui passe en TTS reprend la voix sélectionnée dans l'écran TTS (sinon, la voix par défaut)
    if (B().voix) appliquerVoix(B().voix);
    TB.save(); UI.kitRev++; CTRL.emit('state', 'kit'); UI.toast('T' + (i + 1) + ' ← TEXT TO SPEECH · ↶ POUR ANNULER'); return true;
  }
  function ecrire(t) {
    if (!assurer()) return; const i = B().piste;
    t = String(t).slice(0, 120); TB.setParam(i, 'text', t);
    if (t && (kv().p.phrase | 0) !== 0) TB.setParam(i, 'phrase', 0);   // TEXTE LIBRE : la piste dit le texte tapé
    CTRL.commitSoon();
  }
  function voix(nom) {
    if (!assurer()) return;
    if (!appliquerVoix(nom)) return;
    B().voix = nom; B().natActif = false; TB.commit(); TB.save();
  }
  // FR / EN US / ES / JA : la même phrase, et si la voix a un jumeau dans l'autre langue, on garde le personnage
  function langue(v) {
    if (!assurer()) return; const i = B().piste, l = Math.max(0, Math.min(3, +v | 0));
    if (l !== lang()) B().natActif = false;   // une voix naturelle appartient à sa langue
    const cur = B().voix || kv().preset || '';
    if (cur && l !== lang()) {
      const j = jumeau(cur, l);
      if (j && j !== cur && presets().includes(j)) voix(j);
    }
    // la langue est toujours réappliquée : un preset sans jumeau, ou une voix à soi, ne peut pas rester dans une autre langue
    TB.setParam(i, 'lang', l); TB.commit(); TB.save();
  }
  function garder() {
    if (!assurer()) return; const p = kv().p, toutes = mesVoix();
    let nom = (texte().trim().toUpperCase().slice(0, 14) || 'MA VOIX').replace(/\s+/g, ' ');
    if (presets().includes(nom)) nom += ' 2';
    const v = { text: texte() }; for (const k of CLES) v[k] = p[k];
    toutes[nom] = v;
    if (garderVoix(toutes)) { B().voix = nom; UI.toast('VOIX GARDÉE : ' + nom); } else UI.toast('VOIX NON GARDÉE (STOCKAGE INDISPONIBLE)');
  }
  function oublier() {
    const nom = B().voix, toutes = mesVoix(); if (!nom || !toutes[nom]) { UI.toast('CHOISISSEZ D’ABORD UNE VOIX À VOUS'); return; }
    delete toutes[nom]; garderVoix(toutes); B().voix = ''; UI.toast('VOIX SUPPRIMÉE : ' + nom);
  }

  // ---------- voix naturelles du système (même famille que la voix de l'accueil) ----------
  function sysDispo() { try { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); } catch (e) { return false; } }
  function sysVoix() {
    if (!sysDispo()) return [];
    const lg = SYS_LANG[lang()] || 'fr';
    try {
      const L = (window.speechSynthesis.getVoices() || []).filter((v) => String(v.lang || '').toLowerCase().indexOf(lg) === 0);
      // les voix locales d'abord, puis par nom ; 24 au plus (un système peut en proposer des dizaines)
      L.sort((a, b) => ((b.localService ? 1 : 0) - (a.localService ? 1 : 0)) || String(a.name).localeCompare(String(b.name)));
      return L.slice(0, 24);
    } catch (e) { return []; }
  }
  function direNaturelle() {
    if (!sysDispo()) { UI.toast('VOIX NATURELLE INDISPONIBLE ICI'); return; }
    const lg = lang(), S = window.speechSynthesis, t = (texte().trim() || DEF_PHRASE[lg] || 'bonjour').slice(0, 200);
    try {
      S.cancel();
      const u = new SpeechSynthesisUtterance(t);
      u.lang = UT_LANG[lg] || 'fr-FR'; u.rate = .95; u.pitch = 1; u.volume = 1;
      const liste = sysVoix();
      let v = liste.find((x) => x.name === B().natVoix) || null;
      // sur iPad, la voix choisie peut venir de la liste native (AVSpeechSynthesisVoice) et ne pas exister
      // dans la liste speechSynthesis : on garde son nom pour le rendu, et on parle avec la voix par défaut de la langue
      if (!v && !(NAT.moteur === 'natif' && B().natVoix)) v = liste[0] || null;
      const figeable = !(NAT.moteur === 'local' && v && !v.localService);
      if (v) { u.voice = v; B().natVoix = v.name; B().natActif = figeable; }
      else if (NAT.moteur === 'natif' && B().natVoix) B().natActif = true;
      S.speak(u);
      UI.toast('VOIX NATURELLE · ' + String((v && v.name) || B().natVoix || 'SYSTÈME').toUpperCase() + (v && !figeable ? ' · EN LIGNE (ÉCOUTE SEULEMENT)' : ''));
    } catch (e) { UI.toast('VOIX NATURELLE IMPOSSIBLE'); }
  }
  // liste réutilisable : menu des voix (voix-pop) ou panneau intégré à l'écran TTS (inline)
  function listeVoix(o = {}) {
    const { h } = UI;
    const cur = B().natActif ? '' : (B().voix || kv().preset || ''), info = presetLang(), noms = presets();
    const el = h('div', { class: 'voix-liste' });
    const groupe = (titre, liste, sys) => {
      if (!liste.length) return;
      el.append(h('div', { class: 'voix-titre' }, titre));
      const g = h('div', { class: 'voix-grille' });
      for (const x of liste) {
        const nom = sys ? String(x.name) : x;
        const etiquette = sys && NAT.moteur === 'local' && !x.localService ? nom + ' · EN LIGNE' : nom;
        g.append(UI.pbtn(etiquette, () => {
          if (o.close && !sys) UI.closePop();
          if (sys) { B().natVoix = x.name; B().natActif = !(NAT.moteur === 'local' && !x.localService); direNaturelle(); }
          else voix(nom);
        }, sys ? (B().natActif && x.name === B().natVoix ? 'on' : '') : (nom === cur ? 'on' : '')));
      }
      el.append(g);
    };
    const titres = ['FRANÇAIS', 'EN US', 'ESPAGNOL', 'JAPONAIS'];
    const groupeMoteur = () => {
      for (let l = 0; l < 4; l++) groupe('VOIX DU MOTEUR · ' + titres[l], noms.filter((n) => (info[n] || 0) === l), false);
      groupe('VOIX À VOUS', Object.keys(mesVoix()), false);
    };
    const groupeNaturelles = () => {
      if (NAT.moteur === 'natif' && NAT.voix.length) {
        // iPad : les voix du système (AVSpeechSynthesizer), toutes langues confondues puis filtrées sur LANGUE
        const loc = LOCALES[lang()] || 'fr-FR';
        const nv = NAT.voix.filter((v) => String(v.langue || '').toLowerCase().indexOf(loc.slice(0, 2).toLowerCase()) === 0);
        el.append(h('div', { class: 'voix-titre' }, 'VOIX NATURELLES · iPAD · ' + langNom()));
        if (o.compact) el.append(h('div', { class: 'voix-aide' }, 'ÉCOUTER OU FIGER SUR UN PAD'));
        if (!nv.length) {
          el.append(h('div', { class: 'voix-aide' }, 'AUCUNE VOIX NATURELLE ' + ['FRANÇAISE', 'ANGLAISE', 'ESPAGNOLE', 'JAPONAISE'][lang()] + ' INSTALLÉE. RÉGLAGES › ACCESSIBILITÉ › CONTENU LU › VOIX.'));
        } else {
          const g = h('div', { class: 'voix-grille' });
          for (const v of nv) g.append(UI.pbtn(String(v.nom), () => { B().natVoix = v.nom; B().natActif = true; direNaturelle(); }, B().natActif && B().natVoix === v.nom ? 'on' : ''));
          el.append(g);
        }
        return;
      }
      if (!sysDispo()) return;
      el.append(h('div', { class: 'voix-titre' }, 'VOIX NATURELLES · SYSTÈME · ' + langNom()));
      if (o.compact) el.append(h('div', { class: 'voix-aide' }, NAT.dispo
        ? (NAT.moteur === 'local' ? 'VOIX NATURELLE : ÉCOUTER, OU FIGER LES VOIX LOCALES SUR UN PAD' : 'VOIX NATURELLE : ÉCOUTER OU FIGER SUR UN PAD')
        : 'ÉCOUTE SEULEMENT ICI · POUR FIGER : iPAD, OU PC AVEC LE SERVEUR LOCAL'));
      if (!o.compact) el.append(h('div', { class: 'voix-aide' }, NAT.dispo
        ? 'LA MÊME FAMILLE QUE LA VOIX DE L’ACCUEIL. TOUCHEZ UNE VOIX POUR ENTENDRE LA PHRASE · ELLE PEUT AUSSI SE FIGER SUR UN PAD.'
        : 'LA MÊME FAMILLE QUE LA VOIX DE L’ACCUEIL. TOUCHEZ UNE VOIX POUR ENTENDRE LA PHRASE : ELLE NE SE JOUE PAS SUR LA PISTE.'));
      const sv = sysVoix();
      if (!sv.length) el.append(h('div', { class: 'voix-aide' }, 'AUCUNE VOIX ' + ['FRANÇAISE', 'ANGLAISE', 'ESPAGNOLE', 'JAPONAISE'][lang()] + ' INSTALLÉE POUR LE MOMENT.'));
      const g = h('div', { class: 'voix-grille' });
      for (const v of sv) g.append(UI.pbtn(String(v.name), () => { B().natVoix = v.name; direNaturelle(); }, B().natActif && v.name === B().natVoix ? 'on' : ''));
      el.append(g);
    };
    // dans le panneau SONS (compact), les vraies voix passent en premier ; en plein écran, les voix du moteur d'abord
    if (o.compact) { groupeNaturelles(); groupeMoteur(); } else { groupeMoteur(); groupeNaturelles(); }
    if (!o.compact) el.append(h('div', { class: 'voix-aide' }, 'LES VOIX DU MOTEUR SE JOUENT AU CLAVIER, AU SÉQUENCEUR ET S’ENREGISTRENT SUR UN PAD.'));
    return el;
  }

  // toutes les voix du moteur + les voix à soi + les voix du système, dans une bulle plein écran
  function ouvrirVoix() {
    if (!assurer()) return;
    const i = B().piste, hote = host;
    UI.pop(null, (p) => {
      p.append(UI.h('div', { class: 'pop-t' }, 'VOIX · T' + (i + 1) + ' · ' + langNom()));
      p.append(listeVoix({ close: true }));
    }, { cls: 'voix-pop', onClose: () => { if (hote && hote.reouvrir) hote.reouvrir(); } });
  }

  // durée de la phrase : chaque voyelle dure selon le DÉBIT (80 à 400 ms), chaque consonne un peu
  function dureePhrase() {
    if (!texte().trim()) return 4;
    const t = texte().toLowerCase(), d = kv().p.decay == null ? 0.4 : +kv().p.decay;
    const nv = (t.match(/[aeiouyàâäéèêëîïôöùûüáíóú]+/g) || []).length, nc = (t.match(/[bcdfghjklmnpqrstvwxzçñ]/g) || []).length;
    // japonais : chaque kana vaut une mora (même si le texte est écrit en kana plutôt qu'en rōmaji)
    const nk = lang() === 3 ? (t.match(/[\u3041-\u3096\u30A1-\u30FA\u30FC]/g) || []).length : 0;
    return Math.max(0.6, Math.min(10, 0.35 + (nv + nk) * (0.09 + d * 0.34) + nc * 0.055 + (lang() ? 0.12 : 0)));
  }
  async function ecouter() {
    if (!assurer()) return;
    // iPad : la reprise du contexte audio doit se faire DANS le geste, avant tout await
    try { if (TB.ctx && TB.ctx.state !== 'running') TB.ctx.resume(); } catch (e) { /* rien */ }
    if (!texte().trim() && (kv().p.phrase | 0) === 0) { UI.toast('TAPEZ LA PHRASE AVANT D’ÉCOUTER'); return; }
    await TB.init(); const c = TB.ctx; if (!c) return; if (c.state !== 'running') await c.resume().catch(() => {});
    const i = B().piste;
    // écoute = rendu de la phrase (comme l'enregistrement sur le pad), puis lecture directe : ça s'entend
    // même si le routage de la piste est coupé (FX, sourdine, etc.)
    try {
      const sr = Math.max(22050, c.sampleRate), sec = Math.min(14, dureePhrase() / 0.62 + 0.3);
      const r = await TB.preview(i, { sec, sr }), d = r && r.d;
      if (!d || !d.length) { UI.toast('PHRASE VIDE · RIEN À LIRE'); return; }
      let peak = 0; for (let k = 0; k < d.length; k += 11) { const v = Math.abs(d[k]); if (v > peak) peak = v; }
      if (peak < 0.005) { UI.toast('LA VOIX EST MUETTE · MONTEZ LE VOLUME DE LA PISTE T' + (i + 1)); return; }
      const buf = c.createBuffer(1, d.length, r.sr || sr); buf.copyToChannel(d, 0);
      const g = c.createGain(); g.gain.value = Math.min(2, 1 / Math.max(0.2, peak));   // niveau d'écoute constant
      const src = c.createBufferSource(); src.buffer = buf; src.connect(g); g.connect(c.destination); src.start();
      UI.toast('ÉCOUTE · « ' + (texte().trim().toUpperCase().slice(0, 18) || 'PHRASE ' + (kv().p.phrase | 0)) + ' » · ' + Math.round(d.length / (r.sr || sr) * 10) / 10 + ' s');
      return;
    } catch (e) { UI.toast('ÉCOUTE IMPOSSIBLE : ' + String(e.message || e).toUpperCase()); }
    const n = TB.tonal.stepNote(i, 0), t = c.currentTime + 0.03;
    TB.noteOn(i, n, 0.85, t); TB.noteOff(i, n, t + dureePhrase());
  }
  function trim(r) {
    const d = r.ch[0], n = d.length, th = 0.004; let a = 0, b = n - 1; while (a < n && Math.abs(d[a]) < th) a++; while (b > a && Math.abs(d[b]) < th) b--;
    a = Math.max(0, a - 64); b = Math.min(n, b + 256); if (b - a < 64) return r; return { ch: r.ch.map((x) => x.slice(a, b)), sr: r.sr };
  }
  // pad proposé par la vue ou dernier pad choisi pour le TTS (affichage seulement : l'enregistrement demande toujours le pad)
  function padCourant(hote) {
    const hp = hote && hote.pad && hote.pad();
    if (hp && hp.B && typeof hp.B === 'object' && hp.nom) return { nom: hp.nom };
    const b = B();
    if (b.padBanque != null && typeof PADS !== 'undefined' && PADS.ttsBanks && PADS.ttsBanks[b.padBanque]) {
      const k = Math.max(0, Math.min(15, b.padK | 0));
      return { nom: 'ABCD'[b.padBanque] + (k + 1) };
    }
    return null;
  }
  // SUR QUEL PAD ? : demande le pad à chaque enregistrement (4 banques × 16 pads, banque A à D)
  async function choisirPad() {
    if (typeof PADS === 'undefined' || !PADS || !PADS.ensureTts) return null;
    try { await PADS.ensureTts(); } catch (e) { return null; }
    const banks = (PADS.ttsBanks || []).slice(0, 4);
    if (!banks.some((x) => x)) return null;
    const hote = host, b = B(), hp = hote && hote.pad && hote.pad();
    let curB = -1, curK = 0;
    if (hp && hp.B && typeof hp.B === 'object') { const bi = banks.indexOf(hp.B); if (bi >= 0) { curB = bi; curK = hp.k | 0; } }
    if (curB < 0 && b.padBanque != null && banks[b.padBanque]) { curB = b.padBanque | 0; curK = b.padK | 0; }
    let bankSel = curB >= 0 ? curB : Math.max(0, banks.findIndex((x) => x));
    return new Promise((resolve) => {
      const { h } = UI;
      let done = false;
      const fermer = (val) => {
        if (done) return; done = true;
        UI.closePop();
        if (hote && hote.reouvrir) hote.reouvrir();
        resolve(val);
      };
      UI.pop(null, (p) => {
        const grid = h('div', { class: 'padpick-grid' }), bankRow = h('div', { class: 'pop-row' });
        const draw = () => {
          bankRow.textContent = '';
          bankRow.append(h('span', { class: 'pop-s' }, 'BANQUE'),
            UI.seg('ABCD'.split('').map((n, v) => ({ n: 'BANQUE ' + n, v })), bankSel, (v) => { bankSel = v; draw(); }));
          grid.textContent = '';
          const bk = banks[bankSel]; if (!bk) return;
          for (let k = 0; k < 16; k++) {
            const z = bk.zones && bk.zones[k], nom = 'ABCD'[bankSel] + (k + 1);
            const bt = UI.pbtn(nom, () => fermer({ B: bk, k, banque: bankSel, nom }), bankSel === curB && k === curK ? 'on' : '');
            bt.append(h('small', {}, z && z.smp >= 0 ? String(z.n || 'SON').slice(0, 16) : 'VIDE'));
            grid.append(bt);
          }
        };
        p.append(h('div', { class: 'pop-t' }, 'SUR QUEL MOT ?'),
          h('div', { class: 'pop-v' }, 'LA PHRASE SERA FIGÉE DANS LA BANQUE MOTS CHOISIE (SANS TOUCHER AUX PADS D’ÉCHANTILLONS).'), bankRow, grid);
        draw();
      }, { cls: 'tts-pop padpick-pop', onClose: () => { if (!done) { done = true; if (hote && hote.reouvrir) hote.reouvrir(); resolve(null); } } });
    });
  }
  async function surPad(hote) {
    if (hote === undefined) hote = host;
    if (!assurer()) return;
    // le panneau SONS de l'ÉDITION fournit le pad choisi dans sa matrice ; ailleurs, le pad est demandé
    let p = hote && hote.padCible ? hote.padCible() : null;
    if (p && p.B) p = { B: p.B, k: p.k | 0, banque: p.banque | 0, nom: p.nom || (PAD_BK[p.banque | 0] + ((p.k | 0) + 1)) };
    if (!p) p = await choisirPad();
    if (!p) return;
    const b = B(); b.padBanque = p.banque; b.padK = p.k;   // dernier pad choisi : proposé à la prochaine demande
    try {
      const i = B().piste;
      await TB.init();
      let audio, meta, nom = (texte().trim().toUpperCase().slice(0, 20) || 'PHRASE T' + (i + 1));
      if (b.natActif) {
        // voix NATURELLE du système (iPad natif ou serveur local PC) : l'audio est rendu puis figé dans le pad
        const nat = await rendreNaturelle(texte(), b.natVoix || '', lang());
        const ch0 = nat.ch && nat.ch[0]; if (!ch0 || !ch0.length) throw new Error('rendu vide');
        audio = trim({ ch: [Float32Array.from(ch0)], sr: nat.sr });
        meta = { t: texte().trim().slice(0, 120), l: lang(), v: nat.voix || b.natVoix || 'NATURELLE', nat: 1,
          p: cloneP(kv().p), pv: b.voix || kv().preset || '' };
      } else {
        // le pad reçoit la voix SÉLECTIONNÉE : si la piste ne porte pas le preset choisi, on le réapplique avant le rendu
        if (b.voix && presets().includes(b.voix) && kv().preset !== b.voix) appliquerVoix(b.voix);
        const sr = Math.max(22050, TB.ctx.sampleRate);
        const o = await TB.preview(i, { sec: Math.min(14, dureePhrase() / 0.62 + 0.3), sr });   // la note du rendu tient 62 % de la durée
        const d = o && (o.d || o.data || o); if (!d || !d.length) throw new Error('rendu vide');
        meta = metaDePiste(i);
        audio = trim({ ch: [Float32Array.from(d)], sr: o.sr || sr });
      }
      await SMP.padSet(p.B, p.k, audio, nom);
      // le son est figé ; le texte, la langue et la voix restent avec le pad pour le réafficher et le rééditer
      if (p.B.zones && p.B.zones[p.k]) { p.B.zones[p.k].tts = meta; await SMP.padsSave(p.B); }
      if (hote && hote.apres) hote.apres();
      UI.toast('MOT ' + p.nom + ' ← « ' + nom + ' » FIGÉ · ' + (meta.nat ? 'VOIX NATURELLE ' + meta.v : 'VOIX DU MOTEUR') + ' · TOUCHEZ-LE DANS LA MATRICE TTS POUR LE JOUER ET LE POSER SUR UN PAS');
    } catch (e) { UI.toast('PHRASE IMPOSSIBLE : ' + String(e.message || e).toUpperCase()); }
  }

  // ---------- commandes CTRL « parole:… » ----------
  let host = null;
  CTRL.ext('parole', {
    fire(r, on) {
      if (on === false) return;
      const n = r.arg, a = r.arg2;
      if (n === 'lettre') ecrire(texte() + String.fromCharCode(+a | 0).toLowerCase());
      else if (n === 'espace') ecrire(texte() + ' ');
      else if (n === 'retour') ecrire(texte().slice(0, -1));
      else if (n === 'vider') ecrire('');
      else if (n === 'piste') { B().piste = Math.max(4, Math.min(7, +a | 0)); B().voix = ''; B().natActif = false; }
      else if (n === 'onglet') B().onglet = a === 'regl' ? 'regl' : 'texte';
      else if (n === 'voix') voix(decodeURIComponent(a || ''));
      else if (n === 'choisir') ouvrirVoix();
      else if (n === 'langue') langue(+a | 0);
      else if (n === 'naturelle') direNaturelle();
      else if (n === 'ecoute') ecouter();
      else if (n === 'pad') surPad();
      else if (n === 'garder') garder();
      else if (n === 'oublier') oublier();
    },
    label(r) {
      const n = r.arg, a = r.arg2;
      if (n === 'lettre') return 'TEXTE-PAROLE · LETTRE ' + String.fromCharCode(+a | 0);
      if (n === 'piste') return 'TEXTE-PAROLE · PISTE T' + ((+a | 0) + 1);
      if (n === 'onglet') return 'TEXTE-PAROLE · ' + (a === 'regl' ? 'RÉGLAGES' : 'TEXTE');
      if (n === 'voix') return 'TEXTE-PAROLE · VOIX ' + decodeURIComponent(a || '');
      if (n === 'langue') return 'TEXTE-PAROLE · LANGUE ' + (NV[Math.max(0, Math.min(3, +a | 0))] || 'FR');
      return 'TEXTE-PAROLE · ' + ({ espace: 'ESPACE', retour: 'EFFACER UNE LETTRE', vider: 'TOUT EFFACER', choisir: 'CHOISIR UNE VOIX',
        naturelle: 'VOIX NATURELLE DU SYSTÈME', ecoute: 'ÉCOUTER', pad: 'ENREGISTRER SUR LE PAD', garder: 'GARDER LA VOIX', oublier: 'SUPPRIMER LA VOIX' }[n] || n);
    }
  });

  // ---------- la vue : actions en haut, puis onglets TEXTE (saisie + AZERTY) et RÉGLAGES ----------
  function vue(o) {
    host = o || null;
    const inline = !!(o && o.inlineVoix);
    const sansPiste = !!(o && o.sansPiste);
    const { h } = UI;
    const lab = (s) => h('span', { class: 'fre-lab' }, s);
    const actions = KIT.boutons([
      { n: '▶ ÉCOUTER', id: 'parole:ecoute', tap: () => CTRL.fire('parole:ecoute') },
      { n: '● ENREGISTRER SUR LE PAD', aria: 'LA PHRASE DEVIENT L’ÉCHANTILLON DU PAD CHOISI', id: 'parole:pad', tap: () => surPad(o) },
      { n: '▶ NATURELLE', aria: 'DIRE LA PHRASE AVEC UNE VOIX NATURELLE DU SYSTÈME (COMME À L’ACCUEIL)', id: 'parole:naturelle', tap: () => CTRL.fire('parole:naturelle') }], { cls: 'fre-actions' });
    const voixAct = KIT.boutons([{ n: 'GARDER', aria: 'GARDER LA VOIX (RÉGLAGES ET TEXTE)', id: 'parole:garder', tap: () => CTRL.fire('parole:garder') },
      { n: 'SUPPR.', aria: 'SUPPRIMER LA VOIX À SOI CHOISIE', id: 'parole:oublier', tap: () => CTRL.fire('parole:oublier') }]);
    const etat = h('div', { class: 'fre-etat' });
    const pistes = KIT.puces([4, 5, 6, 7].map((i) => ({ n: 'T' + (i + 1), v: i, id: 'parole:piste:' + i })), () => B().piste, (v) => CTRL.fire('parole:piste:' + v));
    const voixNom = h('span', { class: 'par-voix-nom' });
    const choix = KIT.boutons([{ n: 'VOIX ▸', aria: 'CHOISIR PARMI TOUTES LES VOIX', id: 'parole:choisir', tap: () => CTRL.fire('parole:choisir') }]);
    const langP = KIT.puces([
      { n: 'FR', v: 0, id: 'parole:langue:0' }, { n: 'EN US', v: 1, id: 'parole:langue:1' },
      { n: 'ES', v: 2, id: 'parole:langue:2' }, { n: 'JA', v: 3, id: 'parole:langue:3' }
    ], lang, (v) => CTRL.fire('parole:langue:' + v));
    const onglets = KIT.puces([['texte', 'TEXTE'], ['regl', 'RÉGLAGES']].map(([v, n]) => ({ n, v, id: 'parole:onglet:' + v })), () => (B().onglet === 'regl' ? 'regl' : 'texte'), (v) => CTRL.fire('parole:onglet:' + v), { cls: 'fre-onglets' });
    const inp = h('input', { class: 'par-txt', type: 'text', maxlength: 120, placeholder: 'TAPEZ LA PHRASE', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', inputmode: 'text', enterkeyhint: 'done' });
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    if (!(o && o.sons)) setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-parole', e); } }, 120);
    inp.addEventListener('input', () => ecrire(inp.value));
    inp.addEventListener('change', () => { TB.commit(); TB.save(); });
    // clavier AZERTY de l'écran : il écrit seulement
    const az = h('div', { class: 'par-az' });
    for (const r of RANGS) az.append(KIT.boutons([...r].map((ch) => ({ n: ch, id: 'parole:lettre:' + ch.charCodeAt(0), tap: () => CTRL.fire('parole:lettre:' + ch.charCodeAt(0)) })), { cls: 'par-rang' }).el);
    az.append(KIT.boutons([{ n: 'ESPACE', id: 'parole:espace', tap: () => CTRL.fire('parole:espace') }, { n: '⌫', aria: 'EFFACER UNE LETTRE', id: 'parole:retour', tap: () => CTRL.fire('parole:retour') },
      { n: 'TOUT EFFACER', id: 'parole:vider', tap: () => CTRL.fire('parole:vider') }], { cls: 'par-rang' }).el);
    const lignes = REGL.map(([k, n]) => KIT.ligne(() => (estTts() ? 'p:' + B().piste + ':' + k : null), n));
    const aideTxt = h('div', { class: 'fre-aide' }),
      pTexte = h('div', { class: 'fre-p' }, inp, aideTxt, o && o.az ? az : null),
      pRegl = h('div', { class: 'fre-p par-regl' }, ...lignes.map((l) => l.el));
    const pVoix = inline ? h('div', { class: 'par-voix-inline' }) : null;
    const corps = inline ? h('div', { class: 'par-cols' }, pVoix, h('div', { class: 'par-work' }, pTexte, pRegl)) : null;
    const el = h('div', { class: 'ech-v ech-v8 par fre' + (o && o.sons ? ' tts-sons-vue' : '') }, actions.el, etat,
      sansPiste ? null : h('div', { class: 'fre-l' }, lab('PISTE'), pistes.el),
      h('div', { class: 'fre-l' }, lab('VOIX'), voixNom, langP.el, inline ? null : choix.el, voixAct.el), onglets.el,
      corps, inline ? null : pTexte, inline ? null : pRegl);
    const nomVoix = () => {
      if (B().natActif) return (B().natVoix || 'NATURELLE') + ' · ' + langNom() + ' · NATURELLE';
      const nom = B().voix || kv().preset || 'PAROLE';
      return nom + ' · ' + langNom();
    };
    let sig = '', inlineSig = '', sysSig = '', tSys = 0;
    return {
      el,
      sync() {
        const i = B().piste, p = padCourant(host), regl = B().onglet === 'regl';
        const cible = o && o.padCible ? o.padCible() : null;
        if (sig !== String(regl)) { sig = String(regl); KIT.cls(pTexte, 'cache', regl); KIT.cls(pRegl, 'cache', !regl); }
        KIT.txt(etat, (estTts() ? 'T' + (i + 1) + ' PARLE' : 'T' + (i + 1) + ' : ' + TB.NAMES[i] + ' (PASSERA EN TEXT TO SPEECH)')
          + (cible ? ' · PAD CIBLE ' + cible.nom + ' · ENREGISTRER SUR LE PAD FIGE LA PHRASE DANS CE PAD'
            : p ? ' · PAD DEMANDÉ À L’ENREGISTREMENT (' + p.nom + ' PAR DÉFAUT)' : ' · PAD DEMANDÉ À L’ENREGISTREMENT'));
        KIT.txt(voixNom, nomVoix());
        KIT.txt(aideTxt, (o && o.az ? 'CLAVIER DE L’ÉCRAN · LE CLAVIER DU SYSTÈME MARCHE AUSSI' : 'CLAVIER DU SYSTÈME · TOUCHEZ LE CHAMP POUR TAPER')
          + (lang() === 3 ? ' · JAPONAIS : RŌMAJI ET KANA (KANJI → VOIX NATURELLE)' : lang() === 2 ? ' · ESPAGNOL : Á É Í Ó Ú Ñ' : ''));
        // le champ suit toujours le texte de la piste, y compris quand on tape avec le clavier AZERTY de l'écran
        if (inp.value !== texte()) inp.value = texte();
        pistes.sync(); choix.sync(); langP.sync(); actions.sync(); voixAct.sync(); onglets.sync(); for (const l of lignes) l.sync();
        if (inline) {
          const now = Date.now();
          if (now - tSys > 1000) { tSys = now; sysSig = sysDispo() ? sysVoix().map((v) => String(v.name)).join('|') : ''; }
          const s = [B().piste, lang(), B().voix || kv().preset || '', B().natActif ? 'N' : 'M', B().natVoix || '',
            Object.keys(mesVoix()).join(','), sysSig, NAT.sig].join('|');
          if (s !== inlineSig) { inlineSig = s; pVoix.textContent = ''; pVoix.append(listeVoix({ compact: true })); }
        }
      },
      exit() { if (document.activeElement === inp) inp.blur(); }
    };
  }

  // ---------- panneau SONS de l'ÉDITION : la vue TTS (image 1) + la matrice des pads figés ----------
  // À gauche la matrice des 4 banques × 16 pads (comme le mode ÉCHANTILLONS), à droite la vue TTS complète.
  // Toucher un pad plein rappelle sa phrase, sa langue et sa voix ; « ENREGISTRER SUR LE PAD » fige la
  // phrase courante dans le pad choisi. Chaque pad garde donc son mot, dans sa langue et sa voix.
  function panneauSons(i, o = {}) {
    const { h } = UI;
    natDetecter();
    reglerPiste(i);
    const lp = dernierPad();
    const st = { banque: lp.banque, k: lp.k, B: null };
    const banksOf = () => (typeof PADS !== 'undefined' && PADS && PADS.ttsBanks) ? PADS.ttsBanks : [];
    const nomPad = () => PAD_BK[st.banque] + (st.k + 1);
    const root = h('div', { class: 'tts-sons' });
    const colPads = h('div', { class: 'tts-sons-pads' });
    const colEdit = h('div', { class: 'tts-sons-editor' });
    const bankRow = h('div', { class: 'tts-sons-bank' });
    const grid = h('div', { class: 'tts-pads' });
    const info = h('div', { class: 'tts-pad-info' });
    colPads.append(h('div', { class: 'pop-s' }, 'MOTS · PHRASES FIGÉES'), bankRow, grid, info);
    root.append(colPads, colEdit);

    // hôte de la vue : l'enregistrement vise le pad choisi tant que le panneau SONS est ouvert
    const opts = {
      inlineVoix: true, az: true, sansPiste: true, sons: true,
      pad: () => (st.B ? { B: st.B, k: st.k, nom: nomPad() } : { B: 0, k: 0, nom: 'A1' }),
      padCible: () => {
        const box = root.closest && root.closest('.ed-sons');
        return (box && box.classList.contains('on') && st.B && st.B.zones) ? { B: st.B, k: st.k, banque: st.banque, nom: nomPad() } : null;
      },
      apres: () => draw(),
      reouvrir: o.reopen
    };
    const pv = vue(opts);
    pv.el.classList.add('on');
    colEdit.append(pv.el);

    function dessiner() {
      bankRow.textContent = '';
      bankRow.append(UI.seg([0, 1, 2, 3].map((b) => ({ n: 'MOTS ' + PAD_BK[b], v: b })), st.banque, (v) => {
        st.banque = v; const bb = banksOf(); st.B = bb[v] || null; draw();
      }));
      grid.textContent = '';
      const Bk = st.B;
      if (!Bk) { grid.append(h('div', { class: 'tts-pad-vide' }, 'MOTS EN CHARGEMENT…')); info.textContent = ''; return; }
      const zs = Bk.zones || [];
      for (let k = 0; k < 16; k++) {
        const z = zs[k], m = z && z.tts, full = z && (z.smp | 0) >= 0;
        const b = h('button', { class: 'pd-pad tts-pad' + (full ? ' full' : '') + (k === st.k ? ' sel' : ''), 'aria-label': 'Mot ' + PAD_BK[st.banque] + (k + 1) });
        b.style.setProperty('--c', PAD_COL[k >> 1] || '#F28C28');
        b.append(h('b', {}, String(k + 1)), h('span', {}, full ? (m && m.t ? String(m.t) : z.n) : ''));
        if (m) b.append(h('i', { class: 'tts-lang' }, NV[Number(m.l) | 0] || 'FR'));
        UI.press(b, { tap: () => choisir(k) });
        grid.append(b);
      }
      const z = zs[st.k], m = z && z.tts, full = z && (z.smp | 0) >= 0;
      info.textContent = '';
      info.append(h('span', { class: 'pop-s' }, 'PAD ' + nomPad()),
        h('span', { class: 'tts-pad-word' }, full ? (m && m.t ? m.t : z.n) : 'VIDE'));
      if (m) info.append(h('span', { class: 'pop-m' }, (m.v || 'VOIX') + ' · ' + (NV[Number(m.l) | 0] || 'FR')));
      const b0 = B(); b0.padBanque = st.banque; b0.padK = st.k;
    }
    const draw = () => { try { dessiner(); } catch (e) { console.warn('MATRICE TTS', e); } };
    function choisir(k) {
      st.k = Math.max(0, Math.min(15, k | 0));
      const b0 = B(); b0.padBanque = st.banque; b0.padK = st.k;
      const z = st.B && st.B.zones && st.B.zones[st.k];
      if (z && z.tts) {
        if (chargerPad(st.B, st.k)) UI.toast('PAD ' + nomPad() + ' CHARGÉ · « ' + String(z.tts.t || '').slice(0, 22) + ' » · ' + (NV[Number(z.tts.l) | 0] || 'FR'));
      }
      if (z && (z.smp | 0) >= 0) jouerPad(st.B, st.k).catch(() => {});
      draw();
      try { pv.sync(); } catch (e) { /* rien */ }
    }
    const bb0 = banksOf(); st.B = bb0[st.banque] || bb0.find(Boolean) || null;
    draw();
    try {
      if (typeof PADS !== 'undefined' && PADS && PADS.ensureTts) {
        PADS.ensureTts().then(() => {
          const banks = banksOf(); st.B = banks[st.banque] || banks.find(Boolean) || null;
          draw();
        }).catch(() => {});
      }
    } catch (e) { /* rien */ }
    // la boucle s'arrête quand le panneau est reconstruit (élément retiré du DOM)
    const boucle = () => {
      if (!pv.el.isConnected) return;
      try { pv.sync(); if (o.titre) KIT.txt(o.titre, CTRL.presetName(i)); } catch (e) { /* rien */ }
      requestAnimationFrame(boucle);
    };
    requestAnimationFrame(boucle);
    return root;
  }

  // ---------- l'écran TTS en menu plein écran (bouton TTS du CLAVIER ou du boîtier) ----------
  // La vue est entretenue par une boucle de sync tant que le menu est ouvert : sans elle, le nom de la voix,
  // la langue active et la piste ne se mettaient pas à jour après un choix. La liste des voix referme ce menu
  // puis le rouvre (onClose de UI.pop) pour ne pas perdre le contexte.
  function ouvrirPopup(anchor) {
    function ouvrir() {
      let m = null;   // propre à cette ouverture : les anciennes boucles voient leur propre élément et s'arrêtent
      UI.pop(anchor, (p) => {
        p.append(UI.h('div', { class: 'pop-t tts-titre' }, 'TEXTE-PAROLE · TTS'));
        m = vue({ pad: () => ({ B: 0, k: 0, nom: 'A1' }), fixe: true, az: true, inlineVoix: true, reouvrir: ouvrir });
        m.el.classList.add('on'); p.append(m.el); if (m.sync) m.sync();
        const boucle = () => { if (!m.el.isConnected) return; m.sync(); requestAnimationFrame(boucle); };
        requestAnimationFrame(boucle);
        setTimeout(() => {
          const q = p.querySelector('.par-txt'); if (!q) return;
          try {
            // au doigt, le clavier AZERTY de l'écran suffit : ne pas ouvrir le clavier système par-dessus
            if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) q.focus({ preventScroll: true }); else q.blur();
          } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-parole', e); }
        }, 150);
      }, { cls: 'tts-pop' });
    }
    ouvrir();
  }

  return { vue, pop: ouvrirPopup, panneauSons, reglerPiste, metaDePiste };
})();
