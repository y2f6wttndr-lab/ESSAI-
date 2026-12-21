/* TAMBOUR·5 — écran DUO : une platine à gauche, la matrice 8×8 à droite.
 * Deux modules seulement (PLATINE A + MATRICE), activés dans RÉGLAGES › DÉVELOPPEUR.
 * La platine passe par TB.dj (nœud tb-deck), la matrice par TB.motif (motifs + son).
 * Licence : GPL-3.0 (voir CREDITS.md). */
const DUO = (() => {
  'use strict';
  const { h, press, toast } = UI;
  const CLE = 'tambour5.duo';
  const N = 8;
  let ON = lire();
  let rafraichir = () => {};

  function lire() {
    try { return Object.assign({ deck: 1, matrix: 1 }, JSON.parse(STORE.lireTexte(CLE) || '{}')); }
    catch (e) { return { deck: 1, matrix: 1 }; }
  }
  function garder() { try { STORE.ecrireTexte(CLE, JSON.stringify(ON)); } catch (e) { /* plein */ } }
  const actif = (n) => ON[n] !== 0;
  function setActif(n, v) {
    if (!(n in ON)) return;
    ON[n] = v ? 1 : 0; garder(); rafraichir();
  }

  const fmt = (s) => {
    s = Math.max(0, +s || 0);
    return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + '.' + String(Math.floor((s % 1) * 10));
  };

  function build() {
    const el = h('section', { class: 'scr duo hidden' });
    const grid = h('div', { class: 'duo-grid' });
    const deck = h('section', { class: 'duo-half' });
    const matrix = h('section', { class: 'duo-half' });
    const mid = h('div', { class: 'duo-mid' });
    const swap = h('button', { class: 'duo-swap', 'aria-label': 'Inverser les deux moitiés' }, '⇄');
    mid.append(swap, h('div', { class: 'lab' }, 'INVERSER'));
    grid.append(deck, mid, matrix);
    el.append(grid);
    let inverse = false;
    press(swap, { tap: () => {
      inverse = !inverse;
      grid.classList.toggle('inverse', inverse);
      grid.append(...(inverse ? [matrix, mid, deck] : [deck, mid, matrix]));
    }, tip: 'INVERSER : la platine passe à droite, la matrice à gauche' });

    // ---------- platine ----------
    const dHead = h('div', { class: 'duo-head' },
      h('span', { class: 'l' }, 'MOITIÉ 1'),
      h('span', { class: 't' }, 'PLATINE A'),
      h('span', { class: 'st' }, 'CHARGÉ'));
    const dBody = h('div', { class: 'duo-body' });
    const cv = h('canvas', { class: 'duo-cv' });
    const wave = h('div', { class: 'duo-wave' }, cv,
      h('div', { class: 'wlab' }, 'PLATINE A'),
      h('div', { class: 'wsub' }, 'AUCUN MORCEAU'),
      h('div', { class: 'wpos' }, '—'));
    const wsub = wave.querySelector('.wsub');
    const dTime = h('div', { class: 'duo-time' },
      h('span', { class: 'g' }, '0:00.0'), h('span', { class: 's' }, '/ 0:00'),
      h('span', { class: 'sp' }), h('span', { class: 'b' }, '— BPM'));
    const tG = dTime.querySelector('.g'), tS = dTime.querySelector('.s'), tB = dTime.querySelector('.b');
    const bPlay = h('button', { class: 'duo-btn' }, '▶ PLAY');
    const bCue = h('button', { class: 'duo-btn' }, 'CUE');
    const bSync = h('button', { class: 'duo-btn' }, 'SYNC');
    const bLoad = h('button', { class: 'duo-btn' }, 'CHARGER');
    const file = h('input', { type: 'file', accept: 'audio/*', style: 'display:none' });
    const row = h('div', { class: 'duo-row' }, bPlay, bCue, bSync, bLoad);
    press(bPlay, { tap: () => { if (TB.dj && TB.dj.on) TB.dj.play(0); }, tip: 'LECTURE / PAUSE DE LA PLATINE A' });
    press(bCue, { tap: () => { if (TB.dj && TB.dj.on) TB.dj.cue(0); }, tip: 'RETOUR AU CUE' });
    press(bSync, { tap: () => { if (TB.dj && TB.dj.on) TB.dj.sync(0); }, tip: 'SYNC : LA PLATINE A SUIT LE MAÎTRE' });
    press(bLoad, { tap: () => file.click(), tip: 'CHARGER UN MORCEAU DANS LA PLATINE A' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      bLoad.textContent = '…';
      try {
        const r = await TB.dj.load(0, await f.arrayBuffer(), f.name.replace(/\.[^.]+$/, ''));
        toast('PLATINE A · ' + f.name + (r && r.bpm ? ' · ' + Math.round(r.bpm * 10) / 10 + ' BPM' : ''));
      } catch (e) { toast('CHARGEMENT IMPOSSIBLE : ' + e.message); }
      bLoad.textContent = 'CHARGER'; refresh();
    });
    const pitch = h('input', { type: 'range', min: '-8', max: '8', step: '.1', value: '0', 'aria-label': 'Pitch platine A' });
    const vol = h('input', { type: 'range', min: '0', max: '1', step: '.01', value: '1', 'aria-label': 'Volume platine A' });
    pitch.addEventListener('input', () => { if (TB.dj && TB.dj.on) TB.dj.pitch(0, +pitch.value / 100); });
    vol.addEventListener('input', () => { if (TB.dj && TB.dj.on) TB.dj.vol(0, +vol.value); });
    const sliders = h('div', { class: 'duo-sliders' },
      h('div', { class: 'duo-sl' }, h('label', {}, 'PITCH'), pitch),
      h('div', { class: 'duo-sl' }, h('label', {}, 'VOLUME'), vol));
    dBody.append(wave, dTime, row, sliders, file);
    deck.append(dHead, dBody);
    const dOff = h('div', { class: 'duo-off' }, 'PLATINE A COUPÉE · RÉGLAGES › DÉVELOPPEUR');
    deck.append(dOff); dOff.style.display = 'none';

    // ---------- matrice ----------
    const mHead = h('div', { class: 'duo-head' },
      h('span', { class: 'l' }, 'MOITIÉ 2'),
      h('span', { class: 't' }, 'MATRICE'),
      h('span', { class: 'st' }, '8 × 8'));
    const mBody = h('div', { class: 'duo-matrix' });
    const head = h('div', { class: 'duo-mat-head' }, h('span', {}));
    const cols = [];
    for (let k = 0; k < N; k++) {
      const b = h('button', { class: 'c', 'aria-label': 'Lancer la scène ' + (k + 1) }, String(k + 1));
      press(b, { tap: () => lancerScene(k), long: () => toast('SCÈNE ' + (k + 1) + ' : TOUCHER POUR LANCER LES MOTIFS DE LA COLONNE') });
      cols.push(b); head.append(b);
    }
    const cellsBox = h('div', { class: 'duo-cells' });
    const cells = [];
    for (let i = 0; i < N; i++) {
      cellsBox.append(h('div', { class: 'duo-rl' }, 'T' + (i + 1)));
      const rowC = [];
      for (let k = 0; k < N; k++) {
        const c = h('button', { class: 'duo-cell', 'aria-label': 'T' + (i + 1) + ' mémoire ' + (k + 1) });
        press(c, { tap: () => charger(i, k), long: () => ranger(i, k), tip: 'T' + (i + 1) + ' · MÉMOIRE ' + (k + 1) + ' : TOUCHER = JOUER, APPUI LONG = ENREGISTRER' });
        rowC.push(c); cellsBox.append(c);
      }
      cells.push(rowC);
    }
    const bScene = h('button', { class: 'duo-btn' }, '▶ SCÈNE 1');
    const bStop = h('button', { class: 'duo-btn' }, 'STOP');
    const bRand = h('button', { class: 'duo-btn' }, 'ALÉATOIRE');
    let scene = -1;
    press(bScene, { tap: () => lancerScene(scene), tip: 'LANCER LA SCÈNE SÉLECTIONNÉE' });
    press(bStop, { tap: () => { if (TB.stop) TB.stop(); toast('STOP'); }, tip: 'ARRÊTER LE SÉQUENCEUR' });
    press(bRand, { tap: () => { if (TB.random) { TB.random.full(0); toast('T1 ALÉATOIRE'); refresh(); } }, tip: 'NOUVEAU MOTIF ALÉATOIRE SUR T1' });
    const tools = h('div', { class: 'duo-tools' }, bScene, bStop, bRand);
    mBody.append(head, cellsBox, tools);
    matrix.append(mHead, mBody);
    const mOff = h('div', { class: 'duo-off' }, 'MATRICE COUPÉE · RÉGLAGES › DÉVELOPPEUR');
    matrix.append(mOff); mOff.style.display = 'none';

    // ---------- actions matrice ----------
    function charger(i, k) {
      if (!TB.motif) return;
      if (TB.motif.load(i, k)) { TB.save(); CTRL.syncFromPattern(); toast('T' + (i + 1) + ' ← M' + (k + 1)); }
      else toast('M' + (k + 1) + ' VIDE · APPUI LONG POUR ENREGISTRER');
      refresh();
    }
    function ranger(i, k) {
      if (!TB.motif) return;
      TB.motif.store(i, k); TB.save();
      toast('T' + (i + 1) + ' → M' + (k + 1));
      refresh();
    }
    function lancerScene(k) {
      if (!TB.motif) return;
      scene = k; bScene.textContent = '▶ SCÈNE ' + (k + 1);
      let n = 0;
      for (let i = 0; i < N; i++) { const g = TB.motif.get(i); if (g.slots[k] && TB.motif.load(i, k)) n++; }
      if (n) { TB.save(); CTRL.syncFromPattern(); toast('SCÈNE ' + (k + 1) + ' · ' + n + ' PISTE' + (n > 1 ? 'S' : '')); }
      else toast('SCÈNE ' + (k + 1) + ' VIDE');
      refresh();
    }

    // ---------- mise à jour ----------
    let last = '', lastWf = '', t0 = 0;
    function refresh() {
      const dOn = actif('deck') && TB.dj && TB.dj.on;
      dHead.querySelector('.st').textContent = dOn ? 'CHARGÉ' : 'COUPÉ';
      dHead.querySelector('.st').classList.toggle('off', !dOn);
      dBody.style.display = dOn ? '' : 'none'; dOff.style.display = dOn ? 'none' : '';

      const mOn = actif('matrix');
      mHead.querySelector('.st').textContent = mOn ? '8 × 8' : 'COUPÉ';
      mHead.querySelector('.st').classList.toggle('off', !mOn);
      mBody.style.display = mOn ? '' : 'none'; mOff.style.display = mOn ? 'none' : '';

      if (mOn && TB.motif) {
        const gs = []; let sig = '';
        for (let i = 0; i < N; i++) {
          const g = TB.motif.get(i); gs.push(g);
          sig += g.slot + ':' + g.slots.slice(0, N).map((x) => x ? (x.len + '.' + x.notes) : '-').join(',') + '|';
        }
        if (sig !== last) {
          last = sig;
          for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
            const c = cells[i][k], s = gs[i].slots[k];
            c.classList.toggle('on', !!s);
            c.classList.toggle('cur', !!s && gs[i].slot === k);
            c.textContent = s ? (k + 1) : '';
            c.title = 'T' + (i + 1) + ' · M' + (k + 1) + (s ? ' · ' + s.notes + ' NOTE' + (s.notes > 1 ? 'S' : '') : ' · VIDE');
          }
          cols.forEach((b, k) => b.classList.toggle('cur', k === scene));
        }
      }
      if (dOn) {
        const D = TB.dj.deck(0), I = TB.dj.info(0);
        const wf = D.wf ? [D.n, D.wf.length, D.wf[0], D.wf[D.wf.length - 1]].join('|') : '';
        if (wf !== lastWf) { lastWf = wf; draw(); }
        wsub.textContent = D.n ? (D.name || 'MORCEAU') + ' · ' + (D.bpm ? Math.round(D.bpm * 10) / 10 + ' BPM' : 'TEMPO ?') : 'AUCUN MORCEAU';
        tG.textContent = I ? fmt(I.pos) : '0:00.0';
        tS.textContent = '/ ' + (D.n ? fmt(D.dur) : '0:00');
        tB.textContent = (D.bpm ? (Math.round(D.bpm * 10) / 10) + ' BPM' : '— BPM') + (D.src === 4 ? ' · TAMBOUR VINYLE' : D.src === 3 ? ' · TAMBOUR' : '');
        bPlay.classList.toggle('on', !!D.play);
        bPlay.textContent = D.play ? '❚❚ PAUSE' : '▶ PLAY';
        bSync.classList.toggle('on', !!D.sync);
        draw();
      }
    }

    function draw() {
      const D = TB.dj && TB.dj.on ? TB.dj.deck(0) : null;
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d'); if (!g) return;
      g.clearRect(0, 0, W, H);
      g.strokeStyle = 'rgba(143,216,194,.12)'; g.lineWidth = 1;
      for (let x = 0; x < W; x += 8 * dpr) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      const wf = D && D.wf;
      if (wf && wf.length) {
        const n = Math.min(600, Math.floor(W / dpr));
        g.fillStyle = '#5da28d';
        for (let i = 0; i < n; i++) {
          const v = Math.abs(wf[Math.floor(i / n * wf.length)] || 0), h = Math.max(1, v * H * 0.46);
          g.fillRect(i * dpr, H / 2 - h, Math.max(1, dpr), h * 2);
        }
      } else {
        g.strokeStyle = '#E8A33D'; g.lineWidth = 1.5 * dpr;
        g.beginPath();
        for (let x = 0; x <= W; x += 3 * dpr) {
          const y = H / 2 + Math.sin(x / (18 * dpr)) * H * .16 + Math.sin(x / (7 * dpr)) * H * .04;
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      const I = D && TB.dj.info(0);
      if (I && D.dur) {
        const x = Math.max(0, Math.min(W, I.pos / D.dur * W));
        g.strokeStyle = '#E8A33D'; g.lineWidth = 2 * dpr;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
      }
    }

    function frame(now) {
      if (now - t0 < 180) return;
      t0 = now; refresh();
    }
    rafraichir = refresh;
    refresh();
    return { el, frame, enter: () => { refresh(); setTimeout(draw, 30); }, refresh };
  }

  return { build, actif, setActif, get on() { return ON; } };
})();
