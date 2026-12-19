/* TAMBOUR·5 — interface : MODE 4 PISTES (iPad en portrait, 820 × 1180).
 * Les pages MIXEUR, ÉDITION et MORPHING (écran des pistes) passent en portrait : 10 grosses touches en haut,
 * un grand écran carré (infos du projet et forme d'onde, mode de la matrice, matrice 8×8, MON MORCEAU, pad XY, effets,
 * BLOC 1 et BLOC 2 de 4 gros rotatifs), puis 4 pistes : le fader à gauche et 4 carrés lumineux (E, M, S, R) à côté.
 * Les pistes vont par 4 : 1–4 ou 5–8 (touches 1–4 / 5–8).
 * [ROTATION] AUTO (défaut) suit l'iPad : debout le portrait, tourné la façade paysage complète (ui-rotation.js).
 * Les pages CLAVIER, RÉGLAGES et EFFETS, qui n'ont pas de version portrait, se montrent DANS l'écran 4 PISTES.
 * Réglage : RÉGLAGES › APPARENCE › MODE 4 PISTES (AUTO, TOUJOURS = portrait à plat, JAMAIS = paysage) et PAGE A / PAGE B.
 * Rôle TÉLÉCOMMANDE iPAD MINI (ecranSeul) : seulement les 10 touches et l'écran, sans les pistes, au format de l'iPad mini (820 × 1093).
 * [4 PISTES] quand 4 pistes au plus tournent (rôle 4 PISTES, ou RÉGLAGES › AUDIO › PISTES ACTIVES), ce sont elles qui s'affichent
 * (au lieu de 1–4 / 5–8), en portrait comme en paysage ; choix(ancre) ouvre le choix des pistes et de leur moteur.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const QUATRE = (() => {
  'use strict';
  let actif = false, seul = false;
  // rôle « écran seul » (TÉLÉCOMMANDE iPAD MINI) : toujours en portrait sur l'écran des pistes, sans les tranches
  const ecranSeul = () => typeof ROLE !== 'undefined' && !!(ROLE.get(ROLE.cur()) || {}).ecranSeul;
  // [ROTATION] l'orientation POSÉE par ui-rotation.js (pas la taille en cours d'animation d'iOS)
  const portrait = () => (typeof ROTATION !== 'undefined' && ROTATION.portrait) ? ROTATION.portrait() : window.innerHeight > window.innerWidth;
  // écrans dont la page n'existe QU'EN PORTRAIT : ils se montrent dans l'écran 4 PISTES (pages.js › recadrer)
  const EMBARQUES = ['clavier', 'reglages', 'effets'];
  // le mode voulu : AUTO (défaut) suit l'orientation de l'iPad ; seulement sur les écrans que le portrait sait montrer
  function voulu() {
    if (ecranSeul()) return ST.tab === 'pistes';
    const m = ST.p4mode || 'auto';
    // [SORTIE] JAMAIS l'emporte sur le skin FACEPLATE PORTRAIT : le réglage reste une sortie de secours
    if (m === 'non') return false;
    // [FACEPLATE] la façade portrait reste sur TOUTES les pages : on ne la retire jamais
    if (document.documentElement.classList.contains('sk-faceplate')) return true;
    const sc = typeof PAGES !== 'undefined' ? ((PAGES.D[PAGES.cur()] || {}).sc || '') : '';
    // l'écran des pistes et le sampler ont leur version portrait ; CLAVIER, RÉGLAGES et EFFETS se posent dedans
    const ecran = ST.tab === 'pistes' || ST.tab === 'sampler' || (EMBARQUES.includes(ST.tab) && sc === ST.tab);
    if (!ecran) return false;   // DJ, PERSO, PADS : écrans paysage à part entière, jamais réduits dans le portrait
    return m === 'oui' || portrait();
  }
  function poser(on) {
    const avant = actif;
    actif = on; seul = on && ecranSeul();
    document.documentElement.classList.toggle('p4', on); document.documentElement.classList.toggle('tele', seul);
    UI.W = on ? 820 : 1180; UI.H = on ? (seul ? 1093 : 1180) : 820;
    UI.closePop(); UI.hideTip();
    if (typeof PISTES !== 'undefined' && PISTES.p4) PISTES.p4(on);
    // [DÉMARRAGE] si l'écran des pistes n'est pas encore bâti (appel venu d'un skin avant UI.boot),
    // on ne garde pas le mode actif : la boucle d'affichage rappellera poser() quand tout sera prêt.
    if (on && !document.querySelector('.p4e')) actif = false;
    // [ROTATION] la page ouverte reste à l'écran : RÉGLAGES, CLAVIER et EFFETS vivent DANS l'écran 4 PISTES
    if (avant !== on && typeof PAGES !== 'undefined' && PAGES.recadrer) PAGES.recadrer();
    UI.fit();
  }
  // pistes qui tournent quand on en a retiré (null = les 8)
  const actives = () => { const A = TB.pistes.actives; return A.every(Boolean) ? null : A; };
  const quatre = () => { const A = actives(); return !!A && A.filter(Boolean).length <= 4; };
  function check() {
    const v = voulu(); if (v !== actif || (v && ecranSeul() !== seul)) poser(v);
    // la piste choisie reste à l'écran : en 4 PISTES, une piste qui tourne ; sinon la banque (1–4 / 5–8) suit la piste
    const A = actives();
    if (A && !A[ST.sel] && !ecranSeul()) { const k = A.indexOf(1); if (k >= 0) CTRL.fire('sel:' + k); }
  }
  // ---- choisir les pistes qui tournent et le moteur de chacune ----
  function choix(anchor) {
    const { h, pop, pbtn, seg, toast } = UI;
    const re = () => choix(anchor);
    pop(anchor, (p) => {
      p.classList.add('wide');
      const A = TB.pistes.actives, n = A.filter(Boolean).length;
      p.append(h('div', { class: 'pop-t' }, 'PISTES QUI TOURNENT · ' + n + ' / 8'),
        h('div', { class: 'pop-v' }, 'Les autres ne calculent plus rien. Toucher Tn : allumer ou éteindre. Le moteur de chaque piste allumée se choisit dessous.'));
      const row = h('div', { class: 'pop-row' });
      A.forEach((on, i) => row.append(pbtn('T' + (i + 1) + ' ' + TB.NAMES[i], () => {
        const B = TB.pistes.actives; B[i] = B[i] ? 0 : 1; if (!B.some(Boolean)) return;
        if (B.filter(Boolean).length > 4 && ROLE.cur() === 'quatre') toast('PLUS DE 4 PISTES : PLUS DE CALCUL (CRAQUEMENTS POSSIBLES SUR CET iPAD)');
        TB.pistes.set(B); UI.kitRev++; CTRL.emit('state', 'act'); re();
      }, on ? 'on' : '')));
      p.append(row);
      A.forEach((on, i) => {
        if (!on) return; const T = TB.types(i); if (T.length < 2) { p.append(h('div', { class: 'pop-s' }, 'T' + (i + 1) + ' · ' + T[0].n)); return; }
        p.append(h('div', { class: 'pop-s' }, 'T' + (i + 1) + ' · MOTEUR'), seg(T.map((t) => ({ n: t.n, v: t.id })), ETAT.kit.v[i].type, (v) => {
          if (v === ETAT.kit.v[i].type) return; TB.setType(i, v); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit'); CTRL.audition(i); re();
        }));
      });
      p.append(h('div', { class: 'pop-row' }, pbtn('4 PISTES (T1 T2 T5 T8)', () => { TB.pistes.set([1, 1, 0, 0, 1, 0, 0, 1]); UI.kitRev++; CTRL.emit('state', 'act'); re(); }),
        pbtn('LES 8 PISTES', () => { TB.pistes.set(null); UI.kitRev++; CTRL.emit('state', 'act'); re(); })));
    });
  }
  // pages A (1–4) et B (5–8) : choix manuel, la page ne suit plus la piste choisie
  function banque(b) {
    b = b ? 1 : 0; if ((ST.p4b | 0) === b) return;
    ST.p4b = b; CTRL.saveSoon();
    if (Math.floor(ST.sel / 4) !== b) CTRL.fire('sel:' + b * 4);
    UI.toast('PAGE ' + (b ? 'B' : 'A') + ' · PISTES ' + (b * 4 + 1) + ' – ' + (b * 4 + 4));
  }
  return { check, banque, choix, quatre, actif: () => actif, voulu };
})();
