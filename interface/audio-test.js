/* TAMBOUR·5 — BANC D'ESSAI AUDIO (RÉGLAGES › DÉVELOPPEUR)
 *
 * Teste les tailles de tampon et les fréquences d'échantillonnage sur l'iPad,
 * sans changer le design ni les réglages normaux. Les valeurs sont gardées dans
 * localStorage et relues par ui-base.js (tampon natif) et 04-audio.js (fréquence
 * du contexte). Rien n'est appliqué par défaut : AUTO = comportement actuel.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const AUDIOTEST = (() => {
  'use strict';
  const KEY = 'tambour5.audio.test';
  const FRAMES = [0, 32, 64, 96, 128, 192, 256, 384, 512];
  const SRS = [0, 22050, 24000, 32000, 44100, 48000];
  const lire = () => {
    try { const o = JSON.parse(STORE.lireTexte(KEY) || '{}'); return { frames: FRAMES.includes(o.frames | 0) ? o.frames | 0 : 0, sr: SRS.includes(o.sr | 0) ? o.sr | 0 : 0 }; }
    catch (e) { return { frames: 0, sr: 0 }; }
  };
  let cfg = lire();
  const garder = () => {
    try { STORE.ecrireTexte(KEY, JSON.stringify(cfg)); } catch (e) { /* plein */ }
    window.TB_AUDIO_TEST = Object.assign({}, cfg);
  };
  const texte = (n, auto) => (n ? String(n) : auto);
  const copier = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const z = document.createElement('textarea'); z.value = t; z.style.position = 'fixed'; z.style.opacity = '0'; document.body.append(z); z.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } z.remove(); return ok; } };
  const ms = (x) => (x == null ? '—' : (+x).toFixed(1).replace('.', ',') + ' ms');

  function panel(K) {
    const { h, seg, toast } = UI;
    const etat = h('span', { class: 'rtxt' }, '');
    const detail = h('span', { class: 'rtxt' }, '');
    const framesSeg = seg(FRAMES.map((n) => texte(n, 'AUTO')), FRAMES.indexOf(cfg.frames), (v) => {
      cfg.frames = FRAMES[v] | 0; garder(); etat.textContent = 'À APPLIQUER';
    });
    const srSeg = seg(SRS.map((n) => texte(n, 'AUTO')), SRS.indexOf(cfg.sr), (v) => {
      cfg.sr = SRS[v] | 0; garder(); etat.textContent = 'À APPLIQUER';
    });
    const appliquer = async () => {
      garder();
      etat.textContent = 'APPLICATION…';
      try {
        if (UI.tampon) await UI.tampon(true);
        etat.textContent = 'DEMANDÉ · REDÉMARREZ POUR APPLIQUER';
        if (cfg.sr) toast('FRÉQUENCE ET TAMPON : REDÉMARREZ L’APP POUR LES APPLIQUER');
        else toast('TAMPON DEMANDÉ · REDÉMARREZ L’APP POUR L’APPLIQUER');
      } catch (e) { etat.textContent = 'ÉCHEC : ' + (e.message || e); }
    };
    const mesure = async () => {
      if (!window.TB || !TB.ctx) { toast('DÉMARREZ LE SON D’ABORD'); return; }
      if (typeof DEV === 'undefined' || !DEV.tests || !DEV.tests.lecture) { toast('OUTILS DÉVELOPPEUR ABSENTS'); return; }
      etat.textContent = 'TEST 10 S…';
      try {
        const R = await DEV.tests.lecture(10, (s) => { etat.textContent = s; }, 'TAMPON ' + texte(cfg.frames, 'AUTO') + ' · ' + texte(cfg.sr, 'AUTO') + ' Hz');
        detail.textContent = R && R.notesJouees != null ? 'NOTES ' + R.notesJouees + ' · RETARD ' + R.notesEnRetard + ' · TROUS ' + (R.trousParSeconde != null ? R.trousParSeconde : '?') + '/s' : '';
        etat.textContent = 'TEST TERMINÉ';
      } catch (e) { etat.textContent = 'ÉCHEC : ' + (e.message || e); }
    };
    const rapport = async () => {
      if (typeof TB === 'undefined' || !TB.ctx) { toast('DÉMARREZ LE SON D’ABORD'); return; }
      const c = TB.ctx;
      let appareil = null;
      try { if (typeof DEV !== 'undefined' && DEV.tests && DEV.tests.appareil) appareil = await DEV.tests.appareil(); } catch (e) { appareil = { erreur: e.message }; }
      const R = {
        format: 'tambour5-audio-test', version: 1, date: new Date().toISOString(),
        demande: Object.assign({}, cfg),
        tampon: UI.tamponInfo || null,
        contexte: c ? { frequence: c.sampleRate, etat: c.state, latenceBaseMs: c.baseLatency ? +(c.baseLatency * 1000).toFixed(1) : null, latenceSortieMs: c.outputLatency ? +(c.outputLatency * 1000).toFixed(1) : null } : null,
        qualite: typeof TB !== 'undefined' && TB.qualite ? TB.qualite.idx() : null,
        pistes: typeof TB !== 'undefined' && TB.pistes ? TB.pistes.actives : null,
        appareil: appareil || navigator.userAgent, ecran: screen.width + '×' + screen.height,
        tamponVu: UI.tamponInfo && UI.tamponInfo.obtenu != null ? UI.tamponInfo.obtenu : null
      };
      const ok = await copier(JSON.stringify(R, null, 2)); toast(ok ? 'RAPPORT COPIÉ' : 'COPIE IMPOSSIBLE');
    };
    K.live(() => {
      const s = 'DEMANDÉ ' + texte(cfg.frames, 'AUTO') + ' ÉCH. @ ' + texte(cfg.sr, 'AUTO') + ' HZ · OBTENU ' + (UI.tamponInfo && UI.tamponInfo.obtenu != null ? ms(UI.tamponInfo.obtenu) : '—') + (UI.tamponInfo && UI.tamponInfo.frequence ? ' @ ' + Math.round(UI.tamponInfo.frequence) + ' HZ' : '');
      if (detail.textContent !== s) detail.textContent = s;
    });
    return [
      K.line('TAMPON TEST', framesSeg, K.btn('APPLIQUER', appliquer), etat, h('span', { class: 'rnote' }, 'AUTO = RÉGLAGE ACTUEL. UNE TAILLE EN ÉCHANTILLONS EST DEMANDÉE À iOS ; LA VALEUR OBTENUE EST CELLE QUI COMPTE. LA PRÉFÉRENCE S’APPLIQUE AU PROCHAIN DÉMARRAGE DU SON.')),
      K.line('FRÉQUENCE TEST', srSeg, K.btn('APPLIQUER', appliquer), K.btn('REDÉMARRER', () => { try { TB.save(); } catch (e) { /* rien */ } location.reload(); }), h('span', { class: 'rnote' }, 'LA FRÉQUENCE SE CHOISIT AU DÉMARRAGE DU CONTEXTE : APPLIQUER PUIS REDÉMARRER. AUTO = 48 000 HZ (OU 24 000 EN QUALITÉ BASSE).')),
      K.line('MESURE', K.btn('TEST 10 S', mesure), K.btn('COPIER LE RAPPORT', rapport), K.btn('PAGE AUTONOME', () => { location.href = 'audiotester.html'; }), detail),
      h('span', { class: 'rnote' }, 'LE TEST MESURE LE TAMPON RÉEL, LA FRÉQUENCE, LES NOTES EN RETARD ET LES TROUS. IL N’EST PAS UN TEST DE SON : LE DESIGN ET LES RÉGLAGES NORMAUX NE CHANGENT PAS.')
    ];
  }
  return { panel, get config() { return Object.assign({}, cfg); }, KEY };
})();
