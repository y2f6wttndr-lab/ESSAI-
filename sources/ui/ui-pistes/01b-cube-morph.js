    // ===== [GRAND GRAPHE] pièce jointe : la matrice des tranches de 10 ms du sample choisi =====
    // [TRANCHES 10 ms] grand graphe : quand la piste choisie est ÉCHANTILLONS en mode TRANCHES, le graphe laisse
    // la place à la matrice des tranches de 10 ms de son sample (8 × 8, 64 tranches au plus).
    function sliceGraphState() {
      const i = ST.sel, kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || (kv.p.tranches | 0) !== 1) return null;
      if (typeof SMP === 'undefined' || !SMP.get) return null;
      const B = SMP.get(kv.p.bank); if (!B || !B.zones || !B.zones.length) return null;
      const nz = B.zones.length, zi = (((kv.p.smp | 0) % nz) + nz) % nz, z = B.zones[zi];
      const S = z && z.smp >= 0 && B.samples ? B.samples[z.smp] : null;
      if (!S || !S.buf) return null;
      const frames = Math.max(1, Math.round(S.buf.sampleRate * 10 / 1000));
      const count = Math.max(1, Math.min(64, Math.ceil(S.buf.length / frames)));
      const sel = Math.max(0, Math.min(count - 1, kv.p.slice | 0));
      return { i, count, sel, label: (B.name || 'BANQUE') + ' · ' + (z.n || 'SON') };
    }
    // [TRANCHES 10 ms · DEUXIÈME MATRICE] double-tap sur le cube d'une piste ÉCHANTILLONS : le graphe s'efface
    // et la colonne de gauche devient une vraie matrice 8 × 8 des tranches de 10 ms du sample,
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
      const frames = Math.max(1, Math.round(S.buf.sampleRate * 10 / 1000));
      const count = Math.max(1, Math.min(64, Math.ceil(S.buf.length / frames)));
      const sel = Math.max(0, Math.min(count - 1, kv.p.slice | 0));
      return { i, count, sel, label };
    }
    function drawFlatSliceMatrix(c, s, W, H, a) {
      // même dessin que la matrice des pas (canvas 432, écart 6, bord 2) : mêmes cellules, mêmes teintes,
      // cases teintées/encadrées pour les tranches disponibles (comme la longueur de la matrice des pas),
      // cases éteintes au-delà, tranche courante pleine en blanc (comme la tête de lecture).
      // La grille carrée prend toute la hauteur disponible de la colonne (même taille que la matrice de droite).
      const A = a == null ? 1 : a, n = 8, col = ROWC[s.i] || '#FFC56A';
      const side = Math.max(80, Math.min(W, H)), u = side / 432, gap = 6 * u;
      const cell = (side - gap * 7) / n, halo = 5 * u;
      const x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      c.save();
      c.clearRect(0, 0, W, H);
      c.globalAlpha = A; c.fillStyle = '#0C0C0B'; c.fillRect(0, 0, W, H);
      for (let k = 0; k < 64; k++) {
        const r = k >> 3, q = k & 7, x = x0 + q * (cell + gap), y = y0 + r * (cell + gap), inL = k < s.count, here = k === s.sel;
        if (inL) {
          c.globalAlpha = A; c.fillStyle = (k % 4 === 0) ? CTRL.rgba('.16') : CTRL.rgba('.09'); c.fillRect(x, y, cell, cell);
        }
        if (here) {
          c.globalAlpha = A * 0.35; c.fillStyle = col; c.fillRect(x - halo, y - halo, cell + halo * 2, cell + halo * 2);
          c.globalAlpha = A; c.fillStyle = '#FFFFFF'; c.fillRect(x, y, cell, cell);
        }
        c.globalAlpha = A; c.lineWidth = (here ? 4 : 2) * u;
        c.strokeStyle = here ? '#FFF2D6' : inL ? CTRL.rgba('.38') : CTRL.rgba('.12');
        c.strokeRect(x + c.lineWidth / 2, y + c.lineWidth / 2, cell - c.lineWidth, cell - c.lineWidth);
      }
      c.restore();
    }
    // [TRANCHES 10 ms · ASSIGNATION] chaque case k de la matrice (0–63) est la tranche k+1 : elle est
    // assignée à la note racine + k du clavier de la piste. Toucher une case la choisit (p.slice) et la
    // joue, glisser d'une case à l'autre enchaîne les tranches ; au-delà du nombre de tranches, rien.
    // Retourne la case sous (lx, ly) pour la matrice dessinée par drawFlatSliceMatrix, sinon -1.
    function flatSliceCellAt(lx, ly, W, H, count) {
      const n = 8, side = Math.max(80, Math.min(W, H)), u = side / 432, gap = 6 * u;
      const cell = (side - gap * 7) / n, x0 = Math.round((W - side) / 2), y0 = Math.round((H - side) / 2);
      const q = Math.floor((lx - x0) / (cell + gap)), r = Math.floor((ly - y0) / (cell + gap));
      if (q < 0 || r < 0 || q >= n || r >= n) return -1;
      // le jeu entre les cases ne déclenche rien (même règle que les cellules de la matrice des pas)
      if (lx - x0 - q * (cell + gap) > cell || ly - y0 - r * (cell + gap) > cell) return -1;
      const k = r * n + q;
      return k < count ? k : -1;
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
    // Case de tranche sous un point du canevas du cube : matrice à plat (colonne gauche) ou matrice du grand
    // graphe en 3D. Renvoie -1 hors matrice ou sur une case sans tranche.
    function cubeSliceCellAt(lx, ly, W, H) {
      const fm = flatSliceState();
      if (fm) return fm.count ? flatSliceCellAt(lx, ly, W, H, fm.count) : -1;
      const gs = sliceGraphState();
      if (!gs || !CUBE.q) return -1;
      const uv = cubeInvQuad(lx, ly, CUBE.q);
      if (uv[0] < 0 || uv[0] > 1 || uv[1] < 0 || uv[1] > 1) return -1;
      return scopeSliceCellAt(uv[0] * scope.width, uv[1] * scope.height, scope.width, scope.height, gs.count);
    }
    // Assigne la tranche k à la piste i et la joue (note racine + k) ; en mode PADS, la piste passe d'abord en
    // TRANCHES 10 ms pour que la case sonne la tranche. Renvoie la note tenue (à relâcher) ou null.
    function sliceMatrixHit(i, k, vel) {
      const kv = ETAT.kit && ETAT.kit.v ? ETAT.kit.v[i] : null;
      if (!kv || kv.type !== 'sample' || k < 0) return null;
      if ((kv.p.tranches | 0) !== 1) { TB.setParam(i, 'tranches', 1); toast('T' + (i + 1) + ' · TRANCHES 10 ms'); }
      TB.setParam(i, 'slice', k); TB.commit(); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit');
      const nt = (kv.root | 0) + k;
      try { if (TB.ctx) TB.noteOn(i, nt, vel == null ? 0.9 : vel); } catch (e) { /* rien */ }
      return nt;
    }
    function drawSliceMatrix(s) {
      const W = scope.width, H = scope.height, c = sx, col = ROWC[s.i] || '#FFC56A';
      c.clearRect(0, 0, W, H); c.fillStyle = '#0C0C0B'; c.fillRect(0, 0, W, H);
      const n = 8, grid = Math.min(W - 90, H - 84), cell = grid / n;
      const x0 = Math.round((W - grid) / 2), y0 = Math.round((H - grid) / 2) - 4, gap = Math.max(2, Math.round(cell * 0.07));
      c.save();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '600 ' + Math.max(11, Math.round(cell * 0.28)) + 'px "Share Tech Mono", monospace';
      for (let k = 0; k < 64; k++) {
        const r = Math.floor(k / n), q = k % n, x = x0 + q * cell + gap / 2, y = y0 + r * cell + gap / 2, z = cell - gap;
        if (k < s.count) {
          const on = k === s.sel;
          c.globalAlpha = on ? 0.75 : 0.2; c.fillStyle = col; c.fillRect(x, y, z, z);
          c.globalAlpha = 0.95; c.strokeStyle = on ? '#FFFFFF' : col; c.lineWidth = on ? 3 : 1.4; c.strokeRect(x + 1, y + 1, z - 2, z - 2);
          c.globalAlpha = on ? 1 : 0.85; c.fillStyle = on ? '#FFFFFF' : col; c.fillText(String(k + 1), x + z / 2, y + z / 2 + 1);
        } else {
          c.globalAlpha = 0.25; c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.strokeRect(x + 1, y + 1, z - 2, z - 2);
        }
      }
      c.restore();
      c.save();
      c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '500 13px "Share Tech Mono", monospace';
      c.fillText(String(s.label).toUpperCase().slice(0, 40), W / 2, 20);
      c.fillStyle = col; c.font = '600 15px "Share Tech Mono", monospace';
      c.fillText('TRANCHES 10 ms · T' + (s.i + 1) + ' · #' + (s.sel + 1) + ' / ' + s.count + ' · TOUCHER = JOUER', W / 2, H - 16);
      c.restore();
    }
    function drawMorph(now) {
      // pièce jointe au graphe : la matrice des tranches de la piste choisie (toucher une case la joue, voir cubeSliceCellAt)
      const gs = sliceGraphState();
      if (gs) { drawSliceMatrix(gs); return; }
      sx.clearRect(0, 0, scope.width, scope.height);
    }
