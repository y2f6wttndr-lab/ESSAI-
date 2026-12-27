/* TAMBOUR·5 — interface : ABLETON LINK (v4, UNE page, TROIS réglages). Dans l'app iPad seulement (module natif TambourNatif, LinkKit).
 * La page montre exactement trois choses : LINK (ON/OFF), SYNC START/STOP (lecture / arrêt partagés), APPAREILS CONNECTÉS.
 * LinkKit n'expose pas ces interrupteurs en C : le module natif actionne les méthodes de SA vue de réglages
 * (enableLink:, enableStartStopSync:). On lit ensuite SON état (enabled, startStop, peers) : un seul état, donc
 * jamais « ALLUMÉ » ici et « ÉTEINT » ailleurs, et aucune seconde page de réglages à ouvrir.
 * Une trentaine de fois par seconde : le tempo suit la session Link (et un changement de tempo ici part vers les autres),
 * le séquenceur se cale sur les temps et la mesure (quantum 4, 8 ou 16 temps), et, si SYNC START/STOP est activé,
 * ▶ et ■ sont partagés. Un décalage (ms) compense la latence de chaque iPad.
 * Sur PC (Chrome), le module natif n'existe pas : LINK reste « indisponible ici », tout le reste marche.
 * Réglages : RÉGLAGES › SYNCHRO. Le voyant de l'afficheur BPM montre LINK et le nombre d'appareils.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const LINK = (() => {
  'use strict';
  const P = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif) || window.TAMBOUR_LINK_ESSAI || null;
  const L = { on: false, st: null, sent: 0, wasPlaying: false, linkPlaying: false, quantum: 4, offset: 0, err: '', busy: false };
  // [LINK · RÉGLAGE] LinkKit naît avec SON interrupteur « Link » désactivé (ABLLinkEnabledKey = NON par défaut) :
  // tant qu'il n'est pas activé, ABLLinkSetActive(true) n'annonce rien et aucun appareil n'est reconnu.
  // On garde donc le choix de l'utilisateur : ALLUMÉ par défaut (l'app active le réglage LinkKit au démarrage),
  // ÉTEINT seulement s'il a explicitement coupé Link ici. L'état réel reste toujours LINK.state (module natif).
  let lienVoulu = true;
  try {
    const o = JSON.parse(STORE.lireTexte('tambour5.link') || '{}');
    L.quantum = o.quantum || 4; L.offset = o.offset || 0;
    if (o.on === false) lienVoulu = false;
  } catch (e) { /* rien */ }
  const keep = () => { try { STORE.ecrireTexte('tambour5.link', JSON.stringify({ quantum: L.quantum, offset: L.offset, on: lienVoulu })); } catch (e) { /* rien */ } };
  const wrap = (x, q) => { x = ((x % q) + q) % q; return x > q / 2 ? x - q : x; };
  let boucle = 0;

  // ---- lecture de l'état natif : la SEULE source de vérité ----
  async function tick() {
    if (L.busy) return;   // une seule lecture de l'état natif à la fois (pas d'appels en rafale)
    const p = P(); if (!p) { TB.sync.set('link', false); return; }
    L.busy = true;
    try {
      let s; try { s = await p.linkState({ quantum: L.quantum }); } catch (e) { return; }
      L.st = s; L.on = !!(s && s.enabled);
      const peers = s ? (s.peers | 0) : 0;
      // [SYNCHRO] priorité déterministe : Link prend la main dès qu'un appareil rejoint la session (et que Link est activé).
      // En solo, TAMBOUR reste maître. Aucun réglage à choisir, donc aucune contradiction possible.
      TB.sync.set('link', L.on && !!(s && s.active) && peers > 0);
      if (!s || !s.active || !s.enabled) return;
      // ---- tempo : BIDIRECTIONNEL — un changement fait ici part vers les autres, celui des autres est suivi ----
      const bpm = TB.S.bpm;
      if (Math.abs(bpm - L.sent) > 0.004) { L.sent = bpm; p.linkSetTempo({ bpm }); }
      else if (peers > 0 && s.tempo && Math.abs(s.tempo - bpm) > 0.004) { TB.setBpm(s.tempo); L.sent = s.tempo; }
      // ---- lecture / arrêt partagés (SYNC START/STOP) ----
      if (s.startStop) {
        if (s.playing !== L.linkPlaying) { L.linkPlaying = s.playing; if (s.playing && !TB.playing) CTRL.fire('play'); else if (!s.playing && TB.playing) CTRL.fire('stop'); }
        else if (TB.playing !== L.wasPlaying) p.linkSetPlaying({ playing: TB.playing });
      }
      L.wasPlaying = TB.playing; if (!s.startStop) L.linkPlaying = s.playing;
      // ---- temps et mesure : correction de phase BORNÉE (zone morte 0,012 temps, gain 0,5, ±2,5 ms par tick de 33 ms) ----
      const b = TB.transport.beat();
      if (b == null || !TB.playing || !peers) return;
      const q = L.quantum, beatSec = 60 / TB.S.bpm, lp = s.phase + L.offset / 1000 / beatSec, diff = wrap(lp - (b % q), q);
      if (Math.abs(diff) < 0.012) return;
      TB.transport.shift(Math.max(-0.0025, Math.min(0.0025, -diff * beatSec * 0.5)));
    } finally { L.busy = false; }
  }
  // 33 ms quand Link est activé (calage fin), 0,7 s sinon (seulement surveiller l'interrupteur)
  function start() {
    if (boucle) return;
    const pas = async () => { await tick(); boucle = setTimeout(pas, (L.st && L.st.enabled) ? 33 : 700); };
    boucle = setTimeout(pas, 0);
  }
  // au démarrage : créer l'instance Link (active), PUIS appliquer le réglage « Link » de LinkKit (OFF par défaut) dès
  // le premier lancement, pour qu'un appareil fraîchement installé soit reconnu sans avoir à toucher un second réglage.
  async function activate() {
    const p = P(); if (!p) return false;
    try { await p.linkEnable({ on: true, quantum: L.quantum }); } catch (e) { L.err = String(e.message || e); return false; }
    if (lienVoulu && p.linkSetEnabled) {
      try {
        const r = await p.linkSetEnabled({ on: true });
        L.on = !!(r && r.enabled);
        if (L.st) L.st = Object.assign({}, L.st, { enabled: L.on });
      } catch (e) { L.err = String(e.message || e); }
    }
    start(); return true;
  }
  // [LINK] ON/OFF : la méthode enableLink: de LinkKit (elle écrit SON réglage et met la session en marche ou l'arrête)
  async function setEnabled(on) {
    const p = P(); if (!p) { L.err = 'Link n’existe que dans l’app iPad'; return false; }
    try { const r = await p.linkSetEnabled({ on: !!on }); L.on = !!(r && r.enabled); } catch (e) { L.err = String(e.message || e); return false; }
    L.err = '';
    if (L.st) L.st = Object.assign({}, L.st, { enabled: L.on });
    if (L.on === !!on) { lienVoulu = !!on; keep(); }
    await tick(); return true;
  }
  // [LINK] SYNC START/STOP : la méthode enableStartStopSync: de LinkKit (réglage officiel, partagé avec les autres)
  async function setStartStop(on) {
    const p = P(); if (!p) { L.err = 'Link n’existe que dans l’app iPad'; return false; }
    try { await p.linkSetStartStop({ on: !!on }); } catch (e) { L.err = String(e.message || e); return false; }
    if (L.st) L.st = Object.assign({}, L.st, { startStop: !!on });
    await tick(); return true;
  }
  function setQuantum(q) { L.quantum = q; keep(); tick(); }
  function setOffset(ms) { L.offset = Math.max(-200, Math.min(200, ms | 0)); keep(); }
  async function midiNet(on) { const p = P(); if (!p) return null; try { return await p.midiNetwork(on == null ? {} : { on }); } catch (e) { return null; } }
  // [SESSIONS RÉSEAU] chaque appareil RTP-MIDI est une session distincte (le Pi : TAMBOUR-PI, chaque iPad : la sienne).
  // On les découvre par Bonjour et on se connecte explicitement à celle que l'on veut, comme le fait midimittr.
  async function netList(restart) { const p = P(); if (!p || !p.midiNetworkList) return null; try { return await p.midiNetworkList({ restart: !!restart }); } catch (e) { return null; } }
  async function netConnect(s) { const p = P(); if (!p || !p.midiNetworkConnect) return null; try { return await p.midiNetworkConnect({ name: s.name, host: s.host, port: s.port }); } catch (e) { return null; } }
  async function netDisconnect(s) { const p = P(); if (!p || !p.midiNetworkDisconnect) return null; try { return await p.midiNetworkDisconnect({ name: s.name, host: s.host, port: s.port }); } catch (e) { return null; } }
  // reprise au démarrage : l'instance Link existe tout de suite, l'état est ensuite lu en continu
  setTimeout(() => { if (P()) activate(); }, 1500);
  return {
    activate, setEnabled, setStartStop, setQuantum, setOffset, midiNet, netList, netConnect, netDisconnect, tick,
    get available() { return !!P(); }, get on() { return L.on; }, get state() { return L.st; },
    get startStop() { return !!(L.st && L.st.startStop); },
    get quantum() { return L.quantum; }, get offset() { return L.offset; }, get err() { return L.err; },
    // texte court pour le voyant de l'afficheur BPM
    get badge() { const s = L.st; if (!L.on || !s || !s.enabled) return ''; return 'LINK ' + (s.peers | 0); }
  };
})();
