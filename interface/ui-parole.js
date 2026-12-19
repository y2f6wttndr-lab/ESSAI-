/* TAMBOUR·5 — interface : TEXTE-PAROLE (vue 8 du SAMPLER). Module à part, accueilli par le sampler.
 * Une piste T5 à T8 dit le texte tapé (moteur module-tts.js, Text to speech). On écrit au clavier AZERTY de l'écran (il sert
 * seulement à écrire : il ne joue aucune note et n'enregistre rien ; le clavier de l'iPad marche aussi), on choisit une voix
 * (toutes celles du moteur TTS, groupées FRANÇAIS / EN US / ESPAGNOL / JAPONAIS, ou une voix à soi),
 * une langue FR, EN US, ES ou JA, puis :
 *   ▶ ÉCOUTER        la piste dit la phrase (voix du moteur, réglable, jouable et enregistrable)
 *   ● ENREGISTRER SUR LE PAD   la phrase rendue devient l'échantillon du sampler : le pad qui la reçoit est DEMANDÉ à chaque
 *                                enregistrement (banque A à D, 16 pads), puis elle se joue au clavier ou aux pads
 *   ▶ NATURELLE      la phrase est dite par une voix du SYSTÈME (la même famille que la voix de la page d'accueil) : c'est une
 *                    écoute confortable, hors piste — elle ne se joue pas au séquenceur et ne s'enregistre pas sur un pad.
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
    B().voix = nom; TB.commit(); TB.save();
  }
  // FR / EN US / ES / JA : la même phrase, et si la voix a un jumeau dans l'autre langue, on garde le personnage
  function langue(v) {
    if (!assurer()) return; const i = B().piste, l = Math.max(0, Math.min(3, +v | 0));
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
      const liste = sysVoix(), v = liste.find((x) => x.name === B().natVoix) || liste[0];
      if (v) { u.voice = v; B().natVoix = v.name; }
      S.speak(u);
      UI.toast('VOIX NATURELLE · ' + String((v && v.name) || 'SYSTÈME').toUpperCase());
    } catch (e) { UI.toast('VOIX NATURELLE IMPOSSIBLE'); }
  }
  // liste réutilisable : menu des voix (voix-pop) ou panneau intégré à l'écran TTS (inline)
  function listeVoix(o = {}) {
    const { h } = UI;
    const cur = B().voix || kv().preset || '', info = presetLang(), noms = presets();
    const el = h('div', { class: 'voix-liste' });
    const groupe = (titre, liste, sys) => {
      if (!liste.length) return;
      el.append(h('div', { class: 'voix-titre' }, titre));
      const g = h('div', { class: 'voix-grille' });
      for (const x of liste) {
        const nom = sys ? String(x.name) : x;
        g.append(UI.pbtn(nom, () => {
          if (o.close && !sys) UI.closePop();
          if (sys) { B().natVoix = x.name; direNaturelle(); }
          else voix(nom);
        }, sys ? (x.name === B().natVoix ? 'on' : '') : (nom === cur ? 'on' : '')));
      }
      el.append(g);
    };
    const titres = ['FRANÇAIS', 'EN US', 'ESPAGNOL', 'JAPONAIS'];
    for (let l = 0; l < 4; l++) groupe('VOIX DU MOTEUR · ' + titres[l], noms.filter((n) => (info[n] || 0) === l), false);
    groupe('VOIX À VOUS', Object.keys(mesVoix()), false);
    if (sysDispo()) {
      el.append(h('div', { class: 'voix-titre' }, 'VOIX NATURELLES · SYSTÈME · ' + langNom()));
      if (!o.compact) el.append(h('div', { class: 'voix-aide' }, 'LA MÊME FAMILLE QUE LA VOIX DE L’ACCUEIL. TOUCHEZ UNE VOIX POUR ENTENDRE LA PHRASE : ELLE S’ÉCOUTE, ELLE NE SE JOUE PAS SUR LA PISTE.'));
      const sv = sysVoix();
      if (!sv.length) el.append(h('div', { class: 'voix-aide' }, 'AUCUNE VOIX ' + ['FRANÇAISE', 'ANGLAISE', 'ESPAGNOLE', 'JAPONAISE'][lang()] + ' INSTALLÉE POUR LE MOMENT.'));
      const g = h('div', { class: 'voix-grille' });
      for (const v of sv) g.append(UI.pbtn(String(v.name), () => { B().natVoix = v.name; direNaturelle(); }, v.name === B().natVoix ? 'on' : ''));
      el.append(g);
    }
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
    return Math.max(0.6, Math.min(10, 0.35 + nv * (0.09 + d * 0.34) + nc * 0.055 + (lang() ? 0.12 : 0)));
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
    if (b.padBanque != null && typeof PADS !== 'undefined' && PADS.banks && PADS.banks[b.padBanque]) {
      const k = Math.max(0, Math.min(15, b.padK | 0));
      return { nom: 'ABCD'[b.padBanque] + (k + 1) };
    }
    return null;
  }
  // SUR QUEL PAD ? : demande le pad à chaque enregistrement (4 banques × 16 pads, banque A à D)
  async function choisirPad() {
    if (typeof PADS === 'undefined' || !PADS || !PADS.ensure) return null;
    try { await PADS.ensure(); } catch (e) { return null; }
    const banks = (PADS.banks || []).slice(0, 4);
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
        p.append(h('div', { class: 'pop-t' }, 'SUR QUEL PAD ?'),
          h('div', { class: 'pop-v' }, 'LA PHRASE DEVIENDRA L’ÉCHANTILLON DU PAD CHOISI.'), bankRow, grid);
        draw();
      }, { cls: 'tts-pop padpick-pop', onClose: () => { if (!done) { done = true; if (hote && hote.reouvrir) hote.reouvrir(); resolve(null); } } });
    });
  }
  async function surPad() {
    if (!assurer()) return;
    const hote = host;
    const p = await choisirPad(); if (!p) return;
    const b = B(); b.padBanque = p.banque; b.padK = p.k;   // dernier pad choisi : proposé à la prochaine demande
    try {
      // le pad reçoit la voix SÉLECTIONNÉE : si la piste ne porte pas le preset choisi, on le réapplique avant le rendu
      if (b.voix && presets().includes(b.voix) && kv().preset !== b.voix) appliquerVoix(b.voix);
      await TB.init(); const i = B().piste, sr = Math.max(22050, TB.ctx.sampleRate);
      const o = await TB.preview(i, { sec: Math.min(14, dureePhrase() / 0.62 + 0.3), sr });   // la note du rendu tient 62 % de la durée
      const d = o && (o.d || o.data || o); if (!d || !d.length) throw new Error('rendu vide');
      const nom = (texte().trim().toUpperCase().slice(0, 20) || 'PHRASE T' + (i + 1));
      await SMP.padSet(p.B, p.k, trim({ ch: [Float32Array.from(d)], sr: o.sr || sr }), nom);
      if (hote && hote.apres) hote.apres();
      UI.toast('PAD ' + p.nom + ' ← « ' + nom + ' » · JOUEZ-LE AUX PADS OU AU CLAVIER');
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
      else if (n === 'piste') { B().piste = Math.max(4, Math.min(7, +a | 0)); B().voix = ''; }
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
    const { h } = UI;
    const lab = (s) => h('span', { class: 'fre-lab' }, s);
    const actions = KIT.boutons([
      { n: '▶ ÉCOUTER', id: 'parole:ecoute', tap: () => CTRL.fire('parole:ecoute') },
      { n: '● ENREGISTRER SUR LE PAD', aria: 'LA PHRASE DEVIENT L’ÉCHANTILLON DU PAD CHOISI', id: 'parole:pad', tap: () => CTRL.fire('parole:pad') },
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
    setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { if (globalThis.journal && globalThis.journal.avertir) globalThis.journal.avertir('ui-parole', e); } }, 120);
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
    const el = h('div', { class: 'ech-v ech-v8 par fre' }, actions.el, etat,
      h('div', { class: 'fre-l' }, lab('PISTE'), pistes.el),
      h('div', { class: 'fre-l' }, lab('VOIX'), voixNom, langP.el, inline ? null : choix.el, voixAct.el), onglets.el,
      corps, inline ? null : pTexte, inline ? null : pRegl);
    const nomVoix = () => {
      const nom = B().voix || kv().preset || 'PAROLE';
      return nom + ' · ' + langNom();
    };
    let sig = '', inlineSig = '', sysSig = '', tSys = 0;
    return {
      el,
      sync() {
        const i = B().piste, p = padCourant(host), regl = B().onglet === 'regl';
        if (sig !== String(regl)) { sig = String(regl); KIT.cls(pTexte, 'cache', regl); KIT.cls(pRegl, 'cache', !regl); }
        KIT.txt(etat, (estTts() ? 'T' + (i + 1) + ' PARLE' : 'T' + (i + 1) + ' : ' + TB.NAMES[i] + ' (PASSERA EN TEXT TO SPEECH)')
          + (p ? ' · PAD DEMANDÉ À L’ENREGISTREMENT (' + p.nom + ' PAR DÉFAUT)' : ' · PAD DEMANDÉ À L’ENREGISTREMENT'));
        KIT.txt(voixNom, nomVoix());
        KIT.txt(aideTxt, (o && o.az ? 'CLAVIER DE L’ÉCRAN · LE CLAVIER DU SYSTÈME MARCHE AUSSI' : 'CLAVIER DU SYSTÈME · TOUCHEZ LE CHAMP POUR TAPER')
          + (lang() === 3 ? ' · JAPONAIS : RŌMAJI (KANJI/KANA → VOIX NATURELLE)' : lang() === 2 ? ' · ESPAGNOL : Á É Í Ó Ú Ñ' : ''));
        // le champ suit toujours le texte de la piste, y compris quand on tape avec le clavier AZERTY de l'écran
        if (inp.value !== texte()) inp.value = texte();
        pistes.sync(); choix.sync(); langP.sync(); actions.sync(); voixAct.sync(); onglets.sync(); for (const l of lignes) l.sync();
        if (inline) {
          const now = Date.now();
          if (now - tSys > 1000) { tSys = now; sysSig = sysDispo() ? sysVoix().map((v) => String(v.name)).join('|') : ''; }
          const s = [B().piste, lang(), B().voix || kv().preset || '', B().natVoix || '', Object.keys(mesVoix()).join(','), sysSig].join('|');
          if (s !== inlineSig) { inlineSig = s; pVoix.textContent = ''; pVoix.append(listeVoix({ compact: true })); }
        }
      },
      exit() { if (document.activeElement === inp) inp.blur(); }
    };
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

  return { vue, pop: ouvrirPopup };
})();
