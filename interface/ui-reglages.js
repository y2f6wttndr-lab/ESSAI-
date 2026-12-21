/* TAMBOUR·5 — interface : écran RÉGLAGES (rôle, apparence, synchro, audio, MIDI, affectations, pages SMC, mémoire, manettes, EMP-16, développeur, aide) — page ■8
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const REG = (() => {
  'use strict';
  const { h, key, press, drag, pop, pbtn, seg, toast, clamp } = UI;
  const SECTIONS = [['role', 'RÔLE'], ['skin', 'APPARENCE'], ['sync', 'SYNCHRO'], ['audio', 'AUDIO'], ['midi', 'MIDI'], ['learn', 'AFFECTATIONS'], ['pages', 'PAGES SMC'], ['mapping', 'MAPPING'], ['memoire', 'MÉMOIRE'], ['manettes', 'MANETTES'], ['emp16', 'EMP-16'], ['dev', 'DÉVELOPPEUR'], ['aide', 'AIDE']];
  let body = null, live = [], cur = null, rev = -1, adv = false;
  const keys = {};

  const line = (label, ...ctl) => h('div', { class: 'rl' }, h('span', { class: 'rk' }, label), h('div', { class: 'rv' }, ...ctl));
  // [VEILLE] écran gardé allumé tant que l'app est ouverte (oui par défaut) : la veille de l'iPad arrête le jeu
  const veille = (on) => { try { const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif; if (P && P.veille) P.veille({ bloquee: !!on }); } catch (e) { /* app sans module natif */ } };
  setTimeout(() => veille(ST.veille !== false), 1500);   // après le chargement des réglages gardés (UI.boot)
  // [FAÇADE] couleur de la tôle crème du skin photo : la classe n'est posée que si une couleur est choisie,
  // pour ne pas toucher aux skins NUIT / PLAT / CYBER / FACEPLATE (photo.css).
  const facade = (c) => {
    const R = document.documentElement;
    if (c) { R.style.setProperty('--facade', c); R.classList.add('facade-teinte'); }
    else { R.style.removeProperty('--facade'); R.classList.remove('facade-teinte'); }
  };
  setTimeout(() => facade(ST.facade), 1500);   // après le chargement des réglages gardés
  // [SURFACES] les affectations d'un appareil, en fichier : TAMBOUR/SURFACES/<nom>.json sur iPad (dossier visible dans Fichiers),
  // téléchargement sur PC. Importer pose les affectations du fichier sur l'appareil choisi (celles des mêmes gestes sont remplacées).
  const surfaceNom = (D) => String(D.name || 'SURFACE').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'SURFACE';
  async function exporterSurface(D) {
    const maps = MIDI.exportMaps().filter((m) => m.port === D.key).map((m) => { const o = Object.assign({}, m); delete o.port; return o; });
    if (!maps.length) { toast('AUCUNE AFFECTATION SUR ' + D.name + ' : APPRENEZ D’ABORD DES GESTES (LEARN)'); return; }
    const txt = JSON.stringify({ format: 'tambour5-surface', version: 1, nom: D.name, appareil: D.key, port: D.port, date: new Date().toISOString(), maps }, null, 1);
    const nom = surfaceNom(D) + '.json', FS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (FS) {
      try { await FS.writeFile({ path: 'TAMBOUR/SURFACES/' + nom, data: txt, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true }); toast('SURFACE ENREGISTRÉE : TAMBOUR/SURFACES/' + nom); }
      catch (e) { toast('FICHIER IMPOSSIBLE : ' + String(e.message || e).toUpperCase()); }
      return;
    }
    const a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'application/json' })), download: nom }); document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('SURFACE TÉLÉCHARGÉE : ' + nom);
  }
  function importerSurface(D) {
    const f = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
    f.addEventListener('change', async () => {
      const x = f.files && f.files[0]; f.remove(); if (!x) return;
      let s = null; try { s = JSON.parse(await x.text()); } catch (e) { s = null; }
      if (!s || s.format !== 'tambour5-surface' || !Array.isArray(s.maps)) { toast('CE FICHIER N’EST PAS UNE SURFACE TAMBOUR·5'); return; }
      const neuves = s.maps.filter((m) => m && m.type && m.target).map((m) => Object.assign({}, m, { port: D.key }));
      const meme = (a, b) => a.type === b.type && a.ch === b.ch && a.num === b.num && (a.page || null) === (b.page || null);
      const reste = MIDI.exportMaps().filter((m) => !(m.port === D.key && neuves.some((n) => meme(n, m))));
      MIDI.importMaps(reste.concat(neuves)); CTRL.saveSoon();
      toast(neuves.length + ' AFFECTATIONS DE « ' + String(s.nom || x.name).toUpperCase() + ' » POSÉES SUR ' + D.name);
    });
    document.body.append(f); f.click();
  }
  const btn = (label, fn, cls) => { const b = h('button', { class: 'rbtn ' + (cls || '') }, label); press(b, { tap: fn }); return b; };
  function slider(id, w = 320) {
    const fill = h('i'), val = h('span', { class: 'sv' }), bar = h('div', { class: 'hs', style: 'width:' + w + 'px', role: 'slider', 'aria-label': CTRL.label(id) }, fill);
    drag(bar, () => id, { axis: 'x', range: w });
    let last = '';
    live.push(() => { const x = CTRL.get01(id), t = CTRL.text(id); if (x + t === last) return; last = x + t; fill.style.width = (x * 100).toFixed(1) + '%'; val.textContent = t; });
    return h('span', { class: 'hsw' }, bar, val);
  }
  function stepper(get, set, fmt, lo, hi) {
    const v = h('span', { class: 'stv' });
    const upd = () => { v.textContent = fmt(get()); };
    const b1 = btn('−', () => { set(clamp(get() - 1, lo, hi)); upd(); }), b2 = btn('+', () => { set(clamp(get() + 1, lo, hi)); upd(); });
    upd(); return h('span', { class: 'stp' }, b1, v, b2);
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function pickFile(accept, fn) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
    i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => fn(String(r.result)); r.readAsText(f); };
    i.click();
  }
  const saveMidi = () => { TB.save(); };

  // ---------- sections ----------
  const R = {
    // [RÔLES] le rôle de cet iPad ; un rôle perso se règle ici (pages, boutons, écran de départ, ÉCO)
    role() {
      const out = [];
      const list = h('div', { class: 'rl' }); ROLE.list().forEach((r) => list.append(btn(r.n + (r.remote ? ' · SANS SON' : ''), () => { ROLE.apply(r.id); open('role'); }, ROLE.cur() === r.id ? 'on' : '')));
      const Rcur = ROLE.get(ROLE.cur());
      out.push(line('RÔLE', list),
        h('p', { class: 'rpara' }, Rcur.d + ' Ce choix est retenu par cet appareil et repris au démarrage. Appui long sur le BPM : changer de rôle de partout.'),
        h('p', { class: 'rpara' }, 'LES RÔLES MARQUÉS « SANS SON » (TÉLÉCOMMANDE, TÉLÉCOMMANDE iPAD MINI) N’ONT AUCUN MOTEUR AUDIO : CET iPAD NE JOUE RIEN, IL PILOTE UN AUTRE TAMBOUR. POUR REJOUER ICI, PRENEZ BOÎTE À RYTHMES (OU 4 PISTES), PUIS RÉGLAGES › MIDI › PILOTER PAR = PERSONNE (JOUER ICI).'),
        ...(Rcur.remote ? [line('REVENIR', btn('REVENIR AU JEU LOCAL', () => {
          ST.netMode = false; ST.netOut = ''; NET.setTarget(''); NET.setMode(false); CTRL.saveSoon();
          const p = MODULES.propose(); ROLE.apply(p && p !== 'mini' ? p : 'rythme'); open('role');
          toast('JEU LOCAL : LE MPK ET LE CLAVIER DE L’APP JOUENT LA PISTE SÉLECTIONNÉE');
        }, 'warn'), h('span', { class: 'rnote' }, 'QUITTE LA TÉLÉCOMMANDE ET RALLUME LE SON'))] : []));
      // [MODULES] niveau de cet iPad (modules.js) : il propose un rôle, il n'en interdit aucun
      { const nv = MODULES.niveau(), ch = MODULES.choisi(), M = MODULES.mesure(), P = MODULES.get(MODULES.propose());
        const ou = ch ? 'choisi' : M && M.n ? 'mesuré : rendu ×' + String(M.f).replace('.', ',') + ' plus vite que le temps réel'
          : M && M.e ? 'estimé : la mesure a échoué sur cet appareil' : 'estimé par les cœurs, mesure non faite';
        out.push(line('NIVEAU', seg([{ n: 'AUTO (' + nv + ')', v: '' }, { n: MODULES.NOMS.A, v: 'A' }, { n: MODULES.NOMS.B, v: 'B' }, { n: MODULES.NOMS.C, v: 'C' }], ch || '', (v) => { MODULES.setNiveau(v); open('role'); }),
          P && ROLE.cur() !== P.id ? btn('PRENDRE LE RÔLE PROPOSÉ : ' + P.n, () => { ROLE.apply(P.id); open('role'); }) : null),
        h('p', { class: 'rpara' }, 'Niveau ' + MODULES.NOMS[nv] + ' (' + ou + '). Rôles prévus pour ce niveau : ' + MODULES.pour(nv).map((m) => m.n).join(', ') + '.'),
        line('MESURE', btn(TB.ctx ? 'REMESURER AU PROCHAIN LANCEMENT' : 'MESURER CET iPAD', async () => {
          if (TB.ctx) { MODULES.setMesure('', 0, 0); toast('MESURE EFFACÉE : ELLE SE REFERA AU PROCHAIN LANCEMENT, AVANT LE SON'); }
          else { toast('MESURE EN COURS · TROIS SECONDES DE MUSIQUE, SANS SON'); const r = await MODULES.mesurer(); toast(r ? 'NIVEAU ' + MODULES.NOMS[r.n] + ' · ×' + String(r.f.toFixed(1)).replace('.', ',') : 'MESURE IMPOSSIBLE ICI'); }
          open('role');
        }), h('span', { class: 'rnote' }, 'rendu silencieux de trois secondes ; sans choix, la mesure remplace l’estimation'))); }
      const nm = h('input', { class: 'mem-in', type: 'text', maxlength: '28', value: ROLE.get(ROLE.cur()).n + ' (COPIE)', 'aria-label': 'Nom du rôle copié' });
      nm.addEventListener('keydown', (e) => e.stopPropagation());
      out.push(line('COPIER', nm, btn('COPIER CE RÔLE', () => { const C = ROLE.copy(ROLE.cur(), nm.value); ROLE.apply(C.id); open('role'); })));
      const R0 = ROLE.get(ROLE.cur());
      if (ROLE.isMine(R0.id)) {
        const PN = { mix: 'MIXEUR', edit: 'ÉDITION', clav: 'CLAVIER', fx: 'EFFETS', morph: 'MORPHING', reg: 'RÉGLAGES' };
        const pg = h('div', { class: 'rl' }); ROLE.ALL.forEach((id) => pg.append(btn(PN[id], () => { const on = R0.pages.includes(id); if (id === 'reg') return; ROLE.edit(R0.id, { pages: on ? R0.pages.filter((x) => x !== id) : ROLE.ALL.filter((x) => x === id || R0.pages.includes(x)) }); open('role'); }, R0.pages.includes(id) ? 'on' : '')));
        const ks = h('div', { class: 'rl' }); [['mem', 'MÉMOIRE'], ['dj', 'DJ'], ['pads', 'PADS'], ['perso', 'PERSO']].forEach(([id, n]) => ks.append(btn(n, () => { const on = R0.keys.includes(id); ROLE.edit(R0.id, { keys: on ? R0.keys.filter((x) => x !== id) : R0.keys.concat([id]) }); open('role'); }, R0.keys.includes(id) ? 'on' : '')));
        const st = seg([['mix', 'MIXEUR'], ['edit', 'ÉDITION'], ['clav', 'CLAVIER'], ['dj', 'DJ'], ['sampler', 'SAMPLER'], ['pads', 'PADS'], ['perso', 'PERSO']].map(([v, n]) => ({ n, v })), R0.start, (v) => ROLE.edit(R0.id, { start: v }));
        const eco = seg(['NON', 'OUI'], R0.eco ? 1 : 0, (v) => ROLE.edit(R0.id, { eco: v }));
        const sk = seg([{ n: '—', v: '' }].concat(SKIN.list().map((s) => ({ n: s.n, v: s.id }))), R0.skin || '', (v) => ROLE.edit(R0.id, { skin: v }));
        const ui = seg([{ n: '—', v: '' }].concat(PERSO.layouts.map((x) => ({ n: x.n, v: x.id }))), R0.ui || '', (v) => ROLE.edit(R0.id, { ui: v }));
        out.push(line('PAGES', pg), line('BOUTONS', ks), line('DÉPART', st), line('ÉCO AU DÉMARRAGE', eco, h('span', { class: 'rnote' }, 'allège l’interface et le moteur quand ce rôle démarre')), line('SKIN', sk), line('INTERFACE', ui),
          line('SUPPRIMER', btn('SUPPRIMER CE RÔLE', () => { ROLE.del(R0.id); open('role'); })));
      } else out.push(h('p', { class: 'rpara' }, 'Les rôles fournis ne se modifient pas : copiez-en un pour le régler à votre goût.'));
      return out;
    },
    // [SKINS] choix et skins perso (couleurs, image de fond) ; aperçu immédiat
    skin() {
      const out = [], S0 = SKIN.get(SKIN.cur());
      const list = h('div', { class: 'rl' }); SKIN.list().forEach((s) => list.append(btn(s.n, () => { SKIN.apply(s.id); open('skin'); }, SKIN.cur() === s.id ? 'on' : '')));
      out.push(line('SKIN', list), h('p', { class: 'rpara' }, S0.d + ' Retenu par cet appareil. Un rôle perso peut avoir son skin (RÉGLAGES › RÔLE).'));
      const nm = h('input', { class: 'mem-in', type: 'text', maxlength: '28', value: S0.n + ' (COPIE)', 'aria-label': 'Nom du skin copié' }); nm.addEventListener('keydown', (e) => e.stopPropagation());
      out.push(line('COPIER', nm, btn('COPIER CE SKIN', () => { const C = SKIN.copy(SKIN.cur(), nm.value); SKIN.apply(C.id); open('skin'); })));
      // [ENREGISTRER LE SKIN] copie complète de l'apparence en cours (skin + tout APPARENCE)
      const nmS = h('input', { class: 'mem-in', type: 'text', maxlength: '28', value: (S0.n + ' (PERSO)').slice(0, 28), 'aria-label': 'Nom du skin enregistré' }); nmS.addEventListener('keydown', (e) => e.stopPropagation());
      out.push(line('ENREGISTRER', nmS, btn('ENREGISTRER LE SKIN', () => { const C = SKIN.saveComplete(SKIN.cur(), nmS.value); SKIN.apply(C.id); toast('SKIN ENREGISTRÉ : ' + C.n); open('skin'); }),
        h('span', { class: 'rnote' }, 'copie complète : couleurs du skin, métal, façade, écran (couleur, style, fond), couleurs de l’écran 3D, couleurs RVB et disposition')));
      // [MÉTAL] quatorze apparences pour la platine, le chapeau et les touches M / S / R / ■ des tranches
      if (typeof METAL !== 'undefined') out.push(line('MÉTAL DES FADERS',
        seg(METAL.list.map((m) => ({ n: m.n, v: m.id })), METAL.cur(), (v) => { METAL.set(v); open('skin'); }),
        h('span', { class: 'rnote' }, 'platine, chapeau et touches M / S / R / ■ des tranches · gardé sur cet appareil')));
      if (SKIN.isMine(S0.id)) {
        SKIN.VARS.forEach(([v, l]) => { const c = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test((S0.vars || {})[v] || '') ? S0.vars[v] : '#888888', 'aria-label': l, class: 'sk-col' });
          c.addEventListener('input', () => SKIN.edit(S0.id, { vars: { [v]: c.value } })); out.push(line(l, c)); });
        out.push(line('BASE', seg([{ n: 'PHOTO', v: '' }, { n: 'PLAT', v: 'sk-plat' }, { n: 'CYBER', v: 'sk-cyber' }, { n: 'NUIT', v: 'sk-nuit' }], S0.base, (v) => SKIN.edit(S0.id, { base: v }))));
        out.push(line('IMAGE DE FOND', btn('CHOISIR UNE IMAGE', () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
          i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { SKIN.edit(S0.id, { img: String(r.result) }); toast('IMAGE DE FOND POSÉE'); }; r.readAsDataURL(f); }; i.click(); }),
          btn('SANS IMAGE', () => SKIN.edit(S0.id, { img: '' }))));
        out.push(line('SUPPRIMER', btn('SUPPRIMER CE SKIN', () => { SKIN.del(S0.id); open('skin'); }, 'warn')));
      } else out.push(h('p', { class: 'rpara' }, 'Les skins fournis ne se modifient pas : copiez-en un pour changer ses couleurs et poser votre image.'));
      // [ÉCRAN] apparence de la dalle et disposition (auparavant mélangées à AUDIO et à PAGES SMC)
      out.push(
        line('COULEUR DE LA FAÇADE', (() => {
          const inp = h('input', { type: 'color', class: 'rcol', value: ST.facade || '#E9DFC7', 'aria-label': 'Couleur de la façade' });
          inp.addEventListener('input', () => { ST.facade = inp.value.toUpperCase(); facade(ST.facade); CTRL.saveSoon(); });
          return inp;
        })(), btn('DÉFAUT', () => { delete ST.facade; facade(null); CTRL.saveSoon(); open('skin'); }),
          h('span', { class: 'rnote' }, 'teinte la tôle crème des skins photo (PHOTORÉALISTE et variantes) : le grain, les reflets et les ombres de l’image restent ; les skins NUIT, PLAT, CYBER et FACEPLATE gardent leur façade')),
        h('p', { class: 'rpara' }, 'ÉCRAN ET DISPOSITION'),
        line('MODE 4 PISTES', seg(['AUTO · SUIT L’iPAD', 'TOUJOURS', 'JAMAIS'], { oui: 1, non: 2 }[ST.p4mode] || 0, (v) => {
          ST.p4mode = ['auto', 'oui', 'non'][v];
          // [PORTRAIT] AUTO ou JAMAIS alors que le skin FACEPLATE PORTRAIT est posé : on quitte la façade,
          // sinon le portrait ne se lèverait pas (et la façade n'a de sens qu'en portrait)
          if (ST.p4mode !== 'oui' && typeof SKIN !== 'undefined' && SKIN.cur() === 'faceplate') { SKIN.apply('photo'); toast('SKIN FACEPLATE PORTRAIT RETIRÉ · RETOUR AU PAYSAGE'); }
          CTRL.saveSoon(); if (typeof QUATRE !== 'undefined') QUATRE.check();
        }),
          seg(['PAGE A · T1–T4', 'PAGE B · T5–T8'], ST.p4b | 0, (v) => QUATRE.banque(v)),
          h('span', { class: 'rnote' }, 'AUTO (défaut) : l’app suit l’iPAD — debout, portrait (10 grosses touches, écran carré, 4 pistes) ; tourné, la façade paysage complète. TOUJOURS garde le portrait même à plat ; JAMAIS reste en paysage. La façade du skin FACEPLATE PORTRAIT reste en portrait.')),
        line('PISTES AFFICHÉES', ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const off = !!(ST.hideT && ST.hideT[i]);
          return btn('T' + (i + 1) + ' ' + TB.NAMES[i], () => {
            const H = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => !!(ST.hideT && ST.hideT[k]));
            if (!H[i] && H.filter((x) => !x).length <= 1) { toast('AU MOINS UNE PISTE RESTE AFFICHÉE'); return; }
            H[i] = !H[i]; ST.hideT = H; CTRL.saveSoon(); open('skin');
          }, off ? '' : 'on');
        }), btn('TOUTES', () => { ST.hideT = []; CTRL.saveSoon(); open('skin'); })),
        h('div', { class: 'rl' }, h('span', { class: 'rk' }, 'COULEUR DE L’ÉCRAN'), h('div', { class: 'rv' }, ...Object.keys(CTRL.ECRANS).map((n) => btn(n, () => { CTRL.applyEcran(n); CTRL.saveSoon(); UI.kitRev++; open('skin'); }, ST.ecran === n || (!ST.ecran && n === 'AMBRE') ? 'on' : '')))),
        line('FOND DES ÉCRANS', (() => {
          const inp = h('input', { type: 'color', class: 'rcol', value: /^#[0-9a-f]{6}$/i.test(ST.fondEcran || '') ? ST.fondEcran : '#2F261C', 'aria-label': 'Couleur de fond des écrans' });
          inp.addEventListener('input', () => { ST.fondEcran = inp.value.toUpperCase(); CTRL.applyFondEcran(); CTRL.saveSoon(); });
          return inp;
        })(), btn('DÉFAUT', () => { delete ST.fondEcran; CTRL.applyFondEcran(); CTRL.saveSoon(); open('skin'); }),
          h('span', { class: 'rnote' }, 'couleur de fond commune à tous les écrans de l’interface (ÉDITION, PISTES, RÉGLAGES, CLAVIER, EFFETS, SAMPLER, BPM…) et aux 8 petits écrans des tranches · gardé sur cet appareil')),
        ...(typeof CUBECOL !== 'undefined' ? CUBECOL.panel({ line }) : []),
        line('STYLE DE L’ÉCRAN', seg(['CRT 80', 'CLASSIQUE'], ST.ecranStyle === 'classique' ? 1 : 0, (v) => { ST.ecranStyle = v ? 'classique' : 'crt80'; CRT.apply(); CTRL.saveSoon(); }),
          h('span', { class: 'rnote' }, 'CRT 80 : vieux tube sous le verre bombé de l’écran 3D, lignes de balayage, franges de couleur')),
        line('MATRICE 8×8', seg(['PETITE', 'GRANDE'], ST.grille === 'grande' ? 1 : 0, (v) => { ST.grille = v ? 'grande' : 'petite'; CTRL.saveSoon(); }),
          h('span', { class: 'rnote' }, 'la grille des 64 pas, à droite de l’écran d’édition')),
        line('FORME D’ONDE', seg(['AFFICHÉE', 'CACHÉE'], ST.onde === 'non' ? 1 : 0, (v) => { ST.onde = v ? 'non' : 'oui'; CTRL.saveSoon(); }),
          h('span', { class: 'rnote' }, 'cacher la forme d’onde et l’enveloppe libère leur place (utile sur les iPad qui ralentissent)')),
        line('COMMANDES', seg(['EN HAUT', 'EN BAS'], ST.barBas !== false ? 1 : 0, (v) => { ST.barBas = !!v; document.body.classList.toggle('barre-bas', ST.barBas); CTRL.saveSoon(); }),
          h('span', { class: 'rnote' }, 'pages, transport et tempo en bas de l’écran, comme sur le SMC-Mixer')),
        line('MODE LÉGER', seg(['NON', 'OUI'], ST.light ? 1 : 0, (v) => { ST.light = !!v; document.body.classList.toggle('leger', ST.light); CTRL.saveSoon(); }),
          h('span', { class: 'rnote' }, 'moins de lueurs et d’animations, pour les tablettes plus anciennes')),
        line('ÉCRAN ALLUMÉ', seg(['NON', 'OUI'], ST.veille === false ? 0 : 1, (v) => { ST.veille = v === 1; veille(ST.veille); CTRL.saveSoon && CTRL.saveSoon(); }), h('span', { class: 'rtxt' }, 'L’IPAD NE SE MET PAS EN VEILLE TANT QUE TAMBOUR EST OUVERT')),
        h('p', { class: 'rpara' }, 'Une piste masquée disparaît de l’écran (sa tranche, ses faders et ses boutons). Elle reste jouable et son MIDI marche toujours : seul l’affichage change. Un bouton allumé = piste affichée.')
      );
      if (typeof COLORS !== 'undefined') out.push(...COLORS.panel({ line }));
      return out;
    },
    // [LINK] Ableton Link (app iPad), MIDI réseau
    sync() {
      const st = h('span', { class: 'rtxt' });
      const ap = h('span', { class: 'rtxt' });
      const mst = h('span', { class: 'rtxt' });
      const clk = h('span', { class: 'rtxt' });
      live.push(() => {
        const s = LINK.state, n = s ? (s.peers | 0) : 0;
        st.textContent = !LINK.available ? 'INDISPONIBLE ICI (APP iPAD SEULEMENT)' : !s ? 'DÉMARRAGE…' : !s.enabled ? 'ÉTEINT' : 'ALLUMÉ';
        ap.textContent = !LINK.available ? 'APP iPAD SEULEMENT' : !s ? '—' : n === 0 ? 'AUCUN APPAREIL' : n === 1 ? '1 APPAREIL' : n + ' APPAREILS';
        if (s && s.enabled && n) ap.textContent += ' · ' + (s.tempo ? s.tempo.toFixed(2) : '—') + ' BPM · TEMPS ' + (s.phase != null ? (s.phase + 1).toFixed(1) : '—') + ' / ' + LINK.quantum + (s.startStop ? ' · LECTURE PARTAGÉE' : '');
      });
      live.push(() => {
        const o = (typeof TB !== 'undefined' && TB.sync && TB.sync.owner) || '';
        const peers = (LINK.state && LINK.state.peers) | 0;
        const t = o === 'link' ? 'LINK — ' + peers + ' APPAREIL(S)' : o === 'midi' ? 'HORLOGE MIDI'
          : (LINK.on && !peers ? 'TAMBOUR — LINK ALLUMÉ, AUCUN APPAREIL' : 'TAMBOUR — AUCUNE SYNCHRO EXTERNE');
        if (mst.textContent !== t) mst.textContent = t;
      });
      let lastC = -1, tC = 0;
      live.push(() => {
        const c = (typeof MIDI !== 'undefined' ? MIDI.clock : 0) | 0, now = performance.now();
        if (c !== lastC) { lastC = c; tC = now; }
        const t = now - tC < 1200 ? 'HORLOGE REÇUE' : 'PAS D’HORLOGE';
        if (clk.textContent !== t) clk.textContent = t;
      });
      const off = h('input', { type: 'range', min: -200, max: 200, step: 1, value: LINK.offset, class: 'pd-rg', 'aria-label': 'Décalage Link' });
      const offV = h('span', { class: 'rtxt' }, LINK.offset + ' ms');
      off.addEventListener('input', () => { LINK.setOffset(+off.value); offV.textContent = LINK.offset + ' ms'; });
      return [
        line('QUI COMMANDE LE TEMPO', mst, h('span', { class: 'rnote' }, 'automatique : LINK dès qu’un appareil rejoint la session, sinon l’HORLOGE MIDI si elle est suivie, sinon TAMBOUR — rien à choisir')),
        line('ABLETON LINK', seg(['ÉTEINT', 'ALLUMÉ'], LINK.on ? 1 : 0, async (v) => {
          if (!(await LINK.enable(!!v))) toast(LINK.err.toUpperCase() || 'LINK INDISPONIBLE');
          else { CTRL.saveSoon(); if (v) LINK.settings(); }
          open('sync');
        }), st),
        line('APPAREILS CONNECTÉS', ap),
        line('RÔLE LINK', seg([{ n: 'BIDIRECTIONNEL', v: 'bi' }, { n: 'MAÎTRE', v: 'maitre' }, { n: 'ESCLAVE', v: 'esclave' }], ST.linkRole || 'bi', (v) => { ST.linkRole = v; CTRL.saveSoon(); }),
          h('span', { class: 'rnote' }, 'MAÎTRE : cet iPad envoie et ne suit jamais · ESCLAVE : il suit et n’envoie jamais')),
        line('RÉGLAGES LINK', btn('OUVRIR (ACTIVER, LECTURE PARTAGÉE)', () => { LINK.settings().then((ok) => { if (!ok) toast('APP iPAD SEULEMENT'); }); })),
        line('HORLOGE MIDI', seg(['IGNORER', 'SUIVRE'], ST.clockIn ? 1 : 0, (v) => { ST.clockIn = v ? 2 : 0; CTRL.saveSoon(); }), clk),
        line('MESURE (QUANTUM)', seg([4, 8, 16].map((n) => ({ n: n + ' TEMPS', v: n })), LINK.quantum, (v) => LINK.setQuantum(v))),
        line('DÉCALAGE', off, offV),
        line('TEMPO', slider('bpm')),
        h('p', { class: 'rpara' }, 'Link (Wi-Fi local) partage le tempo, les temps et la mesure entre les iPad, Ableton Live, djay… La source qui commande le tempo est automatique et affichée en haut. Les sessions MIDI réseau se choisissent dans RÉGLAGES › MIDI.')
      ];
    },
    audio() {
      const st = h('span', { class: 'rtxt' });
      live.push(() => {
        const c = TB.ctx;
        const ms = (x) => Math.round((x || 0) * 1000);
        const lsort = c && typeof UI.latenceSortie === 'function' ? UI.latenceSortie() : (c && c.outputLatency) || 0;
        const lsrc = c && !(c.outputLatency > 0) && lsort > 0 ? ' (NATIF)' : '';
        st.textContent = c ? (c.state === 'running' ? 'ACTIF' : 'EN PAUSE (TOUCHEZ L’ÉCRAN)') + ' · ' + c.sampleRate + ' Hz · TAMBOUR·5 ' + ms(c.baseLatency) + ' ms + SYSTÈME ' + ms(lsort) + ' ms' + lsrc : 'NON DÉMARRÉ';
        { const L = TB.eco.load, pc = Math.round(L * 100); ld.textContent = (TB.eco.src === 'audio' ? 'RENDU AUDIO ' : 'INTERFACE ') + pc + ' %' + (L > .8 ? ' · TROP CHARGÉ : ESSAYEZ LE MODE ÉCO' : L > .5 ? ' · CHARGÉ' : ' · OK') + (TB.eco.gov > 0 ? ' · RÉGULATEUR : VOIX LIMITÉES (PALIER ' + TB.eco.gov + ')' : ''); ld.style.color = L > .8 ? '#E5484D' : L > .5 ? '#E8A33C' : ''; }
        lat.textContent = c ? 'TAMPON AUDIO : ' + ms(c.baseLatency) + ' ms · EFFETS ET COMPRESSEURS : 0 ms · SORTIE DU SYSTÈME (pilote, carte son, casque) : ' + ms(lsort) + ' ms' + lsrc + (lsrc ? ' · estimation de la page' : ', hors de portée de la page') : '';
        // [DÉMASQUAGE] les corrections en cours (les 4 plus fortes)
        if (TB.dmq) { const C = TB.dmq.coll.slice().sort((a, b) => a.db - b.db).slice(0, 4), t = !TB.dmq.actif ? 'ÉTEINT' : C.length ? C.map((x) => 'T' + (x.sub + 1) + ' ' + (x.f >= 1000 ? (x.f / 1000).toFixed(1).replace('.', ',') + ' kHz' : x.f + ' Hz') + ' ' + x.db.toFixed(1).replace('.', ',') + ' dB (sous T' + (x.dom + 1) + ')').join(' · ') : 'AUCUNE COLLISION EN CE MOMENT'; if (dmqT.textContent !== t) dmqT.textContent = t; }
        // [SAMPLER] relevés du lecteur
        if (typeof SMP !== 'undefined' && SMP.audit) { const A = SMP.audit, t = 'VOIX ' + A.voix + ' / ' + (A.cap || '—') + ' (PIC ' + A.pic + ') · VOLÉES ' + A.volees + ' · NOTES EN RETARD ' + A.retard + ' · IGNORÉES ' + A.ignorees + ' · DERNIER ENREGISTREMENT ' + A.sauve + ' ms'; if (smpT.textContent !== t) smpT.textContent = t; }
      });
      const dmqT = h('span', { class: 'rnote' }), smpT = h('span', { class: 'rtxt' });
      const QDMQ = [0, 0.35, 0.65, 1], dmqCur = () => { const C = TB.dmq.get(); if (!C.on) return 0; let k = 1; QDMQ.forEach((q, j) => { if (j && Math.abs(q - C.q) < Math.abs(QDMQ[k] - C.q)) k = j; }); return k; };
      const dmqSeg = seg(['ARRÊT', 'DOUX', 'NET', 'FORT'], dmqCur(), (v) => { TB.dmq.set(v ? { on: 1, q: QDMQ[v] } : { on: 0 }); TB.save(); });
      const lat = h('span', { class: 'rnote' }), ld = h('span', { class: 'rtxt' });
      const ecoSeg = seg(['BASSE', 'MOYENNE', 'HAUTE'], TB.qualite.idx(), (v) => { TB.qualite.set(v); TB.save(); CTRL.saveUI();
        pop(ecoSeg, (p) => { p.append(h('div', { class: 'pop-t' }, 'RELANCER LE MOTEUR AUDIO ?'), h('div', { class: 'pop-v' }, 'La qualité s’applique au démarrage du son. Le motif et les sons sont gardés.'),
          h('div', { class: 'pop-row' }, pbtn('RELANCER MAINTENANT', () => location.reload()), pbtn('PLUS TARD', UI.closePop))); }); });
      const LV = ['min', 'normale', 'stable', 'large'], cur = TB.latency.get();
      const latSeg = seg(['MINIMALE', 'NORMALE', 'STABLE', 'TRÈS STABLE'], Math.max(0, LV.indexOf(cur)), (v) => {
        TB.latency.set(LV[v]); TB.save(); CTRL.saveUI(); if (UI.tampon) UI.tampon();   // [TAMPON] appliqué tout de suite sur iPad
        if (TB.ctx) pop(latSeg, (p) => { p.append(h('div', { class: 'pop-t' }, 'RELANCER LE MOTEUR AUDIO ?'), h('div', { class: 'pop-v' }, 'Le réglage de latence s’applique au démarrage du son. Le motif et les sons sont gardés.'),
          h('div', { class: 'pop-row' }, pbtn('RELANCER MAINTENANT', () => location.reload()), pbtn('PLUS TARD', UI.closePop))); });
      });
      return [
        line('MOTEUR AUDIO', st),
        line('LATENCE', latSeg, lat),
        // [TAMPON] ce que l'iPad a vraiment accordé (le moteur web d'iOS 15 impose sinon 2,9 ms)
        ...(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif ? [(() => {
          const tt = h('span', { class: 'rtxt' }, '—'), btT = h('span', { class: 'rnote' }, '');
          live.push(() => {
            const i = UI.tamponInfo, s = !i ? '—' : (i.demande ? 'DEMANDÉ ' + i.demande + ' ms' : 'LAISSÉ À iOS') + ' · OBTENU ' + (i.obtenu != null ? i.obtenu.toFixed(1).replace('.', ',') + ' ms' : '?') + (i.frequence ? ' · ' + Math.round(i.frequence) + ' Hz' : '');
            if (tt.textContent !== s) tt.textContent = s;
            const bt = !!(i && i.bluetooth), sb = bt ? '⚠ SORTIE BLUETOOTH : LATENCE AUDIO ÉLEVÉE · POUR LA BATTERIE, CASQUE FILAIRE OU HAUT-PARLEUR · ÉVITEZ AUSSI BLUETOOTH + MICRO (FREDONNE)' : '';
            if (btT.textContent !== sb) btT.textContent = sb;
            btT.style.color = bt ? '#E8A33C' : '';
          });
          return line('TAMPON iPAD', tt, btT, h('span', { class: 'rnote' }, 'TAILLE DU TAMPON DEMANDÉE À iOS : NORMALE 9 ms · STABLE 12 ms · TRÈS STABLE 23 ms. iOS (WebKit) impose souvent ses 128 échantillons (2,9 ms) malgré la demande : c’est la valeur OBTENUE qui compte. VIEIL iPAD QUI CRAQUE : TRÈS STABLE, ET ALLÉGEZ (QUALITÉ, 4 PISTES).'));
        })()] : []),
        // [4 PISTES] seules les pistes allumées tournent (iPad les plus faibles) ; chaque piste garde son moteur au choix
        (() => { const A = TB.pistes.actives, n = A.filter(Boolean).length, box = h('div', { class: 'rl' });
          A.forEach((on, i) => box.append(btn('T' + (i + 1) + ' ' + TB.NAMES[i], () => { const B = TB.pistes.actives; B[i] = B[i] ? 0 : 1; if (!B.some(Boolean)) return; TB.pistes.set(B); open('audio'); }, on ? 'on' : '')));
          const four = btn('4 PISTES (T1 T2 T5 T8)', () => { TB.pistes.set([1, 1, 0, 0, 1, 0, 0, 1]); open('audio'); }), all = btn('LES 8 PISTES', () => { TB.pistes.set(null); open('audio'); });
          const mot = btn('MOTEURS DES PISTES…', () => QUATRE.choix(mot));
          return line('PISTES ACTIVES', box, all, four, mot, h('span', { class: 'rnote' }, n + ' PISTE(S) ACTIVE(S) · les autres ne calculent plus rien et ne s’affichent plus · MOTEURS DES PISTES : batterie, synthé, ÉCHANTILLONS… pour chaque piste qui tourne' + (typeof MODULES !== 'undefined' && MODULES.niveau() === 'C' ? ' · NIVEAU C : pas de son ici, à régler sur l’iPad piloté' : ''))); })(),
        // [DÉMASQUAGE] complète le mastering : les pistes qui se marchent dessus sont creusées, la moins prioritaire d'abord
        line('DÉMASQUAGE', dmqSeg, dmqT),
        // [PRESETS DÉMASQUAGE] un type de musique règle QTÉ, priorités et cloches manuelles par famille de piste
        ...(typeof DMQPRESETS === 'undefined' ? [] : [
          line('PRESET DE MIXAGE',
            ...DMQPRESETS.liste.map((p) => {
              const b = btn(p.n, () => {
                const r = DMQPRESETS.appliquer(p.id);
                if (!r) return;
                toast('DÉMASQUAGE · ' + p.n + ' · ' + Math.round(r.q * 100) + ' %' + (r.cloches ? ' · ' + r.cloches + ' CLOCHE' + (r.cloches > 1 ? 'S' : '') : ' · AUTOMATIQUE'));
                open('audio');
              });
              b.title = p.desc || '';
              return b;
            })),
          h('p', { class: 'rpara' }, 'Chaque preset oriente le démasquage selon un type de musique : il règle la QTÉ globale, la priorité des pistes selon leur famille (grosse caisse, basse, caisse claire, voix, nappes, claviers…) et les cloches manuelles qui creusent les rôles de fond. Les sons, les motifs et les autres effets ne changent pas ; les réglages restent modifiables après le preset.')
        ]),
        h('p', { class: 'rpara' }, 'Quand deux pistes remplissent la même bande (grosse caisse et basse dans le grave, caisse claire et voix dans le bas-médium…), la piste la moins prioritaire est creusée dans cette bande, au plus de 6 dB × la quantité, en douceur. Priorités : grosse caisse, puis caisse claire, puis T5 et T6, puis les autres. Le réglage suit le projet ; l’export WAV garde les corrections du moment.'),
        // [DÉMASQUAGE PAR PISTE] deux réglages propres à chaque piste : la fréquence ciblée et le gain (± dB). Un gain non
        // nul (atténuation ou boost) prend la main sur le creusement automatique de la bande la plus proche ; QTÉ à 0 ne
        // laisse que ces cloches manuelles.
        ...Array.from({ length: 8 }, (_, i) => line('DÉMASQUAGE T' + (i + 1) + ' ' + TB.NAMES[i],
          h('span', { class: 'rnote' }, 'FRÉQ'), slider('p:' + i + ':fx.dmqf', 150),
          h('span', { class: 'rnote' }, 'GAIN'), slider('p:' + i + ':fx.dmqg', 150))),
        h('p', { class: 'rpara' }, 'Chaque piste a sa propre FRÉQ. et son propre GAIN de démasquage : le gain (négatif = atténuation, positif = boost à la fréquence ciblée) remplace la correction automatique de la bande la plus proche quand il n’est pas nul. Pour régler une seule piste, ouvrez aussi FX PISTE sur l’écran PISTES, ou la page DÉMASQUAGE de EFFETS ▸ MOTEUR (elle montre la piste choisie).'),
        line('SAMPLER', smpT),
        line('QUALITÉ AUDIO', ecoSeg, h('span', { class: 'rnote' }, 'BASSE = MODE ÉCO (24 kHz, 4 VOIX, RÉVERBE 1,6 s, ÉCRAN ALLÉGÉ) · MOYENNE : 8 VOIX, RÉVERBE 3 s · HAUTE : TOUT · LES EXPORTS WAV RESTENT EN QUALITÉ PLEINE')),
        // [MODULE DJ] interrupteur : NON = TAMBOUR seul (ni platines, ni effets DJ, ni vinyle, ni Mixfader), au prochain lancement
        (() => { const djSeg = seg(['OUI', 'NON'], TB.dj.on ? 0 : 1, (v) => { TB.dj.setOn(v === 0); TB.save(); CTRL.saveUI();
            pop(djSeg, (p) => { p.append(h('div', { class: 'pop-t' }, 'RELANCER TAMBOUR ?'), h('div', { class: 'pop-v' }, 'Le module DJ s’allume ou se coupe au lancement. Le motif et les sons sont gardés.'),
              h('div', { class: 'pop-row' }, pbtn('RELANCER MAINTENANT', () => location.reload()), pbtn('PLUS TARD', UI.closePop))); }); });
          return line('MODULE DJ', djSeg, h('span', { class: 'rnote' }, (TB.dj.on ? 'ALLUMÉ' : 'COUPÉ') + ' · NON = TAMBOUR SEUL : NI PLATINES, NI EFFETS DJ, NI VINYLE, NI MIXFADER, SESSION iOS NON TOUCHÉE · POUR TESTER LA STABILITÉ')); })(),
        line('CHARGE', ld),
        h('p', { class: 'rpara' }, 'STABLE (réglage par défaut) laisse au moteur un tampon assez grand pour ne pas craquer quand on touche l’écran. TRÈS STABLE double encore cette marge, pour les iPad les plus anciens. Sur iPad, iOS 15 (WebKit) impose souvent ses 128 échantillons (2,9 ms) malgré la demande : lisez la ligne TAMPON iPAD (OBTENU) ; le réglage ne change alors que le navigateur, utile sur PC. NORMALE et MINIMALE réduisent le délai entre le geste et le son, au risque de craquements. Les compresseurs, le limiteur, les effets de piste et les effets de jeu de TAMBOUR·5 n’anticipent pas : ils n’ajoutent aucun retard. Le chiffre total additionne deux parts : celle de TAMBOUR·5 (le tampon audio, affiché ci-dessus) et celle du système, que le navigateur ne mesure qu’une fois le son lancé. Sous Windows, Chrome passe par le mixeur du système (souvent 10 à 20 ms) ; sur Mac la sortie intégrée ou une interface USB descendent plus bas ; un casque Bluetooth ajoute 100 à 250 ms.'),
        line('VOLUME GÉNÉRAL', slider('fx:mst.vol')),
        line('DRIVE MASTER', slider('fx:mst.drive')),
        line('COMPRESSEUR', slider('fx:mst.thr', 150), slider('fx:mst.amt', 150)),
        line('BUS BATTERIE', slider('fx:bus.thr', 150), slider('fx:bus.amt', 150)),
        line('SÉCURITÉ', btn('PANIQUE · TOUT COUPER', () => { MIDI.panic(); toast('TOUTES LES NOTES SONT COUPÉES'); }, 'warn'), btn('ÉCOUTER LA PISTE CHOISIE', () => CTRL.audition(ST.sel))),
        // [SOURDINES] deux états différents peuvent couper le séquenceur sans que JOUER ne s'arrête :
        //  1. la sourdine/solo « manuel » (ST.userMute / ST.solo, touches M et S) ;
        //  2. le solo ENREGISTRÉ EN AUTOMATION (courbes solo:i, invisible sur la touche S).
        // La sourdine n'est plus automatisable (retirée des couches et de la base). Ces deux boutons remettent l'un ou l'autre à zéro, sans toucher au motif.
        line('SOURDINES', btn('TOUT DÉMUTER · EFFACER LES SOLOS', () => {
          ST.userMute.fill(0); ST.solo.fill(0); CTRL.applyMutes(); CTRL.commitSoon(); CTRL.emit('pattern');
          toast('SOURDINES ET SOLOS EFFACÉS');
        }, 'warn'), btn('EFFACER LES SOLOS AUTOMATISÉS', () => {
          let n = 0;
          if (typeof AUTO !== 'undefined' && AUTO.lanes) {
            for (let i = 0; i < 8; i++) {
              const a = AUTO.lanes(i); if (!a) continue;
              Object.keys(a).forEach((id) => { if (/^solo:/.test(id)) { AUTO.remove(i, id); n++; } });
            }
          }
          CTRL.emit('pattern'); CTRL.saveSoon();
          toast(n ? n + ' COURBE(S) SOLO EFFACÉE(S)' : 'AUCUNE COURBE SOLO ENREGISTRÉE');
        }, 'warn'), h('span', { class: 'rnote' }, 'UN SOLO ENREGISTRÉ EN AUTOMATION N’EST PAS SUR LA TOUCHE S : LE SÉQUENCEUR LE REJOUE, ALORS QUE JOUER LE CONTOURNE')),
        // [RÉPARER LE SÉQUENCEUR] une longueur ou une résolution absente/corrompue (motif importé, envoi réseau partiel)
        // donne un calcul de pas NaN : la piste ne planifie plus rien, alors que JOUER continue. Ce bouton remet les huit
        // pistes dans un état sain sans toucher aux pas ni aux sons.
        line('SÉQUENCEUR', btn('RÉPARER LE SÉQUENCEUR', () => {
          let n = 0;
          for (let i = 0; i < 8; i++) {
            const T = TB.S.pat.t[i]; if (!T) continue;
            if (!isFinite(T.len) || T.len < 1 || T.len > 64) { T.len = 16; n++; }
            if (!Number.isInteger(T.div) || T.div < 0 || T.div > 8) { T.div = 0; n++; }
            if (!Number.isInteger(T.mul) || T.mul < 0 || T.mul > 4) { T.mul = 0; n++; }
            T.mute = 0; ST.userMute[i] = 0; ST.solo[i] = 0;
            if (typeof AUTO !== 'undefined' && AUTO.lanes) {
              const a = AUTO.lanes(i);
              if (a) Object.keys(a).forEach((id) => { if (/^solo:/.test(id)) AUTO.remove(i, id); });
            }
            if (TB.seq && TB.seq.resync) TB.seq.resync(i);
          }
          CTRL.applyMutes(); CTRL.commitSoon();
          if (typeof TB.save === 'function') TB.save();
          toast('SÉQUENCEUR RÉPARÉ · ' + n + ' RÉGLAGE(S) CORRIGÉ(S) · MUTES ET AUTOMATION SOLO EFFACÉES');
        }, 'warn'), h('span', { class: 'rnote' }, 'LONGUEUR 16 ET RÉSOLUTION 1/16 SI ELLES SONT INVALIDES, MUTES/SOLOS ET AUTOMATION SOLO EFFACÉS, PUIS RESYNCHRONISATION DES HUIT PISTES')),
        h('p', { class: 'rpara' }, 'Sur iPad : si rien ne sort, vérifiez le volume et le bouton silencieux, puis touchez l’écran une fois. Pour un plein écran, ajoutez la page à l’écran d’accueil (Partager → Sur l’écran d’accueil).')
      ];
    },
    midi() {
      const M = TB.S.midi;
      const status = h('span', { class: 'rtxt' }), ins = h('div', { class: 'ports' }), mon = h('pre', { class: 'mon' }), clk = h('span', { class: 'rtxt' });
      const net = h('span', { class: 'rtxt' }, '');
      LINK.midiNet().then((r) => { net.textContent = r ? (r.enabled ? 'OUVERT · « ' + r.name + ' » · ' + r.connections + ' CONNEXION(S)' : 'FERMÉ') : 'APP iPAD SEULEMENT (SUR PC : RÉSEAU MIDI DU SYSTÈME)'; });
      let pr = -1, mr = -1, lastClock = 0, clockOn = false, lastT = 0, leds = [];
      live.push(() => { for (const f of leds) f(); });
      // un appareil par ligne (ses deux ports éventuels sont réunis) : actif ou non ; SMC : il suit les pages ; clavier : piste jouée
      const drawPorts = () => {
        ins.textContent = ''; leds = [];
        const L = MIDI.devices, nSmc = L.filter((d) => d.smc).length;
        if (!L.length) ins.append(h('div', { class: 'rnote' }, MIDI.ok ? 'Aucun appareil MIDI. Branchez le SMC-Mixer ou un clavier (USB, ou Bluetooth appairé dans le système).' : '—'));
        for (const D of L) {
          const c = MIDI.cfg(D.key), led = h('i', { class: 'led' });
          leds.push(() => led.classList.toggle('on', MIDI.active(D.key)));
          const redraw = () => { CTRL.saveSoon(); MIDI.bind(); pr = -1; };
          const what = D.virtuel ? (D.kind === 'keypad' ? 'KEYPAD USB · LU PAR WEBHID (PAS LE CLAVIER)' : 'SANS MIDI · ' + D.port) : D.smc ? 'SMC-MIXER · ' + (D.role === 'principal' ? 'SUIT LES PAGES DE L’ÉCRAN' : 'SECOND · SA PAGE : ' + PAGES.name(D.page)) + (D.outs ? '' : ' · AUCUNE SORTIE POUR LES VOYANTS') : 'CLAVIER / CONTRÔLEUR';
          const rows = [h('div', { class: 'port' }, led, h('span', { class: 'pn' }, D.name), seg(['ARRÊT', 'ACTIF'], c.on ? 1 : 0, (v) => { c.on = v; redraw(); }), h('span', { class: 'rk2' }, what))];
          // [SIMPLICITÉ] par défaut : ACTIF/ARRÊT et le nom, rien d'autre. Le nom choisi, les affectations exportées et
          // le type forcé sont des réglages de studio : ils n'apparaissent qu'avec RÉGLAGES AVANCÉS.
          if (adv) {
            const nMaps = MIDI.maps.filter((m) => m.port === D.key).length;
            const nom = h('input', { class: 'txt rnom', type: 'text', value: c.nom || '', placeholder: D.port, maxlength: 40 });
            nom.addEventListener('change', () => { c.nom = nom.value.trim(); redraw(); });
            rows.push(h('div', { class: 'port sub' }, h('span', { class: 'rk2' }, 'NOM'), nom, h('span', { class: 'rk2' }, nMaps + ' AFFECTATION' + (nMaps > 1 ? 'S' : '')),
              btn('EXPORTER LA SURFACE', () => exporterSurface(D)), btn('IMPORTER UNE SURFACE', () => importerSurface(D))));
          }
          if (D.virtuel) rows.push(h('div', { class: 'port sub' }, h('span', { class: 'rk2' }, 'NON AFFECTÉ'), seg(['NE JOUE PAS', 'JOUE DES NOTES'], c.jouer ? 1 : 0, (v) => { c.jouer = v; redraw(); }),
            h('span', { class: 'rnote' }, 'un geste appris fait toujours son affectation ; ceci ne vaut que pour les gestes non appris')));
          if (D.smc && nSmc > 1) rows.push(h('div', { class: 'port sub' }, h('span', { class: 'rk2' }, 'RÔLE'), seg([{ n: 'PREMIER (SUIT L’ÉCRAN)', v: 'principal' }, { n: 'SECOND (SA PROPRE PAGE, ⏪ + CARRÉ)', v: 'second' }], D.role, (v) => { c.role = v; redraw(); })));
          // [CONTRÔLEUR CLASSIQUE] appareil réseau (Pi) ou USB : ses notes et CC suivent le chemin ordinaire (jeu, LEARN),
          // au lieu de la table TAMBOUR des canaux 15/16. Le MPK et le clavier de l'app restent jouables dans les deux cas.
          if (!D.smc) rows.push(h('div', { class: 'port sub' }, h('span', { class: 'rk2' }, 'PROTOCOLE'),
            seg([{ n: 'TÉLÉCOMMANDE TAMBOUR', v: 0 }, { n: 'CONTRÔLEUR CLASSIQUE', v: 1 }], c.classic ? 1 : 0, (v) => { MIDI.setClassic(D.key, v); redraw(); }),
            h('span', { class: 'rnote' }, 'CLASSIQUE : NOTES ET CC JOUÉS ET APPRENABLES COMME UN VRAI CLAVIER · TÉLÉCOMMANDE : TABLE TAMBOUR (CANAL 16) ET NRPN (CANAL 15)')));
          if (adv && !D.smc) rows.push(h('div', { class: 'port sub' }, h('span', { class: 'rk2' }, 'NOTES VERS'), seg([{ n: 'PISTE CHOISIE', v: -1 }].concat([...Array(8)].map((_, k) => ({ n: 'T' + (k + 1), v: k }))), c.target == null ? -1 : c.target, (v) => { c.target = v; redraw(); })));
          if (adv) rows.push(h('div', { class: 'port sub' }, h('span', { class: 'rk2' }, 'TYPE'), seg([{ n: 'AUTO', v: 'auto' }, { n: 'SMC (MACKIE)', v: 'smc' }, { n: 'CLAVIER / AUTRE', v: 'clavier' }], c.type || 'auto', (v) => { c.type = v; redraw(); }),
            h('span', { class: 'rnote' }, 'ports : ' + MIDI.ins.filter((x) => x.phys === D.key).map((x) => x.name).join(' + ') + ' · sorties : ' + (MIDI.outs.filter((o) => o.phys === D.key).map((o) => o.name).join(' + ') || 'aucune'))));
          ins.append(h('div', { class: 'ctrl' + (c.on ? '' : ' off') }, ...rows));
        }
      };
      live.push(() => {
        status.textContent = MIDI.status;
        const sig = JSON.stringify(MIDI.devices) + MIDI.devices.map((d) => JSON.stringify(MIDI.cfg(d.key))).join() + adv + MIDI.maps.length;
        if (sig !== pr) { pr = sig; drawPorts(); }
        if (!adv) return;
        if (MIDI.monRev !== mr) { mr = MIDI.monRev; mon.textContent = MIDI.mon.slice(-11).map((m) => String(m.pk).slice(0, 18).padEnd(18) + '  CH' + String(m.ch).padEnd(3) + m.t).join('\n') || '(rien reçu)'; }
        const now = performance.now(); if (now - lastT > 500) { clockOn = MIDI.clock !== lastClock; lastClock = MIDI.clock; lastT = now; clk.textContent = clockOn ? 'HORLOGE MIDI REÇUE' : 'PAS D’HORLOGE MIDI'; }
      });
      // essai du voyant de tranche : chenille 1 → 8
      const test = btn('ESSAYER', () => {
        const u = MIDI.testMeter();
        toast(u.length === 8 ? 'BOUGEZ D’ABORD LES FADERS DU SMC (LEUR POSITION N’EST PAS ENCORE CONNUE)'
          : u.length ? 'VOYANTS 1 → 8 · FADERS ' + u.join(', ') + ' : BOUGEZ-LES UNE FOIS POUR ACTIVER LEUR VOYANT' : 'VOYANTS 1 → 8');
      });
      const hold = stepper(() => Math.round((+ST.ledHold >= 40 ? +ST.ledHold : 150) / 10), (v) => { ST.ledHold = v * 10; CTRL.saveSoon(); }, (v) => v * 10 + ' MS', 6, 40);   // par pas de 10 ms
      const W = [
        line('ÉTAT', status, btn(MIDI.ok ? 'RELIRE LES PORTS' : 'ACTIVER LE MIDI', () => { STORE.ecrireTexte('tambour5.midi', 'oui'); MIDI.enable().then(() => { rev = -1; }); })),
        line('MIDI RÉSEAU', net, btn('OUVRIR / FERMER', async () => {
          const r0 = await LINK.midiNet();
          await LINK.midiNet(!(r0 && r0.enabled));
          const r = await LINK.midiNet();
          net.textContent = r ? (r.enabled ? 'OUVERT · « ' + r.name + ' » · ' + r.connections + ' CONNEXION(S)' : 'FERMÉ') : 'APP iPAD SEULEMENT';
          toast(r && r.enabled ? 'MIDI RÉSEAU OUVERT' : 'MIDI RÉSEAU FERMÉ');
        }), h('span', { class: 'rnote' }, 'sans session OUVERTE, rien n’entre par le réseau ; le Pi (RTP-MIDI) apparaît alors dans APPAREILS')),
        // [ENTRÉES VIRTUELLES] appareils sans MIDI rendus apprenables (entrees.js)
        ...(typeof ENTREES !== 'undefined' ? [
          line('CLAVIER USB', seg(['NON', 'OUI'], ENTREES.options.clavier ? 1 : 0, (v) => ENTREES.regler('clavier', v)), h('span', { class: 'rnote' }, 'les touches du vrai clavier (pavé numérique, F13–F24) deviennent un appareil à apprendre : notes 36 et plus. LE PAD K16-N3, LUI, EST UN CONTRÔLEUR À PART : RÉGLAGES › MANETTES › PAD K16-N3 (WEBHID), SANS CONFLIT AVEC LE CLAVIER')),
          line('PAD K16-N3', btn('CONNECTER / TESTER', () => { open('manettes'); }), h('span', { class: 'rnote' }, 'CONTRÔLEUR USB À PART (WEBHID, CHROME / EDGE / BRAVE SUR PC) : 16 TOUCHES, 3 ENCODEURS · ON LE CONNECTE ET ON VÉRIFIE CHAQUE TOUCHE DANS RÉGLAGES › MANETTES · IL APPARAÎT ICI, DANS APPAREILS, DÈS QU’IL EST CONNECTÉ')),
          line('MANETTES', seg(['NON', 'OUI'], ENTREES.options.manettes ? 1 : 0, (v) => ENTREES.regler('manettes', v)), h('span', { class: 'rnote' }, 'boutons = notes, sticks = CC 20 à 23, gâchettes = CC 28 et 29 ; appairez la manette dans les réglages Bluetooth de l’iPad, puis appuyez sur un bouton')),
          line('MOUVEMENT', seg(['NON', 'OUI'], ENTREES.options.mouvement ? 1 : 0, (v) => ENTREES.regler('mouvement', v)), h('span', { class: 'rnote' }, 'gyroscope et accéléromètre des manettes qui le donnent (manette Pro) : CC 24 à 31, 30 fois par seconde'))] : []),
        (() => {
          const box = h('div', { class: 'rl col' }, h('span', { class: 'rk' }, 'SESSIONS RÉSEAU'));
          const aff = (r) => {
            box.textContent = '';
            box.append(h('span', { class: 'rk' }, 'SESSIONS RÉSEAU'));
            if (!r) { box.append(h('div', { class: 'rnote' }, 'APP iPAD SEULEMENT')); return; }
            const conns = r.connections || [];
            (r.sessions || []).forEach((x) => {
              const lie = conns.some((c) => c.port === x.port && c.host === x.host);
              box.append(h('div', { class: 'port' }, h('span', { class: 'pn' }, x.name),
                lie ? btn('RELIÉ', () => { LINK.netDisconnect(x); }, 'on')
                    : btn('CONNECTER', () => { LINK.netConnect(x).then(() => { toast('SESSION ' + x.name + ' DEMANDÉE'); }); }),
                h('span', { class: 'rnote' }, 'ENTRÉE + SORTIE · ' + x.host + ':' + x.port)));
            });
            if (!(r.sessions || []).length) box.append(h('div', { class: 'rnote' }, 'aucune session visible · le Pi annonce PI MIDI'));
          };
          if (LINK.available) setTimeout(() => LINK.netList(true).then(() => setTimeout(() => LINK.netList(false).then(aff), 1500)), 300);
          return box;
        })(),
        h('div', { class: 'rl col' }, h('span', { class: 'rk' }, 'APPAREILS'), ins),
        h('p', { class: 'rpara' }, 'SMC-Mixer en mode DAW : branchez-le et passez de page en page (onglets du haut, ou ⏪ puis un carré ■1–■6 sur le SMC, « » = page précédente / suivante). Ce que fait chaque bouton dans chaque page : section PAGES DU SMC. Pour vos propres affectations : AFFECTATIONS (LEARN sur chaque brique).'),
        // [SMC] les voyants au-dessus des faders ne concernent que le SMC-Mixer : réglages avancés seulement
        ...(adv ? [
          line('VOYANT DE PISTE', seg([{ n: 'À CHAQUE NOTE', v: 'notes' }, { n: 'CARRÉ ■ À CHAQUE NOTE', v: 'carre' }, { n: 'REPRISE DU FADER', v: 'reprise' }, { n: 'ÉTEINT', v: 'eteint' }], ST.ledMode || 'notes', (v) => { ST.ledMode = v; CTRL.saveSoon(); }), test),
          line('DURÉE DE L’ÉCLAT', hold, h('span', { class: 'rnote' }, 'allongez si le voyant rate des notes, raccourcissez si les notes rapides se fondent')),
          h('p', { class: 'rpara' }, 'Le voyant au-dessus de chaque fader du SMC clignote quand le fader n’est pas à la valeur que le logiciel lui renvoie (le SMC ne sait pas encore l’allumer fixe). À CHAQUE NOTE : TAMBOUR·5 renvoie la position exacte de chaque fader (voyant éteint) et le fait clignoter un court instant à chaque note de la piste ; bougez une fois chaque fader après avoir branché le SMC, pour que sa position soit connue. CARRÉ ■ : c’est le voyant du carré de la piste qui s’allume à chaque note. REPRISE : le voyant clignote tant que le fader n’a pas rejoint la valeur (après un changement de page). ESSAYER fait passer un éclat de la tranche 1 à la tranche 8.')
        ] : []),
        // [TÉLÉCOMMANDE] table TAMBOUR RÉSEAU (canal 16) : recevoir ici, ou piloter un autre TAMBOUR
        // [TÉLÉCOMMANDE] état EFFECTIF calculé, pas une case à cocher : une seule règle (PILOTER PAR = PERSONNE → reçoit)
        (() => { const e = h('span', { class: 'rtxt' }, '');
          live.push(() => { const t = NET.remote ? 'PILOTE — AUCUN SON ICI' : (NET.pilote ? 'PILOTÉ — REÇOIT' : 'PRÊT — JEU LOCAL');
            if (e.textContent !== t) e.textContent = t; });
          return line('TÉLÉCOMMANDE', e, h('span', { class: 'rnote' }, 'PILOTER PAR = PERSONNE → CET iPAD JOUE ICI · une sortie choisie → IL PILOTE L’AUTRE TAMBOUR ET N’A PLUS DE SON · canaux 16 (table fixe) et 15 (NRPN)')); })(),
        line('PILOTER PAR', seg([{ n: 'PERSONNE (JOUER ICI)', v: '' }, { n: 'TOUTES LES SORTIES', v: '*' }].concat((MIDI.outs || []).filter((o) => !/smc/i.test(o.name)).map((o) => ({ n: o.label || o.name, v: o.key }))), NET.remote ? NET.target || '*' : '',
          (v) => { ST.netMode = v !== ''; NET.setTarget(v === '*' ? '' : v); NET.setMode(v !== ''); CTRL.saveSoon(); open('midi'); }),
          h('span', { class: 'rnote' }, NET.remote ? 'AUCUN SON ICI : vos gestes partent vers l’autre iPad (lecture et tempo reviennent de lui)' : 'choisissez la sortie vers l’autre iPad (MIDI réseau : « Session 1 »)')),
        // [REVENIR AU JEU LOCAL] le seul bouton qui remet tout d'aplomb quand on ne comprend plus où est le son :
        // PILOTER PAR = PERSONNE, le son revient, et si le rôle choisi était une TÉLÉCOMMANDE (aucun moteur), on reprend un rôle qui joue.
        line('', btn('REVENIR AU JEU LOCAL', () => {
          ST.netMode = false; ST.netOut = ''; NET.setTarget(''); NET.setMode(false); CTRL.saveSoon();
          const r = ROLE.get(ROLE.cur());
          if (r && r.remote) { const p = MODULES.propose(); ROLE.apply(p && p !== 'mini' ? p : 'rythme'); }
          toast('JEU LOCAL : LE MPK ET LE CLAVIER DE L’APP JOUENT LA PISTE SÉLECTIONNÉE'); open('midi');
        }, 'warn'), h('span', { class: 'rnote' }, 'REMET PILOTER PAR SUR PERSONNE, RALLUME LE SON, ET QUITTE LE RÔLE TÉLÉCOMMANDE SI C’ÉTAIT LUI QUI LE COUPAIT')),
        line('', btn(adv ? 'MASQUER LES RÉGLAGES AVANCÉS ▴' : 'RÉGLAGES AVANCÉS ▾', () => { adv = !adv; open('midi'); })),
        line('HORLOGE SORTIE', seg(['NON', 'OUI'], ST.clockOut ? 1 : 0, (v) => { ST.clockOut = !!v; CTRL.saveSoon(); if (MIDI.clockOutRefresh) MIDI.clockOutRefresh(); }), h('span', { class: 'rnote' }, 'TAMBOUR émet départ, impulsions et arrêt ; jamais vers le SMC')),
      ];
      if (!adv) return W;
      const wiz = h('div', { class: 'wiz' });
      let wsig = '';
      live.push(() => {
        const L = MIDI.navLearn, smcs = MIDI.devices.filter((d) => d.smc), sig = L ? L.key + L.k : smcs.map((d) => d.key + JSON.stringify(MIDI.cfg(d.key).nav || {})).join();
        if (sig === wsig) return; wsig = sig; wiz.textContent = '';
        if (L) { wiz.append(h('div', { class: 'wiz-t' }, 'APPUYEZ SUR : ' + MIDI.NAVLBL[MIDI.NAVNAMES[L.k]] + '  (' + (L.k + 1) + ' / ' + MIDI.NAVNAMES.length + ')'), btn('PASSER (CE BOUTON N’EXISTE PAS)', () => MIDI.navLearnSkip()), btn('ANNULER', () => { for (let k = 0; k < 12; k++) MIDI.navLearnSkip(); })); return; }
        if (!smcs.length) wiz.append(h('span', { class: 'rnote' }, 'aucun SMC branché'));
        for (const D of smcs) {
          const nav = Object.assign({}, MIDI.NAVDEF, MIDI.cfg(D.key).nav || {});
          wiz.append(h('div', { class: 'port' }, h('span', { class: 'pn' }, D.name), btn('APPRENDRE LES BOUTONS DU BAS', () => MIDI.navLearnStart(D.key)), btn('PAR DÉFAUT', () => { MIDI.cfg(D.key).nav = {}; CTRL.saveSoon(); wsig = ''; }),
            h('span', { class: 'rnote' }, MIDI.NAVNAMES.map((k) => MIDI.NAVLBL[k].split(' ')[0] + ' ' + nav[k]).join(' · '))));
        }
      });
      return W.concat([
        line('PROFIL SMC (MACKIE)', seg(['NON', 'OUI'], ST.smcProfile ? 1 : 0, (v) => { ST.smcProfile = !!v; CTRL.saveSoon(); }), h('span', { class: 'rnote' }, 'NON = le SMC se comporte comme un contrôleur ordinaire (vos affectations seulement)')),
        h('div', { class: 'rl col' }, h('span', { class: 'rk' }, 'BOUTONS DU BAS'), wiz),
        line('TRANCHES À L’ÉCRAN', seg(['FADERS ET BOUTONS', 'PADS ET MACROS'], ST.smc === 'branche' ? 1 : 0, (v) => { ST.smc = v ? 'branche' : 'ecran'; CTRL.saveSoon(); }),
          seg(['BASCULE AUTO NON', 'BASCULE AUTO OUI'], ST.autoSmc ? 1 : 0, (v) => { ST.autoSmc = !!v; CTRL.saveSoon(); }), h('span', { class: 'rnote' }, 'bascule auto : PADS ET MACROS quand un SMC est branché')),
        line('FADERS (PADS ET MACROS)', seg(['NIVEAU', 'ENVOI FX'], ST.smcSwap ? 1 : 0, (v) => { ST.smcSwap = !!v; CTRL.saveSoon(); })),
        line('ROUTAGE DES NOTES', seg(['OMNI → PISTE CHOISIE', 'CANAL 1–8 → PISTE 1–8'], M.mode, (v) => { M.mode = v; if (!v) M.target = ST.sel; saveMidi(); })),
        line('CANAL BATTERIE (GM)', stepper(() => M.drumCh, (v) => { M.drumCh = v; saveMidi(); }, (v) => (v ? 'CANAL ' + v : 'AUCUN'), 0, 16),
          h('span', { class: 'rnote' }, 'notes 35–51 → pistes 1–4, 52–55 → pistes 5–8')),
        line('ZONE SÉQUENCES', seg(['NON', 'OUI'], M.zone ? 1 : 0, (v) => { M.zone = v; saveMidi(); }),
          stepper(() => M.zb | 0, (v) => { M.zb = v; saveMidi(); }, (v) => PARAMS.note(v) + ' → ' + PARAMS.note(v + 15), 0, 112),
          btn('APPRENDRE', () => { MIDI.zoneLearnStart(); toast('JOUEZ LA TOUCHE LA PLUS GRAVE DE VOTRE CLAVIER'); }),
          h('span', { class: 'rnote' }, 'les 16 touches les plus graves d’un clavier lancent les séquences 1 à 16')),
        line('PITCH BEND', stepper(() => M.pbr, (v) => { M.pbr = v; saveMidi(); }, (v) => '± ' + v + ' DEMI-TONS', 1, 24)),
        line('VÉLOCITÉ', seg([{ n: 'DOUCE', v: 0.6 }, { n: 'LINÉAIRE', v: 1 }, { n: 'DURE', v: 1.6 }], M.vcurve, (v) => { M.vcurve = v; saveMidi(); })),
        line('AU DÉMARRAGE', btn('NE PLUS OUVRIR LE MIDI TOUT SEUL', () => { STORE.ecrireTexte('tambour5.midi', 'non'); toast('LE MIDI NE S’OUVRIRA PLUS TOUT SEUL'); })),
        h('div', { class: 'rl col' }, h('span', { class: 'rk' }, 'MONITEUR'), mon),
        h('p', { class: 'rpara' }, 'Le MIDI fonctionne dans Chrome, Edge ou Opera sur ordinateur (Mac, Windows, Linux) et sur Android. Safari, l’iPad et l’iPhone n’ont pas de MIDI dans le navigateur : sur iPad, tout se joue au doigt, avec les mêmes pages.')]);
    },
    pages() {
      const card = (id, k) => {
        const P = PAGES.D[id], I = PAGES.info(id), uniq = (a) => (a.every((x) => x === a[0]) ? '' : a.join(' · '));
        const lbl = (r) => uniq([...Array(8)].map((_, n) => PAGES.label(id, r, n)));
        const m = (a, b, c) => h('div', { class: 'mrow smc' }, h('span', {}, a), h('span', {}, b + (c ? ' — ' + c : '')));
        const perso = typeof MAPPING !== 'undefined' && MAPPING.pageCustom && MAPPING.pageCustom(id);
        return h('div', { class: 'pgcard' + (id === PAGES.cur() ? ' cur' : '') },
          h('div', { class: 'pgc-t' }, h('b', {}, '■' + (k + 1)), h('span', {}, P.n + (perso ? ' · PERSO' : '')), btn('OUVRIR', () => PAGES.go(id)),
            btn('MODIFIER', () => { if (typeof MAPPING !== 'undefined' && MAPPING.pick) MAPPING.pick(id); open('mapping'); })),
          h('div', { class: 'maps' },
            m('M', I.rows[0][1], lbl('M')), m('S', I.rows[1][1], lbl('S')), m('R', I.rows[2][1], lbl('R')), m('■', I.rows[3][1], lbl('SEL')),
            m('MOLETTES', I.v, uniq([...Array(8)].map((_, n) => PAGES.vlabel(id, n)))), m('FADERS', I.f),
            m('◀ ▶', I.le + ' / ' + I.ri), m('⏩', I.ff)));
      };
      return [
        h('p', { class: 'rpara' }, 'Six pages, les mêmes sur l’écran et sur le SMC-Mixer : toucher un onglet en haut change ce que font les boutons du SMC ; sur le SMC, ⏪ (MODE) fait clignoter les carrés, un carré ■1–■6 choisit la page, « » passe à la page précédente / suivante. Pour RÉAFFECTER les contrôles d’une page (couche NORMALE et couche SHIFT), changer son nom ou sa vue : RÉGLAGES › MAPPING (bouton MODIFIER ci-dessous). Le SHIFT du SMC n’envoie rien en MIDI : la flèche ▶ du SMC (note 99) et la touche SHIFT à l’écran le remplacent, le temps de l’appui (▶ = métronome, ↶ = rétablir, les flèches = rangée S de la page, ou vos raccourcis SHIFT personnalisés).'),
        h('div', { class: 'maps' },
          h('div', { class: 'mrow smc' }, h('span', {}, 'PARTOUT'), h('span', {}, '⏵ lecture / arrêt · ⏸ enregistrement à la volée tant qu’on le tient · ⏺ enregistrement (armé : ⏵ ou une note le lance) · ▲ ▼ piste précédente / suivante · V-pot poussé = valeur par défaut · touches 1–6 du clavier d’ordinateur = pages')),
          h('div', { class: 'mrow smc' }, h('span', {}, 'À L’ÉCRAN'), h('span', {}, 'la ligne sous les onglets rappelle la page ; ▲ ▼ ◀ ▶ ⏩ s’y touchent, comme sur le SMC')),
          h('div', { class: 'mrow smc' }, h('span', {}, 'MAPPING PERSO'), h('span', {}, 'RÉGLAGES › MAPPING : touche un contrôle pour voir son affectation actuelle et la modifier, couche NORMALE ou SHIFT. ENREGISTRER LA PAGE, puis redémarrer : la page est réappliquée automatiquement. MODE PAR DÉFAUT revient aux pages d’origine sans effacer le mapping perso.'))),
        ...PAGES.LIST.map(card)];
    },
    learn() {
      const tbl = h('div', { class: 'maps' });
      const MODES = { cc: ['abs', 'rel1', 'rel2'], note: ['toggle', 'momentary'], pb: ['abs'] };
      const ML = { abs: 'ABSOLU', rel1: 'RELATIF 1', rel2: 'RELATIF 2', toggle: 'BASCULE', momentary: 'MOMENTANÉ' };
      const draw = () => {
        tbl.textContent = '';
        tbl.append(h('div', { class: 'mrow mh' }, h('span', {}, 'SOURCE'), h('span', {}, 'CIBLE'), h('span', {}, 'MODE'), h('span', {}, 'PLAGE'), h('span', {}, 'REPRISE'), h('span', {}, 'PAGE'), h('span', {}, '')));
        for (const m of MIDI.maps) {
          const tgt = m.target.replace(':ch', ':sel');
          const lab = CTRL.label(tgt).replace(/^T\d \S+ · /, m.target.includes(':ch') ? 'PISTE DU CANAL · ' : m.target.includes(':sel') ? 'PISTE CHOISIE · ' : '$&');
          const mb = btn(ML[m.mode] || m.mode, () => { const L = MODES[m.type] || ['abs']; m.mode = L[(L.indexOf(m.mode) + 1) % L.length]; mb.textContent = ML[m.mode]; CTRL.saveSoon(); });
          const rb = btn(Math.round((m.min || 0) * 100) + '–' + Math.round((m.max == null ? 1 : m.max) * 100) + ' %', () => rangePop(rb, m));
          const pb = btn(m.pickup ? 'OUI' : 'NON', () => { m.pickup = !m.pickup; pb.textContent = m.pickup ? 'OUI' : 'NON'; CTRL.saveSoon(); });
          // une affectation apprise sur le SMC vaut pour sa page ; TOUTES = dans toutes les pages
          const gb = btn(m.page ? PAGES.name(m.page) : 'TOUTES', () => { if (m.page) delete m.page; else m.page = PAGES.cur(); gb.textContent = m.page ? PAGES.name(m.page) : 'TOUTES'; CTRL.saveSoon(); });
          tbl.append(h('div', { class: 'mrow' + (m.builtin ? ' bi' : '') }, h('span', { class: 'src' }, MIDI.sigText(m).replace(/ · PAGE .*$/, '')), h('span', { class: 'tg' }, lab), mb, rb, m.type === 'cc' || m.type === 'pb' ? pb : h('span', {}, '—'),
            gb, btn('✕', () => MIDI.removeMap(m), 'x')));
        }
      };
      const rangePop = (a, m) => pop(a, (p) => {
        p.append(h('div', { class: 'pop-t' }, 'PLAGE DE ' + MIDI.sigText(m)));
        const v = h('span', { class: 'pop-big' });
        const upd = () => { v.textContent = Math.round(m.min * 100) + ' % → ' + Math.round(m.max * 100) + ' %'; CTRL.saveSoon(); rev = -1; };
        if (m.min == null) m.min = 0; if (m.max == null) m.max = 1; upd();
        p.append(v, h('div', { class: 'pop-s' }, 'MINIMUM'), seg([0, 10, 25, 50, 75].map((x) => ({ n: x + ' %', v: x / 100 })), m.min, (x) => { m.min = x; upd(); }),
          h('div', { class: 'pop-s' }, 'MAXIMUM'), seg([25, 50, 75, 90, 100].map((x) => ({ n: x + ' %', v: x / 100 })), m.max, (x) => { m.max = x; upd(); }),
          h('div', { class: 'pop-row' }, pbtn('INVERSER', () => { const t = m.min; m.min = m.max; m.max = t; upd(); UI.closePop(); })));
      });
      draw(); let r = -1;
      live.push(() => { const s = MIDI.maps.length + '|' + MIDI.maps.map((m) => m.target + m.num + m.mode + (m.page || '')).join(); if (s !== r) { r = s; draw(); } });
      const nb = btn('NOUVELLE AFFECTATION…', () => targetPicker(nb));
      const lm = h('span', {}); let lms = null;
      live.push(() => { if (lms === !!ST.learnMode) return; lms = !!ST.learnMode; lm.textContent = ''; lm.append(seg(['ARRÊT', 'MARCHE'], lms ? 1 : 0, (v) => { ST.learnMode = !!v; if (v) toast('MODE APPRENTISSAGE : CHOISISSEZ UNE PAGE EN HAUT, TOUCHEZ UN RÉGLAGE, BOUGEZ LE CONTRÔLE'); })); });
      return [
        line('MODE APPRENTISSAGE', lm, h('span', { class: 'rnote' }, 'aussi : LEARN au bout de la ligne sous les onglets')),
        h('p', { class: 'rpara' }, 'En marche : touchez un réglage ou un bouton à l’écran (n’importe quelle page), puis bougez le contrôle MIDI ; recommencez autant que vous voulez, puis touchez le bandeau pour sortir. Appris sur le SMC, un contrôle ne change que dans la page où vous étiez : les autres pages gardent leur rôle, vous composez ainsi vos propres pages. Les codeurs sans fin sont reconnus tout seuls (mode relatif). « Reprise » : la valeur ne saute pas, elle attend que le contrôle physique la rejoigne. En mode SMC (Mackie), une affectation perso de page créée dans RÉGLAGES › MAPPING est prioritaire sur une affectation apprise pour le même contrôle ; REVENIR AU DÉFAUT dans MAPPING rend la main à l’affectation apprise.'),
        h('div', { class: 'rl' }, nb, btn('EXPORTER', () => download(new Blob([JSON.stringify(MIDI.exportMaps(), null, 1)], { type: 'application/json' }), 'tambour5-midi-learn.json')),
          btn('IMPORTER', () => pickFile('.json,application/json', (t) => { try { MIDI.importMaps(JSON.parse(t)); CTRL.saveSoon(); toast('AFFECTATIONS IMPORTÉES'); } catch (e) { toast('FICHIER ILLISIBLE'); } })),
          btn('PAR DÉFAUT', () => MIDI.resetMaps())),
        // [PROFILS] les affectations d'un appareil sous un nom ; rechargées toutes seules quand on le rebranche
        (() => { const box = h('div', { class: 'rl' }); const fill = () => { box.textContent = '';
            const D = MIDI.devices || [], P = typeof CTLR !== 'undefined' ? CTLR.list() : [];
            D.forEach((d) => box.append(btn('ENREGISTRER LE PROFIL ' + d.name.toUpperCase(), () => { const r = CTLR.save(d.key); toast(r ? 'PROFIL « ' + r.n + ' » : ' + r.maps.length + ' AFFECTATIONS' : 'AUCUNE AFFECTATION POUR ' + d.name.toUpperCase()); fill(); })));
            P.forEach((x) => box.append(btn((D.length ? 'CHARGER ' : '') + x.n + ' (' + x.maps.length + ')', () => { if (!D.length) { toast('BRANCHEZ L’APPAREIL'); return; } const d = D.find((y) => y.name.toLowerCase().includes(x.match)) || D[0]; toast(CTLR.load(x.n, d.key) + ' AFFECTATIONS SUR ' + d.name.toUpperCase()); }), btn('✕', () => { CTLR.del(x.n); fill(); }, 'warn')));
            if (!D.length && !P.length) box.append(h('span', { class: 'rnote' }, 'Branchez un contrôleur, faites vos affectations, puis enregistrez son profil.')); };
          fill(); return line('PROFILS', box); })(),
        tbl
      ];
    },
    memoire() {
      const bars = { v: 4 }, st = h('span', { class: 'rtxt' }, ''), bk = SONS.manager();
      const fold = h('span', { class: 'rtxt' }, typeof DOSSIER !== 'undefined' && DOSSIER.available ? 'Documents › TAMBOUR (app Fichiers, Finder / iTunes)' : 'APP iPAD SEULEMENT (SUR PC : EXPORTER UN FICHIER)');
      live.push(bk.frame);
      // [MÉMOIRE] un seul rangement : cette page ouvre la même fenêtre MÉMOIRE que le bouton de la barre du haut,
      // l'écran CLAVIER et la page CLAVIER du boîtier (ui-memoire.js : SONS · KITS · PATTERNS · MOTIF · SONGS · PROJET · BOUCLES · AMBIANCES).
      const memO = btn('OUVRIR LA MÉMOIRE', () => { if (typeof MEM !== 'undefined') MEM.open(null); else toast('MÉMOIRE INDISPONIBLE'); });
      return [
        line('MÉMOIRE DU LIVE', memO, h('span', { class: 'rnote' }, 'les mêmes sons, kits, patterns, motifs, songs, projets, boucles et ambiances que le bouton MÉMOIRE de la barre du haut et que la page CLAVIER')),
        line('CETTE TABLETTE', btn('SAUVER MAINTENANT', () => { TB.save(); CTRL.saveUI(); toast('PROJET SAUVÉ DANS LE NAVIGATEUR'); }),
          btn('RECHARGER LA SAUVEGARDE', async () => { if (await TB.restoreLocal()) { if (typeof AUTO !== 'undefined' && AUTO.stripMute && AUTO.stripMute()) TB.save(); if (typeof AUTO !== 'undefined' && AUTO.resetManual) AUTO.resetManual(); CTRL.syncFromPattern(); toast('SAUVEGARDE RECHARGÉE'); } else toast('AUCUNE SAUVEGARDE'); })),
        h('p', { class: 'rpara' }, 'Chaque modification est sauvée automatiquement dans le navigateur. Exportez un fichier pour garder une copie ou passer d’un appareil à l’autre.' +
          (window.top !== window.self ? ' Dans l’aperçu Claude, les téléchargements sont bloqués : exportez depuis la version installée (dossier ou tambour5.html).' : '')),
        line('NOM DU PROJET', (() => { const nb = btn(ST.projet || 'SANS NOM', () => pop(nb, (p) => {
            const inp = h('input', { class: 'txt', type: 'text', value: ST.projet || '', placeholder: 'NOM DU PROJET', maxlength: 40 });
            p.append(h('div', { class: 'pop-t' }, 'NOM DU PROJET'), inp, h('div', { class: 'pop-row' }, pbtn('OK', () => { ST.projet = (inp.value || '').trim().toUpperCase().slice(0, 40) || 'SANS NOM'; CTRL.saveSoon(); UI.closePop(); open('memoire'); }), pbtn('ANNULER', UI.closePop)));
            setTimeout(() => inp.focus(), 0); })); return nb; })(), h('span', { class: 'rnote' }, 'affiché dans l’écran d’édition et dans le fichier exporté')),
        line('FICHIER PROJET', btn('EXPORTER (.json)', async () => {
            try { download(new Blob([await CTRL.projectJSON()], { type: 'application/json' }), ((ST.projet || 'projet').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'projet') + '.json'); }
            catch (e) { console.error(e); toast('EXPORT IMPOSSIBLE : ' + e.message); }
          }),
          btn('IMPORTER', () => pickFile('.json,application/json', async (t) => { try { await CTRL.loadProject(t); toast('PROJET CHARGÉ'); } catch (e) { console.error(e); toast('FICHIER ILLISIBLE : ' + e.message); } }))),
        line('DOSSIER TAMBOUR', fold, typeof DOSSIER !== 'undefined' && DOSSIER.available ? btn('TOUT RANGER DANS LE DOSSIER', async () => { const n = await DOSSIER.exportAll(); toast(n + ' FICHIERS RANGÉS DANS TAMBOUR'); }) : null,
          typeof DOSSIER !== 'undefined' && DOSSIER.available ? btn('REPRENDRE CE QUI A ÉTÉ DÉPOSÉ', async () => { const n = await DOSSIER.importAll(); toast(n + ' ÉLÉMENTS REPRIS DU DOSSIER'); }) : null),
        line('EXPORT AUDIO', seg([1, 2, 4, 8, 16].map((n) => ({ n: n + (n > 1 ? ' MESURES' : ' MESURE'), v: n })), bars.v, (v) => { bars.v = v; }),
          btn('EXPORTER EN WAV', async () => {
            const sec = bars.v * 4 * 60 / TB.S.bpm + 1.5;
            st.textContent = 'RENDU EN COURS…';
            try { const b = await TB.render(sec, { pattern: true }); download(TB.wav(b), 'tambour5-' + bars.v + 'mesures.wav'); st.textContent = 'WAV PRÊT · ' + sec.toFixed(1) + ' s'; }
            catch (e) { st.textContent = 'ERREUR : ' + e.message; }
          }), st),
        line('NOUVEAU', btn('MOTIF DE DÉMO', () => { TB.seq.demo(); TB.save(); toast('MOTIF DE DÉMO'); }),
          btn('NOUVEAU PROJET…', (e) => pop(e.currentTarget || null, (p) => {
            p.append(h('div', { class: 'pop-t' }, 'REPARTIR DES SONS ET DU MOTIF D’ORIGINE ?'), h('div', { class: 'pop-v' }, 'Annuler (↶) permet de revenir en arrière.'),
              h('div', { class: 'pop-row' }, pbtn('OUI', () => { TB.commit(); TB.load({ bpm: 120, kit: TB.defaults.kit(), pat: TB.defaults.pat() }); if (typeof AUTO !== 'undefined' && AUTO.resetManual) AUTO.resetManual(); CTRL.syncFromPattern(); TB.save(); UI.closePop(); toast('NOUVEAU PROJET'); }, 'warn'), pbtn('NON', UI.closePop)));
          }), 'warn')),
        bk.el
      ];
    },
    mapping() { return typeof MAPPING !== 'undefined' ? MAPPING.panel({ h, line, btn, seg, toast, live: (f) => live.push(f), pickFile, download }) : [h('p', { class: 'rpara' }, 'Mode mapping absent.')]; },
    // [ESSAI MANETTES] ce que l'appareil voit des manettes et des claviers USB, rien n'est affecté (ui-manettes.js)
    manettes() { return typeof MANETTES !== 'undefined' ? MANETTES.panel({ line, btn, live: (f) => live.push(f) }) : [h('p', { class: 'rpara' }, 'Essai des manettes absent.')]; },
    // [EMP-16] la façade du contrôleur et ce que TAMBOUR fait de chaque message (ui-emp16.js)
    emp16() { return typeof EMP16 !== 'undefined' ? EMP16.panel({ h, line, btn, toast, ouvrir: open }) : [h('p', { class: 'rpara' }, 'Surface EMP-16 absente.')]; },
    // [DÉVELOPPEUR] tests de stabilité du moteur, journal, rapport (ui-dev.js)
    dev() { return typeof DEV !== 'undefined' ? DEV.panel({ line, btn, live: (f) => live.push(f) }) : [h('p', { class: 'rpara' }, 'Outils développeur absents.')]; },
    aide() {
      const t = (a, b) => h('div', { class: 'mrow smc' }, h('span', {}, a), h('span', {}, b));
      // [BULLES] il n'y a plus de bulles d'info du tout : ni au clic, ni au survol, ni à l'appui long. Le réglage
      // « BULLES D'AIDE » a donc disparu de cette page (les libellés des boutons suffisent).
      return [h('div', { class: 'maps' },
        t('GLISSER', 'molettes et faders : glisser vers le haut ou le bas (la molette suit le doigt, elle ne saute pas)'),
        t('DEUX DOIGTS / MAJ', 'réglage fin pendant qu’on glisse'),
        t('DOUBLE TAP', 'valeur par défaut'),
        t('MIDI LEARN', 'touche LEARN de la barre (ou la ligne MODE APPRENTISSAGE) : touchez le réglage, puis bougez le contrôle MIDI ; sans menu d’appui long'),
        t('MATRICE 8×8', 'tap = allumer / éteindre · glisser le long de la rangée = peindre · vers le haut = accent · appui long = accent · SEQ : toucher = choisir le pas, molettes = ses réglages'),
        t('PADS (BRANCHÉ)', 'JOUER (tenir pour les notes longues) · STYLE (appui long : choix du style) · ALÉA · MOTIF'),
        t('ÉCRAN D’ÉDITION', 'ÉDITION (ou Tn) ouvre les sons (styles, presets, texte chanté) · ◀ ▶ change de page · EFFETS édite le delay, la réverb, le master'),
        t('CLAVIER', 'espace = lecture/stop · Ctrl/Cmd+Z = annuler · Maj+Ctrl/Cmd+Z = rétablir · Échap = fermer'),
        t('ENREGISTRER', '● arme l’enregistrement (▶ ou une note le lance) : notes et gestes s’écrivent jusqu’à ce qu’on réappuie · ∿● (⏸ du SMC) enregistre tant qu’on le tient, puis rejoue'),
        t('AUTOMATIONS', 'enregistrées à la volée (∿● tenu, ou ● armé) : tout geste touché devient une courbe, rejouée dès qu’on relâche'),
        t('EFFETS', 'page EFFETS : 16 effets de jeu sur tout le mix (doigt posé = effet, hauteur = réglage) · page ÉDITION, FX PISTE : les effets de chaque piste'),
        t('PAGES', 'les onglets du haut (ou les touches 1–6) choisissent la page ; le SMC suit, et inversement (⏪ puis un carré sur le SMC)'),
        t('SHIFT', 'maintenir la touche SHIFT de la barre ou la flèche ▶ du SMC : ▶ allume ou éteint le métronome, ↶ rétablit, les flèches font la rangée S de la page ; chaque page du SMC a aussi sa couche SHIFT personnalisable dans RÉGLAGES › MAPPING')),
        h('p', { class: 'rpara' }, 'TAMBOUR·5 · moteur + interface tactile · GPL-3.0')];
    }
  };

  function open(sec) {
    if (!R[sec]) sec = 'role';
    if (typeof MIDI !== 'undefined' && MIDI.setMonitor) MIDI.setMonitor(sec === 'midi' && adv);
    cur = sec; ST.regSection = sec; live = []; body.textContent = '';
    for (const [k] of SECTIONS) if (keys[k]) keys[k].setOn(k === sec);
    body.append(h('div', { class: 'rtitle' }, SECTIONS.find((s) => s[0] === sec)[1]), ...R[sec]().filter(Boolean));
    body.scrollTop = 0;
  }
  function build() {
    const nav = h('nav', { class: 'rnav' });
    for (const [k, n] of SECTIONS) { const b = key(170, 52, 'key_wide', 'key_wide_on', n); press(b, { tap: () => open(k) }); keys[k] = b; nav.append(b); }
    body = h('div', { class: 'rbody' });
    const el = h('section', { class: 'scr reg' }, nav, h('div', { class: 'rscreen' }, body, h('div', { class: 'rglass' })));
    ETAT.abonner((what) => { if (what === 'midi') rev = -1; });
    return {
      el,
      frame() { if (rev === -1 && cur) { rev = 0; if (cur === 'midi' || cur === 'pages') open(cur); } for (const f of live) f(); },
      enter() { open(ST.regSection === 'smc' ? 'pages' : ST.regSection && R[ST.regSection] ? ST.regSection : 'role'); },
      exit() { if (typeof MIDI !== 'undefined' && MIDI.setMonitor) MIDI.setMonitor(false); }
    };
  }

  // ---------- inventaire de TOUTES les cibles réglables ----------
  // Une seule liste pour l'apprentissage MIDI (le sélecteur ci-dessous) ET pour RÉGLAGES › MAPPING : chaque groupe
  // dit d'où il vient (src : 'sel' = piste choisie, '0'–'7' = une piste, 'fx', 'gen') pour que le sélecteur garde
  // ses onglets. Tout ce que CTRL sait régler ou déclencher doit y être : réglages de chaque piste (toutes les pages),
  // effets et sortie, macros, effets de jeu, général, transport, pages, séquences, matrice, clavier, boutons.
  function cibles() {
    const G = [];
    const add = (src, g, items) => G.push({ src, g, items: items.filter((x) => Array.isArray(x) && x[0]) });
    add('sel', 'PISTE CHOISIE (SUIT LA SÉLECTION)', [['lvl:sel', 'NIVEAU'], ['cut:sel', 'FILTRE'], ['send:sel', 'ENVOI FX'], ['res:sel', 'RÉSONANCE (SYNTHÉS)']]);
    add('sel', 'MOLETTES DE L’ÉCRAN D’ÉDITION (SUIVENT LA PAGE)', [...Array(8)].map((_, k) => ['slot:' + k, 'MOLETTE ' + (k + 1)]));
    add('fx', 'EFFETS ET SORTIE', Object.keys(PARAMS.FX).map((k) => ['fx:' + k, PARAMS.FX[k].lbl]));
    add('fx', 'MACROS (4 PAR PISTE)', [...Array(8)].flatMap((_, i) => [0, 1, 2, 3].map((k) => ['mac:' + i + ':' + k, 'T' + (i + 1) + ' MACRO ' + (k + 1)])));
    add('fx', 'EFFETS DE JEU : LANCER (TENIR)', [...Array(16)].map((_, k) => ['pfx:' + k, TB.pfx.name(k)]));
    add('fx', 'EFFETS DE JEU : RÉGLAGE', [...Array(16)].map((_, k) => ['pfxx:' + k, TB.pfx.name(k)]));
    add('fx', 'EFFETS DE JEU : COMMANDES', [['pfxpage:0', 'PAGE STRAWBERRY'], ['pfxpage:1', 'PAGE VANILLA'], ['pfxhold', 'HOLD'], ['pfxkill', 'TOUT COUPER']]);
    add('gen', 'GÉNÉRAL', [['bpm', 'TEMPO'], ['shuf', 'SHUFFLE'], ['grv', 'GROOVE']]);
    add('gen', 'MORPHING (FADERS)', [...Array(8)].map((_, i) => ['morph:' + i, 'T' + (i + 1) + ' · MORPH A → B']));
    add('gen', 'TRANSPORT ET NAVIGATION', [['playstop', 'LECTURE / STOP'], ['play', 'LECTURE'], ['stop', 'STOP'], ['rec', 'ENREGISTREMENT À LA VOLÉE (●)'], ['undo', 'ANNULER'], ['redo', 'RÉTABLIR'],
      ['sel:-1', 'PISTE PRÉCÉDENTE'], ['sel:+1', 'PISTE SUIVANTE'], ['page:-1', 'PAGE D’ÉDITION ◀'], ['page:+1', 'PAGE D’ÉDITION ▶'], ['fxmode', 'PAGE EFFETS']]);
    add('gen', 'PAGES', PAGES.LIST.map((id, k) => ['pg:' + id, '■' + (k + 1) + ' ' + PAGES.name(id)]).concat([['pg:-1', 'PAGE PRÉCÉDENTE'], ['pg:+1', 'PAGE SUIVANTE']]));
    add('gen', 'ENREGISTREMENT ET PAS', [['recv', 'ENREGISTREMENT À LA VOLÉE (TENIR)'], ['metro', 'MÉTRONOME'], ['trkfx:sel', 'EFFETS DE LA PISTE CHOISIE'], ['res:-1', 'RÉSOLUTION ◀'], ['res:+1', 'RÉSOLUTION ▶'], ['double', '×2']]);
    add('gen', 'SÉQUENCES ET TRANSPOSITION', [...Array(64)].map((_, k) => ['seqslot:' + k, 'SÉQUENCE ' + (k + 1)]).concat([['transp:-1', 'TRANSPOSER −1'], ['transp:+1', 'TRANSPOSER +1'], ['transp:-12', 'OCTAVE −'], ['transp:+12', 'OCTAVE +'], ['transp:0', 'TRANSPOSITION 0']]));
    add('gen', 'MATRICE, CLAVIER ET BOUTONS', [['matmode:0', 'MATRICE MOTIF'], ['matmode:1', 'MATRICE SEQ'], ['matmode:2', 'MATRICE MÉMOIRE'], ['matmode:3', 'MATRICE CHAÎNE'], ['matmode:4', 'MATRICE COUCHES'], ['matmode:5', 'MATRICE PATTERN'], ['matmode:6', 'MATRICE SONG'], ['matmode:7', 'MATRICE SMART KEY'],
      ['kboct:-1', 'CLAVIER OCTAVE −'], ['kboct:+1', 'CLAVIER OCTAVE +'], ['kbpin', 'CLAVIER ÉPINGLÉ'], ['fn1', 'PAGE A / PAGE B'], ['fn2', 'SHIFT · AFFICHAGE DES 8 BOUTONS']]);
    for (let i = 0; i < 8; i++) {
      const s = String(i);
      add(s, 'BOUTONS DE LA PISTE', [['trig:' + i, 'JOUER'], ['mute:' + i, 'SOURDINE'], ['solo:' + i, 'SOLO'], ['arm:' + i, 'ENREGISTREMENT'], ['sel:' + i, 'SÉLECTIONNER'],
        ['rstyle:' + i, 'SON DANS LE STYLE'], ['rfull:' + i, 'TOUT ALÉATOIRE'], ['rpat:' + i, 'MOTIF ALÉATOIRE'], ['preset:' + i + ':-1', 'PRESET ◀'], ['preset:' + i + ':+1', 'PRESET ▶']]);
      for (const pg of PARAMS.pages(i)) add(s, pg.n, pg.k.filter(Boolean).map((k) => { const id = k.indexOf(':') >= 0 ? k : 'p:' + i + ':' + k, m = CTRL.meta(id); return [id, m ? m.lbl : k]; }));
    }
    return G;
  }
  // ---------- choix d'une cible pour une nouvelle affectation ----------
  function targetPicker(anchor) {
    const TOUT = cibles();
    pop(anchor, (p) => {
      p.classList.add('picker');
      p.append(h('div', { class: 'pop-t' }, 'NOUVELLE AFFECTATION · CHOISISSEZ LA CIBLE'));
      const srcs = h('div', { class: 'pk-src' }), list = h('div', { class: 'pk-list' });
      p.append(h('div', { class: 'pk' }, srcs, list));
      const go = (id) => { UI.closePop(); MIDI.learnStart(id); };
      const item = (id, label) => { const b = h('button', { class: 'pk-i' }, label || CTRL.label(id)); press(b, { tap: () => go(id) }); return b; };
      const group = (title, ids) => { list.append(h('div', { class: 'pop-s' }, title)); const g = h('div', { class: 'pk-g' }); ids.forEach((x) => g.append(Array.isArray(x) ? item(x[0], x[1]) : item(x))); list.append(g); };
      const show = (s) => {
        list.textContent = ''; [...srcs.children].forEach((c) => c.classList.toggle('on', c._s === s));
        TOUT.filter((g) => g.src === s).forEach((g) => group(g.g, g.items));
      };
      const src = (s, n) => { const b = h('button', { class: 'pk-s' }, n); b._s = s; press(b, { tap: () => show(s) }); srcs.append(b); };
      src('sel', 'PISTE CHOISIE'); for (let i = 0; i < 8; i++) src(String(i), 'T' + (i + 1) + ' ' + TB.NAMES[i]); src('fx', 'EFFETS'); src('gen', 'GÉNÉRAL');
      show('sel');
    });
  }
  // section précédente / suivante (◀ ▶ du SMC dans la page RÉGLAGES)
  function step(d) { const k = SECTIONS.findIndex((x) => x[0] === cur); open(SECTIONS[(k + d + SECTIONS.length) % SECTIONS.length][0]); }
  return { build, cibles, open: (s) => { if (body) open(s); }, step: (d) => { if (body) step(d); } };
})();
