/* TAMBOUR·5 — MOD SAMPLER À SLICING 10 ms  (mod/sampler-slice.js)
 *
 * « Sans Bluetooth » : le slicing est purement local. Le Bluetooth (ISO/LC3) n'est que le transport.
 * On reprend donc la méthode fournie — frames de 10 ms, buffers circulaires, callback de réception,
 * traitement par tranche puis sortie — et on l'applique à un sampler local TAMBOUR·5 :
 *
 *   · init_audio_pipeline(sample_rate, canaux, slices)  → structure calquée sur audio_pipeline_t
 *   · audio_receive_callback(p, data, n, process, out)  → écrit dans le buffer circulaire puis traite
 *                                                          CHAQUE tranche prête (while, et non if)
 *   · une tranche = samples_per_frame × num_channels échantillons entrelacés
 *     (480 × 2 = 960 à 48 kHz stéréo), soit exactement 10 ms.
 *
 * Corrections par rapport à l'exemple C fourni :
 *   - num_channels est pris en compte dans buffer_size et slice_size_samples ;
 *   - le buffer circulaire reboucle avec modulo ;
 *   - le callback traite TOUTES les tranches disponibles (while) ;
 *   - capacité contrôlée, allocation unique, pas de fuite ;
 *   - le tampon de sortie est réutilisé (pas de nouvelle allocation par tranche).
 *
 * Intégration TAMBOUR·5 : ce fichier s'enregistre comme module sonore « SAMPLER SLICE » (TB_MODULE).
 * Il joue les échantillons des banques SMP (module ÉCHANTILLONS) : on choisit l'échantillon dans
 * le réglage ÉCHANTILLON, puis :
 *   ONE-SHOT  lit tout l'échantillon, tranche par tranche ;
 *   BOUCLE    boucle tout l'échantillon, tranche par tranche ;
 *   TRANCHE   boucle les N tranches consécutives choisies (départ + nombre).
 * La lecture se fait dans un AudioWorklet « tb-slice » : les tranches de 10 ms sont envoyées
 * au fil audio et lues une par une, avec fondu d'attaque / de relâchement et polyphonie.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  var FRAME_MS = 10;
  var BIT_DEPTH = 16;

  // ================= 1. MÉTHODE DE SLICING (miroir JS du pipeline C) =================
  // init_audio_pipeline(sample_rate) : construit la structure et alloue les deux buffers circulaires.
  // Champs calqués sur la structure fournie (snake_case) ; les positions write/read/available s'y ajoutent.
  function init_audio_pipeline(sample_rate, num_channels, num_slices) {
    var sr = sample_rate || 48000;
    var ch = Math.max(1, (num_channels | 0) || 2);
    var ns = Math.max(1, (num_slices | 0) || 5);
    var spf = Math.max(1, Math.round(sr * FRAME_MS / 1000));   // samples_per_frame (par canal)
    var slice = spf * ch;                                       // slice = échantillons entrelacés
    var size = slice * ns;
    return {
      sample_rate: sr,
      frame_size_ms: FRAME_MS,
      samples_per_frame: spf,
      bit_depth: BIT_DEPTH,
      num_channels: ch,
      buffer_in: new Float32Array(size),
      buffer_out: new Float32Array(size),
      buffer_size: size,
      slice_size_samples: slice,
      num_slices: ns,
      latency_ms: FRAME_MS * ns,
      write_pos: 0,
      read_pos: 0,
      available: 0
    };
  }

  function reset_audio_pipeline(p) {
    p.write_pos = 0; p.read_pos = 0; p.available = 0;
  }

  // Nombre de tranches complètes prêtes dans le buffer.
  function available_slices(p) {
    return Math.floor(p.available / p.slice_size_samples);
  }

  // Copie une tranche du buffer circulaire vers un tampon (rebouclage modulo), puis consomme.
  function take_slice(p) {
    var n = p.slice_size_samples, size = p.buffer_size, out = new Float32Array(n), r = p.read_pos;
    for (var i = 0; i < n; i++) {
      out[i] = p.buffer_in[r];
      r = (r + 1) % size;
    }
    p.read_pos = r;
    p.available -= n;
    return out;
  }

  // Callback de réception : écrit un bloc dans le buffer circulaire, puis traite CHAQUE tranche
  // complète (équivalent du while nécessaire à la place du if de l'exemple). process(valeur, i, p)
  // est le traitement de l'échantillon ; output(tranche, n) reçoit la tranche traitée.
  function audio_receive_callback(p, data, num_samples, process, output) {
    var n = num_samples == null ? data.length : Math.min(num_samples, data.length);
    var free = p.buffer_size - p.available;
    if (n > free) n = free;                                  // pas de débordement : on tronque
    for (var i = 0; i < n; i++) {
      p.buffer_in[p.write_pos] = data[i];
      p.write_pos = (p.write_pos + 1) % p.buffer_size;
    }
    p.available += n;
    var count = 0;
    while (p.available >= p.slice_size_samples) {
      var slice = take_slice(p);
      if (process) for (var j = 0; j < slice.length; j++) slice[j] = process(slice[j], j, p);
      if (output) output(slice, slice.length);
      count++;
    }
    return count;
  }

  // Découpe un AudioBuffer en tranches de 10 ms (échantillons entrelacés stéréo).
  // reverse = true lit l'échantillon à l'envers avant découpe.
  function slice_audio_buffer(buf, target_sample_rate, reverse) {
    var outSr = target_sample_rate || buf.sampleRate;
    var ratio = buf.sampleRate / outSr;
    var chs = Math.min(2, buf.numberOfChannels);
    var srcL = buf.getChannelData(0);
    var srcR = chs > 1 ? buf.getChannelData(1) : srcL;
    var outLen = Math.max(1, Math.floor(buf.length / ratio));
    var spf = Math.max(1, Math.round(outSr * FRAME_MS / 1000));
    var nFrames = Math.ceil(outLen / spf);
    var frames = new Array(nFrames);
    for (var f = 0; f < nFrames; f++) {
      var fr = new Float32Array(spf * 2);
      for (var i = 0; i < spf; i++) {
        var idx = f * spf + i;
        var srcPos = reverse ? (outLen - 1 - idx) : idx;
        if (srcPos < 0 || srcPos >= outLen) continue;
        var x = srcPos * ratio, i0 = Math.floor(x), frac = x - i0;
        var l = srcL[i0] + ((srcL[i0 + 1] || 0) - srcL[i0]) * frac;
        var r = srcR[i0] + ((srcR[i0 + 1] || 0) - srcR[i0]) * frac;
        fr[i * 2] = l; fr[i * 2 + 1] = r;
      }
      frames[f] = fr;
    }
    return {
      frames: frames,
      samples_per_frame: spf,
      slice_size_samples: spf * 2,
      channels: 2,
      sample_rate: outSr,
      num_frames: nFrames,
      duration: outLen / outSr
    };
  }

  // ================= 2. PROCESSEUR AUDIOWORKLET « tb-slice » =================
  // Il reçoit les tranches de 10 ms (frames déjà découpées) et les joue une par une ; changement de
  // tranche aux frontières de frame, fondu d'attaque et de relâchement, jusqu'à 8 voix.
  var WORKLET_SRC = [
    "class TBSlice extends AudioWorkletProcessor {",
    "  constructor() {",
    "    super();",
    "    this.frames = null;",
    "    this.frameCount = 0;",
    "    this.samplesPerFrame = 0;",
    "    this.voices = [];",
    "    this.maxVoices = 8;",
    "    this.port.onmessage = (e) => this.onMsg(e.data || {});",
    "  }",
    "  onMsg(m) {",
    "    if (m.y === 'load') {",
    "      this.frames = m.frames || null;",
    "      this.frameCount = this.frames ? this.frames.length : 0;",
    "      this.samplesPerFrame = m.samplesPerFrame || (this.frames && this.frames[0] ? this.frames[0].length >> 1 : 0);",
    "      this.voices.length = 0;",
    "      return;",
    "    }",
    "    if (m.y === 'on') {",
    "      if (!this.frames || !this.frameCount || !this.samplesPerFrame) return;",
    "      let v = null;",
    "      for (const x of this.voices) if (!x.active) { v = x; break; }",
    "      if (!v) {",
    "        if (this.voices.length >= this.maxVoices) {",
    "          let oi = 0;",
    "          for (let k = 1; k < this.voices.length; k++) if (this.voices[k].t0 < this.voices[oi].t0) oi = k;",
    "          v = this.voices[oi];",
    "        } else { v = { active: false }; this.voices.push(v); }",
    "      }",
    "      const mode = m.mode | 0, n = this.frameCount;",
    "      let start = Math.max(0, Math.min(m.slice | 0, n - 1));",
    "      const len = Math.max(1, Math.min(m.len | 0 || 1, n));",
    "      const end = Math.min(n, start + len);",
    "      if (mode === 2 && start >= end) start = end - 1;",
    "      v.active = true;",
    "      v.mode = mode;",
    "      v.cur = mode === 2 ? start : 0;",
    "      v.loopStart = mode === 2 ? start : 0;",
    "      v.loopEnd = mode === 2 ? end : n;",
    "      v.pos = 0;",
    "      v.gain = m.gain == null ? 1 : m.gain;",
    "      v.env = 0;",
    "      v.attack = Math.max(1, Math.round((m.atk == null ? 0.001 : m.atk) * sampleRate));",
    "      const rel = Math.max(0.002, m.rel == null ? 0.05 : m.rel);",
    "      v.relCoef = Math.exp(-1 / (sampleRate * rel / 4));",
    "      v.rel = 0;",
    "      v.note = m.note;",
    "      v.t0 = currentTime;",
    "      return;",
    "    }",
    "    if (m.y === 'off') {",
    "      for (const v of this.voices) if (v.active && v.note === m.note && v.mode !== 0) v.rel = 1;",
    "      return;",
    "    }",
    "    if (m.y === 'all') {",
    "      for (const v of this.voices) if (v.active) v.rel = 1;",
    "    }",
    "  }",
    "  process(inputs, outputs) {",
    "    const O = outputs[0], L = O[0], R = O[1] || O[0], n = L.length;",
    "    for (let k = 0; k < this.voices.length; k++) {",
    "      const v = this.voices[k];",
    "      if (!v || !v.active) continue;",
    "      for (let j = 0; j < n; j++) {",
    "        if (v.rel) {",
    "          v.env += (0 - v.env) * (1 - v.relCoef);",
    "          if (v.env < 0.0005) { v.active = false; break; }",
    "        } else if (v.env < 1) {",
    "          v.env += 1 / v.attack;",
    "          if (v.env > 1) v.env = 1;",
    "        }",
    "        const fr = this.frames[v.cur];",
    "        if (!fr) { v.active = false; break; }",
    "        const i = v.pos * 2;",
    "        const g = v.env * v.gain;",
    "        const l = (fr[i] || 0) * g;",
    "        const r = (fr[i + 1] != null ? fr[i + 1] : (fr[i] || 0)) * g;",
    "        L[j] += l;",
    "        if (R !== L) R[j] += r;",
    "        v.pos++;",
    "        if (v.pos >= this.samplesPerFrame) {",
    "          v.pos = 0;",
    "          if (v.mode === 0) {",
    "            v.cur++;",
    "            if (v.cur >= this.frameCount) { v.active = false; break; }",
    "          } else if (v.mode === 1) {",
    "            v.cur++;",
    "            if (v.cur >= this.frameCount) v.cur = 0;",
    "          } else {",
    "            v.cur++;",
    "            if (v.cur >= v.loopEnd) v.cur = v.loopStart;",
    "          }",
    "        }",
    "      }",
    "    }",
    "    for (let j = 0; j < n; j++) {",
    "      if (L[j] > 1) L[j] = 1; else if (L[j] < -1) L[j] = -1;",
    "      if (R !== L) { if (R[j] > 1) R[j] = 1; else if (R[j] < -1) R[j] = -1; }",
    "    }",
    "    return true;",
    "  }",
    "}",
    "registerProcessor('tb-slice', TBSlice);"
  ].join('\n');

  // ================= 3. LECTURE ET INTÉGRATION TAMBOUR·5 =================
  var workletReady = new WeakMap();   // AudioContext → Promise<bool>
  var nodes = new Map();              // piste → { ctx, node, loaded_key }
  var slice_cache = new WeakMap();    // AudioBuffer → Map(clé → tranches découpées)

  function ensure_worklet(c) {
    if (!c || !c.audioWorklet) return Promise.resolve(false);
    var pr = workletReady.get(c);
    if (pr) return pr;
    var url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
    pr = c.audioWorklet.addModule(url).then(function () { URL.revokeObjectURL(url); return true; },
      function () {
        try { URL.revokeObjectURL(url); } catch (e) { /* rien */ }
        return c.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(WORKLET_SRC)).then(function () { return true; }, function () { return false; });
      });
    workletReady.set(c, pr);
    return pr;
  }

  // Échantillons disponibles : toutes les zones avec audio des banques SMP, à plat.
  function flat_samples() {
    if (typeof SMP === 'undefined' || !SMP.list) return [];
    var out = [];
    var banks = SMP.list();
    for (var i = 0; i < banks.length; i++) {
      var B = banks[i];
      if (!B || !B.zones) continue;
      for (var k = 0; k < B.zones.length; k++) {
        var z = B.zones[k];
        if (!z || !(z.smp >= 0)) continue;
        var S = B.samples && B.samples[z.smp];
        if (!S || !S.buf) continue;
        out.push({ bank: B, zone: z, zone_index: k, buf: S.buf, sample_index: z.smp,
          key: B.id + ':' + z.smp, label: (B.name || 'BANQUE') + ' · ' + (z.n || 'SON') });
      }
    }
    return out;
  }

  function get_slices(buf, sr, rev) {
    var m = slice_cache.get(buf);
    if (!m) { m = new Map(); slice_cache.set(buf, m); }
    var key = (sr | 0) + '|' + (rev ? 1 : 0);
    var s = m.get(key);
    if (!s) { s = slice_audio_buffer(buf, sr, !!rev); m.set(key, s); }
    return s;
  }

  function track_node(i, A) {
    var c = A.ctx, e = nodes.get(i);
    if (e && e.ctx === c) return e;
    var nd = new AudioWorkletNode(c, 'tb-slice', {
      numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
      channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'discrete'
    });
    try {
      var dst = A.G && A.G.V && A.G.V[i] && A.G.V[i].inp;
      if (dst) nd.connect(dst);
    } catch (x) { /* route indisponible */ }
    e = { ctx: c, node: nd, loaded_key: '' };
    nodes.set(i, e);
    return e;
  }

  function trigger(i, m, A) {
    var kv = A.S.kit.v[i];
    if (!kv) return;
    var p = kv.p || {};
    var flat = flat_samples();
    if (!flat.length) return;
    var idx = p.smp | 0;
    if (idx < 0 || idx >= flat.length) idx = 0;
    var ent = flat[idx];
    var sl;
    try { sl = get_slices(ent.buf, A.ctx.sampleRate, !!p.rev); } catch (x) { return; }
    var e;
    try { e = track_node(i, A); } catch (x) { ensure_worklet(A.ctx); return; }
    var key = ent.key + '|' + (p.rev ? 1 : 0);
    if (e.loaded_key !== key) {
      e.loaded_key = key;
      e.node.port.postMessage({ y: 'load', frames: sl.frames, samplesPerFrame: sl.samples_per_frame });
    }
    var vel = m.v == null ? 1 : Math.max(0, Math.min(1.5, m.v));
    var pv = p.vel == null ? 0.8 : p.vel;
    var peak = (p.gain == null ? 1 : p.gain) * (1 - pv + pv * vel);
    e.node.port.postMessage({
      y: 'on', note: m.n, mode: p.mode | 0, slice: p.slice | 0, len: p.len | 0,
      gain: peak, atk: p.atk, rel: p.rel
    });
  }

  function all_off(A, i) {
    var f = function (e) { try { if (e && e.node) e.node.port.postMessage({ y: 'all' }); } catch (x) { /* rien */ } };
    if (i != null) { var e = nodes.get(i); if (e) f(e); }
    else nodes.forEach(f);
  }

  function init(A) {
    if (A && A.ctx) ensure_worklet(A.ctx);
    if (typeof SMP !== 'undefined' && SMP.load) { try { SMP.load(); } catch (x) { /* rien */ } }
    try { if (typeof TB !== 'undefined') TB.slice = SAMPLER_SLICE; } catch (x) { /* rien */ }
  }

  function preview(i, o, A) {
    var sr = (o && o.sr) || 22050, sec = (o && o.sec) || 0.7;
    var kv = A && A.S && A.S.kit.v[i], p = (kv && kv.p) || {};
    var flat = flat_samples();
    var out = new Float32Array(Math.ceil(sec * sr));
    if (!flat.length) return { d: out, sr: sr };
    var idx = p.smp | 0; if (idx < 0 || idx >= flat.length) idx = 0;
    var buf = flat[idx].buf, src = buf.getChannelData(0), srcSr = buf.sampleRate;
    var n = Math.min(out.length, Math.ceil(buf.length / srcSr * sr));
    for (var k = 0; k < n; k++) {
      var x = k * srcSr / sr, i0 = x | 0;
      out[k] = src[i0] || 0;
    }
    return { d: out, sr: sr };
  }

  var SAMPLER_SLICE = {
    FRAME_MS: FRAME_MS,
    BIT_DEPTH: BIT_DEPTH,
    init_audio_pipeline: init_audio_pipeline,
    reset_audio_pipeline: reset_audio_pipeline,
    audio_receive_callback: audio_receive_callback,
    available_slices: available_slices,
    take_slice: take_slice,
    slice_audio_buffer: slice_audio_buffer,
    flat_samples: flat_samples,
    worklet_source: WORKLET_SRC,
    get nodes() { return nodes; }
  };
  if (typeof self !== 'undefined') self.SAMPLER_SLICE = SAMPLER_SLICE;

  // Module sonore TAMBOUR·5 : apparaît dans le choix des moteurs de piste et dans l'écran d'édition.
  // « smp » choisit l'échantillon des banques SMP ; « mode » : ONE-SHOT / BOUCLE / TRANCHE (10 ms).
  TB_MODULE({
    id: 'slice', n: 'SAMPLER SLICE', court: 'SLICE', pistes: 'toutes', root: 60,
    // [REGROUPE] le découpage en tranches est désormais un mode du moteur ÉCHANTILLONS ;
    // ce module reste chargé pour les projets qui l'utilisent déjà, mais n'est plus proposé au choix des moteurs.
    masque: true,
    mix: { drive: 0, send: 0.05, level: 0.75 },
    defaults: function () { return { smp: 0, mode: 0, slice: 0, len: 1, rev: 0 }; },
    labels: [['smp', 'mode', 'slice', 'len'], ['rev', 'gain', 'tune', 'vel']],
    ui: function (H) {
      return {
        smp: Object.assign(H.en(['—'], 'ÉCHANTILLON'), {
          dynf: function () {
            var L = flat_samples();
            return L.length ? L.map(function (x) { return String(x.label).toUpperCase().slice(0, 22); }) : ['— AUCUNE BANQUE'];
          }
        }),
        mode: H.en(['ONE-SHOT', 'BOUCLE', 'TRANCHE'], 'LECTURE'),
        slice: H.int(0, 63, 'TRANCHE', function (x) { return '#' + (x + 1) + ' · ' + ((x + 1) * FRAME_MS) + ' ms'; }),
        len: H.int(1, 64, 'TRANCHE(S)', function (x) { return x; }),
        rev: H.en(['NON', 'OUI'], 'À L’ENVERS')
      };
    },
    pages: function (P) {
      return [
        { n: 'SLICE 10 ms', k: ['smp', 'mode', 'slice', 'len', 'rev', 'gain', 'tune', 'vel'] },
        { n: 'MIX', k: P.MIX }
      ];
    },
    styles: { droit: { n: 'Droit' }, tranche: { n: 'Tranché' } },
    presets: { 'DÉFAUT': { smp: 0, mode: 0, slice: 0, len: 1, rev: 0 } },
    presetStyles: { 'DÉFAUT': 'droit' },
    random: function (kv) { return kv; },
    player: {
      init: init,
      hit: function (i, t, vel, nt, A) { trigger(i, { n: nt || 0, v: vel }, A); },
      msg: function (i, m, A) {
        if (!A || !A.ctx || !m) return;
        if (m.y === 'on') { trigger(i, m, A); return; }
        if (m.y === 'off') {
          var e = nodes.get(i);
          if (e) { try { e.node.port.postMessage({ y: 'off', note: m.n }); } catch (x) { /* rien */ } }
          return;
        }
        if (m.y === 'all') { all_off(A, i); return; }
      },
      allOff: all_off,
      preview: preview
    }
  });
})();
