/* TAMBOUR·5 — interface : RÔLES (v3, étape 1). Un rôle = ce que montre cet iPad : les pages de la barre du bas, les boutons
 * MÉMOIRE / DJ / PADS, l'écran de départ, le mode ÉCO. Rôles fournis (copiables) et rôles perso, rangés dans le grand stockage
 * (document « roles ») ; le rôle en cours est retenu par l'appareil (localStorage) et repris au démarrage.
 * Choisir : RÉGLAGES › RÔLE, ou appui long sur l'afficheur BPM. Les rôles fournis sont les modules de modules.js.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const ROLE = (() => {
  'use strict';
  const KEY = 'tambour5.role';
  // les rôles fournis viennent du registre des modules (modules.js) : un seul endroit dit ce qu'un iPad fait
  const ALL = MODULES.ALL;
  // start : une page (mix, edit…) ou un écran à part (dj, pads, perso, sampler)
  const BUILT = MODULES.roles();
  // [BUNDLE] une compilation peut verrouiller son rôle (TAMBOUR_BUNDLE_ROLE = rythme | synthe).
  const ROLE_BUILD = (typeof globalThis !== 'undefined' && typeof globalThis.TAMBOUR_BUNDLE_ROLE === 'string'
    && BUILT.some((r) => r.id === globalThis.TAMBOUR_BUNDLE_ROLE)) ? globalThis.TAMBOUR_BUNDLE_ROLE : '';
  let mine = [], cur = ROLE_BUILD || 'rythme', ready = false;
  const all = () => BUILT.concat(mine);
  const liste = () => ROLE_BUILD ? BUILT.filter((r) => r.id === ROLE_BUILD) : all();
  const get = (id) => all().find((r) => r.id === id) || BUILT[0];
  const curId = () => cur;
  const isMine = (id) => mine.some((r) => r.id === id);
  // [BUNDLE] un rôle à liste blanche ne laisse pas ouvrir un écran hors de sa liste (DJ, sampler, PADS, perso…).
  const ecransOK = (tab) => { const R = get(cur); return !R.sons || !Array.isArray(R.ecrans) || R.ecrans.indexOf(tab) >= 0; };
  // [BUNDLE] le moteur ne propose et n'accepte que les sons du rôle (null = rôle historique : tous les sons).
  const perimetre = (R) => {
    if (typeof TB === 'undefined' || !TB.perimetre) return;
    TB.perimetre.set(R && R.sons ? R.sons : null, R && R.kit ? R.kit : null, R && R.routage ? R.routage : null);
    if (R && R.sons) TB.perimetre.normaliser();
  };
  // Avant le chargement du projet (UI.boot appelle TB.restoreLocal avant ROLE.boot) : le rôle de cet iPad est déjà connu.
  if (!ROLE_BUILD) { try { const c = STORE.lireTexte(KEY); if (c) cur = c; } catch (e) { /* rien */ } }
  { const R0 = BUILT.find((r) => r.id === cur); if (R0) perimetre(R0); }

  async function boot() {
    if (!ROLE_BUILD) { try { cur = STORE.lireTexte(KEY) || 'rythme'; } catch (e) { cur = 'rythme'; } }
    try { const d = await TB.lib.doc.get('roles'); if (Array.isArray(d)) mine = d; } catch (e) { /* pas de stockage */ }
    ready = true; apply(cur, { boot: true });
  }
  const persist = () => { TB.lib.doc.put('roles', mine).catch(() => {}); };

  function apply(id, opt = {}) {
    if (ROLE_BUILD && id !== ROLE_BUILD) { if (!opt.boot && typeof UI !== 'undefined') UI.toast('RÔLE VERROUILLÉ POUR CETTE APPLI : ' + ROLE_BUILD); return; }
    let R = get(id);
    // [4 PISTES] pas sur un iPad de niveau C (télécommande, sans son) : ça se règle sur l'iPad piloté
    if (R.quatre && typeof MODULES !== 'undefined' && MODULES.niveau() === 'C') {
      if (!opt.boot) UI.toast('4 PISTES : PAS SUR CET iPAD (NIVEAU C, TÉLÉCOMMANDE SANS SON) · À RÉGLER SUR L’iPAD PILOTÉ'); if (opt.boot) R = get('mini'); else return;
    }
    cur = R.id; try { STORE.ecrireTexte(KEY, cur); } catch (e) { /* rien */ }
    perimetre(R);
    // [4 PISTES] le rôle allume ses 4 pistes (si toutes tournaient) ; en le quittant, les 8 pistes reviennent
    if (R.quatre && !TB.pistes.actives.some((x) => !x)) { TB.pistes.set([0, 1, 2, 3, 4, 5, 6, 7].map((i) => (R.quatre.includes(i) ? 1 : 0))); ST.quatreAuto = 1; CTRL.saveSoon(); }
    else if (!R.quatre && ST.quatreAuto) { TB.pistes.set(null); ST.quatreAuto = 0; CTRL.saveSoon(); }
    ST.rolePages = R.pages.slice();
    const tabs = document.querySelectorAll('.pgk');
    tabs.forEach((b, k) => { b.style.display = R.pages.includes(ALL[k]) ? '' : 'none'; });
    const show = (sel, on) => { const e = document.querySelector(sel); if (e) e.style.display = on ? '' : 'none'; };
    show('.memk', R.keys.includes('mem')); show('.djk:not(.padk):not(.persok)', R.keys.includes('dj') && TB.dj.on); show('.padk', R.keys.includes('pads')); show('.persok', R.keys.includes('perso'));
    // ÉCO : se règle au démarrage du son (il faut relancer)
    if (!!R.eco !== !!TB.eco.on) {
      TB.eco.set(!!R.eco);
      if (!opt.boot) UI.toast('RÔLE ' + R.n + ' : MODE ÉCO ' + (R.eco ? 'ALLUMÉ' : 'ÉTEINT') + ' AU PROCHAIN DÉMARRAGE (RÉGLAGES › AUDIO › RELANCER)');
    }
    if (R.skin && typeof SKIN !== 'undefined') SKIN.apply(R.skin);
    // [TÉLÉCOMMANDE] une seule décision : « PILOTER PAR » (ST.netMode, RÉGLAGES › MIDI). Le rôle ne fait que la PROPOSER
    // au moment où on le choisit ; le démarrage, lui, lit le réglage. Un iPad qui pilote ne reçoit pas — une seule règle.
    if (typeof NET !== 'undefined') {
      if (opt.boot) NET.setTarget(ST.netOut || '');
      else if (R.remote && !ST.netMode) { ST.netMode = true; CTRL.saveSoon(); }
      NET.setMode(!!ST.netMode);
      if (ST.netMode && !opt.boot && !NET.pret()) UI.toast('TÉLÉCOMMANDE : AUCUNE SORTIE MIDI · RÉGLAGES › MIDI › PILOTER PAR');
    }
    if (R.ui && typeof PERSO !== 'undefined' && UI.screens.perso) UI.screens.perso.use(R.ui);
    // [MODULE DJ] coupé : un rôle qui partait sur l'écran DJ part sur le mixeur
    // [LIEN] #portrait / ?p4=oui : revenir sur le MIXEUR, car le mode portrait ne s'applique qu'aux écrans pistes/sampler
    // (sur la page PERSO, qui est un écran paysage, l'app resterait sinon en paysage)
    const lienPortrait = /(^|[#&])portrait\b/i.test(location.hash) || /[?&]p4=oui\b/i.test(location.search);
    const start = (lienPortrait && !document.documentElement.classList.contains('sk-faceplate')) ? 'mix'
      : (UI.screens[R.start] || PAGES.LIST.includes(R.start) ? R.start : 'mix');
    if (!PAGES.LIST.includes(start) && UI.screens[start]) UI.show(start);
    else if (PAGES.LIST.includes(start)) PAGES.go(start, { quiet: true });
    if (!opt.boot) UI.toast('RÔLE : ' + R.n);
    CTRL.emit('state', 'role');
  }
  function copy(id, name) {
    const R = get(id), n = String(name || R.n + ' (COPIE)').toUpperCase().slice(0, 28);
    const C = Object.assign({}, R, { id: 'r' + Date.now().toString(36), n, d: 'Rôle perso, copié de ' + R.n + '.', pages: R.pages.slice(), keys: R.keys.slice() });
    mine.push(C); persist(); return C;
  }
  function edit(id, o) { const R = mine.find((r) => r.id === id); if (!R) return; Object.assign(R, o); persist(); if (cur === id) apply(id, { boot: true }); }
  function del(id) { mine = mine.filter((r) => r.id !== id); persist(); if (cur === id) apply('rythme'); }
  // pages visibles pour le défilement (SMC ◀ ▶ des pages, ⏪ ■n)
  const pageOK = (id) => !ST.rolePages || ST.rolePages.includes(id);
  // [NIVEAUX] premier démarrage du son sur un iPad de niveau B (estimé ou choisi) : on PROPOSE le mode 4 pistes, une seule fois
  function proposer() {
    if (ROLE_BUILD) return;
    try { if (STORE.lireTexte('tambour5.p4propose')) return; } catch (e) { return; }
    if (typeof MODULES === 'undefined' || MODULES.niveau() !== 'B' || cur === 'quatre' || (typeof NET !== 'undefined' && NET.remote)) return;
    const dit = (v) => { try { STORE.ecrireTexte('tambour5.p4propose', v); } catch (e) { /* rien */ } UI.closePop(); };
    UI.pop(null, (p) => {
      p.classList.add('wide');
      p.append(UI.h('div', { class: 'pop-t' }, 'CET iPAD : NIVEAU ' + MODULES.NOMS.B), UI.h('div', { class: 'pop-v' }, 'Pour éviter les craquements, TAMBOUR peut ne faire tourner que 4 pistes, chacune avec le moteur de votre choix (batterie, synthé, échantillons…), en mode ÉCO. Rien n’est imposé : vous pourrez changer dans RÉGLAGES › RÔLE.'),
        UI.h('div', { class: 'pop-row' }, UI.pbtn('PASSER EN 4 PISTES', () => { dit('oui'); apply('quatre'); }), UI.pbtn('GARDER LES 8 PISTES', () => dit('non'))));
    });
  }
  return { ALL, BUILT, boot, apply, proposer, copy, edit, del, list: liste, get, cur: curId, isMine, pageOK, ecransOK, get ready() { return ready; }, get buildRole() { return ROLE_BUILD; } };
})();
