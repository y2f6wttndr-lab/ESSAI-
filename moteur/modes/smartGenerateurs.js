/* TAMBOUR·5 — moteur · générateurs de presets et de motifs (complément de SmartModeEngine).
 * Chargé après moteur/modes/smartMode.js : ajoute à la classe les générateurs de presets
 * (FM, nappe, voix, animal, batterie, 303), les motifs multi-pistes de batterie et le point
 * d'entrée genererPourInstrument(pid, mode). Source unique : TB_STYLES + TB_REPETITION + SMART.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function () {
  'use strict';

  function installer(SmartModeEngine, donnees) {
    donnees = donnees || {};
    const TB_SMART_BEHAVIOR = donnees.TB_SMART_BEHAVIOR || {};
    const INSTRUMENT_ROUTING = donnees.INSTRUMENT_ROUTING || {};
    // styles de voix dont les presets ont un autre style dans VPRE_STYLE (table du catalogue)
    const STYLES_PRESETS_VOIX = {
      fr: ['CHANT FR', 'CHANSON FR', 'VOIX FR', 'HOMME FR', 'FEMME FR', 'ENFANT FR', 'CHŒUR FR', 'NARRATEUR US', 'SOUFFLE FR'],
      parle: ['NIGHT EN', 'KAGE JA', 'ECHO EN', 'VOIX FR', 'NARRATEUR US'],
      choeur: ['WORD CHOIR', 'CHORALE', 'HALO', 'CHŒUR FR'],
      chuchote: ['WHISPER JA', 'MURMURE', 'SOUFFLE FR'],
      robot: ['ROBOT EN'],
      chant: ['CANTOR ES', 'CANTORA ES', 'SINGER EN', 'UTA JA', 'AME ES', 'LAMENTO ES', 'CHANT FR', 'CHANSON FR', 'HOMME FR', 'FEMME FR', 'ENFANT FR'],
      scat: ['SCAT EN'],
      enfant: ['ENFANT FR']
    };

    class SmartGeneration {
      // ---------- banques de motifs de batterie (données pures) ----------
      // Chaque pas : [position dans la mesure (1/16), vélocité relative, probabilité].
      static DRUM_PATTERNS = {
        techno:  { kick: [[0,1,1],[4,1,1],[8,1,1],[12,1,1]], clap: [[4,.9,.9],[12,.9,.9]],
                   hat: [[0,.5,.7],[2,.4,.6],[4,.5,.7],[6,.4,.6],[8,.5,.7],[10,.4,.6],[12,.5,.7],[14,.4,.6]],
                   perc: [[3,.5,.4],[7,.5,.4],[11,.5,.4],[15,.5,.4]] },
        house:   { kick: [[0,1,1],[4,1,1],[8,1,1],[12,1,1]], clap: [[4,.95,.95],[12,.95,.95]],
                   hat: [[2,.5,.8],[6,.5,.8],[10,.5,.8],[14,.5,.8]],
                   perc: [[1,.4,.3],[5,.4,.3],[9,.4,.3],[13,.4,.3]] },
        trap:    { kick: [[0,1,1],[6,.9,.7],[10,.9,.6],[14,.8,.5]], snare: [[4,.95,.95],[12,.95,.95]],
                   hat: [[0,.45,.9],[1,.35,.6],[2,.45,.8],[3,.35,.6],[4,.45,.9],[5,.35,.6],[6,.45,.8],[7,.35,.6],
                         [8,.45,.9],[9,.35,.6],[10,.45,.8],[11,.35,.6],[12,.45,.9],[13,.35,.6],[14,.45,.8],[15,.35,.6]],
                   perc: [[3,.4,.3],[7,.4,.3],[11,.4,.3],[15,.4,.3]] },
        boombap: { kick: [[0,1,1],[3,.85,.7],[8,1,1],[10,.9,.6],[14,.85,.5]], snare: [[4,.95,.95],[12,.95,.95]],
                   hat: [[0,.5,.8],[2,.45,.7],[4,.5,.8],[6,.45,.7],[8,.5,.8],[10,.45,.7],[12,.5,.8],[14,.45,.7]],
                   perc: [[7,.4,.3],[15,.4,.3]] },
        dnb:     { kick: [[0,1,1],[10,.9,.8]], snare: [[4,.95,.95],[12,.95,.95]],
                   hat: [[0,.5,.8],[2,.45,.7],[4,.5,.8],[6,.45,.7],[8,.5,.8],[10,.45,.7],[12,.5,.8],[14,.45,.7]],
                   perc: [[3,.4,.4],[7,.4,.4],[11,.4,.4],[15,.4,.4]] },
        rock:    { kick: [[0,1,1],[3,.9,.8],[8,1,1],[11,.9,.8]], snare: [[4,.95,.95],[12,.95,.95]],
                   hat: [[0,.5,.9],[2,.45,.8],[4,.5,.9],[6,.45,.8],[8,.5,.9],[10,.45,.8],[12,.5,.9],[14,.45,.8]],
                   perc: [[7,.4,.3],[15,.4,.3]] },
        hihat:   { hat: [[0,.8,.95],[1,.45,.9],[2,.55,.88],[3,.45,.9],[4,.8,.95],[5,.45,.9],[6,.55,.88],[7,.45,.9],
                         [8,.8,.95],[9,.45,.9],[10,.55,.88],[11,.45,.9],[12,.8,.95],[13,.45,.9],[14,.55,.88],[15,.45,.9]] }
      };
      // preset de son (TB_STYLES.DRUM) choisi pour chaque piste d'un style de motif
      static DRUM_PRESETS = {
        techno:  { kick: 'technokick', clap: 'technoclap', hat: 'hat',  perc: 'perc' },
        house:   { kick: 'housekick',  clap: 'houseclap',  hat: 'ahat', perc: 'perc' },
        trap:    { kick: 'trapkick',   snare: 'trapsnare', hat: 'hat',  perc: 'perc' },
        boombap: { kick: 'boombapkick',snare: 'boombapsnare', hat: 'ahat', perc: 'perc' },
        dnb:     { kick: 'dnbkick',    snare: 'dnbsnare',  hat: 'hat',  perc: 'perc' },
        rock:    { kick: 'rockkick',   snare: 'rocksnare', hat: 'ahat', perc: 'perc' },
        hihat:   { hat: 'hat' }
      };
      static DRUM_NOTES = { kick: 36, snare: 38, clap: 39, hat: 42, ahat: 42, perc: 45, tom: 41, rim: 37 };
      // ordre de repli des algorithmes de batterie (= TB_DRUM_DSP().ALGOS), si le module n'est pas chargé
      static DRUM_ALGOS = ['fold','wt','simple','complex','reso','slap','karplus','nhat','ntone','achat','clap','snap','metal','bois','foley','bbox','zap'];

      // ---------- générateurs de presets : instruments, batterie, 303 ----------
      /**
       * Choisit un preset dans une famille (fm, nappe, voix, animal) en évitant les répétitions
       * via TB_REPETITION (anneau de 24 par contexte).
       * @param {string} famille   'fm' | 'nappe' | 'voix' | 'animal'
       * @param {string} styleKey  ex. 'cloche', 'supersaw', 'chant', 'oiseau'
       * @param {string} contexte  ex. 'T8-FM', 'T2-VOIX'
       * @returns {{root:number, p:object, style:string, char:string, nom:string}|null}
       */
      genererInstrument(famille, styleKey, contexte = 'main') {
        const TS = (typeof TB_STYLES !== 'undefined') ? TB_STYLES : null;
        if (!TS) return null;

        let PRE, PRE_STYLE, STY, opFn;
        switch (famille) {
          case 'fm':     PRE = TS.FPRE; PRE_STYLE = TS.FPRE_STYLE; STY = TS.FSTY; opFn = TS.op; break;
          case 'nappe':  PRE = TS.NPRE; PRE_STYLE = null;          STY = TS.NSTY; opFn = TS.op; break;
          case 'voix':   PRE = TS.VPRE; PRE_STYLE = TS.VPRE_STYLE; STY = TS.VSTY; opFn = TS.op; break;
          case 'animal': PRE = TS.APRE; PRE_STYLE = TS.APRE_STYLE; STY = TS.ASTY; opFn = TS.op; break;
          default: return null;
        }
        if (!PRE) return null;

        let candidats = Object.keys(PRE);
        if (styleKey) {
          candidats = candidats.filter((nom) => {
            const s = PRE_STYLE ? PRE_STYLE[nom] : (PRE[nom] && PRE[nom].style);
            return s === styleKey;
          });
          // compléter par la liste de style de la source (animaux : ASTY.pre ; voix : catalogue)
          if (famille === 'animal' && STY && STY[styleKey] && Array.isArray(STY[styleKey].pre)) {
            candidats = [...new Set(candidats.concat(STY[styleKey].pre.filter((nom) => PRE[nom])))];
          } else if (famille === 'voix' && Array.isArray(STYLES_PRESETS_VOIX[styleKey])) {
            candidats = [...new Set(candidats.concat(STYLES_PRESETS_VOIX[styleKey].filter((nom) => PRE[nom])))];
          }
          if (!candidats.length) {
            // style génératif (FM sans preset fixe, voix voyelle/géant…) : on fabrique la photo complète
            const S = STY && STY[styleKey];
            if (S && typeof S.f === 'function') {
              const p = S.f();
              const kv = { root: S.root || 60, p, style: styleKey, char: '', nom: styleKey };
              this._retenirEmpreinte(famille, contexte, kv);
              return kv;
            }
            if (S && S.r && typeof TS.wval === 'function') {
              const p = {};
              for (const k of Object.keys(S.r)) p[k] = TS.wval(S.r[k], k, 1);
              const kv = { root: S.root != null ? S.root : 60, p, style: styleKey, char: '', nom: styleKey };
              this._retenirEmpreinte(famille, contexte, kv);
              return kv;
            }
            candidats = Object.keys(PRE);
          }
        }

        const MAX = (typeof TB_REPETITION !== 'undefined') ? TB_REPETITION.MAX_ESSAIS : 1;
        const seuil = (typeof TB_REPETITION !== 'undefined') ? TB_REPETITION.seuil : 0;
        let meilleur = null, meilleureDist = -1;

        // ordre mélangé sans remise : en MAX_ESSAIS tous les candidats proches du style sont vus
        const ordre = candidats.slice();
        for (let k = ordre.length - 1; k > 0; k--) {
          const j = Math.floor(Math.random() * (k + 1));
          [ordre[k], ordre[j]] = [ordre[j], ordre[k]];
        }

        for (let essai = 0; essai < Math.min(MAX, ordre.length); essai++) {
          const nom = ordre[essai];
          const preset = PRE[nom];
          const kv = {
            root: preset.root != null ? preset.root : 60,
            p: preset.p ? Object.assign({}, preset.p) : Object.assign({}, preset),
            style: styleKey || (PRE_STYLE ? PRE_STYLE[nom] : '') || (preset.style || ''),
            char: '',
            nom
          };
          if (famille === 'fm') {
            if (!Array.isArray(kv.p.ops)) {
              if (STY && STY[kv.style] && typeof STY[kv.style].f === 'function') {
                Object.assign(kv.p, STY[kv.style].f());
              }
            } else if (opFn) {
              kv.p.ops = kv.p.ops.map((o) => opFn(o));
            }
          }
          let dist = Infinity;
          if (typeof TB_REPETITION !== 'undefined') {
            const fp = TB_REPETITION.empreinte(famille, kv);
            dist = TB_REPETITION.distance(famille, contexte, fp);
            if (dist === Infinity) dist = 1e9;
          }
          if (dist > meilleureDist) { meilleureDist = dist; meilleur = kv; }
          if (dist >= seuil) break;
        }
        if (meilleur) this._retenirEmpreinte(famille, contexte, meilleur);
        return meilleur;
      }

      _retenirEmpreinte(famille, contexte, kv) {
        if (typeof TB_REPETITION === 'undefined') return false;
        try {
          const fp = TB_REPETITION.empreinte(famille, kv);
          return TB_REPETITION.retenir(famille, contexte, fp);
        } catch (e) { return false; }
      }

      // preset de batterie complet (algorithme + réglages + caractère) ; un style de genre
      // ('boombap', 'rock', 'house'…) désigne le kick de ce genre.
      genererPresetDrum(style, charKey, contexte = 'drum') {
        if (typeof TB_STYLES === 'undefined' || !TB_STYLES.genDrum) return null;
        const TS = TB_STYLES;
        let ALG;
        try {
          if (typeof TB_DRUM_DSP === 'function') {
            const dsp = TB_DRUM_DSP();
            if (dsp && Array.isArray(dsp.ALGOS) && dsp.ALGOS.length) ALG = dsp.ALGOS;
          }
        } catch (e) { /* repli ci-dessous */ }
        if (!ALG) ALG = SmartModeEngine.DRUM_ALGOS.map((id) => ({ id, modes: [0, 1, 2] }));

        let styleDrum = style;
        if (!styleDrum || !TS.DRUM[styleDrum]) {
          const genre = SmartModeEngine.DRUM_PRESETS[styleDrum];
          styleDrum = (genre && (genre.kick || genre.snare || genre.clap || genre.hat || genre.ahat || genre.perc)) || '';
        }
        const kv = { root: 36, p: { drive: 0, send: 0 } };
        const result = TS.genDrum(kv, styleDrum, charKey || '', ALG, 1);
        result.root = 36;
        result.nom = (charKey ? styleDrum + '-' + charKey : styleDrum) || 'drum';
        if (typeof TB_REPETITION !== 'undefined') {
          const fp = TB_REPETITION.empreinte('drum', result);
          TB_REPETITION.retenir('drum', contexte, fp);
        }
        return result;
      }

      // preset TB-303 : plages STY_303 (TB_STYLES), avec les alias cut/res attendus par les appelants
      genererPreset303(style = 'acid', contexte = 'acid') {
        const TS = (typeof TB_STYLES !== 'undefined') ? TB_STYLES : null;
        const STY_303 = TS && TS.STY_303;
        if (!STY_303) return null;
        const S = STY_303[style] || STY_303.acid;
        if (!S) return null;
        const p = {};
        for (const k of Object.keys(S)) {
          if (k === 'n') continue;
          const plage = S[k];
          let x;
          if (k === 'wave' && Array.isArray(plage)) {
            x = plage[Math.floor(Math.random() * plage.length)];            // choix scie/carré
          } else if (Array.isArray(plage) && plage.length === 2 && typeof plage[0] === 'number') {
            x = plage[0] + Math.random() * (plage[1] - plage[0]);
          } else if (Array.isArray(plage)) {
            x = plage[Math.floor(Math.random() * plage.length)];
          } else {
            x = plage;
          }
          p[k] = x;
          if (k === 'cut') p.acut = x;   // noms canoniques du schéma du module TB-303
          else if (k === 'res') p.ares = x;
        }
        const kv = { root: 36, p, style, char: '', nom: '303-' + style };
        this._retenirEmpreinte('acid', contexte, kv);
        return kv;
      }

      // applique les réglages de comportement d'un preset (TB_SMART_BEHAVIOR), sans toucher aux sélecteurs
      appliquerComportementPreset(presetName) {
        const b = (typeof TB_SMART_BEHAVIOR !== 'undefined') ? TB_SMART_BEHAVIOR[presetName] : null;
        if (!b) return false;
        if (b.accord) Object.assign(this.parametres, b.accord);
        if (b.strum) Object.assign(this.parametres.strum, b.strum);
        if (b.auto) Object.assign(this.parametres, b.auto);
        if (b.evolution) Object.assign(this.parametres, b.evolution);
        return true;
      }

      // applique un caractère (TB_STYLES.CHAR) à des plages de réglages : les plages sont d'abord
      // tirées, puis les champs absents sont mis à 0 pour que les caractères ne produisent pas de NaN.
      _appliquerChar(params, charKey) {
        if (!charKey || typeof TB_STYLES === 'undefined' || !TB_STYLES.CHAR[charKey]) {
          return Object.assign({}, params);
        }
        const p = {};
        for (const k of Object.keys(params)) {
          const v = params[k];
          if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number') {
            p[k] = v[0] + Math.random() * (v[1] - v[0]);
          } else if (Array.isArray(v) && v.length) {
            p[k] = v[Math.floor(Math.random() * v.length)];
          } else {
            p[k] = v;
          }
        }
        ['decay','punch','send','click','pcurve','sat','noise','var','crush','cutoff']
          .forEach((k) => { if (typeof p[k] !== 'number') p[k] = 0; });
        try { TB_STYLES.CHAR[charKey].f(p); } catch (e) { /* caractère indisponible */ }
        for (const k in p) {
          if (typeof p[k] === 'number' && Number.isFinite(p[k])) p[k] = Math.max(0, Math.min(1, p[k]));
        }
        return p;
      }

      // motif multi-pistes de batterie (style de genre), événements déjà swingués et humanisés
      genererPatternTambour(style = 'techno', cfg = {}) {
        const pat = SmartModeEngine.DRUM_PATTERNS[style] || SmartModeEngine.DRUM_PATTERNS.techno;
        const presets = SmartModeEngine.DRUM_PRESETS[style] || SmartModeEngine.DRUM_PRESETS.techno;
        const swing = cfg.swing != null ? cfg.swing : this.parametres.swing;
        const human = cfg.humanize != null ? cfg.humanize : this.parametres.humanize;
        const intens = cfg.intensity != null ? cfg.intensity : this.parametres.intensity;
        const charKey = cfg.char || null;
        const step = 0.25 / 4;
        const tracks = [];
        for (const piste of Object.keys(pat)) {
          const presetName = presets[piste] || piste;
          const events = [];
          for (const [pas, vel, prob] of pat[piste]) {
            const p = Math.max(0, Math.min(1, prob * (0.6 + intens * 0.8)));
            if (Math.random() > p) continue;
            let v = Math.round(127 * vel * (0.8 + 0.4 * intens));
            v = Math.round(v * (0.85 + Math.random() * 0.3 * human));
            v = Math.max(1, Math.min(127, v));
            const timing = pas * step + (pas % 2 === 1 ? swing * 0.05 : 0);
            events.push({ note: SmartModeEngine.DRUM_NOTES[piste] || 36, timing, velocity: v, pas, piste });
          }
          if (events.length) tracks.push({ piste, preset: presetName, events: events.sort((a, b) => a.timing - b.timing) });
        }
        const meta = {};
        if (typeof TB_STYLES !== 'undefined' && TB_STYLES.DRUM) {
          for (const t of tracks) {
            const pr = TB_STYLES.DRUM[t.preset];
            if (pr && pr.r) meta[t.piste] = this._appliquerChar(pr.r, charKey);
          }
        }
        return { type: 'tambour', style, step, tracks, meta, swing, humanize: human, intensity: intens };
      }

      // plusieurs mesures du même motif, intensité qui monte d'une mesure à l'autre
      genererKitTambour(style = 'techno', cfg = {}) {
        const mesures = Math.max(1, Math.min(4, cfg.mesures || 1));
        const out = [];
        for (let m = 0; m < mesures; m++) {
          const p = this.genererPatternTambour(style, Object.assign({}, cfg, {
            intensity: (cfg.intensity != null ? cfg.intensity : this.parametres.intensity) + m * 0.05
          }));
          p.tracks.forEach((t) => t.events.forEach((e) => { e.timing += m * 1.0; }));
          out.push(p);
        }
        return { style, mesures, patterns: out };
      }

      // ---------- point d'entrée unique : preset + comportement + motif ----------
      /**
       * En un appel : choisit un preset (son) pour la piste, applique le comportement intelligent
       * du preset et génère un motif dans le mode demandé.
       * @param {string} pid   identifiant de piste ('T8-FM', 'GUITARE-NYLON-02'…)
       * @param {string} mode  'note' | 'accord' | 'strum' | 'auto' | 'evolution' | 'tambour'
       * @param {object} cfg   surcharges locales (style, char, swing, humanize, accordType, styleAuto…)
       */
      genererPourInstrument(pid, mode = null, cfg = {}) {
        const route = (typeof INSTRUMENT_ROUTING !== 'undefined' && INSTRUMENT_ROUTING[pid])
          || { famille: 'fm', styleDefaut: 'cloche', motifDefaut: 'accord' };
        const reglages = Object.assign({}, route.cfg || {}, cfg || {});
        const style = reglages.style || route.styleDefaut;
        const m = mode || route.motifDefaut;
        const duree = reglages.duree || 4;
        const contexte = pid;

        let preset = null;
        switch (route.famille) {
          case 'drum':   preset = this.genererPresetDrum(style, reglages.char, contexte); break;
          case 'acid':   preset = this.genererPreset303(style, contexte); break;
          case 'fm':     preset = this.genererInstrument('fm', style, contexte); break;
          case 'nappe':  preset = this.genererInstrument('nappe', style, contexte); break;
          case 'voix':   preset = this.genererInstrument('voix', style, contexte); break;
          case 'animal': preset = this.genererInstrument('animal', style, contexte); break;
          default:       preset = this.genererInstrument('fm', style, contexte);
        }
        if (!preset) return null;

        // le preset généré peut porter un nom de preset fixe ; à défaut, le routage de la piste sert de clé
        if (!this.appliquerComportementPreset(preset.nom || pid)) this.appliquerComportementPreset(pid);
        // réglages de jeu portés par la formation (rôle, style d'accompagnement, type d'accord, strum)
        if (reglages.role != null) this.parametres.role = reglages.role;
        if (reglages.styleAuto != null) this.parametres.style = reglages.styleAuto;
        if (reglages.accordType != null) this.parametres.accordType = reglages.accordType;
        if (reglages.strum) Object.assign(this.parametres.strum, reglages.strum);

        const racine = preset.root != null ? preset.root : 60;
        let motif = null;
        switch (m) {
          case 'accord': {
            const r = this.genererAccord(racine, null, reglages.accordType || '1er');
            motif = { notes: r.notes, duration: r.duration, duree, type: 'accord' };
            break;
          }
          case 'strum': {
            const r = this.genererStrum(racine, reglages.accordType || '1er');
            motif = {
              notes: r.notes, duration: r.duration, duree, type: 'strum',
              pattern: this.parametres.strum.pattern, speed: this.parametres.strum.speed
            };
            break;
          }
          case 'auto': {
            const r = this.genererAccompagnement(racine, null, reglages.styleAuto || 'orchestre');
            motif = Object.assign({}, r, { duree, type: 'auto' });
            break;
          }
          case 'evolution': {
            this.evolutionLayerReset();
            const max = this.complexiteMax;
            const couches = [];
            const notes = [];
            for (let L = 1; L <= max; L++) {
              const c = this.genererCouche(racine, null, L);
              const hauteurs = Array.isArray(c.notes) ? c.notes.slice() : [];
              couches.push({ layer: L, notes: hauteurs, velocity: c.velocity });
              hauteurs.forEach((n, k) => notes.push({
                note: n, timing: (L - 1) * 0.25 + k * 0.05, velocity: c.velocity
              }));
            }
            motif = { notes, duree, type: 'evolution', couches };
            break;
          }
          case 'tambour':
            if (route.famille === 'drum') {
              motif = this.genererPatternTambour(style, reglages);
            } else {
              const r = this.genererTambour(racine, reglages.tambour || {});
              motif = { notes: r.notes, duration: r.duration, duree, type: 'tambour' };
            }
            break;
          case 'note':
          default:
            motif = { notes: [{ note: racine, timing: 0, velocity: 110 }], duree, type: 'note' };
        }

        if (motif.notes && !motif.tracks) {
          motif.notes = this.applySwing(motif.notes, reglages.swing != null ? reglages.swing : this.parametres.swing);
          motif.notes = this.applyHumanize(motif.notes, reglages.humanize != null ? reglages.humanize : this.parametres.humanize);
        }

        return {
          instrument: pid,
          famille: route.famille,
          style,
          preset,
          motif,
          cfg: reglages,
          meta: {
            swing: this.parametres.swing,
            humanize: this.parametres.humanize,
            gamme: this._echelle(),
            complexite: this.complexiteMax
          }
        };
      }

    }

    // méthodes et statiques copiés sur SmartModeEngine : le reste de l'application ne voit aucune différence
    Object.getOwnPropertyNames(SmartGeneration.prototype).forEach((nom) => {
      if (nom === 'constructor') return;
      Object.defineProperty(SmartModeEngine.prototype, nom,
        Object.getOwnPropertyDescriptor(SmartGeneration.prototype, nom));
    });
    for (const nom of ['DRUM_PATTERNS', 'DRUM_PRESETS', 'DRUM_NOTES', 'DRUM_ALGOS']) {
      SmartModeEngine[nom] = SmartGeneration[nom];
    }
    return SmartModeEngine;
  }

  // Node : le module exporte l'installateur, appelé par smartMode.js.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = installer;
    return;
  }
  // Navigateur : installation immédiate sur la classe globale déjà définie par smartMode.js.
  if (typeof SmartModeEngine !== 'undefined') {
    installer(SmartModeEngine, {
      INSTRUMENT_ROUTING: (typeof INSTRUMENT_ROUTING !== 'undefined') ? INSTRUMENT_ROUTING : {},
      TB_SMART_BEHAVIOR: (typeof TB_SMART_BEHAVIOR !== 'undefined') ? TB_SMART_BEHAVIOR : {}
    });
  }
})();
