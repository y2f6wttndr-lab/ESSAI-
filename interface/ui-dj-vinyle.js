/*
 * TAMBOUR BATTERIE — [TAMBOUR VINYLE · GRAPHE] logique du fantôme et de la position.
 *
 * Le fantôme est fait des pas PRÉVUS par le séquenceur (pas du son enregistré) :
 * timeline du motif courant, durée d'un pas selon sa division et sa multiplication,
 * pistes muettes et inactives ignorées. Il est recalculé quand le motif change.
 * La position du disque A est extrapolée entre deux messages du worklet (~21 ms).
 */
const DJVINYLE = (() => {
  const DIVS = [1, 2, 4, 4 / 3, 3 / 2], MULS = [1, 2, 3, 4, 8];
  let abonne = 0, stamp = 0, cache = { key: '', hits: [] };
  // signature compacte des pas allumés : FNV-1a, sans allouer de grande chaîne
  const bits = (T) => {
    const s = T.s || []; let h = 2166136261, n = Math.min(s.length, 64);
    for (let i = 0; i < n; i++) { if (s[i] && s[i].on) h ^= 1 << (i & 15); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  // séquence en attente (mode song) : le fantôme montre déjà la section suivante
  const attente = (TB) => {
    const p = TB.bank && TB.bank.pending >= 0 ? TB.bank.list[TB.bank.pending] : null;
    return p && Array.isArray(p.t) ? p : null;
  };
  const tracksKey = (pat) => { let s = ''; for (const T of pat.t) { if (!T) continue; s += '|' + (T.mute ? 1 : 0) + ',' + (T.div | 0) + ',' + (T.mul | 0) + ',' + (T.len | 0) + (T.chainOn ? ',' + (T.chain || []).join(',') : '') + ':' + bits(T); } return s; };
  const key = (TB) => {
    const S = TB.S; if (!S || !S.pat || !(S.bpm > 0)) return '';
    const p = attente(TB);
    return S.bpm + '|' + stamp + tracksKey(S.pat) + (p ? '|P' + TB.bank.pending + tracksKey(p) : '');
  };
  function ghost(TB) {
    if (!abonne) {
      abonne = 1;
      try { if (TB.on) TB.on((e) => { if (e && e.type !== 'pos' && e.type !== 'beat') stamp++; }); } catch (e) { /* rien */ }
    }
    const k = key(TB); if (k === cache.key) return cache;
    const hits = [], S = TB.S;
    if (S && S.pat && S.bpm > 0) {
      const p = attente(TB), pat = p || S.pat;
      const act = p && p._copy && Array.isArray(p._copy.act) ? p._copy.act : (TB.pistes && TB.pistes.actives ? TB.pistes.actives : null), base = 60 / S.bpm / 4;
      let m = 16; for (const T of pat.t) m = Math.max(m, (T.len | 0) || 16);
      const cyc = 16 * Math.ceil(m / 16), loop = cyc * base;
      if (loop > 0) for (let i = 0; i < 8; i++) {
        const T = pat.t[i]; if (!T || T.mute || (act && !act[i])) continue;
        const ss = T.s || [], len = Math.min(ss.length, (T.len | 0) || 16);
        const dur = base * (DIVS[T.div] == null ? 1 : DIVS[T.div]) / (MULS[T.mul] == null ? 1 : MULS[T.mul]);
        for (let n = 0; n < len; n++) if (ss[n] && ss[n].on) { let ph = (n * dur / loop) % 1; if (ph < 0) ph += 1; hits.push({ ph, i }); }
      }
    }
    cache = { key: k, hits }; return cache;
  }
  // position [0,1) du disque A : dernière position + vitesse × temps écoulé ;
  // figée dès que le worklet ne parle plus (aiguille levée, source quittée).
  function disquePos(TB, d) {
    if (!d || !(d.vlong > 0)) return null;
    let dt = 0; if (TB.ctx) { const x = TB.ctx.currentTime - (d.vt || 0); if (x >= 0 && x < 0.08) dt = x; }
    let p = (d.vr || 0) + (d.vsp || 0) * dt * (TB.ctx ? TB.ctx.sampleRate : 48000) / d.vlong;
    return p - Math.floor(p);
  }
  // [VINYLE · PRISE EN MAIN A/B] bouton de la colonne centrale : une seule platine suit le timecode.
  function selecteur(TB, UI, AB) {
    const bs = [0, 1].map((k) => UI.pbtn(AB[k], () => { if (TB.dj.setVinyleDeck) TB.dj.setVinyleDeck(k); sync(); UI.toast('VINYLE · PLATINE ' + AB[k] + ' EN PRISE EN MAIN'); }, ''));
    const el = UI.h('div', { class: 'pop-row dj-vsel', style: 'gap:6px;align-items:center' }, UI.h('span', { class: 'pop-s' }, 'VINYLE →'), ...bs);
    function sync() {
      const a = TB.dj.vinyleDeck | 0;
      bs.forEach((b, k) => { b.classList.toggle('on', a === k); b.setAttribute('aria-pressed', a === k ? 'true' : 'false'); b.setAttribute('aria-label', 'Prise en main vinyle platine ' + AB[k]); });
    }
    sync(); return { el, sync };
  }
  return { ghost, disquePos, selecteur };
})();
