    // ===== [GRAND GRAPHE] pièce jointe : la matrice des tranches du sample choisi =====
    // [TRANCHES] grand graphe : quand la piste choisie est ÉCHANTILLONS en mode TRANCHES, le graphe laisse
    // la place à la matrice des tranches de son sample (8 × 8, 64 tranches au plus).
    function sliceCountOf(buf, p) {
      return (typeof SMP !== 'undefined' && SMP.sliceBounds) ? SMP.sliceBounds(buf, p).length
        : Math.max(1, Math.min(64, Math.ceil(buf.length / (buf.sampleRate * 0.01))));
    }
    // [PADS PAR PAGE] la matrice sample 8 × 8 montre N pads/tranches par page (16, 32 ou 64) :
    // une case = un pad/slice, dans l'ordre (case 1 = pad/slice 1 de la page) ; la page choisit le
    // groupe de N (en mode 16 : page 1/4 = 16 premiers, 2/4 = suivant 16, 3/4, 4/4).
    const MATPADS = [16, 32, 64];
    const matPadsCount = () => { const v = ST.matPads | 0; return MATPADS.indexOf(v) >= 0 ? v : 64; };
    const matPadPages = (n) => 64 / n;
    const matPadPage = (n) => { const pages = 64 / n; return Math.max(0, Math.min(pages - 1, ST.matPage | 0)); };
    // [GRILLE DES PADS] chaque pad de la page est un bloc de cases (4 cases = carré 2 × 2 en mode 16,
    // 2 cases en mode 32, 1 case en mode 64) ; les blocs se lisent dans l'ordre (pad 1 en haut à gauche,
    // puis à droite, puis rangée suivante), donc les slices/pads gardent leur ordre.
    function matTiling(n) {
      const area = 64 / n;
      let best = { bc: area, br: 1, d: 99 };
      for (let bc = 1; bc <= 8; bc++) if (8 % bc === 0) {
        for (let br = 1; br <= 8; br++) if (8 % br === 0 && bc * br === area) {
          const d = Math.abs(bc - br);
          if (d < best.d) best = { bc, br, d };
        }
      }
      return best;
    }
    // [CARRÉS COLORÉS] une teinte distincte par pad/bloc de la page, dans l'ordre :
    // chaque page déploie tout le cercle des teintes (16, 32 ou 64 couleurs).
    function matPadColor(g, n) {
      return 'hsl(' + Math.round((g | 0) * 360 / n) + ', 88%, 58%)';
    }
    // [PADS PAR PAGE] quand on change de page de pads, la piste suit la banque de la première case
    // de la page : le clavier (DO2 = note 36) joue alors la première case de la matrice affichée.
    function matSyncBank() {
      const np = matPadsCount(), page = matPadPage(np);
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) === 1 || (kv.p.map | 0) !== 1) return;
      if (typeof PADS === 'undefined' || !PADS.banks) return;
      const bi = (page * np) >> 4, B = PADS.banks[bi]; if (!B) return;
      if (ST.ech && typeof ST.ech === 'object') ST.ech.bank = bi;
      if (kv.p.bank !== B.id) { TB.setParam(i, 'bank', B.id); TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit'); }
    }
    // [PADS PAR PAGE] barre de sélection au-dessus de la matrice sample : 16, 32 ou 64 pads par page,
    // et sélecteur de pages (16 pads = 4 pages, 32 pads = 2 pages, 64 pads = 1 page).
    function matCtlBuild() {
      const el = h('div', { class: 'mat-ctl', 'aria-label': 'Pads par page de la matrice sample' });
      const seg = h('div', { class: 'mat-seg' });
      const btns = [16, 32, 64].map((v) => {
        const b = h('button', { class: 'mat-b', 'aria-label': v + ' pads par page' }, String(v));
        press(b, { tap: () => {
          // la page affichée suit le pad choisi : passer de 64 à 16 pads garde le pad courant visible
          const st = flatPadState() || flatSliceState();
          ST.matPads = v;
          ST.matPage = st ? Math.max(0, Math.min(matPadPages(v) - 1, Math.floor((st.sel | 0) / v))) : 0;
          matSyncBank();
          CTRL.saveSoon();
        } });
        seg.append(b); return b;
      });
      const pgL = h('button', { class: 'mat-b', 'aria-label': 'Page de pads précédente' }, '◀');
      const pgT = h('span', { class: 'mat-l' }, '1/1');
      const pgR = h('button', { class: 'mat-b', 'aria-label': 'Page de pads suivante' }, '▶');
      const pg = h('div', { class: 'mat-pg' }, pgL, pgT, pgR);
      el.append(h('span', { class: 'mat-k' }, 'PADS'), seg, pg);
      press(pgL, { tap: () => { const np = matPadsCount(), pages = matPadPages(np); ST.matPage = (matPadPage(np) - 1 + pages) % pages; matSyncBank(); CTRL.saveSoon(); } });
      press(pgR, { tap: () => { const np = matPadsCount(), pages = matPadPages(np); ST.matPage = (matPadPage(np) + 1) % pages; matSyncBank(); CTRL.saveSoon(); } });
      return { el, btns, pg, pgL, pgT, pgR };
    }
    const matUi = matCtlBuild(), matCtl = matUi.el, matPadBtns = matUi.btns, matPg = matUi.pg, matPgL = matUi.pgL, matPgT = matUi.pgT, matPgR = matUi.pgR;
    head.insertBefore(matCtl, edPages);
    let matOn = false, matSig = '', matBankKey = '';
    function sliceGraphState() {
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) !== 1) return null;
      if (typeof SMP === 'undefined' || !SMP.get) return null;
      const B = SMP.get(kv.p.bank); if (!B || !B.zones || !B.zones.length) return null;
      const nz = B.zones.length, zi = (((kv.p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      if (!S || !S.buf) return null;
      const count = sliceCountOf(S.buf, kv.p);
      const sel = Math.max(0, Math.min(count - 1, kv.p.slice | 0));
      return { i, count, sel, label: (B.name || 'BANQUE') + ' · ' + (z.n || 'SON') };
    }
    // [TRANCHES · DEUXIÈME MATRICE] double-tap sur le cube d'une piste ÉCHANTILLONS : le graphe s'efface
    // et la colonne de gauche devient une vraie matrice 8 × 8 des tranches du sample,
    // dessinée directement sur le canevas du cube, à la taille de la colonne : cellules carrées, comme la matrice
    // des pas à droite. CUBE.f donne le fondu pendant le zoom 3D ⇄ 2D.
    function flatSliceState() {
      if (!CUBE.flat && !(CUBE.f > 0.01)) return null;
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample') return null;
      const none = { i, count: 0, sel: 0, label: 'AUCUN ÉCHANTILLON' };
      if (typeof SMP === 'undefined' || !SMP.get) return none;
      const B = SMP.get(kv.p.bank); if (!B || !B.zones || !B.zones.length) return none;
      const nz = B.zones.length, zi = (((kv.p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      const label = (B.name || 'BANQUE') + ' · ' + (z && z.n ? z.n : 'SON');
      if (!S || !S.buf) return { i, count: 0, sel: 0, label };
      const count = sliceCountOf(S.buf, kv.p);
      const sel = Math.max(0, Math.min(count - 1, kv.p.slice | 0));
      return { i, count, sel, label };
    }
    // [PADS · MATRICE 8 × 8] en JEU = CLAVIER et MODE DÉCOUPE = PADS, la matrice à plat montre les 64 pads
    // du sampler (A1 → D16, deux rangées par banque) : les cases des sons assignés sont remplies, les autres
    // restent vides. 16 tranches chargées sur PADS A remplissent donc les 16 premières cases.
    function flatPadState() {
      if (!CUBE.flat && !(CUBE.f > 0.01)) return null;
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) === 1 || (kv.p.map | 0) !== 1) return null;
      if (typeof PADS === 'undefined' || !PADS.banks) return null;
      const banks = PADS.banks; if (!banks.some(Boolean)) return null;
      const full = new Uint8Array(64); let n = 0;
      for (let b = 0; b < 4; b++) {
        const X = banks[b]; if (!X || !X.zones) continue;
        for (let k = 0; k < Math.min(16, X.zones.length); k++) {
          const z = X.zones[k]; if (z && (z.smp >= 0 || z.mo)) { full[b * 16 + k] = 1; n++; }
        }
      }
      const e = ST.ech && typeof ST.ech === 'object' ? ST.ech : {};
      const sel = Math.max(0, Math.min(63, (e.bank | 0) * 16 + (e.sel & 15)));
      return { i, full, count: n, sel, label: 'PADS A–D · ' + n + ' SON' + (n > 1 ? 'S' : '') };
    }
    // [TRANCHE · PROPRIÉTÉS] lignes affichées dans la zone PARAMÈTRES quand une case de la matrice
    // des tranches est touchée : numéro, note, début, fin, durée, mode de découpe, échantillon et piste.
    // Renvoie null si la tranche n'existe plus (sample changé, piste changée…).
    function cubeSliceCard(i, k) {
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample') return null;
      const p = kv.p || {};
      const B = (typeof SMP !== 'undefined' && SMP.get) ? SMP.get(p.bank) : null;
      if (!B || !B.zones || !B.zones.length) return null;
      const nz = B.zones.length, zi = (((p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      if (!S || !S.buf) return null;
      const bounds = (typeof SMP.sliceBounds === 'function') ? SMP.sliceBounds(S.buf, p) : null;
      if (!bounds || !bounds.length) return null;
      const n = Math.max(0, Math.min(bounds.length - 1, k | 0)), sb = bounds[n] || { a: 0, b: S.buf.duration || 0 };
      const sec = (v) => { v = +v || 0; return v < 1 ? Math.round(v * 1000) + ' MS' : v.toFixed(2).replace('.', ',') + ' S'; };
      const NOTES = (typeof TB !== 'undefined' && TB.tonal && TB.tonal.NOTES) || ['DO', 'DO#', 'RÉ', 'RÉ#', 'MI', 'FA', 'FA#', 'SOL', 'SOL#', 'LA', 'LA#', 'SI'];
      const nt = ((typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36) | 0) + n, nom = NOTES[((nt % 12) + 12) % 12] + (Math.floor(nt / 12) - 1);
      const label = String((B.name || 'BANQUE') + ' · ' + ((z && z.n) || 'SON')).toUpperCase();
      return [['T1 · TRANCHE', '#' + (n + 1) + ' / ' + bounds.length], ['T2 · NOTE', nom], ['T3 · DÉBUT', sec(sb.a)],
        ['T4 · FIN', sec(sb.b)], ['T5 · DURÉE', sec(sb.b - sb.a)], ['T6 · MODE', (p.smode | 0) === 1 ? 'GRILLE' : 'TRANSITOIRES'],
        ['T7 · ÉCHANTILLON', label], ['T8 · PISTE', 'T' + (i + 1)]];
    }
    function drawFlatSliceMatrix(c, s, W, H, a) {
      // même dessin que la matrice des pas (canvas 432, écart 6, bord 2) : mêmes cellules, mêmes teintes.
      // [CARRÉS COLORÉS] chaque pad/slice disponible est un bloc de cases de sa propre couleur, dans l'ordre ;
      // le pad courant est plein en blanc (comme la tête de lecture), les pads vides restent éteints.
      // [PADS PAR PAGE] en mode 16 (ou 32) la page affiche 16 (ou 32) pads, chacun sur 4 (ou 2) cases :
      // 16 pads = 4 pages de carrés 2 × 2 ; la page choisit le groupe de 16 pads.
      // La grille carrée prend toute la hauteur disponible de la colonne (même taille que la matrice de droite).
      const A = a == null ? 1 : a, n = 8;
      const np = matPadsCount(), page = matPadPage(np);
      const tl = matTiling(np), pcols = 8 / tl.bc;
      const side = Math.max(80, Math.min(W, H)), u = side / 432, gap = 6 * u;
      const cell = (side - gap * 7) / n, halo = 5 * u;
      const x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      c.save();
      c.clearRect(0, 0, W, H);
      // [FOND] pas de fond plein : la matrice des tranches laisse voir le fond de l'écran / du cube
      c.globalAlpha = A;
      for (let k = 0; k < 64; k++) {
        const r = k >> 3, q = k & 7, x = x0 + q * (cell + gap), y = y0 + r * (cell + gap);
        const g = Math.floor(r / tl.br) * pcols + Math.floor(q / tl.bc), idx = page * np + g;
        const inL = s.full ? !!s.full[idx] : idx < s.count, here = inL && idx === s.sel;
        const col = matPadColor(g, np);
        if (inL) {
          // case du pad disponible : couleur de son pad ; pad courant : blanc avec halo
          if (here) { c.globalAlpha = A * 0.35; c.fillStyle = col; c.fillRect(x - halo, y - halo, cell + halo * 2, cell + halo * 2); }
          c.globalAlpha = here ? A : A * (s.full ? 0.82 : 1);
          c.fillStyle = here ? '#FFFFFF' : col;
          c.fillRect(x, y, cell, cell);
        }
        c.globalAlpha = A; c.lineWidth = (here ? 4 : 2) * u;
        c.strokeStyle = here ? '#FFF2D6' : inL ? CTRL.rgba('.38') : CTRL.rgba('.12');
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cell - c.lineWidth, cell - c.lineWidth);
      }
      c.restore();
    }
    // [TRANCHES · ASSIGNATION] chaque case k de la matrice (0–63) est la tranche k+1 : elle est
    // assignée à DO2 + k sur le clavier (PADN = 36). Toucher une case la choisit (p.slice) et la
    // joue, glisser d'une case à l'autre enchaîne les tranches ; au-delà du nombre de tranches, rien.
    // Retourne la case sous (lx, ly) pour la matrice dessinée par drawFlatSliceMatrix, sinon -1.
    function flatSliceCellAt(lx, ly, W, H, count, full) {
      const n = 8, side = Math.max(80, Math.min(W, H)), u = side / 432, gap = 6 * u;
      const cell = (side - gap * 7) / n, x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      const q = Math.floor((lx - x0) / (cell + gap)), r = Math.floor((ly - y0) / (cell + gap));
      if (q < 0 || r < 0 || q >= n || r >= n) return -1;
      // le jeu entre les cases ne déclenche rien (même règle que les cellules de la matrice des pas)
      if (lx - x0 - q * (cell + gap) > cell || ly - y0 - r * (cell + gap) > cell) return -1;
      // [PADS PAR PAGE] la case appartient au bloc (pad) de la page : 4 cases = 1 pad en mode 16
      const np = matPadsCount(), page = matPadPage(np), tl = matTiling(np), pcols = 8 / tl.bc;
      const g = Math.floor(r / tl.br) * pcols + Math.floor(q / tl.bc), idx = page * np + g;
      return full ? (full[idx] ? idx : -1) : idx < count ? idx : -1;
    }
    // Même chose pour la matrice du grand graphe (dessinée par drawSliceMatrix dans le repère du canevas scope).
    function scopeSliceCellAt(lx, ly, W, H, count) {
      const n = 8, grid = Math.min(W - 90, H - 84), cell = grid / n, gap = Math.max(2, Math.round(cell * 0.07));
      const x0 = Math.round((W - grid) / 2), y0 = Math.round((H - grid) / 2) - 4;
      const q = Math.floor((lx - x0) / cell), r = Math.floor((ly - y0) / cell);
      if (q < 0 || r < 0 || q >= n || r >= n) return -1;
      if (lx < x0 + q * cell + gap / 2 || lx > x0 + (q + 1) * cell - gap / 2) return -1;
      if (ly < y0 + r * cell + gap / 2 || ly > y0 + (r + 1) * cell - gap / 2) return -1;
      const k = r * n + q;
      return k < count ? k : -1;
    }
    // Coordonnées (u, v) dans le canevas scope pour un point du canevas du cube, en inversant le quad CUBE.q
    // (transformation bilinéaire des quatre coins, comme drawImage sur le plan). Newton, 6 itérations : netteté au pixel.
    function cubeInvQuad(px, py, q) {
      const A = q[0], B = q[1], D = q[2], C = q[3];
      const sx = A[0] - B[0] - C[0] + D[0], sy = A[1] - B[1] - C[1] + D[1];
      const bx = B[0] - A[0], by = B[1] - A[1], cx = C[0] - A[0], cy = C[1] - A[1];
      let u = 0.5, v = 0.5;
      for (let it = 0; it < 6; it++) {
        const x = A[0] + u * bx + v * cx + u * v * sx, y = A[1] + u * by + v * cy + u * v * sy;
        const dxu = bx + v * sx, dyu = by + v * sy, dxv = cx + u * sx, dyv = cy + u * sy;
        const det = dxu * dyv - dxv * dyu; if (!det) break;
        const ex = x - px, ey = y - py;
        u -= (ex * dyv - ey * dxv) / det; v -= (dxu * ey - dyu * ex) / det;
      }
      return [u, v];
    }
    // [TRANCHES · ASSIGNATION] le grand graphe est plaqué sur le plan par une transformation AFFINE
    // (drawImage transformé par les coins q0, q1, q3) ; le repère de la souris se fait avec ces trois coins,
    // sinon les cases du bas à droite ne tombent pas sur le dessin (le q2 projeté n'est pas A + B - C en 3D).
    function cubeAffineUV(px, py, q) {
      if (!q) return null;
      const A = q[0], B = q[1], C = q[3];
      const ex = B[0] - A[0], ey = B[1] - A[1], fx = C[0] - A[0], fy = C[1] - A[1];
      const det = ex * fy - ey * fx; if (!det) return null;
      const dx = px - A[0], dy = py - A[1];
      return [(dx * fy - dy * fx) / det, (ex * dy - ey * dx) / det];
    }
    // Case de tranche sous un point du canevas du cube : matrice à plat (colonne gauche) ou matrice du grand
    // graphe en 3D. Renvoie -1 hors matrice ou sur une case sans tranche.
    function cubeSliceCellAt(lx, ly, W, H) {
      const pm = flatPadState(), fm = flatSliceState();
      if (pm) return flatSliceCellAt(lx, ly, W, H, 0, pm.full);
      if (fm) return fm.count ? flatSliceCellAt(lx, ly, W, H, fm.count) : -1;
      const gs = sliceGraphState();
      if (!gs || !CUBE.q) return -1;
      const uv = cubeAffineUV(lx, ly, CUBE.q);
      if (!uv) return -1;
      if (uv[0] < 0 || uv[0] > 1 || uv[1] < 0 || uv[1] > 1) return -1;
      return scopeSliceCellAt(uv[0] * scope.width, uv[1] * scope.height, scope.width, scope.height, gs.count);
    }
    // Assigne la tranche k à la piste i et la joue (note racine + k) ; en mode PADS, la piste passe d'abord en
    // TRANCHES pour que la case sonne la tranche. Renvoie la note tenue (à relâcher) ou null.
    function sliceMatrixHit(i, k, vel) {
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || k < 0) return null;
      if ((kv.p.tranches | 0) !== 1) { TB.setParam(i, 'tranches', 1); toast('T' + (i + 1) + ' · TRANCHES'); }
      TB.setParam(i, 'slice', k); TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
      const nt = ((typeof SMP !== 'undefined' && SMP.PADN != null ? SMP.PADN : 36) | 0) + k;
      try { if (TB.ctx) TB.noteOn(i, nt, vel == null ? 0.9 : vel); } catch (e) { /* rien */ }
      return nt;
    }
    // [PADS · MATRICE] toucher une case de la matrice des pads choisit ce pad, relie la piste à sa banque
    // (A à D) et le joue ; la case reste ensuite la sélection du sampler. Renvoie la note tenue.
    function padMatrixHit(i, k, vel) {
      if (typeof PADS === 'undefined' || !PADS.banks || k < 0 || k > 63) return null;
      const b = k >> 4, p = k & 15, B = PADS.banks[b], z = B && B.zones ? B.zones[p] : null; if (!z || (!(z.smp >= 0) && !z.mo)) return null;
      if (ST.ech && typeof ST.ech === 'object') { ST.ech.bank = b; ST.ech.sel = k; if (i >= 4) ST.ech.track = i; }
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (kv && (kv.type !== 'sample' || kv.p.bank !== B.id || (kv.p.map | 0) !== 1)) {
        if (kv.type !== 'sample') TB.setType(i, 'sample');
        TB.setParam(i, 'bank', B.id); TB.setParam(i, 'map', 1); TB.setParam(i, 'mode', 0); TB.setParam(i, 'poly', 16); TB.setParam(i, 'smp', 0);
        TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
      }
      const nt = SMP.PADN + p;
      try { if (TB.ctx) TB.noteOn(i, nt, vel == null ? 0.9 : vel); } catch (e) { /* rien */ }
      return nt;
    }
    function drawSliceMatrix(s) {
      const W = scope.width, H = scope.height, c = sx, col = ROWC[s.i] || '#FFC56A';
      c.clearRect(0, 0, W, H);   // [FOND] pas de fond plein : le plan du cube reste visible derrière les tranches
      const n = 8, grid = Math.min(W - 90, H - 84), cell = grid / n;
      const x0 = Math.round((W - grid) / 2), y0 = Math.round((H - grid) / 2) - 4, gap = Math.max(2, Math.round(cell * 0.07));
      c.save();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '600 ' + Math.max(11, Math.round(cell * 0.28)) + 'px "Share Tech Mono", monospace';
      for (let k = 0; k < 64; k++) {
        const r = Math.floor(k / n), q = k % n, x = x0 + q * cell + gap / 2, y = y0 + r * cell + gap / 2, z = cell - gap;
        const rc = ROWC[r] || col;   // [COULEUR PAR RANGÉE] même palette que la matrice du séquenceur (rouge → rose)
        if (k < s.count) {
          const on = k === s.sel;
          c.globalAlpha = on ? 0.75 : 0.35; c.fillStyle = on ? '#FFFFFF' : rc; c.fillRect(x, y, z, z);
          c.globalAlpha = 0.95; c.strokeStyle = on ? '#FFFFFF' : rc; c.lineWidth = on ? 3 : 1.4; c.strokeRect(x + 1, y + 1, z - 2, z - 2);
          c.globalAlpha = on ? 1 : 0.85; c.fillStyle = on ? '#FFFFFF' : rc; c.fillText(String(k + 1), x + z / 2, y + z / 2 + 1);
        } else {
          c.globalAlpha = 0.25; c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.strokeRect(x + 1, y + 1, z - 2, z - 2);
        }
      }
      c.restore();
      c.save();
      c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '500 13px "Share Tech Mono", monospace';
      c.fillText(String(s.label).toUpperCase().slice(0, 40), W / 2, 20);
      c.fillStyle = col; c.font = '600 15px "Share Tech Mono", monospace';
      c.fillText('TRANCHES · T' + (s.i + 1) + ' · #' + (s.sel + 1) + ' / ' + s.count + ' · TOUCHER = JOUER', W / 2, H - 16);
      c.restore();
    }
    function drawMorph(now) {
      // pièce jointe au graphe : la matrice des tranches de la piste choisie (toucher une case la joue, voir cubeSliceCellAt)
      const gs = sliceGraphState();
      if (gs) { drawSliceMatrix(gs); return; }
      sx.clearRect(0, 0, scope.width, scope.height);
    }
