/* TAMBOUR·5 — interface : cinématique de démarrage. Licence : GPL-3.0.
 * Le voile noir (#ecran-noir, index.html) cache l'application jusqu'à l'écran d'accueil TAMBOUR
 * (#crt-boot). Celui-ci reste affiché pendant le chargement du moteur et le son signature ; une
 * fois tout prêt, il laisse place au MIXEUR (PAGES.go('mix')) — les rôles qui partent sur un autre
 * écran (SAMPLER, DJ…) gardent le leur. Sans geste, le navigateur laisse le contexte audio
 * suspendu : le premier toucher sur l'écran d'accueil le relance (attendreSon).
 */
const CINE = (() => {
  'use strict';
  const etat = (t) => {
    const e = document.querySelector('#crt-boot .crt-boot-sub');
    if (e) e.textContent = t;
  };
  const erreur = (t) => {
    etat('ERREUR AUDIO');
    const e = document.getElementById('crt-boot-err');
    if (e) e.textContent = t;
  };
  const montrer = () => {
    const crt = document.getElementById('crt-boot'); if (!crt) return;
    crt.classList.remove('gone', 'sortie'); void crt.offsetWidth; crt.classList.add('on');
  };
  const reveler = () => {
    // [CINÉMATIQUE] l'écran d'accueil laisse place au MIXEUR
    let R = null;
    try { if (typeof ROLE !== 'undefined' && ROLE.cur && ROLE.get) R = ROLE.get(ROLE.cur()); } catch (e) { /* rien */ }
    try { if ((!R || R.start === 'mix') && typeof PAGES !== 'undefined' && PAGES.go) PAGES.go('mix', { quiet: true }); } catch (e) { /* rien */ }
    const noir = document.getElementById('ecran-noir');
    if (noir) { noir.classList.add('gone'); setTimeout(() => { if (noir.parentNode) noir.remove(); }, 420); }
    const crt = document.getElementById('crt-boot'); if (!crt) return;
    crt.classList.add('sortie');
    setTimeout(() => { crt.classList.remove('on', 'sortie'); crt.classList.add('gone'); }, 360);
  };
  // le son ne s'ouvre sans geste sur tous les navigateurs : si le contexte reste suspendu, le premier
  // toucher sur l'écran d'accueil le relance (le TAMBOUR reste affiché jusque-là).
  function attendreSon() {
    return new Promise((resolve) => {
      const c = TB.ctx; if (!c || c.state === 'running') return resolve();
      let fini = false;
      const relancer = () => {
        try { if (TB && TB.sessionLecture) TB.sessionLecture(); } catch (e) { /* rien */ }
        try { return c.resume(); } catch (e) { return Promise.reject(e); }
      };
      const retirer = () => {
        window.removeEventListener('pointerdown', geste, true);
        window.removeEventListener('keydown', geste, true);
        window.removeEventListener('touchstart', geste, true);
        c.removeEventListener('statechange', etatCtx);
      };
      const fin = () => {
        if (fini) return; fini = true; retirer();
        try { relancer().catch(() => {}); } catch (e) { /* rien */ }
        etat('SON SIGNATURE'); resolve();
      };
      const etatCtx = () => { if (c.state === 'running') fin(); };
      const geste = () => { try { relancer().then(etatCtx).catch(() => {}); } catch (e) { /* rien */ } };
      window.addEventListener('pointerdown', geste, true);
      window.addEventListener('keydown', geste, true);
      window.addEventListener('touchstart', geste, true);
      c.addEventListener('statechange', etatCtx);
      try { relancer().then(etatCtx).catch(() => {}); } catch (e) { /* rien */ }
      if (c.state === 'running') { fin(); return; }
      etat('TOUCHER POUR LE SON');
    });
  }
  // [SIGNATURE] aucun transport au démarrage : un accord bref + une voix disent TAMBOUR.
  // La promesse rendue se résout quand le son signature est fini (au plus 1,6 s) : l'écran d'accueil
  // TAMBOUR reste affiché pendant qu'il se joue.
  function signature() {
    return new Promise((resolve) => {
      // [SON SIGNATURE] réglages du menu GLOBAL (ETAT.kit.sig) : marche/arrêt, volume, voix, hauteur
      let C = { on: 1, vol: .6, voix: 1, note: 0 };
      try { if (TB.S && ETAT.kit && ETAT.kit.sig) C = Object.assign(C, ETAT.kit.sig); } catch (e) { /* rien */ }
      if (!C.on) { resolve(); return; }
      let fini = false, secours = 0;
      const fin = () => { if (fini) return; fini = true; if (secours) clearTimeout(secours); resolve(); };
      secours = setTimeout(fin, 1600);
      const f0 = 196 * Math.pow(2, (Math.max(0, Math.min(12, C.note | 0))) / 12);
      try {
        const ctx = TB.ctx; if (ctx) {
          const t = ctx.currentTime, g = ctx.createGain(), o = ctx.createOscillator(), v = .03 + .19 * Math.max(0, Math.min(1, +C.vol || 0));
          o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, t + .35);
          g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .8);
          o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + .85);
        }
      } catch (e) { /* audio indisponible */ }
      if (!C.voix) { setTimeout(fin, 900); return; }
      try {
        const S = window.speechSynthesis; if (!S) { setTimeout(fin, 900); return; }
        S.cancel();
        const u = new SpeechSynthesisUtterance('TAMBOUR');
        u.lang = 'fr-FR'; u.rate = .82; u.pitch = .78; u.volume = Math.max(0, Math.min(1, +C.vol || .6));
        const v = (S.getVoices() || []).find((x) => /fr/i.test(x.lang));
        if (v) u.voice = v;
        u.onend = fin; u.onerror = fin;
        S.speak(u);
      } catch (e) { setTimeout(fin, 900); }
    });
  }
  return { etat, erreur, montrer, reveler, attendreSon, signature };
})();
