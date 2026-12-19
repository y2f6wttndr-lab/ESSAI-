/* TAMBOUR·5 — interface : SKINS (v3, étape 3). Skins fournis : PHOTORÉALISTE GA-1, NUIT, PLAT ET LÉGER, CYBER.
 * Un skin perso = un skin de base + ses couleurs (fond, touches, touche allumée, texte, accent) + une image de fond facultative.
 * Rangés dans le grand stockage (document « skins ») ; le skin en cours est retenu par l'appareil ; un rôle peut avoir son skin.
 * Aperçu immédiat, sans redémarrer. Réglages : RÉGLAGES › APPARENCE.
 * Skins générés (outils/skin.py, listés dans skins/packs.js) : le skin photoréaliste avec toutes ses images repeintes ;
 * les url() des feuilles de style et les <img> déjà posées sont redirigées vers le dossier du skin, et remises en place après.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const SKIN = (() => {
  'use strict';
  const KEY = 'tambour5.skin', CL = ['sk-nuit', 'sk-plat', 'sk-cyber', 'sk-faceplate'];
  const BUILT = [
    { id: 'photo', n: 'PHOTORÉALISTE GA-1', base: '', d: 'Le skin d’origine : touches, potards et façade rendus en 3D.' },
    { id: 'nuit', n: 'NUIT', base: 'sk-nuit', d: 'La façade baissée, les écrans gardent leur éclat : pour la scène.' },
    { id: 'plat', n: 'PLAT ET LÉGER', base: 'sk-plat', d: 'Sans rendus photo ni reflets : le plus lisible et le plus léger pour les vieux iPad.' },
    { id: 'cyber', n: 'CYBER', base: 'sk-cyber', d: 'Nuit violette, touches cerclées de néon.' }, 
    { id: 'faceplate', n: 'FACEPLATE PORTRAIT', base: 'sk-faceplate', d: 'La façade portrait réelle : boîtier, écran et quatre tranches en bas, comme l’objet. Passe l’app en mode 4 PISTES portrait.' }
  ];
  const PRIS = new Set(BUILT.map((s) => s.id));
  (window.TB_PACKS || []).forEach((p) => {
    if (!p || !/^[a-z0-9][a-z0-9-]{0,30}$/.test(p.id || '') || PRIS.has(p.id) || !Array.isArray(p.files)) return;
    PRIS.add(p.id); BUILT.push({ id: p.id, n: String(p.n || p.id).toUpperCase().slice(0, 28), base: '', d: String(p.d || 'Skin généré.') + ' (Généré par outils/skin.py.)', pack: p });
  });
  const VARS = [['--sk-bg', 'FOND'], ['--sk-key', 'TOUCHES'], ['--sk-key-on', 'TOUCHE ALLUMÉE'], ['--sk-txt', 'TEXTE'], ['--sk-acc', 'ACCENT']];
  let mine = [], cur = 'photo';
  const all = () => BUILT.concat(mine), get = (id) => all().find((s) => s.id === id) || BUILT[0];
  const persist = () => TB.lib.doc.put('skins', mine).catch(() => {});
  // [PORTRAIT] le skin FACEPLATE PORTRAIT ne touche plus au réglage MODE 4 PISTES : sa classe sk-faceplate suffit
  // (ui-quatre.js). Une ancienne version y écrivait « oui » et, le skin quitté, l'app restait en portrait : on
  // répare une seule fois l'état laissé ainsi (les réglages faits ensuite sont gardés).
  const K_REPARE = 'tambour5.p4mode.repare';
  function reparerPortrait() {
    // [ROTATION] plus rien à réparer : le défaut est AUTO (l'app suit l'iPad), la migration est faite par controle.js
    try { STORE.ecrireTexte(K_REPARE, '1'); } catch (e) { /* rien */ }
  }
  // ---------- skins générés : redirection des images ----------
  const PREF = 'interface/skins/', touched = [];
  let packOn = null, packVars = [];
  const RE_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
  function setPack(P) {
    if ((P && P.id) === (packOn && packOn.id)) return;
    const R = document.documentElement;
    for (const o of touched) { try { o.st.setProperty(o.p, o.v, o.pr); } catch (e) { /* rien */ } }
    touched.length = 0; packVars.forEach((v) => R.style.removeProperty(v)); packVars = [];
    packOn = P || null;
    const set = P ? new Set(P.files) : null, base = P ? PREF + P.id + '/img/' : '';
    window.TB_PACK = P ? { id: P.id, base, has: (n) => set.has(n) } : null;
    if (P) {
      const IMGA = new URL(UI.IMG, location.href).href, BASEA = new URL(base, location.href).href;
      const fix = (val, href) => { let hit = false; const out = val.replace(RE_URL, (m, q, u) => {
        if (/^data:/i.test(u)) return m; let a; try { a = new URL(u, href).href; } catch (e) { return m; }
        if (!a.startsWith(IMGA)) return m; const n = decodeURI(a.slice(IMGA.length)); if (!set.has(n)) return m;
        hit = true; return 'url("' + BASEA + n + '")'; }); return hit ? out : null; };
      const swap = (st, p, href) => { const v = st.getPropertyValue(p); if (!v || v.indexOf('url(') < 0) return; const nv = fix(v, href); if (nv == null) return;
        const pr = st.getPropertyPriority(p); touched.push({ st, p, v, pr }); st.setProperty(p, nv, pr); };
      const walk = (rules, href) => { for (const r of rules) {
        if (r.style) { const st = r.style, names = []; for (let i = 0; i < st.length; i++) names.push(st[i]);
          names.forEach((p) => swap(st, p, href));
          // raccourci écrit avec var() : ses propriétés longues sont vides, la valeur est dans le raccourci
          ['background', 'border-image', 'mask', '-webkit-mask'].forEach((p) => { const v = st.getPropertyValue(p); if (v && v.indexOf('var(') >= 0) swap(st, p, href); }); }
        if (r.cssRules) walk(r.cssRules, href); } };
      for (const sh of document.styleSheets) { let rules = null; try { rules = sh.cssRules; } catch (e) { continue; } if (rules) walk(rules, sh.href || location.href); }
      for (const v in (P.vars || {})) { if (/^--[a-z0-9-]+$/.test(v)) { R.style.setProperty(v, P.vars[v]); packVars.push(v); } }
    }
    // images déjà posées dans la page
    document.querySelectorAll('img').forEach((im) => {
      const s0 = im.getAttribute('src') || ''; let n = null;
      if (s0.startsWith(UI.IMG)) n = s0.slice(UI.IMG.length); else { const m = s0.match(/^interface\/skins\/[^/]+\/img\/(.+)$/); if (m) n = m[1]; }
      if (n) { const t = UI.src(n); if (t !== s0) im.setAttribute('src', t); }
    });
  }
  function apply(id, demarrage) {
    const S = get(id), R = document.documentElement, avant = cur; cur = S.id; try { STORE.ecrireTexte(KEY, cur); } catch (e) { /* rien */ }
    // [PORTRAIT] quitter la façade : le mode 4 PISTES qu'elle avait forcé revient à AUTO (sinon l'app reste en portrait)
    if (avant === 'faceplate' && cur !== 'faceplate' && typeof ST !== 'undefined' && ST.p4mode === 'oui') { ST.p4mode = 'auto'; if (typeof CTRL !== 'undefined') CTRL.saveSoon(); }
    setPack(S.pack || null);
    // un skin généré choisit aussi l'écran (couleur et style) ; on peut les changer ensuite dans RÉGLAGES › PAGES DU SMC
    if (!demarrage && S.pack && (S.pack.ecran || S.pack.ecranStyle) && typeof CTRL !== 'undefined') {
      if (S.pack.ecran) ST.ecran = S.pack.ecran; if (S.pack.ecranStyle) ST.ecranStyle = S.pack.ecranStyle; CTRL.saveSoon(); UI.kitRev++;
    }
    CL.forEach((c) => R.classList.toggle(c, c === S.base));
    VARS.forEach(([v]) => R.style.removeProperty(v)); R.style.removeProperty('--sk-img'); R.style.removeProperty('--amb');
    if (S.vars) for (const v in S.vars) R.style.setProperty(v, S.vars[v]);
    if (S.vars && S.vars['--sk-acc']) R.style.setProperty('--amb', S.vars['--sk-acc']);
    else if (typeof CTRL !== 'undefined' && CTRL.applyEcran) CTRL.applyEcran();   // la couleur d'écran choisie reste
    if (typeof CTRL !== 'undefined' && CTRL.applyFondEcran) CTRL.applyFondEcran();   // le fond d'écran choisi reste
    if (S.img) R.style.setProperty('--sk-img', 'url(' + S.img + ')');
    // [PORTRAIT] la façade n'écrit plus p4mode dans les réglages : sa classe sk-faceplate suffit à ui-quatre.js
    if (typeof QUATRE !== 'undefined') QUATRE.check();   // le nouveau skin s'applique tout de suite (portrait ou paysage)
  }
  async function boot() {
    try { cur = STORE.lireTexte(KEY) || 'photo'; } catch (e) { cur = 'photo'; }
    apply(cur, true);   // tout de suite (skins fournis), puis une seconde fois quand les skins perso sont lus
    try { const d = await TB.lib.doc.get('skins'); if (Array.isArray(d)) mine = d; } catch (e) { /* rien */ }
    apply(cur, true);
  }
  function copy(id, name) {
    const S = get(id), cs = getComputedStyle(document.documentElement), vars = Object.assign({}, S.vars || {});
    VARS.forEach(([v]) => { if (!vars[v]) vars[v] = cs.getPropertyValue(v).trim(); });
    const C = { id: 's' + Date.now().toString(36), n: String(name || S.n + ' (COPIE)').toUpperCase().slice(0, 28), base: S.base || 'sk-plat', d: 'Skin perso, copié de ' + S.n + '.', vars, img: S.img || '' };
    mine.push(C); persist(); return C;
  }
  function edit(id, o) { const S = mine.find((s) => s.id === id); if (!S) return; if (o.vars) S.vars = Object.assign({}, S.vars, o.vars); if (o.img != null) S.img = o.img; if (o.base) S.base = o.base; persist(); if (cur === id) apply(id); }
  function del(id) { mine = mine.filter((s) => s.id !== id); persist(); if (cur === id) apply('photo'); }
  setTimeout(boot, 0);
  return { BUILT, VARS, apply, copy, edit, del, list: all, get, cur: () => cur, reparerPortrait, isMine: (id) => mine.some((s) => s.id === id) };
})();
