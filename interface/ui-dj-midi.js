/* TAMBOUR·5 — interface : TIMECODE PAR MIDI (DJ déporté). L’instance qui JOUE reçoit ici le timecode décodé par une
 * autre instance (iPad mini sous iOS 9 avec la passerelle « PontMini », ou tout appareil qui parle ce flux).
 *   · canal 15 (index 14), CC 20–29 : état (q, époque), vitesse 14 bits, position cumulée 28 bits (1/8192 s, décalée
 *     de 16384 s), horodatage 21 bits (1/4096 s, bouclé sur 512 s et débouclé à la réception) ;
 *   · chaque paquet complet reconstruit un événement ext et le passe à TB.dj.ext(), exactement comme le décodeur natif
 *     d’un iPad local. La platine A ou B doit être en VINYLE ou TAMBOUR VINYLE ;
 *   · case TIMECODE PAR MIDI dans la fenêtre ENTRÉE du DJ, retenue par appareil (STORE « tambour5.djnet »).
 * Le flux est distinct de la table NRPN de télécommande (CC 6/38/98/99/102/103) : il ne touche ni à CTRL ni à l’apprentissage.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const DJMIDI = (() => {
  'use strict';
  const CLE = 'tambour5.djnet';
  const CH = 14;                         // canal MIDI 15 (0-based), le même que la table étendue ; CC 20–29 réservés au timecode
  const CC = { ETAT: 20, VMSB: 21, VLSB: 22, P0: 23, P1: 24, P2: 25, P3: 26, T0: 27, T1: 28, T2: 29 };
  const POS_T = 8192, POS_OFF = 16384;   // position : 28 bits, 1/8192 s, décalée de 16384 s
  const TIME_T = 4096, TIME_MOD = 1 << 21;   // horodatage : 21 bits, 1/4096 s (boucle 512 s)
  const MASQUE = (1 << 10) - 1;          // 10 champs : état, vitesse×2, position×4, horodatage×3
  let recu = false;
  let last = null;                       // dernière trame reçue, pour l’affichage
  const stat = { recus: 0, perdus: 0 };
  const rx = { mask: 0, st: 0, vm: 0, vl: 0, pos: [0, 0, 0, 0], tm: [0, 0, 0], epN: -1, ep: 0, base: 0, prevRaw: null, wrap: 0, prevUnw: null };

  function rreset() { rx.mask = 0; rx.prevRaw = null; rx.wrap = 0; rx.prevUnw = null; rx.epN = -1; }
  function commit() {
    const vn = (rx.vm << 7) | rx.vl;
    const pn = rx.pos[0] | (rx.pos[1] << 7) | (rx.pos[2] << 14) | (rx.pos[3] << 21);
    const raw = rx.tm[0] | (rx.tm[1] << 7) | (rx.tm[2] << 14);
    const epN = (rx.st >> 3) & 15;
    if (epN !== rx.epN) {
      // nouvelle capture côté émetteur : nouvelle base de temps et nouvelle époque pour le worklet
      rx.epN = epN; rx.ep = (rx.ep + 1) >>> 0; rx.base = performance.now() / 1000;
      rx.prevRaw = null; rx.wrap = 0; rx.prevUnw = null;
    }
    if (rx.prevRaw != null) {
      const d = raw - rx.prevRaw;
      if (d < -(TIME_MOD >> 1)) rx.wrap += TIME_MOD;
      else if (d > (TIME_MOD >> 1)) rx.wrap -= TIME_MOD;
    }
    rx.prevRaw = raw;
    const unw = raw + rx.wrap;
    if (rx.prevUnw != null && unw <= rx.prevUnw) { stat.perdus++; return; }   // paquet ancien ou doublon
    rx.prevUnw = unw;
    const q = (rx.st >> 1) & 3, v = (vn / 16383) * 8 - 4;
    const e = {
      v, q: q > 2 ? 0 : q, hz: 0, lev: 0,
      position: pn / POS_T - POS_OFF,
      hostTime: (rx.base + unw / TIME_T) * 1000, sr: 48000, epoch: rx.ep
    };
    stat.recus++;
    try { TB.dj.ext(e); } catch (err) { /* une trame imparfaite ne bloque jamais la réception */ }
    last = { v: e.v, q: e.q, position: e.position, at: performance.now() };
  }
  // appelée par NET.recv avant la table étendue : true = message pris (même s’il est incomplet, c’est un CC du flux)
  function recv(data) {
    if (!recu || !data || data.length < 3) return false;
    if ((data[0] & 0xF0) !== 0xB0 || (data[0] & 15) !== CH) return false;
    const n = data[1] | 0, v = data[2] | 0;
    let bit = -1;
    if (n === CC.ETAT) { rx.st = v; bit = 0; }
    else if (n === CC.VMSB) { rx.vm = v; bit = 1; }
    else if (n === CC.VLSB) { rx.vl = v; bit = 2; }
    else if (n === CC.P0) { rx.pos[0] = v; bit = 3; }
    else if (n === CC.P1) { rx.pos[1] = v; bit = 4; }
    else if (n === CC.P2) { rx.pos[2] = v; bit = 5; }
    else if (n === CC.P3) { rx.pos[3] = v; bit = 6; }
    else if (n === CC.T0) { rx.tm[0] = v; bit = 7; }
    else if (n === CC.T1) { rx.tm[1] = v; bit = 8; }
    else if (n === CC.T2) { rx.tm[2] = v; bit = 9; }
    if (bit < 0) return false;
    rx.mask |= 1 << bit;
    if (n === CC.T2) {
      const ok = rx.mask === MASQUE; rx.mask = 0;
      if (ok) commit();
    }
    return true;
  }

  function texteRecu() {
    if (!recu) return 'RÉCEPTION COUPÉE · la platine reste sur son entrée audio locale';
    const age = last ? (performance.now() - last.at) / 1000 : null;
    return 'RÉCEPTION ACTIVE · ' + stat.recus + ' PAQUETS' + (age == null ? ' · EN ATTENTE DU PONT' : age < 2 ? ' · FLUX EN COURS' : ' · DERNIER PAQUET IL Y A ' + Math.round(age) + ' S');
  }
  function setRecu(on) {
    recu = !!on;
    try { STORE.ecrireTexte(CLE, recu ? 'oui' : 'non'); } catch (e) { /* stockage absent */ }
    try { TB.dj.setNetExt(recu); } catch (e) { /* moteur absent */ }
    if (recu) rreset();
  }
  function reglages() {
    const st = UI.h('div', { class: 'pop-s djm-rx' }, texteRecu());
    const sw = UI.seg(['NON', 'OUI'], recu ? 1 : 0, (v) => { setRecu(!!v); st.textContent = texteRecu(); });
    const t = setInterval(() => { if (!st.isConnected) { clearInterval(t); return; } st.textContent = texteRecu(); }, 500);
    return UI.h('div', { class: 'djm-reg' },
      UI.h('div', { class: 'pop-row' }, UI.h('span', { class: 'pop-s' }, 'TIMECODE PAR MIDI · REÇU ICI'), sw), st,
      UI.h('div', { class: 'pop-s' }, 'OUI : cet iPad joue la platine A ou B en VINYLE / TAMBOUR VINYLE avec le timecode décodé ailleurs (passerelle iPad mini « PontMini ») et envoyé par MIDI réseau. Aucune entrée audio locale n’est ouverte. NON : entrée audio locale comme avant. LE PONT DOIT ENVOYER SUR LE CANAL 15, CC 20–29.'));
  }
  function boot() {
    let on = false; try { on = STORE.lireTexte(CLE) === 'oui'; } catch (e) { /* rien */ }
    recu = on;
    try { TB.dj.setNetExt(on); } catch (e) { /* rien */ }
  }
  return { boot, recv, setRecu, reglages, get recu() { return recu; } };
})();
