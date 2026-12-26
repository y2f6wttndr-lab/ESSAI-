/* TAMBOUR·5 — interface : écran EFFETS
 * ENVOI : chaque piste (T1–T8) et les retours delay/réverb (RET) passent par les effets de jeu ou vont en direct (toucher = basculer).
 * Pages STRAWBERRY (CRUSH, PITCH, REVERB, STUTTER, FILTER, REVERSE, DIRTY, COMPRESSOR)
 *    et VANILLA (COMB, RING, CUTTER, TALKBOX, VIBROFLANGE, DUB, TEMPO DELAY, GATE) : 8 barres.
 *   APPUI LONG sur le nom d'une barre = choisir son effet parmi les 18 du moteur, ROLL et SLICE compris (TB.pfx.place, voir
 *   moteur/moteur.js : table case → effet gardée avec le projet) ; l'effet déjà sur une autre barre s'échange avec elle.
 *   Poser le doigt sur une barre lance l'effet, la hauteur du doigt le règle, lever le doigt l'arrête (sauf HOLD).
 *   Plusieurs doigts = plusieurs effets à la fois. STUTTER, CUTTER, DUB, TEMPO DELAY se calent sur le tempo ;
 *   PITCH, FILTER et VIBROFLANGE ont deux effets autour du milieu ; GATE = seuil du bus d'effets + raccourcissement des notes (gateMul). Tout ce qu'on joue ici s'enregistre en courbe (∿● ou ●).
 *   ADAPTÉ : charge les positions x des effets pour une famille d'instruments (KICK, CAISSE, CYMBALE, TOMTOM, BASSE).
 * MIX · DOUCEUR · HUMAIN · GROOVE (en-tête) : dosage sec/mouillé de tous les effets, entrée et sortie progressives,
 *   jeu moins mécanique (glissé, dérive, bords adoucis, répétitions qui s'estompent), grille qui suit le shuffle du séquenceur.
 * Page MOTEUR : les effets du moteur à portée de main — MASTERING (préréglage + 4 macros), DELAY BBD, RÉVERB · MASTER,
 *   BUS BATTERIE · RETOURS, puis GROOVE · SWING, SON SIGNATURE et DÉMASQUAGE, puis les pages d'envois (PARAMS.FXPAGES).
 * Un doigt « perdu » par le système (geste iOS, changement d'écran, appli en arrière-plan) relâche l'effet : plus de barre figée.
 * Sur le SMC (page ■6 EFFETS) : M = envoi de la piste, S = sourdine, R = maintenir, carré = jouer (tenir), molette = réglage,
 *   ◀ ▶ = STRAWBERRY / VANILLA, ⏩ = tout couper.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const EFFETS = (() => {
  'use strict';
  const { h, key, press, drag, toast, clamp, pop, pbtn } = UI;
  const PAD = 14, D = Math.PI / 180;
  const bars = [];

  // [CHOIX] l'effet d'une barre se choisit par APPUI LONG sur son nom, en bas de la barre : liste des 18 effets du moteur,
  // ROLL et SLICE compris. Si l'effet choisi est
  // déjà sur une autre barre, les deux barres s'échangent ; sinon il remplace celui de la barre. La table case → effet est
  // tenue par le moteur (TB.pfx.slot) et voyage avec le projet. Les barres concernées s'arrêtent : pas de son par surprise.
  function choisir(k, e) {
    const j = TB.pfx.place(k, e);
    if (typeof PFXC !== 'undefined' && PFXC.forget) { PFXC.forget(k); if (j >= 0 && j !== k) PFXC.forget(j); }
    TB.save(); UI.closePop();
    toast('BARRE ' + ((k % 8) + 1) + ' · ' + TB.pfx.names[e]);
  }
  function menuEffet(k, anchor) {
    pop(anchor, (p) => {
      p.classList.add('wide');
      const cur = TB.pfx.effect(k);
      p.append(h('div', { class: 'pop-t' }, 'BARRE ' + ((k % 8) + 1) + ' · ' + (k < 8 ? 'STRAWBERRY' : 'VANILLA')));
      p.append(h('div', { class: 'pop-s' }, 'CHOISIR L’EFFET DE CETTE BARRE. S’IL EST DÉJÀ SUR UNE AUTRE BARRE, LES DEUX BARRES S’ÉCHANGENT ; SINON IL REMPLACE CELUI DE CETTE BARRE. LES BARRES CONCERNÉES S’ARRÊTENT.'));
      const r = h('div', { class: 'pop-row' });
      TB.pfx.names.forEach((n, e) => r.append(pbtn(n, () => choisir(k, e), cur === e ? 'on' : '')));
      p.append(r);
    });
  }

  // ---------- barres des effets de jeu ----------
  function bar(n) {
    const fill = h('div', { class: 'fxb-fill' }), mark = h('div', { class: 'fxb-mark' }), secs = h('div', { class: 'fxb-secs' });
    const name = h('div', { class: 'fxb-name', role: 'button', 'aria-label': 'Effet de la barre ' + (n + 1) + ' · appui long pour choisir' }), val = h('div', { class: 'fxb-val' }), led = h('i', { class: 'fxb-led' }), hi = h('span', { class: 'fxb-hi' }), lo = h('span', { class: 'fxb-lo' });
    const glass = h('div', { class: 'fxb-glass lcd' }, secs, fill, mark, hi, lo, h('div', { class: 'glare' }));
    const el = h('div', { class: 'fxb', role: 'slider' }, h('div', { class: 'fxb-top' }, led, val), glass, name);
    const B = { n, el, k: -1, e: -1, sig: '' };
    const kOf = () => (ST.pfxPage | 0) * 8 + n;
    press(name, { long: () => menuEffet(kOf(), name) });
    el._tip = () => { const k = kOf(), e = TB.pfx.effect(k), d = PARAMS.PFX[e]; return d.n + ' · ' + (d.t === 'bi' ? 'haut : ' + d.hi + ', bas : ' + d.lo : d.t === 'st' ? 'sections calées sur le tempo' : 'plus haut = plus fort') + '\nDoigt posé = effet, hauteur = réglage, doigt levé = arrêt (sauf HOLD) · appui long sur son nom = changer l’effet de la barre · SMC page EFFETS : carré ' + (n + 1) + ' = jouer, R = maintenir, molette ' + (n + 1) + ' = réglage'; };
    const yToX = (e) => { const r = glass.getBoundingClientRect(); return clamp(1 - (e.clientY - r.top - PAD * UI.scale) / (r.height - 2 * PAD * UI.scale)); };
    let pid = null;
    // relâche l'effet tenu par cette barre (doigt levé, annulé ou perdu)
    B.drop = () => { if (pid == null) return; pid = null; PFXC.release(B.k); };
    glass.style.touchAction = 'none';
    glass.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      // un doigt précédent jamais relâché (iOS l'a perdu) : on le libère au lieu de bloquer la barre
      if (pid != null) { if (pid !== e.pointerId && glass.hasPointerCapture && glass.hasPointerCapture(pid)) return; B.drop(); }
      e.preventDefault(); e.stopPropagation();
      try { glass.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      const k = kOf();
      // effet maintenu (HOLD) : un toucher l'arrête
      if (PFXC.isLatched(k) && TB.pfx.on[k]) { PFXC.latch(k); return; }
      pid = e.pointerId; B.k = k; PFXC.press(k, yToX(e));
    });
    glass.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; PFXC.move(B.k, yToX(e)); });
    const end = (e) => { if (e.pointerId === pid) B.drop(); };
    glass.addEventListener('pointerup', end); glass.addEventListener('pointercancel', end); glass.addEventListener('lostpointercapture', end);
    glass.addEventListener('contextmenu', (e) => e.preventDefault());
    B.frame = () => {
      const k = kOf(), e = TB.pfx.effect(k), d = PARAMS.PFX[e], on = !!TB.pfx.on[k], x = TB.pfx.x[k], lat = PFXC.isLatched(k);
      const sig = k + '|' + e + '|' + on + '|' + x.toFixed(3) + '|' + lat;
      if (sig === B.sig) return; const changed = B.k0 !== k || B.e0 !== e; B.sig = sig; B.k0 = k; B.e0 = e;
      if (changed) {
        name.textContent = d.n; secs.textContent = ''; hi.textContent = d.t === 'bi' ? '▲ ' + d.hi : ''; lo.textContent = d.t === 'bi' ? '▼ ' + d.lo : '';
        el.classList.toggle('bi', d.t === 'bi'); el.classList.toggle('st', d.t === 'st');
        if (d.t === 'st') d.L.forEach((l, j) => secs.append(h('div', { class: 'fxb-sec', style: `bottom:${(j / d.L.length * 100).toFixed(2)}%;height:${(100 / d.L.length).toFixed(2)}%` }, h('span', {}, l))));
      }
      el.classList.toggle('on', on); el.classList.toggle('held', lat);
      const y = (x * 100).toFixed(2);
      if (d.t === 'bi') { const a = Math.min(x, 0.5), b = Math.max(x, 0.5); fill.style.bottom = (a * 100).toFixed(2) + '%'; fill.style.height = ((b - a) * 100).toFixed(2) + '%'; }
      else { fill.style.bottom = '0'; fill.style.height = y + '%'; }
      mark.style.bottom = y + '%';
      val.textContent = PARAMS.pfxText(e, x);
      if (d.t === 'st') [...secs.children].forEach((s, j) => s.classList.toggle('cur', j === Math.min(d.L.length - 1, Math.floor(x * d.L.length))));
    };
    return B;
  }
  // tous les doigts posés sur les barres sont relâchés (écran quitté, appli en arrière-plan)
  function dropAll() { for (const B of bars) B.drop(); }

  // ---------- potard (page MOTEUR) ----------
  function arcPath(a, b, r = 17, c = 23) {
    if (Math.abs(b - a) < 0.002) return '';
    const s = (-135 + 270 * Math.min(a, b)) * D, e = (-135 + 270 * Math.max(a, b)) * D, L = e - s > Math.PI ? 1 : 0;
    return `M${(c + r * Math.sin(s)).toFixed(2)} ${(c - r * Math.cos(s)).toFixed(2)} A${r} ${r} 0 ${L} 1 ${(c + r * Math.sin(e)).toFixed(2)} ${(c - r * Math.cos(e)).toFixed(2)}`;
  }
  function knob(size, cls) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), sz = String(size || 74);
    svg.setAttribute('viewBox', '0 0 46 46'); svg.setAttribute('width', sz); svg.setAttribute('height', sz); svg.setAttribute('class', 'ak-svg');
    const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const x in a) e.setAttribute(x, a[x]); svg.append(e); return e; };
    mk('circle', { cx: 23, cy: 23, r: 17, fill: 'none', stroke: CTRL.rgba('.22'), 'stroke-width': 3 });
    const arc = mk('path', { fill: 'none', stroke: CTRL.amb(), 'stroke-width': 3, 'stroke-linecap': 'round' }), tick = mk('path', { stroke: CTRL.amb(), 'stroke-width': 2.5, 'stroke-linecap': 'round' });
    const lab = h('div', { class: 'fxk-l' }), val = h('div', { class: 'fxk-v' });
    const cell = h('div', { class: 'fxk ' + (cls || ''), role: 'slider' }, lab, svg, val);
    cell._id = null; cell._last = null;
    // potard : glisser ; réglage à choix (MARCHE, préréglage, envoi…) : un toucher passe au choix suivant.
    // Un réglage marqué « bascule » (deux états autour d’une valeur neutre) bascule entre les deux au toucher.
    drag(cell, () => cell._id, { range: 190, tap: () => {
      const id = cell._id, m = id && CTRL.meta(id); if (!m) return;
      if (m.type === 'enum') { const n = PARAMS.count(m), x = CTRL.get01(id), i = Math.round(x * (n - 1)); CTRL.set01(id, ((i + 1) % n) / Math.max(1, n - 1), 'ui'); CTRL.gestureEnd(); }
      else if (m.bascule) { CTRL.set01(id, CTRL.get01(id) > 0.5 ? 0.5 : 1, 'ui'); CTRL.gestureEnd(); }
    } });
    cell.set = (id) => { cell._id = id; cell._last = null; };
    cell.sync = () => {
      const id = cell._id;
      if (!id) { if (cell._last !== 'x') { cell._last = 'x'; arc.setAttribute('d', ''); tick.setAttribute('d', ''); lab.textContent = ''; val.textContent = ''; cell.classList.add('empty'); } return; }
      const x = CTRL.get01(id), t = CTRL.text(id), m = CTRL.meta(id), l = m ? m.lbl : '';
      // [MIROIR] un réglage bipolaire (min < 0 < max) ou marqué « bip » (valeur neutre au centre, ex. BASS / AIGU)
      // affiche son arc depuis le centre : à gauche pour une baisse, à droite pour une hausse, vide au neutre.
      const bip = !!(m && (m.bip || (m.min < 0 && m.max > 0))), sig = x.toFixed(4) + t + l + (bip ? 'b' : '');
      if (sig === cell._last) return; cell._last = sig; cell.classList.remove('empty');
      arc.setAttribute('d', arcPath(bip ? 0.5 : 0, x)); const a = (-135 + 270 * x) * D; tick.setAttribute('d', `M23 23 L${(23 + 9 * Math.sin(a)).toFixed(1)} ${(23 - 9 * Math.cos(a)).toFixed(1)}`);
      lab.textContent = l; val.textContent = t;
    };
    return cell;
  }

  function build() {
    // ---- en-tête : pages, HOLD, TOUT COUPER, effets en cours ----
    const pg = [key(126, 44, 'k_sel', 'k_sel_on', 'STRAWBERRY', { aria: 'Page STRAWBERRY' }), key(126, 44, 'k_sel', 'k_sel_on', 'VANILLA', { aria: 'Page VANILLA' })];
    pg.forEach((b, k) => press(b, { tap: () => { ST.fxView = 'bars'; CTRL.fire('pfxpage:' + k); } }));
    const eng = key(126, 44, 'k_sel', 'k_sel_on', 'MOTEUR', { aria: 'Effets du moteur : mastering, delay, réverb, bus' });
    press(eng, { tap: () => { ST.fxView = ST.fxView === 'moteur' ? 'bars' : 'moteur'; ST.dirty = true; } });
    const hold = key(86, 44, 'k_sel', 'k_sel_on', 'HOLD', { aria: 'HOLD : les effets restent lancés après le relâché' });
    press(hold, { tap: () => CTRL.fire('pfxhold') });
    const kill = key(120, 44, 'k_sel', 'k_sel_on', 'TOUT COUPER', { aria: 'Arrêter tous les effets de jeu' });
    press(kill, { tap: () => CTRL.fire('pfxkill') });
    const adapt = key(96, 44, 'k_sel', 'k_sel_on', 'ADAPTÉ', { aria: 'Charger les positions des effets adaptées à une famille d’instruments' });
    press(adapt, { tap: () => {
      if (typeof FXPRESETS === 'undefined') return;
      pop(adapt, (p) => {
        p.classList.add('wide');
        p.append(h('div', { class: 'pop-t' }, 'RÉGLAGES ADAPTÉS'));
        p.append(h('div', { class: 'pop-s' }, 'CHOISIR LA FAMILLE D’INSTRUMENTS. LES POSITIONS X DES EFFETS SONT CHARGÉES SANS CHANGER LEUR PLACEMENT DANS LES BARRES.'));
        const r = h('div', { class: 'pop-row' });
        for (const f of FXPRESETS.familles) r.append(pbtn(f.n, () => { if (FXPRESETS.appliquer(f.id)) { UI.closePop(); toast('RÉGLAGES ' + f.n + ' CHARGÉS'); } }, ''));
        p.append(r);
      });
    } });
    const info = h('div', { class: 'fx-info lcd' }, h('span', {}, ''), h('div', { class: 'glare' }));
    // jeu des effets : MIX (sec/mouillé), DOUCEUR (entrée/sortie), HUMAIN, GROOVE (shuffle)
    const play = ['pfxp.mix', 'pfxp.att', 'pfxp.hum', 'pfxp.sw'].map((k) => { const c = knob(40, 'fxm'); c.set('fx:' + k); return c; });
    const head = h('div', { class: 'fx-head' }, ...pg, eng, hold, kill, adapt, h('div', { class: 'fx-play' }, ...play), info);

    // ---- envois : chaque piste (et les retours) passe par les effets de jeu ou va en direct ----
    const sends = [...Array(9)].map((_, k) => {
      const b = h('button', { class: 'chip fx-send', 'aria-label': k < 8 ? 'Envoi de la piste ' + (k + 1) + ' aux effets de jeu' : 'Envoi des retours delay et réverb aux effets de jeu' });
      press(b, { tap: () => CTRL.fire('pfxs:' + k), id: 'pfxs:' + k });
      b._tip = () => (k < 8 ? 'T' + (k + 1) + ' ' + TB.NAMES[k] : 'RETOURS DELAY · RÉVERB') + ' : plein = passe par les effets de jeu, vide = direct (les effets ne la touchent pas)';
      return b;
    });
    const sendRow = h('div', { class: 'fx-sends' }, h('span', { class: 'fx-sends-l' }, 'ENVOI AUX EFFETS'), ...sends,
      h('button', { class: 'chip fx-send-all', 'aria-label': 'Toutes les pistes aux effets' }, 'TOUT'));
    press(sendRow.lastChild, { tap: () => { const all = ETAT.kit.pfxs.slice(0, 8).every((x) => x); for (let k = 0; k < 8; k++) TB.pfx.send(k, !all); CTRL.commitSoon(); toast(all ? 'AUCUNE PISTE AUX EFFETS' : 'TOUTES LES PISTES AUX EFFETS'); } });

    // ---- barres ----
    const row = h('div', { class: 'fx-bars' });
    for (let n = 0; n < 8; n++) { const B = bar(n); bars.push(B); row.append(B.el); }

    // ---- page MOTEUR : un onglet par page d'effets globaux (PARAMS.FXPAGES), 8 potards, mesures du mastering ----
    // [PAGES] la liste vient de PARAMS.FXPAGES : MASTERING · DELAY BBD · RÉVERB · MASTER · BUS BATTERIE · RETOURS,
    // puis GROOVE · SWING, SON SIGNATURE et DÉMASQUAGE, puis les deux pages d'envois. Aucun onglet n'est écrit en dur ici :
    // ajouter une page dans PARAMS.FXPAGES l'ajoute à l'écran.
    const ETABS = PARAMS.FXPAGES.map((pg, k) => ({ n: pg.n, p: k }));
    const etabs = ETABS.map((t, k) => { const b = h('button', { class: 'chip fx-etab' }, t.n); press(b, { tap: () => { ST.fxEng = k; ST.dirty = true; } }); return b; });
    const knobs = [...Array(8)].map(() => knob());
    const meas = h('div', { class: 'fx-meas lcd' }, h('span', {}, ''), h('div', { class: 'glare' }));
    const presets = h('div', { class: 'fx-presets' });
    TB.mastering.presets.forEach((p, k) => { const b = h('button', { class: 'chip fx-pre' }, p.n); press(b, { tap: () => { CTRL.set01('fx:mstr.pre', k / (TB.mastering.presets.length - 1), 'ui'); CTRL.gestureEnd(); toast('MASTERING · ' + p.n + ' · MACROS : ' + p.m.join(', ')); } }); presets.append(b); });
    // [DÉMASQUAGE] presets de mixage par type de musique, sur la page DÉMASQUAGE (ils règlent
    // QTÉ, priorités et cloches manuelles par famille de piste ; voir interface/presets-demasquage.js).
    let dmqPre = -1;
    const dmqPresets = h('div', { class: 'fx-presets' });
    if (typeof DMQPRESETS !== 'undefined') {
      DMQPRESETS.liste.forEach((p, k) => {
        const b = h('button', { class: 'chip fx-pre', title: p.desc || '' }, p.n);
        press(b, { tap: () => {
          const r = DMQPRESETS.appliquer(p.id);
          if (!r) return;
          dmqPre = k;
          toast('DÉMASQUAGE · ' + p.n + ' · ' + Math.round(r.q * 100) + ' %' + (r.cloches ? ' · ' + r.cloches + ' CLOCHE' + (r.cloches > 1 ? 'S' : '') : ' · AUTOMATIQUE'));
        } });
        dmqPresets.append(b);
      });
    }
    const engine = h('div', { class: 'fx-eng' }, h('div', { class: 'fx-etabs' }, ...etabs), presets, dmqPresets, h('div', { class: 'fx-knobs' }, ...knobs), meas);

    const el = h('section', { class: 'scr fx' }, head, sendRow, row, engine);
    let last = '', lastSend = '', lastMeas = '';
    const pageKeys = (k) => PARAMS.FXPAGES[(k | 0) % PARAMS.FXPAGES.length].k;
    window.addEventListener('blur', dropAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) dropAll(); });
    return {
      el,
      frame() {
        const moteur = ST.fxView === 'moteur';
        pg[0].setOn(!moteur && !(ST.pfxPage | 0)); pg[1].setOn(!moteur && (ST.pfxPage | 0) === 1); eng.setOn(moteur); hold.setOn(!!ST.pfxHold);
        el.classList.toggle('vanilla', (ST.pfxPage | 0) === 1); el.classList.toggle('moteur', moteur);
        const act = TB.pfx.on.map((o, k) => (o ? TB.pfx.name(k) : null)).filter(Boolean).join(' + ') || 'AUCUN EFFET';
        if (act !== last) { last = act; info.firstChild.textContent = act; }
        const ss = ETAT.kit.pfxs.join('') + TB.NAMES.join('');
        for (const c of play) c.sync();
        if (ss !== lastSend) { lastSend = ss; sends.forEach((b, k) => { b.textContent = k < 8 ? 'T' + (k + 1) + ' ' + TB.NAMES[k] : 'RETOURS'; b.classList.toggle('solid', !!ETAT.kit.pfxs[k]); }); }
        if (!moteur) { for (const B of bars) B.frame(); return; }
        const e = (ST.fxEng | 0) % PARAMS.FXPAGES.length, ks = pageKeys(e);
        const pnom = PARAMS.FXPAGES[e].n, dmqPage = pnom === 'DÉMASQUAGE';
        etabs.forEach((b, k) => b.classList.toggle('solid', k === e));
        presets.style.display = e === 0 ? '' : 'none';
        dmqPresets.style.display = dmqPage ? '' : 'none';
        [...presets.children].forEach((b, k) => b.classList.toggle('solid', (ETAT.kit.mstr.pre | 0) === k));
        [...dmqPresets.children].forEach((b, k) => b.classList.toggle('solid', k === dmqPre));
        knobs.forEach((c, k) => { const id = ks[k] ? 'fx:' + ks[k] : null; if (c._id !== id) c.set(id); c.sync(); });
        let mt = '';
        if (e === 0) {
          const m = TB.mastering.state, M = ETAT.kit.mstr, P = TB.mastering.params(), f1 = (x) => (x > 0 ? '+' : '') + x.toFixed(1);
          mt = !M.on ? 'MASTERING ARRÊTÉ · LE MIX SORT TEL QUEL' : !m ? 'MASTERING EN ATTENTE DU SON…'
            : 'VISÉ ' + P.lu.toFixed(1) + ' LUFS · MIX ' + m.lu.toFixed(1) + ' · GAIN AUTO ' + f1(m.ag) + ' dB · COMP −' + m.gr.toFixed(1) + ' · LIMITEUR −' + m.lr.toFixed(1) + ' dB · EQ ' + m.g.map(f1).join(' / ');
        } else if (e === 3) mt = 'RETOURS : ' + (ETAT.kit.pfxs[8] ? 'PAR LES EFFETS DE JEU' : 'DIRECTS') + ' · BUS BATTERIE : PISTES ' + (TB.perimetre && TB.perimetre.routage === 'rythme' ? '1–8' : '1–4');
        // [DÉMASQUAGE] la FREQ. et le GAIN de cette page sont ceux de la piste choisie : on l'affiche
        else if (PARAMS.FXPAGES[e].n === 'DÉMASQUAGE') mt = 'DÉMASQUAGE · PISTE CHOISIE T' + (ST.sel + 1) + ' ' + TB.NAMES[ST.sel] + ' · QTÉ GLOBALE, FRÉQ. ET GAIN DE LA PISTE';
        else mt = PARAMS.FXPAGES[e].n;
        if (mt !== lastMeas) { lastMeas = mt; meas.firstChild.textContent = mt; }
      },
      enter() { for (const B of bars) B.sig = ''; },
      exit: dropAll
    };
  }
  return { build, dropAll };
})();
